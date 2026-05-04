# Редизайн «Сводная» + кнопка печати — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Три изменения в `dds.html`: фиксированный порядок магазинов в «Сводная», редизайн таблицы (тёмно-синяя шапка, полная сетка), кнопка печати во всех 5 секциях.

**Architecture:** Все изменения в одном файле `dds.html`. Задачи независимы и применяются последовательно. GAS не затрагивается. Нет тестового фреймворка — верификация визуальная через браузер.

**Tech Stack:** Vanilla JS, HTML, CSS, Tailwind CDN (только для layout-классов в HTML, не для summary-tbl)

---

## Файлы

- **Modify:** `dds.html` (единственный изменяемый файл)
  - CSS (строки ~181–198): заменить стили `.summary-tbl` и группы
  - CSS (после строки 198): добавить `.print-btn` и `@media print`
  - HTML (строка ~317): обернуть заголовок Обзор в flex-div с кнопкой
  - HTML (строки ~332–340): добавить print-btn в правую панель Куда ушли
  - HTML (строки ~353–358): добавить print-btn рядом с «Скрыть нулевые» в Сводная
  - HTML (строка ~367): обернуть заголовок По магазинам в flex-div с кнопкой
  - HTML (строка ~373): обернуть заголовок По дням в flex-div с кнопкой
  - JS (строка ~211, после `INCOME_ARTICLE_PRIORITY`): добавить `DDS_STORES_ORDER`
  - JS (строки ~1165–1169): заменить сортировку магазинов на фиксированный порядок
  - JS (строки ~1219–1223): обновить `renderSummaryCell`
  - JS (строки ~1243–1252): обновить `thead` в `renderSummaryMatrix`
  - JS (строки ~1274–1287): обновить рендер строк статей в `renderSummaryMatrix`

---

## Task 1: DDS_STORES_ORDER + фиксированный порядок магазинов

**Files:**
- Modify: `dds.html:211` (после `INCOME_ARTICLE_PRIORITY`)
- Modify: `dds.html:1165–1169` (сортировка магазинов в `buildSummaryData`)

- [ ] **Step 1: Добавить константу DDS_STORES_ORDER**

Найти строку (около 211):
```js
  const INCOME_ARTICLE_PRIORITY = ['Выручка от продаж', 'Возврат товаров'];
```

Добавить **после** неё:
```js
  const DDS_STORES_ORDER = [
    'Офис',
    'Магазин Астана',
    'Магазин Мира',
    'Магазин Есентай',
    'Магазин Абайка',
    'Магазин Восход',
    'Магазин Above',
    'Магазин Above Астана',
    'Магазин Kaspi'
  ];
```

- [ ] **Step 2: Заменить сортировку магазинов в buildSummaryData**

Найти блок (строки ~1165–1169):
```js
  // Сортировка магазинов: по убыванию оборота, тайбрейкер — алфавит; «Компания» исключается
  const stores = Object.keys(storeTurnover).sort((a, b) => {
    const diff = storeTurnover[b] - storeTurnover[a];
    return diff !== 0 ? diff : a.localeCompare(b, 'ru');
  }).filter(s => s !== 'Компания');
```

Заменить на:
```js
  // Фиксированный порядок магазинов; «Компания» исключается
  const knownStores = new Set(DDS_STORES_ORDER);
  const extraStores = Object.keys(storeTurnover)
    .filter(s => !knownStores.has(s) && s !== 'Компания')
    .sort((a, b) => a.localeCompare(b, 'ru'));
  const stores = [
    ...DDS_STORES_ORDER.filter(s => storeTurnover[s]),
    ...extraStores
  ];
```

- [ ] **Step 3: Визуальная проверка**

Открыть `dds.html` → перейти в «Сводная» → убедиться, что колонки идут в порядке: Офис → Астана → Мира → Есентай → Абайка → Восход → Above → Above Астана → Kaspi (только те, у которых есть данные за месяц). Магазины, не входящие в список — появляются последними, алфавитно.

