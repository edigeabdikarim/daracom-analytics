# Bugfixes & UX Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Устранить 13 логических ошибок и UX-проблем в Daracom Analytics dashboard (dds.html, dashboard.html, dashboard.gs).

**Architecture:** Правки вносятся точечно в три файла. Нет новых файлов, нет новых зависимостей. JS-проект без тестового фреймворка — верификация через браузер (открыть файл локально или через GitHub Pages).

**Tech Stack:** Vanilla JS, Chart.js 4.4, Tailwind CSS (CDN), Google Apps Script

---

## Файлы

| Файл | Изменения |
|------|-----------|
| `gas/dashboard.gs` | Задача 1, 2 — buildResponse, parsePct |
| `dds.html` | Задачи 3–10 — fmtShort, фильтры, escAttr, кнопка обновления, остатки, матрица |
| `dashboard.html` | Задача 11 — timestamp кэша |

---

## Task 1: Исправить `buildResponse` — удалить неиспользуемый параметр

**Файлы:**
- Modify: `gas/dashboard.gs:48-51`

**Проблема:** `buildResponse(body, headers)` принимает `headers` но никогда не применяет их. Вводит в заблуждение.

- [ ] **Step 1: Убрать неиспользуемый параметр**

Найти в `dashboard.gs`:
```javascript
function buildResponse(body, headers) {
  const out = ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
  return out;
}
```
Заменить на:
```javascript
function buildResponse(body) {
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
```

- [ ] **Step 2: Обновить вызовы buildResponse** — убрать второй аргумент

В `doGet`:
```javascript
return buildResponse(JSON.stringify({ ok: true, data }), headers);
// →
return buildResponse(JSON.stringify({ ok: true, data }));
```
```javascript
return buildResponse(JSON.stringify({ ok: false, error: err.message }), headers);
// →
return buildResponse(JSON.stringify({ ok: false, error: err.message }));
```

- [ ] **Step 3: Commit**
```bash
git add gas/dashboard.gs
git commit -m "fix: remove unused headers param from buildResponse in dashboard.gs"
```

---

## Task 2: Исправить `parsePct` — некорректный порог для значений ≤ 1.5

**Файлы:**
- Modify: `gas/dashboard.gs:106-113`

**Проблема:** Порог `> 1.5` означает что маржа 1.2% (из Sheets как число 1.2) интерпретируется как доля 1.2 (т.е. 120%). Правильный порог: проверять наличие форматирования Sheets.

**Решение:** Использовать порог `> 1` — если Google Sheets передаёт процент уже нормализованным (0.305 вместо 30.5), то значение < 1. Если как "сырое" число (30.5) — > 1. Это корректно для практических значений маржи в данном бизнесе (реальная маржа 5–40%).

- [ ] **Step 1: Изменить порог**

```javascript
// Было:
return Math.abs(n) > 1.5 ? n / 100 : n;
// Стало:
return Math.abs(n) > 1 ? n / 100 : n;
```

- [ ] **Step 2: Commit**
```bash
git add gas/dashboard.gs
git commit -m "fix: correct parsePct threshold from 1.5 to 1 to handle margins below 1.5%"
```

---

## Task 3: Исправить `fmtShort` — использовать русские суффиксы и добавить ₸

**Файлы:**
- Modify: `dds.html` — функция `fmtShort` (строка ~1168)

**Проблема:** Матрица и мини-бары показывают "5.2M", "1.1B", "300K" — не соответствует русскоязычному интерфейсу.

- [ ] **Step 1: Заменить функцию fmtShort**

Найти:
```javascript
function fmtShort(n) {
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(0) + 'K';
  return String(n);
}
```
Заменить на:
```javascript
function fmtShort(n) {
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + ' млрд';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + ' млн';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(0) + ' тыс';
  return String(Math.round(n));
}
```

- [ ] **Step 2: Проверить — открыть dds.html в браузере, перейти в "Куда ушли" → Таблица. Убедиться что числа отображаются как "5.2 млн", "300 тыс"**

- [ ] **Step 3: Commit**
```bash
git add dds.html
git commit -m "fix: use Russian suffixes (млн/тыс/млрд) in fmtShort instead of B/M/K"
```

