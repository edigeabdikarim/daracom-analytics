/**
 * Финальное форматирование дашборда кафе Cream.
 *
 * Запустить ОДИН РАЗ после того, как Claude залил формулы и значения.
 *
 * Как запустить:
 *   1. В Google-таблице: Расширения → Apps Script
 *   2. Вставить этот файл (или создать setupDashboard.gs и скопировать)
 *   3. Сверху выбрать функцию `setupDashboard` → Запустить
 *   4. Принять разрешения (один раз)
 *   5. После выполнения откроется уведомление «Дашборд настроен»
 *
 * Что делает:
 *   - Селектор месяца F1 (выпадающий список)
 *   - Числовые форматы (# ##0 + красные минусы, проценты)
 *   - Условное форматирование (нули серым, топ-расходы жёлтым, KPI цветом)
 *   - Заливки заголовков и подгрупп
 *   - Заморозка шапки
 *   - Ширина колонок
 *   - Скрытие F2 (служебная ячейка с MATCH)
 */

const SPREADSHEET_ID = '1Z5xrnnRmMlSct9DpIPpgjIV2bHuy67R227spbUjHjOQ';
const SHEET_NAME = 'Дашборд';

function setupDashboard() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Лист «Дашборд» не найден. Сначала запусти первичную заливку через Claude.');

  setupMonthSelector_(sh);
  applyTitleStyles_(sh);
  applyKPIStyles_(sh);
  applyBlockHeaders_(sh);
  applySubgroupStyles_(sh);
  applyTotalsStyles_(sh);
  applyNumberFormats_(sh);
  applyConditionalFormats_(sh);
  applyMatrixStyles_(sh);
  applySalaryDetailStyles_(sh);
  applyFrozenAndWidths_(sh);
  hideHelperCell_(sh);

  Logger.log('✅ Дашборд настроен. Меняйте месяц в F1 — все данные обновятся автоматически.');
}

/* ───────────────────────── 1. Селектор месяца ───────────────────────── */
function setupMonthSelector_(sh) {
  const months = ['Январь','Февраль','Март','Апрель','Май','Июнь',
                  'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(months, true)
    .setAllowInvalid(false)
    .setHelpText('Выберите месяц для дашборда')
    .build();
  sh.getRange('F1').setDataValidation(rule);

  // Метка слева — выделим
  sh.getRange('E1').setFontWeight('bold').setHorizontalAlignment('right');
  sh.getRange('F1').setFontWeight('bold').setFontSize(12).setBackground('#fff2cc')
    .setBorder(true, true, true, true, false, false, '#999999', SpreadsheetApp.BorderStyle.SOLID);
}

/* ───────────────────────── 2. Заголовок ───────────────────────── */
function applyTitleStyles_(sh) {
  sh.getRange('A1').setFontSize(14).setFontWeight('bold').setFontColor('#333333');
}

/* ───────────────────────── 3. KPI-блок ───────────────────────── */
function applyKPIStyles_(sh) {
  // Заголовки KPI
  sh.getRange('B4:E4').setFontWeight('bold').setHorizontalAlignment('center')
    .setBackground('#f0f0f0').setFontColor('#555555');
  // Значения KPI — крупно, рамка
  sh.getRange('B5:E5').setFontSize(13).setFontWeight('bold')
    .setHorizontalAlignment('center').setBackground('#fafafa')
    .setBorder(true, true, true, true, true, false, '#cccccc', SpreadsheetApp.BorderStyle.SOLID);
}

/* ───────────────────────── 4. Заголовки блоков ───────────────────────── */
function applyBlockHeaders_(sh) {
  sh.getRange('A8:E8').setBackground('#d9ead3').setFontWeight('bold').setFontSize(11);    // ДОХОДЫ
  sh.getRange('A23:E23').setBackground('#f4cccc').setFontWeight('bold').setFontSize(11);  // РАСХОДЫ
  sh.getRange('A81:H81').setBackground('#cfe2f3').setFontWeight('bold').setFontSize(11);  // ТЕХ. ОПЕРАЦИИ
}

/* ───────────────────────── 5. Подгруппы (серый bg, bold) ───────────────────────── */
function applySubgroupStyles_(sh) {
  // Доходы: Продажи / Поступления / Финансирование (вход) / ОС (продажа)
  ['A9','A12','A16','A19'].forEach(addr => {
    sh.getRange(addr + ':E' + addr.replace(/\D/g,'')).setBackground('#e8e8e8').setFontWeight('bold');
  });
  // Расходы: Прямые / Зарплаты / Налоги / Адм / ОС / Платежи / Финанс
  ['A24','A33','A42','A46','A69','A73','A77'].forEach(addr => {
    sh.getRange(addr + ':E' + addr.replace(/\D/g,'')).setBackground('#e8e8e8').setFontWeight('bold');
  });
}

/* ───────────────────────── 6. ИТОГО строки (тёмный bg, белый текст) ───────────────────────── */
function applyTotalsStyles_(sh) {
  ['A21:E21','A79:E79'].forEach(rng => {
    sh.getRange(rng).setBackground('#666666').setFontColor('#ffffff').setFontWeight('bold');
  });
  // Итого В → / Итого ИЗ строки матрицы — серая
  sh.getRange('A89:H89').setBackground('#e8e8e8').setFontWeight('bold');
  sh.getRange('H82:H88').setBackground('#e8e8e8').setFontWeight('bold');
  // Контрольная строка «Без статьи»: серый текст по умолчанию (cond.format добавляет красный если ≠ 0)
  sh.getRange('A80:E80').setFontColor('#777777').setFontStyle('italic');
  sh.getRange('D80').setNumberFormat('#,##0;[RED]-#,##0;-');
}

/* ───────────────────────── 7. Числовые форматы ───────────────────────── */
function applyNumberFormats_(sh) {
  const numFmt = '#,##0;[RED]-#,##0;-';
  // KPI
  sh.getRange('B5:E5').setNumberFormat(numFmt);
  // Блок Доходов и Расходов — суммы
  sh.getRange('D9:D21').setNumberFormat(numFmt);
  sh.getRange('D24:D79').setNumberFormat(numFmt);
  // Матрица переводов
  sh.getRange('B83:H89').setNumberFormat(numFmt);
  sh.getRange('B90').setNumberFormat(numFmt);
  // Проценты
  sh.getRange('E9:E21').setNumberFormat('0.0%');
  sh.getRange('E24:E79').setNumberFormat('0.0%');
}

/* ───────────────────────── 8. Условное форматирование ───────────────────────── */
function applyConditionalFormats_(sh) {
  // Перезаписываем все правила одним списком (без дублирования при повторном запуске)
  const rules = [];

  // 8.1: Нулевые статьи — серый текст (внутри блоков Доходы и Расходы)
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($D9=0;$B9<>"")')
    .setFontColor('#aaaaaa')
    .setRanges([sh.getRange('A9:E78')])
    .build());

  // 8.2: Непарные тех. операции (B90) — красный bold + светло-розовый фон если ≠ 0
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenNumberNotEqualTo(0)
    .setFontColor('#cc0000').setBold(true).setBackground('#fff0f0')
    .setRanges([sh.getRange('B90')])
    .build());

  // 8.3: Контроль «Без статьи» (D80) — красный bold + светло-розовый фон если ≠ 0
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenNumberNotEqualTo(0)
    .setFontColor('#cc0000').setBold(true).setBackground('#fff0f0')
    .setRanges([sh.getRange('D80')])
    .build());

  sh.setConditionalFormatRules(rules);
}

