import { resolve } from 'node:path';
import type { StorageKind } from '@partflow/storage';
import { SIGNUP_MODES, type SignupMode } from '@partflow/core';

/**
 * Baza nomi: MONGO_DB → MONGO_URL ichidagi nom (…mongodb.net/PartFlow?...) → "partflow".
 * Diqqat: MongoDB nomlarda katta-kichik harfni farqlaydi ("PartFlow" ≠ "partflow").
 */
function mongoDbName(url: string, explicit?: string): string {
  if (explicit) return explicit;
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
    if (name) return name;
  } catch { /* URL bo'lmasa — standart nom */ }
  return 'partflow';
}

/** Barcha sozlamalar bir joyda, faqat muhit o'zgaruvchilaridan. */
const storage = (process.env.PARTFLOW_STORAGE ?? (process.env.MONGO_URL ? 'mongo' : 'memory')) as StorageKind;

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  storage,
  mongoUrl: process.env.MONGO_URL ?? '',
  mongoDb: mongoDbName(process.env.MONGO_URL ?? '', process.env.MONGO_DB),
  seed: process.env.PARTFLOW_SEED !== '0',
  webDir: resolve(process.env.PARTFLOW_WEB_DIR ?? resolve(import.meta.dirname, '../../web/public')),
  // Birinchi admin — faqat bazada birorta foydalanuvchi bo'lmaganda yaratiladi.
  // Parol bo'lmasa (faqat lokal) — tasodifiy parol yaratib, konsolga chiqaradi.
  adminUsername: (process.env.ADMIN_USERNAME ?? 'admin').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  // JWT imzosi kaliti. Production'da majburiy: aks holda har qayta ishga tushishda hamma chiqib ketadi.
  sessionSecret: process.env.SESSION_SECRET ?? '',
  sessionHours: Number(process.env.SESSION_HOURS ?? 12),
  // Ro'yxatdan o'tish: open (darhol ishlaydi) | approval (admin tasdiqlaydi) | off
  signupMode: (SIGNUP_MODES.includes(process.env.SIGNUP_MODE as SignupMode) ? process.env.SIGNUP_MODE : 'open') as SignupMode,
  production: process.env.NODE_ENV === 'production',
};
