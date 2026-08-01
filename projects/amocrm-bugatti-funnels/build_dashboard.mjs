// Сборка dashboard_v7.html: вшивает engine.js и data.json в dashboard_template.html.
// Запуск: node build_dashboard.mjs
import fs from 'fs';
const dir = new URL('.', import.meta.url);
const tpl = fs.readFileSync(new URL('dashboard_template.html', dir), 'utf8');
const engine = fs.readFileSync(new URL('engine.js', dir), 'utf8');
const data = fs.readFileSync(new URL('data.json', dir), 'utf8').trim();

// '</' внутри вшиваемого кода/JSON закрыл бы <script> — экранируем (\/ в JS-строке = /)
const safe = s => s.replace(/<\//g, '<\\/');

let out = tpl.replace('/*__ENGINE__*/', () => safe(engine));
out = out.replace('/*__DATA__*/null', () => safe(data));
if (/\/\*__(ENGINE|DATA)__\*\//.test(out)) throw new Error('плейсхолдер не заменён');

const target = new URL('dashboard_v7.html', dir);
fs.writeFileSync(target, out);
console.log(`dashboard_v7.html: ${(out.length / 1048576).toFixed(2)} МБ (сделок: ${JSON.parse(data).leads.length})`);
