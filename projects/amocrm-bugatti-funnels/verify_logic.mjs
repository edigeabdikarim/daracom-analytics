// Регресс-тест движка: в совместимом режиме (границы UTC, как собирался макет)
// цифры движка должны воспроизводить эталонные цифры dashboard_mockup_6.html
// на старом слепке data_2026-06-15.json. Допуски — только там, где сам макет
// содержит артефакты смешанных таймзон (DASHBOARD_LOGIC §10).
// Запуск: node verify_logic.mjs [путь-к-макету]
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { createEngine } = require('./engine.js');

const MOCK_PATH = process.argv[2] || 'C:/Users/Asus/Downloads/dashboard_mockup_6.html';
const html = fs.readFileSync(MOCK_PATH, 'utf8');
const M = JSON.parse(html.match(/const DATA = (\{.*?\});\r?\n/s)[1]);
const MSRC = JSON.parse(html.match(/const SOURCES=(\{.*?\});\r?\n/s)[1]);
const D = JSON.parse(fs.readFileSync(new URL('./data_2026-06-15.json', import.meta.url), 'utf8'));

// совместимый режим: периоды в UTC, окно заморозки — полночь Алматы (как в макете)
const E = createEngine(D, { tzOffsetSec: 0 });

const u = (y, m, d) => Date.UTC(y, m - 1, d) / 1000;
const PERIODS = {
  '2026-03': [u(2026, 3, 1), u(2026, 4, 1) - 1], '2026-04': [u(2026, 4, 1), u(2026, 5, 1) - 1],
  '2026-05': [u(2026, 5, 1), u(2026, 6, 1) - 1], '2026-06': [u(2026, 6, 1), D.generated],
  'all': [u(2026, 3, 1), D.generated],
};

let fails = 0, warns = 0, checks = 0;
const fail = msg => { fails++; console.log('  FAIL ' + msg); };
const warn = msg => { warns++; console.log('  warn ' + msg); };
const eq = (name, mock, calc) => {
  checks++;
  if (JSON.stringify(mock) !== JSON.stringify(calc)) fail(`${name}: макет=${JSON.stringify(mock)} движок=${JSON.stringify(calc)}`);
};
const near = (name, mock, calc, tol, soft) => {
  checks++;
  if (Math.abs((mock || 0) - (calc || 0)) > tol)
    (soft ? warn : fail)(`${name}: макет=${mock} движок=${calc} (допуск ±${tol})`);
};
const sortObj = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v > 0 || Array.isArray(v)).sort());

for (const [key, [A, B]] of Object.entries(PERIODS)) {
  console.log(`--- ${key} ---`);
  const m = M.periods[key];
  const c = E.metrics(A, B);
  eq('obr', m.obr, c.obr);
  eq('new_total', m.new_total, c.newTotal);
  eq('new_by_ch', sortObj(m.new_by_ch), sortObj(c.newByCh));
  eq('ret_total', m.ret_total, c.retTotal);
  eq('ret', sortObj(m.ret), sortObj(c.ret));
  for (const rt of Object.keys(c.retCh))
    eq(`ret_ch[${rt}]`, sortObj(m.ret_ch[rt]), sortObj(c.retCh[rt]));
  eq('won', m.won, c.won);
  eq('won_new/ret', [m.won_new, m.won_ret], [c.wonNew, c.wonRet]);
  eq('won_sum', m.won_sum, c.wonSum);
  eq('won_pricecnt', m.won_pricecnt, c.wonPriceCnt);
  eq('won_ch_nr', sortObj(m.won_ch_nr), sortObj(c.wonChNR));
  eq('realR', sortObj(m.realR), sortObj(Object.fromEntries(Object.entries(c.realR).filter(([, v]) => v > 0))));
  eq('off', m.off, c.off);
  eq('off_ch_nr', sortObj(m.off_ch_nr), sortObj(c.offChNR));
  // закрытия: допуск ±3 (артефакт зазора таймзон в самом макете)
  const cl = E.closures(A, B);
  near('lost', m.lost, cl.total, 3);
  near('auto', m.auto, cl.auto, 3);
  const reasons = {};
  for (const b of [cl.wait, cl.entry, cl.other])
    for (const [k, v] of Object.entries(b.reasons)) reasons[k] = (reasons[k] || 0) + v;
  for (const k of new Set([...Object.keys(reasons), ...Object.keys(m.closeR)]))
    near(`closeR[${k}]`, m.closeR[k] || 0, reasons[k] || 0, 3);
  // когортная воронка — точно
  const f = E.funnel(A, B);
  for (const st of m.funnel) {
    const cs = f.steps.find(s => s.key === st.key);
    eq(`funnel[${st.key}]`, [st.total, st.new, st.rep], [cs.total, cs.nw, cs.rp]);
    eq(`funnel[${st.key}].ch`, sortObj(st.ch_nr), sortObj(cs.chNR));
  }
  eq('off_cohort', m.off_cohort.total, f.offCohort.total);
  // источники: сам макет собран с границами Алматы → мягкий допуск
  const s = E.sources(A, B);
  near('src.filled', MSRC[key].filled, s.filled, 8, true);
  near('src.empty', MSRC[key].empty, s.empty, 20, true);
}

