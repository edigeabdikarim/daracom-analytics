# Раздел «E-commerce» (Bugatti Analytics) — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить в дашборд отдельный раздел «🛒 E-commerce»: при выборе года/месяца — онлайн-продажи по магазинам (сумма, доля, чеки, разбивка 100/50) с детализацией по датам при клике на магазин.

**Architecture:** Один файл `projects/bugatti-analytics/index.html` (vanilla JS, без сборки). Новый раздел переиспользует уже загружаемую выгрузку «Показателей» (`STAFF_RAW`, `STAFF_PLANS`, поле `ecom`). Чистая функция `buildEcomReport(y,m)` считает модель данных; `renderEcom()` рисует. Серверных правок не требуется (GAS уже отдаёт `ecom`).

**Tech Stack:** HTML/CSS/vanilla JS в одном файле. Тесты — node-harness, который извлекает функцию из HTML и прогоняет на реальных данных июня 2026 (фикстуры в scratchpad).

## Global Constraints

- Единственный изменяемый файл: `projects/bugatti-analytics/index.html`. Не создавать новых файлов в проекте.
- Следовать существующим паттернам разделов (`staff`/`empl`): `navigateTo`, `build*Sel`, `render*`, карточка `go*`, страница `page*`, кнопка `*Back`, `*RefreshBtn`.
- Переиспользовать существующие хелперы: `money()`, `pctT()`, `intF()`, `kpi()`, `esc()`, `monthNameRu()`, `norm()`, `r2()`, `$()`. Не дублировать.
- Деньги — `money()`, проценты — `pctT()` (формат «1,95%»), целые — `intF()`.
- Сумма онлайн = онлайн-часть: `ecom=100 → salesAmount`, `ecom=50 → salesAmount/2`.
- Доля по магазину = онлайн ÷ план магазина; в Итого/KPI = онлайн ÷ чистые продажи сети (продажи − возвраты, без сертификатов).
- Раздел виден только ролям, видящим все магазины (`leader`, `rop`), не `store`.
- Спецификация: `docs/superpowers/specs/2026-06-27-bugatti-ecommerce-section-design.md`.

## Фикстуры для тестов (один раз перед Task 1)

Сохранить реальные данные (используя действующий код Руководителя из листа «Access» таблицы продаж — НЕ хардкодить код в коммитах):

```powershell
$U="https://script.google.com/macros/s/AKfycbx8gTv-eyFMqJNsoM2Es2uj9NCFv_8cwo26Evcrlib8j1ESEhwIp2ZDPN6KJ-YCAIQY/exec"
$dir="<scratchpad>"   # путь из system-reminder
$rRaw=Invoke-RestMethod -Uri $U -Method Post -ContentType "text/plain;charset=utf-8" -Body ('{"entity":"raw","accessCode":"<КОД_РУКОВОДИТЕЛЯ>","loginName":"Manager"}') -TimeoutSec 90
$rRaw.rows | ConvertTo-Json -Depth 5 -Compress | Out-File "$dir/staff_live.json" -Encoding utf8
$rPl=Invoke-RestMethod -Uri $U -Method Post -ContentType "text/plain;charset=utf-8" -Body ('{"entity":"plans","accessCode":"<КОД_РУКОВОДИТЕЛЯ>","loginName":"Manager"}') -TimeoutSec 90
$rPl.rows | ConvertTo-Json -Depth 5 -Compress | Out-File "$dir/staff_plans.json" -Encoding utf8
```

Эталонные числа июня 2026 (для ассертов): Аутлет онлайн 546 500 / 100%=530 500 / 50%=16 000 / чеков 13 / план 28 000 000; Above&Beyond 267 400 / 1 чек / план 20 000 000; Есентай 192 000 / 1 чек / план 50 000 000; Итого онлайн 1 005 900 / 100%=989 900 / 50%=16 000 / чеков 15; чистые продажи сети 229 496 329 → доля 0,44%. Детализация Аутлета: 3 даты, 2026-06-24 онлайн 424 500 / 11 чеков, 2026-06-19 онлайн 16 000 / 1 чек, 2026-06-02 онлайн 106 000 / 1 чек.

## Файловая структура изменений (всё в `index.html`)

