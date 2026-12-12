import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, UserService, can, hashPassword, verifyPassword } from '../src/index.ts';
import { MemoryRepository } from '@partflow/storage';

const code = (c: string) => (e: unknown) => e instanceof AppError && e.code === c;

test('parol xeshi: to\'g\'ri/noto\'g\'ri, har safar boshqa tuz', async () => {
  const h1 = await hashPassword('secret-123');
  const h2 = await hashPassword('secret-123');
  assert.notEqual(h1, h2);
  assert.match(h1, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword('secret-123', h1), true);
  assert.equal(await verifyPassword('secret-124', h1), false);
  assert.equal(await verifyPassword('x', 'buzuq'), false);
});

test('rollar: ruxsatlar ierarxiyasi', () => {
  assert.equal(can('operator', 'movement:create'), true);
  assert.equal(can('operator', 'stock:adjust'), false);
  assert.equal(can('manager', 'stock:adjust'), true);
  assert.equal(can('manager', 'user:manage'), false);
  assert.equal(can('admin', 'user:manage'), true);
});

test('bootstrap admin faqat bo\'sh bazada', async () => {
  const s = new UserService(new MemoryRepository());
  assert.equal(await s.ensureBootstrapAdmin('admin', 'admin-pass-1'), true);
  assert.equal(await s.ensureBootstrapAdmin('admin2', 'admin-pass-2'), false);
  assert.equal((await s.list()).length, 1);
});

test('login: bir xil xato, nofaol foydalanuvchi, lastLoginAt', async () => {
  const s = new UserService(new MemoryRepository());
  await s.ensureBootstrapAdmin('admin', 'admin-pass-1');
  const admin = await s.authenticate('ADMIN ', 'admin-pass-1'); // katta harf/bo'sh joy farqi yo'q
  assert.ok(admin.lastLoginAt);
  await assert.rejects(s.authenticate('admin', 'wrong-pass'), code('INVALID_CREDENTIALS'));
  await assert.rejects(s.authenticate('nobody', 'wrong-pass'), code('INVALID_CREDENTIALS'));

  const op = await s.create({ username: 'ali', name: 'Ali', role: 'operator', password: 'operator-1' });
  await s.update(op.id, { active: false }, admin);
  await assert.rejects(s.authenticate('ali', 'operator-1'), code('USER_INACTIVE'));
  await assert.rejects(s.authenticate('ali', 'bad-password'), code('INVALID_CREDENTIALS')); // parol xato bo'lsa — nofaollik oshkor qilinmaydi
});

test('yaratish: validatsiya', async () => {
  const s = new UserService(new MemoryRepository());
  await assert.rejects(s.create({ username: 'a', role: 'operator', password: 'long-enough' }), code('INVALID_USERNAME'));
  await assert.rejects(s.create({ username: 'ali', role: 'boss', password: 'long-enough' }), code('INVALID'));
  await assert.rejects(s.create({ username: 'ali', role: 'operator', password: 'short' }), code('WEAK_PASSWORD'));
  const u = await s.create({ username: 'Ali.K', role: 'operator', password: 'long-enough' });
  assert.equal(u.username, 'ali.k');
  assert.equal(u.name, 'ali.k');
  assert.ok(!('passwordHash' in u) && !('tokenVersion' in u));
  await assert.rejects(s.create({ username: 'ali.k', role: 'operator', password: 'long-enough' }), code('USERNAME_TAKEN'));
});

test('tahrirlash: o\'zini o\'zgartira olmaydi, oxirgi admin himoyasi, tokenVersion', async () => {
  const repo = new MemoryRepository();
  const s = new UserService(repo);
  await s.ensureBootstrapAdmin('admin', 'admin-pass-1');
  const admin = (await repo.findUserByUsername('admin'))!;

  await assert.rejects(s.update(admin.id, { role: 'operator' }, admin), code('SELF_CHANGE'));
  await assert.rejects(s.update(admin.id, { active: false }, admin), code('SELF_CHANGE'));

  const boss = await s.create({ username: 'boss', role: 'admin', password: 'boss-pass-1' });
  const bossUser = (await repo.getUser(boss.id))!;
  // ikki admin bor — biri ikkinchisini pasaytira oladi
  await s.update(admin.id, { role: 'manager' }, bossUser);
  // endi boss — yagona admin; o'zini o'zgartira olmaydi, boshqa admin yo'q
  const adminNow = (await repo.getUser(admin.id))!;
  assert.equal(adminNow.tokenVersion, 1); // rol o'zgardi → sessiyalar bekor
  await s.update(admin.id, { name: 'Eski admin' }, bossUser);
  assert.equal((await repo.getUser(admin.id))!.tokenVersion, 1); // faqat ism — sessiya saqlanadi

});

test('oxirgi faol adminni o\'chirish mumkin emas', async () => {
  const repo = new MemoryRepository();
  const s = new UserService(repo);
  await s.ensureBootstrapAdmin('admin', 'admin-pass-1');
  const admin = (await repo.findUserByUsername('admin'))!;
  const mgr = await s.create({ username: 'mgr', role: 'manager', password: 'manager-1' });
  // menejerni admin qilib, keyin u birinchi adminni o'chiradi → OK (ikkinchi admin bor)
  await s.update(mgr.id, { role: 'admin' }, admin);
  const mgrUser = (await repo.getUser(mgr.id))!;
  await s.update(admin.id, { active: false }, mgrUser);
  // endi mgr yagona faol admin. Uni boshqa birov (masalan, yangi menejer) pasaytirishga urinsa — LAST_ADMIN
  const fake = { ...mgrUser, id: 'someone-else' };
  await assert.rejects(s.update(mgr.id, { role: 'operator' }, fake), code('LAST_ADMIN'));
});

test('o\'z parolini almashtirish', async () => {
  const repo = new MemoryRepository();
  const s = new UserService(repo);
  const u = await s.create({ username: 'ali', role: 'operator', password: 'old-password' });
  await assert.rejects(s.changeOwnPassword(u.id, 'wrong', 'new-password'), code('WRONG_PASSWORD'));
  await assert.rejects(s.changeOwnPassword(u.id, 'old-password', 'short'), code('WEAK_PASSWORD'));
  const updated = await s.changeOwnPassword(u.id, 'old-password', 'new-password');
  assert.equal(updated.tokenVersion, 1);
  await s.authenticate('ali', 'new-password');
  await assert.rejects(s.authenticate('ali', 'old-password'), code('INVALID_CREDENTIALS'));
});
