# Конкурс продавцов по брендам — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить в дашборд Bugatti Analytics два раздела — рейтинг конкурса продавцов по числу разных проданных брендов и матрицу «бренды × продавцы» по магазинам.

**Architecture:** Весь дашборд — один файл `index.html` (~138 КБ) с единственным тегом `<script>`. Расчётное ядро конкурса оформляется отдельной секцией внутри этого скрипта, обрамлённой маркерами-комментариями; node-тесты вырезают секцию по маркерам и выполняют её на снимках живых данных. Матрица строится поверх результата рейтинга, поэтому её итоговая строка сходится с рейтингом по построению, а не по совпадению.

**Tech Stack:** Ванильный ES5-совместимый JavaScript в одном HTML-файле, без сборки и зависимостей. Тесты — встроенный `node --test` (Node 24). Данные — два Google Apps Script эндпоинта, уже подключённые к дашборду.

## Global Constraints

- Спека: `docs/superpowers/specs/2026-07-25-bugatti-seller-brand-contest-design.md` — при расхождении плана и спеки прав документ спеки.
- Правится **только** `projects/bugatti-analytics/index.html`. Google Apps Script не трогаем.
- Новых сетевых запросов не добавляем: используются уже загружаемые `EMPL_RAW` и `STAFF_RAW`.
- Стиль кода — как в файле: `var`, `function`, без стрелок и шаблонных строк в правках существующих функций. В новом коде допустимы `Set`/`Array.prototype.fill`.
- Любой текст, видимый пользователю, — на русском.
- Суммы выручки в новых разделах не выводятся ни в каком виде.
- Никаких `console.log` в итоговом `index.html`.
- Тесты запускаются **голым** `node --test` из папки `projects/bugatti-analytics` — передача пути к папке на Windows/Node 24 даёт фантомный сбой.

---

## Структура файлов

| Файл | Ответственность |
|------|-----------------|
| `projects/bugatti-analytics/index.html` | весь дашборд: CSS, разметка, логика. Новое: секция `CONTEST CORE` с расчётом, две страницы, две карточки на главной |
| `projects/bugatti-analytics/test/fixtures/empl_raw.json` | снимок выгрузки с брендами, июнь–июль 2026 |
| `projects/bugatti-analytics/test/fixtures/staff_raw.json` | снимок выгрузки с флагом онлайн-продаж, июнь–июль 2026 |
| `projects/bugatti-analytics/test/harness.js` | вырезает расчётные функции из `index.html` и отдаёт их тесту |
| `projects/bugatti-analytics/test/contest.test.js` | тесты расчёта: рейтинг, матрица, правила зачёта |
| `projects/bugatti-analytics/test/dom.test.js` | тест целостности разметки: каждый `$("id")` из скрипта существует в HTML |
| `projects/bugatti-analytics/tools/make_fixtures.js` | одноразовая выгрузка фикстур из Google Apps Script |

---

### Task 1: Фикстуры и тестовый harness

Инфраструктура тестов. Без неё нечем проверять расчёт.

**Files:**
- Create: `projects/bugatti-analytics/tools/make_fixtures.js`
- Create: `projects/bugatti-analytics/test/fixtures/empl_raw.json`
- Create: `projects/bugatti-analytics/test/fixtures/staff_raw.json`
- Create: `projects/bugatti-analytics/test/harness.js`
- Create: `projects/bugatti-analytics/.gitignore`

**Interfaces:**
- Consumes: ничего
- Produces: `harness.js` экспортирует `loadContestCore()` → объект с полями `contestSeller`, `contestStore`, `contestRowKey`, `contestEcomKeys`, `contestRows`, `buildContestReport`, `buildBrandMatrix`, `setData(emplRows, staffRows)`

- [ ] **Step 1: Написать скрипт выгрузки фикстур**

Создать `projects/bugatti-analytics/tools/make_fixtures.js`:

```js
// Одноразовая выгрузка снимков данных для тестов.
// Запуск: node tools/make_fixtures.js <код доступа>
// Оставляет только июнь и июль 2026 — этого хватает для всех проверок.
const fs = require('fs');
const path = require('path');

const EMPL_URL = "https://script.google.com/macros/s/AKfycbyBFWHYkgFWineuAq4_4Ek6e6r948QuqxZb2_63Gdc-1iWmOGMJQJtCfBD5FuyP2xdo/exec";
const STAFF_URL = "https://script.google.com/macros/s/AKfycbx8gTv-eyFMqJNsoM2Es2uj9NCFv_8cwo26Evcrlib8j1ESEhwIp2ZDPN6KJ-YCAIQY/exec";
const CODE = process.argv[2];
const KEEP = [[2026, 6], [2026, 7]];

if (!CODE) { console.error('Укажи код доступа: node tools/make_fixtures.js <код>'); process.exit(1); }

async function pull(url) {
  const r = await fetch(url, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ entity: "raw", accessCode: CODE }),
  });
  const j = JSON.parse(await r.text());
  if (!j || j.ok !== true) throw new Error('Выгрузка не удалась: ' + JSON.stringify(j).slice(0, 200));
  return j.rows || [];
}

function keep(rows) {
  return rows.filter(r => KEEP.some(([y, m]) => Number(r.year) === y && Number(r.monthNum) === m));
}

(async () => {
  const dir = path.join(__dirname, '..', 'test', 'fixtures');
  fs.mkdirSync(dir, { recursive: true });

  const empl = keep(await pull(EMPL_URL));
  const staff = keep(await pull(STAFF_URL));

  fs.writeFileSync(path.join(dir, 'empl_raw.json'), JSON.stringify(empl));
  fs.writeFileSync(path.join(dir, 'staff_raw.json'), JSON.stringify(staff));
  console.log('empl_raw.json:', empl.length, 'строк');
  console.log('staff_raw.json:', staff.length, 'строк');
})();
```

- [ ] **Step 2: Выгрузить фикстуры**

Run: `cd projects/bugatti-analytics && node tools/make_fixtures.js 19491952`

Expected: `empl_raw.json: 5896 строк` и `staff_raw.json: 5896 строк` (июнь 3165 + июль 2731).

Если числа отличаются — данные в таблице обновились с 2026-07-25. Это нормально, но тогда эталонные числа в Task 3 и Task 4 надо пересчитать: временно добавить в тест вывод фактического топ-5 и сверить с владельцем, прежде чем зашивать новые эталоны.

- [ ] **Step 3: Закрыть от git тяжёлые артефакты**

Создать `projects/bugatti-analytics/.gitignore`:

```
tmp_*
*.local.json
```

Фикстуры **не** игнорируем — они нужны в репозитории, чтобы тесты работали у любого.

- [ ] **Step 4: Написать harness**

Создать `projects/bugatti-analytics/test/harness.js`:

```js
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
```

- [ ] **Step 5: Проверить, что harness падает с понятной ошибкой**

Маркеров в `index.html` пока нет, поэтому harness обязан сообщить об этом внятно.

Run: `cd projects/bugatti-analytics && node -e "require('./test/harness').loadContestCore()"`

Expected: падение с текстом `Маркеры CONTEST CORE не найдены в index.html`. Именно это сообщение, а не `undefined is not a function` — если текст другой, harness написан неверно.

- [ ] **Step 6: Commit**

```bash
git add projects/bugatti-analytics/tools/make_fixtures.js projects/bugatti-analytics/test/harness.js projects/bugatti-analytics/test/fixtures/ projects/bugatti-analytics/.gitignore
git commit -m "test(bugatti): фикстуры и harness для конкурса продавцов"
```