| Регион | Что | Прибл. якорь |
|---|---|---|
| `<style>` `.homeGrid5` | сетка под 6 карточек | строки 208-209 |
| `pageHome` грид | 6-я карточка `goEcom` | после строки 230 |
| новый блок `pageEcom` | разметка раздела | после `pageEmpl` (≈ строка 309) |
| `<script>` ROLE_CONFIG | `+ "ecom"` для leader/rop | строки 357-358 |
| `pageToReportKey` | `ecom:"ecom"` | строка 469 |
| `applyRoleUI` | видимость `goEcom` | после строки 1183 |
| `navigateTo` | `pageEcom` в список + блок `if(p==="ecom")` | строки 480, 487 |
| init-обработчики | клик карточки, back, селекторы, refresh | строки 399-402, 406, 418, 457-461 |
| новые функции | `ecomOnline`, `ecomDateLabel`, `buildEcomReport`, `renderEcom`, `ecomStoreRowsHtml`, `toggleEcomStore`, `buildEcomSel` | рядом с `buildStaffReport` (≈ 786) и `buildStaffSel` (≈ 559) |

---

### Task 1: Чистая функция `buildEcomReport(y,m)` + хелперы

**Files:**
- Modify: `projects/bugatti-analytics/index.html` (добавить функции перед `// ====== STAFF REPORT ======`, ≈ строка 786)
- Test: `<scratchpad>/ecom-harness.js` (временный, не коммитится)

**Interfaces:**
- Consumes: глобальные `STAFF_RAW`, `STAFF_PLANS`, хелперы `norm`, `r2`.
- Produces:
  - `ecomOnline(r) -> number` — онлайн-часть строки.
  - `buildEcomReport(y,m) -> { kpi:{online,shareNet,checks,storeCount}, rows:[{store,online,full100,half50,checks,plan,sharePlan,detail:[{dateKey,dateLabel,online,checks,items:[{check,online,full,cats,sellers,flags:[]}]}]}], totals:{online,shareNet,checks,full100,half50}, netSales }`
  - `sharePlan` и `shareNet` — доли (0..1) или `null`.

- [ ] **Step 1: Написать падающий тест-harness**

Создать `<scratchpad>/ecom-harness.js`:

```js
const fs=require('fs');
const SP=__dirname;
const html=fs.readFileSync('C:/Users/Asus/Desktop/ClaudeSheets/projects/bugatti-analytics/index.html','utf8');
function extractFn(name){const s=html.indexOf('function '+name+'(');if(s<0)throw new Error('not found: '+name);let d=0;for(let j=html.indexOf('{',s);j<html.length;j++){const c=html[j];if(c==='{')d++;else if(c==='}'){d--;if(d===0)return html.slice(s,j+1);}}throw new Error('no end: '+name);}
const src=['ecomOnline','ecomDateLabel','norm','r2','buildEcomReport'].map(extractFn).join('\n');
const raw=JSON.parse(fs.readFileSync(SP+'/staff_live.json','utf8').replace(/^﻿/,''));
const plans=JSON.parse(fs.readFileSync(SP+'/staff_plans.json','utf8').replace(/^﻿/,''));
const run=new Function('STAFF_RAW','STAFF_PLANS',src+'\n return buildEcomReport(2026,6);');
const rep=run(raw,plans);
let ok=true;function eq(name,got,exp){const pass=Math.abs(got-exp)<0.5;if(!pass)ok=false;console.log((pass?'OK  ':'FAIL')+' '+name+': '+got+(pass?'':' (ожидалось '+exp+')'));}
eq('rows.length',rep.rows.length,3);
const a=rep.rows[0];console.log('row0.store',a.store);
eq('Аутлет.online',a.online,546500);eq('Аутлет.full100',a.full100,530500);eq('Аутлет.half50',a.half50,16000);eq('Аутлет.checks',a.checks,13);
eq('Аутлет.sharePlan%',Math.round(a.sharePlan*10000)/100,1.95);
eq('totals.online',rep.totals.online,1005900);eq('totals.full100',rep.totals.full100,989900);eq('totals.checks',rep.totals.checks,15);
eq('netSales',rep.netSales,229496329);eq('kpi.shareNet%',Math.round(rep.kpi.shareNet*10000)/100,0.44);
const d=a.detail;eq('Аутлет.detail.length',d.length,3);console.log('detail[0].dateKey',d[0].dateKey);
eq('detail[0].online',d[0].online,424500);eq('detail[0].checks',d[0].checks,11);
eq('detail[2].online',d[2].online,106000);
console.log(ok?'\nALL PASS':'\nHAS FAILURES');process.exit(ok?0:1);
```

