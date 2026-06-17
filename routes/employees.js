const express = require('express');
const router = express.Router();
const db = require('../config/database');

router.get('/', (req, res) => {
  try {
    const { department } = req.query;
    let employees = db.all('employees');

    if (department) {
      employees = employees.filter(e => e.department === department);
    }

    employees.sort((a, b) => a.id - b.id);
    res.json(employees);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const employee = db.get('employees', parseInt(req.params.id));
    if (!employee) {
      return res.status(404).json({ error: '员工不存在' });
    }

    const manager = employee.manager_id 
      ? db.get('employees', employee.manager_id)
      : null;

    const subordinates = db.find('employees', e => e.manager_id === employee.id);

    res.json({
      ...employee,
      manager: manager ? { id: manager.id, name: manager.name, position: manager.position } : null,
      subordinates
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/:id/approval-chain', (req, res) => {
  try {
    const { getApprovalChain } = require('../utils/common');
    const chain = getApprovalChain(parseInt(req.params.id));
    res.json(chain);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
