# Дашборд «ДДС кофеен» — План реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Локальный HTML-дашборд, показывающий матрицу ДДС «статьи × кошельки» за выбранный месяц для одной из двух кофеен (Терренкур / Достык), с данными из Google Sheets через отдельный GAS Web App.

**Architecture:** Отдельный GAS-проект (`gas-cafes/`) читает обе таблицы и отдаёт сырые данные (строки месяца + справочники статей и кошельков) в JSON. Локальный `cafes-dds.html` запрашивает GAS, кэширует ответ в `localStorage` и выполняет всю агрегацию (группировка, подытоги, Итого, проценты) на стороне браузера.

**Tech Stack:** Google Apps Script (V8), vanilla JS + HTML/CSS (без сборки и зависимостей), clasp для деплоя GAS.

**Замечание про тесты:** В репозитории нет тест-фреймворка (ни один из дашбордов Daracom не покрыт тестами). Поэтому верификация в этом плане — это запуск реального GAS-эндпоинта (через `curl`) и наблюдение в браузере, а не автотесты. Это соответствует сложившейся практике проекта.

---

## Структура файлов

| Путь | Ответственность |
|------|-----------------|
| `gas-cafes/appsscript.json` | Манифест GAS: timezone, Web App доступ Anyone |
| `gas-cafes/Code.gs` | Эндпоинт `doGet` + чтение листов + хелперы парсинга |
| `gas-cafes/.clasp.json` | Конфиг clasp (создаётся при `clasp create`) |
| `cafes-dds.html` | Весь фронт: разметка + CSS + JS (fetch/кэш/расчёты/рендер) |

ID таблиц: Терренкур `1Z5xrnnRmMlSct9DpIPpgjIV2bHuy67R227spbUjHjOQ`, Достык `1IPAtPxIU-Dz4wMaOHpW8Ud6Glq0yo0VysALSWqr1Dzs`.

---

## Task 1: GAS — манифест и эндпоинт

**Files:**
- Create: `gas-cafes/appsscript.json`
- Create: `gas-cafes/Code.gs`

- [ ] **Step 1: Создать манифест**

Create `gas-cafes/appsscript.json`:

```json
{
  "timeZone": "Asia/Almaty",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  }
}
```

- [ ] **Step 2: Написать `Code.gs` целиком**

Create `gas-cafes/Code.gs`:

