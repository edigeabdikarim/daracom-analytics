const test = require('node:test');
const assert = require('node:assert');
const { loadContestCore, loadFixtures } = require('./harness');

const core = loadContestCore();
const fx = loadFixtures();
core.setData(fx.empl, fx.staff);

test('склейка имён продавцов', () => {
  assert.strictEqual(core.contestSeller('АСЕМГУЛЬ АСТАНА'), 'Асемгуль Ж. Астана');
  assert.strictEqual(core.contestSeller('Жасмин Астана'), 'Жасмин Е. Астана');
  assert.strictEqual(core.contestSeller('феруза'), 'Феруза А.');
  assert.strictEqual(core.contestSeller('Данияр'), 'Данияр Т.');
  assert.strictEqual(core.contestSeller('Айлен'), 'Айлен А.');
  // разные люди — не склеивать
  assert.strictEqual(core.contestSeller('Мадина М.'), 'Мадина М.');
  assert.strictEqual(core.contestSeller('Сауле Ж.'), 'Сауле Ж.');
  assert.strictEqual(core.contestSeller('Зарина К.'), 'Зарина К.');
});

test('объединение магазинов Астаны', () => {
  assert.strictEqual(core.contestStore('Above Астана'), 'Астана');
  assert.strictEqual(core.contestStore('Астана'), 'Астана');
  // отдельный магазин, не трогаем
  assert.strictEqual(core.contestStore('Above&Beyond'), 'Above&Beyond');
  assert.strictEqual(core.contestStore('Аутлет'), 'Аутлет');
});

test('ключ связывания находит онлайн-продажи', () => {
  const keys = core.contestEcomKeys();
  const n = Object.keys(keys).length;
  // в июне+июле 2026 — 54 уникальных ключа онлайн-продаж, им соответствует 56 строк
  assert.strictEqual(n, 54, 'изменилось число онлайн-продаж в фикстурах');
  const online = fx.empl.filter(r => keys[core.contestRowKey(r)]);
  assert.ok(online.length >= n, 'часть онлайн-строк не нашлась в выгрузке с брендами');
  assert.ok(online.every(r => String(r.brand || '').trim() || String(r.parent) === 'Сертификат'),
    'у онлайн-строки нет бренда и это не сертификат');
});

test('contestRows отсеивает всё, что не участвует', () => {
  const rows = core.contestRows(2026, 7);
  assert.ok(rows.length > 0, 'за июль ничего не отобралось');
  const ecom = core.contestEcomKeys();
  for (const r of rows) {
    assert.strictEqual(Number(r.year), 2026);
    assert.strictEqual(Number(r.monthNum), 7);
    assert.ok(Number(r.sellersInCheck) <= 1, 'просочился коллективный чек');
    assert.notStrictEqual(String(r.parent).toLowerCase(), 'сертификат');
    assert.ok(String(r.brand || '').trim(), 'просочилась строка без бренда');
    assert.ok(!ecom[core.contestRowKey(r)], 'просочилась онлайн-продажа');
    assert.notStrictEqual(String(r.seller).trim().toLowerCase(), 'удаленный в');
  }
});

test('contestRows оставляет возвраты — они нужны для вычета', () => {
  const rows = core.contestRows(2026, 7);
  const ret = rows.filter(r => String(r.operation).trim() === 'Возврат');
  assert.ok(ret.length > 0, 'возвраты потерялись, вычитать будет нечего');
});

test('рейтинг июля: эталонный топ-5', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const top = rep.rows.slice(0, 5).map(r => [r.place, r.seller, r.brands, r.units]);
  assert.deepStrictEqual(top, [
    [1, 'Зарина К.', 42, 89],
    [2, 'Сулейменова Жанара', 39, 106],
    [3, 'Маргарита Б.', 38, 82],
    [3, 'Гаухар Е.', 38, 72],
    [5, 'Нурайлым Б.', 36, 71],
  ]);
  assert.strictEqual(rep.participants, 39);
  assert.strictEqual(rep.maxBrands, 42);
  assert.strictEqual(rep.leader.seller, 'Зарина К.');
});

test('рейтинг июня: эталонный топ-2 и делёж пятого места', () => {
  const rep = core.buildContestReport(2026, 6, '__all__');
  const top2 = rep.rows.slice(0, 2).map(r => [r.place, r.seller, r.brands]);
  assert.deepStrictEqual(top2, [[1, 'Айгерим', 41], [2, 'Рауза', 40]]);
  const fifth = rep.rows.filter(r => r.place === 5).map(r => r.seller);
  assert.deepStrictEqual(fifth, ['Сауле Ж.', 'Зарина К.']);
  assert.strictEqual(rep.participants, 39);
});

