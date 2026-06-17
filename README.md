# OA 请假/考勤系统

一个简化但功能完整的 OA 请假与考勤管理系统，使用 Node.js + Express + JSON 文件存储实现。

## 目录结构

```
oa-attendance-system/
├── app.js                    # 应用入口
├── package.json
├── config/
│   └── database.js           # 数据存储层（JSON文件）
├── services/                 # 业务逻辑层
│   ├── vacationBalanceService.js    # 假期额度管理
│   ├── leaveApplicationService.js   # 请假申请管理
│   ├── approvalService.js           # 审批管理
│   ├── attendanceService.js         # 考勤管理
│   └── statisticsService.js         # 统计分析
├── routes/                   # API 路由层
│   ├── employees.js
│   ├── leave.js
│   ├── attendance.js
│   ├── vacation.js
│   └── statistics.js
├── utils/
│   └── common.js             # 工具函数
├── scripts/
│   ├── initDb.js             # 数据库初始化
│   ├── seedData.js           # 种子数据
│   └── testFlow.js           # 完整流程测试
└── data/
    └── db.json               # 数据文件（自动生成）
```

## 快速开始

```bash
# 安装依赖
npm install

# 初始化并填充种子数据
npm run seed

# 运行完整流程测试
npm test

# 启动 API 服务
npm start
```

## 核心数据模型

### 1. 员工 (employees)
- 自引用 `manager_id` 形成组织层级树
- `level` 字段标识层级（1-员工, 2-部门经理, 3-高管）

### 2. 假期类型 (vacation_types)
- 年假、病假、事假、婚假、产假等
- 各类型独立配置：默认天数、是否带薪、重置周期

### 3. 假期额度 (vacation_balances)
**三维度独立管理：员工 × 假期类型 × 年度**

| 字段 | 说明 |
|------|------|
| total_days | 总额度 |
| used_days | 已使用（审批通过后扣减） |
| frozen_days | 冻结中（审批中的申请占用） |
| available_days | 可用 = 总额 - 已用 - 冻结 |

### 4. 请假申请 (leave_applications)
- **状态机**: `pending` → `approving` → `approved` / `rejected`
- `current_approval_level` / `total_approval_levels` 追踪审批进度

### 5. 审批记录 (approval_records)
- 每一级审批一条记录
- 记录审批人、审批动作、审批意见、时间

### 6. 考勤记录 (attendances)
- 每日一条记录
- 状态：`normal` / `late` / `early_leave` / `late_and_early` / `absent` / `on_leave`
- 关联 `leave_application_id`（请假关联）
- 关联 `makeup_card_id`（补卡关联）

### 7. 补卡申请 (makeup_cards)
- 上班补卡 / 下班补卡
- 审批通过后自动修正考勤记录

### 8. 节假日 (holidays)
- 用于计算实际请假天数
- 自动扣除周末 + 法定节假日

---

## 核心机制详解

### 一、额度冻结机制（防超额申请）

**为什么需要冻结？**
如果没有冻结机制，员工可以在额度只有10天的情况下，同时提交多份各5天的申请，导致超额。

**实现原理：**

```
提交申请时:
  检查可用额度 = 总额 - 已用 - 冻结
  若可用 < 申请天数 → 拒绝
  若可用 ≥ 申请天数 → 冻结对应额度 → 创建申请
```

