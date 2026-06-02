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
  // В классе ниже намеренно: \s, обычный пробел, U+00A0 (NBSP), U+202F (NNBSP), ₸ — не "чистить".
  const s = String(v).replace(/[\s   ₸]+/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function walletType(name) {
  return /б\/н/i.test(name) ? 'безнал' : 'нал';
}

// Дата из ячейки → строка dd.MM.yyyy (учёт таймзоны таблицы, чтобы не "съезжала").
function fmtDate(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'dd.MM.yyyy');
  return String(v == null ? '' : v).trim();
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
    if (!started) { if (c0.replace(/ё/g, 'е') === 'Кошелек') started = true; continue; }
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

// Строки «ДДС: месяц» за указанный месяц. Отдаём все колонки A:O.
function readRows(ss, month, tz) {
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
    if (amount === 0 && !String(r[3]).trim() && !article) continue;
    rows.push({
      // Колонки A..O в исходном порядке листа:
      monthLabel:   String(r[0]).trim(),   // A  Месяц
      year:         r[1],                   // B  Год
      mscNum:       msc,                    // C  Мсц (цифрой)
      date:         fmtDate(r[3], tz),      // D  Дата
      amount:       amount,                 // E  Сумма, тнг (знаковая)
      amountCur:    parseNum(r[5]),         // F  Сумма, в валюте
      currency:     String(r[6]).trim(),    // G  Валюта
      wallet:       String(r[7]).trim(),    // H  Кошелек
      bizDirection: String(r[8]).trim(),    // I  Направление бизнеса
      contractor:   String(r[9]).trim(),    // J  Контрагент
      comment:      String(r[10]).trim(),   // K  Комментарий
      article:      article,                // L  Статья
      type:         String(r[12]).trim(),   // M  Платеж/поступл (Поступление/Выбытие)
      section:      String(r[13]).trim(),   // N  Направл (раздел)
      activity:     String(r[14]).trim(),   // O  Вид деятельности
      sheetRow:     i + 1                   // № строки в листе (для сверки)
    });
  }
  return rows;
}

function readCafe(cafe, month) {
  const ss = SpreadsheetApp.openById(CAFES[cafe].id);
  const tz = ss.getSpreadsheetTimeZone();
  return {
    cafe: cafe,
    cafeName: CAFES[cafe].name,
    month: month,
    wallets: readWallets(ss),
    articles: readArticles(ss),
    rows: readRows(ss, month, tz)
  };
}
