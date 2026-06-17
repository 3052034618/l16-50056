const db = require('../config/database');
const dayjs = require('dayjs');

const StatisticsService = {
  getLeaveStatistics(employeeId, year) {
    const leaveApps = db.find('leave_applications',
      la => la.employee_id === employeeId && la.start_date.startsWith(year.toString())
    );

    const grouped = {};
    for (const app of leaveApps) {
      if (!grouped[app.vacation_type_id]) {
        grouped[app.vacation_type_id] = {
          vacation_type_id: app.vacation_type_id,
          application_count: 0,
          used_days: 0,
          pending_days: 0
        };
      }
      grouped[app.vacation_type_id].application_count++;
      if (app.status === 'approved') {
        grouped[app.vacation_type_id].used_days += app.days;
      } else if (app.status === 'pending' || app.status === 'approving') {
        grouped[app.vacation_type_id].pending_days += app.days;
      }
    }

    const balances = db.find('vacation_balances',
      vb => vb.employee_id === employeeId && vb.year === year
    );

    return Object.values(grouped).map(item => {
      const vt = db.get('vacation_types', item.vacation_type_id);
      const balance = balances.find(b => b.vacation_type_id === item.vacation_type_id);
      return {
        ...item,
        vacation_type_name: vt ? vt.name : null,
        vacation_type_code: vt ? vt.code : null,
        total_days: balance ? balance.total_days : 0,
        balance_used: balance ? balance.used_days : 0,
        frozen_days: balance ? balance.frozen_days : 0,
        available_days: balance ? balance.available_days : 0
      };
    }).sort((a, b) => a.vacation_type_id - b.vacation_type_id);
  },

  getDepartmentLeaveStats(department, year) {
    const employees = db.find('employees', e => e.department === department);
    const results = [];

    for (const emp of employees) {
      const stats = this.getLeaveStatistics(emp.id, year);
      for (const stat of stats) {
        results.push({
          employee_id: emp.id,
          employee_name: emp.name,
          department: emp.department,
          ...stat
        });
      }
    }

    return results;
  },

  getAttendanceStatistics(employeeId, startDate, endDate) {
    const records = db.find('attendances',
      a => a.employee_id === employeeId && a.date >= startDate && a.date <= endDate
    );

    const stats = {
      total_days: records.length,
      normal_days: 0,
      late_days: 0,
      early_leave_days: 0,
      late_and_early_days: 0,
      absent_days: 0,
      leave_days: 0,
      total_late_minutes: 0,
      total_early_leave_minutes: 0
    };

    for (const r of records) {
      switch (r.status) {
        case 'normal': stats.normal_days++; break;
        case 'late': stats.late_days++; break;
        case 'early_leave': stats.early_leave_days++; break;
        case 'late_and_early': stats.late_and_early_days++; break;
        case 'absent': stats.absent_days++; break;
        case 'on_leave': stats.leave_days++; break;
      }
      stats.total_late_minutes += r.late_minutes || 0;
      stats.total_early_leave_minutes += r.early_leave_minutes || 0;
    }

    return stats;
  },

  getDepartmentAttendanceStats(department, startDate, endDate) {
    const employees = db.find('employees', e => e.department === department);
    const results = [];

    for (const emp of employees) {
      const stats = this.getAttendanceStatistics(emp.id, startDate, endDate);
      const abnormalDays = stats.late_days + stats.early_leave_days + stats.late_and_early_days;
      
      results.push({
        employee_id: emp.id,
        employee_name: emp.name,
        department: emp.department,
        total_days: stats.total_days,
        normal_days: stats.normal_days,
        abnormal_days: abnormalDays,
        absent_days: stats.absent_days,
        leave_days: stats.leave_days,
        total_late_minutes: stats.total_late_minutes,
        total_early_leave_minutes: stats.total_early_leave_minutes
      });
    }

    results.sort((a, b) => a.employee_name.localeCompare(b.employee_name));
    return results;
  },

  getMonthlyAttendanceReport(employeeId, year, month) {
    const startDate = dayjs(`${year}-${month}-01`).format('YYYY-MM-DD');
    const endDate = dayjs(`${year}-${month}-01`).endOf('month').format('YYYY-MM-DD');

    const details = db.find('attendances',
      a => a.employee_id === employeeId && a.date >= startDate && a.date <= endDate
    ).sort((a, b) => a.date.localeCompare(b.date));

    const summary = this.getAttendanceStatistics(employeeId, startDate, endDate);

    return { summary, details };
  },

  getLeaveTrend(employeeId, startDate, endDate) {
    const apps = db.find('leave_applications',
      la => la.employee_id === employeeId 
        && la.status === 'approved'
        && la.start_date >= startDate 
        && la.start_date <= endDate
    );

    const monthly = {};
    for (const app of apps) {
      const month = app.start_date.substring(0, 7);
      if (!monthly[month]) {
        monthly[month] = { month, count: 0, total_days: 0 };
      }
      monthly[month].count++;
      monthly[month].total_days += app.days;
    }

    return Object.values(monthly).sort((a, b) => a.month.localeCompare(b.month));
  },

  getAttendanceRate(employeeId, startDate, endDate) {
    const records = db.find('attendances',
      a => a.employee_id === employeeId && a.date >= startDate && a.date <= endDate
    );

    const totalRecords = records.length;
    const normalCount = records.filter(r => r.status === 'normal').length;
    const leaveCount = records.filter(r => r.status === 'on_leave').length;

    let attendanceRate = 0;
    if (totalRecords > 0) {
      attendanceRate = parseFloat(((normalCount + leaveCount) / totalRecords * 100).toFixed(2));
    }

    return {
      total_records: totalRecords,
      normal_count: normalCount,
      leave_count: leaveCount,
      attendance_rate: attendanceRate
    };
  },

  getAbnormalAttendanceList(department, startDate, endDate) {
    const employees = db.find('employees', e => e.department === department);
    const empIds = employees.map(e => e.id);

    const abnormal = db.find('attendances',
      a => empIds.includes(a.employee_id)
        && a.date >= startDate 
        && a.date <= endDate
        && ['late', 'early_leave', 'late_and_early', 'absent'].includes(a.status)
    ).sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      const empA = db.get('employees', a.employee_id);
      const empB = db.get('employees', b.employee_id);
      return (empA?.name || '').localeCompare(empB?.name || '');
    });

    return abnormal.map(a => {
      const emp = db.get('employees', a.employee_id);
      return {
        id: a.id,
        date: a.date,
        employee_id: a.employee_id,
        employee_name: emp ? emp.name : null,
        department: emp ? emp.department : null,
        check_in: a.check_in,
        check_out: a.check_out,
        status: a.status,
        late_minutes: a.late_minutes,
        early_leave_minutes: a.early_leave_minutes
      };
    });
  }
};

module.exports = StatisticsService;
