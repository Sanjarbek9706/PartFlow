// Detallar uchun umumiy yordamchilar: "NEW" belgisi va ko'rilmagan yangilar.
import { t } from './i18n.js';

/** Yangi detal shu muddat davomida "NEW" bilan ko'rsatiladi. */
export const NEW_WINDOW_MS = 3 * 24 * 3600_000;
const SEEN_KEY = 'pf.seenNewUntil';

/** Foydalanuvchi qo'shgan (seed emas) va 3 kundan yangi detal. */
export const isNew = (p) => !!p?.createdBy && !p.archived && Date.now() - Date.parse(p.createdAt) < NEW_WINDOW_MS;

export const newBadge = (p) => (isNew(p) ? `<span class="badge-new" title="${t('new.addedBy', { name: p.createdBy.name })}">NEW</span>` : '');

/** Shu brauzerda hali ko'rilmagan yangi detallar (menyudagi nuqta uchun). */
export function unseenNew(parts) {
  let seen = 0;
  try { seen = Number(localStorage.getItem(SEEN_KEY) || 0); } catch {}
  return parts.filter((p) => isNew(p) && Date.parse(p.createdAt) > seen);
}

/** Yangilar ko'rildi deb belgilash. */
export function markNewSeen(parts) {
  const latest = Math.max(0, ...parts.filter(isNew).map((p) => Date.parse(p.createdAt)));
  if (!latest) return;
  try { localStorage.setItem(SEEN_KEY, String(latest)); } catch {}
}

/**
 * Detal nomi yonidagi kichik rasm: birinchi olingan surat yoki (rasm bo'lmasa) bosh harf.
 * photo serverda tekshiriladi (faqat data:image/...;base64), shuning uchun src xavfsiz.
 */
export function partThumb(p, name, size = '') {
  const cls = `pthumb${size ? ` pthumb-${size}` : ''}`;
  if (p?.photo) return `<img class="${cls}" src="${p.photo}" alt="" loading="lazy">`;
  const ch = String(name || p?.name || '?').trim().slice(0, 1).toUpperCase().replace(/[<>&"']/g, '');
  return `<span class="${cls} ph">${ch || '?'}</span>`;
}
