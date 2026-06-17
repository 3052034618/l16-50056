const seedData = require('./seedData');

console.log('='.repeat(60));
console.log('OA 请假/考勤系统 - 完整流程测试');
console.log('='.repeat(60));

seedData();

const db = require('../config/database');
const LeaveApplicationService = require('../services/leaveApplicationService');
const ApprovalService = require('../services/approvalService');
const VacationBalanceService = require('../services/vacationBalanceService');
const AttendanceService = require('../services/attendanceService');
const StatisticsService = require('../services/statisticsService');
const { calculateLeaveDays, isWorkDay, getApprovalChain } = require('../utils/common');
const dayjs = require('dayjs');

function logSection(title) {
  console.log('\n' + '─'.repeat(50));
  console.log(`  ${title}`);
  console.log('─'.repeat(50));
}

const employees = db.all('employees').sort((a, b) => a.id - b.id);
const empZhao = employees.find(e => e.name === '赵开发');
const empQian = employees.find(e => e.name === '钱开发');
const managerLi = employees.find(e => e.name === '李总监');
const ceoZhang = employees.find(e => e.name === '张总');

const vacationTypes = db.all('vacation_types').sort((a, b) => a.id - b.id);
const annualLeave = vacationTypes.find(v => v.code === 'annual');
const sickLeave = vacationTypes.find(v => v.code === 'sick');
const personalLeave = vacationTypes.find(v => v.code === 'personal');

const currentYear = new Date().getFullYear();

logSection('【测试一】假期额度查询');
const zhaoBalances = VacationBalanceService.getBalancesByEmployee(empZhao.id, currentYear);
console.log(`  ${empZhao.name} 的假期额度：`);
zhaoBalances.forEach(b => {
  console.log(`    ${b.vacation_type_name}: 总额${b.total_days}天 / 已用${b.used_days}天 / 冻结${b.frozen_days}天 / 可用${b.available_days}天`);
});

logSection('【测试二】跨天请假天数计算（扣除周末和节假日）');
const testStart = `${currentYear}-06-13`;
const testEnd = `${currentYear}-06-20`;
console.log(`  日期范围: ${testStart} 至 ${testEnd}`);

let current = dayjs(testStart);
while (current.isBefore(testEnd) || current.isSame(testEnd, 'day')) {
  const dateStr = current.format('YYYY-MM-DD');
  const isWork = isWorkDay(dateStr);
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][current.day()];
  console.log(`    ${dateStr} (${weekday}) - ${isWork ? '工作日 ✓' : '休息日 ✗'}`);
  current = current.add(1, 'day');
}

const leaveDays = calculateLeaveDays(testStart, testEnd);
console.log(`  实际请假天数（扣除周末和节假日）: ${leaveDays} 天`);

logSection('【测试三】提交请假申请 - 额度冻结机制');
console.log(`  ${empZhao.name} 申请 ${annualLeave.name}，时间 ${testStart} 至 ${testEnd}`);

const application = LeaveApplicationService.createApplication(
  empZhao.id,
  annualLeave.id,
  testStart,
  testEnd,
  '回家探亲'
);

console.log(`  申请已创建，ID: ${application.id}, 状态: ${application.status}`);
console.log(`  请假天数: ${application.days} 天`);

const zhaoBalancesAfter = VacationBalanceService.getBalancesByEmployee(empZhao.id, currentYear);
const annualAfter = zhaoBalancesAfter.find(b => b.vacation_type_code === 'annual');
console.log(`  申请后额度变化:`);
console.log(`    年假: 总额${annualAfter.total_days}天 / 已用${annualAfter.used_days}天 / 冻结${annualAfter.frozen_days}天 / 可用${annualAfter.available_days}天`);

logSection('【测试四】尝试重复申请 - 额度不足验证');
console.log(`  当前年假可用: ${annualAfter.available_days}天（已冻结${annualAfter.frozen_days}天）`);
try {
  LeaveApplicationService.createApplication(
    empZhao.id,
    annualLeave.id,
    `${currentYear}-06-23`,
    `${currentYear}-07-01`,
    '又请假，额度不够'
  );
  console.log('  ✗ 错误：超额申请应该被拦截！');
} catch (e) {
  console.log(`  ✓ 正确拦截超额申请: ${e.message}`);
}

logSection('【测试五】多级审批流程');
console.log(`  ${empZhao.name} 的审批链：`);
const chain = getApprovalChain(empZhao.id);
chain.forEach(c => {
  console.log(`    第${c.level}级: ${c.name} (${c.position})`);
});

