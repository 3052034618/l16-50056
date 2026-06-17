const dayjs = require('dayjs');
const db = require('../config/database');

const WorkTimeConfig = {
  workStart: '09:00:00',
  workEnd: '18:00:00',
  lunchStart: '12:00:00',
  lunchEnd: '13:00:00',
  workHoursPerDay: 8
};

function isWeekend(dateStr) {
  const day = dayjs(dateStr).day();
  return day === 0 || day === 6;
}

function isHoliday(dateStr) {
  const holiday = db.findOne('holidays', h => h.date === dateStr);
  return !!holiday;
}

function isWorkDay(dateStr) {
  return !isWeekend(dateStr) && !isHoliday(dateStr);
}

function calculateLeaveDays(startDate, endDate) {
  let days = 0;
  const start = dayjs(startDate);
  const end = dayjs(endDate);
  
  if (start.isAfter(end)) {
    return 0;
  }

  let current = start;
  while (current.isBefore(end) || current.isSame(end, 'day')) {
    const dateStr = current.format('YYYY-MM-DD');
    if (isWorkDay(dateStr)) {
      days += 1;
    }
    current = current.add(1, 'day');
  }

  return days;
}

function getApprovalChain(employeeId) {
  const chain = [];
  let currentEmpId = employeeId;
  let level = 0;
  const maxLevels = 5;

  while (level < maxLevels) {
    const employee = db.get('employees', currentEmpId);
    if (!employee || !employee.manager_id) break;
    
    const manager = db.get('employees', employee.manager_id);
    if (manager) {
      chain.push({ 
        id: manager.id, 
        name: manager.name, 
        position: manager.position,
        level: level + 1 
      });
      currentEmpId = manager.id;
      level++;
    } else {
      break;
    }
  }

  return chain;
}

function getTotalApprovalLevels(employeeId) {
  return getApprovalChain(employeeId).length;
}

function calculateLateMinutes(checkInTime, workStartTime = '09:00:00') {
  if (!checkInTime) return 0;
  
  const checkIn = dayjs(`2000-01-01 ${checkInTime}`);
  const workStart = dayjs(`2000-01-01 ${workStartTime}`);
  
  if (checkIn.isAfter(workStart)) {
    return checkIn.diff(workStart, 'minute');
  }
  return 0;
}

function calculateEarlyLeaveMinutes(checkOutTime, workEndTime = '18:00:00') {
  if (!checkOutTime) return 0;
  
  const checkOut = dayjs(`2000-01-01 ${checkOutTime}`);
  const workEnd = dayjs(`2000-01-01 ${workEndTime}`);
  
  if (checkOut.isBefore(workEnd)) {
    return workEnd.diff(checkOut, 'minute');
  }
  return 0;
}

function determineAttendanceStatus(checkIn, checkOut) {
  if (!checkIn && !checkOut) return 'absent';
  
  const lateMinutes = calculateLateMinutes(checkIn);
  const earlyMinutes = calculateEarlyLeaveMinutes(checkOut);
  
  if (lateMinutes > 0 && earlyMinutes > 0) return 'late_and_early';
  if (lateMinutes > 0) return 'late';
  if (earlyMinutes > 0) return 'early_leave';
  return 'normal';
}

module.exports = {
  WorkTimeConfig,
  isWeekend,
  isHoliday,
  isWorkDay,
  calculateLeaveDays,
  getApprovalChain,
  getTotalApprovalLevels,
  calculateLateMinutes,
  calculateEarlyLeaveMinutes,
  determineAttendanceStatus
};
