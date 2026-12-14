import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { resolve } from 'node:path';
import { InventoryService, UserService } from '@partflow/core';
import { MemoryRepository } from '@partflow/storage';
import { createApp } from '../src/app.ts';
import { createAuth } from '../src/auth.ts';

let server: Server;
let base = '';
let users: UserService;
const cookies: Record<'admin' | 'manager' | 'operator', string> = { admin: '', manager: '', operator: '' };

type Res = { status: number; data: any; setCookie: string | null };
const api = async (method: string, path: string, body?: unknown, cookie?: string, headers: Record<string, string> = {}): Promise<Res> => {
  const h: Record<string, string> = { ...headers };
  if (body) h['content-type'] = 'application/json';
  if (cookie) h.cookie = cookie;
  const res = await fetch(base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json(), setCookie: res.headers.get('set-cookie') };
};
const cookieOf = (r: Res) => r.setCookie!.split(';')[0];
const login = async (username: string, password: string, ip = '127.0.0.1') =>
  api('POST', '/api/auth/login', { username, password }, undefined, { 'x-forwarded-for': ip });
// Rol nomidan cookie
const as = (role: keyof typeof cookies) => cookies[role];

before(async () => {
  const repo = new MemoryRepository();
  users = new UserService(repo);
  await users.ensureBootstrapAdmin('admin', 'admin-pass-1');
  await users.create({ username: 'manager', name: 'Ombor boshlig\'i', role: 'manager', password: 'manager-pass' });
  await users.create({ username: 'ali', name: 'Ali Operator', role: 'operator', password: 'operator-pass' });

  server = createApp(new InventoryService(repo), {
    webDir: resolve(import.meta.dirname, '../../web/public'),
    storage: 'memory',
    log: false,
    auth: createAuth({ secret: 'test-secret', users }),
    users,
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  cookies.admin = cookieOf(await login('admin', 'admin-pass-1'));
  cookies.manager = cookieOf(await login('manager', 'manager-pass'));
  cookies.operator = cookieOf(await login('ali', 'operator-pass'));
});
after(() => server.close());

test('kirishsiz: faqat health/login ochiq, qolgani 401', async () => {
  assert.equal((await api('GET', '/api/health')).status, 200);
  for (const [m, p] of [['GET', '/api/parts'], ['GET', '/api/stock'], ['GET', '/api/movements'], ['POST', '/api/movements'], ['GET', '/api/users'], ['GET', '/api/auth/me']]) {
    const r = await api(m, p, m === 'POST' ? {} : undefined);
    assert.equal(r.status, 401, `${m} ${p}`);
    assert.equal(r.data.code, 'UNAUTHORIZED');
  }
});

test('login: cookie xususiyatlari, me, noto\'g\'ri parol', async () => {
  const ok = await login('ali', 'operator-pass', '10.0.0.1');
  assert.equal(ok.status, 200);
  assert.match(ok.setCookie ?? '', /pf_session=[\w-]+\.[\w-]+\.[\w-]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200/);
  assert.equal(ok.data.user.username, 'ali');
  assert.ok(!('passwordHash' in ok.data.user));
  assert.deepEqual(ok.data.permissions, ['stock:read', 'movement:create', 'part:create', 'sample:create']);

  const me = await api('GET', '/api/auth/me', undefined, as('manager'));
  assert.equal(me.data.user.role, 'manager');

  const bad = await login('ali', 'wrong', '10.0.0.2');
  assert.deepEqual([bad.status, bad.data.code], [401, 'INVALID_CREDENTIALS']);
  const unknown = await login('nobody', 'whatever', '10.0.0.2');
  assert.deepEqual([unknown.status, unknown.data.code], [401, 'INVALID_CREDENTIALS']); // bir xil javob
});

test('soxta va o\'zgartirilgan tokenlar rad etiladi', async () => {
  const [h, p, s] = as('operator').split('=')[1].split('.');
  // payload'da rolni admin qilishga urinish
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), role: 'admin' })).toString('base64url');
  assert.equal((await api('GET', '/api/users', undefined, `pf_session=${h}.${forged}.${s}`)).status, 401);
  // alg: none
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  assert.equal((await api('GET', '/api/auth/me', undefined, `pf_session=${none}.${p}.`)).status, 401);
  assert.equal((await api('GET', '/api/auth/me', undefined, 'pf_session=garbage')).status, 401);
});

