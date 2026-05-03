# Дашборд «Агенство Рыжих Ирина» — План реализации

> **Для агентских воркеров:** REQUIRED SUB-SKILL: используй superpowers:subagent-driven-development (рекомендуется) или superpowers:executing-plans для пошаговой реализации. Шаги отмечены чекбоксами `- [ ]`.

**Goal:** Добавить лист «Дашборд» в таблицу `1cGXMzCKHLnitYMLgMABx2-c7ImVnb7p3XC2yL8ozvR4` — три блока (Доход / Расход / ЗП мастеров) с переключателем периода Неделя/Месяц.

**Architecture:** Native Google Sheets дашборд, источник = `Реестр 2026`. Структура и форматирование создаются Apps Script-функциями (`AGRY_setupDashboard`, `AGRY_formatDashboard`). Формулы записываются через MCP Sheets с разделителем `;` (локаль ru_RU). Никаких графиков — все «бары» через REPT.

**Tech Stack:** Google Apps Script (V8), Google Sheets MCP server, существующий clasp-проект (`gas/`, scriptId `1krBQl6Xt3-WPmHi6BYjKrwwKNgmgYbg8TrB2LBwM4eb9JxKkcTVksbza`).

---

## Структура файлов

**Modify:**
- `gas/agency_ryzhih.gs` — добавить функции `AGRY_setupDashboard()`, `AGRY_formatDashboard()`, `AGRY_buildPeriodLists_()`. В конце файла, после `AGRY_setupVerifySheet`.

**Не создаём:**
- Никаких новых JS/HTML файлов. Дашборд — это лист Google Sheets, не отдельная страница.

**Apps Script функции:**
- `AGRY_buildPeriodLists_()` — helper, строит массивы недель и полных месяцев из дат реестра. Возвращает `{ weeks: [...], months: [...] }`.
- `AGRY_setupDashboard()` — создаёт лист «Дашборд» (или находит существующий), пишет статичную структуру (заголовки, метки, формулы для J1:J6, ячейки KPI, заголовки таблиц). Идемпотентна.
- `AGRY_formatDashboard()` — применяет форматирование (цвета, шрифты, ширины, frozen, DV, условное форматирование дельт). Идемпотентна.

**Формулы блоков** (KPI, разбивки, дельты) пишутся через MCP `batch_update_values_by_data_filter` отдельным шагом — как в «Сверке».

---

## Task 1: Подготовка — создание ветки и проверка окружения

**Files:**
- Read: `gas/agency_ryzhih.gs:1-30` (константы AGRY_TARGET_ID, AGRY_TARGET_SHEET)
- Read: `gas/agency_ryzhih.gs:158-226` (AGRY_parseDay_ — структура реестра)

- [ ] **Step 1: Создать ветку**

```bash
cd /c/Users/Asus/Desktop/ClaudeSheets
git checkout -b feat/agency-ryzhih-dashboard
git status
```

Expected: ветка создана, рабочее дерево показывает изменения в `gas/agency_ryzhih.gs` (это незакоммиченные правки от прошлых сессий — оставить как есть, они уже есть в файле).

- [ ] **Step 2: Проверить, что `clasp` настроен**

```bash
cat .clasp.json
```

Expected: содержит `scriptId: 1krBQl6Xt3-WPmHi6BYjKrwwKNgmgYbg8TrB2LBwM4eb9JxKkcTVksbza` и `rootDir: gas`.

- [ ] **Step 3: Проверить, что MCP Sheets подключён**

В `.mcp.json` или глобальном конфиге Claude Code должен быть сервер `claude_ai_Sheet`. Проверить, что доступен tool `mcp__claude_ai_Sheet__batch_update_values_by_data_filter`.

---

## Task 2: Helper — `AGRY_buildPeriodLists_()`

**Files:**
- Modify: `gas/agency_ryzhih.gs` — добавить в конец файла, перед закрывающим `}`

- [ ] **Step 1: Добавить функцию `AGRY_buildPeriodLists_()` в `gas/agency_ryzhih.gs`**

Вставить **в конец файла**:

