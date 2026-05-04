# Раздел «Сводная» в dds.html — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить раздел «📋 Сводная» в `dds.html` — матрицу статей × магазины с группировкой, toggle нулевых строк и sticky-колонками.

**Architecture:** Frontend-only. Читаем глобальный `allRows` (уже загружен). GAS не трогаем. Все изменения только в `dds.html`: CSS класс `.summary-tbl`, новый HTML блок (nav + section), три новые JS функции (`buildSummaryData`, `renderSummaryMatrix`, `toggleSummaryZeros`) и точечные правки в `renderAll()` / `setSection()`.

**Tech Stack:** Vanilla JS, HTML, CSS, Tailwind (уже подключён). Данные из `allRows[]` — массив объектов `{ article, store, amount, activity, direction, type, ... }`.

---

## Структура файлов

| Файл | Изменение |
|------|-----------|
| `dds.html:163-179` | Добавить CSS `.summary-tbl` после блока `.matrix-tbl` |
| `dds.html:226-238` | Добавить nav-item `nav-summary` между «Куда ушли» и «По магазинам» |
| `dds.html:329-355` | Добавить `section-summary` перед `section-stores` |
| `dds.html:531-538` | Добавить вызов `renderSummaryMatrix()` в `renderAll()` |
| `dds.html:1161-1168` | Добавить ветку `summary` в `setSection()` |
| `dds.html:~1158` | Добавить `DDS_ARTICLES_ORDER`, `buildSummaryData()`, `renderSummaryMatrix()`, `toggleSummaryZeros()` |

---

## Task 1: CSS для `.summary-tbl`

**Files:**
- Modify: `dds.html:179` (после закрывающей `}` блока `.matrix-tbl`)

- [ ] **Step 1: Добавить CSS блок**

Вставить после строки 179 (после `.matrix-tbl .sum-row td { ... }`), перед `</style>`:

```css
    /* ─── Summary Matrix table ─── */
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

- [ ] **Step 2: Визуальная проверка**

Открыть `dds.html` в браузере. CSS ошибок не должно быть (F12 → Console — пусто).

- [ ] **Step 3: Commit**

```bash
git add dds.html
git commit -m "style: add .summary-tbl CSS for Сводная section"
```

---

## Task 2: HTML — nav-item и section skeleton

**Files:**
- Modify: `dds.html:229-238` (nav sidebar)
- Modify: `dds.html:329` (перед `section-stores`)

- [ ] **Step 1: Вставить nav-item**

После строки с `nav-expenses` (строка ~230), перед `nav-stores`, добавить:

```html
      <div class="nav-item" onclick="setSection('summary')" id="nav-summary">
        <span class="nav-icon">📋</span> Сводная
      </div>
```

- [ ] **Step 2: Вставить section HTML**

Перед `<!-- ── РАЗДЕЛ 3: ПО МАГАЗИНАМ ── -->` добавить:

```html
      <!-- ── РАЗДЕЛ 5: СВОДНАЯ ── -->
      <div class="section" id="section-summary">
        <div class="flex items-center justify-between mb-4">
          <h2 class="section-title" style="margin-bottom:0">Сводная по статьям и магазинам</h2>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#6B7280;cursor:pointer;">
            <input type="checkbox" id="summaryHideZeros" checked onchange="toggleSummaryZeros()" style="accent-color:#10B981;">
            Скрыть нулевые
          </label>
        </div>
        <div style="background:#fff;border:1px solid #E5E7EB;border-radius:12px;overflow-x:auto;" id="summaryWrap">
          <p style="padding:24px;color:#9CA3AF;text-align:center;">Выберите месяц для загрузки данных</p>
        </div>
      </div>
