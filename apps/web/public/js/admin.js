import { api } from './api.js';
import { LANGS, applyStatic, getLang, locale, partLabel as L, setLang, t, tError } from './i18n.js';
import { can, currentUser, renderUserMenu, requireSession } from './session.js';
import { isNew, newBadge, partThumb } from './parts.js';

// ---------- holat ----------
const state = {
  rows: [],          // [{ part, qty, low }] — arxivlanganlar bilan
  editing: null,     // tahrirlanayotgan detal (yangi bo'lsa null)
  adjusting: null,   // qoldig'i o'zgartirilayotgan qator
  mode: 'IN',        // IN | OUT | COUNT
  users: [],         // foydalanuvchilar (faqat admin)
  editingUser: null,
  view: 'parts',
  filter: 'all',     // all | new | low | archived
  cat: null,         // kategoriya kaliti (asosiy inglizcha nom; '' — kategoriyasiz)
  flashId: null,     // yangi qo'shilgan qator (qisqa yoritish)
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function msg(el, text, kind = 'ok') {
  el.textContent = text;
  el.className = `msg ${kind}`;
  if (kind === 'ok') setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 4000);
}

/** So'rov xatosini xabar sifatida ko'rsatadi (401 bo'lsa api.js o'zi /login ga yo'naltiradi). */
async function guarded(fn, msgEl) {
  try {
    return await fn();
  } catch (err) {
    msg(msgEl, tError(err), 'err');
    return undefined;
  }
}

// ---------- til ----------
function renderLang() {
  $('lang').innerHTML = Object.entries(LANGS)
    .map(([k, name]) => `<button type="button" data-lang="${k}" class="${k === getLang() ? 'active' : ''}">${esc(name)}</button>`).join('');
}
$('lang').addEventListener('click', (e) => {
  const l = e.target.closest('button')?.dataset.lang;
  if (!l || l === getLang()) return;
  setLang(l);
  document.title = 'PartFlow Admin';
  renderLang();
  renderUserMenu($('user-menu'));
  render();
  renderUsers();
  renderPendingDot();
});

// ---------- bo'limlar ----------
function showView(view) {
  state.view = view;
  $('view-parts').hidden = view !== 'parts';
  $('view-users').hidden = view !== 'users';
  $('admin-tabs').querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'parts') load();
  if (view === 'users') loadUsers();
}
$('admin-tabs').addEventListener('click', (e) => {
  const v = e.target.closest('button[data-view]')?.dataset.view;
  if (v) showView(v);
});

// ---------- ro'yxat ----------
async function load() {
  const rows = await guarded(() => api.adminStock(), $('main-msg'));
  if (!rows) return;
  state.rows = rows;
  render();
}