- [ ] **Step 2: Запустить — убедиться, что падает**

Run: `node "<scratchpad>/ecom-harness.js"`
Expected: ошибка `not found: ecomOnline` (функции ещё нет).

- [ ] **Step 3: Реализовать функции в index.html**

Вставить перед строкой `// ====== STAFF REPORT ======`:

```js
// ====== E-COMMERCE REPORT ======
function ecomOnline(r){var a=Number(r.salesAmount)||0,e=Number(r.ecom);return e===100?a:e===50?a/2:0;}
function ecomDateLabel(dk){var p=String(dk||"").split("-");return p.length===3?(p[2]+"."+p[1]+"."+p[0]):String(dk||"");}
function buildEcomReport(y,m){
  y=Number(y);m=Number(m);
  var monthRows=STAFF_RAW.filter(function(r){return Number(r.year)===y&&Number(r.monthNum)===m&&norm(r.parent)!=="сертификат"});
  var netSales=0;
  monthRows.forEach(function(r){var a=Number(r.salesAmount)||0;if(r.operation==="Продажа")netSales+=a;else if(r.operation==="Возврат")netSales-=Math.abs(a)});
  var ecomRows=monthRows.filter(function(r){return r.operation==="Продажа"&&Number(r.ecom)!==0});
  var stores={};
  ecomRows.forEach(function(r){
    var k=norm(r.shortStore);
    if(!stores[k])stores[k]={store:r.shortStore,online:0,full100:0,half50:0,checks:new Set(),byCheck:{}};
    var s=stores[k],a=Number(r.salesAmount)||0,e=Number(r.ecom),o=ecomOnline(r);
    s.online+=o;if(e===100)s.full100+=a;else if(e===50)s.half50+=a/2;
    if(r.checkNumber)s.checks.add(r.checkNumber);
    var ck=r.dateKey+"|"+r.checkNumber;
    if(!s.byCheck[ck])s.byCheck[ck]={dateKey:r.dateKey,check:r.checkNumber,online:0,full:0,cats:{},sellers:{},flags:{}};
    var c=s.byCheck[ck];c.online+=o;c.full+=a;if(r.parent)c.cats[r.parent]=1;if(r.seller)c.sellers[r.seller]=1;if(e)c.flags[e]=1;
  });
  function planFor(name){var p=STAFF_PLANS.find(function(p){return Number(p.year)===y&&Number(p.monthNum)===m&&(norm(p.shortStore)===norm(name)||norm(p.store)===norm(name))});return p?Number(p.planMonth||0):0;}
  var rows=Object.keys(stores).map(function(k){
    var s=stores[k],plan=planFor(s.store),byDate={};
    Object.keys(s.byCheck).forEach(function(ck){var c=s.byCheck[ck];if(!byDate[c.dateKey])byDate[c.dateKey]={online:0,checks:0,items:[]};var d=byDate[c.dateKey];d.online+=c.online;d.checks++;d.items.push({check:c.check,online:r2(c.online),full:r2(c.full),cats:Object.keys(c.cats).join(" + "),sellers:Object.keys(c.sellers).join(", "),flags:Object.keys(c.flags).map(Number).sort(function(a,b){return b-a})})});
    var detail=Object.keys(byDate).sort(function(a,b){return b.localeCompare(a)}).map(function(dk){var d=byDate[dk];return{dateKey:dk,dateLabel:ecomDateLabel(dk),online:r2(d.online),checks:d.checks,items:d.items}});
    return{store:s.store,online:r2(s.online),full100:r2(s.full100),half50:r2(s.half50),checks:s.checks.size,plan:plan,sharePlan:plan>0?s.online/plan:null,detail:detail};
  }).filter(function(r){return r.online>0}).sort(function(a,b){return b.online-a.online});
  var allChecks=new Set();ecomRows.forEach(function(r){if(r.checkNumber)allChecks.add(r.checkNumber)});
  var totalOnline=rows.reduce(function(s,r){return s+r.online},0);
  return{
    kpi:{online:r2(totalOnline),shareNet:netSales>0?totalOnline/netSales:null,checks:allChecks.size,storeCount:rows.length},
    rows:rows,
    totals:{online:r2(totalOnline),shareNet:netSales>0?totalOnline/netSales:null,checks:allChecks.size,full100:r2(rows.reduce(function(s,r){return s+r.full100},0)),half50:r2(rows.reduce(function(s,r){return s+r.half50},0))},
    netSales:r2(netSales)
  };
}
```