---

### Task 2: Отбор строк по правилам зачёта

Ядро: какие продажи вообще участвуют в конкурсе.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — вставить секцию `CONTEST CORE` перед строкой `function creditedAmt(r){` (сейчас строка 918)
- Create: `projects/bugatti-analytics/test/contest.test.js`

**Interfaces:**
- Consumes: `loadContestCore()`, `loadFixtures()` из Task 1; глобальные `EMPL_RAW`, `STAFF_RAW`; функцию `norm(s)` из `index.html`
- Produces:
  - `contestSeller(name) → string` — имя после склейки псевдонимов
  - `contestStore(name) → string` — магазин после объединения Астаны
  - `contestRowKey(row) → string` — ключ связывания двух выгрузок
  - `contestEcomKeys() → object` — словарь ключей онлайн-продаж, значение `1`
  - `contestRows(year, month) → array` — строки, прошедшие все фильтры зачёта

- [ ] **Step 1: Написать падающий тест**

Создать `projects/bugatti-analytics/test/contest.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { loadContestCore, loadFixtures } = require('./harness');

const core = loadContestCore();
const fx = loadFixtures();
core.setData(fx.empl, fx.staff);

test('склейка имён продавцов', () => {
  assert.strictEqual(core.contestSeller('АСЕМГУЛЬ АСТАНА'), 'Асемгуль Ж. Астана');
  assert.strictEqual(core.contestSeller('Жасмин Астана'), 'Жасмин Е. Астана');
  assert.strictEqual(core.contestSeller('феруза'), 'Феруза А.');
  assert.strictEqual(core.contestSeller('Данияр'), 'Данияр Т.');
  assert.strictEqual(core.contestSeller('Айлен'), 'Айлен А.');
  // разные люди — не склеивать
  assert.strictEqual(core.contestSeller('Мадина М.'), 'Мадина М.');
  assert.strictEqual(core.contestSeller('Сауле Ж.'), 'Сауле Ж.');
  assert.strictEqual(core.contestSeller('Зарина К.'), 'Зарина К.');
});

test('объединение магазинов Астаны', () => {
  assert.strictEqual(core.contestStore('Above Астана'), 'Астана');
  assert.strictEqual(core.contestStore('Астана'), 'Астана');
  // отдельный магазин, не трогаем
  assert.strictEqual(core.contestStore('Above&Beyond'), 'Above&Beyond');
  assert.strictEqual(core.contestStore('Аутлет'), 'Аутлет');
});

test('ключ связывания находит онлайн-продажи', () => {
  const keys = core.contestEcomKeys();
  const n = Object.keys(keys).length;
  // в июне+июле 2026 — 54 уникальных ключа онлайн-продаж, им соответствует 56 строк
  assert.strictEqual(n, 54, 'изменилось число онлайн-продаж в фикстурах');
  const online = fx.empl.filter(r => keys[core.contestRowKey(r)]);
  assert.ok(online.length >= n, 'часть онлайн-строк не нашлась в выгрузке с брендами');
  assert.ok(online.every(r => String(r.brand || '').trim() || String(r.parent) === 'Сертификат'),
    'у онлайн-строки нет бренда и это не сертификат');
});

test('contestRows отсеивает всё, что не участвует', () => {
  const rows = core.contestRows(2026, 7);
  assert.ok(rows.length > 0, 'за июль ничего не отобралось');
  const ecom = core.contestEcomKeys();
  for (const r of rows) {
    assert.strictEqual(Number(r.year), 2026);
    assert.strictEqual(Number(r.monthNum), 7);
    assert.ok(Number(r.sellersInCheck) <= 1, 'просочился коллективный чек');
    assert.notStrictEqual(String(r.parent).toLowerCase(), 'сертификат');
    assert.ok(String(r.brand || '').trim(), 'просочилась строка без бренда');
    assert.ok(!ecom[core.contestRowKey(r)], 'просочилась онлайн-продажа');
    assert.notStrictEqual(String(r.seller).trim().toLowerCase(), 'удаленный в');
  }
});

test('contestRows оставляет возвраты — они нужны для вычета', () => {
  const rows = core.contestRows(2026, 7);
  const ret = rows.filter(r => String(r.operation).trim() === 'Возврат');
  assert.ok(ret.length > 0, 'возвраты потерялись, вычитать будет нечего');
});
```

- [ ] **Step 2: Запустить тест, убедиться что падает**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `Маркеры CONTEST CORE не найдены в index.html`.

- [ ] **Step 3: Вставить секцию CONTEST CORE в index.html**

Найти в `index.html` строку `function creditedAmt(r){` (около строки 918) и вставить **перед** ней:

```js
// ===== CONTEST CORE START =====
// Конкурс продавцов по брендам. Спека:
// docs/superpowers/specs/2026-07-25-bugatti-seller-brand-contest-design.md
var CONTEST_PRIZE=50000;
// Один человек, записанный в таблице по-разному
var CONTEST_SELLER_ALIAS={"асемгуль астана":"Асемгуль Ж. Астана","жасмин астана":"Жасмин Е. Астана","феруза":"Феруза А.","данияр":"Данияр Т.","айлен":"Айлен А."};
// Мусорная запись-продавец
var CONTEST_SELLER_SKIP={"удаленный в":1};
// Астана и Above Астана — одна команда
var CONTEST_STORE_ALIAS={"above астана":"Астана"};

function contestSeller(s){var n=norm(s);return CONTEST_SELLER_ALIAS[n]||String(s||"").trim()}
function contestStore(s){var n=norm(s);return CONTEST_STORE_ALIAS[n]||String(s||"").trim()}

// Бренд есть только в EMPL_RAW, флаг онлайн-продажи — только в STAFF_RAW.
// Обе выгрузки читают одну таблицу, строки сходятся по этому ключу один-в-один.
function contestRowKey(r){
  return [String(r.checkNumber||"").trim(),norm(r.parent),norm(r.seller),
    Math.round(Number(r.salesAmount)||0),Number(r.year),Number(r.monthNum),
    String(r.operation||"").trim()].join("|");
}
function contestEcomKeys(){
  var s={};
  (typeof STAFF_RAW!=="undefined"?STAFF_RAW:[]).forEach(function(r){
    if(Number(r.ecom))s[contestRowKey(r)]=1;
  });
  return s;
}
// Строки, участвующие в зачёте. Возвраты остаются — их вычитают дальше.
function contestRows(y,m){
  var ecom=contestEcomKeys();
  return (typeof EMPL_RAW!=="undefined"?EMPL_RAW:[]).filter(function(r){
    if(Number(r.year)!==y||Number(r.monthNum)!==m)return false;
    if(norm(r.parent)==="сертификат")return false;
    if(Number(r.sellersInCheck)>1)return false;
    if(!String(r.brand||"").trim())return false;
    if(CONTEST_SELLER_SKIP[norm(r.seller)])return false;
    if(ecom[contestRowKey(r)])return false;
    return true;
  });
}
// ===== CONTEST CORE END =====
```

- [ ] **Step 4: Запустить тест, убедиться что проходит**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 5 тестов.