```

- [ ] **Step 3: Проверка**

Открыть `dds.html` в браузере, кликнуть «📋 Сводная» в nav — должна открыться пустая секция с заглушкой.

- [ ] **Step 4: Commit**

```bash
git add dds.html
git commit -m "feat: add Сводная nav-item and section skeleton to dds.html"
```

---

## Task 3: Константа `DDS_ARTICLES_ORDER`

**Files:**
- Modify: `dds.html` — добавить перед функцией `renderMatrixTable` (~строка 1028)

- [ ] **Step 1: Добавить константу**

Перед строкой `// ─── MATRIX TABLE ─────────────────────────────────────` вставить:

```js
// ─── SUMMARY: ПОРЯДОК СТАТЕЙ ──────────────────────────
const DDS_ARTICLES_ORDER = [
  // Поступления
  { article: 'Продажи товаров',                              group: 'Продажи',                  isIncome: true },
  { article: 'Прочее поступление',                           group: 'Продажи',                  isIncome: true },
  { article: 'Прочее возвраты',                              group: 'Продажи',                  isIncome: true },
  { article: 'Получение кредитов и займов',                  group: 'Финансирование',            isIncome: true },
  { article: 'Вклады от собственников',                      group: 'Финансирование',            isIncome: true },
  { article: 'Оплаты по ранее выданным кредитам и займам',   group: 'Финансирование',            isIncome: true },
  { article: 'Продажа ОС',                                   group: 'ОС',                        isIncome: true },
  // Расходы
  { article: 'Возвраты товаров',                             group: 'Прямые расходы',            isIncome: false },
  { article: 'Закупка товара',                               group: 'Прямые расходы',            isIncome: false },
  { article: 'Логистика (Италия, Германия, Вьетнам)',         group: 'Прямые расходы',            isIncome: false },
  { article: 'Зарплата Продавцы',                            group: 'Зарплаты',                  isIncome: false },
  { article: 'Зарплата Офис',                                group: 'Зарплаты',                  isIncome: false },
  { article: 'Зарплата Аутсорс',                             group: 'Зарплаты',                  isIncome: false },
  { article: 'Зарплата Техперсонал',                         group: 'Зарплаты',                  isIncome: false },
  { article: 'Зарплата СММ маркетинг, мерчандайзер',         group: 'Зарплаты',                  isIncome: false },
  { article: 'Зарплата Водитель',                            group: 'Зарплаты',                  isIncome: false },
  { article: 'Транспортные услуги',                          group: 'Адм. расходы',              isIncome: false },
  { article: 'Транспортные услуги Kaspi',                    group: 'Адм. расходы',              isIncome: false },
  { article: 'Газель,грузчики',                              group: 'Адм. расходы',              isIncome: false },
  { article: 'Доставка в Астану',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Доставка в Алмату',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Услуги банка',                                 group: 'Адм. расходы',              isIncome: false },
  { article: 'Услуги банка Kaspi',                           group: 'Адм. расходы',              isIncome: false },
  { article: 'Мероприятия, благотворительность',             group: 'Адм. расходы',              isIncome: false },
  { article: 'Обучение персонала',                           group: 'Адм. расходы',              isIncome: false },
  { article: 'Подарки клиентам',                             group: 'Адм. расходы',              isIncome: false },
  { article: 'Подарки представителям',                       group: 'Адм. расходы',              isIncome: false },
  { article: 'Подарки Итальяцам',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Телекоммуникации',                             group: 'Адм. расходы',              isIncome: false },
  { article: 'Программное обслуживание',                     group: 'Адм. расходы',              isIncome: false },
  { article: 'Проценты по полученным кредитам и займам',     group: 'Адм. расходы',              isIncome: false },
  { article: 'Расход на маркетинг',                          group: 'Адм. расходы',              isIncome: false },
  { article: 'Оформление витрин',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Реклама, таргет',                              group: 'Адм. расходы',              isIncome: false },
  { article: 'Съемка, модели',                               group: 'Адм. расходы',              isIncome: false },
  { article: 'Led реклама',                                  group: 'Адм. расходы',              isIncome: false },
  { article: 'Услуги по сопровождению шопинга',              group: 'Адм. расходы',              isIncome: false },
  { article: 'Процент стилиста',                             group: 'Адм. расходы',              isIncome: false },
  { article: 'Тайный покупатель',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Содержание торговых точек хоз тов, продукты',  group: 'Адм. расходы',              isIncome: false },
  { article: 'Затраты на покупателя (чай, кофе, вода)',      group: 'Адм. расходы',              isIncome: false },
  { article: 'Канцтовары и расходные материалы',             group: 'Адм. расходы',              isIncome: false },
  { article: 'Содержание офиса хоз товары, продукты',        group: 'Адм. расходы',              isIncome: false },
  { article: 'Аренда торговых точек',                        group: 'Адм. расходы',              isIncome: false },
  { article: 'Аренда офиса',                                 group: 'Адм. расходы',              isIncome: false },
  { article: 'Аренда и Охрана Склада',                       group: 'Адм. расходы',              isIncome: false },
  { article: 'Ком услуги',                                   group: 'Адм. расходы',              isIncome: false },
  { article: 'Охрана',                                       group: 'Адм. расходы',              isIncome: false },
  { article: 'Расходы на персонал',                          group: 'Адм. расходы',              isIncome: false },
  { article: 'Командировачные расходы',                      group: 'Адм. расходы',              isIncome: false },
  { article: 'Поиск и найм персонала',                       group: 'Адм. расходы',              isIncome: false },
  { article: 'Оплата СМС расылок',                           group: 'Адм. расходы',              isIncome: false },
  { article: 'Содержание машины',                            group: 'Адм. расходы',              isIncome: false },
  { article: 'Корпоративные мероприятия',                    group: 'Адм. расходы',              isIncome: false },
  { article: 'Призовой фонд по внутренним конкурсам',        group: 'Адм. расходы',              isIncome: false },
  { article: 'Подарки от Гульжан А. сотрудникам офиса',      group: 'Адм. расходы',              isIncome: false },
  { article: 'Подарки от Гульжан А. сотрудникам магазина',   group: 'Адм. расходы',              isIncome: false },
  { article: 'Дастархан по инициативе Гульжан Абдразаковны', group: 'Адм. расходы',              isIncome: false },
  { article: 'Реставрация одежды',                           group: 'Адм. расходы',              isIncome: false },
  { article: 'Расходы Kaspi',                                group: 'Адм. расходы',              isIncome: false },
  { article: 'Ремонт Фридом',                                group: 'Адм. расходы',              isIncome: false },
  { article: 'Ремонтные работы',                             group: 'Адм. расходы',              isIncome: false },
  { article: 'Блогеры',                                      group: 'Адм. расходы',              isIncome: false },
  { article: 'Налоги ЗП',                                    group: 'Налоги',                    isIncome: false },
  { article: 'Налоги ИП (квартальные)',                      group: 'Налоги',                    isIncome: false },
  { article: 'Налоги',                                       group: 'Налоги',                    isIncome: false },
  { article: 'Личные расходы Гульжан А.',                    group: 'Платежи',                   isIncome: false },
  { article: 'Дивиденды',                                    group: 'Платежи',                   isIncome: false },
  { article: 'Выдано собственнику',                          group: 'Платежи',                   isIncome: false },
  { article: 'Оплаты по ранее полученным кредитам и займам', group: 'Финансирование (расходы)',   isIncome: false },
  { article: 'Покупка ОС',                                   group: 'ОС (расходы)',               isIncome: false },
  { article: 'Ремонт ОС',                                    group: 'ОС (расходы)',               isIncome: false },
  { article: 'Выдача кредитов и займов',                     group: 'ОС (расходы)',               isIncome: false },
];
```

