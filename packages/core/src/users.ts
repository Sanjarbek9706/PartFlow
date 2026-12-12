import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { AppError } from './errors.ts';
import type { Repository } from './repository.ts';

// ---------------------------------------------------------------------------
// Rollar va ruxsatlar (RBAC). Marshrutlar rolni emas, RUXSATNI tekshiradi —
// yangi rol qo'shish uchun faqat shu jadvalni o'zgartirish kifoya.
// ---------------------------------------------------------------------------
export type Role = 'admin' | 'manager' | 'operator';
export const ROLES: readonly Role[] = ['admin', 'manager', 'operator'];

export type Permission =
  | 'stock:read'       // katalog, qoldiq, tarix, AI namunalarni ko'rish
  | 'movement:create'  // kirim/chiqim yozish
  | 'part:create'      // skanerdan yangi detal qo'shish
  | 'sample:create'    // AI o'qitish
  | 'part:update'      // detalni tahrirlash / tiklash
  | 'part:delete'      // detalni o'chirish / arxivlash
  | 'stock:adjust'     // inventarizatsiya, admin kirim/chiqimi
  | 'sample:delete'    // AI namunalarni o'chirish
  | 'user:manage';     // foydalanuvchilar boshqaruvi

const OPERATOR: Permission[] = ['stock:read', 'movement:create', 'part:create', 'sample:create'];
const MANAGER: Permission[] = [...OPERATOR, 'part:update', 'part:delete', 'stock:adjust', 'sample:delete'];
const ADMIN: Permission[] = [...MANAGER, 'user:manage'];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = { operator: OPERATOR, manager: MANAGER, admin: ADMIN };
export const can = (role: Role, perm: Permission) => ROLE_PERMISSIONS[role]?.includes(perm) ?? false;

export interface User {
  id: string;
  username: string;        // kichik harflarda, noyob
  name: string;            // ko'rsatiladigan ism (tarixga yoziladi)
  role: Role;
  active: boolean;
  passwordHash: string;    // scrypt$N$r$p$salt$hash
  tokenVersion: number;    // oshirilsa — barcha eski sessiyalar bekor bo'ladi
  createdAt: string;
  lastLoginAt: string | null;
  pendingApproval?: boolean; // o'zi ro'yxatdan o'tgan, admin tasdig'ini kutmoqda (approval rejimi)
}
export type PublicUser = Omit<User, 'passwordHash' | 'tokenVersion'>;
export const toPublic = ({ passwordHash, tokenVersion, ...u }: User): PublicUser => u;

