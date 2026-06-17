const express = require('express');
const router = express.Router();
const VacationBalanceService = require('../services/vacationBalanceService');
const db = require('../config/database');

router.get('/employees/:employeeId/balances', (req, res) => {
  try {
    const { year } = req.query;
    const currentYear = year ? parseInt(year) : new Date().getFullYear();
    
    const balances = VacationBalanceService.getBalancesByEmployee(
      parseInt(req.params.employeeId), currentYear
    );
    res.json(balances);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/types', (req, res) => {
  try {
    const types = db.all('vacation_types').sort((a, b) => a.id - b.id);
    res.json(types);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/reset-yearly', (req, res) => {
  try {
    const { year } = req.body;
    const targetYear = year ? parseInt(year) : new Date().getFullYear();
    
    const count = VacationBalanceService.resetYearlyBalances(targetYear);
    res.json({ success: true, reset_count: count, year: targetYear });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/adjust', (req, res) => {
  try {
    const { employee_id, vacation_type_id, year, days, reason } = req.body;
    
    if (!employee_id || !vacation_type_id || !year || days === undefined) {
      return res.status(400).json({ error: '缺少必要参数' });
    }

    const result = VacationBalanceService.adjustBalance(
      parseInt(employee_id), parseInt(vacation_type_id), parseInt(year), parseFloat(days), reason
    );
    res.json({ success: result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