function render() {
  if ($('view-parts').hidden) return;
  const all = state.rows;
  const active = all.filter((r) => !r.part.archived);
  const total = active.reduce((a, r) => a + r.qty, 0);
  const low = active.filter((r) => r.low).length;
  const archived = all.length - active.length;
  $('kpis').innerHTML = `
    <div class="kpi"><b>${active.length}</b><span>${t('stock.kinds')}</span></div>
    <div class="kpi"><b>${total}</b><span>${t('stock.units')}</span></div>
    <div class="kpi ${low ? 'warn' : ''}"><b>${low}</b><span>${t('stock.low')}</span></div>
    <div class="kpi"><b>${archived}</b><span>${t('admin.kpiArchived')}</span></div>`;

  renderChips(all);
  renderDatalists(active);

  const q = $('q').value.trim().toLowerCase();
  const byStatus = {
    all: (r) => !r.part.archived,
    new: (r) => isNew(r.part),
    low: (r) => !r.part.archived && r.low,
    archived: (r) => !!r.part.archived,
  }[state.filter];
  const list = all
    .filter(byStatus)
    .filter((r) => state.cat === null || (r.part.category || '') === state.cat)
    .filter(({ part: p }) => !q || [p.name, p.sku, p.category, ...Object.values(p.labels ?? {}).flatMap((l) => [l.name, l.category])]
      .join(' ').toLowerCase().includes(q))
    // yangilar tepada, keyin nom bo'yicha
    .sort((a, b) => Number(isNew(b.part)) - Number(isNew(a.part)) || (isNew(a.part) && isNew(b.part) ? b.part.createdAt.localeCompare(a.part.createdAt) : 0)
      || L(a.part).name.localeCompare(L(b.part).name));

  $('rows').innerHTML = list.map(({ part: p, qty, low }) => {
    const l = L(p);
    const status = p.archived
      ? `<span class="tag">${t('admin.archivedTag')}</span>`
      : low ? `<span class="tag warn">${t('stock.reorder')}</span>` : `<span class="tag ok">${t('stock.ok')}</span>`;
    const actions = p.archived
      ? `<button class="sm" data-act="restore" data-id="${esc(p.id)}">${t('admin.restore')}</button>`
      : `<button class="sm" data-act="edit" data-id="${esc(p.id)}">${t('admin.edit')}</button>
         <button class="sm danger" data-act="delete" data-id="${esc(p.id)}">${t('admin.delete')}</button>`;
    return `<tr class="${p.archived ? 'archived' : low ? 'low' : ''} ${p.id === state.flashId ? 'flash-row' : ''}">
      <td class="mono">${esc(p.sku)}</td>
      <td><div class="name-cell">${partThumb(p, l.name)}<div>${esc(l.name)} ${newBadge(p)}${l.name !== p.name ? `<div class="sub">${esc(p.name)}</div>` : ''}</div></div></td>
      <td>${esc(l.category)}</td>
      <td class="num">
        <div class="qty-cell">
          ${p.archived ? '' : `<button class="round" data-act="minus" data-id="${esc(p.id)}" title="${esc(t('admin.quickMinus'))}" ${qty <= 0 ? 'disabled' : ''}>−</button>`}
          <button class="qty-btn" data-act="adjust" data-id="${esc(p.id)}" title="${esc(t('admin.adjust'))}" ${p.archived ? 'disabled' : ''}><b>${qty}</b> ${esc(l.unit)}</button>
          ${p.archived ? '' : `<button class="round" data-act="plus" data-id="${esc(p.id)}" title="${esc(t('admin.quickPlus'))}">+</button>`}
        </div>
      </td>
      <td class="num">${p.minStock}</td>
      <td>${status}</td>
      <td class="num nowrap">${actions}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="7" class="muted">${t('admin.empty')}</td></tr>`;
}
$('q').addEventListener('input', render);

// ---------- ajratish tugmalari ----------
/** Kategoriya: kalit — asosiy (inglizcha) nom, yorliq — joriy tildagi nom. */
function categories(rows) {
  const map = new Map();
  for (const { part: p } of rows) {
    const key = p.category || '';
    const cur = map.get(key) ?? { key, label: key ? L(p).category : t('chip.noCategory'), n: 0 };
    cur.n++;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => (a.key === '') - (b.key === '') || a.label.localeCompare(b.label));
}

function renderChips(all) {
  const active = all.filter((r) => !r.part.archived);
  const counts = {
    all: active.length,
    new: all.filter((r) => isNew(r.part)).length,
    low: active.filter((r) => r.low).length,
    archived: all.length - active.length,
  };
  const chip = (key, label, n, extra = '') =>
    `<button type="button" data-filter="${key}" class="chip ${state.filter === key ? 'active' : ''} ${extra}">${label}<span class="n">${n}</span></button>`;
  $('chips-status').innerHTML =
    chip('all', t('chip.all'), counts.all) +
    (counts.new ? chip('new', t('chip.new'), counts.new, 'chip-new') : '') +
    chip('low', t('chip.low'), counts.low, counts.low ? 'chip-warn' : '') +
    (counts.archived ? chip('archived', t('chip.archived'), counts.archived) : '');
  if (state.filter === 'new' && !counts.new) state.filter = 'all';

  const pool = state.filter === 'archived' ? all.filter((r) => r.part.archived) : active;
  const cats = categories(pool);
  if (state.cat !== null && !cats.some((c) => c.key === state.cat)) state.cat = null;
  $('chips-cat').innerHTML = cats.length > 1
    ? `<button type="button" data-cat="*" class="chip sm ${state.cat === null ? 'active' : ''}">${t('chip.allCategories')}</button>` +
      cats.map((c) => `<button type="button" data-cat="${esc(c.key)}" class="chip sm ${state.cat === c.key ? 'active' : ''}">${esc(c.label)}<span class="n">${c.n}</span></button>`).join('')
    : '';
}

$('chips-status').addEventListener('click', (e) => {
  const f = e.target.closest('[data-filter]')?.dataset.filter;
  if (!f) return;
  state.filter = f;
  render();
});
$('chips-cat').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  state.cat = b.dataset.cat === '*' ? null : b.dataset.cat;
  render();
});

