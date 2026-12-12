import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { resolve } from 'node:path';
import { InventoryService, UserService, type SignupMode } from '@partflow/core';
import { MemoryRepository } from '@partflow/storage';
import { createApp } from '../src/app.ts';
import { createAuth } from '../src/auth.ts';

const servers: Server[] = [];
after(() => servers.forEach((s) => s.close()));

/** Berilgan rejimdagi alohida server: { call, base } */
async function start(mode: SignupMode) {
  const repo = new MemoryRepository();
  const users = new UserService(repo);
  await users.ensureBootstrapAdmin('admin', 'admin-pass-1');
  const server = createApp(new InventoryService(repo), {
    webDir: resolve(import.meta.dirname, '../../web/public'),
    storage: 'memory', log: false, users,
    auth: createAuth({ secret: 's', users, signupMode: mode }),
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, cookie?: string, ip = '10.0.0.1') => {
    const h: Record<string, string> = { 'x-forwarded-for': ip };
    if (body) h['content-type'] = 'application/json';
    if (cookie) h.cookie = cookie;
    const r = await fetch(base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json() as any, cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  return call;
}

test('open: darhol kiradi, rol har doim operator', async () => {
  const call = await start('open');
  assert.equal((await call('GET', '/api/auth/config')).data.signup, 'open');
  const r = await call('POST', '/api/auth/signup', { username: 'Jasur', name: 'Jasur', password: 'jasur-pass', role: 'admin' });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.username, 'jasur');
  assert.equal(r.data.user.role, 'operator'); // klient "admin" so'radi — e'tiborsiz
  assert.ok(r.cookie?.startsWith('pf_session='));
  assert.equal((await call('GET', '/api/stock', undefined, r.cookie)).status, 200);
  assert.equal((await call('GET', '/api/users', undefined, r.cookie)).status, 403);

  const dup = await call('POST', '/api/auth/signup', { username: 'jasur', password: 'another-pass' });
  assert.deepEqual([dup.status, dup.data.code], [409, 'USERNAME_TAKEN']);
  const weak = await call('POST', '/api/auth/signup', { username: 'newbie', password: '123' });
  assert.equal(weak.data.code, 'WEAK_PASSWORD');
});

test('approval: admin tasdiqlamaguncha kira olmaydi', async () => {
  const call = await start('approval');
  const r = await call('POST', '/api/auth/signup', { username: 'kamol', name: 'Kamol', password: 'kamol-pass' });
  assert.deepEqual([r.status, r.data], [201, { pending: true }]);
  assert.equal(r.cookie, undefined);

  const early = await call('POST', '/api/auth/login', { username: 'kamol', password: 'kamol-pass' });
  assert.deepEqual([early.status, early.data.code], [403, 'PENDING_APPROVAL']);

  const admin = (await call('POST', '/api/auth/login', { username: 'admin', password: 'admin-pass-1' })).cookie;
  const list = (await call('GET', '/api/users', undefined, admin)).data;
  const kamol = list.find((u: any) => u.username === 'kamol');
  assert.deepEqual([kamol.active, kamol.pendingApproval], [false, true]);

  const approved = await call('PATCH', `/api/users/${kamol.id}`, { active: true }, admin);
  assert.deepEqual([approved.data.active, approved.data.pendingApproval], [true, false]);
  assert.equal((await call('POST', '/api/auth/login', { username: 'kamol', password: 'kamol-pass' })).status, 200);

  // keyinroq bloklansa — endi "tasdiq kutilmoqda" emas, "bloklangan"
  await call('PATCH', `/api/users/${kamol.id}`, { active: false }, admin);
  assert.equal((await call('POST', '/api/auth/login', { username: 'kamol', password: 'kamol-pass' })).data.code, 'USER_INACTIVE');
});

test('off: ro\'yxatdan o\'tish yopiq', async () => {
  const call = await start('off');
  assert.equal((await call('GET', '/api/auth/config')).data.signup, 'off');
  const r = await call('POST', '/api/auth/signup', { username: 'x-user', password: 'long-password' });
  assert.deepEqual([r.status, r.data.code], [403, 'SIGNUP_DISABLED']);
});

test('limit: bitta IP\'dan soatiga 5 ta', async () => {
  const call = await start('open');
  for (let i = 0; i < 5; i++) {
    assert.equal((await call('POST', '/api/auth/signup', { username: `bot${i}`, password: 'bot-password' }, undefined, '10.7.7.7')).status, 201);
  }
  const sixth = await call('POST', '/api/auth/signup', { username: 'bot5', password: 'bot-password' }, undefined, '10.7.7.7');
  assert.deepEqual([sixth.status, sixth.data.code], [429, 'TOO_MANY_ATTEMPTS']);
  assert.equal((await call('POST', '/api/auth/signup', { username: 'human', password: 'human-pass' }, undefined, '10.7.7.8')).status, 201);
});