- [ ] **Step 4: Запустить тест — должен пройти**

Run: `node "<scratchpad>/ecom-harness.js"`
Expected: все строки `OK …`, в конце `ALL PASS`, код выхода 0.

- [ ] **Step 5: Коммит**

```bash
cd "C:/Users/Asus/Desktop/ClaudeSheets"
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): расчёт buildEcomReport (онлайн-продажи по магазинам)"
```

---

### Task 2: HTML/CSS-каркас раздела + роль-гейтинг

**Files:**
- Modify: `projects/bugatti-analytics/index.html` (CSS строки 208-209; карточка после 230; блок `pageEcom`; ROLE_CONFIG 357-358; `pageToReportKey` 469; `applyRoleUI` после 1183)

**Interfaces:**
- Produces: DOM-элементы `goEcom`, `pageEcom`, `ecomYearSel`, `ecomMonthSel`, `ecomRefreshBtn`, `ecomBack`, `ecomKpi`, `ecomBody`, `ecomEmpty`; роль `ecom` в конфиге.

- [ ] **Step 1: Сетка под 6 карточек**

Заменить строки 208-209 (правило для 5-й карточки и медиа) на универсальное (карточки равной ширины, перенос):

```css
    .homeGrid5{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
    @media(max-width:900px){.wrap{padding:16px}.homeGrid,.homeGrid5{grid-template-columns:1fr}.grid{grid-template-columns:repeat(2,1fr)}.top{flex-direction:column;align-items:flex-start}h1{font-size:22px}.tabs{padding:8px 16px 12px}}
```

(Удаляется правило `.homeGrid5 .homeCard:nth-child(5){grid-column:1/-1}` — теперь карточек 6, спец-растяжка не нужна.)

- [ ] **Step 2: Добавить 6-ю карточку на главную**

После строки 230 (карточка `goEmpl`), внутри `<div class="homeGrid5">`, добавить:

```html
      <div class="homeCard" style="--c:#f59e0b" id="goEcom"><span class="icon">🛒</span><div class="cardTitle">E-commerce</div><div class="cardDesc">Онлайн-продажи по магазинам: сумма, доля, чеки</div><div class="cardStatus"><div class="statusLine"><span class="statusDot" id="ecomStatusDot"></span><span id="ecomStatusText">Не загружено</span></div><div class="statusDetail" id="ecomStatusDetail"></div></div></div>
```

- [ ] **Step 3: Добавить блок страницы `pageEcom`**

После закрывающего `</div>` блока `pageEmpl` (≈ строка 309) добавить:

```html
  <!-- E-COMMERCE -->
  <div class="page" id="pageEcom">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px"><button class="backBtn" id="ecomBack" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>Назад</button></div>
    <div class="controls"><select id="ecomYearSel" class="sel"></select><select id="ecomMonthSel" class="sel"></select><button class="btn accent-orange" id="ecomRefreshBtn">Обновить</button></div>
    <div class="kpiRow" id="ecomKpi"></div>
    <div class="card" style="margin-top:16px">
      <table class="tbl"><thead><tr><th>Магазин</th><th class="right">Сумма онлайн</th><th class="right">Доля от плана</th><th class="right">Чеков</th><th class="right">в т.ч. 100%</th><th class="right">в т.ч. 50%</th></tr></thead><tbody id="ecomBody"></tbody></table>
      <p class="muted" style="font-size:12px;margin-top:8px">Доля по магазину = онлайн ÷ план магазина за месяц. Итого = онлайн ÷ чистые продажи сети (продажи − возвраты, без сертификатов).</p>
    </div>
    <div id="ecomEmpty" class="muted" style="display:none;padding:24px;text-align:center">За выбранный месяц онлайн-продаж нет.</div>
  </div>
```