/* ───────────────────────── 9.5. Стили блока «Детализация по зарплатам» ───────────────────────── */
function applySalaryDetailStyles_(sh) {
  // Заголовок блока (как у других блочных заголовков)
  sh.getRange('A94:C94').setBackground('#fce5cd').setFontWeight('bold').setFontSize(11);
  // Подсказка под заголовком — мелкая курсивная
  sh.getRange('A95:C95').setFontStyle('italic').setFontColor('#777777').setFontSize(9);
  // Шапка таблицы (Получатель / Статья / Сумма)
  sh.getRange('A97:C97').setBackground('#e8e8e8').setFontWeight('bold');
  // Числовой формат для колонки сумм (с запасом до строки 200)
  sh.getRange('C98:C200').setNumberFormat('#,##0;[RED]-#,##0;-');
}

/* ───────────────────────── 9. Стили матрицы ───────────────────────── */
function applyMatrixStyles_(sh) {
  // Шапки матрицы
  sh.getRange('A82:H82').setBackground('#e8e8e8').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange('A83:A88').setBackground('#e8e8e8').setFontWeight('bold');
  // Диагональ — отдельный стиль
  ['B83','C84','D85','E86','F87','G88'].forEach(addr => {
    sh.getRange(addr).setBackground('#dddddd').setHorizontalAlignment('center');
  });
  // Непарные
  sh.getRange('A90').setFontWeight('bold');
}

/* ───────────────────────── 10. Заморозка + ширина колонок ───────────────────────── */
function applyFrozenAndWidths_(sh) {
  sh.setFrozenRows(6);
  sh.setColumnWidth(1, 240);  // A — статьи и имена получателей
  sh.setColumnWidth(2, 260);  // B — суб-статьи / статья ЗП
  sh.setColumnWidth(3, 150);  // C — сумма ЗП в детализации
  sh.setColumnWidth(4, 150);  // D — Сумма
  sh.setColumnWidth(5, 90);   // E — % от итого
  sh.setColumnWidth(6, 130);  // F — селектор месяца
  sh.setColumnWidth(7, 120);  // G
  sh.setColumnWidth(8, 130);  // H — Итого ИЗ
}

/* ───────────────────────── 11. Скрыть служебную ячейку F2 ───────────────────────── */
function hideHelperCell_(sh) {
  sh.getRange('F2').setFontColor('#ffffff');  // белый текст = «невидимый»
}