**关键代码**：[vacationBalanceService.js](file:///d:/trae-bz/TraeProjects/50056/services/vacationBalanceService.js#L73-L94)

```javascript
freezeBalance(employeeId, vacationTypeId, year, days) {
  const available = balance.total_days - balance.used_days - balance.frozen_days;
  if (available < days) {
    throw new Error(`假期额度不足，可用${available}天，申请${days}天`);
  }
  // 增加冻结天数
  balance.frozen_days += days;
  balance.available_days = balance.total_days - balance.used_days - balance.frozen_days;
}
```

**事务保证**：先冻结额度，再创建申请。如果创建失败，回滚冻结。

**关键代码**：[leaveApplicationService.js](file:///d:/trae-bz/TraeProjects/50056/services/leaveApplicationService.js#L53-L58)

```javascript
try {
  VacationBalanceService.freezeBalance(employeeId, vacationTypeId, year, days);
} catch (e) {
  db.remove('leave_applications', application.id);
  throw e;
}
```

---

### 二、多级审批与额度流转

**审批链自动生成**：根据员工的 `manager_id` 向上递归查找，形成审批链。

**关键代码**：[common.js](file:///d:/trae-bz/TraeProjects/50056/utils/common.js#L47-L73)

**审批状态流转：**

```
                    ┌─── 审批通过 ──→ 下一级 ──┐
                    │                           ↓
pending ──→ approving                   最后一级通过?
                    ↑                           │
                    │                      是 ──┘──→ approved（扣减额度）
                    └── 任何一级拒绝 ──→ rejected（解冻额度）
```

**审批通过时的额度处理**（最后一级）：
- 从 `frozen_days` 中扣除相应天数
- 增加到 `used_days` 中
- 即：冻结 → 已用

**关键代码**：[approvalService.js](file:///d:/trae-bz/TraeProjects/50056/services/approvalService.js#L39-L50)

```javascript
if (isLastLevel) {
  db.update('leave_applications', applicationId, { status: 'approved' });
  VacationBalanceService.deductFrozenBalance(
    application.employee_id,
    application.vacation_type_id,
    year,
    application.days
  );
  // 同时更新考勤记录
  this._updateAttendanceWithLeave(application);
}
```

**审批拒绝时的额度处理**（任何一级）：
- 从 `frozen_days` 中扣除相应天数
- 额度回退到可用状态
- 即：冻结 → 可用

**关键代码**：[approvalService.js](file:///d:/trae-bz/TraeProjects/50056/services/approvalService.js#L109-L120)

```javascript
// 拒绝后立即解冻
VacationBalanceService.unfreezeBalance(
  application.employee_id,
  application.vacation_type_id,
  year,
  application.days
);
```

---

### 三、跨天请假天数计算

**计算规则**：只计算工作日，自动扣除周末和法定节假日。

**关键代码**：[common.js](file:///d:/trae-bz/TraeProjects/50056/utils/common.js#L26-L45)

```javascript
function calculateLeaveDays(startDate, endDate) {
  let days = 0;
  let current = dayjs(startDate);
  
  while (current.isBefore(end) || current.isSame(end, 'day')) {
    const dateStr = current.format('YYYY-MM-DD');
    if (isWorkDay(dateStr)) {  // 非周末且非节假日
      days += 1;
    }
    current = current.add(1, 'day');
  }
  return days;
}
```

**示例**：
```
6月13日(周六) ── 休息日
6月14日(周日) ── 休息日
6月15日(周一) ── 工作日 ✓
6月16日(周二) ── 工作日 ✓
6月17日(周三) ── 工作日 ✓
6月18日(周四) ── 工作日 ✓
6月19日(周五) ── 工作日 ✓
6月20日(周六) ── 休息日

实际请假天数 = 5 天
```

---

### 四、假期类型独立管理与年度重置

**独立管理**：
- 每个假期类型有独立的额度配置（默认天数、单位、是否带薪）
- 每个员工的每种假期类型每年有独立的额度记录
- 各类型额度互不影响（请年假不扣病假额度）

**年度重置**：
- 每年年初（或手动触发）为所有员工初始化新年度的假期额度
- 上一年度额度不自动结转（可根据需求扩展）

**关键代码**：[vacationBalanceService.js](file:///d:/trae-bz/TraeProjects/50056/services/vacationBalanceService.js#L140-L159)

```javascript
resetYearlyBalances(year) {
  for (const emp of employees) {
    for (const vt of vacationTypes) {
      if (!existing) {
        this.initBalance(emp.id, vt.id, year, vt.default_days);
      }
    }
  }
}
```

---

### 五、考勤异常与请假关联

**考勤状态自动判定**：
根据上下班打卡时间自动计算迟到早退：

**关键代码**：[common.js](file:///d:/trae-bz/TraeProjects/50056/utils/common.js#L103-L113)

```javascript
function determineAttendanceStatus(checkIn, checkOut) {
  const lateMinutes = calculateLateMinutes(checkIn);
  const earlyMinutes = calculateEarlyLeaveMinutes(checkOut);
  
  if (lateMinutes > 0 && earlyMinutes > 0) return 'late_and_early';
  if (lateMinutes > 0) return 'late';
  if (earlyMinutes > 0) return 'early_leave';
  return 'normal';
}
```

**请假自动更新考勤**：
请假审批通过后，自动将请假期间的考勤状态设为 `on_leave`（只处理工作日）。

**关键代码**：[approvalService.js](file:///d:/trae-bz/TraeProjects/50056/services/approvalService.js#L125-L172)

**补卡机制**：
- 员工对异常考勤可以提交补卡申请
- 上级审批通过后，自动修正打卡时间和考勤状态
- 补卡记录关联到考勤记录，可追溯

**关键代码**：[attendanceService.js](file:///d:/trae-bz/TraeProjects/50056/services/attendanceService.js#L234-L279)

---

## API 接口列表

### 员工管理
- `GET /api/employees` - 获取员工列表
- `GET /api/employees/:id` - 获取员工详情
- `GET /api/employees/:id/approval-chain` - 获取审批链

### 请假管理
- `POST /api/leave/applications` - 提交请假申请
- `GET /api/leave/applications/:id` - 获取申请详情
- `GET /api/leave/employees/:employeeId/applications` - 我的申请
- `GET /api/leave/approvers/:approverId/pending` - 待我审批
- `POST /api/leave/applications/:id/approve` - 审批通过
- `POST /api/leave/applications/:id/reject` - 审批拒绝
- `POST /api/leave/applications/:id/cancel` - 取消申请
- `GET /api/leave/applications/:id/approval-history` - 审批历史

### 假期额度
- `GET /api/vacation/employees/:employeeId/balances` - 查询额度
- `GET /api/vacation/types` - 假期类型列表
- `POST /api/vacation/reset-yearly` - 年度重置
- `POST /api/vacation/adjust` - 手动调整额度

### 考勤管理
- `POST /api/attendance/check-in` - 上班打卡
- `POST /api/attendance/check-out` - 下班打卡
- `GET /api/attendance/employees/:employeeId` - 考勤记录
- `GET /api/attendance/departments/:department` - 部门考勤
- `POST /api/attendance/makeup-cards` - 提交补卡申请
- `GET /api/attendance/approvers/:approverId/makeup-cards/pending` - 待审批补卡
- `POST /api/attendance/makeup-cards/:id/approve` - 补卡审批通过
- `POST /api/attendance/makeup-cards/:id/reject` - 补卡审批拒绝

### 统计分析
- `GET /api/statistics/leave/employees/:employeeId` - 个人请假统计
- `GET /api/statistics/leave/departments/:department` - 部门请假统计
- `GET /api/statistics/attendance/employees/:employeeId` - 个人考勤统计
- `GET /api/statistics/attendance/departments/:department` - 部门考勤统计
- `GET /api/statistics/attendance/employees/:employeeId/monthly` - 月度考勤报表
- `GET /api/statistics/attendance/rate/:employeeId` - 出勤率
- `GET /api/statistics/attendance/abnormal/departments/:department` - 异常考勤列表
- `GET /api/statistics/leave-trend/employees/:employeeId` - 请假趋势

---

## 种子数据

运行 `npm run seed` 后会生成以下数据：

**组织架构：**
```
张总 (CEO) - 总经办
  ├─ 李总监 (技术总监) - 技术部
  │   ├─ 赵开发 (高级工程师)
  │   └─ 钱开发 (工程师)
  └─ 王经理 (人事经理) - 人事部
      └─ 孙人事 (人事专员)
```

**假期类型：**
- 年假：10天/年
- 病假：5天/年
- 事假：3天/年
- 婚假：3天/年
- 产假：98天/年

---

## 设计特点总结

| 特点 | 说明 |
|------|------|
| 额度冻结 | 提交即冻结，防止超额重复申请 |
| 状态机设计 | 清晰的申请状态流转 |
| 自动计算 | 跨天请假自动扣除周末节假日 |
| 独立管理 | 各假期类型额度独立，年度独立重置 |
| 多级审批 | 根据组织架构自动生成审批链 |
| 考勤关联 | 请假审批通过自动更新考勤状态 |
| 补卡追溯 | 补卡记录与考勤记录双向关联 |
| 数据完整 | 所有操作有记录，可审计可追溯 |
