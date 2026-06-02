/**
 * Импорт-парсер для подпроекта «Агенство Рыжих Ирина».
 *
 * Читает все листы 2026 года из исходной таблицы (даты от 04.01.26 до сегодня),
 * парсит каждый дневной лист в плоский список транзакций и записывает
 * в реестр новой таблицы.
 *
 * Структура реестра (10 колонок):
 *   A=Дата, B=ДеньНедели, C=Месяц, D=Блок, E=Категория,
 *   F=Имя/Описание, G=Сумма, H=Способ оплаты, I=Мастер, J=Источник
 *
 * Блоки D:
 *   Выручка мастера, Материалы мастера, ЗП мастера, Прочая выручка, Ретейл,
 *   Скидка, Поступление, Расход
 *
 * Категория E — заполняется только для Расхода (по словарю).
 *
 * Запуск: вручную из меню Apps Script — функция AGRY_importAll().
 */

// Первоисточник сотрудников (читаем напрямую, доступ «Зритель»). Раньше шли через
// ручную копию 1TdFM0…GjLlZpZBMCAEYgS9NfRVjAeLJijb5J8puFy_QI — она отставала на дни.
const AGRY_SOURCE_ID = '1iIMAhM1spiPWJ7qkIpFXQEnGCwAwt1KG9woonClDoDI';
const AGRY_TARGET_ID = '1cGXMzCKHLnitYMLgMABx2-c7ImVnb7p3XC2yL8ozvR4';
const AGRY_TARGET_SHEET = 'Реестр 2026';
const AGRY_NUM_COLS = 10;