```javascript
/**
 * ДДС кофеен — GAS Web App.
 * Запрос: ?cafe=terrenkur|dostyk&month=N (N=1..12).
 * Отдаёт сырые данные: строки месяца + справочники статей и кошельков.
 * Вся агрегация — на стороне cafes-dds.html.
 */

const CAFES = {
  terrenkur: { id: '1Z5xrnnRmMlSct9DpIPpgjIV2bHuy67R227spbUjHjOQ', name: 'Терренкур' },
  dostyk:    { id: '1IPAtPxIU-Dz4wMaOHpW8Ud6Glq0yo0VysALSWqr1Dzs', name: 'Достык' }
};

function doGet(e) {
  try {
    const cafe = (e && e.parameter && e.parameter.cafe) || 'terrenkur';
    if (!CAFES[cafe]) throw new Error('Неизвестная кофейня: ' + cafe);
    const month = parseInt((e && e.parameter && e.parameter.month) ||
      (new Date().getMonth() + 1), 10);
    if (isNaN(month) || month < 1 || month > 12) throw new Error('Некорректный месяц');
    return json({ ok: true, data: readCafe(cafe, month) });
  } catch (err) {
    return json({ ok: false, error: err.message });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  const s = String(v).replace(/[\s  ₸]+/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function walletType(name) {
  return /б\/н/i.test(name) ? 'безнал' : 'нал';
}

// Кошельки из «ДДС: настройки (для ввода сальдо)» в порядке листа.
function readWallets(ss) {
  const sh = ss.getSheetByName('ДДС: настройки (для ввода сальдо)');
  if (!sh) throw new Error('Лист "ДДС: настройки (для ввода сальдо)" не найден');
  const data = sh.getDataRange().getValues();
  const wallets = [];
  let started = false;
  for (let i = 0; i < data.length; i++) {
    const c0 = String(data[i][0]).trim();
    if (!started) { if (c0 === 'Кошелек') started = true; continue; }
    if (!c0) continue;
    wallets.push({ name: c0, type: walletType(c0) });
  }
  return wallets;
}

// Справочник статей из «ДДС: статьи» в порядке листа.
function readArticles(ss) {
  const sh = ss.getSheetByName('ДДС: статьи');
  if (!sh) throw new Error('Лист "ДДС: статьи" не найден');
  const data = sh.getDataRange().getValues();
  const articles = [];
  for (let i = 1; i < data.length; i++) {
    const name = String(data[i][0]).trim();
    if (!name) continue;
    const section = String(data[i][1]).trim();
    const grp = String(data[i][2]).trim();
    articles.push({ name: name, section: section, isIncome: grp === 'Поступление' });
  }
  return articles;
}

// Строки «ДДС: месяц» за указанный месяц.
function readRows(ss, month) {
  const sh = ss.getSheetByName('ДДС: месяц');
  if (!sh) throw new Error('Лист "ДДС: месяц" не найден');
  const data = sh.getDataRange().getValues();
  let headerIdx = 2;
  for (let i = 0; i < Math.min(6, data.length); i++) {
    if (String(data[i][2]).indexOf('цифрой') !== -1) { headerIdx = i; break; }
  }
  const rows = [];
  for (let i = headerIdx + 1; i < data.length; i++) {
    const r = data[i];
    const msc = parseInt(r[2], 10);
    if (msc !== month) continue;
    const amount = parseNum(r[4]);
    const article = String(r[11]).trim();
    if (amount === 0 && !article) continue;
    rows.push({
      wallet: String(r[7]).trim(),
      article: article,
      amount: amount,
      type: String(r[12]).trim(),     // Поступление / Выбытие
      section: String(r[13]).trim(),  // Направл (раздел)
      activity: String(r[14]).trim()  // Вид деятельности
    });
  }
  return rows;
}

function readCafe(cafe, month) {
  const ss = SpreadsheetApp.openById(CAFES[cafe].id);
  return {
    cafe: cafe,
    cafeName: CAFES[cafe].name,
    month: month,
    wallets: readWallets(ss),
    articles: readArticles(ss),
    rows: readRows(ss, month)
  };
}
```

- [ ] **Step 3: Коммит**

```bash
git add gas-cafes/appsscript.json gas-cafes/Code.gs
git commit -m "feat(cafes-dds): GAS-эндпоинт ДДС кофеен (сырые данные)"
```

---

## Task 2: Деплой GAS и проверка эндпоинта

> Этот шаг требует Google-авторизации, поэтому выполняется владельцем (интерактивно). Команды clasp и ручной путь приведены оба.

**Files:**
- Create (генерируется clasp): `gas-cafes/.clasp.json`

- [ ] **Step 1: Создать новый GAS-проект через clasp**

Из каталога `gas-cafes`:

```bash
cd gas-cafes
clasp create --type standalone --title "ДДС кофеен"
clasp push --force
```

Это создаёт `gas-cafes/.clasp.json` со `scriptId` нового проекта.
Если `clasp create` просит вход — выполнить `clasp login` (откроется браузер).

**Альтернатива без clasp:** открыть https://script.google.com → New project → вставить содержимое `Code.gs` в `Code.gs`, в Project Settings включить «Show appsscript.json», вставить манифест.

- [ ] **Step 2: Опубликовать как Web App**

В редакторе Apps Script: **Deploy → New deployment → Type: Web app**,
Execute as: **Me**, Who has access: **Anyone**. Скопировать URL вида
`https://script.google.com/macros/s/AKfy.../exec`.

(Через clasp: `clasp deploy --description "cafes-v1"`, затем в редакторе один раз
выставить доступ «Anyone» для созданного deployment.)

- [ ] **Step 3: Проверить эндпоинт**

Run (подставить реальный URL):

```bash
curl -sL "https://script.google.com/macros/s/AKfy.../exec?cafe=terrenkur&month=4" | head -c 600
```

Expected: JSON, начинается с `{"ok":true,"data":{"cafe":"terrenkur","cafeName":"Терренкур","month":4,"wallets":[{"name":"ИП Филатов б/н Kaspi","type":"безнал"},...],"articles":[...],"rows":[...]}` — присутствуют непустые массивы `wallets`, `articles`, `rows`.

Проверить вторую кофейню:

```bash
curl -sL "https://script.google.com/macros/s/AKfy.../exec?cafe=dostyk&month=5" | head -c 300
```