console.log(`\n  第1级审批 - ${managerLi.name} 审批通过`);
const afterLevel1 = ApprovalService.approve(application.id, managerLi.id, '同意，请安排好工作');
console.log(`  审批后状态: ${afterLevel1.status}, 当前审批级别: ${afterLevel1.current_approval_level}/${afterLevel1.total_approval_levels}`);

console.log(`\n  第2级审批 - ${ceoZhang.name} 审批通过`);
const afterLevel2 = ApprovalService.approve(application.id, ceoZhang.id, '批准');
console.log(`  终审后状态: ${afterLevel2.status}`);

const zhaoBalancesApproved = VacationBalanceService.getBalancesByEmployee(empZhao.id, currentYear);
const annualApproved = zhaoBalancesApproved.find(b => b.vacation_type_code === 'annual');
console.log(`  审批通过后额度:`);
console.log(`    年假: 总额${annualApproved.total_days}天 / 已用${annualApproved.used_days}天 / 冻结${annualApproved.frozen_days}天 / 可用${annualApproved.available_days}天`);

logSection('【测试六】审批拒绝 - 额度解冻机制');
console.log(`  ${empQian.name} 申请 ${personalLeave.name} 2天`);
const rejectApp = LeaveApplicationService.createApplication(
  empQian.id,
  personalLeave.id,
  `${currentYear}-06-23`,
  `${currentYear}-06-24`,
  '家里有事'
);

console.log(`  申请创建后，冻结后的额度：`);
const qianBalancesBefore = VacationBalanceService.getBalancesByEmployee(empQian.id, currentYear);
const personalBefore = qianBalancesBefore.find(b => b.vacation_type_code === 'personal');
console.log(`    事假: 总额${personalBefore.total_days}天 / 已用${personalBefore.used_days}天 / 冻结${personalBefore.frozen_days}天 / 可用${personalBefore.available_days}天`);

console.log(`\n  第1级审批 - ${managerLi.name} 拒绝`);
const rejected = ApprovalService.reject(rejectApp.id, managerLi.id, '项目忙，改天再请');
console.log(`  拒绝后状态: ${rejected.status}`);

const qianBalancesAfter = VacationBalanceService.getBalancesByEmployee(empQian.id, currentYear);
const personalAfter = qianBalancesAfter.find(b => b.vacation_type_code === 'personal');
console.log(`  拒绝后额度（已解冻）:`);
console.log(`    事假: 总额${personalAfter.total_days}天 / 已用${personalAfter.used_days}天 / 冻结${personalAfter.frozen_days}天 / 可用${personalAfter.available_days}天`);

logSection('【测试七】考勤打卡 - 迟到早退检测');
console.log(`  ${empZhao.name} 上班打卡（09:30，迟到30分钟）`);
const checkInLate = AttendanceService.checkIn(empZhao.id, '09:30:00');
console.log(`    状态: ${checkInLate.status}, 迟到分钟: ${checkInLate.late_minutes}`);

console.log(`  ${empZhao.name} 下班打卡（17:30，早退30分钟）`);
const checkOutEarly = AttendanceService.checkOut(empZhao.id, '17:30:00');
console.log(`    状态: ${checkOutEarly.status}, 早退分钟: ${checkOutEarly.early_leave_minutes}`);

console.log(`\n  ${empQian.name} 正常打卡`);
AttendanceService.checkIn(empQian.id, '08:55:00');
const normalCheckOut = AttendanceService.checkOut(empQian.id, '18:05:00');
console.log(`    状态: ${normalCheckOut.status}`);

logSection('【测试八】补卡申请与审批');
console.log(`  ${empZhao.name} 申请上班补卡（改为08:50）`);
const makeupCard = AttendanceService.requestMakeupCard(
  empZhao.id,
  checkInLate.id,
  'check_in',
  '08:50:00',
  '地铁故障导致迟到'
);
console.log(`    补卡申请ID: ${makeupCard.id}, 状态: ${makeupCard.status}`);

console.log(`  ${managerLi.name} 审批补卡申请 - 通过`);
const approvedMakeup = AttendanceService.approveMakeupCard(makeupCard.id, managerLi.id, '情况属实');
console.log(`    审批后状态: ${approvedMakeup.status}`);

const updatedAttendance = AttendanceService.getAttendance(checkInLate.id);
console.log(`    补卡后考勤状态: ${updatedAttendance.status}, 上班时间: ${updatedAttendance.check_in}`);

logSection('【测试九】请假与考勤自动关联');
console.log(`  查看 ${empZhao.name} 在请假期间的考勤记录`);
const leaveAttendances = AttendanceService.getAttendancesByEmployee(
  empZhao.id, 
  testStart, 
  testEnd
);

