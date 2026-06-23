# Остатки по кошелькам (ДДС кофеен) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Показать остатки по кошелькам в `cafes-dds-v2.html` — помесячный блок (начало/конец-или-сегодня) и блок «остаток на произвольный день», оба через единый движок «остаток на конец дня D» от захардкоженного якоря 01.05.2026.

**Architecture:** Один файл `cafes-dds-v2.html`. Якорь захардкожен (`WALLET_ANCHORS`, 1000/кошелёк). Ядро — `balanceEndOfDay(cafe, dnum)`: догружает нужные месяцы 2026 через существующий `loadData` (кэш localStorage), суммирует нетто **всех** строк кошелька (включая переводы) вперёд/назад от якоря. Помесячные значения и значение на произвольную дату — производные от ядра. Результаты считаются в `refresh()` / при смене даты, кладутся в `lastBalances` / `lastArbBalances`, рисуются в `renderMatrix` под плашками итогов.

**Tech Stack:** Vanilla JS + HTML + CSS, без сборки/тест-раннера. Проверка ядра — Node-скрипт на реальных данных GAS; визуал — браузер через `scripts/static-server.cjs`.

## Global Constraints

- Один файл: `cafes-dds-v2.html`. GAS/бэкенд **не трогать**.
- Якорь = остаток на **начало 01.05.2026** (= конец 30.04.2026), 1000 ₸ по каждому из 6 кошельков каждого кафе.
- Остаток — **физический**: суммировать ВСЕ строки кошелька, включая `section==='Операция'` и `activity==='Техническая операция'` (в отличие от матрицы).
- `balanceEnd(w, D)` = anchor[w] + Σ amount(o) при `01.05.2026 ≤ дата(o) ≤ D` − Σ amount(o) при `D < дата(o) ≤ 30.04.2026`.
- Даты сравнивать числом `ГГГГММДД` из строки `"ДД.ММ.ГГГГ"`.
- Год — 2026. Данные: терренкур апр–июнь, достык май–июнь; чего нет — нетто 0.
- Блоки сверху (после `totalsBarHtml`, до `overviewHtml`), стиль `sprint-tbl`, группировка безнал/нал, строка ИТОГО, без колонки Δ.
- Инвариант: Σ(конец−начало месяца) по кошелькам == «Чистый CF» (`m.netCF`).
- Не ломать: матрица, водопад+пончик, детализация по статье, детектор брака, печать, переключатели.

## Тестовое окружение

Нет unit-тестов. Две проверки:
- **Node** (`tmp_*.cjs`, удалять после) — тянет данные с GAS, проверяет инвариант и опорные значения ядра.
- **Браузер** — `node scripts/static-server.cjs` → `http://localhost:8765/cafes-dds-v2.html`.

Перед коммитом каждого шага с JS — проверка синтаксиса:
```bash
node -e "const fs=require('fs');const s=fs.readFileSync('cafes-dds-v2.html','utf8');const m=s.match(/<script>([\s\S]*?)<\/script>/);fs.writeFileSync('tmp_check.js',m[1]);" && node --check tmp_check.js && echo "JS OK" && rm tmp_check.js
```

## File Structure

- Modify: `cafes-dds-v2.html` — единственный файл:
  - константы: `WALLET_ANCHORS` (рядом с `GAS_URL`/`MONTH_NAMES`);
  - состояние: `lastBalances`, `lastArbBalances`, `state.balanceDate`;
  - утилиты: `ymd()`, `lastDayOfMonthYmd()`, `todayYmd()`;
  - ядро: `balanceEndOfDay()` (+ загрузчик месяцев);
  - агрегаторы: `computeMonthly()`, `computeArb()`;
  - рендер: `balancesHtml()`, `arbBalancesHtml()` + вставка в `renderMatrix`;
  - оркестрация: вызовы в `refresh()` + слушатель смены даты;
  - CSS: классы блоков остатков.

---

### Task 1: Якорь, утилиты дат и ядро `balanceEndOfDay` (+ Node-проверка инварианта)

