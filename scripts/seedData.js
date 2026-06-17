const db = require('../config/database');
const VacationBalanceService = require('../services/vacationBalanceService');

function seedData() {
  db.reset();

  console.log('开始插入种子数据...');

  const ceo = db.insert('employees', {
    name: '张总',
    email: 'ceo@company.com',
    department: '总经办',
    position: 'CEO',
    manager_id: null,
    level: 3,
    created_at: new Date().toISOString()
  });

  const cto = db.insert('employees', {
    name: '李总监',
    email: 'cto@company.com',
    department: '技术部',
    position: '技术总监',
    manager_id: ceo.id,
    level: 2,
    created_at: new Date().toISOString()
  });

  const hr = db.insert('employees', {
    name: '王经理',
    email: 'hr@company.com',
    department: '人事部',
    position: '人事经理',
    manager_id: ceo.id,
    level: 2,
    created_at: new Date().toISOString()
  });

  const dev1 = db.insert('employees', {
    name: '赵开发',
    email: 'dev1@company.com',
    department: '技术部',
    position: '高级工程师',
    manager_id: cto.id,
    level: 1,
    created_at: new Date().toISOString()
  });

  const dev2 = db.insert('employees', {
    name: '钱开发',
    email: 'dev2@company.com',
    department: '技术部',
    position: '工程师',
    manager_id: cto.id,
    level: 1,
    created_at: new Date().toISOString()
  });

  const hr1 = db.insert('employees', {
    name: '孙人事',
    email: 'hr1@company.com',
    department: '人事部',
    position: '人事专员',
    manager_id: hr.id,
    level: 1,
    created_at: new Date().toISOString()
  });

  console.log('员工数据插入完成');

  const vacationTypes = [
    { name: '年假', code: 'annual', default_days: 10, unit: 'day', description: '带薪年假', is_paid: 1, reset_frequency: 'yearly' },
    { name: '病假', code: 'sick', default_days: 5, unit: 'day', description: '病假', is_paid: 1, reset_frequency: 'yearly' },
    { name: '事假', code: 'personal', default_days: 3, unit: 'day', description: '事假', is_paid: 0, reset_frequency: 'yearly' },
    { name: '婚假', code: 'marriage', default_days: 3, unit: 'day', description: '婚假', is_paid: 1, reset_frequency: 'yearly' },
    { name: '产假', code: 'maternity', default_days: 98, unit: 'day', description: '产假', is_paid: 1, reset_frequency: 'yearly' },
  ];

  for (const vt of vacationTypes) {
    db.insert('vacation_types', {
      ...vt,
      created_at: new Date().toISOString()
    });
  }

  console.log('假期类型数据插入完成');

  const currentYear = new Date().getFullYear();
  const employees = db.all('employees');
  const vTypes = db.all('vacation_types');

  for (const emp of employees) {
    for (const vt of vTypes) {
      VacationBalanceService.initBalance(emp.id, vt.id, currentYear, vt.default_days);
    }
  }

  console.log('假期额度初始化完成');

  const holidays = [
    { date: `${currentYear}-01-01`, name: '元旦', type: 'holiday' },
    { date: `${currentYear}-02-10`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-11`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-12`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-13`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-14`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-15`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-16`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-02-17`, name: '春节', type: 'holiday' },
    { date: `${currentYear}-04-04`, name: '清明节', type: 'holiday' },
    { date: `${currentYear}-04-05`, name: '清明节', type: 'holiday' },
    { date: `${currentYear}-04-06`, name: '清明节', type: 'holiday' },
    { date: `${currentYear}-05-01`, name: '劳动节', type: 'holiday' },
    { date: `${currentYear}-05-02`, name: '劳动节', type: 'holiday' },
    { date: `${currentYear}-05-03`, name: '劳动节', type: 'holiday' },
    { date: `${currentYear}-05-04`, name: '劳动节', type: 'holiday' },
    { date: `${currentYear}-05-05`, name: '劳动节', type: 'holiday' },
    { date: `${currentYear}-06-10`, name: '端午节', type: 'holiday' },
    { date: `${currentYear}-09-17`, name: '中秋节', type: 'holiday' },
    { date: `${currentYear}-10-01`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-02`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-03`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-04`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-05`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-06`, name: '国庆节', type: 'holiday' },
    { date: `${currentYear}-10-07`, name: '国庆节', type: 'holiday' },
  ];

  for (const h of holidays) {
    db.insert('holidays', {
      ...h,
      created_at: new Date().toISOString()
    });
  }

  console.log('节假日数据插入完成');

  console.log('\n=== 种子数据汇总 ===');
  console.log(`员工数: ${db.count('employees')}`);
  console.log(`假期类型: ${db.count('vacation_types')}`);
  console.log(`假期额度记录: ${db.count('vacation_balances')}`);
  console.log(`节假日: ${db.count('holidays')}`);
  
  console.log('\n=== 员工组织架构 ===');
  console.log('张总 (CEO) - 总经办');
  console.log('  ├─ 李总监 (技术总监) - 技术部');
  console.log('  │   ├─ 赵开发 (高级工程师)');
  console.log('  │   └─ 钱开发 (工程师)');
  console.log('  └─ 王经理 (人事经理) - 人事部');
  console.log('      └─ 孙人事 (人事专员)');
}

if (require.main === module) {
  seedData();
  console.log('\n种子数据插入完成！');
}

module.exports = seedData;
