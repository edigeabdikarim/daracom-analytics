# Поиск коммерческого помещения в Астане — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Собрать исследование рынка коммерческой недвижимости Астаны и выпустить единый интерактивный HTML-документ, помогающий выбрать район под покупку стрит-ретейла 60–80 м² под аренду.

**Architecture:** Сначала веб-ресёрч → структурированные заметки с источниками (`research/*.md`) как единый источник правды. Затем данные переносятся инлайн в один самодостаточный `index.html` (презентация из 11 экранов + интерактивная стилизованная SVG-схема с ползунком по месяцам). Графики — ECharts через CDN.

**Tech Stack:** HTML5 + vanilla JS, ECharts (CDN), рукотворный inline-SVG. Ресёрч — WebSearch/WebFetch. Данные инлайн в `index.html`.

## Global Constraints

- Язык интерфейса и текста — русский.
- Один самодостаточный файл `projects/astana-commercial-search/index.html`; данные инлайн как JS-константы (без отдельного `data.json`, без сборщика).
- Графики — ECharts через CDN (интернет есть, офлайн не требуется).
- Карта-схема — рукотворный inline-SVG, без внешних гео-тайлов/Leaflet.
- Профиль покупки: стрит-ретейл 60–80 м², под аренду, строящееся, **сдача ≤ 2 лет (≤ 2028-06)** приоритет; более поздние объекты — только как контекст траектории.
- Гео-фокус — левый берег (Есиль/Нура), но обзор по всему городу.
- **Полезность:** у каждого объекта живые ссылки (сайт ЖК / отдел продаж тел.+WhatsApp / предложение коммерции / карты), проверенные на «живость»; ссылки открываются в новой вкладке (`target="_blank" rel="noopener"`).
- **Честность данных:** поле `confidence` (confirmed/announced/forecast) для сроков и `retailStatus` (for_sale/planned/unknown) для лота; где данные — оценка, явно помечать; нельзя выдавать прогноз/анонс за факт.
- Каждая значимая цифра — с источником; сводный список источников в футере.
- Паттерн стиля/навигации — как `projects/nct-catalog/index.html`.
- Коммиты — на ветке `feat/astana-commercial-search`, сообщения на русском, в конце строка `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.

---

## Структура файлов

- Create: `projects/astana-commercial-search/index.html` — итоговый документ (вся презентация + данные инлайн + JS интерактива).
- Create: `projects/astana-commercial-search/README.md` — что это, как открыть, дата сборки, дисклеймер по достоверности.
- Create: `projects/astana-commercial-search/research/01-market.md` — рынок: цены, ставки аренды, доходность, вакантность.
- Create: `projects/astana-commercial-search/research/02-city-genplan.md` — население, прогноз, генплан-2035, зоны расширения, транспорт.
- Create: `projects/astana-commercial-search/research/03-developers-objects.md` — застройщики + конкретные объекты (ЖК) со ссылками, сроком сдачи, статусом коммерции.
- Create: `projects/astana-commercial-search/research/04-infrastructure.md` — транспорт/школы/ТРЦ/больницы/БЦ по зонам (есть/строится/план).
- Create: `projects/astana-commercial-search/research/05-trajectory-scoring.md` — кейс Expo + кандидаты «следующий Expo» + матрица скоринга локаций.
- Create: `projects/astana-commercial-search/research/data.md` — финальные структурированные данные (JS-ready: массив объектов, метрики рынка, матрица скоринга) — единый источник для переноса в `index.html`.
- Create: `projects/astana-commercial-search/research/sources.md` — все источники списком (URL + что взяли + дата доступа).

Каждый `research/*.md` — единый источник правды для соответствующих экранов. `index.html` ничего не «придумывает» сверх заметок.

---

## Phase 0 — Каркас проекта

### Task 0: Папка проекта и README

**Files:**
- Create: `projects/astana-commercial-search/README.md`
- Create: `projects/astana-commercial-search/research/.gitkeep`

- [ ] **Step 1: Создать README**

```markdown
# Поиск коммерческого помещения в Астане

Интерактивное исследование рынка коммерческой недвижимости Астаны для выбора
района под покупку стрит-ретейла 60–80 м² под сдачу в аренду.

**Профиль:** строящееся, сдача ≤ 2 лет, средний сегмент, фокус — левый берег (Есиль).

## Как открыть
Двойной клик по `index.html` (нужен интернет — графики грузятся с CDN ECharts).

## Достоверность
Данные собраны веб-ресёрчем на дату сборки. У объектов помечена достоверность срока
(подтверждено/анонс/прогноз) и статус лота (продаётся/в проекте/уточнять). Ссылки на
отделы продаж и предложения проверяйте перед сделкой — рынок меняется.

Спека: `docs/superpowers/specs/2026-06-17-astana-commercial-search-design.md`
```

- [ ] **Step 2: Создать `research/.gitkeep`** (пустой файл, чтобы папка попала в git).

- [ ] **Step 3: Commit**

```bash
git add projects/astana-commercial-search/README.md projects/astana-commercial-search/research/.gitkeep
git commit -m "chore(astana): каркас проекта поиска коммерческого помещения"
```

---

## Phase 1 — Ресёрч (источник правды)

> Все задачи фазы 1 независимы и могут выполняться параллельными субагентами.
> Каждый субагент использует WebSearch/WebFetch, пишет заметку с **источниками
> (URL + дата)** и НЕ выдумывает цифры: если данных нет — пишет «нет данных/оценка».
> Запросы вести и на русском, и на казахском/английском там, где это даёт больше
> официальных источников.

### Task 1: Ресёрч рынка (цены, аренда, доходность)

**Files:**
- Create: `projects/astana-commercial-search/research/01-market.md`

**Interfaces:**
- Produces: рыночные метрики для экрана 2 — цена коммерции (₸/м², первичка/стройка vs готовое), ставка аренды стрит-ретейла (₸/м²/мес), доходность брутто (% годовых), вакантность, динамика 2–3 года, разбивка по левому/правому берегу.

- [ ] **Step 1: Поисковые запросы**

Выполнить WebSearch по (минимум): «Астана коммерческая недвижимость цена за м2 2026», «аренда стрит-ретейл Астана ставка тенге м2», «доходность коммерческой недвижимости Астаны процент годовых», «krisha.kz коммерческая недвижимость Астана продажа», «обзор рынка недвижимости Астана 2025 2026». Источники-кандидаты: krisha.kz, kn.kz, kapital.kz, kursiv.media, inbusiness.kz, ranking.kz, отчёты риелторских компаний (Scot Holland/BI Property), stat.gov.kz.

- [ ] **Step 2: Фетч 4–8 лучших источников**

WebFetch по найденным URL; извлечь конкретные цифры с указанием, к какому периоду относятся.

- [ ] **Step 3: Записать заметку**

Формат `01-market.md`:
```markdown
# Рынок коммерческой недвижимости Астаны

## Цены продажи (коммерция, 1 этаж/стрит-ретейл)
- Стройка/первичка: ~X–Y тыс ₸/м² [источник, дата]
- Готовое: ~X–Y тыс ₸/м² [источник]

## Ставки аренды стрит-ретейл
- ~X–Y тыс ₸/м²/мес [источник]; зависимость от трафика/локации

## Доходность (брутто, % годовых)
- ~X–Y% [источник или расчёт цена↔аренда]

## Вакантность / спрос
- ...

## Левый vs правый берег
- ...

## Источники
- [URL] — что взято — дата доступа
```

- [ ] **Step 4: Верификация**

Заметка содержит ≥4 источника с URL и датами; каждая ключевая цифра привязана к источнику или явно помечена «оценка/расчёт». Диапазоны, а не выдуманная точность.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/01-market.md
git commit -m "research(astana): рынок — цены, аренда, доходность"
```

### Task 2: Ресёрч города и генплана-2035

**Files:**
- Create: `projects/astana-commercial-search/research/02-city-genplan.md`

**Interfaces:**
- Produces: данные для экранов 3 и 5 — население (текущее + прогноз), темпы прироста и его распределение по районам, 5 районов (Есиль/Алматы/Сарыарка/Байконыр/Нура) кратко, генплан до 2035 (зоны расширения, полицентрия, направление роста), статус LRT/БРТ и крупных дорог.

- [ ] **Step 1: Поисковые запросы**

«Астана генеральный план развития 2035», «Астана население 2026 прогноз 2030», «Астана районы Есиль Нура Алматы Сарыарка Байконыр», «Астана LRT запуск 2026», «Астана расширение города новые жилые районы левый берег», «Astana masterplan 2035 urban development». Источники: akimat (astana.gov.kz), gov.kz, stat.gov.kz / stat.gov (Бюро нацстатистики), kursiv.media, kapital.kz, inbusiness.kz, tengrinews, Википедия (для базовой структуры районов, с перепроверкой).

- [ ] **Step 2: Фетч ключевых источников** (генплан/акимат, статистика населения, новости про LRT).

- [ ] **Step 3: Записать `02-city-genplan.md`** с разделами: Население и прогноз; Районы (таблица); Генплан-2035 (зоны расширения, направление роста, полицентрия); Транспортный каркас (LRT/БРТ/дороги, статусы и сроки); Источники.

- [ ] **Step 4: Верификация**

≥4 источника; для генплана — желательно официальный (akimat/gov). Население — со ссылкой на статведомство. Спорное/устаревшее помечено.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/02-city-genplan.md
git commit -m "research(astana): город, население, генплан-2035, транспорт"
```

### Task 3: Ресёрч застройщиков и конкретных объектов (ядро данных)

**Files:**
- Create: `projects/astana-commercial-search/research/03-developers-objects.md`

**Interfaces:**
- Produces: список объектов для интерактивной схемы и таблицы застройщиков (экраны 7 и 9). Каждый объект: название ЖК, застройщик, район/зона (левый берег приоритет), срок сдачи, есть ли стрит-ретейл, статус лота, **ссылки** (сайт ЖК, отдел продаж тел./WhatsApp, предложение коммерции, карты), достоверность, источник.

- [ ] **Step 1: Поисковые запросы по застройщикам и объектам**

Застройщики: BI Group (bi.group), BAZIS-A, Highvill Kazakhstan, Sensata, Global Building Contract, Elitstroy, Almas, Kuat, BAITEREK, Mega Center и др. Запросы: «BI Group коммерческие помещения Астана продажа», «ЖК Астана левый берег коммерция 1 этаж купить», «новостройки Астана сдача 2026 2027 2028 левый берег», «krisha.kz коммерческая новостройка Астана Есиль», эталон — `https://bi.group/ru/landing/uia-tarih`. Прогон по сайтам застройщиков + krisha.kz + 2gis.kz.

- [ ] **Step 2: Фетч страниц объектов и листингов коммерции**

Для каждого кандидата WebFetch страницы ЖК и (если есть) листинга коммерции; извлечь срок сдачи, наличие/статус коммерции, телефон отдела продаж, ссылки. Цель — **минимум 12–18 объектов**, из них приоритет тем, у кого сдача ≤ 2028-06 и есть стрит-ретейл на продажу. Добавить также 4–6 «контекстных» объектов с более поздней сдачей (для траектории) и крупные не-жилые объекты (ТРЦ/школа/БЦ/транспорт), если попадаются.

- [ ] **Step 3: Записать `03-developers-objects.md`**

Таблица + по каждому объекту блок:
```markdown
### ЖК <name> (<developer>)
- Район/зона: Есиль / левый берег, ориентир: <улица/ЖК-сосед>
- Срок сдачи: <YYYY-Qn> — достоверность: confirmed/announced/forecast
- Квартир (≈ трафик): <число или оценка>
- Стрит-ретейл: да/нет; статус лота: for_sale/planned/unknown
- Цена/ставка коммерции (если есть): ...
- Ссылки: проект <url> | отдел продаж <tel/wa> | предложение <url> | карты <url>
- Источник: <url> (дата)
```
Также сводная таблица застройщиков (кто, сколько объектов, специализация).

- [ ] **Step 4: Верификация (живость ссылок)**

Для каждого объекта проверить WebFetch, что ссылка «проект» и (если указана) «предложение» открываются и относятся к объекту. Протухшие — убрать или заменить на контакт отдела продаж со статусом `unknown`/`planned`. В заметке отметить, какие ссылки проверены. Объектов с рабочей ссылкой «проект» — не меньше 12.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/03-developers-objects.md
git commit -m "research(astana): застройщики и объекты со ссылками (ядро данных)"
```

### Task 4: Ресёрч инфраструктуры по зонам

**Files:**
- Create: `projects/astana-commercial-search/research/04-infrastructure.md`

**Interfaces:**
- Produces: данные для экрана 8 и точек-объектов схемы типов mall/school/office/transport — что есть/строится/в плане по зонам левого берега: ТРЦ, школы, больницы, бизнес-центры, транспортные узлы (станции LRT/БРТ).

- [ ] **Step 1: Запросы**

«ТРЦ Астана список левый берег Mega Silk Way Khan Shatyr», «Астана новые школы строительство 2026 2027», «Астана LRT станции расположение левый берег», «бизнес-центры Астана левый берег», «Астана больницы поликлиники новые левый берег». Источники: 2gis.kz (для существующих), новости, akimat.

- [ ] **Step 2: Фетч** ключевых источников; для существующих ТРЦ/БЦ — 2gis/официальные сайты.

- [ ] **Step 3: Записать `04-infrastructure.md`** по категориям (ТРЦ / Школы / Больницы / БЦ / Транспорт), с пометкой статуса (готово/строится/план), зоной и ориентиром, источником.

- [ ] **Step 4: Верификация**

≥4 источника; статусы (готово/строится/план) проставлены; «план» не выдаётся за «строится».

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/04-infrastructure.md
git commit -m "research(astana): инфраструктура по зонам (ТРЦ/школы/БЦ/транспорт)"
```

### Task 5: Синтез траектории «следующий Expo» + матрица скоринга

**Files:**
- Create: `projects/astana-commercial-search/research/05-trajectory-scoring.md`

**Interfaces:**
- Consumes: заметки 01–04.
- Produces: текст экрана 6 (кейс Expo + 2–3 зоны-кандидата) и черновую матрицу скоринга для экрана 10 (локации × критерии с баллами и обоснованием).

- [ ] **Step 1: Кейс Expo**

Кратко с источниками: чем была зона Expo до 2017 и чем стала (Expo→AIFC/Astana Hub, бульвар, цены). 2–3 источника.

- [ ] **Step 2: Кандидаты «следующий Expo»**

На основе генплана (Task 2) и строек (Task 3) выделить 2–3 зоны на траектории «окраина→центр» (напр. зоны вдоль новых LRT-станций, южнее Expo, новые массивы Нуры). По каждой — аргумент: драйвер роста, кто строит, инфраструктура на подходе, риск.

- [ ] **Step 3: Матрица скоринга**

Локации (5–8 строк: район/зона и/или конкретные ЖК-фавориты из Task 3) × критерии из спеки (перспектива трафика, траектория, доходность, инфраструктура, цена входа, конкуренция, ликвидность). Баллы 1–5 + 1 строка обоснования на ячейку-ключ. Веса: высокий=3, средний=2. Посчитать взвешенную сумму, отранжировать.

- [ ] **Step 4: Верификация**

Каждый балл имеет короткое обоснование со ссылкой на заметку 01–04 или источник; нет баллов «с потолка». Топ-3 локации явно названы.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/05-trajectory-scoring.md
git commit -m "research(astana): траектория «следующий Expo» + матрица скоринга"
```

---

## Phase 2 — Сборка данных

### Task 6: Структурированные данные `data.md` (JS-ready)

**Files:**
- Create: `projects/astana-commercial-search/research/data.md`
- Create: `projects/astana-commercial-search/research/sources.md`

**Interfaces:**
- Consumes: заметки 01–05.
- Produces: готовые к копированию в `index.html` JS-структуры: `MARKET` (метрики + ряды для графиков), `OBJECTS` (массив объектов схемы), `SCORING` (матрица), `ZONES` (зоны стилизованной схемы), `SOURCES` (массив источников).

- [ ] **Step 1: Собрать `OBJECTS`**

Перенести объекты из `03` в массив по схеме спеки (§6), включая `links`, `retailStatus`, `confidence`, `delivery` (формат `YYYY-Qn` или `YYYY-MM`), `zone:{x,y}` (проставить координаты 0..1 вручную по логике стилизованной схемы — река по диагонали, Есиль-центр, Нура южнее). Добавить инфра-объекты из `04` (type mall/school/office/transport) с их delivery/статусом.

```js
const OBJECTS = [
  { id:"bi-tarih", name:"ЖК Tarih (BI Group)", type:"residential", district:"esil",
    zone:{x:0.42,y:0.55}, developer:"BI Group", delivery:"2027-Q4", units:1200,
    streetRetail:true, retailStatus:"for_sale", priceNote:"…",
    confidence:"announced",
    links:{ project:"https://bi.group/…", sales:"tel:+7…", listing:"https://…", map:"https://2gis.kz/…" },
    source:"https://…", notes:"…" },
  // … остальные объекты из research/03 и research/04
];
```

- [ ] **Step 2: Собрать `MARKET`, `SCORING`, `ZONES`, `SOURCES`**

```js
const MARKET = {
  priceSale:{unit:"тыс ₸/м²", build:[/*…*/], ready:[/*…*/], note:"…", src:"…"},
  rent:{unit:"тыс ₸/м²/мес", range:[/*min,max*/], src:"…"},
  yield:{unit:"% годовых", range:[/*min,max*/], src:"…"},
  series:{ years:["2023","2024","2025","2026"], price:[/*…*/] } // для ECharts
};
const SCORING = {
  criteria:[ {key:"traffic", label:"Перспектива трафика", weight:3}, /*…*/ ],
  rows:[ {loc:"…", scores:{traffic:5, /*…*/}, why:{traffic:"…"} } ]
};
const ZONES = [ {id:"esil-center", label:"Есиль — центр", poly:"…svg points…"}, /*…*/ ];
const SOURCES = [ {title:"…", url:"…", used:"…", date:"2026-06-17"} ];
```

- [ ] **Step 3: Собрать `sources.md`** — все источники из 01–05 единым списком (дедуп).

- [ ] **Step 4: Верификация**

Каждый объект в `OBJECTS` имеет ≥1 рабочую ссылку и `source`; даты `delivery` валидны; `retailStatus`/`confidence` проставлены; суммы скоринга совпадают с `05`. Нет полей-заглушек `"…"` в финале (все заполнены реальными значениями).

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/research/data.md projects/astana-commercial-search/research/sources.md
git commit -m "data(astana): структурированные данные (OBJECTS/MARKET/SCORING/ZONES) + источники"
```