- [ ] **Step 4: Коммит**

```bash
git add dds.html
git commit -m "feat: add DDS_STORES_ORDER — fixed store column order in Сводная"
```

---

## Task 2: CSS-редизайн .summary-tbl (Стиль A)

**Files:**
- Modify: `dds.html:181–198` (CSS блок `.summary-tbl` и группы)

- [ ] **Step 1: Заменить CSS блок summary-tbl и sg-* (строки 181–198)**

Найти (точный блок, строки 181–198):
```css
    .summary-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
    .summary-tbl th { padding: 9px 10px; text-align: right; font-size: 10px; font-weight: 700; color: #6B7280; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #E5E7EB; background: #F9FAFB; white-space: nowrap; position: sticky; top: 0; z-index: 3; }
    .summary-tbl th:first-child { text-align: left; position: sticky; left: 0; z-index: 4; min-width: 180px; max-width: 240px; }
    .summary-tbl th:nth-child(2) { position: sticky; left: 180px; z-index: 4; background: #F0FDF4; }
    .summary-tbl td { padding: 8px 10px; border-bottom: 1px solid #F3F4F6; text-align: right; white-space: nowrap; }
    .summary-tbl td:first-child { text-align: left; position: sticky; left: 0; background: #fff; z-index: 1; font-size: 12px; color: #374151; max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
    .summary-tbl td:nth-child(2) { position: sticky; left: 180px; background: #F0FDF4; z-index: 1; font-weight: 700; }
    .summary-tbl tr:hover td { background: #F9FAFB; }
    .summary-tbl tr:hover td:first-child, .summary-tbl tr:hover td:nth-child(2) { background: #F0FDF4; }
    .summary-tbl .sm-income { color: #059669; font-weight: 700; }
    .summary-tbl .sm-expense { color: #DC2626; font-weight: 700; }
    .summary-tbl .sm-zero { color: #D1D5DB; }
    .sg-income td { background: #F0FDF4 !important; }
    .sg-income td:first-child { color: #059669; font-weight: 800; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
    .sg-expense td { background: #FEF2F2 !important; }
    .sg-expense td:first-child { color: #B91C1C; font-weight: 800; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
    .sg-neutral td { background: #F9FAFB !important; }
    .sg-neutral td:first-child { color: #6B7280; font-weight: 800; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
```

Заменить на:
```css
    .summary-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
    .summary-tbl th { padding: 9px 10px; text-align: right; font-size: 11px; font-weight: 700; color: #fff; background: #1E3A5F; text-transform: uppercase; letter-spacing: 0.04em; border: 1px solid #2d4e73; white-space: nowrap; position: sticky; top: 0; z-index: 3; }
    .summary-tbl th:first-child { text-align: left; position: sticky; left: 0; z-index: 4; min-width: 180px; max-width: 240px; background: #1E3A5F; }
    .summary-tbl th:nth-child(2) { position: sticky; left: 180px; z-index: 4; background: #15803D; border-color: #166534; }
    .summary-tbl td { padding: 8px 10px; border: 1px solid #E5E7EB; text-align: right; white-space: nowrap; color: #111827; }
    .summary-tbl td:first-child { text-align: left; position: sticky; left: 0; background: #fff; z-index: 1; font-size: 12px; color: #374151; max-width: 240px; overflow: hidden; text-overflow: ellipsis; padding-left: 24px; }
    .summary-tbl td:nth-child(2) { position: sticky; left: 180px; z-index: 1; font-weight: 700; }
    .summary-tbl tr.sma-row:hover td { background: #F0F9FF !important; }
    .summary-tbl tr.sma-row:hover td:nth-child(2) { background: #DCFCE7 !important; }
    .summary-tbl .sm-income { color: #15803D; font-weight: 700; }
    .summary-tbl .sm-expense { color: #DC2626; font-weight: 700; }
    .summary-tbl .sm-zero { color: #6B7280; }
    .sg-income td { background: #EFF6FF !important; color: #1E3A5F; font-weight: 700; font-size: 12px; }
    .sg-income td:first-child { border-left: 4px solid #2563EB; padding-left: 10px; }
    .sg-expense td { background: #FFF7ED !important; color: #7C2D12; font-weight: 700; font-size: 12px; }
    .sg-expense td:first-child { border-left: 4px solid #EA580C; padding-left: 10px; }
    .sg-neutral td { background: #F3F4F6 !important; color: #374151; font-weight: 700; font-size: 12px; }
    .sg-neutral td:first-child { border-left: 4px solid #6B7280; padding-left: 10px; }
```