const AGRY_NON_MASTER_B = new Set([
  'Мастер','КЕВИН','ТИДЖИ','Елов:','Елов','Активатор','Порошок',
  'Краска','Сумма','Удержание сотрудников:','Смена администратора:',
  'Смена ассистента админа:','ИТОГО','Тотал ЗП мастерам'
]);
const AGRY_WEEKDAYS = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const AGRY_MONTHS = ['','янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

function AGRY_toNum_(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/\s/g, '').replace(',', '.');
  if (!s || s === '-') return 0;
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

function AGRY_normalizeDate_(dateStr) {
  const s = String(dateStr).trim();
  const parts = s.split('.');
  if (parts.length !== 3) return null;
  const d = parts[0].replace(/^0+/, '').padStart(2, '0');
  const m = parts[1].replace(/^0+/, '').padStart(2, '0');
  let y = parts[2];
  if (y.length === 2) y = '20' + y;
  return y + '-' + m + '-' + d;
}

function AGRY_dowFromIso_(iso) {
  const parts = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return AGRY_WEEKDAYS[(dt.getUTCDay() + 6) % 7];
}

/**
 * Категория расхода по описанию.
 * Substring-матчинг по lowercase. Порядок важен — первое совпадение побеждает.
 */
function AGRY_categorize_(name) {
  const s = String(name || '').toLowerCase().trim().replace(/\s+/g, ' ');
  if (!s) return 'Прочее';

  // ЗП сотрудников (только инкассация на ЗП, не банковская)
  if (s.indexOf('инкассац') !== -1 && s.indexOf('зп') !== -1) return 'ЗП сотрудников';
  if (/(^|\s)зп(\s|$)/.test(s)) return 'ЗП сотрудников';
  if (s.indexOf('за илинур') !== -1) return 'ЗП сотрудников';

  // Банковская инкассация (без "на зп") — отдельная статья, кладём в Прочее
  if (s.indexOf('инкассац') !== -1) return 'Прочее';

  // Реклама
  if (s.indexOf('2 гис') !== -1 || s.indexOf('2гис') !== -1) return 'Реклама';
  if (s.indexOf('таргет') !== -1 || s === 'тарет') return 'Реклама';
  if (s.indexOf('реклама') !== -1) return 'Реклама';
  if (s === 'амо' || s === 'ии') return 'Реклама';
  if (s.indexOf('дизайн сер') !== -1) return 'Реклама';
  if (s.indexOf('печать стикер') !== -1) return 'Реклама';

  // Коммуналка
  if (s.indexOf('алсеко') !== -1 || s.indexOf('алексо') !== -1) return 'Коммуналка';
  if (s.indexOf('энергосбыт') !== -1) return 'Коммуналка';
  if (s.indexOf('тепловые') !== -1) return 'Коммуналка';
  if (s.indexOf('алматы су') !== -1) return 'Коммуналка';
  if (s.indexOf('вода') !== -1 || s.indexOf('вода/мол') !== -1) return 'Коммуналка';
  if (s === 'свет') return 'Коммуналка';
  if (s.indexOf('вывоз мусора') !== -1) return 'Коммуналка';

  // Связь
  if (s.indexOf('казахтелеком') !== -1 || s.indexOf('казактелеком') !== -1 || s.indexOf('кахактелеком') !== -1) return 'Связь';
  if (s.indexOf('тариф') !== -1) return 'Связь';

  // Охрана
  if (s.indexOf('охрана') !== -1) return 'Охрана';

  // Парковка
  if (s.indexOf('парковка') !== -1) return 'Аренда / парковка';

  // Возвраты
  if (s.indexOf('возврат') !== -1) return 'Возвраты клиентам';

  // Хозы / кухня (включая магазины с продуктами)
  if (s.indexOf('кофе') !== -1) return 'Хозы / кухня';
  if (s.indexOf('молоко') !== -1) return 'Хозы / кухня';
  if (s === 'сахар') return 'Хозы / кухня';
  if (s.indexOf('фарух чай') !== -1 || s === 'чай') return 'Хозы / кухня';
  if (s.indexOf('торт') !== -1) return 'Хозы / кухня';
  if (s.indexOf('кружк') !== -1) return 'Хозы / кухня';
  if (s.indexOf('стакан') !== -1) return 'Хозы / кухня';
  if (s.indexOf('салфет') !== -1 || s.indexOf('cалфетк') !== -1) return 'Хозы / кухня';
  if (s.indexOf('макаронс') !== -1) return 'Хозы / кухня';
  if (s.indexOf('сироп') !== -1) return 'Хозы / кухня';
  if (s.indexOf('букет') !== -1) return 'Хозы / кухня';
  if (s.indexOf('цвет') !== -1) return 'Хозы / кухня';
  if (s.indexOf('шары') !== -1) return 'Хозы / кухня';
  if (s.indexOf('магнум') !== -1) return 'Хозы / кухня';
  if (s.indexOf('бостанмед') !== -1) return 'Хозы / кухня';

  // Ремонты / инвентарь
  if (s.indexOf('ремонт') !== -1) return 'Ремонты / инвентарь';
  if (s.indexOf('кресла') !== -1) return 'Ремонты / инвентарь';
  if (s === 'дверь') return 'Ремонты / инвентарь';
  if (s.indexOf('плойка') !== -1) return 'Ремонты / инвентарь';
  if (s.indexOf('журналы') !== -1) return 'Ремонты / инвентарь';
  if (s.indexOf('холст') !== -1) return 'Ремонты / инвентарь';

  // Закупы / материалы (краска, химия, ретейл-товар, расходники услуг)
  if (s.indexOf('bouticle') !== -1 || s.indexOf('бутикл') !== -1) return 'Закупы / материалы';
  if (s.indexOf('кевин') !== -1 || s.indexOf('kevin') !== -1) return 'Закупы / материалы';
  if (s.indexOf('тиджи') !== -1 || s.indexOf('tigi') !== -1) return 'Закупы / материалы';
  if (s.indexOf('yellow') !== -1) return 'Закупы / материалы';
  if (s.indexOf('kydra') !== -1) return 'Закупы / материалы';
  if (s.indexOf('орбэ') !== -1) return 'Закупы / материалы';
  if (s.indexOf('селиктив') !== -1) return 'Закупы / материалы';
  if (s.indexOf('краск') !== -1) return 'Закупы / материалы';
  if (s.indexOf('продукц') !== -1) return 'Закупы / материалы';
  if (s.indexOf('украшен') !== -1) return 'Закупы / материалы';
  if (s.indexOf('футболк') !== -1) return 'Закупы / материалы';
  if (s.indexOf('ампул') !== -1) return 'Закупы / материалы';
  if (s.indexOf('маск') !== -1) return 'Закупы / материалы';
  if (s.indexOf('липид') !== -1) return 'Закупы / материалы';
  if (s.indexOf('масло') !== -1 || s.indexOf('масла') !== -1) return 'Закупы / материалы';
  if (s.indexOf('12 в 1') !== -1 || s.indexOf('12в1') !== -1) return 'Закупы / материалы';
  if (s.indexOf('adri') !== -1 || s.indexOf('адрикок') !== -1) return 'Закупы / материалы';
  if (s.indexOf('фольг') !== -1) return 'Закупы / материалы';
  if (s.indexOf('расходник') !== -1 || s.indexOf('рассходник') !== -1) return 'Закупы / материалы';
  if (s.indexOf('расходнки') !== -1) return 'Закупы / материалы';
  if (s.indexOf('расход/брови') !== -1 || s.indexOf('расход брови') !== -1) return 'Закупы / материалы';
  if (s.indexOf('new tone') !== -1) return 'Закупы / материалы';

  return 'Прочее';
}

function AGRY_parseDay_(dateStr, rows) {
  const iso = AGRY_normalizeDate_(dateStr);
  if (!iso) return [];
  const yy = parseInt(iso.split('-')[0], 10);
  if (yy !== 2026) return []; // только 2026
  const m = parseInt(iso.split('-')[1], 10);
  const dow = AGRY_dowFromIso_(iso);
  const monthLabel = iso.substring(0, 7) + ' ' + AGRY_MONTHS[m];
  const dateKey = dateStr.trim();

  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const rowIdx = i + 1;
    if (rowIdx <= 2) continue;
    const r = [];
    for (let j = 0; j < 24; j++) {
      const v = rows[i][j];
      r.push(v == null ? '' : String(v).trim());
    }
    const A = r[0], B = r[1], C = r[2], D = r[3], E = r[4], F = r[5], G = r[6],
          H = r[7], I = r[8], J = r[9], L = r[11], M = r[12], N = r[13],
          O = r[14], P = r[15], Q = r[16], R = r[17], S = r[18], T = r[19],
          U = r[20], V = r[21];

    // skip totals row (где A=0, B=0 и большие суммы по другим колонкам)
    if (A === '0' && B === '0' && (AGRY_toNum_(C) + AGRY_toNum_(G) + AGRY_toNum_(R) + AGRY_toNum_(T) + AGRY_toNum_(V)) > 1000) continue;

    const master = (B && !AGRY_NON_MASTER_B.has(B)) ? B : '';

    // Структура строки: [Дата, ДеньНед, Месяц, Блок, Категория, Имя, Сумма, Способ, Мастер, Источник]
    if (master && AGRY_toNum_(C) > 0) {
      out.push([iso, dow, monthLabel, 'Выручка мастера', '', master, AGRY_toNum_(C), '', master, dateKey + '!C' + rowIdx]);
    }
    if (master && AGRY_toNum_(D) > 0) {
      out.push([iso, dow, monthLabel, 'Материалы мастера', '', master, AGRY_toNum_(D), '', master, dateKey + '!D' + rowIdx]);
    }
    if (master && AGRY_toNum_(E) > 0) {
      out.push([iso, dow, monthLabel, 'ЗП мастера', '', master, AGRY_toNum_(E), '', master, dateKey + '!E' + rowIdx]);
    }
    if (F && AGRY_toNum_(G) > 0 && !AGRY_NON_MASTER_B.has(F)) {
      out.push([iso, dow, monthLabel, 'Прочая выручка', '', F, AGRY_toNum_(G), '', '', dateKey + '!F' + rowIdx]);
    }
    if (H && AGRY_toNum_(I) > 0) {
      out.push([iso, dow, monthLabel, 'Ретейл', '', H, AGRY_toNum_(I), J || '', '', dateKey + '!H' + rowIdx]);
    }
    if (L) {
      const cat = AGRY_categorize_(L);
      if (AGRY_toNum_(M) > 0) {
        out.push([iso, dow, monthLabel, 'Расход', cat, L, AGRY_toNum_(M), 'наличные', '', dateKey + '!L' + rowIdx]);
      }
      if (AGRY_toNum_(N) > 0) {
        out.push([iso, dow, monthLabel, 'Расход', cat, L, AGRY_toNum_(N), 'безнал', '', dateKey + '!L' + rowIdx]);
      }
    }
    if (O && AGRY_toNum_(P) > 0 && O !== 'скидки клиентам и кэшбэк') {
      out.push([iso, dow, monthLabel, 'Скидка', '', O, AGRY_toNum_(P), '', '', dateKey + '!O' + rowIdx]);
    }
    if (Q && AGRY_toNum_(R) > 0) {
      out.push([iso, dow, monthLabel, 'Поступление', '', Q, AGRY_toNum_(R), 'терминал', '', dateKey + '!Q' + rowIdx]);
    }
    if (S && AGRY_toNum_(T) > 0) {
      out.push([iso, dow, monthLabel, 'Поступление', '', S, AGRY_toNum_(T), 'QR Ирина', '', dateKey + '!S' + rowIdx]);
    }
    if (U && AGRY_toNum_(V) > 0) {
      out.push([iso, dow, monthLabel, 'Поступление', '', U, AGRY_toNum_(V), 'наличные', '', dateKey + '!U' + rowIdx]);
    }
  }
  return out;
}

/**
 * Главная функция — запускать вручную из Apps Script Editor.
 * Полностью пересобирает реестр 2026.
 */
