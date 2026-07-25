// Одноразовая выгрузка снимков данных для тестов.
// Запуск: node tools/make_fixtures.js <код доступа>
// Оставляет только июнь и июль 2026 — этого хватает для всех проверок.
const fs = require('fs');
const path = require('path');

const EMPL_URL = "https://script.google.com/macros/s/AKfycbyBFWHYkgFWineuAq4_4Ek6e6r948QuqxZb2_63Gdc-1iWmOGMJQJtCfBD5FuyP2xdo/exec";
const STAFF_URL = "https://script.google.com/macros/s/AKfycbx8gTv-eyFMqJNsoM2Es2uj9NCFv_8cwo26Evcrlib8j1ESEhwIp2ZDPN6KJ-YCAIQY/exec";
const CODE = process.argv[2];
const KEEP = [[2026, 6], [2026, 7]];

if (!CODE) { console.error('Укажи код доступа: node tools/make_fixtures.js <код>'); process.exit(1); }

async function pull(url) {
  const r = await fetch(url, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ entity: "raw", accessCode: CODE }),
  });
  const j = JSON.parse(await r.text());
  if (!j || j.ok !== true) throw new Error('Выгрузка не удалась: ' + JSON.stringify(j).slice(0, 200));
  return j.rows || [];
}

function keep(rows) {
  return rows.filter(r => KEEP.some(([y, m]) => Number(r.year) === y && Number(r.monthNum) === m));
}

(async () => {
  const dir = path.join(__dirname, '..', 'test', 'fixtures');
  fs.mkdirSync(dir, { recursive: true });

  const empl = keep(await pull(EMPL_URL));
  const staff = keep(await pull(STAFF_URL));

  fs.writeFileSync(path.join(dir, 'empl_raw.json'), JSON.stringify(empl));
  fs.writeFileSync(path.join(dir, 'staff_raw.json'), JSON.stringify(staff));
  console.log('empl_raw.json:', empl.length, 'строк');
  console.log('staff_raw.json:', staff.length, 'строк');
})();
