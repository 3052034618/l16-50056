const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'data', 'db.json');

let db = {
  employees: [],
  vacation_types: [],
  vacation_balances: [],
  leave_applications: [],
  approval_records: [],
  attendances: [],
  makeup_cards: [],
  holidays: [],
  _counters: {
    employees: 0,
    vacation_types: 0,
    vacation_balances: 0,
    leave_applications: 0,
    approval_records: 0,
    attendances: 0,
    makeup_cards: 0,
    holidays: 0
  }
};

function load() {
  try {
    if (fs.existsSync(dataPath)) {
      const content = fs.readFileSync(dataPath, 'utf-8');
      db = JSON.parse(content);
    }
  } catch (e) {
    console.error('加载数据库失败:', e.message);
  }
}

function save() {
  try {
    const dir = path.dirname(dataPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(dataPath, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {
    console.error('保存数据库失败:', e.message);
  }
}

function nextId(table) {
  db._counters[table] = (db._counters[table] || 0) + 1;
  return db._counters[table];
}

function all(table) {
  return [...db[table]];
}

function get(table, id) {
  return db[table].find(row => row.id === id) || null;
}

function find(table, predicate) {
  return db[table].filter(predicate);
}

function findOne(table, predicate) {
  return db[table].find(predicate) || null;
}

function insert(table, data) {
  const id = nextId(table);
  const row = { id, ...data };
  db[table].push(row);
  save();
  return row;
}

function update(table, id, data) {
  const index = db[table].findIndex(row => row.id === id);
  if (index === -1) return null;
  db[table][index] = { ...db[table][index], ...data };
  save();
  return db[table][index];
}

function remove(table, id) {
  const index = db[table].findIndex(row => row.id === id);
  if (index === -1) return false;
  db[table].splice(index, 1);
  save();
  return true;
}

function removeWhere(table, predicate) {
  const before = db[table].length;
  db[table] = db[table].filter(row => !predicate(row));
  const removed = before - db[table].length;
  if (removed > 0) save();
  return removed;
}

function reset() {
  db = {
    employees: [],
    vacation_types: [],
    vacation_balances: [],
    leave_applications: [],
    approval_records: [],
    attendances: [],
    makeup_cards: [],
    holidays: [],
    _counters: {
      employees: 0,
      vacation_types: 0,
      vacation_balances: 0,
      leave_applications: 0,
      approval_records: 0,
      attendances: 0,
      makeup_cards: 0,
      holidays: 0
    }
  };
  save();
}

function count(table) {
  return db[table].length;
}

load();

module.exports = {
  all,
  get,
  find,
  findOne,
  insert,
  update,
  remove,
  removeWhere,
  reset,
  count,
  save,
  load
};
