const express = require('express');
const router = express.Router();
const AttendanceService = require('../services/attendanceService');

router.post('/check-in', (req, res) => {
  try {
    const { employee_id, check_time } = req.body;
    if (!employee_id) {
      return res.status(400).json({ error: '缺少员工ID' });
    }

    const result = AttendanceService.checkIn(employee_id, check_time);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/check-out', (req, res) => {
  try {
    const { employee_id, check_time } = req.body;
    if (!employee_id) {
      return res.status(400).json({ error: '缺少员工ID' });
    }

    const result = AttendanceService.checkOut(employee_id, check_time);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/employees/:employeeId', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const records = AttendanceService.getAttendancesByEmployee(
      req.params.employeeId, start_date, end_date
    );
    res.json(records);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/departments/:department', (req, res) =>
 {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const records = AttendanceService.getAttendancesByDepartment(
      req.params.department, start_date, end_date
    );
    res.json(records);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/makeup-cards', (req, res) => {
  try {
    const { employee_id, attendance_id, type, makeup_time, reason } = req.body;
    if (!employee_id || !attendance_id || !type || !makeup_time) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const result = AttendanceService.requestMakeupCard(
      employee_id, attendance_id, type, makeup_time, reason
    );
    res.status(201).json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/approvers/:approverId/makeup-cards/pending', (req, res) => {
  try {
    const cards = AttendanceService.getPendingMakeupCards(req.params.approverId);
    res.json(cards);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/makeup-cards/:id/approve', (req, res) => {
  try {
    const { approver_id, comment } = req.body;
    if (!approver_id) {
      return res.status(400).json({ error: '缺少审批人ID' });
    }

    const result = AttendanceService.approveMakeupCard(req.params.id, approver_id, comment);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/makeup-cards/:id/reject', (req, res) => {
  try {
    const { approver_id, comment } = req.body;
    if (!approver_id) {
      return res.status(400).json({ error: '缺少审批人ID' });
    }

    const result = AttendanceService.rejectMakeupCard(req.params.id, approver_id, comment);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/employees/:employeeId/makeup-cards', (req, res) => {
  try {
    const { status } = req.query;
    const cards = AttendanceService.getMakeupCardsByEmployee(req.params.employeeId, status);
    res.json(cards);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