---

## Task 4: Добавить 'Платежи' в фильтр направлений

**Файлы:**
- Modify: `dds.html` — sidebar filter (строка ~243)

**Проблема:** В фильтре "Направление" отсутствует значение 'Платежи', хотя оно присутствует в данных ДДС.

- [ ] **Step 1: Добавить опцию**

Найти в sidebar:
```html
<option>ОС</option>
```
После этой строки добавить:
```html
<option>Платежи</option>
```

- [ ] **Step 2: Commit**
```bash
git add dds.html
git commit -m "fix: add missing 'Платежи' option to direction filter in dds.html sidebar"
```

---

## Task 5: Исправить XSS-риск — заменить escAttr в onclick на data-атрибуты

**Файлы:**
- Modify: `dds.html` — функция `renderStoreGrid` (~строка 798)

**Проблема:** `onclick="openDrillStore('${escAttr(name)}')"` — если `name` содержит `"`, HTML-атрибут сломается. Безопасный паттерн: `data-store` + addEventListener.

- [ ] **Step 1: Изменить генерацию карточек магазинов**

Найти:
```javascript
return `<div class="store-card" onclick="openDrillStore('${escAttr(name)}')">
```
Заменить на:
```javascript
return `<div class="store-card" data-store="${escHtml(name)}" onclick="openDrillStore(this.dataset.store)">
```

- [ ] **Step 2: Убедиться что сигнатура `openDrillStore(store)` принимает строку** — да, принимает. Изменений в функции не нужно.

- [ ] **Step 3: Commit**
```bash
git add dds.html
git commit -m "fix: use data-store attribute instead of escAttr in onclick to prevent XSS"
```

---

## Task 6: Исправить `_refreshAfterMonthLoad` — мёртвая переменная и ненадёжная логика

**Файлы:**
- Modify: `dds.html` — функция `_refreshAfterMonthLoad` (~строка 1001)

**Проблема:** Переменная `openCount` объявлена но не используется. Логика поиска expand-тел ненадёжна — при нескольких раскрытых статьях возможен сдвиг индексов.

- [ ] **Step 1: Переписать функцию — использовать перерисовку через renderExpandableList**

Найти всю функцию `_refreshAfterMonthLoad` (~строки 1001-1021):
```javascript
function _refreshAfterMonthLoad() {
  if (expensesTab === 'table') { renderMatrixTable(); return; }
  // Обновить только открытые expand-тела
  if (!Object.keys(expandedArticles).length) return;
  _artItems.forEach((item, idx) => {
    if (!expandedArticles[item.keyStr]) return;
    const bodies = document.getElementById('articlesList')
      ?.querySelectorAll('.article-expand-body.open');
    // Ищем тело по порядку (idx-й open-body в списке)
    if (bodies) {
      let openCount = 0;
      const allBodies = document.getElementById('articlesList')
        ?.querySelectorAll('.article-expand-body');
      if (allBodies && allBodies[idx]) {
        if (allBodies[idx].classList.contains('open')) {
          allBodies[idx].innerHTML = buildExpandBody(item.name, item.type);
        }
      }
    }
  });
}
```
Заменить на:
```javascript
function _refreshAfterMonthLoad() {
  if (expensesTab === 'table') { renderMatrixTable(); return; }
  if (Object.keys(expandedArticles).length) renderExpandableList();
}
```

**Логика:** `renderExpandableList()` уже корректно обрабатывает все раскрытые статьи через `expandedArticles` — повторный полный рендер надёжнее точечных обновлений DOM.

- [ ] **Step 2: Проверить — открыть "Куда ушли", раскрыть 2+ статьи, переключить месяц и обратно. Убедиться что expand-тела обновляются корректно.**

- [ ] **Step 3: Commit**
```bash
git add dds.html
git commit -m "fix: rewrite _refreshAfterMonthLoad to use full re-render instead of fragile DOM indexing"
```

---

## Task 7: Добавить кнопку "Обновить" в dds.html

**Файлы:**
- Modify: `dds.html` — header (~строка 194), функция `loadData`

**Проблема:** В dds.html нет способа сбросить 30-минутный кэш вручную.