**Files:**
- Modify: `cafes-dds-v2.html` (константы ~стр. 163–166; функции — рядом с `loadData`/`buildMatrix`)

**Interfaces:**
- Consumes: существующий `loadData(cafe, month, force)` → `data` с `data.wallets`, `data.rows` (поля `wallet, amount, date, year` и пр.).
- Produces:
  - `WALLET_ANCHORS` (объект, см. ниже);
  - `ymd(s)` — `"ДД.ММ.ГГГГ"` → число `ГГГГММДД` (например 20260501);
  - `lastDayOfMonthYmd(year, month)` → число `ГГГГММДД` последнего дня месяца;
  - `todayYmd()` → число `ГГГГММДД` сегодня;
  - `async balanceEndOfDay(cafe, dnum)` → `{ bal: {walletName: число}, earliest: число|null }`, где `bal` — остаток на конец дня `dnum` по каждому кошельку из `WALLET_ANCHORS[cafe]`, `earliest` — минимальная `ymd` среди загруженных строк (или null).

- [ ] **Step 1: Добавить константу `WALLET_ANCHORS`** — после `MONTH_NAMES` (~стр. 166):

```javascript
// Стартовые остатки кошельков на НАЧАЛО 01.05.2026 (= конец 30.04.2026).
// ВРЕМЕННО 1000 по каждому — заменить на реальные значения по кошелькам.
const ANCHOR_YMD = 20260501;          // момент якоря (начало дня)
const ANCHOR_PREV_YMD = 20260430;     // конец предыдущего дня = тот же момент
const WALLET_ANCHORS = {
  terrenkur: { 'ИП Филатов б/н Kaspi': 1000, 'ИП Филатов б/н Халык': 1000,
               'Касса Cream нал.': 1000, 'Дима Ф. нал.': 1000,
               'Рауан М. нал.': 1000, 'Регина нал.': 1000 },
  dostyk:    { 'ИП Мекебай б/н Kaspi': 1000, 'ИП Мекебай б/н Халык': 1000,
               'Касса CreamWine нал.': 1000, 'Дмитрий В. нал.': 1000,
               'Рауан М. нал.': 1000, 'Регина нал.': 1000 }
};
```

- [ ] **Step 2: Добавить утилиты дат** — рядом с `fmt`/`escHtml` (~стр. 184):

```javascript
// "ДД.ММ.ГГГГ" → число ГГГГММДД для сравнения дат.
function ymd(s) {
  const m = String(s).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return 0;
  return parseInt(m[3] + m[2] + m[1], 10);
}
function lastDayOfMonthYmd(year, month) {
  const d = new Date(year, month, 0).getDate();   // month 1..12, день 0 след.месяца
  return year * 10000 + month * 100 + d;
}
function todayYmd() {
  const t = new Date();
  return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate();
}
```

- [ ] **Step 3: Добавить ядро `balanceEndOfDay`** — после `loadData` (~стр. 207):

```javascript
// Остаток каждого кошелька кафе на КОНЕЦ дня dnum (число ГГГГММДД).
// Физический баланс: суммируем ВСЕ строки кошелька (включая переводы).
// Якорь привязан к началу 01.05.2026: вперёд (дата в [01.05..dnum]) прибавляем,
// назад (дата в (dnum..30.04]) вычитаем.
async function balanceEndOfDay(cafe, dnum) {
  const anchors = WALLET_ANCHORS[cafe] || {};
  const bal = {};
  Object.keys(anchors).forEach(w => { bal[w] = anchors[w]; });

  // Какие месяцы 2026 нужны: между якорём и выбранной датой.
  const dMonth = Math.floor((dnum % 10000) / 100);   // 1..12
  let months;
  if (dnum >= ANCHOR_YMD) months = range(5, dMonth);   // май..месяц даты
  else months = range(dMonth, 4);                      // месяц даты..апрель
  // знак вклада строки относительно якоря
  function contrib(row) {
    const ry = ymd(row.date);
    if (ry >= ANCHOR_YMD && ry <= dnum) return row.amount;        // вперёд
    if (ry > dnum && ry <= ANCHOR_PREV_YMD) return -row.amount;   // назад
    return 0;
  }
  let earliest = null;
  for (const mo of months) {
    let data;
    try { data = await loadData(cafe, mo, false); } catch (e) { continue; }
    data.rows.forEach(r => {
      const ry = ymd(r.date);
      if (ry && (earliest === null || ry < earliest)) earliest = ry;
      if (bal[r.wallet] === undefined) return;       // кошелёк не из якоря — пропускаем
      bal[r.wallet] += contrib(r);
    });
  }
  return { bal, earliest };
}
// [a..b] включительно; если a>b — пустой массив.
function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}
```