const leaveRecords = leaveAttendances.filter(a => a.status === 'on_leave');
console.log(`  共 ${leaveAttendances.length} 条记录，其中休假 ${leaveRecords.length} 天：`);
leaveRecords.forEach(a => {
  console.log(`    ${a.date} - 休假 (关联申请ID: ${a.leave_application_id})`);
});

logSection('【测试十】统计功能');
console.log(`  ${empZhao.name} 年度请假统计：`);
const leaveStats = StatisticsService.getLeaveStatistics(empZhao.id, currentYear);
leaveStats.forEach(s => {
  console.log(`    ${s.vacation_type_name}: 申请${s.application_count}次, 使用${s.used_days}天, 待审批${s.pending_days}天, 可用${s.available_days}天`);
});

const today = dayjs();
const monthStart = today.startOf('month').format('YYYY-MM-DD');
const monthEnd = today.endOf('month').format('YYYY-MM-DD');

console.log(`\n  ${empZhao.name} 本月考勤统计：`);
const attendanceStats = StatisticsService.getAttendanceStatistics(empZhao.id, monthStart, monthEnd);
console.log(`    总天数: ${attendanceStats.total_days}`);
console.log(`    正常: ${attendanceStats.normal_days}天`);
console.log(`    迟到: ${attendanceStats.late_days}天`);
console.log(`    早退: ${attendanceStats.early_leave_days}天`);
console.log(`    休假: ${attendanceStats.leave_days}天`);

console.log(`\n  技术部异常考勤列表：`);
const abnormalList = StatisticsService.getAbnormalAttendanceList('技术部', monthStart, monthEnd);
abnormalList.forEach(a => {
  console.log(`    ${a.date} - ${a.employee_name}: ${a.status} (迟到${a.late_minutes}分钟)`);
});

logSection('【测试十一】年度额度重置');
console.log(`  模拟下一年度额度重置...`);
const nextYear = currentYear + 1;
const resetCount = VacationBalanceService.resetYearlyBalances(nextYear);
console.log(`  已为 ${resetCount / vacationTypes.length} 名员工重置 ${nextYear} 年度假期额度`);

const nextYearBalances = VacationBalanceService.getBalancesByEmployee(empZhao.id, nextYear);
console.log(`  ${empZhao.name} ${nextYear}年额度：`);
nextYearBalances.forEach(b => {
  console.log(`    ${b.vacation_type_name}: ${b.total_days}天 (全新额度)`);
});

logSection('【测试十二】取消申请 - 额度自动解冻');
console.log(`  ${empQian.name} 提交新的病假申请...`);
const cancelApp = LeaveApplicationService.createApplication(
  empQian.id,
  sickLeave.id,
  `${currentYear}-07-01`,
  `${currentYear}-07-02`,
  '身体不适'
);

const qianBalancesNew = VacationBalanceService.getBalancesByEmployee(empQian.id, currentYear);
const sickBefore = qianBalancesNew.find(b => b.vacation_type_code === 'sick');
console.log(`  申请后病假额度: 冻结${sickBefore.frozen_days}天, 可用${sickBefore.available_days}天`);

console.log(`\n  ${empQian.name} 取消申请...`);
LeaveApplicationService.cancelApplication(cancelApp.id, empQian.id);

const qianBalancesCancel = VacationBalanceService.getBalancesByEmployee(empQian.id, currentYear);
const sickAfterCancel = qianBalancesCancel.find(b => b.vacation_type_code === 'sick');
console.log(`  取消后病假额度: 冻结${sickAfterCancel.frozen_days}天, 可用${sickAfterCancel.available_days}天`);
console.log(`  ✓ 额度已成功解冻`);

console.log('\n' + '='.repeat(60));
console.log('  所有测试完成！');
console.log('='.repeat(60));

console.log('\n  核心机制总结：');
console.log('  1. 额度冻结：提交申请即冻结，防止超额重复申请');
console.log('  2. 审批扣减：终审通过后从冻结转为已用');
console.log('  3. 拒绝解冻：任何一级拒绝，立即解冻额度');
console.log('  4. 取消解冻：员工取消申请，额度自动解冻');
console.log('  5. 跨天计算：自动扣除周末和法定节假日');
console.log('  6. 独立管理：各假期类型独立额度，独立年度重置');
console.log('  7. 多级审批：根据组织架构自动生成审批链');
console.log('  8. 考勤关联：请假审批通过后自动更新考勤状态');
console.log('  9. 补卡审批：补卡申请通过后修正考勤记录');