test('после делёжа места следующее место пропускается', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const places = rep.rows.map(r => r.place);
  // 1,2,3,3,5 — четвёртого места нет
  assert.strictEqual(places[2], 3);
  assert.strictEqual(places[3], 3);
  assert.strictEqual(places[4], 5);
  // место никогда не убывает и не превышает номер строки
  rep.rows.forEach((r, i) => {
    assert.ok(r.place <= i + 1, 'место больше порядкового номера');
    if (i > 0) assert.ok(r.place >= rep.rows[i - 1].place, 'места пошли вспять');
  });
});

test('возврат снимает бренд, если продажа была единственной', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const zarina = rep.rows.find(r => r.seller === 'Зарина К.');
  // AZUMA продана один раз и в том же месяце возвращена
  assert.ok(!zarina.brandList.some(b => b.brand === 'AZUMA'),
    'возвращённый бренд остался в зачёте');
  // в списке брендов не должно быть нулей и минусов
  assert.ok(zarina.brandList.every(b => b.qty > 0), 'в brandList просочилось не-положительное количество');
  assert.strictEqual(zarina.brandList.length, zarina.brands, 'brands не совпадает с длиной brandList');
});

test('онлайн-продажи не идут в зачёт', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const margarita = rep.rows.find(r => r.seller === 'Маргарита Б.');
  // у неё 14 онлайн-продаж за июль, без них 38 брендов вместо 40
  assert.strictEqual(margarita.brands, 38);
});

test('магазин продавца — где у него больше всего продаж', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const byName = {};
  rep.rows.forEach(r => { byName[r.seller] = r.store; });
  assert.strictEqual(byName['Зарина К.'], 'Аутлет');
  assert.strictEqual(byName['Гаухар Е.'], 'Мира');
  // Магда работала в обеих точках Астаны — после объединения магазин один
  assert.strictEqual(byName['Магда'], 'Астана');
  // Above Астана не должен появиться ни у кого
  assert.ok(!Object.values(byName).includes('Above Астана'), 'Above Астана не объединился');
});

test('склеенные продавцы встречаются в рейтинге один раз', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const names = rep.rows.map(r => r.seller);
  assert.strictEqual(new Set(names).size, names.length, 'в рейтинге есть дубли продавцов');
  assert.ok(!names.includes('АСЕМГУЛЬ АСТАНА'));
  assert.ok(!names.includes('Жасмин Астана'));
  assert.ok(!names.includes('удаленный в'));
});

test('фильтр по магазину пересчитывает места внутри списка', () => {
  const rep = core.buildContestReport(2026, 7, 'Аутлет');
  assert.ok(rep.rows.length > 0);
  assert.ok(rep.rows.every(r => r.store === 'Аутлет'));
  assert.strictEqual(rep.rows[0].place, 1);
  assert.strictEqual(rep.rows[0].seller, 'Зарина К.');
  // число брендов от фильтра не меняется — меняются только места
  const all = core.buildContestReport(2026, 7, '__all__');
  const zAll = all.rows.find(r => r.seller === 'Зарина К.').brands;
  assert.strictEqual(rep.rows[0].brands, zAll);
});

test('бренды продавца отсортированы по убыванию количества', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const bl = rep.rows[0].brandList;
  for (let i = 1; i < bl.length; i++) {
    assert.ok(bl[i - 1].qty >= bl[i].qty, 'brandList не отсортирован');
  }
  assert.strictEqual(bl[0].brand, 'H&BLANE');
  assert.strictEqual(bl[0].qty, 11);
});

test('пустой период возвращает пустой отчёт, а не падает', () => {
  const rep = core.buildContestReport(2026, 1, '__all__');
  assert.deepStrictEqual(rep.rows, []);
  assert.strictEqual(rep.participants, 0);
  assert.strictEqual(rep.maxBrands, 0);
  assert.strictEqual(rep.leader, null);
});

test('sum — нетто за месяц, возврат уменьшает выручку', () => {
  const rep = core.buildContestReport(2026, 7, '__all__');
  const sumOf = name => rep.rows.find(r => r.seller === name).sum;
  // знак возврата уже вшит в salesAmount выгрузки, второй раз его переворачивать нельзя
  assert.strictEqual(sumOf('Зарина К.'), 4389500);
  assert.strictEqual(sumOf('Сулейменова Жанара'), 10674351);
  assert.strictEqual(sumOf('Гаухар Е.'), 7120100);
  assert.strictEqual(sumOf('Айгерим'), 8713800);
  assert.strictEqual(sumOf('Магда'), 12970893);

  // свойство, ловящее именно двойной переворот знака: у продавца с возвратами
  // нетто обязано быть меньше суммы одних только его продаж
  const own = {};
  core.contestRows(2026, 7).forEach(r => {
    const s = core.contestSeller(r.seller);
    if (!own[s]) own[s] = { sold: 0, returned: 0 };
    const a = Number(r.salesAmount) || 0;
    if (String(r.operation).trim() === 'Продажа') own[s].sold += a;
    else own[s].returned += a;
  });
  const withReturns = rep.rows.filter(r => own[r.seller].returned < 0);
  assert.strictEqual(withReturns.length, 25, 'изменилось число продавцов с возвратами за июль');
  withReturns.forEach(r => {
    assert.ok(r.sum < own[r.seller].sold,
      'у «' + r.seller + '» нетто ' + r.sum + ' не меньше суммы продаж ' + own[r.seller].sold +
      ' — возврат прибавил выручку вместо того, чтобы её убавить');
  });
});