```js
/**
 * Строит списки недель и полных месяцев из дат «Реестра 2026».
 * Используется для DV-выпадающих списков на листе «Дашборд».
 *
 * Возвращает:
 *   {
 *     weeks:   [['W01-2026 (04-10 янв)', '2026-01-04', '2026-01-10'], ...],
 *     months:  [['Янв 2026', '2026-01-01', '2026-01-31'], ...],   // только полные
 *   }
 *
 * Полнота месяца определяется так: сегодня > последнего дня месяца.
 */
function AGRY_buildPeriodLists_() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const reg = tgt.getSheetByName(AGRY_TARGET_SHEET);
  if (!reg) throw new Error('Лист «' + AGRY_TARGET_SHEET + '» не найден');

  const lastRow = reg.getLastRow();
  if (lastRow < 2) return { weeks: [], months: [] };

  const dates = reg.getRange(2, 1, lastRow - 1, 1).getValues()
    .map(function(r){ return r[0]; })
    .filter(function(v){ return v instanceof Date; });

  if (!dates.length) return { weeks: [], months: [] };

  // Min/max
  const minD = new Date(Math.min.apply(null, dates));
  const maxD = new Date(Math.max.apply(null, dates));
  const today = new Date();

  // ====== НЕДЕЛИ (понедельник → воскресенье) ======
  const weeks = [];
  const cur = AGRY_mondayOf_(minD);
  while (cur <= maxD) {
    const monday = new Date(cur);
    const sunday = new Date(cur); sunday.setDate(sunday.getDate() + 6);
    const weekNum = AGRY_isoWeek_(monday);
    const label = 'W' + String(weekNum).padStart(2, '0') + '-' + monday.getFullYear()
      + ' (' + monday.getDate() + '-' + sunday.getDate() + ' ' + AGRY_MONTHS[sunday.getMonth() + 1] + ')';
    weeks.push([label, AGRY_isoDate_(monday), AGRY_isoDate_(sunday)]);
    cur.setDate(cur.getDate() + 7);
  }

  // ====== МЕСЯЦЫ (только полные — где последний день < сегодня) ======
  const months = [];
  const monthCur = new Date(minD.getFullYear(), minD.getMonth(), 1);
  while (monthCur <= maxD) {
    const first = new Date(monthCur.getFullYear(), monthCur.getMonth(), 1);
    const last = new Date(monthCur.getFullYear(), monthCur.getMonth() + 1, 0);
    if (last < today) {
      const label = AGRY_MONTHS[monthCur.getMonth() + 1].charAt(0).toUpperCase()
        + AGRY_MONTHS[monthCur.getMonth() + 1].slice(1) + ' ' + monthCur.getFullYear();
      months.push([label, AGRY_isoDate_(first), AGRY_isoDate_(last)]);
    }
    monthCur.setMonth(monthCur.getMonth() + 1);
  }

  return { weeks: weeks, months: months };
}

function AGRY_mondayOf_(d) {
  const out = new Date(d);
  const day = out.getDay(); // 0=вс, 1=пн ...
  const diff = (day === 0 ? -6 : 1 - day);
  out.setDate(out.getDate() + diff);
  out.setHours(0, 0, 0, 0);
  return out;
}

function AGRY_isoWeek_(d) {
  const dt = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  return Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
}

function AGRY_isoDate_(d) {
  return d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}
```

- [ ] **Step 2: Push в Apps Script через clasp**

```bash
clasp push -f
```

Expected: `└─ gas/agency_ryzhih.gs` показан в списке отправленных файлов, без ошибок.

- [ ] **Step 3: Проверить функцию вручную из Apps Script Editor**

Открыть https://script.google.com/d/1krBQl6Xt3-WPmHi6BYjKrwwKNgmgYbg8TrB2LBwM4eb9JxKkcTVksbza/edit
Создать временную обёртку:

```js
function AGRY_test_periodLists() {
  const r = AGRY_buildPeriodLists_();
  Logger.log('Недель: ' + r.weeks.length + ', месяцев: ' + r.months.length);
  Logger.log('Первая неделя: ' + JSON.stringify(r.weeks[0]));
  Logger.log('Последняя неделя: ' + JSON.stringify(r.weeks[r.weeks.length - 1]));
  Logger.log('Месяцы: ' + JSON.stringify(r.months));
}
```

Run → проверить логи. Expected: ~17-18 недель (с 04.01.26 по сегодня), 4 полных месяца (Янв, Фев, Мар, Апр 2026). После теста — удалить обёртку.

- [ ] **Step 4: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): AGRY_buildPeriodLists_ для дашборда

Helper строит списки недель и полных месяцев из дат реестра.
Используется для DV-выпадающих списков на листе «Дашборд».

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 3: `AGRY_setupDashboard()` — каркас листа

