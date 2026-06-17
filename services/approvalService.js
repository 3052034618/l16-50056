const db = require('../config/database');
const VacationBalanceService = require('./vacationBalanceService');
const LeaveApplicationService = require('./leaveApplicationService');
const { getApprovalChain } = require('../utils/common');
const dayjs = require('dayjs');

const ApprovalService = {
  approve(applicationId, approverId, comment = '') {
    const application = LeaveApplicationService.getApplicationById(applicationId);
    
    if (!application) {
      throw new Error('申请不存在');
    }

    if (!['pending', 'approving'].includes(application.status)) {
      throw new Error('当前状态不允许审批');
    }

    const currentRecord = db.find('approval_records',
      ar => ar.leave_application_id === applicationId 
        && ar.approver_id === approverId 
        && ar.action === 'pending'
    ).sort((a, b) => a.approval_level - b.approval_level)[0];

    if (!currentRecord) {
      throw new Error('您没有待审批的该申请');
    }

    const year = dayjs(application.start_date).year();
    const isLastLevel = currentRecord.approval_level >= application.total_approval_levels;

    const now = new Date().toISOString();
    db.update('approval_records', currentRecord.id, {
      action: 'approved',
      comment,
      approved_at: now
    });

    if (isLastLevel) {
      db.update('leave_applications', applicationId, {
        status: 'approved',
        updated_at: now
      });

      VacationBalanceService.deductFrozenBalance(
        application.employee_id,
        application.vacation_type_id,
        year,
        application.days
      );

      this._updateAttendanceWithLeave(application);
    } else {
      const approvalChain = getApprovalChain(application.employee_id);
      const nextApprover = approvalChain[currentRecord.approval_level];

      if (nextApprover) {
        db.insert('approval_records', {
          leave_application_id: applicationId,
          approver_id: nextApprover.id,
          approval_level: currentRecord.approval_level + 1,
          action: 'pending',
          comment: null,
          approved_at: null,
          created_at: now
        });
      }

      db.update('leave_applications', applicationId, {
        status: 'approving',
        current_approval_level: currentRecord.approval_level,
        updated_at: now
      });
    }

    return LeaveApplicationService.getApplicationById(applicationId);
  },

  reject(applicationId, approverId, comment = '') {
    const application = LeaveApplicationService.getApplicationById(applicationId);
    
    if (!application) {
      throw new Error('申请不存在');
    }

    if (!['pending', 'approving'].includes(application.status)) {
      throw new Error('当前状态不允许审批');
    }

    const currentRecord = db.find('approval_records',
      ar => ar.leave_application_id === applicationId 
        && ar.approver_id === approverId 
        && ar.action === 'pending'
    ).sort((a, b) => a.approval_level - b.approval_level)[0];

    if (!currentRecord) {
      throw new Error('您没有待审批的该申请');
    }

    const year = dayjs(application.start_date).year();
    const now = new Date().toISOString();

    db.update('approval_records', currentRecord.id, {
      action: 'rejected',
      comment,
      approved_at: now
    });

    db.update('leave_applications', applicationId, {
      status: 'rejected',
      current_approval_level: currentRecord.approval_level,
      updated_at: now
    });

    VacationBalanceService.unfreezeBalance(
      application.employee_id,
      application.vacation_type_id,
      year,
      application.days
    );

    return LeaveApplicationService.getApplicationById(applicationId);
  },

  _updateAttendanceWithLeave(application) {
    const { employee_id, start_date, end_date, id: leaveId } = application;
    const start = dayjs(start_date);
    const end = dayjs(end_date);
    const { isWorkDay } = require('../utils/common');

    let current = start;
    while (current.isBefore(end) || current.isSame(end, 'day')) {
      const dateStr = current.format('YYYY-MM-DD');
      
      if (!isWorkDay(dateStr)) {
        current = current.add(1, 'day');
        continue;
      }

      const existing = db.findOne('attendances',
        a => a.employee_id === employee_id && a.date === dateStr
      );

      const now = new Date().toISOString();

      if (existing) {
        db.update('attendances', existing.id, {
          status: 'on_leave',
          leave_application_id: leaveId,
          updated_at: now
        });
      } else {
        db.insert('attendances', {
          employee_id,
          date: dateStr,
          check_in: null,
          check_out: null,
          work_start_time: '09:00:00',
          work_end_time: '18:00:00',
          status: 'on_leave',
          late_minutes: 0,
          early_leave_minutes: 0,
          leave_application_id: leaveId,
          makeup_card_id: null,
          created_at: now,
          updated_at: now
        });
      }

      current = current.add(1, 'day');
    }
  },

  getApprovalHistory(applicationId) {
    const records = db.find('approval_records',
      ar => ar.leave_application_id === applicationId
    ).sort((a, b) => a.approval_level - a.approval_level || new Date(a.created_at) - new Date(b.created_at));

    return records.map(ar => {
      const approver = db.get('employees', ar.approver_id);
      return {
        ...ar,
        approver_name: approver ? approver.name : null,
        approver_position: approver ? approver.position : null
      };
    });
  }
};

module.exports = ApprovalService;