- [ ] **Step 2: Визуальная проверка**

Открыть «Сводная» → проверить:
- Шапка таблицы тёмно-синяя (`#1E3A5F`), белый текст
- Колонка «Итого» в шапке — зелёная (`#15803D`)
- Группы поступлений: голубоватый фон (`#EFF6FF`), синий левый бордер
- Группы расходов: оранжеватый фон (`#FFF7ED`), оранжевый левый бордер
- Строки статей: полная сетка `#E5E7EB`
- Hover на строках статей: голубоватый фон

- [ ] **Step 3: Коммит**

```bash
git add dds.html
git commit -m "feat: redesign summary-tbl — dark blue header, full grid, colored group rows"
```

---

## Task 3: renderSummaryCell + обновление renderSummaryMatrix

**Files:**
- Modify: `dds.html:1219–1223` (функция `renderSummaryCell`)
- Modify: `dds.html:1243–1290` (функция `renderSummaryMatrix` — thead и tbody строк статей)

- [ ] **Step 1: Обновить renderSummaryCell**

Найти (строки 1219–1223):
```js
function renderSummaryCell(value) {
  if (Math.abs(value) < 0.01) return `<span class="sm-zero">—</span>`;
  if (value > 0) return `<span class="sm-income">${fmt(value)}</span>`;
  return `<span class="sm-expense">${fmt(value)}</span>`;
}
```

Оставить без изменений — классы `sm-income`, `sm-expense`, `sm-zero` теперь соответствуют новому CSS (зелёный, красный, серый «—»). Функция уже корректна.

- [ ] **Step 2: Обновить thead в renderSummaryMatrix**

Найти (строки ~1243–1252):
```js
  let html = `<table class="summary-tbl">`;

  // thead
  html += `<thead><tr>`;
  html += `<th>Статья</th>`;
  html += `<th style="text-align:right">Итого</th>`;
  stores.forEach(s => {
    html += `<th>${escHtml(s)}</th>`;
  });
  html += `</tr></thead>`;
```

Заменить на:
```js
  let html = `<table class="summary-tbl">`;

  // thead
  html += `<thead><tr>`;
  html += `<th>Статья</th>`;
  html += `<th style="text-align:right">Итого</th>`;
  stores.forEach(s => {
    html += `<th style="text-align:right">${escHtml(s)}</th>`;
  });
  html += `</tr></thead>`;
```

(Добавлен `text-align:right` в th магазинов для консистентности.)

- [ ] **Step 3: Обновить рендер строк статей — чередование + колонка Итого**

Найти (строки ~1273–1288):
```js
    // Строки статей
    g.articles.forEach(a => {
      const isZero = Math.abs(a.total) < 0.01;
      const rowHideClass = (hideZeros && isZero) ? ' data-zero="1" style="display:none"' : (isZero ? ' data-zero="1"' : '');
      html += `<tr class="sma-row"${rowHideClass}>`;
      html += `<td style="padding-left:20px">${escHtml(a.name)}</td>`;
      html += `<td>${renderSummaryCell(a.total)}</td>`;
      if (a.isCompanyWide) {
        html += `<td colspan="${stores.length}" style="text-align:center">${renderSummaryCell(a.total)}</td>`;
      } else {
        stores.forEach(s => {
          html += `<td>${renderSummaryCell(a.byStore[s] || 0)}</td>`;
        });
      }
      html += `</tr>`;
    });
```