(Классы `controls`, `kpiRow`, `card`, `tbl`, `btn accent-orange`, `backBtn`, `sel`, `muted`, `right` уже используются другими разделами — взять как есть.)

- [ ] **Step 4: Роль-гейтинг данных**

Строка 357 — в `leader.reports` добавить `"ecom"`:
```js
  leader:{reports:["sales","staff","finance","marketing","empl","ecom"],allStores:true,salesMonthly:true,emplRank:true},
```
Строка 358 — в `rop.reports` добавить `"ecom"`:
```js
  rop:{reports:["sales","staff","empl","ecom"],allStores:true,salesMonthly:true,emplRank:true},
```
(`store` — НЕ трогаем: магазинный пользователь раздел не видит.)

Строка 469 — добавить маппинг `ecom`:
```js
function pageToReportKey(p){return({sales:"sales",staff:"staff",finance:"finance",marketing:"marketing",empl:"empl",ecom:"ecom"})[p]||""}
```

После строки 1183 (в `applyRoleUI`) добавить:
```js
  if($("goEcom"))$("goEcom").style.display=canAccessReport("ecom")?"":"none";
```

- [ ] **Step 5: Проверка синтаксиса**

Run:
```bash
cd "C:/Users/Asus/Desktop/ClaudeSheets"
node -e "const fs=require('fs'),vm=require('vm');const h=fs.readFileSync('projects/bugatti-analytics/index.html','utf8');const m=h.match(/<script[^>]*>([\s\S]*?)<\/script>/);new vm.Script(m[1]);console.log('SYNTAX OK')"
```
Expected: `SYNTAX OK`.

- [ ] **Step 6: Коммит**

```bash
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): каркас раздела (карточка, страница, роль-гейтинг)"
```

---

### Task 3: `renderEcom()` — KPI + таблица по магазинам + Итого

**Files:**
- Modify: `projects/bugatti-analytics/index.html` (добавить `renderEcom`, `ecomStoreRowsHtml` рядом с `renderStaff`, ≈ строка 681)

**Interfaces:**
- Consumes: `buildEcomReport`, `$`, `money`, `pctT`, `intF`, `kpi`, `esc`, `monthNameRu`.
- Produces: `renderEcom()` (читает `ecomYearSel`/`ecomMonthSel`, пишет в `ecomKpi`/`ecomBody`/`subtitle`/`ecomEmpty`); `ecomStoreRowsHtml(rep) -> string`.

- [ ] **Step 1: Реализовать рендер**

Добавить после функции `renderStaff(){…}` (≈ строка 681):

```js
function ecomStoreRowsHtml(rep){
  var out=rep.rows.map(function(r,i){
    return '<tr class="ecom-store" data-i="'+i+'"><td><strong>'+esc(r.store)+'</strong></td>'
      +'<td class="right"><strong>'+money(r.online)+'</strong></td>'
      +'<td class="right">'+(r.sharePlan!=null?pctT(r.sharePlan):"—")+'</td>'
      +'<td class="right">'+intF(r.checks)+'</td>'
      +'<td class="right">'+money(r.full100)+'</td>'
      +'<td class="right">'+(r.half50>0?money(r.half50):"—")+'</td></tr>';
  }).join("");
  out+='<tr class="total-row"><td><strong>Итого</strong></td>'
    +'<td class="right"><strong>'+money(rep.totals.online)+'</strong></td>'
    +'<td class="right"><strong>'+(rep.totals.shareNet!=null?pctT(rep.totals.shareNet):"—")+'</strong></td>'
    +'<td class="right"><strong>'+intF(rep.totals.checks)+'</strong></td>'
    +'<td class="right"><strong>'+money(rep.totals.full100)+'</strong></td>'
    +'<td class="right"><strong>'+(rep.totals.half50>0?money(rep.totals.half50):"—")+'</strong></td></tr>';
  return out;
}
function renderEcom(){
  var y=Number($("ecomYearSel").value||0),m=Number($("ecomMonthSel").value||0);
  if(!y||!m){$("subtitle").innerHTML='<span class="muted">Выбери период</span>';$("ecomKpi").innerHTML="";$("ecomBody").innerHTML="";$("ecomEmpty").style.display="none";return}
  var rep=buildEcomReport(y,m);
  $("subtitle").innerHTML='<span class="muted">Период:</span> <strong>'+esc(monthNameRu(m))+' '+y+'</strong>';
  $("ecomKpi").innerHTML=[
    kpi("Сумма онлайн",money(rep.kpi.online),""),
    kpi("Доля от чистых продаж",rep.kpi.shareNet!=null?pctT(rep.kpi.shareNet):"—",""),
    kpi("Чеков",intF(rep.kpi.checks),""),
    kpi("Магазинов с онлайном",intF(rep.kpi.storeCount),"")
  ].join("");
  if(!rep.rows.length){$("ecomBody").innerHTML="";$("ecomEmpty").style.display="";return}
  $("ecomEmpty").style.display="none";
  $("ecomBody").innerHTML=ecomStoreRowsHtml(rep);
  $("pageEcom")._rep=rep; // сохранить для детализации (Task 4)
}
```