Expected: `{"ok":true,...,"cafeName":"Достык",...}` с непустым `rows`.

- [ ] **Step 4: Зафиксировать URL**

Сохранить полученный `/exec` URL — он понадобится в Task 4 (константа `GAS_URL`).
Закоммитить конфиг clasp (если создавался):

```bash
git add gas-cafes/.clasp.json
git commit -m "chore(cafes-dds): clasp-конфиг GAS-проекта кофеен"
```

---

## Task 3: HTML — разметка и стили

**Files:**
- Create: `cafes-dds.html`

- [ ] **Step 1: Создать `cafes-dds.html` (структура + CSS, пустой `<script>`-якорь)**

Create `cafes-dds.html`:

```html
<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>ДДС кофеен</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #111827;
         background: #F3F4F6; font-size: 13px; padding: 20px; }
  .wrap { max-width: 1400px; margin: 0 auto; }
  h1 { font-size: 20px; font-weight: 800; margin-bottom: 14px; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
              margin-bottom: 16px; background: #fff; border: 1px solid #E5E7EB;
              border-radius: 10px; padding: 12px; }
  .seg { display: inline-flex; border: 1px solid #D1D5DB; border-radius: 8px; overflow: hidden; }
  .seg button { border: none; background: #fff; padding: 9px 16px; font-size: 13px;
                font-weight: 600; cursor: pointer; color: #6B7280; }
  .seg button.active { background: #10B981; color: #fff; }
  select { border: 1px solid #D1D5DB; border-radius: 8px; padding: 8px 12px;
           font-size: 13px; font-family: inherit; cursor: pointer; }
  .chk { display: inline-flex; align-items: center; gap: 6px; font-weight: 500; cursor: pointer; }
  .btn { border: 1px solid #D1D5DB; background: #fff; border-radius: 8px; padding: 9px 14px;
         font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; }
  .btn:hover { background: #F9FAFB; }
  .btn.primary { background: #10B981; color: #fff; border-color: #10B981; }
  .spacer { flex: 1; }
  #state { padding: 40px; text-align: center; color: #9CA3AF; font-weight: 500; }
  .hidden { display: none; }

  /* Матрица — печатный стиль sprint-tbl */
  .sprint-tbl { width: 100%; border-collapse: collapse; font-size: 11px; border: 1px solid #111;
                background: #fff; }
  .sprint-tbl th { background: #fff; color: #111; padding: 6px 8px; text-align: right;
                   font-weight: 700; white-space: nowrap; border: 1px solid #111; }
  .sprint-tbl th:first-child { text-align: left; min-width: 200px; }
  .sprint-tbl td { padding: 5px 8px; text-align: right; white-space: nowrap;
                   border: 1px solid #D1D5DB; background: #fff; color: #111; }
  .sprint-tbl td:first-child { text-align: left; }
  .grp-income td { background: #ECFDF5; font-weight: 700; }
  .grp-expense td { background: #FEF2F2; font-weight: 700; }
  .art td:first-child { padding-left: 22px; color: #374151; }
  .col-total { background: #ECFDF5 !important; font-weight: 700; }
  .sm-income { color: #059669; }
  .sm-expense { color: #DC2626; }
  .sm-zero { color: #D1D5DB; }
  .pct { color: #6B7280; }

  @media print {
    body { background: #fff; padding: 0; }
    .controls { display: none; }
    h1 { font-size: 14px; }
  }
</style>
</head>
<body>
<div class="wrap">
  <h1 id="title">ДДС кофеен</h1>

  <div class="controls">
    <div class="seg" id="cafeSeg">
      <button data-cafe="terrenkur" class="active">Терренкур</button>
      <button data-cafe="dostyk">Достык</button>
    </div>
    <select id="monthSel"></select>
    <label class="chk"><input type="checkbox" id="hideZeros" checked /> Скрыть нулевые</label>
    <div class="spacer"></div>
    <button class="btn" id="refreshBtn">🔄 Обновить данные</button>
    <button class="btn primary" id="printBtn">🖨 Печать</button>
  </div>

  <div id="state">Загрузка…</div>
  <div id="matrix" class="hidden"></div>
</div>

<script>
/* JS добавляется в Task 4 */
</script>
</body>
</html>
```

- [ ] **Step 2: Открыть файл в браузере для проверки разметки**

