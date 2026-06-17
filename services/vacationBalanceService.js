const db = require('../config/database');

const VacationBalanceService = {
  getBalance(employeeId, vacationTypeId, year) {
    const balance = db.findOne('vacation_balances', 
      b => b.employee_id === employeeId && b.vacation_type_id === vacationTypeId && b.year === year
    );

    if (!balance) return null;

    const vacationType = db.get('vacation_types', vacationTypeId);
    return {
      ...balance,
      vacation_type_name: vacationType ? vacationType.name : null,
      vacation_type_code: vacationType ? vacationType.code : null
    };
  },

  getBalancesByEmployee(employeeId, year) {
    const balances = db.find('vacation_balances',
      b => b.employee_id === employeeId && b.year === year
    ).sort((a, b) => a.vacation_type_id - b.vacation_type_id);

    return balances.map(b => {
      const vt = db.get('vacation_types', b.vacation_type_id);
      return {
        ...b,
        vacation_type_name: vt ? vt.name : null,
        vacation_type_code: vt ? vt.code : null,
        unit: vt ? vt.unit : 'day',
        available_days: b.total_days - b.used_days - b.frozen_days
      };
    });
  },

  initBalance(employeeId, vacationTypeId, year, totalDays) {
    const existing = db.findOne('vacation_balances',
      b => b.employee_id === employeeId && b.vacation_type_id === vacationTypeId && b.year === year
    );

    if (existing) {
      return existing.id;
    }

    const now = new Date().toISOString();
    const result = db.insert('vacation_balances', {
      employee_id: employeeId,
      vacation_type_id: vacationTypeId,
      year,
      total_days: totalDays,
      used_days: 0,
      frozen_days: 0,
      available_days: totalDays,
      created_at: now,
      updated_at: now
    });

    return result.id;
  },

  initEmployeeBalances(employeeId, year) {
    const vacationTypes = db.all('vacation_types');
    const balanceIds = [];

    for (const vt of vacationTypes) {
      const id = this.initBalance(employeeId, vt.id, year, vt.default_days);
      balanceIds.push(id);
    }

    return balanceIds;
  },

  freezeBalance(employeeId, vacationTypeId, year, days) {
    const balance = this.getBalance(employeeId, vacationTypeId, year);
    
    if (!balance) {
      throw new Error('假期额度记录不存在');
    }

    const available = balance.total_days - balance.used_days - balance.frozen_days;
    
    if (available < days) {
      throw new Error(`假期额度不足，可用${available}天，申请${days}天`);
    }

    const newFrozen = balance.frozen_days + days;
    db.update('vacation_balances', balance.id, {
      frozen_days: newFrozen,
      available_days: balance.total_days - balance.used_days - newFrozen,
      updated_at: new Date().toISOString()
    });

    return true;
  },

  deductFrozenBalance(employeeId, vacationTypeId, year, days) {
    const balance = this.getBalance(employeeId, vacationTypeId, year);
    
    if (!balance) {
      throw new Error('假期额度记录不存在');
    }

    if (balance.frozen_days < days) {
      throw new Error('冻结额度不足');
    }

    const newUsed = balance.used_days + days;
    const newFrozen = balance.frozen_days - days;
    db.update('vacation_balances', balance.id, {
      used_days: newUsed,
      frozen_days: newFrozen,
      available_days: balance.total_days - newUsed - newFrozen,
      updated_at: new Date().toISOString()
    });

    return true;
  },

  unfreezeBalance(employeeId, vacationTypeId, year, days) {
    const balance = this.getBalance(employeeId, vacationTypeId, year);
    
    if (!balance) {
      throw new Error('假期额度记录不存在');
    }

    if (balance.frozen_days < days) {
      throw new Error('冻结额度不足，无法解冻');
    }

    const newFrozen = balance.frozen_days - days;
    db.update('vacation_balances', balance.id, {
      frozen_days: newFrozen,
      available_days: balance.total_days - balance.used_days - newFrozen,
      updated_at: new Date().toISOString()
    });

    return true;
  },

  resetYearlyBalances(year) {
    const employees = db.all('employees');
    const vacationTypes = db.all('vacation_types');
    let count = 0;

    for (const emp of employees) {
      for (const vt of vacationTypes) {
        const existing = db.findOne('vacation_balances',
          b => b.employee_id === emp.id && b.vacation_type_id === vt.id && b.year === year
        );

        if (!existing) {
          this.initBalance(emp.id, vt.id, year, vt.default_days);
          count++;
        }
      }
    }

    return count;
  },

  adjustBalance(employeeId, vacationTypeId, year, days, reason) {
    const balance = this.getBalance(employeeId, vacationTypeId, year);
    
    if (!balance) {
      throw new Error('假期额度记录不存在');
    }

    const newTotal = balance.total_days + days;
    if (newTotal < 0) {
      throw new Error('调整后总额度不能为负数');
    }

    db.update('vacation_balances', balance.id, {
      total_days: newTotal,
      available_days: newTotal - balance.used_days - balance.frozen_days,
      updated_at: new Date().toISOString()
    });

    return true;
  }
};

module.exports = VacationBalanceService;
