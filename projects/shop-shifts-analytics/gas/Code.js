/**
 * ShopShiftsExport — отдаёт компактный JSON по листу «Продажи все»
 * из таблицы «План продаж_Личные все». Все расчёты — на стороне HTML.
 */
var SOURCE_ID = '1sjbh0fI4c9rv4JRlIjyZehJTTM1Y8TPUn9pI3XA6y2g';
var SHEET_NAME = 'Продажи все';

// Индексы колонок (0-based) на листе «Продажи все»
var COL = {
  store: 1,   // B Магазин
  date: 2,    // C Дата (dd.mm.yy hh:mm)
  check: 3,   // D № чека
  op: 4,      // E Вид операции
  cnt: 14,    // O Кол-во продавцов в чеке
  seller: 15, // P Продавец
  amount: 18  // S Сумма продаж продавца
};

function doGet(e) {
  var data = buildData();
  var json = JSON.stringify(data);
  var cb = e && e.parameter && e.parameter.callback;
  if (cb) {
    return ContentService
      .createTextOutput(cb + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

/** Парсит "dd.mm.yy hh:mm" -> {ymd:'2026-05-01', ym:'2026-05'} или null */
function parseDate_(v) {
  if (v instanceof Date) {
    var y = v.getFullYear(), m = v.getMonth() + 1, d = v.getDate();
    return { ymd: y + '-' + pad_(m) + '-' + pad_(d), ym: y + '-' + pad_(m) };
  }
  if (!v) return null;
  var s = String(v).trim();
  var mt = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (!mt) return null;
  var d = parseInt(mt[1], 10), mo = parseInt(mt[2], 10), y = parseInt(mt[3], 10);
  if (y < 100) y += 2000;
  if (!d || !mo) return null;
  return { ymd: y + '-' + pad_(mo) + '-' + pad_(d), ym: y + '-' + pad_(mo) };
}
function pad_(n) { return n < 10 ? '0' + n : '' + n; }

function toNum_(v) {
  if (typeof v === 'number') return v;
  if (!v) return 0;
  var s = String(v).replace(/[^\d\-,\.]/g, '').replace(/\s/g, '').replace(',', '.');
  var n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function buildData() {
  var ss = SpreadsheetApp.openById(SOURCE_ID);
  var sh = ss.getSheetByName(SHEET_NAME);
  var last = sh.getLastRow();
  if (last < 2) return { generatedAt: new Date().toISOString(), rows: [] };
  // читаем B..S (колонки 2..19), строки 2..last
  var values = sh.getRange(2, 2, last - 1, 18).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var seller = r[COL.seller - 1];      // -1 т.к. диапазон начинается с B (индекс 0 = B)
    if (seller === '' || seller == null) continue;
    var dt = parseDate_(r[COL.date - 1]);
    if (!dt) continue;
    var store = r[COL.store - 1];
    if (!store) continue;
    rows.push([
      String(store).trim(),
      dt.ymd,
      String(r[COL.check - 1]).replace(/^(?:Чек|Реализация|Возврат)\s*/i, '').trim(),
      String(r[COL.op - 1]).trim(),
      toNum_(r[COL.cnt - 1]) || 1,
      String(seller).trim(),
      toNum_(r[COL.amount - 1])
    ]);
  }
  return {
    generatedAt: new Date().toISOString(),
    cols: ['store', 'ymd', 'check', 'op', 'sellerCount', 'seller', 'amount'],
    rows: rows
  };
}