- [ ] **Step 2: Проверка синтаксиса**

Run: тот же `node -e … vm.Script` из Task 2 Step 5.
Expected: `SYNTAX OK`.

- [ ] **Step 3: Коммит**

```bash
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): renderEcom (KPI + таблица по магазинам + Итого)"
```

---

### Task 4: Детализация по клику на магазин (раскрытие по датам)

**Files:**
- Modify: `projects/bugatti-analytics/index.html` (CSS детализации в `<style>`; `toggleEcomStore`; делегирование клика в `renderEcom`/init)

**Interfaces:**
- Consumes: `$("pageEcom")._rep` (из `renderEcom`), `money`, `esc`, `intF`.
- Produces: `toggleEcomStore(i, trEl)` — вставляет/удаляет строку детализации после строки магазина.

- [ ] **Step 1: CSS для детализации**

В `<style>` (рядом с `.tbl`) добавить:

```css
    .ecom-store{cursor:pointer}
    .ecom-store:hover{background:rgba(255,255,255,.03)}
    .ecom-detail td{background:rgba(245,158,11,.04);border-left:2px solid #f59e0b}
    .ecom-day{display:flex;justify-content:space-between;font-size:11px;color:var(--muted2);text-transform:uppercase;padding:6px 4px;border-bottom:1px solid var(--stroke)}
    .ecom-item{display:flex;justify-content:space-between;padding:4px;font-size:12.5px}
    .ecom-flag-100{color:#f59e0b}.ecom-flag-50{color:#60a5fa}
```

- [ ] **Step 2: Реализовать раскрытие**

Добавить рядом с `renderEcom`:

```js
function ecomItemHtml(it){
  var flag=it.flags.indexOf(100)>=0&&it.flags.indexOf(50)>=0?'<span class="ecom-flag-100">100%</span>+<span class="ecom-flag-50">50%</span>'
    :it.flags.indexOf(50)>=0?'<span class="ecom-flag-50">50%</span>':'<span class="ecom-flag-100">100%</span>';
  var note=it.flags.indexOf(50)>=0&&it.full!==it.online?' <span class="muted" style="font-weight:400">(чек '+money(it.full)+')</span>':'';
  return '<div class="ecom-item"><span>'+esc(it.check)+' · '+esc(it.cats)+' · <span class="muted">'+esc(it.sellers)+'</span> '+flag+'</span><b>'+money(it.online)+note+'</b></div>';
}
function toggleEcomStore(i,tr){
  var nx=tr.nextElementSibling;
  if(nx&&nx.classList.contains("ecom-detail")){nx.parentNode.removeChild(nx);return}
  var rep=$("pageEcom")._rep;if(!rep||!rep.rows[i])return;
  var r=rep.rows[i];
  var inner=r.detail.map(function(d){
    return '<div class="ecom-day"><span>'+esc(d.dateLabel)+'</span><span>онлайн '+money(d.online)+' · '+intF(d.checks)+' чек(ов)</span></div>'
      +d.items.map(ecomItemHtml).join("");
  }).join("");
  var row=document.createElement("tr");
  row.className="ecom-detail";
  row.innerHTML='<td colspan="6"><div style="padding:4px 0 8px 12px">'+inner+'</div></td>';
  tr.parentNode.insertBefore(row,tr.nextSibling);
}
```

