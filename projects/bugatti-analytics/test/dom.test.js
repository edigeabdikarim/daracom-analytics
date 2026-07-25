const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const { loadFixtures } = require('./harness.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function htmlIds() {
  const ids = new Set();
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) ids.add(m[1]);
  return ids;
}

function referencedIds() {
  const ids = new Set();
  // $("someId") — единственный способ достучаться до элемента в этом файле
  for (const m of html.matchAll(/\$\("([^"]+)"\)/g)) ids.add(m[1]);
  return ids;
}

// Тело функции целиком, по балансу фигурных скобок.
// Регулярка тут не годится: она обрывается на первой закрывающей скобке
// в начале строки, и половина функции теряется.
function fnBody(name) {
  const i = html.indexOf('function ' + name + '(');
  if (i < 0) return null;
  const open = html.indexOf('{', i);
  let depth = 0;
  for (let j = open; j < html.length; j++) {
    if (html[j] === '{') depth++;
    else if (html[j] === '}') { depth--; if (depth === 0) return html.slice(i, j + 1); }
  }
  return null;
}

test('каждый $("id") из скрипта существует в разметке', () => {
  const have = htmlIds();
  const missing = [...referencedIds()].filter(id => !have.has(id));
  assert.deepStrictEqual(missing, [], 'скрипт обращается к несуществующим id: ' + missing.join(', '));
});

test('id уникальны', () => {
  const seen = {}, dupes = [];
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) {
    if (seen[m[1]]) dupes.push(m[1]); else seen[m[1]] = 1;
  }
  assert.deepStrictEqual(dupes, [], 'повторяющиеся id: ' + dupes.join(', '));
});

test('новые разделы объявлены во всех местах навигации', () => {
  for (const id of ['pageContest', 'pageMatrix', 'goContest', 'goMatrix']) {
    assert.ok(htmlIds().has(id), 'нет элемента ' + id);
  }
  // страницы гасятся при переходе
  const nav = html.match(/\["pageHome"[^\]]*\]/);
  assert.ok(nav, 'не найден список страниц в navigateTo');
  assert.ok(nav[0].includes('pageContest'), 'pageContest не гасится при навигации');
  assert.ok(nav[0].includes('pageMatrix'), 'pageMatrix не гасится при навигации');
  // разделы разрешены ролям
  assert.ok(/contest/.test(html.match(/var ROLE_CONFIG=\{[\s\S]*?\};/)[0]), 'contest не выдан ролям');
  assert.ok(/matrix/.test(html.match(/var ROLE_CONFIG=\{[\s\S]*?\};/)[0]), 'matrix не выдан ролям');
});