test('avtorizatsiya: rollar bo\'yicha 403', async () => {
  const part = await api('POST', '/api/parts', { sku: 'AUTH-1', name: 'Test part' }, as('operator')); // operator detal qo'sha oladi
  assert.equal(part.status, 201);
  const id = part.data.id;

  // operator: kirim — ha; tahrir/inventarizatsiya/o'chirish/foydalanuvchilar — yo'q
  assert.equal((await api('POST', '/api/movements', { partId: id, type: 'IN', qty: 3 }, as('operator'))).status, 201);
  for (const [m, p, b] of [
    ['PATCH', `/api/parts/${id}`, { minStock: 1 }],
    ['DELETE', `/api/parts/${id}`, undefined],
    ['POST', `/api/admin/stock/${id}`, { qty: 9 }],
    ['DELETE', `/api/samples/${id}`, undefined],
    ['GET', '/api/users', undefined],
  ] as const) {
    const r = await api(m, p, b, as('operator'));
    assert.deepEqual([r.status, r.data.code], [403, 'FORBIDDEN'], `operator ${m} ${p}`);
  }
  // menejer: ombor boshqaruvi — ha; foydalanuvchilar — yo'q
  assert.equal((await api('PATCH', `/api/parts/${id}`, { minStock: 1 }, as('manager'))).status, 200);
  assert.equal((await api('POST', `/api/admin/stock/${id}`, { qty: 9 }, as('manager'))).status, 201);
  assert.equal((await api('GET', '/api/users', undefined, as('manager'))).status, 403);
  // admin — hammasi
  assert.equal((await api('GET', '/api/users', undefined, as('admin'))).status, 200);
});

test('yangi detal: createdBy sessiyadan, boshlang\'ich kirim', async () => {
  const p = await api('POST', '/api/parts', { name: 'Wiper Blade', category: 'Body', initialQty: 4, createdBy: { id: 'fake', name: 'Fake' } }, as('operator'));
  assert.equal(p.status, 201);
  assert.equal(p.data.sku, 'BOD-001');
  assert.equal(p.data.createdBy.name, 'Ali Operator');
  assert.notEqual(p.data.createdBy.id, 'fake');
  const row = (await api('GET', '/api/stock', undefined, as('operator'))).data.find((r: any) => r.part.id === p.data.id);
  assert.equal(row.qty, 4);
});

test('audit: kim yozgani sessiyadan olinadi, klient soxtalashtira olmaydi', async () => {
  const p = await api('POST', '/api/parts', { sku: 'AUD-1', name: 'Audit part' }, as('admin'));
  const m = await api('POST', '/api/movements', { partId: p.data.id, type: 'IN', qty: 2, operator: 'Boshqa odam', userId: 'fake' }, as('operator'));
  assert.equal(m.data.operator, 'Ali Operator');
  assert.notEqual(m.data.userId, 'fake');
  const s = await api('POST', `/api/admin/stock/${p.data.id}`, { qty: 5 }, as('manager'));
  assert.equal(s.data.operator, 'Ombor boshlig\'i');
});

