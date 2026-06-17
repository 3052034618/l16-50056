const express = require('express');
const router = express.Router();
const StatisticsService = require('../services/statisticsService');

router.get('/leave/employees/:employeeId', (req, res) => {
  try {
    const { year } = req.query;
    const currentYear = year || new Date().getFullYear();
    
    const stats = StatisticsService.getLeaveStatistics(
      req.params.employeeId, parseInt(currentYear)
    );
    res.json(stats);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/leave/departments/:department', (req, res) => {
  try {
    const { year } = req.query;
    const currentYear = year || new Date().getFullYear();
    
    const stats = StatisticsService.getDepartmentLeaveStats(
      req.params.department, parseInt(currentYear)
    );
    res.json(stats);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/attendance/employees/:employeeId', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const stats = StatisticsService.getAttendanceStatistics(
      req.params.employeeId, start_date, end_date
    );
    res.json(stats);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/attendance/departments/:department', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const stats = StatisticsService.getDepartmentAttendanceStats(
      req.params.department, start_date, end_date
    );
    res.json(stats);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/attendance/employees/:employeeId/monthly', (req, res) => {
  try {
    const { year, month } = req.query;
    if (!year || !month) {
      return res.status(400).json({ error: '缺少年月参数' });
    }

    const report = StatisticsService.getMonthlyAttendanceReport(
      req.params.employeeId, parseInt(year), parseInt(month)
    );
    res.json(report);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/attendance/rate/:employeeId', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const rate = StatisticsService.getAttendanceRate(
      req.params.employeeId, start_date, end_date
    );
    res.json(rate);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/attendance/abnormal/departments/:department', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const list = StatisticsService.getAbnormalAttendanceList(
      req.params.department, start_date, end_date
    );
    res.json(list);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/leave-trend/employees/:employeeId', (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    if (!start_date || !end_date) {
      return res.status(400).json({ error: '缺少日期范围参数' });
    }

    const trend = StatisticsService.getLeaveTrend(
      req.params.employeeId, start_date, end_date
    );
    res.json(trend);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