- [ ] **Step 5: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/contest.test.js
git commit -m "feat(contest): отбор строк по правилам зачёта конкурса"
```

---

### Task 3: Рейтинг продавцов

Считает места, включая делёж при равенстве.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — дописать функцию внутрь секции `CONTEST CORE`, перед маркером `END`
- Modify: `projects/bugatti-analytics/test/contest.test.js` — дописать тесты в конец

**Interfaces:**
- Consumes: `contestRows`, `contestSeller`, `contestStore` из Task 2
- Produces: `buildContestReport(year, month, storeFilter) → object`:
  ```
  {
    rows: [{place, seller, store, brands, units, sum, brandList:[{brand, qty}]}],
    participants: number,
    maxBrands: number,
    leader: object|null
  }
  ```
  `storeFilter` — название магазина или `"__all__"` / пустая строка для всей сети.
  `rows` отсортирован по убыванию `brands`, затем `units`, затем `sum`.

- [ ] **Step 1: Написать падающий тест**

Дописать в конец `projects/bugatti-analytics/test/contest.test.js`:

```js
test('рейтинг июля: эталонный топ-5', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const top = rep.rows.slice(0, 5).map(r => [r.place, r.seller, r.brands, r.units]);
  assert.deepStrictEqual(top, [
    [1, 'Зарина К.', 42, 89],
    [2, 'Сулейменова Жанара', 39, 106],
    [3, 'Маргарита Б.', 38, 82],
    [3, 'Гаухар Е.', 38, 72],
    [5, 'Нурайлым Б.', 36, 71],
  ]);
  assert.strictEqual(rep.participants, 39);
  assert.strictEqual(rep.maxBrands, 42);
  assert.strictEqual(rep.leader.seller, 'Зарина К.');
});

test('рейтинг июня: эталонный топ-2 и делёж пятого места', () => {
  const rep = core.buildContestReport(2026, 6, '__all__');
  const top2 = rep.rows.slice(0, 2).map(r => [r.place, r.seller, r.brands]);
  assert.deepStrictEqual(top2, [[1, 'Айгерим', 41], [2, 'Рауза', 40]]);
  const fifth = rep.rows.filter(r => r.place === 5).map(r => r.seller);
  assert.deepStrictEqual(fifth, ['Сауле Ж.', 'Зарина К.']);
  assert.strictEqual(rep.participants, 39);
});

test('после делёжа места следующее место пропускается', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const places = rep.rows.map(r => r.place);
  // 1,2,3,3,5 — четвёртого места нет
  assert.strictEqual(places[2], 3);
  assert.strictEqual(places[3], 3);
  assert.strictEqual(places[4], 5);
  // место никогда не убывает и не превышает номер строки
  rep.rows.forEach((r, i) => {
    assert.ok(r.place <= i + 1, 'место больше порядкового номера');
    if (i > 0) assert.ok(r.place >= rep.rows[i - 1].place, 'места пошли вспять');
  });
});

test('возврат снимает бренд, если продажа была единственной', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const zarina = rep.rows.find(r => r.seller === 'Зарина К.');
  // AZUMA продана один раз и в том же месяце возвращена
  assert.ok(!zarina.brandList.some(b => b.brand === 'AZUMA'),
    'возвращённый бренд остался в зачёте');
  // в списке брендов не должно быть нулей и минусов
  assert.ok(zarina.brandList.every(b => b.qty > 0), 'в brandList просочилось не-положительное количество');
  assert.strictEqual(zarina.brandList.length, zarina.brands, 'brands не совпадает с длиной brandList');
});

test('онлайн-продажи не идут в зачёт', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const margarita = rep.rows.find(r => r.seller === 'Маргарита Б.');
  // у неё 14 онлайн-продаж за июль, без них 38 брендов вместо 40
  assert.strictEqual(margarita.brands, 38);
});

test('магазин продавца — где у него больше всего продаж', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const byName = {};
  rep.rows.forEach(r => { byName[r.seller] = r.store; });
  assert.strictEqual(byName['Зарина К.'], 'Аутлет');
  assert.strictEqual(byName['Гаухар Е.'], 'Мира');
  // Магда работала в обеих точках Астаны — после объединения магазин один
  assert.strictEqual(byName['Магда'], 'Астана');
  // Above Астана не должен появиться ни у кого
  assert.ok(!Object.values(byName).includes('Above Астана'), 'Above Астана не объединился');
});

test('склеенные продавцы встречаются в рейтинге один раз', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const names = rep.rows.map(r => r.seller);
  assert.strictEqual(new Set(names).size, names.length, 'в рейтинге есть дубли продавцов');
  assert.ok(!names.includes('АСЕМГУЛЬ АСТАНА'));
  assert.ok(!names.includes('Жасмин Астана'));
  assert.ok(!names.includes('удаленный в'));
});

test('фильтр по магазину пересчитывает места внутри списка', () => {
  const rep = core.buildContestReport(2026, 7, 'Аутлет');
  assert.ok(rep.rows.length > 0);
  assert.ok(rep.rows.every(r => r.store === 'Аутлет'));
  assert.strictEqual(rep.rows[0].place, 1);
  assert.strictEqual(rep.rows[0].seller, 'Зарина К.');
  // число брендов от фильтра не меняется — меняются только места
  const all = core.buildContestReport(2026, 7, '__all__');
  const zAll = all.rows.find(r => r.seller === 'Зарина К.').brands;
  assert.strictEqual(rep.rows[0].brands, zAll);
});

test('бренды продавца отсортированы по убыванию количества', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const bl = rep.rows[0].brandList;
  for (let i = 1; i < bl.length; i++) {
    assert.ok(bl[i - 1].qty >= bl[i].qty, 'brandList не отсортирован');
  }
  assert.strictEqual(bl[0].brand, 'H&BLANE');
  assert.strictEqual(bl[0].qty, 11);
});

test('пустой период возвращает пустой отчёт, а не падает', () => {
  const rep = core.buildContestReport(2026, 1, '__all__');
  assert.deepStrictEqual(rep.rows, []);
  assert.strictEqual(rep.participants, 0);
  assert.strictEqual(rep.maxBrands, 0);
  assert.strictEqual(rep.leader, null);
});
```

- [ ] **Step 2: Запустить тесты, убедиться что падают**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `core.buildContestReport is not a function`.

- [ ] **Step 3: Реализовать buildContestReport**

Вставить в `index.html` внутрь секции `CONTEST CORE`, **перед** строкой `// ===== CONTEST CORE END =====`:

```js
// Рейтинг конкурса. storeFilter: название магазина либо "__all__"/"" — вся сеть.
function buildContestReport(y,m,storeFilter){
  var agg={};
  contestRows(y,m).forEach(function(r){
    var s=contestSeller(r.seller),b=String(r.brand||"").trim(),st=contestStore(r.store);
    var d=String(r.operation||"").trim()==="Продажа"?1:-1;
    if(!agg[s])agg[s]={seller:s,brand:{},units:0,sum:0,stores:{}};
    var a=agg[s];
    a.brand[b]=(a.brand[b]||0)+d;
    a.units+=d;
    // Знак уже вшит в данные: у возвратов salesAmount отрицательный.
    // Домножать на d нельзя — знак перевернётся второй раз.
    a.sum+=(Number(r.salesAmount)||0);
    if(d>0)a.stores[st]=(a.stores[st]||0)+1;
  });
  var list=Object.keys(agg).map(function(s){
    var a=agg[s];
    var bl=Object.keys(a.brand).filter(function(b){return a.brand[b]>0})
      .map(function(b){return{brand:b,qty:a.brand[b]}})
      .sort(function(x,z){return z.qty-x.qty||x.brand.localeCompare(z.brand,"ru")});
    var st=Object.keys(a.stores).sort(function(x,z){return a.stores[z]-a.stores[x]})[0]||"—";
    return{seller:a.seller,store:st,brands:bl.length,units:a.units,sum:Math.round(a.sum),brandList:bl};
  }).filter(function(x){return x.brands>0});
  if(storeFilter&&storeFilter!=="__all__"){
    // x.store уже прошёл через contestStore — фильтр надо привести к тому же виду,
    // иначе запрос по «Above Астана» вернёт пустой список
    var stf=norm(contestStore(storeFilter));
    list=list.filter(function(x){return norm(x.store)===stf});
  }
  list.sort(function(a,b){return b.brands-a.brands||b.units-a.units||b.sum-a.sum});
  var place=0;
  list.forEach(function(x,i){
    if(i===0||x.brands!==list[i-1].brands)place=i+1;
    x.place=place;
  });
  return{rows:list,participants:list.length,
    maxBrands:list.length?list[0].brands:0,
    leader:list.length?list[0]:null};
}
```