test('to\'liq oqim: kirim → chiqim → qoldiq yetmasa 409 → tarix', async () => {
  const p = await api('POST', '/api/parts', { sku: 'BRK-PAD-F', name: 'Front Brake Pad', minStock: 2, unit: 'set' }, as('admin'));
  const id = p.data.id;
  const dup = await api('POST', '/api/parts', { sku: 'brk-pad-f', name: 'dublikat' }, as('admin'));
  assert.deepEqual([dup.status, dup.data.code], [409, 'DUPLICATE_SKU']);

  const inn = await api('POST', '/api/movements', { partId: id, type: 'IN', qty: 10, predictedPartId: id, confidence: 0.93 }, as('operator'));
  assert.deepEqual([inn.status, inn.data.balanceAfter, inn.data.corrected], [201, 10, false]);
  const out = await api('POST', '/api/movements', { partId: id, type: 'OUT', qty: 3, predictedPartId: 'boshqa', confidence: 0.6 }, as('operator'));
  assert.deepEqual([out.data.balanceAfter, out.data.corrected], [7, true]);

  const tooMuch = await api('POST', '/api/movements', { partId: id, type: 'OUT', qty: 8 }, as('operator'));
  assert.deepEqual([tooMuch.status, tooMuch.data.code], [409, 'INSUFFICIENT_STOCK']);
  assert.deepEqual(tooMuch.data.params, { name: 'Front Brake Pad', balance: 7, unit: 'set', qty: 8 });

  const row = (await api('GET', '/api/stock', undefined, as('operator'))).data.find((r: any) => r.part.id === id);
  assert.deepEqual([row.qty, row.low], [7, false]);
  const hist = await api('GET', `/api/movements?partId=${id}`, undefined, as('operator'));
  assert.deepEqual(hist.data.map((m: any) => m.type), ['OUT', 'IN']);
});

test('validatsiya', async () => {
  const id = (await api('POST', '/api/parts', { sku: 'FLT-OIL', name: 'Oil Filter' }, as('admin'))).data.id;
  for (const body of [{ type: 'X', qty: 1 }, { type: 'IN', qty: -1 }, { type: 'IN', qty: 1.5 }, { type: 'IN', qty: 1, confidence: 2 }]) {
    assert.equal((await api('POST', '/api/movements', { partId: id, ...body }, as('operator'))).status, 400);
  }
  assert.equal((await api('POST', '/api/movements', { partId: 'yoq', type: 'IN', qty: 1 }, as('operator'))).status, 404);
  const bad = await fetch(base + '/api/parts', { method: 'POST', body: '{buzuq', headers: { 'content-type': 'application/json', cookie: as('admin') } });
  assert.equal(bad.status, 400);
});

test('AI namunalar', async () => {
  const p = await api('POST', '/api/parts', { sku: 'BRK-DSC', name: 'Brake Disc' }, as('admin'));
  const vec = Array.from({ length: 1024 }, (_, i) => Math.sin(i));
  assert.equal((await api('POST', '/api/samples', { partId: p.data.id, vector: vec }, as('operator'))).status, 201);
  assert.equal((await api('POST', '/api/samples', { partId: p.data.id, vector: vec.slice(0, 512) }, as('operator'))).status, 400);
  assert.equal((await api('DELETE', `/api/samples/${p.data.id}`, undefined, as('manager'))).data.deleted, 1);
});

test('menejer: inventarizatsiya, arxivlash, tiklash, o\'chirish', async () => {
  const id = (await api('POST', '/api/parts', { sku: 'ADM-1', name: 'Admin test' }, as('manager'))).data.id;
  const s1 = await api('POST', `/api/admin/stock/${id}`, { qty: 12 }, as('manager'));
  assert.deepEqual([s1.data.type, s1.data.qty, s1.data.balanceAfter], ['IN', 12, 12]);
  const s2 = await api('POST', `/api/admin/stock/${id}`, { qty: 7 }, as('manager'));
  assert.deepEqual([s2.data.type, s2.data.qty, s2.data.balanceAfter], ['OUT', 5, 7]);
  assert.equal((await api('POST', `/api/admin/stock/${id}`, { qty: 7 }, as('manager'))).data.code, 'NO_CHANGE');

  assert.equal((await api('DELETE', `/api/parts/${id}`, undefined, as('manager'))).data.result, 'archived');
  assert.ok(!(await api('GET', '/api/parts', undefined, as('operator'))).data.some((x: any) => x.id === id));
  await api('PATCH', `/api/parts/${id}`, { archived: false }, as('manager'));
  assert.ok((await api('GET', '/api/parts', undefined, as('operator'))).data.some((x: any) => x.id === id));

  const fresh = await api('POST', '/api/parts', { sku: 'ADM-2', name: 'Empty' }, as('manager'));
  assert.equal((await api('DELETE', `/api/parts/${fresh.data.id}`, undefined, as('manager'))).data.result, 'deleted');
});

