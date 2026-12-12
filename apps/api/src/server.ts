import { InventoryService, PASSWORD_MIN, UserService, seed } from '@partflow/core';
import { createRepository } from '@partflow/storage';
import { createApp } from './app.ts';
import { createAuth, randomPassword, randomSecret } from './auth.ts';
import { config } from './config.ts';

if (config.production && !config.sessionSecret) {
  console.error('SESSION_SECRET o\'rnatilmagan — production rejimida majburiy.');
  process.exit(1);
}

const repo = await createRepository(config.storage, { mongoUrl: config.mongoUrl, mongoDb: config.mongoDb });
const service = new InventoryService(repo);
const users = new UserService(repo);

// Birinchi admin (faqat bo'sh bazada)
if ((await users.list()).length === 0) {
  if (config.production && !config.adminPassword) {
    console.error('Bazada foydalanuvchi yo\'q va ADMIN_PASSWORD o\'rnatilmagan — birinchi admin uchun majburiy.');
    process.exit(1);
  }
  if (config.adminPassword && config.adminPassword.length < PASSWORD_MIN) {
    console.error(`\n  ADMIN_PASSWORD juda qisqa: kamida ${PASSWORD_MIN} belgi bo'lishi kerak (hozir ${config.adminPassword.length}).\n  .env faylida uzunroq parol yozing va qayta ishga tushiring.\n`);
    process.exit(1);
  }
  const password = config.adminPassword || randomPassword();
  await users.ensureBootstrapAdmin(config.adminUsername, password);
  console.log(`\n  Birinchi admin yaratildi: login "${config.adminUsername}"` +
    (config.adminPassword ? ' (parol — ADMIN_PASSWORD)' : `, parol: ${password}`) +
    '\n  Kirgandan keyin parolni almashtiring va boshqa foydalanuvchilarni /admin → Foydalanuvchilar bo\'limida qo\'shing.\n');
}

// Seed faqat bo'sh katalogga (Mongo'da har qayta ishga tushishda takrorlanmasin)
if (config.seed && (await service.listParts(true)).length === 0) await seed(service);

const auth = createAuth({ secret: config.sessionSecret || randomSecret(), users, ttlHours: config.sessionHours, signupMode: config.signupMode });

createApp(service, { webDir: config.webDir, storage: config.storage, log: true, auth, users })
  .listen(config.port, config.host, () => {
    console.log(`PartFlow ishga tushdi: http://localhost:${config.port}  (saqlash: ${config.storage}, ${config.mongoDb && config.storage === 'mongo' ? `baza: ${config.mongoDb}, ` : ''}ro'yxatdan o'tish: ${config.signupMode}, admin: /admin)`);
  });