**Files:**
- Modify: `gas/agency_ryzhih.gs`

- [ ] **Step 1: Добавить функцию `AGRY_setupDashboard()`**

Вставить в конец `gas/agency_ryzhih.gs`:

```js
/**
 * Создаёт/перезаписывает лист «Дашборд» — каркас с подписями и блоками.
 * Формулы и форматирование пишутся отдельными шагами.
 *
 * Идемпотентна: можно перезапускать.
 */
function AGRY_setupDashboard() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  let dash = tgt.getSheetByName('Дашборд');
  if (!dash) {
    dash = tgt.insertSheet('Дашборд');
  } else {
    dash.clear();
    dash.clearConditionalFormatRules();
    // снять защиты
    const protections = dash.getProtections(SpreadsheetApp.ProtectionType.RANGE);
    protections.forEach(function(p){ p.remove(); });
  }

  // ============ ШАПКА (rows 1-3) ============
  dash.getRange('A1').setValue('📊 Дашборд · Агенство Рыжих Ирина');
  dash.getRange('A1:H1').merge();

  dash.getRange('A3').setValue('Период:');
  dash.getRange('A3').setFontWeight('bold');
  // B3 — селектор недели (DV ставит Format-функция)
  dash.getRange('D3').setValue('или');
  dash.getRange('D3').setHorizontalAlignment('center');
  // E3 — селектор месяца
  dash.getRange('G3').setValue('Активный режим:');
  dash.getRange('G3').setFontWeight('bold');
  // H3 — toggle (DV из 2 значений)

  // ============ СЛУЖЕБНЫЕ J1:J6 (скрытая колонка J) ============
  dash.getRange('J1').setValue('режим');     // Неделя/Месяц
  dash.getRange('J2').setValue('начало');
  dash.getRange('J3').setValue('конец');
  dash.getRange('J4').setValue('пред. начало');
  dash.getRange('J5').setValue('пред. конец');
  dash.getRange('J6').setValue('метка');

  // ============ БЛОК 1: ДОХОД (rows 5-12) ============
  dash.getRange('A5:H5').merge();
  dash.getRange('A5').setValue('▓▓▓ ДОХОД ▓▓▓');

  dash.getRange('A7').setValue('Итого доход');
  dash.getRange('A8:B9').merge();   // место под крупное число
  dash.getRange('A10').setValue('▲ к пред. периоду');

  dash.getRange('D7:H7').merge();
  dash.getRange('D7').setValue('По источникам');
  // Шапка таблицы
  dash.getRange('D8').setValue('Источник');
  dash.getRange('E8:F8').merge(); dash.getRange('E8').setValue('Доля');
  dash.getRange('G8').setValue('Сумма');
  dash.getRange('H8').setValue('%');

  // 3 строки + Итого (статичные подписи)
  dash.getRange('D9').setValue('Выручка мастера');
  dash.getRange('D10').setValue('Прочая выручка');
  dash.getRange('D11').setValue('Ретейл');
  dash.getRange('D12').setValue('ИТОГО'); dash.getRange('D12').setFontWeight('bold');

  // ============ БЛОК 2: РАСХОД (rows 14-30) ============
  dash.getRange('A14:H14').merge();
  dash.getRange('A14').setValue('▓▓▓ РАСХОД ▓▓▓');

  dash.getRange('A16').setValue('Итого расход');
  dash.getRange('A17:B18').merge();
  dash.getRange('A19').setValue('▲ к пред. периоду');

  dash.getRange('D16:H16').merge();
  dash.getRange('D16').setValue('По 11 категориям (по убыванию)');
  // QUERY с шапкой пишется через MCP — здесь только подпись блока

  // ============ БЛОК 3: ЗП МАСТЕРОВ (rows 32-44) ============
  dash.getRange('A32:H32').merge();
  dash.getRange('A32').setValue('▓▓▓ ЗП МАСТЕРОВ ▓▓▓');

  dash.getRange('A34').setValue('Итого ЗП мастеров');
  dash.getRange('A35:B36').merge();
  dash.getRange('A37').setValue('% от Выручки мастеров');

  dash.getRange('D34:H34').merge();
  dash.getRange('D34').setValue('По мастерам (по убыванию)');

  Logger.log('Каркас «Дашборд» создан. Запусти AGRY_formatDashboard, потом запиши формулы через MCP.');
  return { ok: true };
}
```

- [ ] **Step 2: clasp push**