Заменить на (добавляем счётчик строк `artRowIdx` перед блоком `groups.forEach` и используем его здесь):

Сначала найти строку перед `groups.forEach`:
```js
  // tbody
  html += `<tbody>`;
  groups.forEach(g => {
```

Заменить на:
```js
  // tbody
  html += `<tbody>`;
  let artRowIdx = 0;
  groups.forEach(g => {
```

Затем заменить блок строк статей:
```js
    // Строки статей
    g.articles.forEach(a => {
      const isZero = Math.abs(a.total) < 0.01;
      const rowHideClass = (hideZeros && isZero) ? ' data-zero="1" style="display:none"' : (isZero ? ' data-zero="1"' : '');
      const rowBg = (artRowIdx % 2 === 0) ? '#fff' : '#F9FAFB';
      artRowIdx++;
      const totalBg = a.total > 0 ? '#F0FDF4' : (a.total < 0 ? '#FFF5F5' : '');
      const totalBgStyle = totalBg ? ` background:${totalBg};` : '';
      html += `<tr class="sma-row"${rowHideClass} style="background:${rowBg}">`;
      html += `<td style="background:${rowBg}">${escHtml(a.name)}</td>`;
      html += `<td style="${totalBgStyle}font-weight:700">${renderSummaryCell(a.total)}</td>`;
      if (a.isCompanyWide) {
        html += `<td colspan="${stores.length}" style="text-align:center">${renderSummaryCell(a.total)}</td>`;
      } else {
        stores.forEach(s => {
          html += `<td>${renderSummaryCell(a.byStore[s] || 0)}</td>`;
        });
      }
      html += `</tr>`;
    });
```

- [ ] **Step 4: Визуальная проверка**

Открыть «Сводная» → проверить:
- Строки статей чередуются: белый / `#F9FAFB`
- Колонка «Итого» у поступлений — зелёный фон `#F0FDF4`, у расходов — `#FFF5F5`
- Значения: зелёные жирные для >0, красные жирные для <0, серый «—» для нуля

- [ ] **Step 5: Коммит**

```bash
git add dds.html
git commit -m "feat: update renderSummaryMatrix — alternating rows, Итого column bg, aligned thead"
```

---

## Task 4: Кнопка печати — CSS + HTML

**Files:**
- Modify: `dds.html:198` (после закрывающего `</style>` блока — вставить перед `</style>`)
- Modify: `dds.html:317` (секция Обзор)
- Modify: `dds.html:332` (секция Куда ушли)
- Modify: `dds.html:353` (секция Сводная)
- Modify: `dds.html:367` (секция По магазинам)
- Modify: `dds.html:373` (секция По дням)

- [ ] **Step 1: Добавить CSS для .print-btn (перед закрывающим </style>)**

Найти (строка ~198–199):
```css
    .sg-neutral td:first-child { border-left: 4px solid #6B7280; padding-left: 10px; }
  </style>
```

(После выполнения Task 2 эта строка будет выглядеть именно так. Добавить перед `</style>`):
```css
    .print-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; font-size: 13px; font-weight: 500; color: #374151; background: #F3F4F6; border: 1px solid #D1D5DB; border-radius: 6px; cursor: pointer; transition: background 0.15s; font-family: 'Manrope', sans-serif; }
    .print-btn:hover { background: #E5E7EB; }
```

- [ ] **Step 2: Добавить кнопку в секцию «Обзор»**

Найти (строка ~317):
```html
      <div class="section active" id="section-overview">
        <h2 class="section-title">Обзор</h2>
```