// динамика: серии — точно; snapStart — допуск 2 (зазор таймзон макета)
console.log('--- динамика ---');
const dyn = E.dynamics();
eq('dates', M.dynamics.dates, dyn.dates);
let serBad = 0;
for (const sid of M.dynStages) {
  const a = M.dynamics.series[sid], b = dyn.series[sid];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) serBad++;
}
checks++;
if (serBad) fail(`динамика: ${serBad} несовпадающих точек`); else console.log(`  серии: все ${M.dynStages.length * M.dynamics.dates.length} точек совпали`);
for (const k of new Set([...Object.keys(M.dynamics.snapStart), ...Object.keys(dyn.snapStart).map(String)]))
  near(`snapStart[${k}]`, M.dynamics.snapStart[k] || 0, dyn.snapStart[k] || 0, 2);
for (const k of new Set([...Object.keys(M.dynamics.snapEnd), ...Object.keys(dyn.snapEnd).map(String)]))
  eq(`snapEnd[${k}]`, M.dynamics.snapEnd[k] || 0, dyn.snapEnd[k] || 0);

// ---- внутренняя согласованность новых блоков на СВЕЖИХ данных (Алматы) ----
console.log('--- новые блоки (свежие данные, внутренняя согласованность) ---');
const DF = JSON.parse(fs.readFileSync(new URL('./data.json', import.meta.url), 'utf8'));
const EF = createEngine(DF);
const per = EF.listPeriods();
const all = per.find(p => p.key === 'all');
const mm = EF.metrics(all.A, all.B);
const cl2 = EF.closures(all.A, all.B);
checks++;
if (cl2.wait.count + cl2.entry.count + cl2.other.count !== cl2.total) fail('closures: сумма корзин ≠ total');
// правило стартового долга (DASHBOARD_LOGIC §5) обязано работать и в живом режиме
// (Алматы): мартовская чистка робота (~970-1009 закрытий старых молчунов) должна
// уходить в стартовый остаток, а не в потери периода
checks++;
if (cl2.frozenSkipped < 900) fail(`стартовый долг: спрятано ${cl2.frozenSkipped} закрытий (ожидалось ≥900 — мартовская чистка)`);
const sil = EF.silencers(all.A, all.B);
checks++;
if (sil.revived + sil.closedRobot + sil.closedManager + sil.waiting !== sil.entered) fail('silencers: сумма исходов ≠ entered');
const conv = EF.conversion(all.A, all.B);
const fun = EF.funnel(all.A, all.B);
checks++;
if (conv.total.won !== fun.steps.find(s => s.key === 'won').total) fail('conversion.won ≠ funnel.won');
checks++;
if (conv.total.n !== fun.cohortSize) fail('conversion.n ≠ размер когорты');
const df = EF.dailyFlow(all.A, all.B);
const dfSum = df.reduce((a, d) => a + d.total, 0);
checks++;
if (dfSum !== mm.obr) fail(`dailyFlow: сумма ${dfSum} ≠ обращениям ${mm.obr}`);
checks++;
if (mm.retWho.silent + mm.retWho.refused !== mm.ret['с закрытых']) fail('retWho: молчун+отказник ≠ «с закрытых»');
checks++;
if (mm.retWho.buyer !== mm.ret['с реализовано']) fail('retWho: покупатели ≠ «с реализовано»');
console.log(`  свежие данные, весь период: обращений ${mm.obr}, продаж ${mm.won}, закрытий ${cl2.total} (отсев ${cl2.entry.count} / дожим ${cl2.wait.count} / прочие ${cl2.other.count})`);
console.log(`  молчуны: ушло ${sil.entered} → ожило ${sil.revived}, робот ${sil.closedRobot}, менеджер ${sil.closedManager}, ждут ${sil.waiting}`);

console.log(`\n${fails ? 'ПРОВАЛ' : 'ОК'}: проверок ${checks}, ошибок ${fails}, предупреждений ${warns}`);
process.exit(fails ? 1 : 0);