test('фильтр по магазину понимает старое имя «Above Астана»', () => {
  const merged = core.buildContestReport(2026, 7, 'Астана');
  const legacy = core.buildContestReport(2026, 7, 'Above Астана');
  assert.ok(merged.rows.length > 0, 'по «Астана» не нашлось ни одного продавца');
  assert.deepStrictEqual(legacy.rows.map(r => r.seller), merged.rows.map(r => r.seller),
    'старое имя магазина отфильтровало не тех, кого объединённое');
  assert.ok(legacy.rows.every(r => r.store === 'Астана'));
  assert.strictEqual(legacy.rows[0].place, 1, 'места внутри магазина не пересчитались');
});

test('объём отобранных строк закреплён — фильтр не должен резать лишнее', () => {
  const jul = core.contestRows(2026, 7);
  assert.strictEqual(jul.length, 2155, 'изменился объём отбора за июль');
  assert.strictEqual(
    jul.filter(r => String(r.operation).trim() === 'Возврат').length, 68,
    'изменилось число возвратов за июль');
  const jun = core.contestRows(2026, 6);
  assert.strictEqual(jun.length, 2027, 'изменился объём отбора за июнь');
  assert.strictEqual(
    jun.filter(r => String(r.operation).trim() === 'Возврат').length, 67,
    'изменилось число возвратов за июнь');
});

test('матрица Аутлета: размерность и содержимое', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  assert.strictEqual(mx.sellers.length, 6, 'ожидалось 6 продавцов Аутлета');
  assert.strictEqual(mx.sellers[0].seller, 'Зарина К.');
  assert.strictEqual(mx.rows.length, 69, 'ожидалось 69 брендов в Аутлете');
  const first = mx.rows[0];
  assert.strictEqual(first.cells.length, mx.sellers.length, 'ширина строки не равна числу столбцов');
  assert.ok(first.total >= mx.rows[mx.rows.length - 1].total, 'бренды не отсортированы по убыванию');
});

test('итоговая строка матрицы сходится с рейтингом', () => {
  ['Аутлет', 'Астана', 'Мира', 'Абайка', 'Есентай', 'Above&Beyond'].forEach(store => {
    const mx = core.buildBrandMatrix(2026, 7, store);
    const rep = core.buildContestReport(2026, 7, store);
    assert.deepStrictEqual(mx.totals, rep.rows.map(r => r.brands),
      'итоги матрицы разошлись с рейтингом: ' + store);
    assert.deepStrictEqual(mx.sellers.map(s => s.seller), rep.rows.map(r => r.seller),
      'порядок столбцов разошёлся с рейтингом: ' + store);
  });
});

test('сумма ячеек строки равна total бренда', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  mx.rows.forEach(r => {
    const s = r.cells.reduce((a, b) => a + b, 0);
    assert.strictEqual(s, r.total, 'сумма ячеек не сошлась с total у ' + r.brand);
  });
});

test('число ненулевых ячеек в столбце равно числу брендов продавца', () => {
  const mx = core.buildBrandMatrix(2026, 7, 'Аутлет');
  mx.sellers.forEach((s, i) => {
    const filled = mx.rows.filter(r => r.cells[i] > 0).length;
    assert.strictEqual(filled, s.brands, 'столбец не сошёлся у ' + s.seller);
  });
});

test('матрица всей сети собирается целиком', () => {
  const mx = core.buildBrandMatrix(2026, 7, '__all__');
  assert.strictEqual(mx.sellers.length, 39);
  assert.strictEqual(mx.rows.length, 126, 'ожидалось 126 брендов по сети');
  assert.strictEqual(mx.totals[0], 42);
});

test('пустой период даёт пустую матрицу', () => {
  const mx = core.buildBrandMatrix(2026, 1, '__all__');
  assert.deepStrictEqual(mx.sellers, []);
  assert.deepStrictEqual(mx.rows, []);
  assert.deepStrictEqual(mx.totals, []);
});
