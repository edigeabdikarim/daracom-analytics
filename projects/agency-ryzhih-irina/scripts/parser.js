// Парсер дневных листов Агенства Рыжих Ирина -> плоский реестр транзакций.
// Запуск: node parser.js dump.json out.json
// Колонки выходной таблицы:
//   Дата (ISO), День недели, Месяц, Блок, Имя/Описание, Сумма, Канал оплаты, Мастер, Источник

const fs = require('fs');

const NON_MASTER_B = new Set([
  'Мастер','КЕВИН','ТИДЖИ','Елов:','Елов','Активатор','Порошок',
  'Краска','Сумма','Удержание сотрудников:','Смена администратора:',
  'Смена ассистента админа:','ИТОГО','Тотал ЗП мастерам'
]);
const WEEKDAYS = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const MONTHS = ['','янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

function toNum(v) {
  if (v == null) return 0;
  let s = String(v).trim().replace(/\s/g, '').replace(' ','').replace(',', '.');
  if (!s || s === '-') return 0;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDate(dateStr) {
  const s = dateStr.trim();
  const [d, m, yy] = s.split('.');
  const y = yy.length === 2 ? '20' + yy : yy;
  return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
}

function dowFromIso(iso) {
  const [y,m,d] = iso.split('-').map(Number);
  // ISO weekday: 0=Sunday in JS Date, but want 0=Monday
  const jsDow = new Date(Date.UTC(y, m-1, d)).getUTCDay();
  return WEEKDAYS[(jsDow + 6) % 7];
}

function parseDay(dateStr, rows) {
  const iso = normalizeDate(dateStr);
  const [y,m] = iso.split('-').map(Number);
  const dow = dowFromIso(iso);
  const monthLabel = `${y}-${String(m).padStart(2,'0')} ${MONTHS[m]}`;
  const dateKey = dateStr.trim();

  const out = [];
  rows.forEach((row, i) => {
    const rowIdx = i + 1;
    if (rowIdx <= 2) return; // skip header rows
    const r = [];
    for (let j = 0; j < 24; j++) r.push(String((row[j] ?? '')).trim());
    const [A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X] = r;

    // Skip totals row
    if (A === '0' && B === '0' && (toNum(C)+toNum(G)+toNum(R)+toNum(T)+toNum(V)) > 1000) return;

    const master = (B && !NON_MASTER_B.has(B)) ? B : '';

    // Master: revenue (C)
    if (master && toNum(C) > 0) out.push([iso, dow, monthLabel, 'Выручка мастера', master, toNum(C), '', master, `${dateKey}!C${rowIdx}`]);
    // Master: care supplies (D)
    if (master && toNum(D) > 0) out.push([iso, dow, monthLabel, 'Расходник уходовый', master, toNum(D), '', master, `${dateKey}!D${rowIdx}`]);
    // Service list (F+G)
    if (F && toNum(G) > 0 && !NON_MASTER_B.has(F)) out.push([iso, dow, monthLabel, 'Услуга (список)', F, toNum(G), '', '', `${dateKey}!F${rowIdx}`]);
    // Retail (H+I)
    if (H && toNum(I) > 0) out.push([iso, dow, monthLabel, 'Ретейл (продукция)', H, toNum(I), J || '', '', `${dateKey}!H${rowIdx}`]);
    // Expense (L+M cash, L+N noncash)
    if (L) {
      if (toNum(M) > 0) out.push([iso, dow, monthLabel, 'Закуп/расход', L, toNum(M), 'наличные', '', `${dateKey}!L${rowIdx}`]);
      if (toNum(N) > 0) out.push([iso, dow, monthLabel, 'Закуп/расход', L, toNum(N), 'безнал', '', `${dateKey}!L${rowIdx}`]);
    }
    // Discount (O+P)
    if (O && toNum(P) > 0 && O !== 'скидки клиентам и кэшбэк') out.push([iso, dow, monthLabel, 'Скидка/кэшбэк', O, toNum(P), '', '', `${dateKey}!O${rowIdx}`]);
    // Terminal (Q+R)
    if (Q && toNum(R) > 0) out.push([iso, dow, monthLabel, 'Поступление', Q, toNum(R), 'терминал', '', `${dateKey}!Q${rowIdx}`]);
    // QR Ирина (S+T)
    if (S && toNum(T) > 0) out.push([iso, dow, monthLabel, 'Поступление', S, toNum(T), 'QR Ирина', '', `${dateKey}!S${rowIdx}`]);
    // Cash (U+V)
    if (U && toNum(V) > 0) out.push([iso, dow, monthLabel, 'Поступление', U, toNum(V), 'наличные', '', `${dateKey}!U${rowIdx}`]);
  });
  return out;
}

function parseDump(dump) {
  const all = [];
  for (const [k, rows] of Object.entries(dump)) {
    all.push(...parseDay(k, rows));
  }
  all.sort((a, b) => a[0].localeCompare(b[0]) || a[8].localeCompare(b[8]));
  return all;
}

if (require.main === module) {
  const inFn = process.argv[2] || 'dump.json';
  const outFn = process.argv[3] || 'out.json';
  const dump = JSON.parse(fs.readFileSync(inFn, 'utf8'));
  const rows = parseDump(dump);
  fs.writeFileSync(outFn, JSON.stringify(rows, null, 2), 'utf8');
  console.log(`Parsed ${rows.length} rows from ${Object.keys(dump).length} days -> ${outFn}`);

  const byDay = {};
  for (const r of rows) {
    const d = r[0];
    byDay[d] = byDay[d] || { in: 0, master: 0, expense: 0, retail: 0, discount: 0 };
    if (r[3] === 'Поступление') byDay[d].in += r[5];
    else if (r[3] === 'Выручка мастера') byDay[d].master += r[5];
    else if (r[3] === 'Закуп/расход') byDay[d].expense += r[5];
    else if (r[3] === 'Ретейл (продукция)') byDay[d].retail += r[5];
    else if (r[3] === 'Скидка/кэшбэк') byDay[d].discount += r[5];
  }
  console.log('\nКонтрольные суммы:');
  console.log('Дата        Поступления   Выр.мастеров   Расходы   Ретейл   Скидки');
  for (const d of Object.keys(byDay).sort()) {
    const x = byDay[d];
    console.log(`${d}  ${String(x.in).padStart(10)}  ${String(x.master).padStart(10)}  ${String(x.expense).padStart(8)}  ${String(x.retail).padStart(6)}  ${String(x.discount).padStart(6)}`);
  }
}

module.exports = { parseDump, parseDay };
