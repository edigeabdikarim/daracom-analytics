# Детализация операций по статье (ДДС кофеен) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** По клику на статью в матрице `cafes-dds-v2.html` показывать блок конкретных операций этой статьи с номером строки в исходном листе.

**Architecture:** Чистый фронтенд в одном файле `cafes-dds-v2.html`. Все операции уже есть в `data.rows` (с полем `sheetRow`). Добавляем поле состояния `state.drillArticle`, функцию рендера `drilldownHtml()`, вставляем её в `renderMatrix` между матрицей и блоком брака, и расширяем существующий слушатель клика по `#matrix`.

**Tech Stack:** Vanilla JS + HTML + CSS (без сборки, без фреймворков, без тест-раннера). Проверка — в браузере через локальный статик-сервер.

## Global Constraints

- Один файл: `cafes-dds-v2.html`. GAS/бэкенд **не трогать**.
- Отбор строк операций обязан совпадать с фильтрами `buildMatrix`: исключить `r.activity === 'Техническая операция'`, исключить `r.section === 'Операция'`, пустую статью считать `'Прочее'` (`(r.article || 'Прочее') === selected`).
- Сумма-итог блока == «Итого» статьи в матрице (инвариант).
- Переиспользовать существующие хелперы `fmt`, `escHtml`, `cellHtml` и стиль таблиц (`sprint-tbl`).
- Не ломать существующее: переключатель кафе/месяца, «скрыть нулевые», водопад+пончик, детектор брака, печать.

## Тестовое окружение

Нет unit-тестов. Проверка — вручную в браузере:

```bash
node scripts/static-server.cjs        # поднимает локальный сервер (см. порт в выводе)
# открыть http://localhost:<port>/cafes-dds-v2.html
```

Данные тянутся живьём с GAS (есть кэш в localStorage на 30 мин). Если сети нет —
проверять на любом месяце, где кэш уже заполнен. Для инварианта сверки достаточно
сравнить «Итого» статьи в матрице с «Итого» в заголовке открытого блока.

## File Structure

- Modify: `cafes-dds-v2.html` — единственный файл. Изменения в 4 местах:
  1. `<style>` — новые CSS-классы (кликабельная статья + блок детализации).
  2. `state` (строка ~168) — добавить `drillArticle: null`.
  3. строки статей в `renderMatrix` (строка ~547) — `data-article` + класс-маркер.
  4. новая функция `drilldownHtml()` + её вызов в `renderMatrix`; расширение слушателя `#matrix` в `init()`.

---

### Task 1: Состояние, CSS и кликабельные строки статей

**Files:**
- Modify: `cafes-dds-v2.html` (`<style>` ~стр. 113–126; `state` ~стр. 168–173; строки статей в `renderMatrix` ~стр. 547–555)

**Interfaces:**
- Produces: поле `state.drillArticle` (`null | string`); у строк статей появляется атрибут `data-article="<имя>"` и класс `art-click`; CSS-классы `.art-click`, `.art-active`, `.drill-*`.

- [ ] **Step 1: Добавить поле состояния**

В объект `state` (после `donutMode`):

```javascript
let state = {
  cafe: 'terrenkur',
  month: new Date().getMonth() + 1,
  hideZeros: true,
  donutMode: 'expense',   // expense | revenue | payout — что показывает пончик
  drillArticle: null      // имя статьи с раскрытым списком операций (null = свёрнуто)
};
```

- [ ] **Step 2: Добавить CSS** — после блока `.bad-ok` (перед `@media print`):

```css
  /* Кликабельные строки статей — открывают детализацию операций */
  .art-click { cursor: pointer; }
  .art-click:hover td { background: #F3F4F6; }
  .art-active td { background: #EFF6FF !important; }
  .art-active td:first-child { font-weight: 700; color: #111; }
  .art-active td:first-child::before { content: '▸ '; color: #2563EB; }

  /* Блок детализации операций по статье */
  .drill-wrap { margin-top: 20px; }
  .drill-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;
                font-size: 14px; font-weight: 800; color: #1D4ED8; margin-bottom: 4px; }
  .drill-meta { font-size: 12px; font-weight: 600; color: #374151; }
  .drill-close { margin-left: auto; border: 1px solid #D1D5DB; background: #fff;
                 border-radius: 6px; padding: 4px 10px; font-size: 12px; font-weight: 600;
                 cursor: pointer; font-family: inherit; color: #6B7280; }
  .drill-close:hover { background: #F9FAFB; }
  .drill-sub { font-size: 11px; color: #6B7280; margin-bottom: 8px; }
  .drill-tbl { width: 100%; border-collapse: collapse; font-size: 12px;
               border: 1px solid #1D4ED8; background: #fff; }
  .drill-tbl th { background: #EFF6FF; color: #1E3A8A; padding: 6px 8px; text-align: left;
                  font-weight: 700; border: 1px solid #BFDBFE; white-space: nowrap; }
  .drill-tbl td { padding: 5px 8px; border: 1px solid #BFDBFE; color: #111; vertical-align: top; }
  .drill-tbl td.num { text-align: right; white-space: nowrap; font-weight: 700; }
  .drill-tbl tfoot td { font-weight: 800; background: #F8FAFC; }
```