test('foydalanuvchilar: yaratish, rolni o\'zgartirish sessiyani bekor qiladi, bloklash', async () => {
  const created = await api('POST', '/api/users', { username: 'vali', name: 'Vali', role: 'operator', password: 'vali-pass-1' }, as('admin'));
  assert.equal(created.status, 201);
  const vali = cookieOf(await login('vali', 'vali-pass-1', '10.0.1.1'));
  assert.equal((await api('GET', '/api/auth/me', undefined, vali)).status, 200);

  // rol o'zgarsa — eski token yaroqsiz (keshni ham tozalaydi)
  await api('PATCH', `/api/users/${created.data.id}`, { role: 'manager' }, as('admin'));
  assert.equal((await api('GET', '/api/auth/me', undefined, vali)).status, 401);
  const vali2 = cookieOf(await login('vali', 'vali-pass-1', '10.0.1.1'));
  assert.equal((await api('GET', '/api/auth/me', undefined, vali2)).data.user.role, 'manager');

  // bloklash — darhol chiqarib yuboriladi, qayta kira olmaydi
  await api('PATCH', `/api/users/${created.data.id}`, { active: false }, as('admin'));
  assert.equal((await api('GET', '/api/auth/me', undefined, vali2)).status, 401);
  const blocked = await login('vali', 'vali-pass-1', '10.0.1.1');
  assert.deepEqual([blocked.status, blocked.data.code], [403, 'USER_INACTIVE']);

  // admin o'zini o'zgartira olmaydi; ro'yxatda parol xeshi yo'q
  const me = (await api('GET', '/api/auth/me', undefined, as('admin'))).data.user;
  assert.equal((await api('PATCH', `/api/users/${me.id}`, { role: 'operator' }, as('admin'))).data.code, 'SELF_CHANGE');
  const list = (await api('GET', '/api/users', undefined, as('admin'))).data;
  assert.ok(list.every((u: any) => !('passwordHash' in u) && !('tokenVersion' in u)));
});

test('o\'z parolini almashtirish: boshqa sessiyalar chiqadi, joriysi qoladi', async () => {
  await api('POST', '/api/users', { username: 'sami', role: 'operator', password: 'sami-pass-1' }, as('admin'));
  const phone = cookieOf(await login('sami', 'sami-pass-1', '10.0.2.1'));
  const laptop = cookieOf(await login('sami', 'sami-pass-1', '10.0.2.2'));
  const bad = await api('POST', '/api/auth/password', { current: 'wrong', next: 'sami-pass-2' }, laptop);
  assert.equal(bad.data.code, 'WRONG_PASSWORD');
  const ok = await api('POST', '/api/auth/password', { current: 'sami-pass-1', next: 'sami-pass-2' }, laptop);
  assert.equal(ok.status, 200);
  const laptopNew = cookieOf(ok);
  assert.equal((await api('GET', '/api/auth/me', undefined, laptopNew)).status, 200);
  assert.equal((await api('GET', '/api/auth/me', undefined, phone)).status, 401);
});

test('brute-force: IP va login bo\'yicha 429', async () => {
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await login('ali', 'x', '10.9.9.9')).status;
  assert.equal(last, 429);
  // boshqa IP'dan ham shu login bloklangan
  assert.equal((await login('ali', 'operator-pass', '10.9.9.8')).status, 429);
  // boshqa login + boshqa IP — ta'sirlanmaydi
  assert.equal((await login('manager', 'manager-pass', '10.9.9.7')).status, 200);
});

test('logout cookie\'ni o\'chiradi; statik fayllar ochiq, yo\'l himoyasi', async () => {
  const out = await api('POST', '/api/auth/logout', {});
  assert.match(out.setCookie ?? '', /pf_session=; .*Max-Age=0/);
  for (const p of ['/', '/login', '/admin']) assert.equal((await fetch(base + p)).status, 200, p);
  assert.notEqual((await fetch(base + '/..%2f..%2fpackage.json')).status, 200);
});

