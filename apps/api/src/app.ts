import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { AppError, can, type InventoryService, type Permission, type User, type UserService } from '@partflow/core';
import { sessionView, type Auth } from './auth.ts';

interface Ctx { req: IncomingMessage; res: ServerResponse; params: Record<string, string>; query: URLSearchParams; body: any; user: User }
type Handler = (ctx: Ctx) => unknown;
/**
 * public — kirishsiz ochiq (health, login).
 * perm   — shu ruxsat kerak. Ikkalasi ham bo'lmasa — istalgan kirgan foydalanuvchi.
 */
interface RouteOpts { status?: number; public?: boolean; perm?: Permission }
interface Route { method: string; pattern: RegExp; keys: string[]; handler: Handler; status: number; public: boolean; perm?: Permission }

const MAX_BODY = 1_000_000; // 1 MB: embedding vektori ~20-30 KB
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
};
// Barcha javoblarga qo'shiladigan xavfsizlik sarlavhalari
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
};

/** Juda kichik router: Express'ga o'tish kerak bo'lsa, marshrutlar 1:1 ko'chadi. */
class Router {
  routes: Route[] = [];
  add(method: string, path: string, handler: Handler, opts: RouteOpts = {}) {
    const keys: string[] = [];
    const pattern = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
    this.routes.push({ method, pattern, keys, handler, status: opts.status ?? 200, public: opts.public ?? false, perm: opts.perm });
  }
  match(method: string, path: string) {
    for (const r of this.routes) {
      if (r.method !== method) continue;
      const m = r.pattern.exec(path);
      if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
    }
    return null;
  }
}

function readJson(req: IncomingMessage): Promise<any> {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) { fail(new AppError(413, 'TOO_LARGE', 'Request body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return ok({});
      try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { fail(new AppError(400, 'BAD_JSON', 'Invalid JSON')); }
    });
    req.on('error', fail);
  });
}