- [ ] **Step 3: Подключить клик (делегирование) — один раз в init**

В блоке инициализации (рядом со строкой 406, где `[$("staffYearSel")…].forEach(onchange=renderStaff)`) добавить делегированный обработчик:

```js
  $("ecomBody").addEventListener("click",function(e){var tr=e.target.closest&&e.target.closest("tr.ecom-store");if(!tr)return;toggleEcomStore(Number(tr.getAttribute("data-i")),tr);});
```

- [ ] **Step 4: Проверка синтаксиса**

Run: `node -e … vm.Script`.
Expected: `SYNTAX OK`.

- [ ] **Step 5: Коммит**

```bash
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): детализация по датам при клике на магазин"
```

---

### Task 5: Привязка раздела (навигация, селекторы, refresh)

**Files:**
- Modify: `projects/bugatti-analytics/index.html` (строки 480, 487, 399-402, 406, 418, 457-461; новая `buildEcomSel` рядом с `buildStaffSel` ≈ 559)

**Interfaces:**
- Consumes: `STAFF_META`, `buildEcomReport`, `renderEcom`, `loadStaff`, `hasStaffMeta`, `MONTHS_RU`/`monthNameRu`.
- Produces: `buildEcomSel(keep)`; маршрут `navigateTo("ecom")`.

- [ ] **Step 1: Регистрация страницы в `navigateTo`**

Строка 480 — добавить `"pageEcom"` в массив сброса active:
```js
  ["pageHome","pageSales","pageStaff","pageFinance","pageMarketing","pageEmpl","pageEcom"].forEach(function(id){$(id).classList.remove("active")});
```
После строки 487 (блок `empl`) добавить блок:
```js
  if(p==="ecom"){$("pageEcom").classList.add("active");$("pageTitle").textContent="E-commerce";if(!hasStaffMeta()){try{await loadStaff(false);buildEcomSel(false)}catch(e){}}else{buildEcomSel(true)}renderEcom();return}
```

- [ ] **Step 2: Клик карточки и кнопка «Назад»**

Строка 401 — после привязки `goEmpl` добавить:
```js
  $("goEcom").onclick=function(){navigateTo("ecom")};
```
Строка 402 — добавить `ecomBack` в цепочку back-кнопок:
```js
  $("salesBack").onclick=$("staffBack").onclick=$("financeBack").onclick=$("mktBack").onclick=$("emplBack").onclick=$("ecomBack").onclick=function(){navigateTo("home")};
```

- [ ] **Step 3: Селекторы и refresh**

Строка 406 — после строки со `staff`-селекторами добавить:
```js
  [$("ecomYearSel"),$("ecomMonthSel")].forEach(function(e){e.onchange=renderEcom});
```
Строка 418 — после `staffRefreshBtn` добавить:
```js
  $("ecomRefreshBtn").onclick=async function(){try{await loadStaff(true);buildEcomSel(true);renderEcom()}catch(e){}};
```
Строки 457-461 (refresh по активной странице) — добавить ветку:
```js
    else if(activePage==="ecom"){await loadStaff(true);buildEcomSel(true);renderEcom()}
```

- [ ] **Step 4: `buildEcomSel(keep)` (год+месяц из STAFF_META)**

Добавить после `buildStaffSel` (≈ строка 580):