// ---------------------------------------------------------------------------
// Parol xeshlash: scrypt (Node ichida, qo'shimcha paketsiz), har parolga alohida tuz.
// ---------------------------------------------------------------------------
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const scrypt = (pw: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((ok, fail) => scryptCb(pw, salt, keylen, opts, (err, key) => (err ? fail(err) : ok(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, saltB64, keyB64] = stored.split('$');
  if (algo !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64url');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64url'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return timingSafeEqual(key, expected);
}

// Foydalanuvchi topilmaganda ham xuddi shuncha vaqt sarflash uchun (username'ni taxmin qilib bo'lmasin)
let dummyHash: Promise<string> | null = null;
const burnTime = async (pw: string) => { dummyHash ??= hashPassword('dummy-password'); await verifyPassword(pw, await dummyHash); };

export const PASSWORD_MIN = 8;

/** Ro'yxatdan o'tish rejimi: open — darhol ishlaydi; approval — admin tasdiqlaydi; off — faqat admin qo'shadi. */
export type SignupMode = 'open' | 'approval' | 'off';
export const SIGNUP_MODES: readonly SignupMode[] = ['open', 'approval', 'off'];
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

function checkPassword(pw: unknown): string {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN || pw.length > 200) {
    throw new AppError(400, 'WEAK_PASSWORD', `Password must be at least ${PASSWORD_MIN} characters`, { min: PASSWORD_MIN });
  }
  return pw;
}
function checkRole(r: unknown): Role {
  if (!ROLES.includes(r as Role)) throw new AppError(400, 'INVALID', 'Unknown role', { field: 'role' });
  return r as Role;
}
function checkName(n: unknown, fallback: string): string {
  if (n === undefined || n === null || n === '') return fallback;
  if (typeof n !== 'string' || n.trim().length > 60) throw new AppError(400, 'INVALID', 'Invalid name', { field: 'name' });
  return n.trim() || fallback;
}

// ---------------------------------------------------------------------------
export class UserService {
  private repo: Repository;
  constructor(repo: Repository) {
    this.repo = repo;
  }

  /** Bazada birorta foydalanuvchi bo'lmasa — birinchi adminni yaratadi. */
  async ensureBootstrapAdmin(username: string, password: string): Promise<boolean> {
    if ((await this.repo.listUsers()).length > 0) return false;
    await this.insert({ username, name: 'Administrator', role: 'admin', password });
    return true;
  }

  async list(): Promise<PublicUser[]> {
    return (await this.repo.listUsers()).map(toPublic);
  }

  /** Sessiya tekshiruvi uchun: faol foydalanuvchi yoki null. */
  async getActive(id: string): Promise<User | null> {
    const u = await this.repo.getUser(id);
    return u && u.active ? u : null;
  }

  /** Login. Noma'lum login va noto'g'ri parol — bir xil xato (qaysi biri noto'g'riligini oshkor qilmaymiz). */
  async authenticate(usernameRaw: unknown, password: unknown): Promise<User> {
    const username = typeof usernameRaw === 'string' ? usernameRaw.trim().toLowerCase() : '';
    const pw = typeof password === 'string' ? password : '';
    const user = username ? await this.repo.findUserByUsername(username) : null;
    if (!user) {
      await burnTime(pw);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
    }
    if (!(await verifyPassword(pw, user.passwordHash))) throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
    if (!user.active) {
      if (user.pendingApproval) throw new AppError(403, 'PENDING_APPROVAL', 'Account is waiting for admin approval');
      throw new AppError(403, 'USER_INACTIVE', 'Account is deactivated');
    }
    const updated = { ...user, lastLoginAt: new Date().toISOString() };
    await this.repo.updateUser(updated);
    return updated;
  }

  /**
   * O'zi ro'yxatdan o'tish. Rol har doim — operator (klient boshqa rol so'ray olmaydi).
   * approval rejimida akkaunt nofaol yaratiladi va admin tasdig'ini kutadi.
   */
  async register(input: Record<string, unknown>, mode: SignupMode): Promise<User> {
    if (mode === 'off') throw new AppError(403, 'SIGNUP_DISABLED', 'Self sign-up is disabled');
    const user = await this.insert({ username: input.username, name: input.name, role: 'operator', password: input.password });
    if (mode === 'approval') {
      const pending = { ...user, active: false, pendingApproval: true };
      await this.repo.updateUser(pending);
      return pending;
    }
    return user;
  }

  async create(input: Record<string, unknown>): Promise<PublicUser> {
    return toPublic(await this.insert({
      username: input.username,
      name: input.name,
      role: input.role,
      password: input.password,
    }));
  }

  /**
   * Admin tomonidan tahrirlash: ism, rol, faollik, parolni tiklash.
   * Rol/faollik/parol o'zgarsa — foydalanuvchining barcha sessiyalari bekor qilinadi.
   */
  async update(id: string, input: Record<string, unknown>, actor: User): Promise<PublicUser> {
    const user = await this.repo.getUser(id);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
    const next: User = { ...user };
    let revoke = false;

    if (input.name !== undefined) next.name = checkName(input.name, user.username);
    if (input.role !== undefined) {
      next.role = checkRole(input.role);
      revoke ||= next.role !== user.role;
    }
    if (input.active !== undefined) {
      if (typeof input.active !== 'boolean') throw new AppError(400, 'INVALID', 'Invalid active flag', { field: 'active' });
      next.active = input.active;
      if (input.active) next.pendingApproval = false; // faollashtirish = tasdiqlash
      revoke ||= next.active !== user.active;
    }
    if (input.password !== undefined) {
      next.passwordHash = await hashPassword(checkPassword(input.password));
      revoke = true;
    }

    // O'zini bloklab yoki o'z adminligini olib qo'ymasin
    if (user.id === actor.id && (next.role !== user.role || next.active !== user.active)) {
      throw new AppError(400, 'SELF_CHANGE', 'You cannot change your own role or status');
    }
    // Kamida bitta faol admin qolishi shart
    const wasAdmin = user.role === 'admin' && user.active;
    const isAdmin = next.role === 'admin' && next.active;
    if (wasAdmin && !isAdmin) {
      const admins = (await this.repo.listUsers()).filter((u) => u.role === 'admin' && u.active);
      if (admins.length <= 1) throw new AppError(409, 'LAST_ADMIN', 'At least one active admin is required');
    }

    if (revoke) next.tokenVersion = user.tokenVersion + 1;
    await this.repo.updateUser(next);
    return toPublic(next);
  }

  /** Foydalanuvchi o'z parolini almashtiradi (joriy parol kerak). Boshqa qurilmalardagi sessiyalar bekor bo'ladi. */
  async changeOwnPassword(id: string, current: unknown, nextPw: unknown): Promise<User> {
    const user = await this.repo.getUser(id);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
    if (!(await verifyPassword(typeof current === 'string' ? current : '', user.passwordHash))) {
      throw new AppError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
    }
    const updated = { ...user, passwordHash: await hashPassword(checkPassword(nextPw)), tokenVersion: user.tokenVersion + 1 };
    await this.repo.updateUser(updated);
    return updated;
  }

  private async insert(input: { username: unknown; name: unknown; role: unknown; password: unknown }): Promise<User> {
    const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    if (!USERNAME_RE.test(username)) throw new AppError(400, 'INVALID_USERNAME', 'Username: 3-32 chars, a-z 0-9 . _ -');
    if (await this.repo.findUserByUsername(username)) throw new AppError(409, 'USERNAME_TAKEN', `Username "${username}" is taken`, { username });
    const user: User = {
      id: randomUUID(),
      username,
      name: checkName(input.name, username),
      role: checkRole(input.role),
      active: true,
      passwordHash: await hashPassword(checkPassword(input.password)),
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
    await this.repo.insertUser(user);
    return user;
  }
}