test('в файле нет отладочного вывода', () => {
  const script = html.slice(html.indexOf('<script>'));
  assert.ok(!/console\.log\(/.test(script), 'в index.html остался console.log');
});

test('renderContest реализован, а не заглушка', () => {
  const body = fnBody('renderContest');
  assert.ok(body, 'функция renderContest не найдена');
  assert.ok(body.length > 200, 'renderContest всё ещё пустая заглушка');
  assert.ok(body.includes('buildContestReport'), 'renderContest не вызывает расчёт');
  assert.ok(body.includes('contestRace'), 'renderContest не заполняет список гонки');
  assert.ok(body.includes('CONTEST_PRIZE'), 'renderContest не показывает призовой фонд');
});

test('toggleContestSeller реализован', () => {
  const body = fnBody('toggleContestSeller');
  assert.ok(body, 'функция toggleContestSeller не найдена');
  assert.ok(body.length > 150, 'toggleContestSeller всё ещё заглушка');
  assert.ok(body.includes('raceDetail'), 'toggleContestSeller не строит блок с брендами');
});

// Одного money( мало: призовой фонд рисуется как intF(CONTEST_PRIZE)+" ₸",
// значит и выручку можно вывести мимо money(). Сторожим сам источник — поле .sum
// из buildContestReport: в этих разделах к нему обращаться нечем.
test('в гонке и матрице не выводятся суммы выручки', () => {
  ['renderContest', 'toggleContestSeller', 'renderMatrix'].forEach(name => {
    const body = fnBody(name);
    assert.ok(body, 'функция ' + name + ' не найдена');
    assert.ok(!/money\(/.test(body),
      name + ' выводит денежные суммы — по спеке нельзя');
    assert.ok(!/\.sum\b/.test(body),
      name + ' обращается к полю .sum — суммы выручки по спеке нельзя');
  });
});

test('renderMatrix реализован, а не заглушка', () => {
  const body = fnBody('renderMatrix');
  assert.ok(body, 'функция renderMatrix не найдена');
  assert.ok(body.length > 200, 'renderMatrix всё ещё пустая заглушка');
  assert.ok(body.includes('buildBrandMatrix'), 'renderMatrix не вызывает расчёт');
  assert.ok(body.includes('matrixHead') && body.includes('matrixBody'), 'renderMatrix не заполняет таблицу');
  assert.ok(body.includes('total-row'), 'нет итоговой строки');
  assert.ok(!/money\(/.test(body), 'renderMatrix выводит денежные суммы — по спеке нельзя');
});

// ---------------------------------------------------------------------------
// Столкновение имён CSS-классов
// ---------------------------------------------------------------------------

// Склеивает содержимое строковых литералов кода, подставляя \x00 на месте
// выброшенных JS-выражений. Нужно потому, что значение атрибута может быть
// разрезано конкатенацией: '<div class="raceRow'+(cond?' foo':'')+'"'.
// Простая регулярка по такому коду увидит только «raceRow» и пропустит «foo».
function stringSoup(code) {
  let out = '', q = null;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (q) {
      if (c === '\\') { out += code[i + 1] || ''; i++; continue; }
      if (c === q) { q = null; out += '\x00'; continue; }
      out += c;
    } else if (c === '"' || c === "'") q = c;
  }
  return out;
}

const CSS_IDENT = /^[A-Za-z][\w-]*$/;

// Классы, которые код навешивает на элементы. rawMarkup=true — для кусков,
// где есть и статическая разметка (там class="..." лежит в тексте как есть).
function classesIn(code, rawMarkup) {
  const set = new Set();
  for (const m of stringSoup(code).matchAll(/class="([^"]*)"/g))
    m[1].split(/[\s\x00]+/).filter(c => CSS_IDENT.test(c)).forEach(c => set.add(c));
  if (rawMarkup) {
    for (const m of code.matchAll(/class="([^"]*)"/g))
      m[1].split(/\s+/).filter(c => CSS_IDENT.test(c)).forEach(c => set.add(c));
  }
  for (const m of code.matchAll(/\.className\s*=\s*["']([^"']*)["']/g))
    m[1].split(/\s+/).filter(c => CSS_IDENT.test(c)).forEach(c => set.add(c));
  for (const m of code.matchAll(/classList\.add\(\s*["']([^"']*)["']/g))
    if (CSS_IDENT.test(m[1])) set.add(m[1]);
  return set;
}

// Утилиты, которые разделы делят с остальным файлом осознанно: это оформление
// одного свойства (цвет, выравнивание, жирность итоговой строки), общее по всему
// дашборду. Список расширяется только руками — именно в этом смысл теста:
// случайно совпавшее имя должен заметить человек, а не планшет владельца.
const SHARED_UTILITY_CLASSES = new Set(['muted', 'right', 'total-row']);

test('классы разделов конкурса не пересекаются с чужими классами файла', () => {
  const owners = ['renderContest', 'renderMatrix', 'toggleContestSeller'];
  let rest = html;
  const mine = new Map(); // класс -> функция, которая его выдаёт
  for (const name of owners) {
    const body = fnBody(name);
    assert.ok(body, 'функция ' + name + ' не найдена');
    for (const c of classesIn(body)) if (!mine.has(c)) mine.set(c, name);
    rest = rest.replace(body, '');
  }
  const elsewhere = classesIn(rest, true);
  const clashes = [...mine.keys()]
    .filter(c => elsewhere.has(c) && !SHARED_UTILITY_CLASSES.has(c))
    .map(c => '.' + c + ' (из ' + mine.get(c) + ')');
  assert.deepStrictEqual(clashes, [],
    'эти классы уже заняты в файле под другое, чужие правила прилетят на строки разделов: ' +
    clashes.join(', ') + '. Дайте элементам собственное имя.');
});

// ---------------------------------------------------------------------------
// Поведение на мини-DOM
// ---------------------------------------------------------------------------

// Заглушки элементов: разделам хватает value/innerHTML/textContent/className
// и style.display. Настоящий DOM тут не нужен, а jsdom в проект тянуть незачем.
function makeDom() {
  const els = {};
  function el(id) {
    if (!els[id]) els[id] = {
      id: id, value: '', innerHTML: '', textContent: '', className: '',
      style: {}, classList: { add() {}, remove() {}, contains() { return false } },
    };
    return els[id];
  }
  return { $: el, el: el };
}

function varLine(name) {
  const m = html.match(new RegExp('^var ' + name + '=.*$', 'm'));
  if (!m) throw new Error('переменная ' + name + ' не найдена в index.html');
  return m[0];
}

function fn(name) {
  const b = fnBody(name);
  if (!b) throw new Error('функция ' + name + ' не найдена в index.html');
  return b;
}

// Выполняет перечисленные куски index.html в отдельном контексте с подставленными
// глобалями. Сверяем только строки, поэтому чужие интринсики контекста не мешают.
function runUi(parts, globals) {
  const ctx = vm.createContext(Object.assign({}, globals));
  vm.runInContext(parts.join('\n'), ctx);
  return ctx;
}

test('без строк онлайн-продаж оба раздела объясняют причину одним верным текстом', () => {
  const dom = makeDom();
  const ctx = runUi(
    [varLine('CONTEST_EMPTY_TEXT'), varLine('CONTEST_NO_ECOM_TEXT'),
      fn('contestEcomDataMissing'), fn('renderContest'), fn('renderMatrix')],
    { $: dom.$, STAFF_RAW: [], EMPL_RAW: [] });
  ctx.renderContest();
  ctx.renderMatrix();
  const race = dom.el('contestEmpty').innerHTML;
  const matrix = dom.el('matrixEmpty').innerHTML;
  assert.ok(race.length > 40, 'конкурс не объяснил, почему пусто');
  assert.strictEqual(dom.el('contestEmpty').style.display, '', 'объяснение не показано');
  assert.strictEqual(dom.el('matrixEmpty').style.display, '', 'объяснение не показано');
  assert.ok(!/рейтинг/i.test(matrix),
    'на странице «Бренды × продавцы» рейтинга нет — текст про рейтинг там неверен');
  assert.ok(!/не по чему/i.test(race), 'корявый оборот «не по чему» — надо «нечем»');
  assert.ok(/Обновить/.test(race) && /Обновить/.test(matrix),
    'сообщение не подсказывает, что делать');
});

test('карточка на главной гаснет ровно тогда же, когда разделы отказываются считать', () => {
  const fx = loadFixtures();
  const parts = ['hasSalesMeta', 'hasStaffMeta', 'hasFinanceMeta', 'hasMktMeta', 'hasEmplMeta',
    'contestEcomDataMissing', 'setStatus2', 'updateHomeStatuses', 'esc'].map(fn);
  const dom = makeDom();
  const base = {
    $: dom.$,
    hasCached: function () { return false },
    _loading: { sales: false, staff: false, finance: false, mkt: false, empl: false, contest: false, matrix: false },
    _errors: { sales: null, staff: null, finance: null, mkt: null, empl: null, contest: null, matrix: null },
    SALES_RAW: [], SALES_PLANS: [], SALES_META: {}, SALES_GAS_URL: 'u',
    STAFF_RAW: fx.staff, STAFF_PLANS: [], STAFF_META: { stores: ['Мира'] }, STAFF_GAS_URL: 'u',
    FINANCE_SUMMARY: [], FINANCE_META: {}, FINANCE_GAS_URL: 'u',
    MKT_RAW: [], MKT_META: {}, MKT_GAS_URL: 'u',
    EMPL_RAW: fx.empl, EMPL_PLANS: [], EMPL_META: { years: [2026] }, EMPL_GAS_URL: 'u',
  };
  const ctx = runUi(parts, base);

  // Данные на месте: карточка зелёная.
  ctx.updateHomeStatuses();
  assert.strictEqual(dom.el('contestStatusText').textContent, 'Загружено');
  assert.ok(/бренды \+ онлайн/.test(dom.el('contestStatusDetail').innerHTML));

  // Мета пришла из кэша, а строк нет: раздел в этом случае ничего не считает,
  // значит и карточка не имеет права рапортовать «Загружено».
  ctx.STAFF_RAW = [];
  ctx.updateHomeStatuses();
  for (const k of ['contest', 'matrix']) {
    assert.notStrictEqual(dom.el(k + 'StatusText').textContent, 'Загружено',
      'карточка «' + k + '» бодрится, хотя раздел данные считать отказывается');
    assert.ok(/онлайн-продаж/i.test(dom.el(k + 'StatusDetail').innerHTML),
      'карточка «' + k + '» не говорит, чего именно не хватает');
  }
});