---

## Phase 3 — Постройка HTML

### Task 7: Каркас `index.html` (стили, навигация, ECharts, данные)

**Files:**
- Create: `projects/astana-commercial-search/index.html`

**Interfaces:**
- Consumes: `research/data.md` (вставить блок данных инлайн).
- Produces: рабочий каркас с шапкой, левым/верхним меню по 11 экранам, контейнерами секций, подключённым ECharts, инлайн-данными `MARKET/OBJECTS/SCORING/ZONES/SOURCES`, утилитами.

- [ ] **Step 1: Скелет документа**

```html
<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Поиск коммерческого помещения · Астана</title>
<script src="https://cdn.jsdelivr.net/npm/echarts@5/dist/echarts.min.js"></script>
<style>/* Step 2 */</style>
</head>
<body>
<header class="topbar">…бренд + дата сборки…</header>
<nav class="screens-nav"><!-- кнопки-якоря на 11 экранов --></nav>
<main>
  <section id="s1" class="screen">…</section>
  <!-- … s2..s11 … -->
</main>
<footer id="sources">…источники из SOURCES…</footer>
<script>/* DATA + Step…: const MARKET=…, OBJECTS=…, SCORING=…, ZONES=…, SOURCES=… */</script>
<script>/* движок интерактива (Task 10) + рендер экранов */</script>
</body></html>
```