Заменить на:
```html
      <div class="section active" id="section-overview">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">Обзор</h2>
          <button class="print-btn" onclick="window.print()">🖨️ Печать</button>
        </div>
```

- [ ] **Step 3: Добавить кнопку в секцию «Куда ушли деньги»**

Найти (строка ~332–338):
```html
      <div class="section" id="section-expenses">
        <div class="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 class="section-title" style="margin-bottom:0">Куда ушли деньги</h2>
          <div class="flex gap-2 flex-wrap items-center">
            <div class="flex gap-1">
              <button class="sort-btn active" id="expTabList" onclick="setExpensesTab('list')">По статьям</button>
              <button class="sort-btn" id="expTabTable" onclick="setExpensesTab('table')">Таблица</button>
            </div>
          </div>
```

Заменить на:
```html
      <div class="section" id="section-expenses">
        <div class="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 class="section-title" style="margin-bottom:0">Куда ушли деньги</h2>
          <div class="flex gap-2 flex-wrap items-center">
            <div class="flex gap-1">
              <button class="sort-btn active" id="expTabList" onclick="setExpensesTab('list')">По статьям</button>
              <button class="sort-btn" id="expTabTable" onclick="setExpensesTab('table')">Таблица</button>
            </div>
            <button class="print-btn" onclick="window.print()">🖨️ Печать</button>
          </div>
```

- [ ] **Step 4: Добавить кнопку в секцию «Сводная»**

Найти (строки ~353–358):
```html
      <div class="section" id="section-summary">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">Сводная по статьям и магазинам</h2>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#6B7280;cursor:pointer;">
            <input type="checkbox" id="summaryHideZeros" checked onchange="toggleSummaryZeros()" style="accent-color:#10B981;">
            Скрыть нулевые
          </label>
```

Заменить на:
```html
      <div class="section" id="section-summary">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">Сводная по статьям и магазинам</h2>
          <div style="display:flex;align-items:center;gap:12px">
            <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#6B7280;cursor:pointer;">
              <input type="checkbox" id="summaryHideZeros" checked onchange="toggleSummaryZeros()" style="accent-color:#10B981;">
              Скрыть нулевые
            </label>
            <button class="print-btn" onclick="window.print()">🖨️ Печать</button>
          </div>
```

- [ ] **Step 5: Добавить кнопку в секцию «По магазинам»**

Найти (строки ~366–368):
```html
      <!-- ── РАЗДЕЛ 4: ПО МАГАЗИНАМ ── -->
      <div class="section" id="section-stores">
        <h2 class="section-title">По магазинам</h2>
```

Заменить на:
```html
      <!-- ── РАЗДЕЛ 4: ПО МАГАЗИНАМ ── -->
      <div class="section" id="section-stores">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">По магазинам</h2>
          <button class="print-btn" onclick="window.print()">🖨️ Печать</button>
        </div>
```

- [ ] **Step 6: Добавить кнопку в секцию «По дням»**

Найти (строки ~372–374):
```html
      <!-- ── РАЗДЕЛ 5: ПО ДНЯМ ── -->
      <div class="section" id="section-days">
        <h2 class="section-title">Деньги по дням</h2>
```

Заменить на:
```html
      <!-- ── РАЗДЕЛ 5: ПО ДНЯМ ── -->
      <div class="section" id="section-days">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">Деньги по дням</h2>
          <button class="print-btn" onclick="window.print()">🖨️ Печать</button>
        </div>
```

- [ ] **Step 7: Визуальная проверка**

Открыть каждую из 5 секций → убедиться, что кнопка «🖨️ Печать» отображается справа от заголовка. Нажать кнопку в любой секции — должен открыться диалог печати браузера.

- [ ] **Step 8: Коммит**

```bash
git add dds.html
git commit -m "feat: add print button to all 5 sections in dds.html"
```

---

## Task 5: @media print стили