// ---------- tezkor qo'shish ----------
function renderDatalists(active) {
  const cats = [...new Set(active.map((r) => r.part.category).filter(Boolean))].sort();
  const units = [...new Set(['pcs', 'set', ...active.map((r) => r.part.unit).filter(Boolean)])].sort();
  $('dl-categories').innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join('');
  $('dl-units').innerHTML = units.map((u) => `<option value="${esc(u)}">`).join('');
}

/** Mavjud detallardan: inglizcha kategoriya/birlik → koreyscha/o'zbekcha tarjimasi (qayta yozmaslik uchun). */
function knownLabels(field, value) {
  const out = {};
  if (!value) return out;
  for (const { part: p } of state.rows) {
    if (p[field] !== value) continue;
    for (const [lg, l] of Object.entries(p.labels ?? {})) if (l[field] && !out[lg]) out[lg] = l[field];
  }
  return out;
}

/** Tezkor forma va Excel import uchun umumiy: qator → API so'rovi. */
function partPayload({ name, nameKo, category, unit, initialQty, minStock, sku }) {
  const cat = knownLabels('category', category);
  const un = knownLabels('unit', unit);
  const labels = {};
  for (const lg of ['ko']) {
    labels[lg] = { category: cat[lg] ?? '', unit: un[lg] ?? '' };
  }
  labels.ko.name = nameKo ?? '';
  return {
    name, category, unit, sku,
    initialQty: Number(initialQty || 0),
    minStock: Number(minStock || 0),
    labels,
  };
}

$('quick-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const v = (n) => f.elements.namedItem(n).value.trim();
  try {
    const p = await api.createPart(partPayload({
      name: v('name'), nameKo: v('nameKo'), category: v('category'), unit: v('unit'),
      initialQty: v('initialQty'), minStock: v('minStock'), sku: v('sku'),
    }));
    msg($('quick-msg'), t('quick.added', { name: L(p).name, sku: p.sku }));
    // Kategoriya/birlik/min qoldiq saqlanib qoladi — ketma-ket bir xil turdagi detallarni tez kiritish uchun
    for (const n of ['name', 'nameKo', 'sku', 'initialQty']) f.elements.namedItem(n).value = '';
    f.elements.namedItem('name').focus();
    state.flashId = p.id;
    if (state.filter === 'archived' || state.filter === 'low') state.filter = 'all';
    await load();
    setTimeout(() => { state.flashId = null; }, 2500);
  } catch (err) {
    msg($('quick-msg'), tError(err), 'err');
  }
});

// ---------- Excel'dan ko'p qo'shish ----------
const BULK_COLS = ['f.nameEn', 'f.nameKo', 'f.category', 'f.unit', 'quick.qty', 'f.minStock', 'quick.sku'];
const BULK_KEYS = ['name', 'nameKo', 'category', 'unit', 'initialQty', 'minStock', 'sku'];

function parseBulk(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : lines.some((l) => l.includes(';')) ? ';' : ',';
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')));
  // Sarlavha qatori bo'lsa — tashlab yuboramiz
  if (rows[0] && /^(name|english|品名|품명|nomi)/i.test(rows[0][0])) rows.shift();
  return rows.map((cells) => Object.fromEntries(BULK_KEYS.map((k, i) => [k, cells[i] ?? ''])));
}

$('btn-bulk').addEventListener('click', () => {
  $('bulk-cols').innerHTML = BULK_COLS.map((k, i) => `<span class="${i === 0 ? 'req' : ''}">${i + 1}. ${t(k)}${i === 0 ? ' *' : ''}</span>`).join('');
  $('bulk-text').value = '';
  $('bulk-preview').innerHTML = '';
  $('bulk-msg').textContent = '';
  $('bulk-submit').disabled = true;
  $('dlg-bulk').showModal();
  $('bulk-text').focus();
});