- [ ] **Step 4: Проверить синтаксис** — командой из «Тестовое окружение». Ожидаемо: `JS OK`.

- [ ] **Step 5: Node-проверка ядра и инварианта** — создать `tmp_bal.cjs`:

```javascript
const fs = require('fs');
const src = fs.readFileSync('cafes-dds-v2.html', 'utf8');
const GAS_URL = src.match(/const GAS_URL = '([^']+)'/)[1];
const grab = re => src.match(re)[0];
// вытаскиваем из файла нужные куски и собираем модуль
eval(grab(/const ANCHOR_YMD[\s\S]*?};\n};/) || grab(/const ANCHOR_YMD[\s\S]*?\n};/));
eval('(' + grab(/function ymd\(s\)[\s\S]*?\n}/).replace('function ymd','function ymd') + ')'); // noop guard
// проще: переопределяем функции здесь же
function ymd(s){const m=String(s).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);return m?parseInt(m[3]+m[2]+m[1],10):0;}
function range(a,b){const o=[];for(let i=a;i<=b;i++)o.push(i);return o;}
const cache={};
async function loadData(cafe,month){const k=cafe+month;if(cache[k])return cache[k];
  const r=await fetch(GAS_URL+'?cafe='+cafe+'&month='+month,{redirect:'follow'});
  const j=await r.json();if(!j.ok)throw new Error(j.error);cache[k]=j.data;return j.data;}
const ANCHOR_YMD2=20260501, ANCHOR_PREV2=20260430;
async function bal(cafe,dnum){
  const anchors=WALLET_ANCHORS[cafe];const b={};Object.keys(anchors).forEach(w=>b[w]=anchors[w]);
  const dM=Math.floor((dnum%10000)/100);
  const months=dnum>=ANCHOR_YMD2?range(5,dM):range(dM,4);
  for(const mo of months){let d;try{d=await loadData(cafe,mo);}catch(e){continue;}
    d.rows.forEach(r=>{const ry=ymd(r.date);if(b[r.wallet]===undefined)return;
      if(ry>=ANCHOR_YMD2&&ry<=dnum)b[r.wallet]+=r.amount;
      else if(ry>dnum&&ry<=ANCHOR_PREV2)b[r.wallet]-=r.amount;});}
  return b;}
(async()=>{
  for(const cafe of ['terrenkur','dostyk']){
    console.log('\n== '+cafe+' ==');
    const apr30=await bal(cafe,20260430), may01=await bal(cafe,20260501),
          may31=await bal(cafe,20260531), jun01start=await bal(cafe,20260531);
    const sumAnchor=Object.values(WALLET_ANCHORS[cafe]).reduce((s,v)=>s+v,0);
    const sum=o=>Object.values(o).reduce((s,v)=>s+v,0);
    console.log('30.04 (=якорь) сумма:',sum(apr30),'ожидание',sumAnchor,apr30);
    // инвариант: конец мая - начало мая (=30.04) == netCF мая
    const d=await loadData(cafe,5);
    // netCF мая = сумма всех нетех. строк (как m.netCF)
    const netCF=d.rows.filter(r=>r.activity!=='Техническая операция'&&r.section!=='Операция')
      .reduce((s,r)=>s+r.amount,0);
    const deltaMay=sum(may31)-sum(apr30);
    console.log('Δсумма(май)=',deltaMay,'netCF(май)=',netCF,
      Math.abs(deltaMay-netCF)<0.01?'OK ✓':'MISMATCH ✗');
  }
})();
```