- [ ] **Step 2: Проверка в консоли**

Открыть `dds.html` в браузере, F12 → Console, выполнить:
```js
console.log(DDS_ARTICLES_ORDER.length); // ожидается: 68
```

- [ ] **Step 3: Commit**

```bash
git add dds.html
git commit -m "feat: add DDS_ARTICLES_ORDER constant for Сводная section"
```

---

## Task 4: Функция `buildSummaryData(rows)`

**Files:**
- Modify: `dds.html` — добавить после `DDS_ARTICLES_ORDER`

- [ ] **Step 1: Добавить функцию**

```js
// buildSummaryData(rows) → { stores[], groups[] }
// groups[i] = { name, isIncome, articles[{ name, byStore, total }], subtotals }
function buildSummaryData(rows) {
  // Строим индекс хардкодных статей
  const articleMeta = {};
  DDS_ARTICLES_ORDER.forEach(a => { articleMeta[a.article] = a; });

  // Собираем данные: cellData[article][store] = sum
  const cellData = {};
  const storeTurnover = {}; // для сортировки магазинов

  rows.forEach(r => {
    if (r.activity === 'Техническая операция') return;
    if (r.direction === 'Операция') return;
    const art = r.article && r.article.trim() ? r.article.trim() : 'Прочее';
    const store = r.store && r.store.trim() ? r.store.trim() : 'Общее';
    const amt = Number(r.amount) || 0;

    if (!cellData[art]) cellData[art] = {};
    cellData[art][store] = (cellData[art][store] || 0) + amt;

    // оборот = |amount| (независимо от знака)
    storeTurnover[store] = (storeTurnover[store] || 0) + Math.abs(amt);
  });

  // Сортировка магазинов: по убыванию оборота, тайбрейкер — алфавит
  const stores = Object.keys(storeTurnover).sort((a, b) => {
    const diff = storeTurnover[b] - storeTurnover[a];
    return diff !== 0 ? diff : a.localeCompare(b, 'ru');
  });

  // Итого по статье = сумма по всем магазинам
  const articleTotal = {};
  Object.keys(cellData).forEach(art => {
    articleTotal[art] = Object.values(cellData[art]).reduce((s, v) => s + v, 0);
  });

  // Строим группы из DDS_ARTICLES_ORDER
  const groupsMap = new Map(); // groupName → { name, isIncome, articleNames[] }
  DDS_ARTICLES_ORDER.forEach(a => {
    if (!groupsMap.has(a.group)) {
      groupsMap.set(a.group, { name: a.group, isIncome: a.isIncome, articleNames: [] });
    }
    groupsMap.get(a.group).articleNames.push(a.article);
  });

  // Статьи не в списке → группа «Прочее»
  const knownArticles = new Set(DDS_ARTICLES_ORDER.map(a => a.article));
  const extraArticles = Object.keys(cellData).filter(art => !knownArticles.has(art));
  if (extraArticles.length > 0) {
    groupsMap.set('Прочее', { name: 'Прочее', isIncome: null, articleNames: extraArticles });
  }

  // Формируем выходные группы
  const groups = [];
  groupsMap.forEach(g => {
    const articles = g.articleNames.map(name => {
      const byStore = {};
      stores.forEach(s => { byStore[s] = (cellData[name] && cellData[name][s]) || 0; });
      const total = articleTotal[name] || 0;
      return { name, byStore, total };
    });

    // subtotals по магазинам
    const subtotals = {};
    stores.forEach(s => {
      subtotals[s] = articles.reduce((sum, a) => sum + (a.byStore[s] || 0), 0);
    });
    const subtotalTotal = articles.reduce((sum, a) => sum + a.total, 0);

    groups.push({ name: g.name, isIncome: g.isIncome, articles, subtotals, subtotalTotal });
  });

  return { stores, groups };
}
```