Открыть `cafes-dds.html` двойным кликом.
Expected: видна шапка с переключателем «Терренкур/Достык», пустым дропдауном месяца, чекбоксом и кнопками; ниже текст «Загрузка…». Ошибок в консоли нет.

- [ ] **Step 3: Коммит**

```bash
git add cafes-dds.html
git commit -m "feat(cafes-dds): разметка и стили дашборда"
```

---

## Task 4: HTML — данные, расчёты, рендер

**Files:**
- Modify: `cafes-dds.html` (заменить заглушку `<script>`)

- [ ] **Step 1: Вставить URL GAS и весь JS**

В `cafes-dds.html` заменить строку-заглушку:

```html
<script>
/* JS добавляется в Task 4 */
</script>
```

на полный скрипт (подставить реальный `GAS_URL` из Task 2 Step 4):

```html
<script>
const GAS_URL = 'PASTE_GAS_EXEC_URL_HERE'; // ← /exec URL веб-приложения из Task 2
const CACHE_TTL_MS = 30 * 60 * 1000;
const MONTH_NAMES = ['Январь','Февраль','Март','Апрель','Май','Июнь',
  'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

let state = {
  cafe: 'terrenkur',
  month: new Date().getMonth() + 1,
  hideZeros: true
};

// ── Форматирование ──
function fmt(n) {
  const r = Math.round(n);
  return r.toLocaleString('ru-RU').replace(/ /g, ' ');
}
function escHtml(s) {
  return String(s).replace(/[&<>"]/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
}

// ── Загрузка с кэшем ──
function cacheKey(cafe, month) { return 'cafes_dds_' + cafe + '_' + month; }

async function loadData(cafe, month, force) {
  const key = cacheKey(cafe, month);
  if (!force) {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const c = JSON.parse(raw);
        if (c && c.ts && Date.now() - c.ts < CACHE_TTL_MS) return c.data;
      } catch (e) {}
    }
  }
  const url = GAS_URL + '?cafe=' + encodeURIComponent(cafe) + '&month=' + month;
  const resp = await fetch(url, { method: 'GET', redirect: 'follow' });
  const j = await resp.json();
  if (!j.ok) throw new Error(j.error || 'Ошибка GAS');
  try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: j.data })); } catch (e) {}
  return j.data;
}

// ── Расчёт матрицы (вся математика здесь) ──
function buildMatrix(data) {
  // Кошельки: безнал сверху, нал ниже; внутри — порядок из настроек.
  const wallets = data.wallets.slice().sort((a, b) =>
    (a.type === b.type) ? 0 : (a.type === 'безнал' ? -1 : 1));

  // Мета по статьям + порядок.
  const artMeta = {};
  const order = [];
  data.articles.forEach(a => { if (!artMeta[a.name]) { artMeta[a.name] = a; order.push(a.name); } });

  // Агрегация: cell[article][wallet] = сумма. Переводы исключаем.
  const cell = {};
  data.rows.forEach(r => {
    if (r.activity === 'Техническая операция') return;
    if (r.section === 'Операция') return;
    const art = r.article || 'Прочее';
    if (!cell[art]) cell[art] = {};
    cell[art][r.wallet] = (cell[art][r.wallet] || 0) + r.amount;
  });

  // Статьи без описания в справочнике (встретились в строках) — добавить в конец.
  Object.keys(cell).forEach(name => {
    if (!artMeta[name]) {
      artMeta[name] = { name, section: 'Прочее', isIncome: false };
      order.push(name);
    }
  });

  // Группировка по разделам. Тип раздела = тип первой его статьи в порядке листа.
  const sectionsOrder = [];
  const sectionMap = {};
  order.forEach(name => {
    const m = artMeta[name];
    if (!sectionMap[m.section]) {
      sectionMap[m.section] = { name: m.section, isIncome: m.isIncome, articles: [] };
      sectionsOrder.push(m.section);
    }
    const byWallet = {};
    let total = 0;
    wallets.forEach(w => {
      const v = (cell[name] && cell[name][w.name]) || 0;
      byWallet[w.name] = v; total += v;
    });
    sectionMap[m.section].articles.push({ name, byWallet, total });
  });

  // Доходные разделы — сверху, расходные — ниже.
  const groups = sectionsOrder.map(s => sectionMap[s]);
  groups.sort((a, b) => (a.isIncome === b.isIncome) ? 0 : (a.isIncome ? -1 : 1));

  // Подытоги.
  groups.forEach(g => {
    g.subtotals = {};
    wallets.forEach(w => {
      g.subtotals[w.name] = g.articles.reduce((s, a) => s + (a.byWallet[w.name] || 0), 0);
    });
    g.subtotalTotal = g.articles.reduce((s, a) => s + a.total, 0);
  });

  const totalIncome = groups.filter(g => g.isIncome)
    .reduce((s, g) => s + g.subtotalTotal, 0);

  return { wallets, groups, totalIncome };
}

// ── Рендер ──
function cellHtml(v) {
  if (Math.abs(v) < 0.01) return '<span class="sm-zero">—</span>';
  return '<span class="' + (v > 0 ? 'sm-income' : 'sm-expense') + '">' + fmt(v) + '</span>';
}
function pctHtml(v, totalIncome) {
  if (!totalIncome || Math.abs(v) < 0.01) return '<span class="sm-zero">—</span>';
  return '<span class="pct">' + (Math.abs(v) / totalIncome * 100).toFixed(1) + '%</span>';
}

function renderMatrix(data) {
  const { wallets, groups, totalIncome } = buildMatrix(data);
  const box = document.getElementById('matrix');

  if (!data.rows.length) {
    box.innerHTML = '<div id="state">Нет данных за ' +
      escHtml(MONTH_NAMES[state.month - 1]) + '</div>';
    return;
  }

  const nb = wallets.filter(w => w.type === 'безнал').length;
  const nc = wallets.length - nb;

  let h = '<table class="sprint-tbl"><thead><tr>';
  h += '<th rowspan="2">Статья</th>';
  if (nb) h += '<th colspan="' + nb + '">Безналичные</th>';
  if (nc) h += '<th colspan="' + nc + '">Наличные</th>';
  h += '<th rowspan="2" class="col-total">Итого</th><th rowspan="2">%</th></tr><tr>';
  wallets.forEach(w => { h += '<th>' + escHtml(w.name) + '</th>'; });
  h += '</tr></thead><tbody>';

  groups.forEach(g => {
    const nz = g.articles.filter(a => Math.abs(a.total) >= 0.01);
    if (state.hideZeros && nz.length === 0 && Math.abs(g.subtotalTotal) < 0.01) return;

    h += '<tr class="' + (g.isIncome ? 'grp-income' : 'grp-expense') + '">';
    h += '<td>' + escHtml(g.name) + '</td>';
    wallets.forEach(w => { h += '<td>' + cellHtml(g.subtotals[w.name]) + '</td>'; });
    h += '<td class="col-total">' + cellHtml(g.subtotalTotal) + '</td>';
    h += '<td>' + pctHtml(g.subtotalTotal, totalIncome) + '</td></tr>';

    const arts = state.hideZeros ? nz : g.articles;
    arts.forEach(a => {
      h += '<tr class="art"><td>' + escHtml(a.name) + '</td>';
      wallets.forEach(w => { h += '<td>' + cellHtml(a.byWallet[w.name]) + '</td>'; });
      h += '<td class="col-total">' + cellHtml(a.total) + '</td>';
      h += '<td>' + pctHtml(a.total, totalIncome) + '</td></tr>';
    });
  });

  h += '</tbody></table>';
  box.innerHTML = h;
}

// ── Оркестрация ──
async function refresh(force) {
  const stateEl = document.getElementById('state');
  const box = document.getElementById('matrix');
  stateEl.textContent = 'Загрузка…';
  stateEl.classList.remove('hidden');
  box.classList.add('hidden');
  document.getElementById('title').textContent =
    'ДДС · ' + (state.cafe === 'dostyk' ? 'Достык' : 'Терренкур') +
    ' · ' + MONTH_NAMES[state.month - 1] + ' 2026';
  try {
    const data = await loadData(state.cafe, state.month, force);
    renderMatrix(data);
    stateEl.classList.add('hidden');
    box.classList.remove('hidden');
  } catch (e) {
    stateEl.textContent = 'Ошибка: ' + e.message;
  }
}

// ── Инициализация ──
function init() {
  const sel = document.getElementById('monthSel');
  for (let m = 1; m <= 12; m++) {
    const o = document.createElement('option');
    o.value = m; o.textContent = MONTH_NAMES[m - 1];
    if (m === state.month) o.selected = true;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => { state.month = parseInt(sel.value, 10); refresh(false); });

  document.getElementById('cafeSeg').addEventListener('click', e => {
    const btn = e.target.closest('button[data-cafe]');
    if (!btn) return;
    state.cafe = btn.dataset.cafe;
    document.querySelectorAll('#cafeSeg button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    refresh(false);
  });

  document.getElementById('hideZeros').addEventListener('change', e => {
    state.hideZeros = e.target.checked;
    const raw = localStorage.getItem(cacheKey(state.cafe, state.month));
    if (raw) { try { renderMatrix(JSON.parse(raw).data); } catch (err) { refresh(false); } }
  });

  document.getElementById('refreshBtn').addEventListener('click', () => refresh(true));
  document.getElementById('printBtn').addEventListener('click', () => window.print());

  refresh(false);
}

init();
</script>
```

