const db = require('../config/database');
const { calculateLeaveDays, getApprovalChain, isWorkDay } = require('../utils/common');
const VacationBalanceService = require('./vacationBalanceService');
const dayjs = require('dayjs');

const LeaveApplicationService = {
  createApplication(employeeId, vacationTypeId, startDate, endDate, reason) {
    const days = calculateLeaveDays(startDate, endDate);
    
    if (days <= 0) {
      throw new Error('请假天数无效，请检查日期范围');
    }

    const employee = db.get('employees', employeeId);
    if (!employee) {
      throw new Error('员工不存在');
    }

    const vacationType = db.get('vacation_types', vacationTypeId);
    if (!vacationType) {
      throw new Error('假期类型不存在');
    }

    const year = dayjs(startDate).year();
    const balance = VacationBalanceService.getBalance(employeeId, vacationTypeId, year);
    
    if (!balance) {
      VacationBalanceService.initBalance(employeeId, vacationTypeId, year, vacationType.default_days);
    }

    const approvalChain = getApprovalChain(employeeId);
    const totalLevels = approvalChain.length;
    
    if (totalLevels === 0) {
      throw new Error('未找到审批人，请联系管理员设置上级');
    }

    const now = new Date().toISOString();
    const application = db.insert('leave_applications', {
      employee_id: employeeId,
      vacation_type_id: vacationTypeId,
      start_date: startDate,
      end_date: endDate,
      days,
      reason: reason || '',
      status: 'pending',
      current_approval_level: 0,
      total_approval_levels: totalLevels,
      created_at: now,
      updated_at: now
    });

    try {
      VacationBalanceService.freezeBalance(employeeId, vacationTypeId, year, days);
    } catch (e) {
      db.remove('leave_applications', application.id);
      throw e;
    }

    db.insert('approval_records', {
      leave_application_id: application.id,
      approver_id: approvalChain[0].id,
      approval_level: 1,
      action: 'pending',
      comment: null,
      approved_at: null,
      created_at: now
    });

    return this.getApplicationById(application.id);
  },

  getApplicationById(id) {
    const application = db.get('leave_applications', id);
    if (!application) return null;

    const employee = db.get('employees', application.employee_id);
    const vacationType = db.get('vacation_types', application.vacation_type_id);

    const approvalRecords = db.find('approval_records',
      ar => ar.leave_application_id === id
    ).sort((a, b) => a.approval_level - b.approval_level).map(ar => {
      const approver = db.get('employees', ar.approver_id);
      return {
        ...ar,
        approver_name: approver ? approver.name : null,
        approver_position: approver ? approver.position : null
      };
    });

    return {
      ...application,
      employee_name: employee ? employee.name : null,
      department: employee ? employee.department : null,
      vacation_type_name: vacationType ? vacationType.name : null,
      vacation_type_code: vacationType ? vacationType.code : null,
      approval_records: approvalRecords
    };
  },

  getApplicationsByEmployee(employeeId, status = null) {
    let applications = db.find('leave_applications',
      la => la.employee_id === employeeId
    );

    if (status) {
      applications = applications.filter(la => la.status === status);
    }

    return applications.map(la => {
      const vt = db.get('vacation_types', la.vacation_type_id);
      return {
        ...la,
        vacation_type_name: vt ? vt.name : null
      };
    }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getPendingApprovals(approverId) {
    const pendingRecords = db.find('approval_records',
      ar => ar.approver_id === approverId && ar.action === 'pending'
    );

    return pendingRecords.map(ar => {
      const la = db.get('leave_applications', ar.leave_application_id);
      if (!la) return null;
      
      const employee = db.get('employees', la.employee_id);
      const vt = db.get('vacation_types', la.vacation_type_id);
      
      return {
        ...la,
        employee_name: employee ? employee.name : null,
        department: employee ? employee.department : null,
        vacation_type_name: vt ? vt.name : null,
        approval_level: ar.approval_level
      };
    }).filter(Boolean).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  cancelApplication(applicationId, employeeId) {
    const application = this.getApplicationById(applicationId);
    
    if (!application) {
      throw new Error('申请不存在');
    }

    if (application.employee_id !== employeeId) {
      throw new Error('无权取消他人的申请');
    }

    if (!['pending', 'approving'].includes(application.status)) {
      throw new Error('当前状态不允许取消');
    }

    const year = dayjs(application.start_date).year();

    const updated = db.update('leave_applications', applicationId, {
      status: 'cancelled',
      updated_at: new Date().toISOString()
    });

    if (updated) {
      VacationBalanceService.unfreezeBalance(
        application.employee_id, 
        application.vacation_type_id, 
        year, 
        application.days
      );
    }

    return !!updated;
  },

  getLeaveDaysInRange(employeeId, startDate, endDate, vacationTypeId = null) {
    const apps = db.find('leave_applications', la => {
      let match = la.employee_id === employeeId 
        && la.status === 'approved'
        && la.start_date <= endDate 
        && la.end_date >= startDate;
      
      if (vacationTypeId) {
        match = match && la.vacation_type_id === vacationTypeId;
      }
      
      return match;
    });

    return apps.reduce((sum, app) => sum + app.days, 0);
  },

  hasOverlappingLeave(employeeId, startDate, endDate, excludeId = null) {
    const apps = db.find('leave_applications', la => {
      let match = la.employee_id === employeeId 
        && ['pending', 'approving', 'approved'].includes(la.status)
        && la.start_date <= endDate 
        && la.end_date >= startDate;
      
      if (excludeId) {
        match = match && la.id !== excludeId;
      }
      
      return match;
    });

    return apps.length > 0;
  }
};

module.exports = LeaveApplicationService;