- [ ] **Step 2: Проверка в консоли**

После загрузки данных в браузере выполнить:
```js
const d = buildSummaryData(allRows);
console.log('stores:', d.stores);
console.log('groups count:', d.groups.length);
console.log('first group:', d.groups[0].name, '| articles:', d.groups[0].articles.length);
```
Ожидается: массив магазинов, ~11+ групп, первая группа «Продажи».

- [ ] **Step 3: Commit**

```bash
git add dds.html
git commit -m "feat: add buildSummaryData() for Сводная matrix aggregation"
```

---

## Task 5: Функция `renderSummaryMatrix()`

**Files:**
- Modify: `dds.html` — добавить после `buildSummaryData`

- [ ] **Step 1: Добавить вспомогательную функцию рендера ячейки и основную функцию**

```js
// Рендерит значение ячейки матрицы
function renderSummaryCell(value) {
  if (Math.abs(value) < 0.01) return `<span class="sm-zero">—</span>`;
  if (value > 0) return `<span class="sm-income">${fmt(value)}</span>`;
  return `<span class="sm-expense">${fmt(value)}</span>`;
}

function renderSummaryMatrix() {
  const wrap = document.getElementById('summaryWrap');
  if (!wrap) return;

  // Проверяем что данные загружены (stateContent visible = hidden class отсутствует)
  if (document.getElementById('stateContent').classList.contains('hidden')) return;
  if (!allRows || allRows.length === 0) {
    wrap.innerHTML = `<p style="padding:24px;color:#9CA3AF;text-align:center;">Нет данных за ${escHtml(MONTH_NAMES[currentMonth - 1])}</p>`;
    return;
  }

  const { stores, groups } = buildSummaryData(allRows);
  const hideZeros = document.getElementById('summaryHideZeros') && document.getElementById('summaryHideZeros').checked;

  let html = `<table class="summary-tbl">`;

  // thead
  html += `<thead><tr>`;
  html += `<th>Статья</th>`;
  html += `<th style="text-align:right">Итого</th>`;
  stores.forEach(s => {
    html += `<th>${escHtml(s)}</th>`;
  });
  html += `</tr></thead>`;

  // tbody
  html += `<tbody>`;
  groups.forEach(g => {
    const groupCls = g.isIncome === true ? 'sg-income' : g.isIncome === false ? 'sg-expense' : 'sg-neutral';

    // Считаем нулевые строки в группе
    const nonZeroArticles = g.articles.filter(a => Math.abs(a.total) >= 0.01);
    const groupIsAllZero = nonZeroArticles.length === 0;

    // Строка заголовка группы
    const grpHideClass = (hideZeros && groupIsAllZero) ? ' style="display:none"' : '';
    html += `<tr class="${groupCls} smg-row"${grpHideClass}>`;
    html += `<td>${escHtml(g.name)}</td>`;
    html += `<td>${renderSummaryCell(g.subtotalTotal)}</td>`;
    stores.forEach(s => {
      html += `<td>${renderSummaryCell(g.subtotals[s] || 0)}</td>`;
    });
    html += `</tr>`;

    // Строки статей
    g.articles.forEach(a => {
      const isZero = Math.abs(a.total) < 0.01;
      const rowHideClass = (hideZeros && isZero) ? ' data-zero="1" style="display:none"' : (isZero ? ' data-zero="1"' : '');
      html += `<tr class="sma-row"${rowHideClass}>`;
      html += `<td style="padding-left:20px">${escHtml(a.name)}</td>`;
      html += `<td>${renderSummaryCell(a.total)}</td>`;
      stores.forEach(s => {
        html += `<td>${renderSummaryCell(a.byStore[s] || 0)}</td>`;
      });
      html += `</tr>`;
    });
  });
  html += `</tbody></table>`;

  wrap.innerHTML = html;
}
```