Запуск: `node tmp_bal.cjs; rm tmp_bal.cjs`
Ожидаемо: для обоих кафе `30.04 сумма == 6000` (= 6×1000), и `Δсумма(май) == netCF(май)` → `OK ✓`.

- [ ] **Step 6: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): якорь WALLET_ANCHORS + утилиты дат + ядро balanceEndOfDay"
```

---

### Task 2: Агрегаторы `computeMonthly` / `computeArb` + состояние

**Files:**
- Modify: `cafes-dds-v2.html` (состояние ~стр. 168–174; функции — после `balanceEndOfDay`)

**Interfaces:**
- Consumes: `balanceEndOfDay(cafe, dnum)`, `lastDayOfMonthYmd`, `todayYmd`, `ANCHOR_*`, `WALLET_ANCHORS`, `loadData` (для списка кошельков `data.wallets`).
- Produces:
  - `state.balanceDate` — строка `ГГГГ-ММ-ДД` (для `<input type="date">`), по умолчанию сегодня;
  - `let lastBalances = null; let lastArbBalances = null;`
  - `async computeMonthly(cafe, month, year)` → `{ wallets, start:{w:num}, end:{w:num}, isCurrent, endLabel }`;
  - `async computeArb(cafe, dnum)` → `{ wallets, bal:{w:num}, beforeData:bool, dnum }`;
  - вспом. `walletsOrdered(cafe, data)` → массив `{name, type}` (безнал сверху), на основе `data.wallets`.

- [ ] **Step 1: Расширить состояние** — в объект `state` добавить `balanceDate`:

```javascript
let state = {
  cafe: 'terrenkur',
  month: new Date().getMonth() + 1,
  hideZeros: true,
  donutMode: 'expense',   // expense | revenue | payout — что показывает пончик
  drillArticle: null,     // имя статьи с раскрытым списком операций (null = свёрнуто)
  balanceDate: (function () {
    const t = new Date();
    const p = n => String(n).padStart(2, '0');
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
  })()                    // дата для блока «остаток на произвольный день» (ГГГГ-ММ-ДД)
};
let lastData = null;
let lastBalances = null;     // данные помесячного блока остатков
let lastArbBalances = null;  // данные блока произвольной даты
```

- [ ] **Step 2: Добавить `walletsOrdered`** — после `balanceEndOfDay`:

```javascript
// Кошельки кафе в порядке отображения: безнал сверху, затем нал.
// Берём из data.wallets (живой список), пересекаем с якорными именами.
function walletsOrdered(data) {
  return data.wallets.slice().sort((a, b) =>
    (a.type === b.type) ? 0 : (a.type === 'безнал' ? -1 : 1));
}
```

- [ ] **Step 3: Добавить `computeMonthly`**:

```javascript
// Остатки на начало (= конец последнего дня прошлого месяца) и на конец/сегодня.
async function computeMonthly(cafe, month, year) {
  const startD = lastDayOfMonthYmd(year, month - 1); // конец прошлого месяца
  const today = todayYmd();
  const isCurrent = (month === (new Date().getMonth() + 1)) && (year === new Date().getFullYear());
  const endD = isCurrent ? today : lastDayOfMonthYmd(year, month);

  const startRes = await balanceEndOfDay(cafe, startD);
  const endRes = await balanceEndOfDay(cafe, endD);
  const data = await loadData(cafe, month, false);

  const p = n => String(n).padStart(2, '0');
  const td = new Date();
  const endLabel = isCurrent
    ? 'сегодня (' + p(td.getDate()) + '.' + p(td.getMonth() + 1) + ')'
    : 'конец';
  return { wallets: walletsOrdered(data), start: startRes.bal, end: endRes.bal,
           isCurrent, endLabel };
}
```

- [ ] **Step 4: Добавить `computeArb`**:

```javascript
// Остаток всех кошельков на конец выбранного дня (число dnum = ГГГГММДД).
async function computeArb(cafe, dnum) {
  const res = await balanceEndOfDay(cafe, dnum);
  // для списка кошельков берём ближайший доступный месяц (выбранный в дашборде)
  const data = await loadData(cafe, state.month, false);
  const beforeData = res.earliest !== null && dnum < res.earliest;
  return { wallets: walletsOrdered(data), bal: res.bal, beforeData, dnum };
}
```

- [ ] **Step 5: Проверить синтаксис** — команда из «Тестовое окружение». Ожидаемо `JS OK`.

- [ ] **Step 6: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): computeMonthly/computeArb + состояние balanceDate"
```

