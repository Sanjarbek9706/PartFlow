// Backend API mijozi. Barcha so'rovlar shu yerdan o'tadi.
// Sessiya — HttpOnly cookie (JS uni ko'rmaydi, brauzer o'zi yuboradi).
// Xatolar code/params bilan qaytadi — interfeys ularni joriy tilga tarjima qiladi (i18n.tError).

const LOGIN_PATH = '/login';

/** Sessiya tugagan bo'lsa — login sahifasiga, qaytish manzili bilan. */
export function goLogin() {
  if (location.pathname === LOGIN_PATH) return;
  location.href = `${LOGIN_PATH}?next=${encodeURIComponent(location.pathname + location.search)}`;
}

// Sessiya tugaganda ochiq qolgan so'rovlar rad etiladi — sahifa baribir /login ga o'tadi, konsolga chiqarmaymiz
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.code === 'UNAUTHORIZED') e.preventDefault();
});

async function request(method, path, body, { redirectOn401 = true } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.code === 'UNAUTHORIZED' && redirectOn401) goLogin();
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.code = data.code;
    err.params = data.params;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('GET', '/api/health'),

  // Sessiya
  login: (username, password) => request('POST', '/api/auth/login', { username, password }, { redirectOn401: false }),
  logout: () => request('POST', '/api/auth/logout', {}, { redirectOn401: false }),
  me: () => request('GET', '/api/auth/me', undefined, { redirectOn401: false }),
  signup: (u) => request('POST', '/api/auth/signup', u, { redirectOn401: false }),
  authConfig: () => request('GET', '/api/auth/config', undefined, { redirectOn401: false }),
  changePassword: (current, next) => request('POST', '/api/auth/password', { current, next }),

  // Ombor
  parts: () => request('GET', '/api/parts'),
  createPart: (p) => request('POST', '/api/parts', p),
  stock: () => request('GET', '/api/stock'),
  movements: (partId = '', limit = 200) =>
    request('GET', `/api/movements?limit=${limit}${partId ? `&partId=${encodeURIComponent(partId)}` : ''}`),
  recordMovement: (m) => request('POST', '/api/movements', m),
  samples: () => request('GET', '/api/samples'),
  addSample: (partId, vector) => request('POST', '/api/samples', { partId, vector }),
  clearSamples: (partId) => request('DELETE', `/api/samples/${encodeURIComponent(partId)}`),
  deleteSample: (id) => request('DELETE', `/api/samples/item/${encodeURIComponent(id)}`),
  setPartPhoto: (id, photo) => request('POST', `/api/parts/${encodeURIComponent(id)}/photo`, { photo }),

  // Menejer
  adminStock: () => request('GET', '/api/admin/stock'),
  updatePart: (id, patch) => request('PATCH', `/api/parts/${encodeURIComponent(id)}`, patch),
  removePart: (id) => request('DELETE', `/api/parts/${encodeURIComponent(id)}`),
  setStock: (id, qty, note) => request('POST', `/api/admin/stock/${encodeURIComponent(id)}`, { qty, note }),
  adminMovement: (m) => request('POST', '/api/admin/movements', m),

  // Admin: foydalanuvchilar
  users: () => request('GET', '/api/users'),
  createUser: (u) => request('POST', '/api/users', u),
  updateUser: (id, patch) => request('PATCH', `/api/users/${encodeURIComponent(id)}`, patch),
};
