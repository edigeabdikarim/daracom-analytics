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