- [ ] **Step 2: Коммит**

```bash
git add cafes-dds.html
git commit -m "feat(cafes-dds): загрузка данных, расчёт и рендер матрицы"
```

---

## Task 5: Сквозная проверка

**Files:** нет (только проверка работающего файла)

- [ ] **Step 1: Открыть локально**

Открыть `cafes-dds.html` двойным кликом.
Expected: грузится Терренкур за текущий месяц; если данных за текущий месяц нет — «Нет данных за <месяц>».

- [ ] **Step 2: Проверить месяцы с данными**

Выбрать в дропдауне **Апрель** (Терренкур).
Expected: таблица с заголовком-группой «Продажи» (зелёная) сверху, ниже расходные группы (красные); колонки кошельков сгруппированы «Безналичные / Наличные»; колонка «Итого» зелёная; «%» заполнен. Строка «Выручка» положительная (зелёная), расходы — красные.

Переключить на **Достык**, выбрать **Май**.
Expected: меняются названия кошельков (ИП Мекебай…, Касса CreamWine…), таблица перестраивается.

- [ ] **Step 3: Проверить «Скрыть нулевые»**

Снять галочку.
Expected: появляются статьи с нулём (ячейки «—»). Поставить обратно — нулевые статьи исчезают, заголовки групп с ненулевым подытогом остаются.

