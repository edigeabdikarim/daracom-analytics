# Подтверждение застройщиков (офиц. сайты)

Дата проверки: 2026-06-17. Инструменты: WebSearch (оператор `site:`), WebFetch.
Принцип: только официальные домены застройщиков. Агрегаторы (krisha, korter, homsters, kapster, novostroy, 2gis) — НЕ источник подтверждения, использованы лишь для нахождения офиц. доменов.

Легенда статуса:
- `страница прочитана` — офиц. страница ЖК открылась и контент прочитан.
- `офиц. URL найден, ботам блок` — офиц. URL подтверждён, но сама страница для бота не отдала контент (JS-рендер / ECONNREFUSED / просрочен сертификат). Открывается в браузере.
- `не найдено` — официальная страница не найдена.

## Сводная таблица

| ЖК | Застройщик | Район | Офиц. URL | Статус | Коммерция (да/нет/неизв.) | Цена ₸/м² | Примечание |
|----|-----------|-------|-----------|--------|---------------------------|-----------|------------|
| Fortis | BAZIS-A | Нура (пересеч. Толе би / Орынбор, у Barys Arena) | https://fortis.bazis.kz/ | офиц. URL найден, ботам блок | да (через раздел bazis.kz/commerce/) | квартиры от 562 000; цена коммерции не видна | Субдомен подтверждён `site:bazis.kz`. У BAZIS-A есть отдельный раздел коммерции https://bazis.kz/commerce/ (страница на JS, список объектов боту не отдался). |
| Landmark Gold | BAZIS-A | Астана (раздел «наши проекты») | https://lmgold.bazis.kz/ ; https://bazis.kz/our-projects/landmark-gold-g-astana | офиц. URL найден, ботам блок | неизв. (общий раздел коммерции у BAZIS-A есть) | не видна | Субдомен `lmgold.bazis.kz` + страница проекта на bazis.kz подтверждены поиском `site:bazis.kz "Landmark Gold"`. |
| ADAMANT Plus | BAZIS-A | Есіль (пр. Мәңгілік Ел 74/1, напротив Гл. мечети) | https://adamant-plus.bazis.kz/ | офиц. URL найден, ботам блок | неизв. (общий раздел коммерции у BAZIS-A есть) | квартиры от 584 000; коммерция не видна | 2 монолитных 16-эт. дома, 270 кв., сдача Q4 2026. Субдомен подтверждён поиском. |
| Sanara | Sensata Group | Есіль (пересеч. пр. Мәңгілік Ел / ул. Хусейн бен Талал 9/3) | https://sensata.kz/project/sanara ; https://sanara-sensata.kz/ | страница прочитана | нет (по офиц. данным) | не указана | На отдельном сайте Sanara только жильё (студии/1-4к). В портале коммерции https://commerce.sensata.kz/ Sanara в списке коммерческих проектов ОТСУТСТВУЕТ (там: Baiqadam, Mangilik, Olympic Park, Qaharman, SAF, Dostyq 300, БЦ Auen/Miras 104/DQ). Сдача Q2 2027. |
| Salt 2 | Aiva Group | Есіль / Есильский (ул. Е-779, 32) | каталог: https://catalog.aivagroup.kz/ ; общий: https://aivagroup.kz/ ; (Salt v1: https://salt.aivagroup.kz/) | офиц. URL найден, ботам блок | да (комм. помещения упоминаются на 1-м этаже) | не указана | Отдельного офиц. субдомена именно «Salt 2» НЕ найдено (salt2.aivagroup.kz → ECONNREFUSED). На aivagroup.kz в портфолио значится только «SALT» (без «2»). Каталог catalog.aivagroup.kz — просрочен SSL-сертификат (ботам блок, в браузере открывается). Описание «9 этажей с коммерч. помещениями и паркингом» относится к проекту Salt. |
| Namys | Beles (Beles Holding) | Сарайшык (ул. С. Шаймерденов 1 / Ақкемер 14/1; у вокзала Нұрлы-Жол) | https://namys.belesholding.kz/ ; застройщик https://belesholding.kz/ | страница прочитана | да («10 и более коммерческих помещений») | не указана | Сдача III кв. 2026. Район Сарайшык явно на странице не назван, но адрес соответствует. |
| ISMA | ISMA Invest | Сарайшык (ул. Ш. Калдаякова 16) | https://ismainvest.kz/ | страница прочитана | нет (раздела коммерции на сайте нет) | квартиры от 700 000 (бизнес-класс) | Сдача Q1 2026. На офиц. сайте раздел коммерции отсутствует. |
| Rauda | ISMA Invest | левый берег (пересеч. пр. Ұлы Дала / Туран) | https://ismainvest.kz/ | страница прочитана | нет (раздела коммерции на сайте нет) | квартиры от 610 000 (комфорт+) | Дом уже сдан. Отдельной страницы коммерции нет. |
| Umit (Ümit) | SVOYDOM | Нура (р-н ул. Ч. Айтматова / Е16; Жубан Молдагалиев 6г) | https://svoydom.kz/comfort_projects/umit/ | страница прочитана | нет / неизв. (на странице только жильё) | не указана | Сдача Q3 2026, 9-12 этажей, 120 кв. Коммерческих помещений в продаже на офиц. странице не указано. |
| Tumar Residence | Tumar Group | Астана (уточнить корпус) | https://tumar-group.kz/ ; коммерция https://tumar-group.kz/business/ | офиц. URL найден, ботам блок | неизв. (есть отдельный раздел «Коммерческая недвижимость», объекты боту не отдались) | не видна | Раздел /business/ подтверждает торговлю коммерцией («покупатели коммерч. недвижимости… забудут о низких продажах»), но конкретных объектов/цен бот не получил. Сайт `tumar-group.kz` (НЕ tumar.kz). |
| Sultan Beibarys | Tumar Group | Астана (ул. Сыганак), комфорт+ | https://tumar-group.kz/life/residential-complex-sultan-beibarys/ | офиц. URL найден, ботам блок | неизв. (общий раздел коммерции у Tumar есть) | не видна | Страница ЖК есть на офиц. сайте; деталей по коммерции/цене боту не отдано. |
| Tumar Exclusive | Tumar Group | Астана | https://tumar-group.kz/ (раздел проектов) | не найдено (отд. страница) | неизв. | не видна | Отдельную офиц. страницу именно «Tumar Exclusive» подтвердить не удалось (на сайте перечислены TUMAR RESIDENCE, Sultan Beibarys, Beibarys Residence, Tumar Towers Oskemen и др.). Требует ручной проверки в браузере. |
| Europe City | Orda Invest (ТОО ORDA SATU) | Есильский (пересеч. ул. Сығанақ / Ақмешіт, ул. Акмешит 1), элит-класс | https://europecity.orda-invest.kz/ ; застройщик https://orda-invest.kz/ | страница прочитана | да (есть тип «Офисы» наряду с Кв/Кладовые/Паркинг) | квартиры ~845 000–894 500 (по выложенному лоту); цена офисов отдельно не видна | Раздел недвижимости включает «Офисы». Конкретных коммерческих лотов с ценой ₸/м² на момент проверки не показано. |
| River City | Корпорация Орда Строй (группа Orda) | Астана (ул. Е538 / Е8100, у нового моста по Ұлы Дала), малоэтажный | застройщик https://orda-invest.kz/ (отд. офиц. страница River City не подтверждена) | не найдено (офиц. страница ЖК) | неизв. | не видна | 11 трёхэтажных кирпичных домов, 120 кв. Девелопер — ТОО «Корпорация Орда Строй» (родственная Orda Invest). Отдельный офиц. URL именно River City поиском не подтверждён — только агрегаторы. Требует ручной проверки. |