$('bulk-text').addEventListener('input', () => {
  const rows = parseBulk($('bulk-text').value);
  const valid = rows.filter((r) => r.name);
  $('bulk-submit').disabled = !valid.length;
  $('bulk-submit').textContent = valid.length ? t('bulk.importN', { n: valid.length }) : t('bulk.import');
  $('bulk-preview').innerHTML = rows.length ? `<table><thead><tr>${BULK_COLS.map((k) => `<th>${t(k)}</th>`).join('')}</tr></thead><tbody>${
    rows.slice(0, 30).map((r) => `<tr class="${r.name ? '' : 'bad'}">${BULK_KEYS.map((k) => `<td>${esc(r[k])}</td>`).join('')}</tr>`).join('')
  }</tbody></table>${rows.length > 30 ? `<p class="muted small">… +${rows.length - 30}</p>` : ''}` : '';
});

$('bulk-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const rows = parseBulk($('bulk-text').value).filter((r) => r.name);
  const btn = $('bulk-submit');
  btn.disabled = true;
  const errors = [];
  let ok = 0;
  for (const [i, r] of rows.entries()) {
    msg($('bulk-msg'), t('bulk.progress', { i: i + 1, n: rows.length }), 'info');
    try {
      await api.createPart(partPayload(r));
      ok++;
    } catch (err) {
      errors.push(`${r.name}: ${tError(err)}`);
    }
  }
  await load();
  if (!errors.length) {
    $('dlg-bulk').close();
    msg($('main-msg'), t('bulk.done', { n: ok }));
    state.filter = 'new';
    render();
  } else {
    $('bulk-msg').className = 'msg err';
    $('bulk-msg').innerHTML = `${esc(t('bulk.partial', { ok, fail: errors.length }))}<ul>${errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    btn.disabled = false;
  }
});

const rowById = (id) => state.rows.find((r) => r.part.id === id);

$('rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const row = rowById(b.dataset.id);
  if (!row) return;
  const { part } = row;
  switch (b.dataset.act) {
    case 'edit': return openPart(part);
    case 'adjust': return openAdjust(row);
    case 'plus':
    case 'minus': {
      b.disabled = true;
      const m = await guarded(() => api.adminMovement({ partId: part.id, type: b.dataset.act === 'plus' ? 'IN' : 'OUT', qty: 1, note: 'admin ±1' }), $('main-msg'));
      if (m) msg($('main-msg'), t('admin.adjusted', { name: L(part).name, qty: m.balanceAfter, unit: L(part).unit }));
      return load();
    }
    case 'delete': {
      if (!confirm(t('admin.deleteConfirm', { name: L(part).name }))) return;
      const r = await guarded(() => api.removePart(part.id), $('main-msg'));
      if (r) msg($('main-msg'), t(r.result === 'archived' ? 'admin.archived' : 'admin.deleted', { name: L(part).name }), r.result === 'archived' ? 'info' : 'ok');
      return load();
    }
    case 'restore': {
      const r = await guarded(() => api.updatePart(part.id, { archived: false }), $('main-msg'));
      if (r) msg($('main-msg'), t('admin.restored', { name: L(part).name }));
      return load();
    }
  }
});

// ---------- dialoglar: umumiy ----------
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
});

// ---------- detal: yangi / tahrirlash ----------
const LANG_KEYS = ['ko']; // inglizcha — asosiy maydonlar; boshqa tarjimalar (masalan, eski uz) saqlanib qoladi
const FIELDS = ['name', 'category', 'unit'];

function openPart(part) {
  state.editing = part ?? null;
  const f = $('part-form');
  const el = (n) => f.elements.namedItem(n);
  f.reset();
  $('part-msg').textContent = '';
  $('part-title').textContent = t(part ? 'admin.editTitle' : 'admin.newTitle');
  el('sku').readOnly = !!part; // artikul — identifikator, o'zgarmaydi
  if (part) {
    el('sku').value = part.sku;
    el('minStock').value = part.minStock;
    for (const k of FIELDS) el(k).value = part[k] ?? '';
    for (const lg of LANG_KEYS) for (const k of FIELDS) el(`${lg}.${k}`).value = part.labels?.[lg]?.[k] ?? '';
  }
  $('dlg-part').showModal();
  el(part ? 'name' : 'sku').focus();
}
$('btn-new').addEventListener('click', () => openPart(null));

$('part-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const v = (n) => f.elements.namedItem(n).value;
  const labels = {};
  for (const lg of LANG_KEYS) {
    labels[lg] = {};
    for (const k of FIELDS) labels[lg][k] = v(`${lg}.${k}`);
  }
  // Formada yo'q tillar (masalan, avvalgi uz tarjimalari) o'chib ketmasin
  const merged = { ...(state.editing?.labels ?? {}), ...labels };
  const data = { name: v('name'), category: v('category'), unit: v('unit'), minStock: Number(v('minStock') || 0), labels: merged };
  try {
    if (state.editing) await api.updatePart(state.editing.id, data);
    else await api.createPart({ ...data, sku: v('sku') });
    $('dlg-part').close();
    msg($('main-msg'), t('admin.saved'));
    await load();
  } catch (err) {
    msg($('part-msg'), tError(err), 'err');
  }
});

// ---------- qoldiqni o'zgartirish ----------
function openAdjust(row) {
  state.adjusting = row;
  const l = L(row.part);
  $('adjust-title').textContent = t('admin.adjustTitle', { name: l.name });
  $('adjust-current').innerHTML = `<span>${t('admin.current')}</span><b>${row.qty}</b> ${esc(l.unit)}`;
  $('adjust-note').value = '';
  $('adjust-msg').textContent = '';
  setMode('IN');
  $('dlg-adjust').showModal();
  $('adjust-qty').select();
}

function setMode(mode) {
  state.mode = mode;
  $('adjust-mode').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === mode));
  $('adjust-qty').value = mode === 'COUNT' ? state.adjusting.qty : 1;
  $('adjust-qty').min = mode === 'COUNT' ? 0 : 1;
  updateAfter();
}

function afterQty() {
  const n = Math.max(0, Math.floor(Number($('adjust-qty').value) || 0));
  const cur = state.adjusting.qty;
  return state.mode === 'IN' ? cur + n : state.mode === 'OUT' ? cur - n : n;
}
function updateAfter() {
  const after = afterQty();
  const el = $('adjust-after');
  el.textContent = t('admin.after', { qty: after, unit: L(state.adjusting.part).unit });
  el.classList.toggle('neg', after < 0);
}

$('adjust-mode').addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.v;
  if (v) setMode(v);
});
$('adjust-qty').addEventListener('input', updateAfter);
$('dlg-adjust').addEventListener('click', (e) => {
  const step = Number(e.target.dataset.step);
  if (!step) return;
  const input = $('adjust-qty');
  input.value = Math.max(Number(input.min), (Number(input.value) || 0) + step);
  updateAfter();
});

$('adjust-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { part } = state.adjusting;
  const n = Math.floor(Number($('adjust-qty').value));
  const note = $('adjust-note').value;
  try {
    const m = state.mode === 'COUNT'
      ? await api.setStock(part.id, n, note)
      : await api.adminMovement({ partId: part.id, type: state.mode, qty: n, note });
    $('dlg-adjust').close();
    msg($('main-msg'), t('admin.adjusted', { name: L(part).name, qty: m.balanceAfter, unit: L(part).unit }));
    await load();
  } catch (err) {
    if (err.code === 'INSUFFICIENT_STOCK' && err.params) err.params = { ...err.params, name: L(part).name, unit: L(part).unit };
    msg($('adjust-msg'), tError(err), 'err');
  }
});

// ---------- foydalanuvchilar (faqat admin) ----------
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : '—');

async function loadUsers() {
  const list = await guarded(() => api.users(), $('users-msg'));
  if (!list) return;
  state.users = list;
  renderUsers();
  renderPendingDot();
}

/** "사용자" menyusida: tasdiq kutayotganlar soni. */
function renderPendingDot() {
  const n = state.users.filter((u) => u.pendingApproval && !u.active).length;
  const tab = $('tab-users');
  tab.querySelector('.tab-dot')?.remove();
  if (n) tab.insertAdjacentHTML('beforeend', `<span class="tab-dot" title="${esc(t('users.pendingN', { n }))}">${n}</span>`);
}

function renderUsers() {
  if ($('view-users').hidden) return;
  const me = currentUser();
  const order = { admin: 0, manager: 1, operator: 2 };
  $('user-rows').innerHTML = [...state.users]
    .sort((a, b) => Number(!!b.pendingApproval && !b.active) - Number(!!a.pendingApproval && !a.active)
      || Number(!a.active) - Number(!b.active) || order[a.role] - order[b.role] || a.username.localeCompare(b.username))
    .map((u) => {
      const self = u.id === me.id;
      const pending = !u.active && u.pendingApproval;
      return `<tr class="${pending ? 'pending' : u.active ? '' : 'archived'}">
        <td class="mono">@${esc(u.username)}${self ? ` <span class="tag">${t('users.you')}</span>` : ''}</td>
        <td>${esc(u.name)}</td>
        <td><span class="tag role-${u.role}">${t(`role.${u.role}`)}</span></td>
        <td>${pending ? `<span class="tag warn">${t('users.pending')}</span>` : u.active ? `<span class="tag ok">${t('users.active')}</span>` : `<span class="tag">${t('users.inactive')}</span>`}</td>
        <td class="muted">${fmtDate(u.lastLoginAt)}</td>
        <td class="num nowrap">
          <button class="sm" data-uact="edit" data-id="${esc(u.id)}">${t('admin.edit')}</button>
          ${self ? '' : pending
            ? `<button class="sm primary" data-uact="activate" data-id="${esc(u.id)}">${t('users.approve')}</button>`
            : u.active
            ? `<button class="sm danger" data-uact="deactivate" data-id="${esc(u.id)}">${t('users.deactivate')}</button>`
            : `<button class="sm" data-uact="activate" data-id="${esc(u.id)}">${t('users.activate')}</button>`}
        </td></tr>`;
    }).join('');
}

$('user-rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-uact]');
  if (!b) return;
  const u = state.users.find((x) => x.id === b.dataset.id);
  if (!u) return;
  if (b.dataset.uact === 'edit') return openUser(u);
  const active = b.dataset.uact === 'activate';
  if (!active && !confirm(t('users.deactivateConfirm', { name: u.name || u.username }))) return;
  const r = await guarded(() => api.updateUser(u.id, { active }), $('users-msg'));
  if (r) msg($('users-msg'), t(active ? (u.pendingApproval ? 'users.approved' : 'users.activated') : 'users.deactivated', { name: r.name || r.username }));
  loadUsers();
});

function openUser(u) {
  state.editingUser = u ?? null;
  const f = $('user-form');
  const el = (n) => f.elements.namedItem(n);
  f.reset();
  $('user-msg').textContent = '';
  $('user-title').textContent = t(u ? 'users.editTitle' : 'users.newTitle');
  $('user-pass-label').textContent = t(u ? 'users.resetPassword' : 'auth.password');
  $('user-pass-hint').textContent = t(u ? 'users.resetHint' : 'auth.passwordHint');
  el('password').required = !u;
  el('username').readOnly = !!u;
  const self = u && u.id === currentUser().id;
  el('role').disabled = !!self; // o'z rolini o'zgartira olmaydi
  if (u) {
    el('username').value = u.username;
    el('name').value = u.name;
    el('role').value = u.role;
  }
  $('dlg-user').showModal();
  el(u ? 'name' : 'username').focus();
}
$('btn-new-user').addEventListener('click', () => openUser(null));

$('user-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const v = (n) => f.elements.namedItem(n).value;
  const u = state.editingUser;
  try {
    if (u) {
      const patch = { name: v('name') };
      if (!f.elements.namedItem('role').disabled && v('role') !== u.role) patch.role = v('role');
      if (v('password')) patch.password = v('password');
      await api.updateUser(u.id, patch);
    } else {
      await api.createUser({ username: v('username'), name: v('name'), role: v('role'), password: v('password') });
    }
    $('dlg-user').close();
    msg($('users-msg'), t('admin.saved'));
    loadUsers();
  } catch (err) {
    msg($('user-msg'), tError(err), 'err');
  }
});

// ---------- ishga tushirish ----------
applyStatic();
document.title = 'PartFlow Admin';
renderLang();
(async () => {
  await requireSession();
  // Admin sahifasi: menejer (ombor) yoki admin (foydalanuvchilar) uchun
  if (!can('stock:adjust') && !can('user:manage')) return location.replace('/');
  document.body.classList.remove('booting');
  renderUserMenu($('user-menu'));
  $('tab-users').hidden = !can('user:manage');
  $('admin-tabs').querySelector('[data-view="parts"]').hidden = !can('stock:adjust');
  showView(can('stock:adjust') ? 'parts' : 'users');
  // Tasdiq kutayotganlar sonini darhol ko'rsatish (va har daqiqada yangilash)
  if (can('user:manage')) {
    const refresh = () => api.users().then((l) => { state.users = l; renderPendingDot(); if (state.view === 'users') renderUsers(); }).catch(() => {});
    if (state.view !== 'users') refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
  }
})();