- [ ] **Step 1: Добавить кнопку в header рядом с select месяца**

Найти в header:
```html
<select id="monthSel" class="border border-gray-200 ...">
```
Перед этим `select` добавить:
```html
<button onclick="refreshData()" class="text-sm font-semibold px-3 py-1.5 rounded-lg border border-gray-200 hover:border-green-500 hover:text-green-600 text-gray-600 transition-colors" title="Сбросить кэш и загрузить свежие данные">↻ Обновить</button>
```

- [ ] **Step 2: Добавить функцию `refreshData` в JS-блок**

Перед функцией `loadData` добавить:
```javascript
function refreshData() {
  // Сбрасываем кэш текущего месяца и balance
  localStorage.removeItem('dds_cache_month_' + currentMonth);
  localStorage.removeItem('dds_balance_cache');
  // Сбрасываем allMonthsLoaded для текущего месяца
  delete allMonthsLoaded[currentMonth];
  // Перезагружаем
  monthlyBalance = null;
  loadBalanceSummary();
  loadData();
}
```

- [ ] **Step 3: Проверить — нажать "↻ Обновить", убедиться что данные перезапрашиваются из GAS**

- [ ] **Step 4: Commit**
```bash
git add dds.html
git commit -m "feat: add refresh button to dds.html header to force-clear cache and reload data"
```

---

## Task 8: Показать предупреждение при активных фильтрах в KPI остатков

**Файлы:**
- Modify: `dds.html` — функция `renderKPI` (~строка 545)

**Проблема:** При фильтрации по магазину KPI "Поступления/Выбытия" — по магазину, но "Остатки" — по всей компании. Нет визуального указания на это несоответствие.

- [ ] **Step 1: Определить активность фильтров**

В начало функции `renderKPI` добавить:
```javascript
const hasFilter = !!(
  document.getElementById('filterStore').value ||
  document.getElementById('filterDirection').value ||
  document.getElementById('filterType').value
);
```

- [ ] **Step 2: Добавить подсказку к карточкам остатков**

В HTML карточек остатков (строки с `Остаток на начало месяца` и `Остаток на конец месяца`) заменить строку:
```javascript
<div style="font-size:11px;color:#9CA3AF;margin-top:6px">по всем кошелькам</div>
```
На:
```javascript
<div style="font-size:11px;color:#9CA3AF;margin-top:6px">по всей компании${hasFilter ? ' <span style="color:#F59E0B" title="Фильтры не влияют на остатки — они всегда по всем магазинам">⚠</span>' : ''}</div>
```
(применить к обеим карточкам остатков)

- [ ] **Step 3: Проверить — включить фильтр по магазину, убедиться что появляется значок ⚠ на карточках остатков**

- [ ] **Step 4: Commit**
```bash
git add dds.html
git commit -m "feat: show warning icon on balance KPI cards when filters are active"
```

---

## Task 9: Пометить матрицу как "данные без фильтров"

**Файлы:**
- Modify: `dds.html` — функция `renderMatrixTable` (~строка 1054)

**Проблема:** Фильтры сайдбара не влияют на матрицу, но пользователь этого не видит.

- [ ] **Step 1: Добавить пометку в заголовок матрицы**

Найти в `renderMatrixTable`:
```javascript
const loadingNote = loadingMonths.length
  ? `<div style="padding:8px 16px;font-size:11px;color:#9CA3AF;border-bottom:...">Загрузка: ...</div>`
  : '';
```
Заменить на:
```javascript
const filterNote = `<div style="padding:8px 16px;font-size:11px;color:#9CA3AF;border-bottom:1px solid #E5E7EB;background:#FFFBEB;display:flex;align-items:center;gap:6px">
  <span style="color:#F59E0B">ℹ</span> Таблица показывает данные всех месяцев без учёта фильтров сайдбара
</div>`;
const loadingNote = loadingMonths.length
  ? `<div style="padding:8px 16px;font-size:11px;color:#9CA3AF;border-bottom:1px solid #E5E7EB;background:#F9FAFB">Загрузка: ${loadingMonths.map(m => mNames[m-1]).join(', ')}…</div>`
  : '';
```