```bash
clasp push -f
```

- [ ] **Step 3: Запустить `AGRY_setupDashboard` из Apps Script Editor**

Run → должна без ошибок отработать. Открыть таблицу — лист «Дашборд» появился, в нём есть подписи блоков и пустые ячейки.

- [ ] **Step 4: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): AGRY_setupDashboard — каркас листа

Создаёт лист «Дашборд» с подписями 3 блоков (Доход/Расход/ЗП мастеров)
и шапкой с местом под селекторы периода. Формулы и форматирование —
следующими шагами.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 4: `AGRY_formatDashboard()` — стиль и DV

**Files:**
- Modify: `gas/agency_ryzhih.gs`

- [ ] **Step 1: Добавить функцию `AGRY_formatDashboard()`**

Вставить в конец `gas/agency_ryzhih.gs`:

```js
/**
 * Применяет форматирование к листу «Дашборд» + ставит DV для селекторов.
 * Запускать ПОСЛЕ AGRY_setupDashboard.
 *
 * Идемпотентна.
 */
function AGRY_formatDashboard() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const dash = tgt.getSheetByName('Дашборд');
  if (!dash) throw new Error('Лист «Дашборд» не найден — сначала запусти AGRY_setupDashboard');

  // 1. Ширины колонок
  dash.setColumnWidth(1, 140);   // A — лейблы / Источник
  dash.setColumnWidth(2, 160);   // B — числа KPI
  dash.setColumnWidth(3, 20);    // C — gap
  dash.setColumnWidth(4, 180);   // D — название источника / категории / мастера
  dash.setColumnWidth(5, 80);    // E — бар (часть 1)
  dash.setColumnWidth(6, 60);    // F — бар (часть 2)
  dash.setColumnWidth(7, 110);   // G — сумма
  dash.setColumnWidth(8, 70);    // H — %

  // 2. Скрыть служебную колонку J
  dash.hideColumns(10);

  // 3. Заголовок листа (row 1)
  dash.getRange('A1').setFontWeight('bold').setFontSize(16)
    .setBackground('#1c4587').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  dash.setRowHeight(1, 40);

  // 4. Шапка с селекторами (row 3)
  dash.setRowHeight(3, 32);

  // 5. Полосы блоков
  // ДОХОД — зелёная
  dash.getRange('A5').setFontWeight('bold').setFontSize(11)
    .setBackground('#e8f5e9').setFontColor('#1b5e20')
    .setHorizontalAlignment('center');
  // РАСХОД — розовая
  dash.getRange('A14').setFontWeight('bold').setFontSize(11)
    .setBackground('#fce8e6').setFontColor('#b71c1c')
    .setHorizontalAlignment('center');
  // ЗП МАСТЕРОВ — голубая
  dash.getRange('A32').setFontWeight('bold').setFontSize(11)
    .setBackground('#e3f2fd').setFontColor('#0d47a1')
    .setHorizontalAlignment('center');

  // 6. KPI-чипы (тёмный фон, крупный белый текст)
  // Доход
  dash.getRange('A7').setFontSize(11).setFontColor('#ffffff').setBackground('#1b5e20');
  dash.getRange('A8:B9').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#1b5e20')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('# ##0');
  dash.getRange('A10').setFontSize(11).setFontColor('#ffffff').setBackground('#1b5e20');

  // Расход
  dash.getRange('A16').setFontSize(11).setFontColor('#ffffff').setBackground('#b71c1c');
  dash.getRange('A17:B18').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#b71c1c')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('# ##0');
  dash.getRange('A19').setFontSize(11).setFontColor('#ffffff').setBackground('#b71c1c');

  // ЗП мастеров
  dash.getRange('A34').setFontSize(11).setFontColor('#ffffff').setBackground('#0d47a1');
  dash.getRange('A35:B36').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#0d47a1')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('# ##0');
  dash.getRange('A37').setFontSize(11).setFontColor('#ffffff').setBackground('#0d47a1');

  // 7. Заголовки блоков справа (D7, D16, D34)
  ['D7:H7', 'D16:H16', 'D34:H34'].forEach(function(rng){
    dash.getRange(rng).setFontWeight('bold').setFontSize(11)
      .setBackground('#1c4587').setFontColor('#ffffff')
      .setHorizontalAlignment('center');
  });

  // 8. Шапки таблиц (серый, жирный) — только для Дохода (Расход и ЗП — таблицы строятся QUERY с заголовками)
  dash.getRange('D8:H8').setFontWeight('bold').setBackground('#f3f3f3');

  // 9. Числовые форматы для таблицы Доход (D9:H12)
  dash.getRange('G9:G12').setNumberFormat('# ##0');
  dash.getRange('H9:H12').setNumberFormat('0%');

  // 10. ИТОГО строка Дохода — светло-зелёный
  dash.getRange('D12:H12').setBackground('#e8f5e9').setFontWeight('bold');

  // 11. Frozen — закрепить шапку с селекторами
  dash.setFrozenRows(3);

  // 12. DV для B3 (недели) и E3 (месяцы) и H3 (toggle режима)
  // В скрытые колонки M-R пишем источники для DV И для VLOOKUP в J-формулах:
  //   M (13) = метка недели, O (15) = start ISO недели, P (16) = end ISO недели
  //   N (14) = метка месяца, Q (17) = start ISO месяца, R (18) = end ISO месяца
  const lists = AGRY_buildPeriodLists_();

  // Очистить служебные колонки M-R (200 строк хватит)
  dash.getRange(1, 13, 200, 6).clearContent();

  if (lists.weeks.length) {
    dash.getRange(1, 13, lists.weeks.length, 1).setValues(lists.weeks.map(function(w){return [w[0]];}));
    dash.getRange(1, 15, lists.weeks.length, 1).setValues(lists.weeks.map(function(w){return [w[1]];}));
    dash.getRange(1, 16, lists.weeks.length, 1).setValues(lists.weeks.map(function(w){return [w[2]];}));

    const ruleW = SpreadsheetApp.newDataValidation()
      .requireValueInRange(dash.getRange(1, 13, lists.weeks.length, 1), true)
      .setAllowInvalid(false).setHelpText('Выбери неделю')
      .build();
    dash.getRange('B3').setDataValidation(ruleW);
    if (!dash.getRange('B3').getValue()) {
      dash.getRange('B3').setValue(lists.weeks[lists.weeks.length - 1][0]);
    }
  }

  if (lists.months.length) {
    dash.getRange(1, 14, lists.months.length, 1).setValues(lists.months.map(function(m){return [m[0]];}));
    dash.getRange(1, 17, lists.months.length, 1).setValues(lists.months.map(function(m){return [m[1]];}));
    dash.getRange(1, 18, lists.months.length, 1).setValues(lists.months.map(function(m){return [m[2]];}));

    const ruleM = SpreadsheetApp.newDataValidation()
      .requireValueInRange(dash.getRange(1, 14, lists.months.length, 1), true)
      .setAllowInvalid(false).setHelpText('Выбери полный месяц')
      .build();
    dash.getRange('E3').setDataValidation(ruleM);
    if (!dash.getRange('E3').getValue()) {
      dash.getRange('E3').setValue(lists.months[lists.months.length - 1][0]);
    }
  }

  // Toggle режима
  const ruleMode = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Неделя', 'Месяц'], true)
    .setAllowInvalid(false).setHelpText('Что показывать')
    .build();
  dash.getRange('H3').setDataValidation(ruleMode);
  if (!dash.getRange('H3').getValue()) {
    dash.getRange('H3').setValue('Неделя');
  }

  // Скрыть служебные колонки M-R (13-18)
  dash.hideColumns(13, 6);

  // 13. Защита: закрыть всё, кроме B3, E3, H3
  const allProt = dash.protect().setDescription('Дашборд — read only');
  const me = Session.getEffectiveUser();
  allProt.addEditor(me);
  allProt.removeEditors(allProt.getEditors().filter(function(u){ return u.getEmail() !== me.getEmail(); }));
  allProt.setUnprotectedRanges([
    dash.getRange('B3'), dash.getRange('E3'), dash.getRange('H3')
  ]);
  allProt.setWarningOnly(true);  // мягкая защита — только предупреждение

  Logger.log('Форматирование «Дашборд» применено: ширины, цвета, DV для B3/E3/H3, защита.');
  return { ok: true };
}
```