- [ ] **Step 2: Базовые стили**

Чистая презентационная тема (как `nct-catalog`): системный шрифт, ограниченная ширина контента, карточки/таблицы, акцентный цвет, секции на всю высоту с заголовком, адаптив, печать. Навигация — sticky.

- [ ] **Step 3: Вставить данные инлайн** — перенести `MARKET/OBJECTS/SCORING/ZONES/SOURCES` из `research/data.md`.

- [ ] **Step 4: Утилиты** — `el(sel)`, форматирование чисел/₸, рендер списка источников в футер, навигация-скролл к секциям.

- [ ] **Step 5: Верификация**

Открыть файл в браузере (через `scripts/static-server.cjs` или напрямую). Ожидается: страница грузится без ошибок в консоли, ECharts доступен (`echarts` определён), навигация скроллит к секциям, футер показывает источники. Проверить `node -e "require('fs').readFileSync('projects/astana-commercial-search/index.html','utf8')"` на валидность чтения и отсутствие незакрытых шаблонов.

- [ ] **Step 6: Commit**

```bash
git add projects/astana-commercial-search/index.html
git commit -m "feat(astana): каркас index.html — стили, навигация, данные, ECharts"
```

### Task 8: Экраны 1–5 (титул, рынок, население, районы, генплан)