- [ ] **Step 2: Проверка**

Открыть `dds.html` в браузере. В консоли выполнить:
```js
setSection('summary');
renderSummaryMatrix();
```
Ожидается: в разделе «Сводная» появляется таблица с заголовками магазинов, группами и статьями.

- [ ] **Step 3: Commit**

```bash
git add dds.html
git commit -m "feat: add renderSummaryMatrix() function for Сводная section"
```

---

## Task 6: Функция `toggleSummaryZeros()`

**Files:**
- Modify: `dds.html` — добавить после `renderSummaryMatrix`

- [ ] **Step 1: Добавить `toggleSummaryZeros()`**

```js
function toggleSummaryZeros() {
  const hide = document.getElementById('summaryHideZeros').checked;
  // Скрыть/показать нулевые строки статей
  document.querySelectorAll('#summaryWrap tr.sma-row[data-zero="1"]').forEach(tr => {
    tr.style.display = hide ? 'none' : '';
  });
  // Скрыть/показать нулевые строки групп (если все дочерние нулевые)
  document.querySelectorAll('#summaryWrap tr.smg-row').forEach(grpTr => {
    // Ищем все следующие sma-row до следующего smg-row
    let hasVisible = false;
    let el = grpTr.nextElementSibling;
    while (el && el.classList.contains('sma-row')) {
      if (el.dataset.zero !== '1' || el.style.display !== 'none') { hasVisible = true; break; }
      el = el.nextElementSibling;
    }
    grpTr.style.display = (hide && !hasVisible) ? 'none' : '';
  });
}
```