---

### Task 3: CSS и рендер блоков `balancesHtml` / `arbBalancesHtml`

**Files:**
- Modify: `cafes-dds-v2.html` (`<style>` — рядом с `.drill-*`; функции — перед `renderMatrix`)

**Interfaces:**
- Consumes: результат `computeMonthly` (`lastBalances`) и `computeArb` (`lastArbBalances`); `fmt`, `escHtml`, `state.balanceDate`.
- Produces:
  - `function balancesHtml(b)` → HTML помесячного блока (или '' если `!b`);
  - `function arbBalancesHtml(a)` → HTML блока даты (или '' если `!a`);
  - CSS-классы `.bal-*`.

- [ ] **Step 1: Добавить CSS** — после блока `.drill-tbl tfoot` (перед `@media print`):

```css
  /* Блоки остатков по кошелькам */
  .bal-wrap { margin: 0 0 16px; display: flex; gap: 14px; flex-wrap: wrap; }
  .bal-card { flex: 1; min-width: 340px; background: #fff; border: 1px solid #111;
              border-radius: 8px; padding: 12px 16px; }
  .bal-h { font-size: 11px; font-weight: 700; text-transform: uppercase;
           letter-spacing: .05em; color: #444; margin-bottom: 10px; }
  .bal-date { font-size: 12px; font-family: inherit; border: 1px solid #D1D5DB;
              border-radius: 6px; padding: 4px 8px; margin-left: 8px; }
  .bal-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
  .bal-tbl th, .bal-tbl td { padding: 4px 8px; border-bottom: 1px solid #EEE; }
  .bal-tbl th { text-align: right; color: #6B7280; font-weight: 700; }
  .bal-tbl th:first-child { text-align: left; }
  .bal-tbl td { text-align: right; font-variant-numeric: tabular-nums; }
  .bal-tbl td:first-child { text-align: left; color: #374151; }
  .bal-sec td { font-weight: 700; color: #111; background: #F9FAFB; }
  .bal-total td { font-weight: 800; border-top: 2px solid #111; border-bottom: none; }
  .bal-note { margin-top: 8px; font-size: 11px; color: #B45309; }
```

- [ ] **Step 2: Добавить `balancesHtml`** — перед `renderMatrix`:

```javascript
// Помесячный блок остатков: Кошелёк · На начало · Конец/Сегодня (без Δ).
function balancesHtml(b) {
  if (!b) return '';
  const nb = b.wallets.filter(w => w.type === 'безнал');
  const nc = b.wallets.filter(w => w.type === 'нал');
  let startSum = 0, endSum = 0;
  const rowFor = w => {
    const s = b.start[w.name] || 0, e = b.end[w.name] || 0;
    startSum += s; endSum += e;
    return '<tr><td>' + escHtml(w.name) + '</td>' +
      '<td>' + fmt(s) + '</td><td>' + fmt(e) + '</td></tr>';
  };
  let rows = '';
  if (nb.length) { rows += '<tr class="bal-sec"><td colspan="3">Безналичные</td></tr>'; nb.forEach(w => rows += rowFor(w)); }
  if (nc.length) { rows += '<tr class="bal-sec"><td colspan="3">Наличные</td></tr>'; nc.forEach(w => rows += rowFor(w)); }
  rows += '<tr class="bal-total"><td>ИТОГО</td><td>' + fmt(startSum) + '</td><td>' + fmt(endSum) + '</td></tr>';
  return '<div class="bal-card">' +
    '<div class="bal-h">Остатки по кошелькам · на начало → ' + escHtml(b.endLabel) + '</div>' +
    '<table class="bal-tbl"><thead><tr><th>Кошелёк</th><th>На начало</th><th>' +
      (b.isCurrent ? 'Сегодня' : 'Конец') + '</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>';
}
```