**Files:**
- Modify: `projects/astana-commercial-search/index.html`

**Interfaces:**
- Consumes: `MARKET`, данные из `research/01,02`.
- Produces: заполненные секции `#s1..#s5` с текстом, KPI-плашками, ECharts-графиками и обзорной схемой районов.

- [ ] **Step 1: Экран 1 (титул)** — задача + таблица профиля покупки (из спеки §2), дата сборки, краткий дисклеймер достоверности.

- [ ] **Step 2: Экран 2 (рынок)** — KPI-плашки (цена ₸/м², ставка аренды, доходность %), ECharts-график динамики цен (`MARKET.series`), короткий вывод. Числа — из `MARKET` (с источниками).

- [ ] **Step 3: Экран 3 (население)** — рост населения и прогноз (ECharts), 1–2 абзаца «почему население = арендный спрос».

- [ ] **Step 4: Экран 4 (районы)** — обзорная стилизованная схема 5 районов (простой SVG-блок) + таблица профиля районов.

- [ ] **Step 5: Экран 5 (генплан-2035)** — зоны расширения, направление роста, транспортный каркас; текст из `02` + список со статусами.

- [ ] **Step 6: Верификация**

В браузере: экраны 1–5 заполнены реальными числами; графики рисуются; нет «Lorem»/заглушек; каждая цифра имеет видимый источник (сноска/подпись). Консоль без ошибок.

