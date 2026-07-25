const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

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

test('в гонке не выводятся суммы выручки', () => {
  assert.ok(!/money\(/.test(fnBody('renderContest')),
    'renderContest выводит денежные суммы — по спеке нельзя');
  assert.ok(!/money\(/.test(fnBody('toggleContestSeller')),
    'раскрытие брендов выводит денежные суммы — по спеке нельзя');
});