- [ ] **Step 4: Запустить тесты, убедиться что проходят**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 15 тестов.

Если эталонные числа не сошлись — сначала проверить, совпадает ли количество строк в фикстурах с ожидаемым из Task 1 Step 2. Расхождение в числах при расхождении в строках означает, что данные в таблице обновились: тогда пересчитать эталоны и согласовать с владельцем, а не подгонять код.

- [ ] **Step 5: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/contest.test.js
git commit -m "feat(contest): рейтинг продавцов с делёжем мест"
```

---

### Task 4: Матрица «бренды × продавцы»

Строится поверх рейтинга — поэтому итоги сходятся по построению.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — дописать функцию внутрь секции `CONTEST CORE`, перед маркером `END`
- Modify: `projects/bugatti-analytics/test/contest.test.js` — дописать тесты в конец

**Interfaces:**
- Consumes: `buildContestReport` из Task 3
- Produces: `buildBrandMatrix(year, month, storeFilter) → object`:
  ```
  {
    sellers: [{seller, brands}],          // порядок = порядок столбцов
    rows: [{brand, total, cells:[number]}], // cells по индексу sellers, 0 = не продавал
    totals: [number]                       // число брендов у каждого продавца
  }
  ```
  Строки отсортированы по убыванию `total`.

- [ ] **Step 1: Написать падающий тест**

Дописать в конец `projects/bugatti-analytics/test/contest.test.js`:

```js
test('матрица Аутлета: размерность и содержимое', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  assert.strictEqual(mx.sellers.length, 6, 'ожидалось 6 продавцов Аутлета');
  assert.strictEqual(mx.sellers[0].seller, 'Зарина К.');
  assert.strictEqual(mx.rows.length, 69, 'ожидалось 69 брендов в Аутлете');
  const first = mx.rows[0];
  assert.strictEqual(first.cells.length, mx.sellers.length, 'ширина строки не равна числу столбцов');
  assert.ok(first.total >= mx.rows[mx.rows.length - 1].total, 'бренды не отсортированы по убыванию');
});

test('итоговая строка матрицы сходится с рейтингом', () => {
  ['Аутлет', 'Астана', 'Мира', 'Абайка', 'Есентай', 'Above&Beyond'].forEach(store => {
    const mx = core.buildBrandMatrix(2026, 7, store);
    const rep = core.buildContestReport(2026, 7, store);
    assert.deepStrictEqual(mx.totals, rep.rows.map(r => r.brands),
      'итоги матрицы разошлись с рейтингом: ' + store);
    assert.deepStrictEqual(mx.sellers.map(s => s.seller), rep.rows.map(r => r.seller),
      'порядок столбцов разошёлся с рейтингом: ' + store);
  });
});

test('сумма ячеек строки равна total бренда', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  mx.rows.forEach(r => {
    const s = r.cells.reduce((a, b) => a + b, 0);
    assert.strictEqual(s, r.total, 'сумма ячеек не сошлась с total у ' + r.brand);
  });
});

test('число ненулевых ячеек в столбце равно числу брендов продавца', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  mx.sellers.forEach((s, i) => {
    const filled = mx.rows.filter(r => r.cells[i] > 0).length;
    assert.strictEqual(filled, s.brands, 'столбец не сошёлся у ' + s.seller);
  });
});

test('матрица всей сети собирается целиком', () => {
  const mx = core.buildBrandMatrix(2026, 7, '__all__');
  assert.strictEqual(mx.sellers.length, 39);
  assert.strictEqual(mx.rows.length, 126, 'ожидалось 126 брендов по сети');
  assert.strictEqual(mx.totals[0], 42);
});

test('пустой период даёт пустую матрицу', () => {
  const mx = core.buildBrandMatrix(2026, 1, '__all__');
  assert.deepStrictEqual(mx.sellers, []);
  assert.deepStrictEqual(mx.rows, []);
  assert.deepStrictEqual(mx.totals, []);
});
```

- [ ] **Step 2: Запустить тесты, убедиться что падают**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `core.buildBrandMatrix is not a function`.

- [ ] **Step 3: Реализовать buildBrandMatrix**

Вставить в `index.html` внутрь секции `CONTEST CORE`, **перед** строкой `// ===== CONTEST CORE END =====`:

```js
// Матрица бренды × продавцы. Столбцы и итоги берутся из рейтинга,
// поэтому нижняя строка матрицы всегда сходится с «Гонкой».
function buildBrandMatrix(y,m,storeFilter){
  var rep=buildContestReport(y,m,storeFilter);
  var sellers=rep.rows;
  var brands={};
  sellers.forEach(function(s,i){
    s.brandList.forEach(function(b){
      if(!brands[b.brand]){
        var cells=[];for(var k=0;k<sellers.length;k++)cells.push(0);
        brands[b.brand]={brand:b.brand,total:0,cells:cells};
      }
      brands[b.brand].cells[i]=b.qty;
      brands[b.brand].total+=b.qty;
    });
  });
  var rows=Object.keys(brands).map(function(b){return brands[b]})
    .sort(function(a,b){return b.total-a.total||a.brand.localeCompare(b.brand,"ru")});
  return{
    sellers:sellers.map(function(s){return{seller:s.seller,brands:s.brands}}),
    rows:rows,
    totals:sellers.map(function(s){return s.brands})
  };
}
```

- [ ] **Step 4: Запустить тесты, убедиться что проходят**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 21 тест.