- [ ] **Step 7: Commit**

```bash
git add projects/astana-commercial-search/index.html
git commit -m "feat(astana): экраны 1–5 — титул, рынок, население, районы, генплан"
```

### Task 9: Экраны 6–8 (траектория, застройщики, инфраструктура)

**Files:**
- Modify: `projects/astana-commercial-search/index.html`

**Interfaces:**
- Consumes: `OBJECTS`, данные `research/03,04,05`.
- Produces: секции `#s6..#s8`.

- [ ] **Step 1: Экран 6 (траектория «следующий Expo»)** — кейс Expo (до/после) + карточки 2–3 зон-кандидатов с аргументами и рисками (из `05`).

- [ ] **Step 2: Экран 7 (застройщики и объекты)** — таблица проектов из `OBJECTS`: ЖК, застройщик, район, срок сдачи (бейдж достоверности), стрит-ретейл, статус лота, **кликабельные ссылки** (проект/отдел продаж/предложение). Объекты со сдачей ≤2 лет визуально выделены. Фильтр-подсветка «≤2 лет».

```js
// рендер строки с ссылками
function objRow(o){
  const link=(u,t)=> u? `<a href="${u}" target="_blank" rel="noopener">${t}</a>`:'<span class="muted">—</span>';
  return `<tr class="${isSoon(o.delivery)?'soon':''}">
    <td>${o.name}</td><td>${o.developer}</td><td>${o.delivery} ${badge(o.confidence)}</td>
    <td>${o.streetRetail? retailBadge(o.retailStatus):'—'}</td>
    <td>${link(o.links.project,'ЖК')} · ${link(o.links.sales,'Отдел продаж')} · ${link(o.links.listing,'Предложение')}</td>
  </tr>`;
}
```

