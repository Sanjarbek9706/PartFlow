import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, InventoryService, SEED_PARTS, seed } from '../src/index.ts';
import { MemoryRepository } from '@partflow/storage';

const fresh = () => new InventoryService(new MemoryRepository());

test('seed: har bir detal minStock*2 qoldiq bilan', async () => {
  const s = fresh();
  await seed(s);
  const stock = await s.getStock();
  assert.equal(stock.length, SEED_PARTS.length);
  for (const row of stock) assert.equal(row.qty, row.part.minStock * 2);
  const pad = stock.find((r) => r.part.sku === 'BRK-PAD-F')!.part;
  assert.equal(pad.name, 'Front Brake Pad');
  assert.equal(pad.labels.ko.name, '전륜 브레이크 패드');
});

test('labels: bo\'sh maydonlar tashlanadi, noto\'g\'ri til kodi rad etiladi', async () => {
  const s = fresh();
  const p = await s.createPart({ sku: 'L1', name: 'Rear Brake Pad', labels: { ko: { name: '후륜 브레이크 패드', category: '' }, uz: { name: '' } } });
  assert.deepEqual(p.labels, { ko: { name: '후륜 브레이크 패드' } });
  await assert.rejects(s.createPart({ sku: 'L2', name: 'X', labels: { 'KO-kr!': { name: 'x' } } }), (e: unknown) => e instanceof AppError && e.code === 'INVALID');
  const u = await s.updatePart(p.id, { labels: { uz: { name: 'Orqa tormoz kolodkasi' } } });
  assert.deepEqual(u.labels, { uz: { name: 'Orqa tormoz kolodkasi' } });
});

test('chiqim qoldiqdan oshsa AppError 409, qoldiq o\'zgarmaydi', async () => {
  const s = fresh();
  const p = await s.createPart({ sku: 'X1', name: 'Test' });
  await s.recordMovement({ partId: p.id, type: 'IN', qty: 2 });
  await assert.rejects(s.recordMovement({ partId: p.id, type: 'OUT', qty: 3 }), (e: unknown) => e instanceof AppError && e.status === 409);
  const [row] = await s.getStock();
  assert.equal(row.qty, 2);
  assert.equal((await s.listMovements(p.id, 10)).length, 1);
});

test('qoldiq minStock ga teng yoki kam bo\'lsa low=true', async () => {
  const s = fresh();
  const p = await s.createPart({ sku: 'X2', name: 'Test', minStock: 3 });
  await s.recordMovement({ partId: p.id, type: 'IN', qty: 3 });
  assert.equal((await s.getStock())[0].low, true);
  await s.recordMovement({ partId: p.id, type: 'IN', qty: 1 });
  assert.equal((await s.getStock())[0].low, false);
});

test('AI tuzatish belgisi: taxmin ≠ tasdiqlangan detal', async () => {
  const s = fresh();
  const a = await s.createPart({ sku: 'A', name: 'A' });
  const b = await s.createPart({ sku: 'B', name: 'B' });
  const m1 = await s.recordMovement({ partId: a.id, type: 'IN', qty: 1, predictedPartId: a.id, confidence: 0.9 });
  const m2 = await s.recordMovement({ partId: a.id, type: 'IN', qty: 1, predictedPartId: b.id, confidence: 0.55 });
  const m3 = await s.recordMovement({ partId: a.id, type: 'IN', qty: 1 });
  assert.deepEqual([m1.corrected, m2.corrected, m3.corrected], [false, true, false]);
});

test('yangi detal: avtomatik artikul, boshlang\'ich miqdor, kim qo\'shgani', async () => {
  const s = fresh();
  const a = await s.createPart({ name: 'Rear Brake Pad', category: 'Brake System', initialQty: 6, createdBy: { id: 'u1', name: 'Ali' }, operator: 'Ali', userId: 'u1' });
  assert.equal(a.sku, 'BRA-001');
  assert.deepEqual(a.createdBy, { id: 'u1', name: 'Ali' });
  const b = await s.createPart({ name: 'Brake Hose', category: 'Brake System' });
  assert.equal(b.sku, 'BRA-002');
  assert.equal(b.createdBy, null);
  assert.equal((await s.createPart({ name: '와이퍼' })).sku, 'PRT-001'); // lotin harfi yo'q
  assert.equal((await s.createPart({ name: 'Oil', sku: 'X-9' })).sku, 'X-9');
  const stock = await s.getStock();
  assert.equal(stock.find((r) => r.part.id === a.id)!.qty, 6);
  const [m] = await s.listMovements(a.id, 5);
  assert.deepEqual([m.type, m.qty, m.operator, m.userId], ['IN', 6, 'Ali', 'u1']);
  // noto'g'ri boshlang'ich miqdor — detal ham yaratilmaydi
  await assert.rejects(s.createPart({ name: 'Bad', initialQty: -1 }), (e: unknown) => e instanceof AppError && e.code === 'INVALID');
  assert.ok(!(await s.listParts()).some((p) => p.name === 'Bad'));
});