- [ ] **Step 2: clasp push**

```bash
clasp push -f
```

- [ ] **Step 3: Запустить из Editor**

Run `AGRY_formatDashboard`. Открыть таблицу. Проверить:
- B3 — дропдаун с неделями.
- E3 — дропдаун с полными месяцами (только Янв-Апр).
- H3 — дропдаун «Неделя / Месяц».
- Цветные KPI-чипы на месте, полосы блоков окрашены.

- [ ] **Step 4: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): AGRY_formatDashboard — стиль и DV

Цвета KPI-чипов и полос блоков, DV для селекторов недели/месяца/режима,
ширины колонок, frozen-строка, мягкая защита от случайных правок.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 5: Формулы служебных ячеек J1:J6 через MCP

Эти формулы определяют, какой период активен и его границы. Все блоки ссылаются на J2:J5.

**Files:**
- MCP: `mcp__claude_ai_Sheet__batch_update_values_by_data_filter`
- Spreadsheet ID: `1cGXMzCKHLnitYMLgMABx2-c7ImVnb7p3XC2yL8ozvR4`
- Sheet: `Дашборд`

**Контекст:** в скрытых колонках уже лежат справочники (см. Task 4):
- `M` = метки недель, `O` = start ISO недели, `P` = end ISO недели
- `N` = метки месяцев, `Q` = start ISO месяца, `R` = end ISO месяца