- [ ] **Step 3: Экран 8 (инфраструктура)** — категории (ТРЦ/школы/больницы/БЦ/транспорт) со статусами и зонами (из `04`).

- [ ] **Step 4: Верификация**

В браузере: таблица застройщиков рендерится из `OBJECTS`, ссылки кликабельны и открываются в новой вкладке; бейджи достоверности/статуса лота видны; объекты ≤2 лет выделены. Кликнуть 3–4 ссылки — открываются релевантные страницы.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/index.html
git commit -m "feat(astana): экраны 6–8 — траектория, застройщики со ссылками, инфраструктура"
```

### Task 10: Экран 9 — интерактивная схема с ползунком (ядро)

**Files:**
- Modify: `projects/astana-commercial-search/index.html`

**Interfaces:**
- Consumes: `OBJECTS`, `ZONES`.
- Produces: интерактивный SVG-блок: зоны левого берега, точки-объекты, ползунок по месяцам, фильтры по типу, карточка объекта со ссылками.

- [ ] **Step 1: Разметка**

```html
<section id="s9" class="screen">
  <h2>Интерактивная схема развития (ползунок по месяцам)</h2>
  <div class="map-controls">
    <input type="range" id="month" min="0" max="" step="1">
    <output id="monthLabel"></output>
    <div id="typeFilters"><!-- чекбоксы типов --></div>
  </div>
  <div class="map-wrap">
    <svg id="cityMap" viewBox="0 0 1000 700">
      <g id="zonesLayer"></g><g id="objectsLayer"></g>
    </svg>
    <aside id="objCard" class="obj-card hidden"></aside>
  </div>
  <div class="map-legend"><!-- цвет=тип, стиль=достоверность --></div>