- [ ] **Step 2: Проверка toggle**

В браузере перейти в «Сводная», убрать галочку «Скрыть нулевые» — нулевые строки появляются. Поставить обратно — исчезают.

- [ ] **Step 3: Commit**

```bash
git add dds.html
git commit -m "feat: add toggleSummaryZeros() for Сводная section"
```

---

## Task 7: Wireing — `renderAll()` и `setSection()`

**Files:**
- Modify: `dds.html:531-538` (`renderAll`)
- Modify: `dds.html:1161-1168` (`setSection`)

- [ ] **Step 1: Добавить `renderSummaryMatrix()` в `renderAll()`**

Найти:
```js
function renderAll() {
  renderKPI();
  renderTop5Chart();
  renderExpensesSection();
  renderStoreGrid();
  renderDaysChart();
  renderTop10();
}
```

Заменить на:
```js
function renderAll() {
  renderKPI();
  renderTop5Chart();
  renderExpensesSection();
  renderStoreGrid();
  renderDaysChart();
  renderTop10();
  renderSummaryMatrix();
}
```

- [ ] **Step 2: Добавить ветку `summary` в `setSection()`**

Найти:
```js
function setSection(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById('section-' + name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('nav-' + name).classList.add('active');
  closeDrill();
  if (name === 'expenses') loadAllMonths();
}
```

Заменить на:
```js
function setSection(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById('section-' + name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('nav-' + name).classList.add('active');
  closeDrill();
  if (name === 'expenses') loadAllMonths();
  if (name === 'summary' && !document.getElementById('stateContent').classList.contains('hidden')) {
    renderSummaryMatrix();
  }
}
```

- [ ] **Step 3: Финальная проверка**

1. Открыть `dds.html` в браузере
2. Выбрать месяц с данными
3. Нажать «📋 Сводная» — таблица должна отрендериться
4. Переключить месяц → таблица обновляется
5. Галочка «Скрыть нулевые» работает
6. Горизонтальный скролл работает, первые две колонки sticky
7. Группы: зелёный фон (поступления), красный (расходы), серый (прочее)
8. Ячейки: зелёный цвет (>0), красный (<0), серый (≈0)

- [ ] **Step 4: Commit**

```bash
git add dds.html
git commit -m "feat: wire renderSummaryMatrix into renderAll and setSection"
```

---

## Итог

После выполнения всех задач:
- В `dds.html` добавлен раздел «📋 Сводная» в nav и в контент
- Матрица статей × магазины с групп-заголовками, sticky-колонками, toggle нулевых строк
- GAS и другие файлы не тронуты
- 5 отдельных коммитов с понятными сообщениями