- [ ] **Step 4: Проверить «Обновить данные»**

Нажать «🔄 Обновить данные».
Expected: краткое «Загрузка…», затем та же матрица (данные перезапрошены, кэш перезаписан). В DevTools → Network виден запрос к `/exec`.

- [ ] **Step 5: Проверить печать**

Нажать «🖨 Печать».
Expected: в превью печати шапка-управление скрыта, видна только таблица с чёрными рамками; колонки повторяются на каждой странице.

- [ ] **Step 6: Проверка CORS при `file://` (если Step 1 показал ошибку сети)**

Если в Step 1 вместо данных была «Ошибка: Failed to fetch» — запустить локальный сервер и открыть по localhost:

```bash
node scripts/server.cjs
```

Открыть `http://localhost:<порт>/cafes-dds.html` (порт печатает скрипт).
Expected: данные грузятся без ошибки сети.

---

## Self-review (выполнено при написании плана)

- **Покрытие спецификации:** переключатель кофеен (Task 4 init), дропдаун месяца (Task 4 init), матрица статьи×кошельки с группами безнал/нал и Итого/% (Task 4 buildMatrix/renderMatrix), фильтр переводов (buildMatrix), порядок статей из «ДДС: статьи» (GAS readArticles + buildMatrix order), кошельки из «ДДС: настройки» (GAS readWallets), «Скрыть нулевые» (renderMatrix), «Обновить данные» = сброс кэша (loadData force), печать (printBtn), кэш 30 мин (CACHE_TTL_MS), расчёты в HTML (buildMatrix), отдельный GAS (Task 1–2), локальный файл + нюанс CORS (Task 5 Step 6). Все пункты спецификации покрыты.
- **Плейсхолдеры:** единственный намеренный — `GAS_URL = 'PASTE_GAS_EXEC_URL_HERE'`, заполняется реальным URL из Task 2 Step 4 (отмечено явно).
- **Согласованность типов:** `wallets` = `[{name,type}]`, `articles` = `[{name,section,isIncome}]`, `rows` = `[{wallet,article,amount,type,section,activity}]` — одинаковы в GAS-ответе (Task 1) и в потребителях (Task 4). Функции `loadData/buildMatrix/renderMatrix/refresh/init/cacheKey/fmt` определены до использования.
