// Вырезает расчётное ядро конкурса из index.html и выполняет его
// в изолированном контексте с подставленными данными.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const START = '// ===== CONTEST CORE START =====';
const END = '// ===== CONTEST CORE END =====';

function extractCore(html) {
  const a = html.indexOf(START);
  const b = html.indexOf(END);
  if (a < 0 || b < 0) throw new Error('Маркеры CONTEST CORE не найдены в index.html');
  if (b < a) throw new Error('Маркер END раньше START');
  return html.slice(a + START.length, b);
}

function extractNorm(html) {
  const m = html.match(/^function norm\(s\)\{.*\}$/m);
  if (!m) throw new Error('Функция norm не найдена в index.html');
  return m[0];
}

function loadContestCore() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sandbox = { EMPL_RAW: [], STAFF_RAW: [], console };
  vm.createContext(sandbox);
  vm.runInContext(extractNorm(html) + '\n' + extractCore(html), sandbox);

  sandbox.setData = function (emplRows, staffRows) {
    sandbox.EMPL_RAW = emplRows || [];
    sandbox.STAFF_RAW = staffRows || [];
  };
  return sandbox;
}

function loadFixtures() {
  const dir = path.join(ROOT, 'test', 'fixtures');
  return {
    empl: JSON.parse(fs.readFileSync(path.join(dir, 'empl_raw.json'), 'utf8')),
    staff: JSON.parse(fs.readFileSync(path.join(dir, 'staff_raw.json'), 'utf8')),
  };
}

module.exports = { loadContestCore, loadFixtures, extractCore, extractNorm };
