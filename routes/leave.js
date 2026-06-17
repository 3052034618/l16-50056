const express = require('express');
const router = express.Router();
const LeaveApplicationService = require('../services/leaveApplicationService');
const ApprovalService = require('../services/approvalService');

router.post('/applications', (req, res) => {
  try {
    const { employee_id, vacation_type_id, start_date, end_date, reason } = req.body;
    
    if (!employee_id || !vacation_type_id || !start_date || !end_date) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const application = LeaveApplicationService.createApplication(
      employee_id, vacation_type_id, start_date, end_date, reason
    );

    res.status(201).json(application);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/applications/:id', (req, res) => {
  try {
    const application = LeaveApplicationService.getApplicationById(req.params.id);
    if (!application) {
      return res.status(404).json({ error: '申请不存在' });
    }
    res.json(application);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/employees/:employeeId/applications', (req, res) => {
  try {
    const { status } = req.query;
    const applications = LeaveApplicationService.getApplicationsByEmployee(
      req.params.employeeId, status
    );
    res.json(applications);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/approvers/:approverId/pending', (req, res) => {
  try {
    const applications = LeaveApplicationService.getPendingApprovals(req.params.approverId);
    res.json(applications);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/applications/:id/approve', (req, res) => {
  try {
    const { approver_id, comment } = req.body;
    if (!approver_id) {
      return res.status(400).json({ error: '缺少审批人ID' });
    }

    const result = ApprovalService.approve(req.params.id, approver_id, comment);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/applications/:id/reject', (req, res) => {
  try {
    const { approver_id, comment } = req.body;
    if (!approver_id) {
      return res.status(400).json({ error: '缺少审批人ID' });
    }

    const result = ApprovalService.reject(req.params.id, approver_id, comment);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/applications/:id/cancel', (req, res) => {
  try {
    const { employee_id } = req.body;
    if (!employee_id) {
      return res.status(400).json({ error: '缺少员工ID' });
    }

    const result = LeaveApplicationService.cancelApplication(req.params.id, employee_id);
    res.json({ success: result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/applications/:id/approval-history', (req, res) => {
  try {
    const history = ApprovalService.getApprovalHistory(req.params.id);
    res.json(history);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