function AGRY_importAll() {
  const src = SpreadsheetApp.openById(AGRY_SOURCE_ID);
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const sheets = src.getSheets();

  const allRows = [];
  let parsedDays = 0;
  let skippedDays = 0;

  for (let i = 0; i < sheets.length; i++) {
    const s = sheets[i];
    const name = s.getName();
    // только листы 2026 года, формат DD.MM.26 (с возможными пробелами и без копий)
    if (!/^\s*\d{1,2}\.\d{1,2}\.26\s*$/.test(name)) {
      skippedDays++;
      continue;
    }
    const lastRow = Math.min(s.getLastRow(), 35);
    if (lastRow < 3) continue;
    const data = s.getRange(1, 1, lastRow, Math.min(s.getLastColumn(), 24)).getValues();
    const rows = AGRY_parseDay_(name, data);
    for (let k = 0; k < rows.length; k++) allRows.push(rows[k]);
    parsedDays++;
  }

  // sort by date, then source cell
  allRows.sort(function(a, b) {
    if (a[0] < b[0]) return -1;
    if (a[0] > b[0]) return 1;
    return a[9] < b[9] ? -1 : a[9] > b[9] ? 1 : 0;
  });

  const tgtSheet = tgt.getSheetByName(AGRY_TARGET_SHEET);
  if (!tgtSheet) throw new Error('Лист «' + AGRY_TARGET_SHEET + '» не найден в целевой таблице');

  // Шапка (10 колонок)
  const header = ['Дата','День недели','Месяц','Блок','Категория','Имя/Описание','Сумма','Способ оплаты','Мастер','Источник'];
  tgtSheet.getRange(1, 1, 1, AGRY_NUM_COLS).setValues([header]).setFontWeight('bold');

  // Очищаем данные (всё ниже шапки), включая возможные старые 9-колоночные данные
  const tgtLastRow = tgtSheet.getLastRow();
  const tgtLastCol = Math.max(tgtSheet.getLastColumn(), AGRY_NUM_COLS);
  if (tgtLastRow > 1) {
    tgtSheet.getRange(2, 1, tgtLastRow - 1, tgtLastCol).clearContent();
  }

  if (allRows.length > 0) {
    tgtSheet.getRange(2, 1, allRows.length, AGRY_NUM_COLS).setValues(allRows);
  }

  Logger.log('Готово. Дней обработано: ' + parsedDays + ', пропущено листов: ' + skippedDays + ', строк в реестре: ' + allRows.length);
  return { parsedDays: parsedDays, skippedDays: skippedDays, rows: allRows.length };
}

// ============================================================================
// АВТООБНОВЛЕНИЕ (ежедневный триггер)
// ============================================================================

/**
 * Полное обновление подпроекта: реестр + DV-списки «Сверки» и «Дашборда».
 * Вызывается вручную и по расписанию (см. AGRY_installDailyTrigger).
 */
function AGRY_refreshAll() {
  AGRY_importAll();
  AGRY_formatVerifySheet();
  AGRY_formatDashboard();
  Logger.log('AGRY_refreshAll: реестр + Сверка + Дашборд обновлены.');
}

/**
 * Ставит ежедневный триггер на AGRY_refreshAll (раз в сутки, ~06:00 по
 * таймзоне скрипта). Идемпотентна: сперва удаляет прежние триггеры этой
 * функции, чтобы не плодить дубли. Запустить ОДИН РАЗ вручную.
 */
function AGRY_installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === 'AGRY_refreshAll') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('AGRY_refreshAll')
    .timeBased().everyDays(1).atHour(6).create();
  Logger.log('Триггер установлен: AGRY_refreshAll ежедневно ~06:00.');
  return { ok: true };
}

/** Снимает автообновление (удаляет триггеры AGRY_refreshAll). */
function AGRY_removeDailyTrigger() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === 'AGRY_refreshAll') { ScriptApp.deleteTrigger(t); n++; }
  });
  Logger.log('Удалено триггеров AGRY_refreshAll: ' + n);
  return { removed: n };
}

/**
 * Форматирование листа «Сверка» (ширины колонок, жирный, фон, числовой формат, DV).
 * Формулы НЕ переписывает — они уже записаны через MCP с правильным разделителем `;`.
 *
 * Запускать вручную после AGRY_importAll.
 */
function AGRY_formatVerifySheet() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const reg = tgt.getSheetByName('Реестр 2026');
  const ver = tgt.getSheetByName('Сверка');
  if (!reg || !ver) throw new Error('Не найдены листы «Реестр 2026» или «Сверка»');

  // 1. Ширины колонок
  ver.setColumnWidth(1, 280);   // A — лейблы / Мастер / Категория расхода
  ver.setColumnWidth(2, 145);   // B — числа / Описание расхода
  ver.setColumnWidth(3, 110);   // C — gap / Сумма расхода
  ver.setColumnWidth(4, 280);   // D — лейблы Расход по категориям / Прочая / ЗП мастер / Материалы мастер
  ver.setColumnWidth(5, 145);   // E — числа
  ver.setColumnWidth(6, 25);    // F — gap
  ver.setColumnWidth(7, 230);   // G — Ретейл товар / Поступления клиент
  ver.setColumnWidth(8, 130);   // H — Сумма
  ver.setColumnWidth(9, 140);   // I — Способ оплаты

  // 2. Шапка дня — жирный
  ['A1','D1','G1'].forEach(function(addr){
    ver.getRange(addr).setFontWeight('bold');
  });

  // 3. Заголовки KPI-блоков (тёмно-синий фон, белый текст 11pt)
  ['A4','D4','A10','A16','A20','D20'].forEach(function(addr){
    ver.getRange(addr).setFontWeight('bold').setFontSize(11)
      .setBackground('#1c4587').setFontColor('#ffffff');
  });

  // 4. Полосы-разделители смысловых секций (тёмно-синий, белый, 14pt, на всю ширину A-K)
  ['A27:K27', 'A100:K100'].forEach(function(rng){
    ver.getRange(rng).setFontWeight('bold').setFontSize(14)
      .setBackground('#1c4587').setFontColor('#ffffff');
  });

  // 5. Заголовки таблиц внутри секций (тёмно-синий, белый, 11pt)
  ['A29','D29','G29','A47','G47','A102','D102','A122'].forEach(function(addr){
    ver.getRange(addr).setFontWeight('bold').setFontSize(11)
      .setBackground('#1c4587').setFontColor('#ffffff');
  });

  // 6. ИТОГО строки в KPI и фин.итоге — жирные, светло-синий фон
  ['A8:B8','A14:B14','D16:E16','A25:B25'].forEach(function(rng){
    ver.getRange(rng).setFontWeight('bold').setBackground('#cfe2f3');
  });

  // 7. «ЧИСТАЯ» — жёлтый фон поверх светло-синего
  ver.getRange('A25:B25').setBackground('#ffe599');

  // 8. Шапки таблиц (серый фон, жирный)
  ['A30:B30','D30:E30','G30:H30','A48:B48','G48:I48','A103:B103','D103:E103','A123:D123'].forEach(function(rng){
    ver.getRange(rng).setFontWeight('bold').setBackground('#f3f3f3');
  });

  // 9. Числовые форматы (разделитель тысяч)
  ver.getRange('B5:B18').setNumberFormat('#,##0');     // KPI левая
  ver.getRange('E5:E16').setNumberFormat('#,##0');     // Расход по категориям
  ver.getRange('B21:B25').setNumberFormat('#,##0');    // Фин.итог
  ver.getRange('E21:E23').setNumberFormat('#,##0');    // Касса наличных

  // Доходы и выручка
  ver.getRange('B31:B45').setNumberFormat('#,##0');    // Выручка по мастерам
  ver.getRange('E31:E45').setNumberFormat('#,##0');    // Прочая выручка
  ver.getRange('H31:H45').setNumberFormat('#,##0');    // Ретейл
  ver.getRange('B49:B95').setNumberFormat('#,##0');    // Скидки
  ver.getRange('H49:H95').setNumberFormat('#,##0');    // Поступления (sum)

  // Расходы и ЗП
  ver.getRange('B104:B118').setNumberFormat('#,##0');  // ЗП по мастерам
  ver.getRange('E104:E118').setNumberFormat('#,##0');  // Материалы мастера
  ver.getRange('C124:C300').setNumberFormat('#,##0');  // Расход (детализация) — sum

  // Wrap text для длинных описаний расхода
  ver.getRange('B124:B300').setWrap(true);

  // 10. Закрепить шапку (первые 2 строки)
  ver.setFrozenRows(2);

  // 7. Уникальные даты для выпадающего списка → колонка N
  const lastRow = reg.getLastRow();
  if (lastRow >= 2) {
    const dates = reg.getRange(2, 1, lastRow - 1, 1).getValues()
      .map(function(r){return r[0];})
      .filter(function(v){return v;});
    const uniq = Array.from(new Set(dates)).sort().reverse();

    ver.getRange(1, 14, 2000, 1).clearContent();
    ver.getRange(1, 14, uniq.length, 1).setValues(uniq.map(function(d){return [d];}));

    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(ver.getRange(1, 14, uniq.length, 1), true)
      .setAllowInvalid(false)
      .setHelpText('Выбери дату из выпадающего списка')
      .build();
    ver.getRange('B1').setDataValidation(rule);
  }
  // Скрыть служебную колонку N
  ver.hideColumns(14);

  Logger.log('Форматирование «Сверки» применено: ширины, заголовки блоков, ИТОГО, числовые форматы.');
  return { ok: true };
}