test('bitta AI namunani o\'chirish: egasi — ha, boshqa operator — yo\'q, menejer — ha', async () => {
  const p = await api('POST', '/api/parts', { name: 'Sample target' }, as('admin'));
  const vec = Array.from({ length: 1024 }, (_, i) => Math.cos(i));
  const mine = await api('POST', '/api/samples', { partId: p.data.id, vector: vec, createdBy: 'fake' }, as('operator'));
  assert.equal(mine.status, 201);
  assert.notEqual(mine.data.createdBy, 'fake'); // sessiyadan olinadi
  const byMgr = await api('POST', '/api/samples', { partId: p.data.id, vector: vec }, as('manager'));

  // boshqa operator
  await api('POST', '/api/users', { username: 'otherop', role: 'operator', password: 'other-pass-1' }, as('admin'));
  const other = (await login('otherop', 'other-pass-1', '10.3.3.3')).setCookie!.split(';')[0];
  const denied = await api('DELETE', `/api/samples/item/${mine.data.id}`, undefined, other);
  assert.deepEqual([denied.status, denied.data.code], [403, 'FORBIDDEN']);
  // operator — menejer olgan namunani o'chira olmaydi
  assert.equal((await api('DELETE', `/api/samples/item/${byMgr.data.id}`, undefined, as('operator'))).status, 403);
  // egasi o'chiradi
  const ok = await api('DELETE', `/api/samples/item/${mine.data.id}`, undefined, as('operator'));
  assert.deepEqual(ok.data, { deleted: 1, partId: p.data.id });
  assert.equal((await api('DELETE', `/api/samples/item/${mine.data.id}`, undefined, as('operator'))).status, 404);
  // menejer — istalganini
  assert.equal((await api('DELETE', `/api/samples/item/${byMgr.data.id}`, undefined, as('manager'))).status, 200);
});

test('detal rasmi: birinchisi saqlanadi, operator almashtira olmaydi, menejer — ha', async () => {
  const p = await api('POST', '/api/parts', { name: 'Photo target' }, as('admin'));
  const img1 = 'data:image/jpeg;base64,' + Buffer.from('first-photo').toString('base64');
  const img2 = 'data:image/jpeg;base64,' + Buffer.from('second-photo').toString('base64');
  const first = await api('POST', `/api/parts/${p.data.id}/photo`, { photo: img1 }, as('operator'));
  assert.deepEqual([first.status, first.data.updated, first.data.part.photo], [200, true, img1]);
  const again = await api('POST', `/api/parts/${p.data.id}/photo`, { photo: img2 }, as('operator'));
  assert.deepEqual([again.data.updated, again.data.part.photo], [false, img1]); // birinchisi qoladi
  const mgr = await api('POST', `/api/parts/${p.data.id}/photo`, { photo: img2 }, as('manager'));
  assert.equal(mgr.data.part.photo, img2);
  // ro'yxatda ham ko'rinadi
  assert.equal((await api('GET', '/api/parts', undefined, as('operator'))).data.find((x: any) => x.id === p.data.id).photo, img2);
  // validatsiya: rasm bo'lmagan matn, juda katta, javascript: URL
  for (const bad of ['hello', 'data:text/html;base64,PHNjcmlwdD4=', 'javascript:alert(1)', 'data:image/jpeg;base64,' + 'A'.repeat(50_000)]) {
    assert.equal((await api('POST', `/api/parts/${p.data.id}/photo`, { photo: bad }, as('manager'))).status, 400);
  }
  // o'chirish — faqat menejer
  assert.equal((await api('POST', `/api/parts/${p.data.id}/photo`, { photo: null }, as('operator'))).status, 403);
  assert.equal((await api('POST', `/api/parts/${p.data.id}/photo`, { photo: null }, as('manager'))).data.part.photo, null);
});
