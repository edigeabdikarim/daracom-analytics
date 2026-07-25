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

// vm не кладёт const/let в глобальный объект: такое имя остаётся в лексической области
// скрипта, loadContestCore() вернёт по нему undefined и НЕ бросит ошибку. Тест потом падает
// невнятным «undefined is not a function» далеко от причины. Ловим на исходном
// тексте ядра — до выполнения, не полагаясь на то, какие имена уже реализованы.
// Проверка намеренно строгая (любая строка, начинающаяся с const/let, а не только
// верхний уровень): отличить верхний уровень от тела функции по тексту надёжно
// нельзя, а стиль index.html и так — var/function.
function assertNoBlockScoped(core) {
  const lines = core.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(const|let)\s+([A-Za-z_$][\w$]*)/);
    if (!m) continue;
    throw new Error(
      'Строка ' + (i + 1) + ' после маркера CONTEST CORE START объявляет «' + m[2] +
      '» через ' + m[1] + '. Внутри маркеров так нельзя: vm не отдаёт const/let наружу, ' +
      'имя не попадёт в песочницу и функция молча станет undefined. ' +
      'Объявляйте через var или function — как в остальном index.html.'
    );
  }
}

// Ядро выполняется в ЭТОМ контексте, а не в отдельном через vm.createContext.
// У отдельного контекста свои интринсики: его массивы и объекты наследуются от чужого
// Array.prototype, и assert.deepStrictEqual браковал их как «same structure but not
// reference-equal» при полностью совпадающих значениях. runInThisContext убирает границу
// реалма: объявления var/function из ядра становятся свойствами globalThis, его и отдаём
// как песочницу. Изоляция здесь нужна только от DOM, а не от процесса тестов.
function loadContestCore() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const core = extractCore(html);
  assertNoBlockScoped(core);
  const sandbox = globalThis;
  sandbox.EMPL_RAW = [];
  sandbox.STAFF_RAW = [];
  vm.runInThisContext(extractNorm(html) + '\n' + core);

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

module.exports = { loadContestCore, loadFixtures, extractCore, extractNorm, assertNoBlockScoped };