- [ ] **Step 3: Добавить `arbBalancesHtml`**:

```javascript
// Блок «остаток на произвольный день»: поле даты + остаток на конец дня.
function arbBalancesHtml(a) {
  if (!a) return '';
  const nb = a.wallets.filter(w => w.type === 'безнал');
  const nc = a.wallets.filter(w => w.type === 'нал');
  let sum = 0;
  const rowFor = w => {
    const v = a.bal[w.name] || 0; sum += v;
    return '<tr><td>' + escHtml(w.name) + '</td><td>' + fmt(v) + '</td></tr>';
  };
  let rows = '';
  if (nb.length) { rows += '<tr class="bal-sec"><td colspan="2">Безналичные</td></tr>'; nb.forEach(w => rows += rowFor(w)); }
  if (nc.length) { rows += '<tr class="bal-sec"><td colspan="2">Наличные</td></tr>'; nc.forEach(w => rows += rowFor(w)); }
  rows += '<tr class="bal-total"><td>ИТОГО</td><td>' + fmt(sum) + '</td></tr>';
  const note = a.beforeData
    ? '<div class="bal-note">До первых данных кафе операций нет — остаток принят равным якорю.</div>' : '';
  return '<div class="bal-card">' +
    '<div class="bal-h">Остаток на конец дня' +
      '<input type="date" class="bal-date" id="balDate" value="' + escHtml(state.balanceDate) + '"></div>' +
    '<table class="bal-tbl"><thead><tr><th>Кошелёк</th><th>Остаток</th></tr></thead><tbody>' +
    rows + '</tbody></table>' + note + '</div>';
}
```

- [ ] **Step 4: Вставить блоки в `renderMatrix`** — найти `let h = totalsBarHtml(m);` и добавить после неё:

```javascript
  let h = totalsBarHtml(m);
  h += '<div class="bal-wrap">' + balancesHtml(lastBalances) + arbBalancesHtml(lastArbBalances) + '</div>';
  h += overviewHtml(m);
```

- [ ] **Step 5: Проверить синтаксис** — команда из «Тестовое окружение». Ожидаемо `JS OK`.

- [ ] **Step 6: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): рендер блоков остатков balancesHtml/arbBalancesHtml + CSS"
```

---

### Task 4: Оркестрация — расчёт в `refresh()` и смена даты

**Files:**
- Modify: `cafes-dds-v2.html` (`refresh()` ~стр. 564–581; слушатель `#matrix` в `init()`; `@media print`)

**Interfaces:**
- Consumes: `computeMonthly`, `computeArb`, `state.balanceDate`, `ymd`, `lastBalances`, `lastArbBalances`.
- Produces: заполнение `lastBalances`/`lastArbBalances` перед рендером; обработка `change` поля `#balDate`.

- [ ] **Step 1: Считать остатки в `refresh()`** — после `const data = await loadData(...)`, перед `renderMatrix(data)`:

```javascript
    const data = await loadData(state.cafe, state.month, force);
    const year = new Date().getFullYear();
    lastBalances = await computeMonthly(state.cafe, state.month, year);
    const dnum = parseInt(state.balanceDate.replace(/-/g, ''), 10);
    lastArbBalances = await computeArb(state.cafe, dnum);
    renderMatrix(data);
```

- [ ] **Step 2: Слушатель смены даты** — внутри `init()`, рядом со слушателем `#matrix` (клик), добавить отдельный `change`:

```javascript
  // Смена даты в блоке «остаток на произвольный день» — пересчёт только блока 2.
  document.getElementById('matrix').addEventListener('change', async e => {
    const inp = e.target.closest('#balDate');
    if (!inp || !lastData) return;
    state.balanceDate = inp.value;
    const dnum = parseInt(state.balanceDate.replace(/-/g, ''), 10);
    lastArbBalances = await computeArb(state.cafe, dnum);
    renderMatrix(lastData);
  });
```