**Files:**
- Modify: `dds.html` — добавить после блока `.print-btn` (внутри `<style>`)

- [ ] **Step 1: Добавить @page и @media print**

Найти (после `.print-btn:hover { background: #E5E7EB; }`, перед `</style>`):
```css
    .print-btn:hover { background: #E5E7EB; }
  </style>
```

Заменить на:
```css
    .print-btn:hover { background: #E5E7EB; }
    @page { size: A4 landscape; margin: 1cm; }
    @media print {
      body { background: #fff; }
      .sidebar,
      header,
      .print-btn,
      #overlay,
      #drillPanel,
      #stateLoading,
      #stateError,
      #stateEmpty { display: none !important; }
      .section:not(.active) { display: none !important; }
      .section.active { display: block !important; }
      .main-area { overflow: visible; padding: 0; }
      .app-layout { height: auto; overflow: visible; }
      .summary-tbl th, .summary-tbl td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
```

- [ ] **Step 2: Визуальная проверка**

1. Перейти в «Сводная» → нажать «🖨️ Печать»
2. В предпросмотре печати убедиться:
   - Sidebar (фильтры) скрыт
   - Header (кнопки ДДС/ОПиУ) скрыт
   - Неактивные секции скрыты
   - Сама кнопка «Печать» скрыта
   - Фоновые цвета таблицы сохранены (синяя шапка, цветные группы)
   - Ориентация — альбомная (A4 landscape)
3. Перейти в «Обзор» → нажать «🖨️ Печать» → убедиться, что печатается только Обзор

- [ ] **Step 3: Финальный коммит**

```bash
git add dds.html
git commit -m "feat: add @media print styles — A4 landscape, hide sidebar/nav/buttons"
```

---

## Self-Review: Покрытие спецификации

| Требование спека | Задача |
|-----------------|--------|
| `DDS_STORES_ORDER` константа, 9 магазинов | Task 1 Step 1 |
| `buildSummaryData` — фиксированный порядок, неизвестные → конец | Task 1 Step 2 |
| «Компания» исключается из stores (через isCompanyWide) | ✅ уже реализовано, не трогаем |
| `thead` тёмно-синий `#1E3A5F`, белый текст | Task 2 Step 1 |
| Колонка «Итого» в thead — `#15803D` | Task 2 Step 1 |
| `.sg-income`: `#EFF6FF`, `4px solid #2563EB`, `#1E3A5F` | Task 2 Step 1 |
| `.sg-expense`: `#FFF7ED`, `4px solid #EA580C`, `#7C2D12` | Task 2 Step 1 |
| `.sg-neutral`: `#F3F4F6`, `4px solid #6B7280` | Task 2 Step 1 |
| Статьи: полная сетка `#E5E7EB` | Task 2 Step 1 |
| Hover: `.sma-row` → `#F0F9FF`, Итого → `#DCFCE7` | Task 2 Step 1 |
| Значения: >0 `#15803D` жирный, <0 `#DC2626` жирный, =0 серый «—» | Task 3 Step 1 (CSS уже задан в Task 2) |
| Чередование строк: нечётные `#fff`, чётные `#F9FAFB` через JS | Task 3 Step 3 |
| Итого-колонка статей: `#F0FDF4` (>0) / `#FFF5F5` (<0) | Task 3 Step 3 |
| `padding-left: 24px` для первой ячейки статей | Task 2 Step 1 (CSS: `td:first-child`) |
| `.print-btn` CSS стиль | Task 4 Step 1 |
| Кнопка в 5 секциях: Обзор, Куда ушли, Сводная, По магазинам, По дням | Task 4 Steps 2–6 |
| `@page { size: A4 landscape; margin: 1cm; }` | Task 5 Step 1 |
| `@media print`: скрыть sidebar, header, неактивные секции, print-btn | Task 5 Step 1 |
| `print-color-adjust: exact` для summary-tbl | Task 5 Step 1 |