- [ ] **Step 5: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/contest.test.js
git commit -m "feat(contest): матрица бренды × продавцы"
```

---

### Task 5: Каркас двух разделов — карточки, страницы, навигация, роли

Расчёт готов, теперь его надо показать. Задача даёт работающие пустые страницы с рабочей навигацией.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — CSS (около строки 169), разметка главной (после строки 237), две новые страницы (после строки 313), `ROLE_CONFIG` (строка 374), `pageToReportKey` (строка 492), `navigateTo` (строки 503, 511), `updateHomeStatuses` (около строки 537), `wireUI` (строки 417–427), `applyRoleUI` (строка 1313)
- Create: `projects/bugatti-analytics/test/dom.test.js`

**Interfaces:**
- Consumes: `buildContestReport`, `buildBrandMatrix` из Task 3–4
- Produces: страницы `pageContest` и `pageMatrix`; функции `buildContestSel(keep)`, `buildMatrixSel(keep)`, `contestStoreList()`; заглушки `renderContest()`, `renderMatrix()`

- [ ] **Step 1: Написать тест целостности разметки**

Этот тест ловит классическую ошибку: JS обращается к `$("id")`, которого нет в HTML — кнопка молча мертва.

Создать `projects/bugatti-analytics/test/dom.test.js`:

```js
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
```

- [ ] **Step 2: Запустить тест, убедиться что падает**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `нет элемента pageContest`.

- [ ] **Step 3: Добавить CSS новых цветов и полос гонки**

Найти строку с `.homeCard.amber:hover` (около строки 169) и добавить **после** неё:

```css
    .homeCard.rose:hover{border-color:rgba(244,63,94,.4)}.homeCard.rose::before{background:linear-gradient(90deg,transparent,rgba(244,63,94,.25),transparent)}
    .homeCard.cyan:hover{border-color:rgba(6,182,212,.4)}.homeCard.cyan::before{background:linear-gradient(90deg,transparent,rgba(6,182,212,.25),transparent)}
    .btn.accent-rose{border-color:rgba(244,63,94,.4);background:linear-gradient(135deg,rgba(244,63,94,.28),rgba(244,63,94,.10))}
    .btn.accent-cyan{border-color:rgba(6,182,212,.4);background:linear-gradient(135deg,rgba(6,182,212,.28),rgba(6,182,212,.10))}
    .raceRow{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:var(--radius);cursor:pointer;transition:var(--transition)}
    .raceRow:hover{background:var(--surface2)}
    .racePlace{flex:0 0 52px;font-size:13px;font-weight:800;color:var(--muted)}
    .raceRow.top .racePlace{color:var(--text)}
    .raceName{flex:0 0 190px;font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .raceStore{flex:0 0 110px;font-size:11px;color:var(--muted2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .raceBarWrap{flex:1 1 auto;height:12px;border-radius:99px;background:var(--surface2);overflow:hidden;min-width:60px}
    .raceBar{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,rgba(244,63,94,.75),rgba(244,63,94,.35))}
    .raceVal{flex:0 0 64px;text-align:right;font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
    .raceDetail{padding:2px 12px 14px 64px;display:flex;flex-wrap:wrap;gap:8px}
    .raceChip{border:1px solid var(--stroke2);border-radius:var(--radius-pill);padding:5px 11px;font-size:11px;font-weight:700;color:var(--text2);background:var(--surface)}
    .raceChip b{color:var(--muted);font-weight:700;margin-left:5px}
    .matrixTable td:first-child,.matrixTable th:first-child{position:sticky;left:0;z-index:2;background:var(--surface);text-align:left}
    .matrixTable td.zero{color:var(--muted2)}
    @media(max-width:900px){.raceName{flex-basis:120px}.raceStore{display:none}}
```

- [ ] **Step 4: Добавить две карточки на главный экран**

Найти строку с `id="goEcom"` (строка 237) и добавить **после** неё:

```html
      <div class="homeCard rose" id="goContest"><span class="icon">🏆</span><div class="cardTitle">Конкурс продавцов</div><div class="cardDesc">Гонка за брендами: кто продал товары наибольшего числа разных брендов</div><div class="cardStatus"><div class="statusLine"><span class="statusDot" id="contestStatusDot"></span><span id="contestStatusText">Не загружено</span></div><div class="statusDetail" id="contestStatusDetail"></div></div></div>
      <div class="homeCard cyan" id="goMatrix"><span class="icon">📋</span><div class="cardTitle">Бренды × продавцы</div><div class="cardDesc">Матрица: кто какие бренды продавал, по магазинам</div><div class="cardStatus"><div class="statusLine"><span class="statusDot" id="matrixStatusDot"></span><span id="matrixStatusText">Не загружено</span></div><div class="statusDetail" id="matrixStatusDetail"></div></div></div>
```

- [ ] **Step 5: Добавить разметку двух страниц**

Найти закрывающий `</div>` страницы `pageEcom` (около строки 313, сразу перед `<!-- EMPLOYEES -->`) и вставить **после** него:

```html
  <!-- CONTEST -->
  <div class="page" id="pageContest">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px"><button class="backBtn" id="contestBack" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>Назад</button></div>
    <div class="controls"><select id="contestYearSel" class="sel"></select><select id="contestMonthSel" class="sel"></select><select id="contestStoreSel" class="sel"></select><button class="btn accent-rose" id="contestRefreshBtn">Обновить</button></div>
    <div class="grid" id="contestKpi"></div>
    <div class="section"><h2>Рейтинг по числу разных брендов</h2><div id="contestRace"></div>
      <p class="muted" style="font-size:12px;margin-top:8px">В зачёт идут только личные продажи, где в чеке один продавец. Возвраты вычитаются, онлайн-продажи и сертификаты не учитываются. Нажмите на строку, чтобы увидеть бренды продавца.</p>
    </div>
    <div id="contestEmpty" class="emptyState" style="display:none">За выбранный месяц нет продаж, попадающих в зачёт.</div>
  </div>

  <!-- BRAND MATRIX -->
  <div class="page" id="pageMatrix">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px"><button class="backBtn" id="matrixBack" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>Назад</button></div>
    <div class="controls"><select id="matrixYearSel" class="sel"></select><select id="matrixMonthSel" class="sel"></select><select id="matrixStoreSel" class="sel"></select><button class="btn accent-cyan" id="matrixRefreshBtn">Обновить</button></div>
    <div class="section"><h2>Кто какие бренды продавал</h2><div class="tableWrap"><div class="scrollX"><table class="wideTable matrixTable"><thead><tr id="matrixHead"></tr></thead><tbody id="matrixBody"></tbody></table></div></div>
      <p class="muted" style="font-size:12px;margin-top:8px">В ячейке — количество проданных единиц. Правила зачёта те же, что в конкурсе, поэтому нижняя строка совпадает с рейтингом.</p>
    </div>
    <div id="matrixEmpty" class="emptyState" style="display:none">За выбранный месяц нет продаж, попадающих в зачёт.</div>
  </div>
```

- [ ] **Step 6: Выдать разделы всем ролям**

Заменить блок `ROLE_CONFIG` (строка 374):

```js
var ROLE_CONFIG={
  leader:{reports:["sales","staff","finance","marketing","empl","ecom","contest","matrix"],allStores:true,salesMonthly:true,emplRank:true},
  rop:{reports:["sales","staff","empl","contest","matrix"],allStores:true,salesMonthly:true,emplRank:true},
  store:{reports:["sales","staff","empl","contest","matrix"],allStores:false,salesMonthly:false,emplRank:false}
};
```

- [ ] **Step 7: Подключить страницы к навигации**

Заменить `pageToReportKey` (строка 492):

```js
function pageToReportKey(p){return({sales:"sales",staff:"staff",finance:"finance",marketing:"marketing",empl:"empl",ecom:"ecom",contest:"contest",matrix:"matrix"})[p]||""}
```

В `navigateTo` (строка 503) заменить список гасимых страниц:

```js
  ["pageHome","pageSales","pageStaff","pageFinance","pageMarketing","pageEmpl","pageEcom","pageContest","pageMatrix"].forEach(function(id){$(id).classList.remove("active")});
```

В `navigateTo` после ветки `if(p==="ecom"){...}` (строка 511) добавить две ветки. Обоим разделам нужны обе выгрузки — бренды из EMPL и флаг онлайна из STAFF:

```js
  if(p==="contest"){$("pageContest").classList.add("active");$("pageTitle").textContent="Конкурс продавцов";if(!hasEmplMeta()){try{await loadEmpl(false)}catch(e){}}if(!hasStaffMeta()){try{await loadStaff(false)}catch(e){}}buildContestSel(!!$("contestYearSel").value);renderContest();return}
  if(p==="matrix"){$("pageMatrix").classList.add("active");$("pageTitle").textContent="Бренды × продавцы";if(!hasEmplMeta()){try{await loadEmpl(false)}catch(e){}}if(!hasStaffMeta()){try{await loadStaff(false)}catch(e){}}buildMatrixSel(!!$("matrixYearSel").value);renderMatrix();return}
```

- [ ] **Step 8: Показать статус на карточках**

В конец функции `updateHomeStatuses` (перед закрывающей скобкой, около строки 539) добавить:

```js
  // Конкурс и матрица считаются по двум выгрузкам сразу
  var cd="",cok=hasEmplMeta()&&hasStaffMeta();
  if(cok)cd='<span class="st-ok">'+EMPL_RAW.length+' записей</span> · бренды + онлайн';
  else if(hasEmplMeta())cd='<span class="st-warn">Нет данных об онлайн-продажах</span>';
  setStatus2("contest",$("contestStatusDot"),$("contestStatusText"),$("contestStatusDetail"),cok,EMPL_GAS_URL,cd);
  setStatus2("matrix",$("matrixStatusDot"),$("matrixStatusText"),$("matrixStatusDetail"),cok,EMPL_GAS_URL,cd);
```

- [ ] **Step 9: Привязать обработчики**

В `wireUI` после строки `$("goEcom").onclick=...` (строка 420) добавить:

```js
  $("goContest").onclick=function(){navigateTo("contest")};
  $("goMatrix").onclick=function(){navigateTo("matrix")};
```

В той же функции заменить строку с кнопками «Назад» (строка 421), дописав две новые:

```js
  $("salesBack").onclick=$("staffBack").onclick=$("financeBack").onclick=$("mktBack").onclick=$("emplBack").onclick=$("ecomBack").onclick=$("contestBack").onclick=$("matrixBack").onclick=function(){navigateTo("home")};
```

После строки с `[$("ecomYearSel"),$("ecomMonthSel")]...` (строка 427) добавить:

```js
  // Смена периода пересобирает список магазинов: в другом месяце состав магазинов иной.
  // Смена самого магазина только перерисовывает.
  [$("contestYearSel"),$("contestMonthSel")].forEach(function(e){e.onchange=function(){buildContestSel(true);renderContest()}});
  $("contestStoreSel").onchange=renderContest;
  [$("matrixYearSel"),$("matrixMonthSel")].forEach(function(e){e.onchange=function(){buildMatrixSel(true);renderMatrix()}});
  $("matrixStoreSel").onchange=renderMatrix;
  $("contestRefreshBtn").onclick=async function(){try{await loadEmpl(true);await loadStaff(true);buildContestSel(true);renderContest()}catch(e){}};
  $("matrixRefreshBtn").onclick=async function(){try{await loadEmpl(true);await loadStaff(true);buildMatrixSel(true);renderMatrix()}catch(e){}};
  $("contestRace").addEventListener("click",function(e){var row=e.target.closest&&e.target.closest(".raceRow");if(!row)return;toggleContestSeller(Number(row.getAttribute("data-i")),row);});
```

- [ ] **Step 9a: Научить кнопку «Проверить снова» новым разделам**

В `wireUI` найти обработчик `$("btnRetry").onclick` — он перебирает `activePage` для существующих разделов. Дописать две ветки по образцу ветки `ecom`, иначе при сетевой ошибке на новой странице главная кнопка модалки ничего не делает:

```js
    if(activePage==="contest"){await loadEmpl(true);await loadStaff(true);buildContestSel(true);renderContest();return}
    if(activePage==="matrix"){await loadEmpl(true);await loadStaff(true);buildMatrixSel(true);renderMatrix();return}
```

Точное место и форму врезки смотреть по существующим веткам в этом обработчике — они могут отличаться отступами и порядком.

- [ ] **Step 10: Показывать карточки по роли**

В `applyRoleUI` после строки с `goEcom` (строка 1313) добавить:

```js
  if($("goContest"))$("goContest").style.display=canAccessReport("contest")?"":"none";
  if($("goMatrix"))$("goMatrix").style.display=canAccessReport("matrix")?"":"none";
```

- [ ] **Step 11: Добавить селекторы и заглушки рендера**

Вставить в `index.html` **перед** строкой `// ===== CONTEST CORE START =====`:

```js
// CONTEST / MATRIX SELECTORS
// Магазины после объединения Астаны, в порядке убывания числа продаж за месяц.
function contestStoreList(y,m){
  var cnt={};
  contestRows(y,m).forEach(function(r){
    if(String(r.operation||"").trim()!=="Продажа")return;
    var st=contestStore(r.store);if(st)cnt[st]=(cnt[st]||0)+1;
  });
  return Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]||a.localeCompare(b,"ru")});
}
function fillPeriodSel(yearSel,monthSel,keep){
  var ys=(EMPL_META&&EMPL_META.years||[]).slice().map(Number).filter(Boolean).sort(function(a,b){return b-a});
  var ms=(EMPL_META&&EMPL_META.months||[]).slice().sort(function(a,b){return Number(a.month)-Number(b.month)});
  var py=$(yearSel).value,pm=$(monthSel).value;
  $(yearSel).innerHTML=ys.map(function(y){return'<option value="'+y+'">'+y+'</option>'}).join("");
  $(monthSel).innerHTML=ms.map(function(m){return'<option value="'+Number(m.month)+'">'+esc(m.monthName||monthNameRu(m.month))+'</option>'}).join("");
  if(keep){if(py)$(yearSel).value=py;if(pm)$(monthSel).value=pm}
  else{
    if(ys.length)$(yearSel).value=String(ys[0]);
    var nm=new Date().getMonth()+1;
    if(ms.some(function(m){return Number(m.month)===nm}))$(monthSel).value=String(nm);
    else if(ms.length)$(monthSel).value=String(ms[ms.length-1].month);
  }
}
// Конкурс общесетевой: фильтр магазина не запирается ролью, по умолчанию — вся сеть.
function buildContestSel(keep){
  if(!hasEmplMeta())return;
  fillPeriodSel("contestYearSel","contestMonthSel",keep);
  var ps=$("contestStoreSel").value;
  var y=Number($("contestYearSel").value||0),m=Number($("contestMonthSel").value||0);
  $("contestStoreSel").innerHTML='<option value="__all__">Вся сеть</option>'
    +contestStoreList(y,m).map(function(s){return'<option value="'+esc(s)+'">'+esc(s)+'</option>'}).join("");
  if(keep&&ps)$("contestStoreSel").value=ps;
  // Присваивание отсутствующего значения браузер молча гасит в "" — проверяем результат,
  // иначе контрол выглядит пустым, а отчёт молча считается по всей сети
  if(!$("contestStoreSel").value)$("contestStoreSel").value="__all__";
}
// Матрица по умолчанию открывается на самом крупном магазине.
function buildMatrixSel(keep){
  if(!hasEmplMeta())return;
  fillPeriodSel("matrixYearSel","matrixMonthSel",keep);
  var ps=$("matrixStoreSel").value;
  var y=Number($("matrixYearSel").value||0),m=Number($("matrixMonthSel").value||0);
  var list=contestStoreList(y,m);
  $("matrixStoreSel").innerHTML=list.map(function(s){return'<option value="'+esc(s)+'">'+esc(s)+'</option>'}).join("")
    +'<option value="__all__">Вся сеть</option>';
  if(keep&&ps)$("matrixStoreSel").value=ps;
  // Прежний магазин мог исчезнуть из нового месяца — тогда присваивание даёт "",
  // и список выглядит пустым. Проверяем результат, а не наличие прежнего значения.
  if(!$("matrixStoreSel").value&&list.length)$("matrixStoreSel").value=list[0];
}
function renderContest(){}
function renderMatrix(){}
function toggleContestSeller(i,row){}
```

- [ ] **Step 12: Запустить тесты, убедиться что проходят**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 25 тестов. Все `$("id")` разрешаются, дублей нет.

- [ ] **Step 13: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/dom.test.js
git commit -m "feat(contest): каркас разделов — карточки, страницы, навигация, роли"
```

---

### Task 6: Отрисовка гонки и раскрытие брендов

Наполняет страницу конкурса.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — заменить заглушки `renderContest` и `toggleContestSeller`
- Modify: `projects/bugatti-analytics/test/dom.test.js` — дописать тесты в конец

**Interfaces:**
- Consumes: `buildContestReport` из Task 3; хелперы файла `kpi`, `intF`, `esc`, `monthNameRu`
- Produces: `renderContest()` заполняет `#contestKpi` и `#contestRace`, кладёт отчёт в `$("pageContest")._rep`; `toggleContestSeller(i, row)` разворачивает и сворачивает бренды

- [ ] **Step 1: Написать падающий тест**

Дописать в конец `projects/bugatti-analytics/test/dom.test.js`:

```js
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
```

- [ ] **Step 2: Запустить тесты, убедиться что падают**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `renderContest всё ещё пустая заглушка`.

- [ ] **Step 3: Реализовать renderContest и toggleContestSeller**

Заменить в `index.html` строки `function renderContest(){}` и `function toggleContestSeller(i,row){}` на:

```js
function contestMedal(place){return place===1?"🥇":place===2?"🥈":place===3?"🥉":""}
function renderContest(){
  var y=Number($("contestYearSel").value||0),m=Number($("contestMonthSel").value||0);
  var st=$("contestStoreSel").value||"__all__";
  if(!y||!m){
    $("subtitle").innerHTML='<span class="muted">Выберите период</span>';
    $("contestKpi").innerHTML="";$("contestRace").innerHTML="";
    $("contestEmpty").style.display="none";return;
  }
  var rep=buildContestReport(y,m,st);
  $("pageContest")._rep=rep;
  $("subtitle").innerHTML='<span class="muted">Период:</span> <strong>'+esc(monthNameRu(m))+' '+y+'</strong>';
  var lead=rep.leader?esc(rep.leader.seller):"—";
  var leadStore=rep.leader?esc(rep.leader.store):"";
  $("contestKpi").innerHTML=[
    kpi("Лидер месяца",lead,leadStore),
    kpi("Брендов у лидера",rep.maxBrands?intF(rep.maxBrands):"—",""),
    kpi("Призовой фонд",intF(CONTEST_PRIZE)+" ₸","лучшему продавцу"),
    kpi("Участников",intF(rep.participants),"")
  ].join("");
  if(!rep.rows.length){$("contestRace").innerHTML="";$("contestEmpty").style.display="";return}
  $("contestEmpty").style.display="none";
  var max=rep.maxBrands||1;
  $("contestRace").innerHTML=rep.rows.map(function(r,i){
    var w=Math.max(2,Math.round(r.brands/max*100));
    var medal=contestMedal(r.place);
    return '<div class="raceRow'+(r.place<=3?' top':'')+'" data-i="'+i+'">'
      +'<span class="racePlace">'+medal+r.place+'</span>'
      +'<span class="raceName">'+esc(r.seller)+'</span>'
      +'<span class="raceStore">'+esc(r.store)+'</span>'
      +'<span class="raceBarWrap"><span class="raceBar" style="width:'+w+'%"></span></span>'
      +'<span class="raceVal">'+intF(r.brands)+'</span></div>';
  }).join("");
}
function toggleContestSeller(i,row){
  var nx=row.nextElementSibling;
  if(nx&&nx.classList.contains("raceDetail")){nx.parentNode.removeChild(nx);return}
  var rep=$("pageContest")._rep;if(!rep||!rep.rows[i])return;
  var chips=rep.rows[i].brandList.map(function(b){
    return '<span class="raceChip">'+esc(b.brand)+'<b>'+intF(b.qty)+'</b></span>';
  }).join("");
  var d=document.createElement("div");
  d.className="raceDetail";
  d.innerHTML=chips||'<span class="muted">Нет брендов в зачёте</span>';
  row.parentNode.insertBefore(d,row.nextSibling);
}
```

- [ ] **Step 4: Запустить тесты, убедиться что проходят**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 28 тестов.

- [ ] **Step 5: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/dom.test.js
git commit -m "feat(contest): отрисовка гонки и раскрытие брендов продавца"
```

---

### Task 7: Отрисовка матрицы

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — заменить заглушку `renderMatrix`
- Modify: `projects/bugatti-analytics/test/dom.test.js` — дописать тесты в конец

**Interfaces:**
- Consumes: `buildBrandMatrix` из Task 4
- Produces: `renderMatrix()` заполняет `#matrixHead` и `#matrixBody`

- [ ] **Step 1: Написать падающий тест**

Дописать в конец `projects/bugatti-analytics/test/dom.test.js`:

```js
test('renderMatrix реализован, а не заглушка', () => {
  const body = fnBody('renderMatrix');
  assert.ok(body, 'функция renderMatrix не найдена');
  assert.ok(body.length > 200, 'renderMatrix всё ещё пустая заглушка');
  assert.ok(body.includes('buildBrandMatrix'), 'renderMatrix не вызывает расчёт');
  assert.ok(body.includes('matrixHead') && body.includes('matrixBody'), 'renderMatrix не заполняет таблицу');
  assert.ok(body.includes('total-row'), 'нет итоговой строки');
  assert.ok(!/money\(/.test(body), 'renderMatrix выводит денежные суммы — по спеке нельзя');
});
```

- [ ] **Step 2: Запустить тест, убедиться что падает**

Run: `cd projects/bugatti-analytics && node --test`

Expected: FAIL — `renderMatrix всё ещё пустая заглушка`.

- [ ] **Step 3: Реализовать renderMatrix**

Заменить в `index.html` строку `function renderMatrix(){}` на:

```js
function renderMatrix(){
  var y=Number($("matrixYearSel").value||0),m=Number($("matrixMonthSel").value||0);
  var st=$("matrixStoreSel").value||"__all__";
  if(!y||!m){
    $("subtitle").innerHTML='<span class="muted">Выберите период</span>';
    $("matrixHead").innerHTML="";$("matrixBody").innerHTML="";
    $("matrixEmpty").style.display="none";return;
  }
  var mx=buildBrandMatrix(y,m,st);
  var stLabel=st==="__all__"?"Вся сеть":st;
  $("subtitle").innerHTML='<span class="muted">Период:</span> <strong>'+esc(monthNameRu(m))+' '+y
    +'</strong> <span class="muted">· Магазин:</span> <strong>'+esc(stLabel)+'</strong>';
  if(!mx.rows.length){
    $("matrixHead").innerHTML="";$("matrixBody").innerHTML="";
    $("matrixEmpty").style.display="";return;
  }
  $("matrixEmpty").style.display="none";
  $("matrixHead").innerHTML='<th>Бренд</th>'
    +mx.sellers.map(function(s){return'<th class="right">'+esc(s.seller)+'</th>'}).join("");
  var body=mx.rows.map(function(r){
    return '<tr><td>'+esc(r.brand)+'</td>'
      +r.cells.map(function(c){
        return c>0?'<td class="right">'+intF(c)+'</td>':'<td class="right zero">—</td>';
      }).join("")+'</tr>';
  }).join("");
  body+='<tr class="total-row"><td><strong>Всего брендов</strong></td>'
    +mx.totals.map(function(t){return'<td class="right"><strong>'+intF(t)+'</strong></td>'}).join("")
    +'</tr>';
  $("matrixBody").innerHTML=body;
}
```

- [ ] **Step 4: Запустить тесты, убедиться что проходят**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 29 тестов.

- [ ] **Step 5: Commit**

```bash
git add projects/bugatti-analytics/index.html projects/bugatti-analytics/test/dom.test.js
git commit -m "feat(contest): отрисовка матрицы бренды × продавцы"
```

---

### Task 8: Живая проверка и деплой

Тесты проверяют расчёт и целостность разметки, но не то, как раздел выглядит и ведёт себя в реальном браузере.

**Files:**
- Modify: `projects/bugatti-analytics/index.html` — только если проверка выявит дефекты

**Interfaces:**
- Consumes: всё предыдущее
- Produces: обновлённый живой сайт https://edigeabdikarim.github.io/crm-miniapp/

- [ ] **Step 1: Прогнать весь набор тестов**

Run: `cd projects/bugatti-analytics && node --test`

Expected: PASS, 29 тестов, ни одного пропущенного.

- [ ] **Step 2: Открыть дашборд вживую**

Открыть локальный `index.html` в Chrome, войти под кодом руководителя `19491952`.

Проверить по списку, отмечая каждый пункт:

1. На главной появились две карточки — «🏆 Конкурс продавцов» и «📋 Бренды × продавцы», у обеих зелёный индикатор после загрузки
2. Клик по «Конкурс продавцов» открывает раздел, в шапке — «Конкурс продавцов»
3. Показаны 4 плитки: лидер месяца, брендов у лидера, призовой фонд 50 000 ₸, участников
4. Полосы отрисованы, у первых трёх мест медали, самая длинная полоса у лидера
5. При равенстве брендов у обоих одинаковое место, следующее место пропущено
6. Клик по строке разворачивает плитки брендов, повторный клик сворачивает
7. Переключение года, месяца и магазина перерисовывает рейтинг
8. Кнопка «Обновить» перезагружает данные и не роняет страницу
9. «Назад» возвращает на главную
10. В разделе «Бренды × продавцы» первый столбец остаётся на месте при горизонтальном скролле
11. Нижняя строка матрицы совпадает с числами в рейтинге за тот же месяц и магазин
12. Переключение магазина, включая пункт «Вся сеть», перерисовывает таблицу

- [ ] **Step 3: Проверить под ролью магазина**

Выйти, войти под кодом продавца (взять любой не-руководительский код из листа «Access»).

Проверить: обе карточки видны; рейтинг показывает **всю сеть**, а не только свой магазин; фильтр магазина не заблокирован; денежные суммы нигде не появились.

- [ ] **Step 4: Исправить найденное**

Если что-то не работает — чинить в `index.html`, после каждой правки прогонять `node --test` и повторять проверку соответствующего пункта. Не переходить к деплою, пока все 12 пунктов и проверка роли не пройдены.

- [ ] **Step 5: Commit локальной копии**

```bash
git add projects/bugatti-analytics/index.html
git commit -m "feat(contest): разделы конкурса продавцов и матрицы брендов"
```

- [ ] **Step 6: Деплой на живой сайт**

```bash
cd /tmp && git clone https://github.com/edigeabdikarim/crm-miniapp.git
cp "C:/Users/Asus/Desktop/Claude/ClaudeSheets/projects/bugatti-analytics/index.html" crm-miniapp/index.html
cd crm-miniapp && git add index.html
git commit -m "feat: разделы «Конкурс продавцов» и «Бренды × продавцы»"
git push origin main
```

- [ ] **Step 7: Проверить живой сайт**

Открыть https://edigeabdikarim.github.io/crm-miniapp/ (Pages обновляется примерно за минуту), войти, открыть оба раздела и убедиться, что цифры совпадают с локальной проверкой.

При открытии у пользователя со старым кешем данные берутся из localStorage — кнопка «Обновить» в разделе форсит свежую загрузку. Это ожидаемое поведение, не дефект.

---

## Самопроверка плана

**Покрытие спеки:**

| Требование спеки | Задача |
|------------------|--------|
| Связывание EMPL + STAFF на клиенте по ключу | Task 2 |
| Только личные продажи, без сертификатов, без онлайна | Task 2 |
| Вычет возвратов, бренд в зачёте при нетто > 0 | Task 3 |
| Склейка пяти пар имён, исключение «удаленный в» | Task 2, тест в Task 3 |
| Объединение Астана + Above Астана | Task 2, тест в Task 3 |
| Магазин продавца — где больше продаж | Task 3 |
| Делёж места при равенстве | Task 3 |
| Раздел «Гонка»: полосы, медали, сводка, приз | Task 5, Task 6 |
| Клик по строке → бренды продавца | Task 6 |
| Фильтр магазина в гонке | Task 5, Task 6 |
| Раздел «Матрица»: бренды строками, продавцы столбцами | Task 7 |
| Итог матрицы сходится с рейтингом | Task 4 (по построению + тест) |
| Закреплённый первый столбец | Task 5 (CSS), проверка в Task 8 |
| Пункт «Вся сеть» в матрице | Task 5, Task 7 |
| Доступ всем трём ролям, продавец видит сеть целиком | Task 5, проверка в Task 8 |
| Суммы выручки не выводятся | тесты в Task 6 и Task 7 |
| Эталонные числа июля и июня | Task 3, Task 4 |
| Живая проверка каждого элемента | Task 8 |
| Деплой пушем в crm-miniapp | Task 8 |

Пробелов нет.

**Заглушки:** в плане нет «TBD», «аналогично задаче N» и шагов без кода. Заглушки `renderContest`/`renderMatrix`/`toggleContestSeller` из Task 5 — намеренные: они нужны, чтобы навигация работала до Task 6–7, и обе заменяются полным кодом с тестом, который явно проверяет, что заглушка больше не заглушка.

**Согласованность имён:** `contestRows`, `contestSeller`, `contestStore`, `contestRowKey`, `contestEcomKeys`, `buildContestReport`, `buildBrandMatrix`, `contestStoreList`, `fillPeriodSel`, `buildContestSel`, `buildMatrixSel`, `renderContest`, `renderMatrix`, `toggleContestSeller`, `contestMedal` — используются одинаково во всех задачах. Поля результата (`rows`, `place`, `seller`, `store`, `brands`, `units`, `sum`, `brandList`, `participants`, `maxBrands`, `leader`, `sellers`, `cells`, `totals`, `total`) совпадают между определением в Task 3–4 и использованием в Task 6–7.

**Эталоны проверены на живых данных 2026-07-25.** Код из Task 2–4 прогнан на выгрузке целиком, все ожидаемые числа в тестах — фактический результат, а не предположение: топ-5 июля, топ-2 и делёж пятого места в июне, 39 участников, 54 ключа онлайн-продаж, отсутствие AZUMA у Зарины К., 38 брендов у Маргариты Б., размерности матриц по каждому магазину (Аутлет 6×69, Астана 12×73, сеть 39×126) и сходимость итогов матрицы с рейтингом во всех семи вариантах фильтра.

**Тесты Task 5 проверены на текущем `index.html`:** ссылок на несуществующие `id` — 0, дублей `id` — 0, `console.log` — 0. То есть эти тесты падают только при новых ошибках, а не на унаследованном коде.