- [ ] **Step 3: Скрыть поле даты при печати** — в `@media print` добавить правило:

```css
    .bal-date { display: none; }
```

(оставляем значение видимым иначе — но при печати достаточно текста заголовка; чтобы дата всё же печаталась, добавить рядом span — НЕ требуется по спеке, печатаем без интерактивного поля.)

- [ ] **Step 4: Проверить синтаксис** — команда из «Тестовое окружение». Ожидаемо `JS OK`.

- [ ] **Step 5: Браузерная проверка полного сценария**

`node scripts/static-server.cjs` → открыть `cafes-dds-v2.html`. Проверить:
1. Под плашками — два блока остатков рядом.
2. Терренкур, **май**: «На начало» = 1000 по каждому кошельку; «Конец» = 1000 + майское нетто (сверить ИТОГО с тем, что покажет Node-инвариант).
3. Терренкур, **июнь** (текущий): заголовок «… → сегодня (ДД.ММ)»; «На начало» (июнь) == «Конец» (май).
4. Блок даты: ввести **2026-05-01** → каждый кошелёк = 1000 + операции 1 мая; ввести **2026-04-30** → ровно 1000; ввести день в апреле (терренкур) → значения отличаются (откат назад); для достыка дата до мая → 1000 + пометка.
5. Σ ИТОГО(конец) − ИТОГО(начало) совпадает с «Чистый CF» из плашек.
6. «Скрыть нулевые», переключение кафе/месяца, водопад/пончик, детализация по статье — не сломаны; консоль без ошибок.

- [ ] **Step 6: Node-проверка опорных значений** — создать `tmp_bal2.cjs` (повторяет ядро как в Task 1 Step 5) и вывести `bal(cafe, 20260501)` и `bal(cafe, 20260430)` для обоих кафе; проверить: 30.04 → все 1000; 01.05 → 1000 + сумма операций кошелька за 1 мая. Запуск `node tmp_bal2.cjs; rm tmp_bal2.cjs`. (Скрипт удалить после.)

- [ ] **Step 7: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): оркестрация остатков в refresh + смена даты + печать"
```

---

## Self-Review

**Spec coverage:**
- Якорь захардкожен 1000/кошелёк → Task 1 Step 1. ✓
- Физический остаток (все строки вкл. переводы) → Task 1 Step 3 (нет фильтра tech). ✓
- `balanceEnd` вперёд/назад от якоря → Task 1 Step 3 `contrib`. ✓
- Помесячный блок начало/конец/сегодня → Task 2 `computeMonthly` + Task 3 `balancesHtml`. ✓
- Блок произвольной даты, конец дня, до 01.05 → Task 2 `computeArb` + Task 3 `arbBalancesHtml` + Task 4 смена даты. ✓
- Группировка безнал/нал, ИТОГО, без Δ → Task 3 рендеры. ✓
- Расположение сверху → Task 3 Step 4. ✓
- Пометка «до данных нет» → Task 2 `beforeData` + Task 3 note. ✓
- Печать (поле даты скрыть) → Task 4 Step 3. ✓
- Инвариант Σ(конец−начало)==netCF → Task 1 Step 5 (Node). ✓
- Не ломать существующее → Task 4 Step 5 п.6. ✓

**Placeholder scan:** код приведён целиком; в Task 1 Step 5 Node-скрипт самодостаточен (переопределяет ядро локально, чтобы не зависеть от eval HTML).

**Type consistency:** `balanceEndOfDay`→`{bal, earliest}`; `computeMonthly`→`{wallets,start,end,isCurrent,endLabel}`; `computeArb`→`{wallets,bal,beforeData,dnum}`; `balancesHtml(lastBalances)`, `arbBalancesHtml(lastArbBalances)`; `state.balanceDate` (ГГГГ-ММ-ДД) ↔ `dnum` (ГГГГММДД через replace). Имена согласованы между задачами.