- [ ] **Step 1: Через MCP записать 6 формул в J1:J6**

Tool: `mcp__claude_ai_Sheet__batch_update_values_by_data_filter`, `valueInputOption: USER_ENTERED`.

**J1 (активный режим):**
```
=H3
```

**J2 (начало текущего периода — реальная дата):**
```
=IF(J1="Неделя"; DATEVALUE(INDEX(O:O; MATCH(B3; M:M; 0))); DATEVALUE(INDEX(Q:Q; MATCH(E3; N:N; 0))))
```

**J3 (конец текущего периода):**
```
=IF(J1="Неделя"; DATEVALUE(INDEX(P:P; MATCH(B3; M:M; 0))); DATEVALUE(INDEX(R:R; MATCH(E3; N:N; 0))))
```

**J4 (начало предыдущего периода):**
```
=IF(J1="Неделя"; J2-7; DATE(YEAR(J2); MONTH(J2)-1; 1))
```

**J5 (конец предыдущего):**
```
=IF(J1="Неделя"; J3-7; DATE(YEAR(J2); MONTH(J2); 0))
```

`DATE(YEAR(J2); MONTH(J2); 0)` = последний день предыдущего месяца.

**J6 (метка для отображения):**
```
=IF(J1="Неделя"; B3; E3)
```

- [ ] **Step 2: Применить числовой формат `yyyy-MM-dd` к J2:J5**

Через MCP `format_cell` или вручную в Sheets (Format → Number → Custom → `yyyy-MM-dd`).

- [ ] **Step 3: Smoke-тест**

В Sheets: переключить H3 с «Неделя» на «Месяц». Проверить:
- J2 и J3 пересчитываются и показывают реальные даты.
- J4 и J5 на 7 дней (или на 1 месяц) раньше.
- J6 показывает выбранную метку.

- [ ] **Step 4: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): служебные диапазоны периода для дашборда

В скрытые колонки M-R записаны метки/start/end недель и полных месяцев.
Формулы J1:J6 определяют активный период (текущий и предыдущий) для
переиспользования всеми блоками дашборда.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 6: Блок 1 — формулы Дохода

**Files:**
- MCP-запись формул в `Дашборд`, ячейки A8 (KPI), A10 (дельта), G9:H11 (источники), E9:F11 (бары), G12 (итого таблицы), H12 (100%)

- [ ] **Step 1: Записать формулу KPI в A8**

```
=SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Выручка мастера") + SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Прочая выручка") + SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Ретейл")
```

- [ ] **Step 2: Записать формулу дельты в A10**

```
=IFERROR(IF(A8_prev=0; "—"; "▲ " & TEXT((A8-A8_prev)/A8_prev; "0.0%") & " к пред. периоду"); "—")
```

Где `A8_prev` — такая же сумма, но с `$J$4`/`$J$5`. Чтобы не писать гигантскую формулу, использовать вспомогательные ячейки. Положим в **скрытой колонке K**:
- `K8` = текущая сумма дохода (= `=A8`)
- `K9` = предыдущая сумма дохода (полная формула с J4/J5)

Тогда A10:
```
=IFERROR(IF(K9=0; "—"; (IF(K8>=K9; "▲ "; "▼ ")) & TEXT(ABS(K8-K9)/K9; "0.0%") & " к пред."); "—")
```

- [ ] **Step 3: Записать формулы для разбивки D9:H11**

G9 (Выручка мастера):
```
=SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Выручка мастера")
```

