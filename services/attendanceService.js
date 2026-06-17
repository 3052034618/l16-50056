const db = require('../config/database');
const dayjs = require('dayjs');
const { 
  calculateLateMinutes, 
  calculateEarlyLeaveMinutes, 
  determineAttendanceStatus,
  isWorkDay,
  WorkTimeConfig
} = require('../utils/common');

const AttendanceService = {
  checkIn(employeeId, checkTime = null) {
    const today = dayjs().format('YYYY-MM-DD');
    const time = checkTime || dayjs().format('HH:mm:ss');

    if (!isWorkDay(today)) {
      return { message: '今天是非工作日', date: today };
    }

    const employee = db.get('employees', employeeId);
    if (!employee) {
      throw new Error('员工不存在');
    }

    let attendance = db.findOne('attendances',
      a => a.employee_id === employeeId && a.date === today
    );

    const now = new Date().toISOString();

    if (!attendance) {
      const lateMinutes = calculateLateMinutes(time);
      const status = lateMinutes > 0 ? 'late' : 'normal';

      attendance = db.insert('attendances', {
        employee_id: employeeId,
        date: today,
        check_in: time,
        check_out: null,
        work_start_time: '09:00:00',
        work_end_time: '18:00:00',
        status,
        late_minutes: lateMinutes,
        early_leave_minutes: 0,
        leave_application_id: null,
        makeup_card_id: null,
        created_at: now,
        updated_at: now
      });
    } else {
      if (attendance.check_in) {
        throw new Error('今天已经打过上班卡了');
      }

      const lateMinutes = calculateLateMinutes(time);
      const status = determineAttendanceStatus(time, attendance.check_out);

      attendance = db.update('attendances', attendance.id, {
        check_in: time,
        status,
        late_minutes: lateMinutes,
        updated_at: now
      });
    }

    return this.getAttendance(attendance.id);
  },

  checkOut(employeeId, checkTime = null) {
    const today = dayjs().format('YYYY-MM-DD');
    const time = checkTime || dayjs().format('HH:mm:ss');

    if (!isWorkDay(today)) {
      return { message: '今天是非工作日', date: today };
    }

    const attendance = db.findOne('attendances',
      a => a.employee_id === employeeId && a.date === today
    );

    if (!attendance) {
      throw new Error('请先打上班卡');
    }

    if (attendance.check_out) {
      throw new Error('今天已经打过下班卡了');
    }

    const earlyMinutes = calculateEarlyLeaveMinutes(time);
    const status = determineAttendanceStatus(attendance.check_in, time);

    const now = new Date().toISOString();
    db.update('attendances', attendance.id, {
      check_out: time,
      status,
      early_leave_minutes: earlyMinutes,
      updated_at: now
    });

    return this.getAttendance(attendance.id);
  },

  getAttendance(id) {
    const attendance = db.get('attendances', id);
    if (!attendance) return null;

    const employee = db.get('employees', attendance.employee_id);
    return {
      ...attendance,
      employee_name: employee ? employee.name : null,
      department: employee ? employee.department : null
    };
  },

  getAttendancesByEmployee(employeeId, startDate, endDate) {
    const records = db.find('attendances',
      a => a.employee_id === employeeId && a.date >= startDate && a.date <= endDate
    ).sort((a, b) => new Date(b.date) - new Date(a.date));

    return records.map(a => {
      const emp = db.get('employees', a.employee_id);
      return {
        ...a,
        employee_name: emp ? emp.name : null
      };
    });
  },

  getAttendancesByDepartment(department, startDate, endDate) {
    const employees = db.find('employees', e => e.department === department);
    const empIds = employees.map(e => e.id);

    const records = db.find('attendances',
      a => empIds.includes(a.employee_id) && a.date >= startDate && a.date <= endDate
    ).sort((a, b) => {
      const dateCompare = new Date(b.date) - new Date(a.date);
      if (dateCompare !== 0) return dateCompare;
      const empA = db.get('employees', a.employee_id);
      const empB = db.get('employees', b.employee_id);
      return (empA?.name || '').localeCompare(empB?.name || '');
    });

    return records.map(a => {
      const emp = db.get('employees', a.employee_id);
      return {
        ...a,
        employee_name: emp ? emp.name : null,
        department: emp ? emp.department : null,
        position: emp ? emp.position : null
      };
    });
  },

  requestMakeupCard(employeeId, attendanceId, type, makeupTime, reason) {
    const attendance = db.findOne('attendances',
      a => a.id === attendanceId && a.employee_id === employeeId
    );

    if (!attendance) {
      throw new Error('考勤记录不存在');
    }

    if (!['check_in', 'check_out'].includes(type)) {
      throw new Error('补卡类型无效');
    }

    const originalTime = type === 'check_in' ? attendance.check_in : attendance.check_out;

    const employee = db.get('employees', employeeId);
    if (!employee || !employee.manager_id) {
      throw new Error('未找到审批人，请联系管理员');
    }

    const existing = db.findOne('makeup_cards',
      mc => mc.attendance_id === attendanceId && mc.type === type && ['pending', 'approved'].includes(mc.status)
    );

    if (existing) {
      throw new Error('该类型的补卡申请已存在或已通过');
    }

    const now = new Date().toISOString();
    const makeupCard = db.insert('makeup_cards', {
      employee_id: employeeId,
      attendance_id: attendanceId,
      type,
      original_time: originalTime,
      makeup_time: makeupTime,
      reason: reason || '',
      status: 'pending',
      approver_id: employee.manager_id,
      approved_at: null,
      created_at: now
    });

    return this.getMakeupCard(makeupCard.id);
  },

  getMakeupCard(id) {
    const makeupCard = db.get('makeup_cards', id);
    if (!makeupCard) return null;

    const employee = db.get('employees', makeupCard.employee_id);
    const approver = makeupCard.approver_id ? db.get('employees', makeupCard.approver_id) : null;
    const attendance = db.get('attendances', makeupCard.attendance_id);

    return {
      ...makeupCard,
      employee_name: employee ? employee.name : null,
      approver_name: approver ? approver.name : null,
      attendance_date: attendance ? attendance.date : null
    };
  },

  getPendingMakeupCards(approverId) {
    const cards = db.find('makeup_cards',
      mc => mc.approver_id === approverId && mc.status === 'pending'
    ).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return cards.map(mc => {
      const emp = db.get('employees', mc.employee_id);
      const att = db.get('attendances', mc.attendance_id);
      return {
        ...mc,
        employee_name: emp ? emp.name : null,
        department: emp ? emp.department : null,
        attendance_date: att ? att.date : null,
        check_in: att ? att.check_in : null,
        check_out: att ? att.check_out : null
      };
    });
  },

  approveMakeupCard(makeupCardId, approverId, comment = '') {
    const makeupCard = db.get('makeup_cards', makeupCardId);

    if (!makeupCard || makeupCard.status !== 'pending') {
      throw new Error('补卡申请不存在或已处理');
    }

    if (makeupCard.approver_id !== approverId) {
      throw new Error('您没有权限审批此补卡申请');
    }

    const now = new Date().toISOString();
    db.update('makeup_cards', makeupCardId, {
      status: 'approved',
      approver_id: approverId,
      approved_at: now
    });

    const attendance = db.get('attendances', makeupCard.attendance_id);

    if (makeupCard.type === 'check_in') {
      const lateMinutes = calculateLateMinutes(makeupCard.makeup_time);
      const newStatus = determineAttendanceStatus(makeupCard.makeup_time, attendance.check_out);
      
      db.update('attendances', makeupCard.attendance_id, {
        check_in: makeupCard.makeup_time,
        status: newStatus,
        late_minutes: lateMinutes,
        makeup_card_id: makeupCardId,
        updated_at: now
      });
    } else {
      const earlyMinutes = calculateEarlyLeaveMinutes(makeupCard.makeup_time);
      const newStatus = determineAttendanceStatus(attendance.check_in, makeupCard.makeup_time);
      
      db.update('attendances', makeupCard.attendance_id, {
        check_out: makeupCard.makeup_time,
        status: newStatus,
        early_leave_minutes: earlyMinutes,
        makeup_card_id: makeupCardId,
        updated_at: now
      });
    }

    return this.getMakeupCard(makeupCardId);
  },

  rejectMakeupCard(makeupCardId, approverId, comment = '') {
    const makeupCard = db.get('makeup_cards', makeupCardId);

    if (!makeupCard || makeupCard.status !== 'pending') {
      throw new Error('补卡申请不存在或已处理');
    }

    if (makeupCard.approver_id !== approverId) {
      throw new Error('您没有权限审批此补卡申请');
    }

    const now = new Date().toISOString();
    db.update('makeup_cards', makeupCardId, {
      status: 'rejected',
      approver_id: approverId,
      approved_at: now
    });

    return this.getMakeupCard(makeupCardId);
  },

  getMakeupCardsByEmployee(employeeId, status = null) {
    let cards = db.find('makeup_cards',
      mc => mc.employee_id === employeeId
    );

    if (status) {
      cards = cards.filter(mc => mc.status === status);
    }

    return cards.map(mc => {
      const att = db.get('attendances', mc.attendance_id);
      return {
        ...mc,
        attendance_date: att ? att.date : null
      };
    }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
};

module.exports = AttendanceService;