И в строке `wrap.innerHTML = loadingNote + ...` заменить на:
```javascript
wrap.innerHTML = filterNote + loadingNote + ...
```

- [ ] **Step 2: Commit**
```bash
git add dds.html
git commit -m "feat: add info note to matrix table that filters don't apply to it"
```

---

## Task 10: Исправить timestamp при кэшированных данных в dashboard.html

**Файлы:**
- Modify: `dashboard.html` — `saveToCache`, `loadFromCache`, `loadData` (~строки 244-270, 554)

**Проблема:** После загрузки из кэша пишется "Обновлено: HH:MM" с текущим временем, а не временем реального обновления данных.

- [ ] **Step 1: Хранить timestamp в структуре данных кэша** (уже хранится как `ts`)

- [ ] **Step 2: Возвращать ts вместе с данными**

В `loadFromCache`:
```javascript
// Было:
function loadFromCache(month) {
  try {
    const raw = localStorage.getItem(cacheKey(month));
    if (!raw) return null;
    const { ts, data } = JSON.parse(raw);
    if (Date.now() - ts < CONFIG.CACHE_TTL_MS) return data;
  } catch(e) {}
  return null;
}
```
Заменить на:
```javascript
function loadFromCache(month) {
  try {
    const raw = localStorage.getItem(cacheKey(month));
    if (!raw) return null;
    const { ts, data } = JSON.parse(raw);
    if (Date.now() - ts < CONFIG.CACHE_TTL_MS) return { data, ts };
  } catch(e) {}
  return null;
}
```

- [ ] **Step 3: Обновить `fetchDashboardData` и `loadData` для использования ts**

В `fetchDashboardData`:
```javascript
// Было:
const cached = loadFromCache(month);
if (cached) { console.log('[Cache] Данные из кэша'); return cached; }
// ...
saveToCache(month, json.data);
return json.data;
```
Заменить на:
```javascript
const cached = loadFromCache(month);
if (cached) { console.log('[Cache] Данные из кэша'); return cached; }
// ...
const ts = Date.now();
saveToCache(month, json.data);
return { data: json.data, ts };
```

- [ ] **Step 4: Обновить `loadData` — использовать `ts` для timestamp**

```javascript
// Было:
const data = await fetchDashboardData(month, forceRefresh);
currentData = data;
document.getElementById('headerSubtitle').textContent =
  `${MONTH_NAMES[month]} 2026 · Обновлено: ${new Date().toLocaleTimeString('ru-RU', {hour:'2-digit',minute:'2-digit'})}`;
renderKPIs(data, data.previous ? { current: data.previous } : null);
// ...
```
Заменить на:
```javascript
const { data, ts } = await fetchDashboardData(month, forceRefresh);
currentData = data;
const updatedAt = new Date(ts).toLocaleTimeString('ru-RU', {hour:'2-digit',minute:'2-digit'});
document.getElementById('headerSubtitle').textContent =
  `${MONTH_NAMES[month]} 2026 · Данные от: ${updatedAt}`;
renderKPIs(data, data.previous ? { current: data.previous } : null);
// ...
```

- [ ] **Step 5: Проверить — загрузить dashboard.html, проверить что время показывает момент последнего запроса к GAS, а не момент рендера**

- [ ] **Step 6: Commit**
```bash
git add dashboard.html
git commit -m "fix: show actual data timestamp instead of render time in dashboard header"
```

---

## Task 11: Push и финальная проверка

- [ ] **Step 1: Push на GitHub**
```bash
git push origin main
```

- [ ] **Step 2: Открыть GitHub Pages** `https://edigeabdikarim.github.io/daracom-analytics/dds.html`

- [ ] **Step 3: Проверить все изменения:**
  - Числа в матрице: "5.2 млн" ✓
  - Кнопка "↻ Обновить" в хедере ДДС ✓
  - Фильтр направлений: есть "Платежи" ✓
  - При фильтре по магазину: ⚠ на карточках остатков ✓
  - В матрице: жёлтая плашка "данные без фильтров" ✓
  - В dashboard.html: "Данные от: HH:MM" вместо "Обновлено" ✓