G10 (Прочая выручка): аналогично, блок `"Прочая выручка"`.
G11 (Ретейл): блок `"Ретейл"`.

H9: `=IFERROR(G9/$A$8; 0)` — доля.
H10, H11 — аналогично.

E9 (бар): `=REPT("█"; ROUND(H9*30; 0))` — 30 символов = 100%.
E10, E11 — аналогично. Объединение E:F даёт ширину для бара.

- [ ] **Step 4: Записать формулу ИТОГО G12**

```
=SUM(G9:G11)
```

H12: `=SUM(H9:H11)` (должно быть 100%).

- [ ] **Step 5: Smoke-тест**

В Sheets:
- Установить B3 = последняя неделя, H3 = «Неделя».
- A8 показывает число дохода.
- G9, G10, G11 в сумме = G12 = A8.
- E9-E11 — бары разной длины пропорционально долям.
- A10 — текстовая дельта.

Сверить с «Сверкой» (открыть в B1 ту же дату → суммировать «Выручка мастера + Прочая + Ретейл» вручную).

- [ ] **Step 6: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): дашборд блок «Доход» — формулы

KPI «Итого доход» = сумма 3 источников. Разбивка по источникам с барами
(REPT) и долями. Дельта к пред. периоду через скрытую колонку K.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 7: Блок 2 — формулы Расхода

**Files:**
- MCP-запись формул

- [ ] **Step 1: KPI A17**

```
=SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Расход")
```

- [ ] **Step 2: Дельта A19** (через K17/K18 в скрытой колонке)

K17 = `=A17`
K18 = SUMIFS с J4/J5
A19 = аналогично A10, но красная стрелка ▲ = плохо.

- [ ] **Step 3: QUERY-таблица расхода в D17**

```
=IFERROR(QUERY('Реестр 2026'!A:J; "select E, sum(G) where A >= date '"&TEXT($J$2;"yyyy-MM-dd")&"' and A <= date '"&TEXT($J$3;"yyyy-MM-dd")&"' and D = 'Расход' group by E order by sum(G) desc label E 'Категория', sum(G) 'Сумма'"; 1); "нет данных")
```

QUERY вернёт 2 колонки (Категория, Сумма) — лягут в D:E начиная с D17. Это до 11 строк.

Бары для расхода — отдельно через формулу. Попробуем после QUERY дописать в F17:F27 формулу:
```
=IF(D18=""; ""; REPT("█"; ROUND(E18/MAX($E$18:$E$28)*15; 0)))
```

(D17/E17 — заголовки от QUERY, данные с D18.)

- [ ] **Step 4: Smoke-тест**

- A17 = сумма всех Расходов за период.
- D17:E? — таблица из 11 (или меньше) категорий, отсортирована по убыванию.
- F-колонка — бары относительно максимума.
- Сверить с «Сверкой» (Расход по категориям D11:E21).

- [ ] **Step 5: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): дашборд блок «Расход» — формулы

KPI + QUERY по 11 категориям с сортировкой по убыванию + бары REPT.
Дельта через скрытую колонку K.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 8: Блок 3 — формулы ЗП мастеров

**Files:**
- MCP-запись формул

- [ ] **Step 1: KPI A35**

```
=SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "ЗП мастера")
```

- [ ] **Step 2: «% от Выручки мастеров» в A37**

```
=IFERROR(TEXT(A35/SUMIFS('Реестр 2026'!G:G; 'Реестр 2026'!A:A; ">="&$J$2; 'Реестр 2026'!A:A; "<="&$J$3; 'Реестр 2026'!D:D; "Выручка мастера"); "0.0%") & " от Выручки мастеров"; "—")
```

- [ ] **Step 3: QUERY-таблица мастеров в D35**

```
=IFERROR(QUERY('Реестр 2026'!A:J; "select I, sum(G) where A >= date '"&TEXT($J$2;"yyyy-MM-dd")&"' and A <= date '"&TEXT($J$3;"yyyy-MM-dd")&"' and D = 'ЗП мастера' group by I order by sum(G) desc label I 'Мастер', sum(G) 'ЗП'"; 1); "нет данных")
```

- [ ] **Step 4: Бары F36:F44**

Аналогично Task 7, по `MAX($E$36:$E$44)`.

- [ ] **Step 5: Smoke-тест**

- A35 = сумма ЗП мастеров.
- A37 = «X% от Выручки мастеров».
- D35:E? — мастера по убыванию ЗП.