```js
function buildEcomSel(keep){
  var ys=(STAFF_META&&STAFF_META.years||[]).slice().map(Number).filter(Boolean).sort(function(a,b){return b-a});
  var ms=(STAFF_META&&STAFF_META.months||[]).slice();
  var py=$("ecomYearSel").value,pm=$("ecomMonthSel").value;
  $("ecomYearSel").innerHTML=ys.map(function(y){return'<option value="'+y+'">'+y+'</option>'}).join("");
  $("ecomMonthSel").innerHTML=ms.map(function(m){return'<option value="'+m.month+'">'+esc(m.monthName||monthNameRu(m.month))+'</option>'}).join("");
  if(keep){if(py)$("ecomYearSel").value=py;if(pm)$("ecomMonthSel").value=pm}
  else{if(ys.length)$("ecomYearSel").value=String(ys[0]);var nm=new Date().getMonth()+1;if(ms.some(function(m){return Number(m.month)===nm}))$("ecomMonthSel").value=String(nm);else if(ms.length)$("ecomMonthSel").value=String(ms[ms.length-1].month)}
}
```

(Структуру `STAFF_META.months` (`[{month,monthName}]`) проверить по `buildStaffSel`; если формат иной — повторить как там.)

- [ ] **Step 5: Проверка синтаксиса**

Run: `node -e … vm.Script`.
Expected: `SYNTAX OK`.

- [ ] **Step 6: Коммит**

```bash
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): навигация, селекторы, refresh раздела"
```

---

### Task 6: Проверка end-to-end и деплой

**Files:**
- Modify: репозиторий `edigeabdikarim/crm-miniapp` (клон в scratchpad), `index.html`

- [ ] **Step 1: Прогнать тест-harness на финальном файле**

Run: `node "<scratchpad>/ecom-harness.js"`
Expected: `ALL PASS` (функция не сломана последующими задачами).

- [ ] **Step 2: Визуальная проверка в браузере**

Открыть `projects/bugatti-analytics/index.html` в браузере, ввести код Руководителя, открыть карточку 🛒 E-commerce. Проверить июнь 2026: KPI «Сумма онлайн 1 005 900 · Доля 0,44% · Чеков 15 · Магазинов 3»; таблица Аутлет/Above&Beyond/Есентай; клик по Аутлету раскрывает 3 даты (24.06 / 19.06 / 02.06).

- [ ] **Step 3: Деплой в живой репозиторий**

```bash
cd "<scratchpad>"
rm -rf crm-miniapp && gh repo clone edigeabdikarim/crm-miniapp
cp "C:/Users/Asus/Desktop/ClaudeSheets/projects/bugatti-analytics/index.html" crm-miniapp/index.html
cd crm-miniapp
git diff --stat   # убедиться: изменён только index.html
git add index.html
git commit -m "feat: раздел E-commerce (онлайн-продажи по магазинам)"
git push origin main
```

- [ ] **Step 4: Подтвердить публикацию**

```powershell
$r=Invoke-WebRequest -Uri ("https://edigeabdikarim.github.io/crm-miniapp/index.html?v="+[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) -UseBasicParsing -TimeoutSec 60
"buildEcomReport на сайте: " + ($r.Content -match 'function buildEcomReport')
```
Expected: `True`.

- [ ] **Step 5: Финальный коммит локальной копии** (если не закоммичена в основном репо)

```bash
cd "C:/Users/Asus/Desktop/ClaudeSheets"
git add projects/bugatti-analytics/index.html
git commit -m "feat(ecom): раздел E-commerce — финал" || echo "уже закоммичено по задачам"
```

---

## Self-Review

**Покрытие спеки:** селекторы год/месяц (Task 2/5) ✓; KPI сумма/доля/чеки/магазины (Task 3) ✓; таблица по магазинам с долей от плана и разбивкой 100/50 + Итого от чистых продаж (Task 1/3) ✓; детализация по датам при клике (Task 4) ✓; источник = staff-выгрузка, без нового сервера (Task 1) ✓; роль-гейтинг для сетевых ролей (Task 2) ✓; деплой (Task 6) ✓.

**Плейсхолдеры:** нет — весь код приведён. `<scratchpad>` и `<КОД_РУКОВОДИТЕЛЯ>` подставляются исполнителем (код не коммитится намеренно).

**Согласованность типов:** `buildEcomReport` отдаёт `kpi/rows/totals/netSales`; `renderEcom`/`ecomStoreRowsHtml`/`toggleEcomStore` читают те же поля (`online,full100,half50,checks,sharePlan,detail[{dateLabel,online,checks,items[{check,online,full,cats,sellers,flags}]}]`). `buildEcomSel`/навигация совпадают с именами DOM из Task 2.