- [ ] **Step 3: Сделать строки статей кликабельными** — в `renderMatrix`, цикл `arts.forEach` (~стр. 547), заменить открывающий `<tr>`:

```javascript
    arts.forEach(a => {
      const active = state.drillArticle === a.name;
      h += '<tr class="art art-click' + (active ? ' art-active' : '') +
           '" data-article="' + escHtml(a.name) + '"><td>' + escHtml(a.name) + '</td>';
```

(остальное тело цикла без изменений)

- [ ] **Step 4: Проверка в браузере**

Запустить `node scripts/static-server.cjs`, открыть `cafes-dds-v2.html`.
Ожидаемо: при наведении на строку статьи — серый фон и курсор-палец. Клик пока
ничего не открывает (обработчик в Task 3), консоль без ошибок. Разделы и плашки
итогов не реагируют на hover.

- [ ] **Step 5: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): состояние drillArticle + кликабельные строки статей и CSS блока детализации"
```

---

### Task 2: Функция `drilldownHtml()` и вставка в рендер

**Files:**
- Modify: `cafes-dds-v2.html` (новая функция перед `renderMatrix` ~стр. 504; вызов внутри `renderMatrix` ~стр. 559)

**Interfaces:**
- Consumes: `state.drillArticle`; `data.rows` с полями `date, wallet, contractor, comment, article, section, activity, amount, sheetRow`; хелперы `fmt`, `escHtml`.
- Produces: функция `drilldownHtml(rows)` → строка HTML (или `''`, если `state.drillArticle` пуст / нет операций).

- [ ] **Step 1: Написать функцию** — вставить перед `function renderMatrix`:

```javascript
// ── Детализация операций по выбранной статье ──
// Те же фильтры, что в buildMatrix (техоперации/переводы вон, пустая статья = «Прочее»),
// поэтому сумма-итог блока совпадает с «Итого» статьи в матрице.
function drilldownHtml(rows) {
  const art = state.drillArticle;
  if (!art) return '';
  const ops = rows.filter(r =>
    r.activity !== 'Техническая операция' &&
    r.section !== 'Операция' &&
    (r.article || 'Прочее') === art &&
    Math.abs(r.amount) >= 0.01
  ).sort((a, b) =>
    String(a.date).localeCompare(String(b.date)) || (a.sheetRow || 0) - (b.sheetRow || 0));

  const total = ops.reduce((s, r) => s + r.amount, 0);
  const totCls = total >= 0 ? 'sm-income' : 'sm-expense';

  let h = '<div class="drill-wrap">';
  h += '<div class="drill-head">▼ Операции: «' + escHtml(art) + '»' +
       '<span class="drill-meta">Итого <span class="' + totCls + '">' +
       (total >= 0 ? '+' : '−') + fmt(Math.abs(total)) + ' ₸</span> · ' +
       ops.length + ' ' + plural(ops.length, 'запись', 'записи', 'записей') + '</span>' +
       '<button class="drill-close" data-drill-close="1">✕ Закрыть</button></div>';
  h += '<div class="drill-sub">№ — строка в листе «ДДС: месяц», назовите её исполнителю.</div>';

  if (!ops.length) {
    h += '<div class="dn-empty">Нет операций по этой статье за месяц</div></div>';
    return h;
  }

  h += '<table class="drill-tbl"><thead><tr>' +
       '<th>№</th><th>Дата</th><th>Кошелёк</th><th>Контрагент</th>' +
       '<th>Комментарий</th><th>Сумма</th></tr></thead><tbody>';
  ops.forEach(r => {
    const amtCls = r.amount >= 0 ? 'sm-income' : 'sm-expense';
    h += '<tr>' +
      '<td class="num">' + (r.sheetRow || '') + '</td>' +
      '<td>' + escHtml(r.date || '—') + '</td>' +
      '<td>' + escHtml(r.wallet || '—') + '</td>' +
      '<td>' + escHtml(r.contractor || '—') + '</td>' +
      '<td>' + escHtml(r.comment || '—') + '</td>' +
      '<td class="num ' + amtCls + '">' + fmt(r.amount) + '</td>' +
    '</tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="5">Итого</td>' +
       '<td class="num ' + totCls + '">' + fmt(total) + '</td></tr></tfoot></table></div>';
  return h;
}

// Русское склонение числительных: plural(2,'запись','записи','записей') → 'записи'
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
```

- [ ] **Step 2: Вставить вызов в `renderMatrix`** — между таблицей-матрицей и блоком брака. Найти `h += badRowsHtml(data.rows);` (~стр. 559) и добавить строку ПЕРЕД ней:

```javascript
  h += '</tbody></table>';
  h += drilldownHtml(data.rows);
  h += badRowsHtml(data.rows);
  box.innerHTML = h;
```

- [ ] **Step 3: Временная проверка рендера**

Чтобы увидеть блок до подключения клика — в консоли браузера выполнить
`state.drillArticle = '<имя реальной статьи>'; renderMatrix(lastData);`
Ожидаемо: под матрицей появился блок с операциями этой статьи; «Итого» в
заголовке и в строке `tfoot` совпадает с «Итого» этой статьи в матрице.
Проверить на статье с возвратами/контр-записями (например «Продажи») — сумма
тоже должна сойтись. После проверки вернуть `state.drillArticle = null`.

- [ ] **Step 4: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): drilldownHtml() — список операций статьи со sheetRow, вставлен в renderMatrix"
```

---

### Task 3: Обработка клика (открыть / переключить / закрыть)

**Files:**
- Modify: `cafes-dds-v2.html` (слушатель `#matrix` в `init()` ~стр. 609–614)

**Interfaces:**
- Consumes: `state.drillArticle`, `lastData`, существующий слушатель `click` на `#matrix` (он уже ловит `.wf-click` для пончика).
- Produces: клик по `.art-click` тогглит `state.drillArticle`; клик по `[data-drill-close]` сбрасывает в `null`; оба перерисовывают через `renderMatrix(lastData)`.

- [ ] **Step 1: Расширить слушатель `#matrix`** — заменить существующий обработчик:

```javascript
  // Клики внутри матрицы: водопад → пончик; статья → детализация; ✕ → закрыть.
  document.getElementById('matrix').addEventListener('click', e => {
    if (!lastData) return;

    const wf = e.target.closest('.wf-click');
    if (wf) { state.donutMode = wf.dataset.donut; renderMatrix(lastData); return; }

    if (e.target.closest('[data-drill-close]')) {
      state.drillArticle = null; renderMatrix(lastData); return;
    }

    const art = e.target.closest('.art-click');
    if (art) {
      const name = art.dataset.article;
      state.drillArticle = (state.drillArticle === name) ? null : name;
      renderMatrix(lastData);
      return;
    }
  });
```

- [ ] **Step 2: Проверка полного сценария в браузере**

Открыть `cafes-dds-v2.html`. Проверить:
1. Клик по статье расхода → блок появился, «Итого» совпадает с матрицей, статья подсвечена (▸, синий фон).
2. Клик по другой статье → блок переключился на неё.
3. Клик по той же статье ещё раз → блок свернулся.
4. Кнопка «✕ Закрыть» → блок свернулся.
5. № строк соответствуют детектору брака (для записи, попавшей и туда, и сюда, № совпадает).
6. Клик по строке водопада по-прежнему меняет пончик (не сломан).
7. Переключение кафе/месяца сбрасывает/перерисовывает корректно, ошибок в консоли нет.

- [ ] **Step 3: Проверка печати**

`Ctrl+P` (или кнопка «Печать») с открытым блоком → блок детализации виден в
предпросмотре, границы и фон шапки таблицы пропечатаны.

- [ ] **Step 4: Commit**

```bash
git add cafes-dds-v2.html
git commit -m "feat(cafes-dds): клик по статье открывает/закрывает детализацию операций"
```

---

## Self-Review

**Spec coverage:**
- Клик по статье → блок операций → Task 1 (кликабельность) + Task 2 (рендер) + Task 3 (обработчик). ✓
- № = sheetRow → Task 2, колонка №. ✓
- Сумма блока == «Итого» статьи → Task 2 (идентичные фильтры) + проверки Task 2/3. ✓
- Переключение/закрытие → Task 3. ✓
- Печать → Task 3 Step 3 (стиль drill-tbl на светлом фоне печатается штатно). ✓
- Не сломать существующее → Task 3 Step 2 п.6–7. ✓
- Колонки Кошелёк/Контрагент/Комментарий → Task 2. ✓
- Только статья (не раздел/ячейка) → Task 1 помечает классом только строки `.art`. ✓

**Placeholder scan:** плейсхолдеров нет, весь код приведён целиком.

**Type consistency:** `drilldownHtml(rows)`, `plural(n, one, few, many)`, `state.drillArticle`, класс `.art-click` / `.art-active`, атрибут `data-article`, `data-drill-close` — имена согласованы между задачами.