</section>
```

- [ ] **Step 2: Движок схемы (JS)**

```js
const TYPES = {residential:'#2b6cb0', mall:'#d69e2e', school:'#38a169', office:'#805ad5', transport:'#e53e3e'};
const M0 = ymToIndex('2026-06');                 // старт ползунка
const MN = ymToIndex('2032-12');                 // конец
function ymToIndex(s){ const [y,m]=s.split('-').map(Number); return y*12+(m-1); }
function deliveryIndex(d){ // 'YYYY-Qn' | 'YYYY-MM'
  if(/Q/.test(d)){const[y,q]=d.split('-Q');return (+y)*12 + (q*3-1);}
  return ymToIndex(d);
}
function drawZones(){ /* из ZONES: <polygon points> + подпись */ }
function drawObjects(){ /* из OBJECTS: <circle> цвет=TYPES[type], data-id */ }
function activeFilters(){ /* set типов из чекбоксов */ }
function render(monthIdx){
  const f = activeFilters();
  OBJECTS.forEach(o=>{
    const node = document.querySelector(`[data-id="${o.id}"]`);
    const visibleType = f.has(o.type);
    const delivered = deliveryIndex(o.delivery) <= monthIdx;
    node.classList.toggle('hidden', !visibleType);
    node.classList.toggle('delivered', delivered);   // «загорается»
    node.classList.toggle('pending', visibleType && !delivered);
  });
  el('#monthLabel').textContent = indexToLabel(monthIdx);
}
```

- [ ] **Step 3: Карточка по клику**

```js
function openCard(o){
  const link=(u,t)=> u? `<a class="btn" href="${u}" target="_blank" rel="noopener">${t}</a>`:'';
  el('#objCard').innerHTML = `<h4>${o.name}</h4>
    <div>${o.developer} · ${typeLabel(o.type)} · сдача ${o.delivery} ${badge(o.confidence)}</div>
    ${o.units?`<div>Квартир ≈ ${o.units} (трафик)</div>`:''}
    ${o.streetRetail?`<div>Стрит-ретейл: ${retailBadge(o.retailStatus)}</div>`:''}
    ${o.priceNote?`<div>${o.priceNote}</div>`:''}
    <div class="card-actions">
      ${link(o.links.project,'Сайт ЖК')} ${link(o.links.sales,'Отдел продаж')}
      ${link(o.links.listing,'Предложение')} ${link(o.links.map,'На картах')}
    </div>
    <div class="src">Источник: <a href="${o.source}" target="_blank" rel="noopener">ссылка</a></div>`;
  el('#objCard').classList.remove('hidden');
}
// делегирование клика по #objectsLayer → openCard(OBJECTS.find(...))
```

- [ ] **Step 4: Инициализация** — `range.max = MN-M0`; слушатели `input`→`render(M0+val)`, чекбоксы→`render`; первичный `render(M0)`; легенда; выделить окно ≤2 лет (подпись «приоритет покупки» до индекса `ymToIndex('2028-06')`).

- [ ] **Step 5: Верификация (в браузере)**

- Ползунок двигается, подпись месяца меняется; при сдвиге объекты «загораются» (класс `delivered`) ровно на своём месяце.
- Фильтры по типу скрывают/показывают точки.
- Клик по точке открывает карточку; ссылки в карточке кликабельны и ведут на нужные страницы.
- Окно ≤2 лет визуально обозначено.
- Консоль без ошибок.

- [ ] **Step 6: Commit**

```bash
git add projects/astana-commercial-search/index.html
git commit -m "feat(astana): экран 9 — интерактивная схема, ползунок, фильтры, карточки со ссылками"
```

### Task 11: Экраны 10–11 (скоринг, выводы) + футер источников

**Files:**
- Modify: `projects/astana-commercial-search/index.html`

**Interfaces:**
- Consumes: `SCORING`, `SOURCES`.
- Produces: секции `#s10`, `#s11`, заполненный футер.