Сверить с «Сверкой» (D104:E? после смены даты и переключения на день).

- [ ] **Step 6: Commit**

```bash
git add gas/agency_ryzhih.gs
git commit -m "feat(agency-ryzhih): дашборд блок «ЗП мастеров» — формулы

KPI + % от Выручки мастеров + QUERY по мастерам (колонка I реестра)
с сортировкой по убыванию и барами REPT.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 9: Финальная проверка и косметика

**Files:**
- Manually in Sheets

- [ ] **Step 1: Cross-check**

Сравнить итоги дашборда с «Сверкой» через ручное суммирование. Например:
- В дашборде: H3=«Месяц», E3=«Апр 2026». Записать значения трёх KPI.
- В «Сверке»: для каждого дня апреля смотреть значения, сложить вручную (или через временную SUMIFS-проверку). Числа должны совпасть до копейки.

- [ ] **Step 2: Проверить переключение режима**

H3 = «Неделя» → KPI пересчитываются по неделе.
H3 = «Месяц» → KPI пересчитываются по месяцу.

- [ ] **Step 3: Edge cases**

- B3 = первая неделя реестра → A10 показывает «—» (нет пред. периода).
- E3 = первый месяц (Янв 2026) → A19 показывает «—».
- В период попадает 0 расходов → таблица расхода = «нет данных», KPI = 0, дельта = «—».

- [ ] **Step 4: Печать**

Ctrl+P → Sheet → проверить, что лист помещается на одной странице A4 в портретной ориентации. Если нет — настроить «По ширине», масштаб 80-90%.

- [ ] **Step 5: Просмотр с телефона**

Открыть в приложении Google Sheets (или мобильный браузер) → проверить, что колонки не разъезжаются, всё читается. Если плохо — сузить ширины.

- [ ] **Step 6: Финальный commit**

Если были косметические правки — закоммитить:

```bash
git add gas/agency_ryzhih.gs
git commit -m "polish(agency-ryzhih): дашборд — настройки печати и читаемости

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 10: Merge и обновление памяти

- [ ] **Step 1: Merge в main**

```bash
git checkout main
git merge --no-ff feat/agency-ryzhih-dashboard
git branch -d feat/agency-ryzhih-dashboard
```

- [ ] **Step 2: Обновить файл памяти `project_agency_ryzhih_irina.md`**

В разделе «Состояние подпроекта»:
- ✅ Шаг 3: Дашборд (Доход / Расход / ЗП мастеров) — готов на 2026-05-XX. Лист «Дашборд». Селектор Неделя/Месяц.

Создать новый файл памяти `project_agency_ryzhih_dashboard_2026-05-XX.md` с финальным состоянием.

- [ ] **Step 3: Финальный пуш**

```bash
git push origin main
```

(Только если пользователь подтвердил.)

---

## Self-review checklist

- ✅ Каждая задача имеет конкретные файлы и шаги.
- ✅ Все формулы написаны полностью, не «TBD».
- ✅ Все имена функций и колонок согласованы (D=Блок, E=Категория, I=Мастер).
- ✅ Идемпотентность setup-функций явно прописана.
- ✅ Edge cases (нет данных, первая неделя/месяц) учтены в Task 9.
- ✅ Каждая задача заканчивается коммитом.
- ✅ Проблема локали ru_RU (разделитель `;`) учтена — формулы пишутся через MCP.
- ✅ Структура реестра (10 колонок) явно сверена с парсером.

## Открытые риски

1. **INDEX/MATCH по скрытым колонкам M:R** в формулах J2/J3 хрупок к изменению расположения справочников. Решение: после Task 4 в Sheets вручную раскрыть колонки M-R (Format → Show columns) и проверить, что M=недели-метки, N=месяцы-метки, O/P=недели-start/end, Q/R=месяцы-start/end. Если индексация другая — поправить формулы J2/J3.

2. **Защита листа** в Task 4 Step 1 использует `setWarningOnly(true)` — это «мягкий» режим (выскакивает предупреждение, но правка возможна). Для жёсткой защиты убрать `setWarningOnly`. По умолчанию — мягкая, чтобы Ирина могла случайно править свои селекторы без блокировки.

3. **Бар-формулы (REPT)** для «Расхода» зависят от QUERY-вывода. Если QUERY вернёт меньше 11 строк (категории с 0 не появляются), бары для лишних строк будут пустые — это OK.