## Официальные домены застройщиков

- **BAZIS-A** — `bazis.kz` (корп.) и `sales.bazis.kz` (продажи). Раздел коммерции: `bazis.kz/commerce/`. ЖК на субдоменах: `fortis.bazis.kz`, `lmgold.bazis.kz`, `adamant-plus.bazis.kz`, `adamant.bazis.kz`, `altyn-besik.bazis.kz` и др. Юрлицо: ТОО «BAZIS-A Corp.».
- **Sensata Group** — `sensata.kz` (корп.), портал коммерции `commerce.sensata.kz`. Доп. домены проектов: `sanara-sensata.kz`. (Подтверждено: и `sensata.kz`, и `commerce.sensata.kz` существуют; портал `sensata4biz.kz` из задания в выдаче не встретился — действующий портал коммерции = `commerce.sensata.kz`.)
- **Aiva Group** — `aivagroup.kz` (корп.), каталог `catalog.aivagroup.kz` (SSL просрочен), субдомен проекта `salt.aivagroup.kz`.
- **Beles (Beles Holding)** — `belesholding.kz` (корп.), субдомен проекта `namys.belesholding.kz`.
- **ISMA Invest** — `ismainvest.kz` (один сайт-сеть ЖК; отдельных субдоменов ISMA/Rauda не выявлено).
- **SVOYDOM** — `svoydom.kz`.
- **Tumar Group** — `tumar-group.kz` (НЕ tumar.kz), раздел коммерции `tumar-group.kz/business/`. Юрлицо контактов: sales@tumar-group.kz.
- **Orda Invest** — `orda-invest.kz` (корп.), субдомен `europecity.orda-invest.kz`. River City строит ТОО «Корпорация Орда Строй» (та же группа).