function send(res: ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

// Qisqa manzillar: /admin → admin.html
const ALIASES: Record<string, string> = { '/': '/index.html', '/admin': '/admin.html', '/login': '/login.html' };

async function serveStatic(webDir: string, path: string, res: ServerResponse) {
  const rel = normalize(ALIASES[path] ?? path).replace(/^(\.\.[/\\])+/, '');
  const file = join(webDir, rel);
  if (!file.startsWith(webDir + sep)) return send(res, 403, { error: 'Forbidden', code: 'FORBIDDEN' });
  try {
    const data = await readFile(file);
    const ext = extname(file);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': MIME[ext] ?? 'application/octet-stream',
      // HTML/JS doim yangi (deploydan keyin eski kod qolmasin), qolganlari 1 soat
      'cache-control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(data);
  } catch {
    send(res, 404, { error: 'Not found', code: 'NOT_FOUND' });
  }
}

export interface AppOptions {
  webDir: string;      // brauzer fayllari (apps/web/public)
  storage: string;     // health uchun
  log: boolean;
  auth: Auth;
  users: UserService;
}

export function createApp(service: InventoryService, opts: AppOptions) {
  const r = new Router();
  const { auth, users } = opts;
  // Kim yozgani — klientdan emas, sessiyadan olinadi (audit soxtalashtirilmasin)
  const who = (u: User) => ({ operator: u.name || u.username, userId: u.id });

  r.add('GET', '/api/health', () => ({ ok: true, storage: opts.storage, time: new Date().toISOString() }), { public: true });

  // ---- Sessiya ----
  r.add('POST', '/api/auth/login', ({ req, res, body }) => auth.login(req, res, body), { public: true });
  r.add('POST', '/api/auth/logout', ({ req, res }) => auth.logout(req, res), { public: true });
  r.add('POST', '/api/auth/signup', ({ req, res, body }) => auth.signup(req, res, body), { public: true, status: 201 });
  r.add('GET', '/api/auth/config', () => ({ signup: auth.signupMode }), { public: true });
  r.add('GET', '/api/auth/me', ({ user }) => sessionView(user));
  r.add('POST', '/api/auth/password', async ({ req, res, body, user }) => {
    const updated = await users.changeOwnPassword(user.id, body.current, body.next);
    auth.reissue(req, res, updated);
    return { ok: true };
  });

  // ---- Ombor: o'qish (har qanday kirgan foydalanuvchi) ----
  r.add('GET', '/api/parts', () => service.listParts(), { perm: 'stock:read' });
  r.add('GET', '/api/stock', () => service.getStock(), { perm: 'stock:read' });
  r.add('GET', '/api/movements', ({ query }) => service.listMovements(query.get('partId') ?? undefined, Number(query.get('limit') ?? 100)), { perm: 'stock:read' });
  r.add('GET', '/api/samples', () => service.listSamples(), { perm: 'stock:read' });

  // ---- Operator ----
  r.add('POST', '/api/movements', ({ body, user }) => service.recordMovement({ ...body, ...who(user) }), { perm: 'movement:create', status: 201 });
  r.add('POST', '/api/parts', ({ body, user }) => service.createPart({ ...body, ...who(user), createdBy: { id: user.id, name: user.name || user.username } }), { perm: 'part:create', status: 201 });
  r.add('POST', '/api/samples', ({ body, user }) => service.addSample({ ...body, createdBy: user.id }), { perm: 'sample:create', status: 201 });
  // Detal rasmi: birinchi surat — har kim (sample:create); almashtirish/o'chirish — part:update
  r.add('POST', '/api/parts/:id/photo', ({ params, body, user }) => service.setPartPhoto(params.id, body.photo, can(user.role, 'part:update')), { perm: 'sample:create' });
  // Bitta noto'g'ri namunani o'chirish: o'zinikini — operator ham, boshqalarnikini — faqat sample:delete
  r.add('DELETE', '/api/samples/item/:id', ({ params, user }) => service.deleteSample(params.id, user.id, can(user.role, 'sample:delete')), { perm: 'sample:create' });

  // ---- Menejer ----
  r.add('GET', '/api/admin/stock', () => service.getStock(true), { perm: 'stock:adjust' });
  r.add('PATCH', '/api/parts/:id', ({ params, body }) => service.updatePart(params.id, body), { perm: 'part:update' });
  r.add('DELETE', '/api/parts/:id', ({ params }) => service.removePart(params.id), { perm: 'part:delete' });
  r.add('POST', '/api/admin/stock/:id', ({ params, body, user }) => service.setStock(params.id, { ...body, ...who(user) }), { perm: 'stock:adjust', status: 201 });
  r.add('POST', '/api/admin/movements', ({ body, user }) => service.recordMovement({ ...body, ...who(user) }), { perm: 'stock:adjust', status: 201 });
  r.add('DELETE', '/api/samples/:partId', async ({ params }) => ({ deleted: await service.clearSamples(params.partId) }), { perm: 'sample:delete' });

  // ---- Admin: foydalanuvchilar ----
  r.add('GET', '/api/users', () => users.list(), { perm: 'user:manage' });
  r.add('POST', '/api/users', ({ body }) => users.create(body), { perm: 'user:manage', status: 201 });
  r.add('PATCH', '/api/users/:id', async ({ params, body, user }) => {
    const updated = await users.update(params.id, body, user);
    auth.invalidate(params.id);
    return updated;
  }, { perm: 'user:manage' });

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const started = Date.now();
    try {
      if (url.pathname.startsWith('/api/')) {
        const hit = r.match(req.method ?? 'GET', url.pathname);
        if (!hit) return send(res, 404, { error: 'Route not found', code: 'ROUTE_NOT_FOUND' });
        const user = hit.route.public ? (null as unknown as User) : await auth.require(req, hit.route.perm);
        const body = ['POST', 'PATCH', 'PUT'].includes(req.method ?? '') ? await readJson(req) : {};
        if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new AppError(400, 'BAD_JSON', 'JSON object expected');
        const result = await hit.route.handler({ req, res, params: hit.params, query: url.searchParams, body, user });
        send(res, hit.route.status, result);
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        await serveStatic(opts.webDir, url.pathname, res);
      } else {
        send(res, 405, { error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
      }
    } catch (err) {
      if (err instanceof AppError) send(res, err.status, { error: err.message, code: err.code, params: err.params });
      else { console.error(err); send(res, 500, { error: 'Server error', code: 'SERVER' }); }
    } finally {
      if (opts.log && url.pathname.startsWith('/api/')) {
        console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
      }
    }
  });
}