- [ ] **Step 1: Экран 10 (скоринг)** — таблица `локация × критерии` из `SCORING`: ячейки с баллом, подсказка-обоснование (`title`/раскрытие), строка весов видна, колонка взвешенной суммы, сортировка по сумме. Топ подсвечен.

```js
function scoreTotal(row){ return SCORING.criteria.reduce((s,c)=> s + row.scores[c.key]*c.weight, 0); }
```

- [ ] **Step 2: Экран 11 (выводы)** — топ-3 локации (из скоринга) с 2–3 строками аргументации каждая + чек-лист «что проверить при сделке» (право собственности/назначение помещения/мощности/парковка/договор с застройщиком/реальность лота — звонок в отдел продаж).

- [ ] **Step 3: Футер** — полный список `SOURCES` (кликабельные), дата сборки, дисклеймер.

- [ ] **Step 4: Верификация**

В браузере: скоринг считает суммы корректно (сверить 1 строку вручную с `research/05`), сортировка работает, топ-3 совпадает; футер со всеми источниками; ссылки кликабельны.

- [ ] **Step 5: Commit**

```bash
git add projects/astana-commercial-search/index.html
git commit -m "feat(astana): экраны 10–11 — скоринг, выводы, чек-лист, источники"
```

---

## Phase 4 — Финальная верификация

### Task 12: Сквозная проверка и полировка

**Files:**
- Modify: `projects/astana-commercial-search/index.html`, `README.md`

- [ ] **Step 1: Проверка ссылок** — пройтись по всем `links.project`/`listing`/`source` в `OBJECTS` и `SOURCES` (WebFetch выборочно/скриптом), убедиться, что открываются; протухшие заменить/убрать, статус лота скорректировать.

- [ ] **Step 2: Сквозной прогон UX в браузере** — все 11 экранов; навигация; графики; интерактивная схема (ползунок/фильтры/карточки); печать (по желанию). Зафиксировать отсутствие ошибок в консоли.

- [ ] **Step 3: Проверка честности** — нигде прогноз/анонс не подан как факт; у оценок стоит пометка; у каждого объекта есть достоверность и статус лота.

- [ ] **Step 4: Обновить README** — дата сборки, число объектов, краткое «как читать достоверность».

- [ ] **Step 5: Финальный commit**

```bash
git add projects/astana-commercial-search/
git commit -m "feat(astana): финальная проверка — ссылки, UX, честность данных"
```

---

## Self-Review (выполнено при написании плана)

**Покрытие спеки:** Профиль (§2)→Task 8.1; рынок (экран 2)→Task 1,8; население/генплан (3,5)→Task 2,8; районы (4)→Task 2,8; траектория Expo (6)→Task 5,9; застройщики (7)→Task 3,9; инфраструктура (8)→Task 4,9; интерактивная схема (9, §6)→Task 10; скоринг (10, §7)→Task 5,6,11; выводы (11)→Task 11; живые ссылки (§1)→Task 3.4,6,9,10,12; достоверность (§8)→Task 1–5,12; технич. (§9: один файл, ECharts CDN, inline-SVG)→Task 7,10. Пробелов нет.

**Плейсхолдеры:** В `data.md`/`index.html` строки `"…"` — это шаблоны структуры; Task 6.4 и 8–11 требуют заменить их реальными значениями из заметок, а верификации это проверяют. В финальных артефактах заглушек быть не должно.

**Согласованность типов:** `OBJECTS` (поля `links{project,sales,listing,map}`, `confidence`, `retailStatus`, `delivery`) едины в Task 6/7/9/10; функции `deliveryIndex`, `ymToIndex`, `badge`, `retailBadge`, `scoreTotal` используются согласованно; `SCORING.criteria[].weight` применяется в `scoreTotal`.