## Честно — что НЕ подтвердилось на офиц. сайте

- **Sanara (коммерция):** на офиц. данных Sensata коммерции НЕТ — Sanara не входит в список коммерческих проектов на `commerce.sensata.kz`, на собств. сайте только жильё. (Если коммерция и появится — на офиц. источниках сейчас её нет.)
- **Salt 2 (как отдельный проект):** офиц. сайт Aiva показывает только «SALT» (без «2»); отдельного субдомена `salt2.aivagroup.kz` нет. «Salt 2» как название встречается только на агрегаторах. Коммерч. помещения на 1-м этаже относятся к проекту Salt.
- **Tumar Exclusive:** отдельную офиц. страницу не нашёл; на сайте перечислены другие ЖК Tumar.
- **River City:** отдельный офиц. URL не подтверждён (только агрегаторы + корп. сайт группы).
- **Цены на коммерцию ₸/м²:** ни по одному ЖК официальная цена именно коммерческих помещений боту не отдалась. Указанные цифры — это цены КВАРТИР (от застройщика), приведены для контекста района/класса.
- **Раздел коммерции BAZIS-A / Tumar:** разделы существуют (`bazis.kz/commerce/`, `tumar-group.kz/business/`), но списки конкретных объектов рендерятся в браузере — боту не отдались. Привязка коммерции к конкретным ЖК (Fortis/Landmark Gold/ADAMANT Plus, Tumar Residence/Sultan Beibarys) по офиц. данным НЕ детализирована — нужна ручная проверка в браузере.
- **`sensata4biz.kz`** (из задания) в выдаче не подтверждён; рабочий портал коммерции Sensata = `commerce.sensata.kz`.

## Источники

Официальные:
- BAZIS-A: https://bazis.kz/commerce/ , https://sales.bazis.kz/ , https://fortis.bazis.kz/ , https://lmgold.bazis.kz/ , https://bazis.kz/our-projects/landmark-gold-g-astana , https://adamant-plus.bazis.kz/
- Sensata: https://sensata.kz/project/sanara , https://sanara-sensata.kz/ , https://commerce.sensata.kz/ , https://sensata.kz/projects
- Aiva Group: https://aivagroup.kz/ , https://salt.aivagroup.kz/ , https://catalog.aivagroup.kz/ (SSL просрочен)
- Beles: https://belesholding.kz/ , https://namys.belesholding.kz/
- ISMA Invest: https://ismainvest.kz/
- SVOYDOM: https://svoydom.kz/comfort_projects/umit/ , https://svoydom.kz/projects/
- Tumar Group: https://tumar-group.kz/ , https://tumar-group.kz/business/ , https://tumar-group.kz/life/residential-complex-sultan-beibarys/
- Orda Invest: https://orda-invest.kz/ , https://europecity.orda-invest.kz/

Агрегаторы (только для поиска офиц. доменов, не подтверждение):
- krisha.kz, korter.kz, homsters.kz, kapster.kz, novostroy.kz, 2gis.kz, kn.kz
