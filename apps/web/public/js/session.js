// Sahifalar uchun umumiy sessiya yordamchilari:
// - requireSession(): kirmagan bo'lsa /login ga, kerakli ruxsat bo'lmasa — bosh sahifaga
// - renderUserMenu(): sarlavhadagi foydalanuvchi tugmasi (ism, rol, parolni almashtirish, chiqish)
import { api, goLogin } from './api.js';
import { t, tError } from './i18n.js';

let session = null; // { user, permissions }

export const currentUser = () => session?.user ?? null;
export const can = (perm) => !!session?.permissions?.includes(perm);

/** Sessiyani oladi. perm berilsa va ruxsat bo'lmasa — fallback manzilga yuboradi. */
export async function requireSession(perm, fallback = '/') {
  try {
    session = await api.me();
  } catch {
    goLogin();
    return new Promise(() => {}); // sahifa yo'naltirilyapti — davom etmaymiz
  }
  if (perm && !can(perm)) {
    location.replace(fallback);
    return new Promise(() => {});
  }
  return session;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Sarlavhaga foydalanuvchi menyusini chizadi (til almashganda qayta chaqiriladi). */
export function renderUserMenu(container) {
  const u = currentUser();
  if (!u) return;
  container.innerHTML = `
    <button type="button" class="user-chip" id="user-chip" aria-haspopup="true">
      <span class="avatar">${esc((u.name || u.username).slice(0, 1).toUpperCase())}</span>
      <span class="user-text"><b>${esc(u.name || u.username)}</b><small>${esc(t(`role.${u.role}`))}</small></span>
    </button>
    <div class="user-pop" id="user-pop" hidden>
      <div class="user-pop-head"><b>${esc(u.name || u.username)}</b><span class="muted">@${esc(u.username)} · ${esc(t(`role.${u.role}`))}</span></div>
      <button type="button" id="btn-pass">${esc(t('auth.changePassword'))}</button>
      <button type="button" id="btn-logout" class="danger">${esc(t('auth.logout'))}</button>
    </div>`;
  const pop = container.querySelector('#user-pop');
  container.querySelector('#user-chip').addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; });
  document.addEventListener('click', (e) => { if (!container.contains(e.target)) pop.hidden = true; });
  container.querySelector('#btn-logout').addEventListener('click', async () => {
    await api.logout().catch(() => {});
    location.href = '/login';
  });
  container.querySelector('#btn-pass').addEventListener('click', () => { pop.hidden = true; openPasswordDialog(); });
}

/** Parolni almashtirish oynasi (dinamik yaratiladi). */
function openPasswordDialog() {
  let dlg = document.getElementById('dlg-password');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlg-password';
    dlg.className = 'sheet narrow';
    document.body.appendChild(dlg);
  }
  dlg.innerHTML = `
    <form class="form" method="dialog">
      <h2>${esc(t('auth.changePassword'))}</h2>
      <label><span>${esc(t('auth.currentPassword'))}</span><input name="current" type="password" autocomplete="current-password" required></label>
      <label><span>${esc(t('auth.newPassword'))}</span><input name="next" type="password" autocomplete="new-password" minlength="8" required></label>
      <label><span>${esc(t('auth.repeatPassword'))}</span><input name="repeat" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="muted small">${esc(t('auth.passwordHint'))}</p>
      <div class="msg" id="pass-msg"></div>
      <div class="row actions">
        <button type="button" class="ghost" data-close>${esc(t('admin.cancel'))}</button>
        <button type="submit" class="primary">${esc(t('admin.save'))}</button>
      </div>
    </form>`;
  const form = dlg.querySelector('form');
  const out = dlg.querySelector('#pass-msg');
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (n) => form.elements.namedItem(n).value;
    if (v('next') !== v('repeat')) { out.className = 'msg err'; out.textContent = t('auth.mismatch'); return; }
    try {
      await api.changePassword(v('current'), v('next'));
      out.className = 'msg ok';
      out.textContent = t('auth.passwordChanged');
      setTimeout(() => dlg.close(), 1200);
    } catch (err) {
      out.className = 'msg err';
      out.textContent = tError(err);
    }
  });
  dlg.showModal();
  form.elements.namedItem('current').focus();
}
