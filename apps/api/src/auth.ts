import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppError, ROLE_PERMISSIONS, can, toPublic, type Permission, type SignupMode, type User, type UserService } from '@partflow/core';

/**
 * Autentifikatsiya (kim?) va avtorizatsiya (nima qila oladi?).
 *
 * Sessiya: JWT (HS256) — HttpOnly + SameSite=Strict (+ HTTPS'da Secure) cookie ichida.
 *   payload: { sub: userId, ver: tokenVersion, role, iat, exp }
 * Har so'rovda foydalanuvchi bazadan tekshiriladi (qisqa keshi bilan): o'chirilgan/bloklangan
 * foydalanuvchi yoki tokenVersion o'zgargan bo'lsa (rol, parol almashgan) — token darhol yaroqsiz.
 * Login: IP va login bo'yicha 10 daqiqada 5 ta xato → 429.
 */
export interface AuthOptions {
  secret: string;
  users: UserService;
  ttlHours?: number;
  signupMode?: SignupMode;
}

const COOKIE = 'pf_session';
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 10 * 60_000;
const USER_CACHE_MS = 10_000;
const SIGNUPS_PER_HOUR = 5; // bitta IP'dan soatiga ko'pi bilan 5 ta ro'yxatdan o'tish

const b64url = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const JWT_HEADER = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));

interface Claims { sub: string; ver: number; role: string; iat: number; exp: number }

export function clientIp(req: IncomingMessage): string {
  // Render/boshqa proxy ortida haqiqiy IP — X-Forwarded-For ning birinchi qiymati
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket.remoteAddress || 'unknown';
}

const isHttps = (req: IncomingMessage) =>
  req.headers['x-forwarded-proto'] === 'https' || Boolean((req.socket as { encrypted?: boolean }).encrypted);

function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

/** Foydalanuvchi ma'lumoti + ruxsatlar ro'yxati (frontend UI'ni rolga moslash uchun). */
export const sessionView = (u: User) => ({ user: toPublic(u), permissions: ROLE_PERMISSIONS[u.role] });

export function createAuth(opts: AuthOptions) {
  const ttlSec = Math.floor((opts.ttlHours ?? 12) * 3600);
  const fails = new Map<string, { count: number; until: number }>();
  const cache = new Map<string, { user: User | null; at: number }>();
  const signups = new Map<string, { count: number; until: number }>();
  const signupMode: SignupMode = opts.signupMode ?? 'open';

  const sign = (data: string) => createHmac('sha256', opts.secret).update(data).digest('base64url');

  function issue(user: User): string {
    const now = Math.floor(Date.now() / 1000);
    const claims: Claims = { sub: user.id, ver: user.tokenVersion, role: user.role, iat: now, exp: now + ttlSec };
    const body = `${JWT_HEADER}.${b64url(JSON.stringify(claims))}`;
    return `${body}.${sign(body)}`;
  }

  function verify(token: string | null): Claims | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== JWT_HEADER) return null; // faqat HS256 ("alg: none" hujumi yo'q)
    const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
    const got = Buffer.from(parts[2]);
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
    try {
      const c = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Claims;
      return typeof c.sub === 'string' && Number.isInteger(c.ver) && c.exp > Date.now() / 1000 ? c : null;
    } catch {
      return null;
    }
  }

  async function loadUser(id: string): Promise<User | null> {
    const hit = cache.get(id);
    if (hit && Date.now() - hit.at < USER_CACHE_MS) return hit.user;
    const user = await opts.users.getActive(id);
    cache.set(id, { user, at: Date.now() });
    return user;
  }

  function setCookie(req: IncomingMessage, res: ServerResponse, value: string, maxAge: number) {
    const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
    if (isHttps(req)) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function checkRate(keys: string[]) {
    const now = Date.now();
    for (const k of keys) {
      const f = fails.get(k);
      if (f && f.until > now && f.count >= MAX_FAILS) {
        throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts, try later', { minutes: Math.ceil((f.until - now) / 60_000) });
      }
    }
  }
  function recordFail(keys: string[]) {
    const now = Date.now();
    for (const k of keys) {
      const cur = fails.get(k);
      const next = cur && cur.until > now ? cur : { count: 0, until: now + FAIL_WINDOW_MS };
      next.count++;
      fails.set(k, next);
    }
  }

  return {
    /** Cookie'dagi tokendan joriy foydalanuvchi (yoki null). */
    async currentUser(req: IncomingMessage): Promise<User | null> {
      const claims = verify(readCookie(req, COOKIE));
      if (!claims) return null;
      const user = await loadUser(claims.sub);
      return user && user.tokenVersion === claims.ver ? user : null;
    },

    /** Kirish majburiy; perm berilsa — ruxsat ham tekshiriladi. */
    async require(req: IncomingMessage, perm?: Permission): Promise<User> {
      const user = await this.currentUser(req);
      if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Login required');
      if (perm && !can(user.role, perm)) throw new AppError(403, 'FORBIDDEN', 'Permission denied', { perm });
      return user;
    },

    async login(req: IncomingMessage, res: ServerResponse, body: Record<string, unknown>) {
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const keys = [`ip:${clientIp(req)}`, `user:${username}`];
      checkRate(keys);
      let user: User;
      try {
        user = await opts.users.authenticate(username, body.password);
      } catch (err) {
        if (err instanceof AppError && err.code === 'INVALID_CREDENTIALS') recordFail(keys);
        throw err;
      }
      for (const k of keys) fails.delete(k);
      cache.delete(user.id);
      setCookie(req, res, issue(user), ttlSec);
      return sessionView(user);
    },

    /** Ro'yxatdan o'tish. open — darhol sessiya ochiladi; approval — { pending: true }. */
    async signup(req: IncomingMessage, res: ServerResponse, body: Record<string, unknown>) {
      if (signupMode === 'off') throw new AppError(403, 'SIGNUP_DISABLED', 'Self sign-up is disabled');
      const ip = clientIp(req);
      const now = Date.now();
      const s = signups.get(ip);
      if (s && s.until > now && s.count >= SIGNUPS_PER_HOUR) {
        throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many sign-ups, try later', { minutes: Math.ceil((s.until - now) / 60_000) });
      }
      const user = await opts.users.register(body, signupMode);
      const cur = s && s.until > now ? s : { count: 0, until: now + 3_600_000 };
      cur.count++;
      signups.set(ip, cur);
      if (!user.active) return { pending: true };
      setCookie(req, res, issue(user), ttlSec);
      return sessionView(user);
    },

    signupMode,

    logout(req: IncomingMessage, res: ServerResponse) {
      setCookie(req, res, '', 0);
      return { ok: true };
    },

    /** Parol almashganda: yangi token beriladi (joriy qurilma chiqib ketmaydi, boshqalari — chiqadi). */
    reissue(req: IncomingMessage, res: ServerResponse, user: User) {
      cache.delete(user.id);
      setCookie(req, res, issue(user), ttlSec);
    },

    /** Foydalanuvchi o'zgarganda keshni tozalash (rol/blok darhol kuchga kirsin). */
    invalidate(userId: string) {
      cache.delete(userId);
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;

export const randomPassword = () => randomBytes(9).toString('base64url');
export const randomSecret = () => randomBytes(32).toString('base64url');