/**
 * @deprecated — старая функция оставлена для обратной совместимости.
 * Используй AGRY_formatVerifySheet (форматирование) — формулы пишутся через MCP.
 */
function AGRY_setupVerifySheet() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const reg = tgt.getSheetByName('Реестр 2026');
  const ver = tgt.getSheetByName('Сверка');
  if (!reg || !ver) throw new Error('Не найдены листы «Реестр 2026» или «Сверка»');

  const REG = "'Реестр 2026'";

  function sumifs(block, channel, category) {
    let f = '=SUMIFS(' + REG + '!G:G,' + REG + '!A:A,$B$1,' + REG + '!D:D,"' + block + '"';
    if (channel) f += ',' + REG + '!H:H,"' + channel + '"';
    if (category) f += ',' + REG + '!E:E,"' + category + '"';
    f += ')';
    return f;
  }
  function queryFor(block, cols, extra) {
    let where = "where A='\"&$B$1&\"' and D='" + block + "'";
    if (extra) where += ' ' + extra;
    return '=IFERROR(QUERY(' + REG + '!A:J,"select ' + cols + ' ' + where + ' order by G desc",0),"нет данных")';
  }

  // Полностью очищаем лист (под новый дизайн)
  ver.clear();

  // Шапка дня
  ver.getRange('A1').setValue('Дата:').setFontWeight('bold');
  ver.getRange('D1').setValue('День недели:').setFontWeight('bold');
  ver.getRange('E1').setFormula('=IFERROR(VLOOKUP($B$1,' + REG + '!A:B,2,FALSE),"")');
  ver.getRange('G1').setValue('Ссылка на исходник:').setFontWeight('bold');
  ver.getRange('H1').setFormula('=HYPERLINK("https://docs.google.com/spreadsheets/d/' + AGRY_SOURCE_ID + '/edit","Открыть исходную таблицу")');
  ver.getRange('B2').setValue('↑ выбери дату из списка');

  // KPI блок
  ver.getRange('A4').setValue('KPI дня').setFontWeight('bold').setFontSize(12);

  ver.getRange('A5').setValue('Поступления всего').setFontWeight('bold');     ver.getRange('B5').setFormula(sumifs('Поступление', null));
  ver.getRange('A6').setValue('  терминал');                                    ver.getRange('B6').setFormula(sumifs('Поступление', 'терминал'));
  ver.getRange('A7').setValue('  QR Ирина');                                    ver.getRange('B7').setFormula(sumifs('Поступление', 'QR Ирина'));
  ver.getRange('A8').setValue('  наличные');                                    ver.getRange('B8').setFormula(sumifs('Поступление', 'наличные'));

  ver.getRange('A10').setValue('Выручка мастера (по прайсу)').setFontWeight('bold'); ver.getRange('B10').setFormula(sumifs('Выручка мастера', null));
  ver.getRange('A11').setValue('Прочая выручка').setFontWeight('bold');         ver.getRange('B11').setFormula(sumifs('Прочая выручка', null));
  ver.getRange('A12').setValue('Ретейл').setFontWeight('bold');                 ver.getRange('B12').setFormula(sumifs('Ретейл', null));
  ver.getRange('A13').setValue('  ИТОГО доход (C+G+I)').setFontWeight('bold');
  ver.getRange('B13').setFormula('=B10+B11+B12');

  ver.getRange('A14').setValue('Скидки / кэшбэк').setFontWeight('bold');        ver.getRange('B14').setFormula(sumifs('Скидка', null));
  ver.getRange('A15').setValue('Расход всего').setFontWeight('bold');           ver.getRange('B15').setFormula(sumifs('Расход', null));
  ver.getRange('A16').setValue('Материалы мастера (аналитика)');                ver.getRange('B16').setFormula(sumifs('Материалы мастера', null));

  // Контрольная: Итог по доходам − Скидки = Поступления (R+T+V)
  ver.getRange('D5').setValue('Контроль: Итог − Скидки = Поступления').setFontWeight('bold');
  ver.getRange('D6').setValue('  Итог − Скидки');
  ver.getRange('E6').setFormula('=B13-B14');
  ver.getRange('D7').setValue('  Сумма поступлений');
  ver.getRange('E7').setFormula('=B5');
  ver.getRange('D8').setValue('  Расхождение');
  ver.getRange('E8').setFormula('=E6-E7');

  // Расходы по категориям (10 категорий)
  ver.getRange('D10').setValue('Расход по категориям').setFontWeight('bold').setFontSize(11);
  const cats = [
    'ЗП сотрудников','Закупы / материалы','Реклама','Коммуналка','Связь',
    'Охрана','Аренда / парковка','Хозы / кухня','Ремонты / инвентарь',
    'Возвраты клиентам','Прочее'
  ];
  for (let i = 0; i < cats.length; i++) {
    ver.getRange(11 + i, 4).setValue('  ' + cats[i]);
    ver.getRange(11 + i, 5).setFormula(sumifs('Расход', null, cats[i]));
  }

  // Таблицы

  // Выручка по мастерам
  ver.getRange('A19').setValue('Выручка по мастерам').setFontWeight('bold').setFontSize(11);
  ver.getRange('A20:B20').setValues([['Мастер','Сумма']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('A21').setFormula(queryFor('Выручка мастера', 'F,G'));

  // Материалы мастера
  ver.getRange('D19').setValue('Материалы мастера').setFontWeight('bold').setFontSize(11);
  ver.getRange('D20:E20').setValues([['Мастер','Сумма']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('D21').setFormula(queryFor('Материалы мастера', 'F,G'));

  // Поступления (полный список)
  ver.getRange('F19').setValue('Поступления (полный список)').setFontWeight('bold').setFontSize(11);
  ver.getRange('F20:H20').setValues([['Клиент','Сумма','Способ оплаты']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('F21').setFormula(queryFor('Поступление', 'F,G,H'));

  // Расход (с категорией)
  ver.getRange('A50').setValue('Расход (детализация)').setFontWeight('bold').setFontSize(11);
  ver.getRange('A51:D51').setValues([['Категория','Описание','Сумма','Способ оплаты']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('A52').setFormula(queryFor('Расход', 'E,F,G,H'));

  // Прочая выручка
  ver.getRange('F50').setValue('Прочая выручка').setFontWeight('bold').setFontSize(11);
  ver.getRange('F51:G51').setValues([['Клиент/услуга','Сумма']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('F52').setFormula(queryFor('Прочая выручка', 'F,G'));

  // Ретейл
  ver.getRange('I50').setValue('Ретейл').setFontWeight('bold').setFontSize(11);
  ver.getRange('I51:J51').setValues([['Товар','Сумма']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('I52').setFormula(queryFor('Ретейл', 'F,G'));

  // Скидки
  ver.getRange('K50').setValue('Скидки / кэшбэк').setFontWeight('bold').setFontSize(11);
  ver.getRange('K51:L51').setValues([['Имя','Сумма']]).setFontWeight('bold').setBackground('#f3f3f3');
  ver.getRange('K52').setFormula(queryFor('Скидка', 'F,G'));

  // 1. Уникальные даты для выпадающего списка
  const lastRow = reg.getLastRow();
  if (lastRow >= 2) {
    const dates = reg.getRange(2, 1, lastRow - 1, 1).getValues()
      .map(function(r){return r[0];})
      .filter(function(v){return v;});
    const uniq = Array.from(new Set(dates)).sort().reverse();

    // Колонка N — служебная, скрытая
    ver.getRange(1, 14, 2000, 1).clearContent();
    ver.getRange(1, 14, uniq.length, 1).setValues(uniq.map(function(d){return [d];}));

    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(ver.getRange(1, 14, uniq.length, 1), true)
      .setAllowInvalid(false)
      .setHelpText('Выбери дату из выпадающего списка')
      .build();
    ver.getRange('B1').setDataValidation(rule);

    if (!ver.getRange('B1').getValue()) {
      ver.getRange('B1').setValue(uniq[0]);
    }
  }

  // Числовые форматы
  ver.getRange('B5:B16').setNumberFormat('#,##0');
  ver.getRange('E6:E8').setNumberFormat('#,##0');
  ver.getRange('E11:E21').setNumberFormat('#,##0');

  // Скрыть служебную колонку N
  ver.hideColumns(14);

  // Ширина колонок
  ver.setColumnWidth(1, 230);
  ver.setColumnWidth(2, 130);
  ver.setColumnWidth(3, 20);
  ver.setColumnWidth(4, 220);
  ver.setColumnWidth(5, 130);
  ver.setColumnWidth(6, 160);
  ver.setColumnWidth(7, 110);
  ver.setColumnWidth(8, 120);
  ver.setColumnWidth(9, 20);
  ver.setColumnWidth(10, 160);
  ver.setColumnWidth(11, 130);
  ver.setColumnWidth(12, 130);

  Logger.log('Готово: лист «Сверка» переинициализирован под новую структуру (10 колонок).');
  return { ok: true };
}

// ============================================================================
// ДАШБОРД (лист «Дашборд»)
// ============================================================================

/**
 * Строит списки недель и полных месяцев из дат «Реестра 2026».
 * Используется для DV-выпадающих списков на листе «Дашборд».
 *
 * Возвращает:
 *   {
 *     weeks:   [['W01-2026 (04-10 янв)', '2026-01-04', '2026-01-10'], ...],
 *     months:  [['Январь 2026', '2026-01-01', '2026-01-31'], ...],   // только полные
 *   }
 *
 * Полнота месяца определяется так: последний день месяца < сегодня.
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
    // ISO год недели = год её четверга (4-ый день недели)
    const thursday = new Date(cur); thursday.setDate(thursday.getDate() + 3);
    const isoYear = thursday.getFullYear();
    // Если неделя пересекает границу месяца — показать оба месяца
    const monStart = monday.getMonth();
    const monEnd = sunday.getMonth();
    const range = (monStart === monEnd)
      ? (monday.getDate() + '-' + sunday.getDate() + ' ' + AGRY_MONTHS[monStart + 1])
      : (monday.getDate() + ' ' + AGRY_MONTHS[monStart + 1] + ' - ' + sunday.getDate() + ' ' + AGRY_MONTHS[monEnd + 1]);
    const label = 'W' + String(weekNum).padStart(2, '0') + '-' + isoYear + ' (' + range + ')';
    weeks.push([label, AGRY_isoDate_(monday), AGRY_isoDate_(sunday)]);
    cur.setDate(cur.getDate() + 7);
  }

  // ====== МЕСЯЦЫ (все, включая текущий незавершённый — с пометкой) ======
  const monthsFull = ['', 'Январь','Февраль','Март','Апрель','Май','Июнь',
                          'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const months = [];
  const monthCur = new Date(minD.getFullYear(), minD.getMonth(), 1);
  while (monthCur <= maxD) {
    const first = new Date(monthCur.getFullYear(), monthCur.getMonth(), 1);
    const last = new Date(monthCur.getFullYear(), monthCur.getMonth() + 1, 0);
    let label = monthsFull[monthCur.getMonth() + 1] + ' ' + monthCur.getFullYear();
    if (last >= today) {
      label += ' (по ' + String(today.getDate()).padStart(2, '0') + '.' + String(today.getMonth() + 1).padStart(2, '0') + ')';
    }
    months.push([label, AGRY_isoDate_(first), AGRY_isoDate_(last)]);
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

/**
 * Создаёт/перезаписывает лист «Дашборд» — каркас с подписями и блоками.
 * Формулы и форматирование — следующие шаги (через MCP / AGRY_formatDashboard).
 *
 * Идемпотентна.
 */
function AGRY_setupDashboard() {
  const tgt = SpreadsheetApp.openById(AGRY_TARGET_ID);
  let dash = tgt.getSheetByName('Дашборд');
  if (!dash) {
    dash = tgt.insertSheet('Дашборд');
  } else {
    dash.clear();
    dash.clearConditionalFormatRules();
    const protections = dash.getProtections(SpreadsheetApp.ProtectionType.RANGE);
    protections.forEach(function(p){ p.remove(); });
    const sheetProt = dash.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    sheetProt.forEach(function(p){ p.remove(); });
  }

  // ============ ШАПКА (rows 1-3) ============
  dash.getRange('A1:H1').merge();
  dash.getRange('A1').setValue('📊 Дашборд · Агенство Рыжих Ирина');

  dash.getRange('A3').setValue('Период:');
  // B3 — селектор недели (DV ставит Format-функция)
  dash.getRange('D3').setValue('или');
  dash.getRange('D3').setHorizontalAlignment('center');
  // E3 — селектор месяца
  dash.getRange('G3').setValue('Активный режим:');
  // H3 — toggle (DV из 2 значений)

  // ============ СЛУЖЕБНЫЕ J1:J6 (скрытая колонка J) — подписи ============
  dash.getRange('J1').setValue('режим');
  dash.getRange('J2').setValue('начало');
  dash.getRange('J3').setValue('конец');
  dash.getRange('J4').setValue('пред. начало');
  dash.getRange('J5').setValue('пред. конец');
  dash.getRange('J6').setValue('метка');

  // ============ БЛОК 1: ДОХОДЫ (rows 5-12) ============
  dash.getRange('A5:H5').merge();
  dash.getRange('A5').setValue('▓▓▓ ДОХОДЫ ▓▓▓');

  dash.getRange('A7').setValue('Итого доход');
  dash.getRange('A8:B9').merge();
  dash.getRange('A10').setValue('▲ к пред. периоду');

  dash.getRange('D7:H7').merge();
  dash.getRange('D7').setValue('По источникам');
  dash.getRange('D8').setValue('Источник');
  dash.getRange('E8:F8').merge(); dash.getRange('E8').setValue('Доля');
  dash.getRange('G8').setValue('Сумма');
  dash.getRange('H8').setValue('%');
  dash.getRange('D9').setValue('Выручка мастера');
  dash.getRange('D10').setValue('Прочая выручка');
  dash.getRange('D11').setValue('Ретейл');
  dash.getRange('D12').setValue('ИТОГО');

  // ============ БЛОК 2: ПОСТУПЛЕНИЯ (rows 14-21) ============
  dash.getRange('A14:H14').merge();
  dash.getRange('A14').setValue('▓▓▓ ПОСТУПЛЕНИЯ ▓▓▓');

  dash.getRange('A16').setValue('Итого поступлений');
  dash.getRange('A17:B18').merge();
  dash.getRange('A19').setValue('▲ к пред. периоду');

  dash.getRange('D16:H16').merge();
  dash.getRange('D16').setValue('По способу оплаты');
  dash.getRange('D17').setValue('Способ');
  dash.getRange('E17:F17').merge(); dash.getRange('E17').setValue('Доля');
  dash.getRange('G17').setValue('Сумма');
  dash.getRange('H17').setValue('%');
  dash.getRange('D18').setValue('Терминал');
  dash.getRange('D19').setValue('QR Ирина');
  dash.getRange('D20').setValue('Наличные');
  dash.getRange('D21').setValue('ИТОГО');

  // ============ БЛОК 3: СКИДКИ (rows 23-35) ============
  dash.getRange('A23:H23').merge();
  dash.getRange('A23').setValue('▓▓▓ СКИДКИ ▓▓▓');

  dash.getRange('A25').setValue('Итого скидки');
  dash.getRange('A26:B27').merge();
  dash.getRange('A28').setValue('% от Дохода');

  dash.getRange('D25:H25').merge();
  dash.getRange('D25').setValue('Топ-10 по имени/описанию');

  // ============ БЛОК 4: РАСХОД (rows 37-51) ============
  dash.getRange('A37:H37').merge();
  dash.getRange('A37').setValue('▓▓▓ РАСХОД ▓▓▓');

  dash.getRange('A39').setValue('Итого расход');
  dash.getRange('A40:B41').merge();
  dash.getRange('A42').setValue('▲ к пред. периоду');

  dash.getRange('D39:H39').merge();
  dash.getRange('D39').setValue('По 11 категориям (по убыванию)');

  // ============ БЛОК 5: ЗП МАСТЕРОВ (rows 53-71) ============
  dash.getRange('A53:H53').merge();
  dash.getRange('A53').setValue('▓▓▓ ЗП МАСТЕРОВ ▓▓▓');

  dash.getRange('A55').setValue('Итого ЗП мастеров');
  dash.getRange('A56:B57').merge();
  dash.getRange('A58').setValue('% от Выручки мастеров');

  dash.getRange('D55:H55').merge();
  dash.getRange('D55').setValue('По мастерам (по убыванию)');

  // ============ БЛОК 6: ЧИСТАЯ ПРИБЫЛЬ (rows 73-78) ============
  dash.getRange('A73:H73').merge();
  dash.getRange('A73').setValue('▓▓▓ ЧИСТАЯ ПРИБЫЛЬ ▓▓▓');

  dash.getRange('A75').setValue('Чистая прибыль');
  dash.getRange('A76:B77').merge();
  dash.getRange('A78').setValue('Доход − ЗП мастеров − Расход − Скидки');

  dash.getRange('D75:H75').merge();
  dash.getRange('D75').setValue('Из чего складывается');
  dash.getRange('D76').setValue('Доход');
  dash.getRange('D77').setValue('− ЗП мастеров');
  dash.getRange('D78').setValue('− Расход');
  dash.getRange('D79').setValue('− Скидки');

  Logger.log('Каркас «Дашборд» создан. Запусти AGRY_formatDashboard для стиля и DV.');
  return { ok: true };
}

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
  dash.setColumnWidth(1, 140);   // A — лейблы
  dash.setColumnWidth(2, 160);   // B — числа KPI
  dash.setColumnWidth(3, 20);    // C — gap
  dash.setColumnWidth(4, 180);   // D — название источника / категории / мастера
  dash.setColumnWidth(5, 80);    // E — бар (часть 1)
  dash.setColumnWidth(6, 60);    // F — бар (часть 2)
  dash.setColumnWidth(7, 110);   // G — сумма
  dash.setColumnWidth(8, 70);    // H — %

  // 2. Заголовок листа
  dash.getRange('A1').setFontWeight('bold').setFontSize(16)
    .setBackground('#1c4587').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  dash.setRowHeight(1, 40);

  // 3. Шапка с селекторами (row 3)
  dash.setRowHeight(3, 32);
  dash.getRange('A3').setFontWeight('bold');
  dash.getRange('G3').setFontWeight('bold');

  // 4. Полосы блоков
  dash.getRange('A5').setFontWeight('bold').setFontSize(11)
    .setBackground('#e8f5e9').setFontColor('#1b5e20')
    .setHorizontalAlignment('center');
  dash.getRange('A14').setFontWeight('bold').setFontSize(11)
    .setBackground('#e1f5fe').setFontColor('#01579b')
    .setHorizontalAlignment('center');
  dash.getRange('A23').setFontWeight('bold').setFontSize(11)
    .setBackground('#fff9c4').setFontColor('#f57f17')
    .setHorizontalAlignment('center');
  dash.getRange('A37').setFontWeight('bold').setFontSize(11)
    .setBackground('#fce8e6').setFontColor('#b71c1c')
    .setHorizontalAlignment('center');
  dash.getRange('A53').setFontWeight('bold').setFontSize(11)
    .setBackground('#e3f2fd').setFontColor('#0d47a1')
    .setHorizontalAlignment('center');
  dash.getRange('A73').setFontWeight('bold').setFontSize(11)
    .setBackground('#fff8e1').setFontColor('#ef6c00')
    .setHorizontalAlignment('center');

  // 5. KPI-чипы — Доходы (зелёный)
  dash.getRange('A7').setFontSize(11).setFontColor('#ffffff').setBackground('#1b5e20')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A8:B9').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#1b5e20')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A10').setFontSize(11).setFontColor('#ffffff').setBackground('#1b5e20')
    .setHorizontalAlignment('center');

  // 6. KPI-чипы — Поступления (голубой)
  dash.getRange('A16').setFontSize(11).setFontColor('#ffffff').setBackground('#01579b')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A17:B18').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#01579b')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A19').setFontSize(11).setFontColor('#ffffff').setBackground('#01579b')
    .setHorizontalAlignment('center');

  // 7. KPI-чипы — Скидки (жёлтый)
  dash.getRange('A25').setFontSize(11).setFontColor('#ffffff').setBackground('#f57f17')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A26:B27').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#f57f17')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A28').setFontSize(11).setFontColor('#ffffff').setBackground('#f57f17')
    .setHorizontalAlignment('center');

  // 8. KPI-чипы — Расход (красный)
  dash.getRange('A39').setFontSize(11).setFontColor('#ffffff').setBackground('#b71c1c')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A40:B41').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#b71c1c')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A42').setFontSize(11).setFontColor('#ffffff').setBackground('#b71c1c')
    .setHorizontalAlignment('center');

  // 9. KPI-чипы — ЗП мастеров (синий)
  dash.getRange('A55').setFontSize(11).setFontColor('#ffffff').setBackground('#0d47a1')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A56:B57').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#0d47a1')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A58').setFontSize(11).setFontColor('#ffffff').setBackground('#0d47a1')
    .setHorizontalAlignment('center');

  // 10. KPI-чип — Чистая прибыль (золотой)
  dash.getRange('A75').setFontSize(11).setFontColor('#ffffff').setBackground('#ef6c00')
    .setHorizontalAlignment('center').setFontWeight('bold');
  dash.getRange('A76:B77').setFontSize(28).setFontWeight('bold')
    .setFontColor('#ffffff').setBackground('#ef6c00')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNumberFormat('#,##0');
  dash.getRange('A78').setFontSize(10).setFontStyle('italic')
    .setFontColor('#666666').setBackground('#ffffff')
    .setHorizontalAlignment('center');

  // 11. Заголовки таблиц справа (тёмно-синие)
  ['D7:H7', 'D16:H16', 'D25:H25', 'D39:H39', 'D55:H55', 'D75:H75'].forEach(function(rng){
    dash.getRange(rng).setFontWeight('bold').setFontSize(11)
      .setBackground('#1c4587').setFontColor('#ffffff')
      .setHorizontalAlignment('center');
  });

  // 12. Шапки статичных таблиц (серый фон)
  dash.getRange('D8:H8').setFontWeight('bold').setBackground('#f3f3f3');     // Доход - источники
  dash.getRange('D17:H17').setFontWeight('bold').setBackground('#f3f3f3');   // Поступления - способы

  // 13. Числовые форматы — Доход
  dash.getRange('G9:G12').setNumberFormat('#,##0');
  dash.getRange('H9:H12').setNumberFormat('0%');

  // 14. Числовые форматы — Поступления
  dash.getRange('G18:G21').setNumberFormat('#,##0');
  dash.getRange('H18:H21').setNumberFormat('0%');

  // 15. Числовые форматы — Скидки (E26:E35 — данные QUERY до 10 строк)
  dash.getRange('E26:E35').setNumberFormat('#,##0');

  // 16. Числовые форматы — Расход (E40:E50)
  dash.getRange('E40:E50').setNumberFormat('#,##0');

  // 17. Числовые форматы — ЗП мастеров (E56:E71)
  dash.getRange('E56:E71').setNumberFormat('#,##0');

  // 18. Числовые форматы — Чистая прибыль
  dash.getRange('G76:G79').setNumberFormat('#,##0');

  // 19. ИТОГО строки
  dash.getRange('D12:H12').setBackground('#e8f5e9').setFontWeight('bold');   // Доход
  dash.getRange('D21:H21').setBackground('#e1f5fe').setFontWeight('bold');   // Поступления

  // 20. Шапки QUERY-таблиц (серая плашка) — Скидки D26:E26, Расход D40:E40, ЗП D56:E56
  dash.getRange('D26:E26').setFontWeight('bold').setBackground('#f3f3f3');
  dash.getRange('D40:E40').setFontWeight('bold').setBackground('#f3f3f3');
  dash.getRange('D56:E56').setFontWeight('bold').setBackground('#f3f3f3');

  // 21. Чистая прибыль — компоненты
  dash.getRange('D76:G78').setBackground('#fafafa');
  dash.getRange('D79:G79').setBackground('#fff8e1').setFontWeight('bold');

  // 12. Frozen
  dash.setFrozenRows(3);

  // ============ DV для селекторов и справочники в скрытых M-R ============
  // M (13) = метка недели,  O (15) = start ISO недели,  P (16) = end ISO
  // N (14) = метка месяца,  Q (17) = start ISO месяца, R (18) = end ISO
  const lists = AGRY_buildPeriodLists_();

  dash.getRange(1, 13, 200, 6).clearContent();

  if (lists.weeks.length) {
    dash.getRange(1, 13, lists.weeks.length, 1)
      .setValues(lists.weeks.map(function(w){return [w[0]];}));
    dash.getRange(1, 15, lists.weeks.length, 1)
      .setValues(lists.weeks.map(function(w){return [w[1]];}));
    dash.getRange(1, 16, lists.weeks.length, 1)
      .setValues(lists.weeks.map(function(w){return [w[2]];}));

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
    dash.getRange(1, 14, lists.months.length, 1)
      .setValues(lists.months.map(function(m){return [m[0]];}));
    dash.getRange(1, 17, lists.months.length, 1)
      .setValues(lists.months.map(function(m){return [m[1]];}));
    dash.getRange(1, 18, lists.months.length, 1)
      .setValues(lists.months.map(function(m){return [m[2]];}));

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

  // Скрыть служебную колонку J и справочники M-R
  dash.hideColumns(10);
  dash.hideColumns(13, 6);

  // 13. Мягкая защита: предупреждение при попытке править защищённую зону
  const allProt = dash.protect().setDescription('Дашборд — read only');
  allProt.setUnprotectedRanges([
    dash.getRange('B3'), dash.getRange('E3'), dash.getRange('H3')
  ]);
  allProt.setWarningOnly(true);

  Logger.log('Форматирование «Дашборд» применено: ширины, цвета, DV для B3/E3/H3, защита.');
  return { ok: true };
}

/**
 * Тестовая обёртка — посмотри логи в Apps Script Editor (View → Logs).
 * Должно быть ~17-18 недель и 4 полных месяца (Янв-Апр 2026).
 */
function AGRY_test_periodLists() {
  const r = AGRY_buildPeriodLists_();
  Logger.log('Недель: ' + r.weeks.length + ', месяцев: ' + r.months.length);
  if (r.weeks.length) {
    Logger.log('Первая неделя: ' + JSON.stringify(r.weeks[0]));
    Logger.log('Последняя неделя: ' + JSON.stringify(r.weeks[r.weeks.length - 1]));
  }
  Logger.log('Месяцы: ' + JSON.stringify(r.months));
}

/** Номер колонки (1-based) → буква A1 (1→A, 27→AA). */
function AGRY_colA1_(c) {
  let s = '';
  while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); }
  return s;
}

/**
 * Оформление листа «Выручка мастеров» — запускать вручную ОДИН РАЗ
 * после построения формул (или после изменения раскладки).
 *
 * Раскладка: A=дата; слот k (k=1..15) = 4 колонки начиная с col 2+(k-1)*4
 *   (Выручка, Расход, ЗП, %). Шапка мастера — row2, подписи — row3,
 *   дни — row4:34, Итого — row35, «⚠ Неопознанные» — B37.
 *   Служебные колонки BK:BP скрыты.
 *
 * Делает: выпадающий месяц на B1, заморозку, форматы чисел/%, жирные
 * шапки/итого, ширины, скрытие служебного, подсветку «есть выручка — нет ЗП».
 */
function AGRY_MR_format() {
  const ss = SpreadsheetApp.openById(AGRY_TARGET_ID);
  const sh = ss.getSheetByName('Выручка мастеров');
  if (!sh) throw new Error('Лист «Выручка мастеров» не найден');

  const SLOTS = 15;
  const firstCol = 2;                       // B
  const lastCol = firstCol + SLOTS * 4 - 1; // 61 = BI

  // 1. Заголовок и шапка
  sh.getRange('A1').setFontWeight('bold').setFontSize(16)
    .setBackground('#1c4587').setFontColor('#ffffff').setVerticalAlignment('middle');
  sh.setRowHeight(1, 36);
  sh.getRange('B1').setFontWeight('bold').setFontSize(12)
    .setBackground('#fff3e0').setHorizontalAlignment('center');
  sh.getRange('G1').setFontStyle('italic').setFontColor('#666666');
  sh.getRange('H1').setFontWeight('bold').setFontColor('#b71c1c');

  // 2. Выпадающий список месяца на B1 (из служебного BP)
  const months = sh.getRange('BP1:BP20').getValues().flat().filter(String);
  if (months.length) {
    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(months, true).setAllowInvalid(true).build();
    sh.getRange('B1').setDataValidation(rule);
  }

  // 3. Заморозка
  sh.setFrozenRows(3);
  sh.setFrozenColumns(1);

  // 4. Числовые форматы: всё #,##0 (rows 4:35), затем %-колонки → 0%
  sh.getRange(4, firstCol, 32, SLOTS * 4).setNumberFormat('#,##0');
  for (let k = 0; k < SLOTS; k++) {
    const pct = firstCol + k * 4 + 3;
    sh.getRange(4, pct, 32, 1).setNumberFormat('0%');
  }

  // 5. Шапки (имена/подписи) и Итого — жирные
  sh.getRange(2, firstCol, 1, SLOTS * 4).setFontWeight('bold')
    .setHorizontalAlignment('center').setBackground('#e3f2fd');
  sh.getRange(3, firstCol, 1, SLOTS * 4).setFontWeight('bold')
    .setHorizontalAlignment('center').setBackground('#f3f3f3').setFontSize(9);
  sh.getRange(35, 1, 1, lastCol).setFontWeight('bold').setBackground('#fff8e1');
  sh.getRange('A3').setFontWeight('bold').setBackground('#f3f3f3');

  // 6. Дата-колонка и неопознанные
  sh.getRange('A4:A34').setNumberFormat('dd.mm.yyyy');
  sh.getRange('A37').setFontWeight('bold').setFontColor('#b71c1c');
  sh.getRange('B37').setFontColor('#b71c1c');

  // 7. Ширины колонок
  sh.setColumnWidth(1, 78);
  for (let k = 0; k < SLOTS; k++) {
    const vyr = firstCol + k * 4;
    sh.setColumnWidth(vyr, 80);
    sh.setColumnWidth(vyr + 1, 64);
    sh.setColumnWidth(vyr + 2, 80);
    sh.setColumnWidth(vyr + 3, 48);
  }

  // 8. Скрыть служебные колонки BK:BP (63..68)
  sh.hideColumns(63, 6);

  // 9. Условное форматирование — жёлтый: есть выручка, но нет ЗП
  const rules = [];
  for (let k = 0; k < SLOTS; k++) {
    const vyr = firstCol + k * 4;
    const zp = vyr + 2;
    const zpL = AGRY_colA1_(zp);
    const vyrL = AGRY_colA1_(vyr);
    const range = sh.getRange(4, zp, 31, 1); // ЗП rows 4:34
    const formula = '=AND(' + zpL + '4="";' + vyrL + '4>0)';
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(formula).setBackground('#fff9c4')
      .setRanges([range]).build());
  }
  sh.setConditionalFormatRules(rules);

  SpreadsheetApp.flush();
}
