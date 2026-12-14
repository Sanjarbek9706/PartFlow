import { api } from './api.js';
import * as ai from './ai.js';
import { LANGS, applyStatic, getLang, locale, setLang, t, tError } from './i18n.js';
import { can, currentUser, renderUserMenu, requireSession } from './session.js';
import { isNew, markNewSeen, newBadge, partThumb, unseenNew } from './parts.js';

// ---------- holat ----------
const state = {
  parts: [],
  partById: new Map(),
  stream: null,
  type: 'IN',
  current: null, // { vector, predictions }
  pills: { server: null, ai: null }, // [kalit, params, tur] — til almashganda qayta chizish uchun
  training: false, // o'qitish amali ketayotganda tugmalar bloklanadi
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Detalning joriy tildagi nomi/kategoriyasi/birligi; tarjima bo'lmasa — asosiy (inglizcha) qiymat. */
const L = (p) => {
  const l = p?.labels?.[getLang()] ?? {};
  return { name: l.name || p?.name || '—', category: l.category || p?.category || '', unit: l.unit || p?.unit || '' };
};
const partName = (id) => L(state.partById.get(id)).name;
const fmtTime = (iso) => new Date(iso).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
const pct = (x) => `${Math.round(x * 100)}%`;

function msg(el, text, kind = 'ok') {
  el.textContent = text;
  el.className = `msg ${kind}`;
  if (kind === 'ok') setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 4000);
}
function pill(which, key, params, kind) {
  state.pills[which] = [key, params, kind];
  const el = $(which === 'server' ? 'st-server' : 'st-ai');
  el.textContent = t(key, params);
  el.className = `pill ${kind}`;
}

// ---------- tablar ----------
$('tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('button')?.dataset.tab;
  if (!tab) return;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${tab}`));
  if (tab === 'stock' || tab === 'catalog') { markNewSeen(state.parts); renderNewDots(); }
  if (tab === 'stock') renderStock();
  if (tab === 'history') renderHistory();
  if (tab === 'train') renderTrain();
});

// ---------- katalog ----------
async function loadParts() {
  state.parts = await api.parts();
  state.partById = new Map(state.parts.map((p) => [p.id, p]));
  const opts = [...state.parts].sort((a, b) => L(a).name.localeCompare(L(b).name, locale()))
    .map((p) => `<option value="${esc(p.id)}">${isNew(p) ? '🆕 ' : ''}${esc(L(p).name)} · ${esc(p.sku)}</option>`).join('');
  const keep = (sel, extra = '') => { const v = sel.value; sel.innerHTML = extra + opts; if (v) sel.value = v; };
  keep($('mv-part'), `<option value="">${esc(t('mv.selectPart'))}</option>`);
  keep($('train-part'));
  keep($('hist-part'), `<option value="">${esc(t('hist.all'))}</option>`);
  renderCatalog();
  renderNewDots();
}

/** Menyuda: shu brauzerda hali ko'rilmagan yangi detallar soni. */
function renderNewDots() {
  const n = unseenNew(state.parts).length;
  for (const tab of ['stock', 'catalog']) {
    const btn = document.querySelector(`#tabs button[data-tab="${tab}"]`);
    btn.querySelector('.tab-dot')?.remove();
    if (n) btn.insertAdjacentHTML('beforeend', `<span class="tab-dot" title="${esc(t('new.dot', { n }))}">${n}</span>`);
  }
}

function renderCatalog() {
  const counts = ai.sampleCounts();
  $('cat-body').innerHTML = state.parts.map((p) => `
    <tr><td class="mono">${esc(p.sku)}</td><td><div class="name-cell">${partThumb(p, L(p).name)}<div>${esc(L(p).name)} ${newBadge(p)}${p.name !== L(p).name ? `<div class="sub">${esc(p.name)}</div>` : ''}</div></div></td><td>${esc(L(p).category)}</td><td>${esc(L(p).unit)}</td>
    <td class="num">${counts.get(p.id) || 0}</td></tr>`).join('');
}

$('part-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { nameKo, ...f } = Object.fromEntries(new FormData(e.target));
  f.minStock = Number(f.minStock || 0);
  f.labels = { ko: { name: nameKo } };
  try {
    const p = await api.createPart(f);
    e.target.reset();
    await loadParts();
    msg($('part-msg'), t('cat.added', { name: L(p).name }));
  } catch (err) {
    msg($('part-msg'), tError(err), 'err');
  }
});

// ---------- qoldiq ----------
async function renderStock() {
  const rows = await api.stock();
  const q = $('stock-q').value.trim().toLowerCase();
  const list = rows.filter(({ part: p }) => !q || [p.name, p.sku, p.category, ...Object.values(p.labels ?? {}).flatMap((l) => [l.name, l.category])].join(' ').toLowerCase().includes(q));
  const low = rows.filter((r) => r.low).length;
  const total = rows.reduce((a, r) => a + r.qty, 0);
  $('stock-sum').innerHTML = `
    <div class="kpi"><b>${rows.length}</b><span>${t('stock.kinds')}</span></div>
    <div class="kpi"><b>${total}</b><span>${t('stock.units')}</span></div>
    <div class="kpi ${low ? 'warn' : ''}"><b>${low}</b><span>${t('stock.low')}</span></div>`;
  $('stock-body').innerHTML = list.map(({ part: p, qty, low }) => `
    <tr class="${low ? 'low' : ''}"><td class="mono">${esc(p.sku)}</td><td><div class="name-cell">${partThumb(p, L(p).name)}<span>${esc(L(p).name)} ${newBadge(p)}</span></div></td><td>${esc(L(p).category)}</td>
    <td class="num"><b>${qty}</b> ${esc(L(p).unit)}</td><td class="num">${p.minStock}</td>
    <td>${low ? `<span class="tag warn">${t('stock.reorder')}</span>` : `<span class="tag ok">${t('stock.ok')}</span>`}</td></tr>`).join('')
    || `<tr><td colspan="6" class="muted">${t('stock.notFound')}</td></tr>`;
}
$('stock-q').addEventListener('input', renderStock);

// ---------- tarix ----------
async function renderHistory() {
  const list = await api.movements($('hist-part').value);
  $('hist-body').innerHTML = list.map((m) => {
    const aiCell = m.predictedPartId
      ? `${m.corrected ? `<span class="tag warn">${t('hist.corrected')}</span> ` : `<span class="tag ok">${t('hist.correct')}</span> `}${esc(partName(m.predictedPartId))}${m.confidence != null ? ` · ${pct(m.confidence)}` : ''}`
      : `<span class="muted">${t('hist.manual')}</span>`;
    return `<tr><td>${fmtTime(m.createdAt)}</td><td><div class="name-cell">${partThumb(state.partById.get(m.partId), partName(m.partId), 'sm')}<span>${esc(partName(m.partId))}</span></div></td>
      <td><span class="tag ${m.type === 'IN' ? 'in' : 'out'}">${t(m.type === 'IN' ? 'mv.in' : 'mv.out')}</span></td>
      <td class="num">${m.type === 'IN' ? '+' : '−'}${m.qty}</td><td class="num">${m.balanceAfter}</td>
      <td>${aiCell}</td><td>${esc(m.operator)}</td><td>${esc(m.note)}</td></tr>`;
  }).join('') || `<tr><td colspan="8" class="muted">${t('hist.empty')}</td></tr>`;
}
$('hist-part').addEventListener('change', renderHistory);

// ---------- 작업 흐름 (입고 → 촬영 → 인식 → 분류) ----------
let flowStep = 1;
function setFlow(n) {
  flowStep = n;
  document.querySelectorAll('#flow li').forEach((li) => {
    const k = Number(li.dataset.step);
    li.classList.toggle('done', k < n);
    li.classList.toggle('active', k === n);
  });
  $('flow').style.setProperty('--progress', String((n - 1) / 3));
}

// ---------- 입고 내역 (AI 자동등록): bugun shu foydalanuvchi yozganlar ----------
const sameDay = (iso) => new Date(iso).toDateString() === new Date().toDateString();

async function loadIntake() {
  const me = currentUser();
  if (!me) return;
  const list = (await api.movements('', 200).catch(() => [])).filter((m) => m.userId === me.id && sameDay(m.createdAt));
  $('intake').hidden = !list.length;
  if (!list.length) return;
  $('intake-date').textContent = new Date().toLocaleDateString(locale(), { dateStyle: 'medium' });
  $('intake-body').innerHTML = list.map((m) => {
    const p = state.partById.get(m.partId);
    const aiCell = m.predictedPartId
      ? `<span class="tag ${m.corrected ? 'warn' : 'ok'}">${t(m.corrected ? 'hist.corrected' : 'hist.correct')}${m.confidence != null ? ` · ${pct(m.confidence)}` : ''}</span>`
      : `<span class="muted">${t('hist.manual')}</span>`;
    return `<tr>
      <td><div class="name-cell">${partThumb(p, L(p).name)}<span>${esc(partName(m.partId))}</span></div></td>
      <td class="mono">${esc(p?.sku ?? '')}</td>
      <td><span class="tag ${m.type === 'IN' ? 'in' : 'out'}">${t(m.type === 'IN' ? 'mv.in' : 'mv.out')}</span></td>
      <td class="num"><b>${m.type === 'IN' ? '+' : '−'}${m.qty}</b> ${esc(L(p).unit)}</td>
      <td class="num">${m.balanceAfter}</td>
      <td>${aiCell}</td>
      <td class="num muted">${new Date(m.createdAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</td></tr>`;
  }).join('');
  const inn = list.filter((m) => m.type === 'IN').reduce((a, m) => a + m.qty, 0);
  const out = list.filter((m) => m.type === 'OUT').reduce((a, m) => a + m.qty, 0);
  $('intake-total').innerHTML = `<b>${t('intake.sum', { n: list.length, in: inn, out })}</b>`;
}

function showIntakeBanner(m, p) {
  $('intake-banner-text').textContent = t(m.type === 'IN' ? 'intake.okIn' : 'intake.okOut', { name: L(p).name, qty: m.qty, unit: L(p).unit });
  $('intake-banner').hidden = false;
  clearTimeout(showIntakeBanner.timer);
  showIntakeBanner.timer = setTimeout(() => { $('intake-banner').hidden = true; }, 6000);
}

// ---------- kamera ----------
// iPhone (Continuity Camera) yoki boshqa tashqi kamerani tanib olish uchun nom bo'yicha qidiruv.
// Mac'da: iPhone (Continuity Camera); telefonda: orqa kamera ("Back Camera", "후면 카메라", "camera 0, facing back").
const PREFERRED_CAMERA = /iphone|continuity|ipad|back|rear|후면|facing back|environment/i;
const savedCameraId = () => { try { return localStorage.getItem('pf.camera') || ''; } catch { return ''; } };

async function listCameras() {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'videoinput');
}

function renderCameraSelect(cams, activeId) {
  $('cam-select').innerHTML = cams.length
    ? cams.map((c, i) => `<option value="${esc(c.deviceId)}">${/iphone|continuity|ipad/i.test(c.label) ? '📱 ' : ''}${esc(c.label || t('cam.n', { n: i + 1 }))}</option>`).join('')
    : `<option value="">${esc(t('cam.none'))}</option>`;
  if (activeId) $('cam-select').value = activeId;
}

/** Saqlangan tanlov → iPhone → birinchi kamera. */
function pickCamera(cams) {
  const saved = savedCameraId();
  return cams.find((c) => c.deviceId === saved) ?? cams.find((c) => PREFERRED_CAMERA.test(c.label)) ?? cams[0];
}

async function openStream(deviceId) {
  return navigator.mediaDevices.getUserMedia({
    video: deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: 'environment', width: { ideal: 1920 } },
    audio: false,
  });
}

async function startCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    $('cam-msg').textContent = t('cam.unsupported');
    return;
  }
  try {
    stopCamera();
    let stream = await openStream(deviceId || savedCameraId() || undefined).catch(() => openStream());
    // Ruxsat berilgandan keyingina kamera nomlari ko'rinadi — shunda iPhone'ni topib, kerak bo'lsa almashtiramiz.
    const cams = await listCameras();
    const activeId = stream.getVideoTracks()[0]?.getSettings().deviceId;
    const want = deviceId ? cams.find((c) => c.deviceId === deviceId) : pickCamera(cams);
    if (want && want.deviceId !== activeId) {
      stream.getTracks().forEach((t) => t.stop());
      stream = await openStream(want.deviceId);
    }
    state.stream = stream;
    const current = stream.getVideoTracks()[0]?.getSettings().deviceId;
    renderCameraSelect(cams, current);
    for (const v of [$('video'), $('video2')]) v.srcObject = state.stream;
    syncCameraUI();
  } catch (err) {
    for (const id of ['cam-msg', 'cam-msg2']) $(id).textContent = t('cam.failed', { msg: err.message });
  }
}

/** Skaner va AI o'qitish bo'limlaridagi kamera tugmalari/belgilarini bir xil holatga keltiradi. */
function syncCameraUI() {
  const on = !!state.stream;
  if (flowStep <= 2) setFlow(on ? 2 : 1);
  if (on) $('btn-cam2').classList.remove('pulse');
  for (const id of ['btn-cam', 'btn-cam2']) {
    $(id).textContent = t(on ? 'cam.stop' : 'cam.on');
    $(id).classList.toggle('danger', on);
  }
  for (const id of ['cam-live', 'cam-live2']) $(id).hidden = !on;
  for (const id of ['cam-msg', 'cam-msg2']) $(id).hidden = on;
  updateButtons();
}

/** Kamerani to'liq o'chiradi (Mac'dagi yashil chiroq ham o'chadi). */
function stopCamera() {
  if (!state.stream) return;
  state.stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
  for (const v of [$('video'), $('video2')]) v.srcObject = null;
  $('cam-msg').textContent = t('cam.offNow');
  syncCameraUI();
}

for (const id of ['btn-cam', 'btn-cam2']) $(id).addEventListener('click', () => (state.stream ? stopCamera() : startCamera()));
$('cam-select').addEventListener('change', (e) => {
  const id = e.target.value;
  if (!id) return;
  try { localStorage.setItem('pf.camera', id); } catch {}
  startCamera(id);
});
// iPhone yaqinlashtirilsa/uzoqlashtirilsa ro'yxat yangilanadi.
navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
  const cams = await listCameras();
  if (cams.some((c) => c.label)) renderCameraSelect(cams, state.stream?.getVideoTracks()[0]?.getSettings().deviceId);
});
// Tab yashirilsa yoki yopilsa kamera avtomatik o'chadi.
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
window.addEventListener('pagehide', stopCamera);

function updateButtons() {
  const cam = !!state.stream;
  $('btn-capture').disabled = !cam || state.shots.length >= MAX_SHOTS;
  const canTrain = cam && ai.isReady() && !state.training;
  $('btn-sample').disabled = !canTrain;
  $('btn-burst').disabled = !canTrain;
  $('btn-check').disabled = !canTrain;
}

// ---------- skaner: tanish ----------
// ---------- skaner: bitta detalni 7 tagacha suratga olish ----------
// Har bir rasmdan embedding olinadi; tanish — barcha rasmlar o'rtacha vektori bo'yicha (bir nechta burchak → aniqroq).
const MAX_SHOTS = 7;
state.shots = [];        // [{ url, vector | null }]
state.manualPick = false; // operator detalni o'zi tanlagan bo'lsa — yangi rasm tanlovni almashtirmaydi

function meanVector(vs) {
  const m = new Float32Array(vs[0].length);
  for (const v of vs) for (let i = 0; i < m.length; i++) m[i] += v[i];
  let n = 0;
  for (const x of m) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < m.length; i++) m[i] /= n;
  return m;
}

function updateCaptureButton() {
  const n = state.shots.length;
  $('btn-capture').textContent = n ? t('shot.captureN', { n, max: MAX_SHOTS }) : t('cam.capture');
  $('btn-capture').disabled = !state.stream || n >= MAX_SHOTS;
}

async function addShot(source) {
  // Kamera hali kadr bermagan bo'lsa (masalan, iPhone endi ulanmoqda) — bo'sh rasm olmaymiz
  if (source instanceof HTMLVideoElement && (!source.videoWidth || source.readyState < 2)) {
    msg($('mv-msg'), t('cam.notReady'), 'err');
    return;
  }
  if (state.shots.length >= MAX_SHOTS) {
    msg($('mv-msg'), t('shot.max', { max: MAX_SHOTS }), 'err');
    return;
  }
  const canvas = ai.snapshot(source, $('shot'));
  const url = canvas.toDataURL('image/jpeg', 0.8);
  const vector = ai.isReady() ? await ai.embed(canvas) : null; // AI yo'q bo'lsa ham rasm saqlanadi
  state.shots.push({ url, vector });
  recompute();
}

/** Rasmlar o'zgarganda: o'rtacha vektor → AI taxmini → ekran. */
function recompute() {
  if (!state.shots.length) {
    state.current = null;
    state.manualPick = false;
    $('pred').innerHTML = `<span class="muted">${t('pred.empty')}</span>`;
    $('mv-part').value = '';
    setFlow(state.stream ? 2 : 1);
    updateCaptureButton();
    return;
  }
  const vectors = state.shots.map((s) => s.vector).filter(Boolean);
  const vector = vectors.length ? meanVector(vectors) : null;
  state.current = { vector, vectors, predictions: vector ? ai.predict(vector) : [] };
  renderPrediction();
  setFlow(3);
  updateCaptureButton();
}

function renderPrediction() {
  const n = state.shots.length;
  const strip = `<div class="shots">
    <div class="shots-head"><b>${t('shot.count', { n, max: MAX_SHOTS })}</b>
      <button type="button" class="link shot-clear">${t('shot.clearAll')}</button></div>
    <div class="shots-grid">${state.shots.map((sh, i) => `<figure><img src="${sh.url}" alt="${esc(t('pred.imgAlt'))} ${i + 1}">
      <button type="button" class="thumb-del" data-shot="${i}" title="${esc(t('shot.discardHint'))}">✕</button><span class="shot-no">${i + 1}</span></figure>`).join('')}
      ${n < MAX_SHOTS ? `<div class="shot-slot" title="${esc(t('shot.moreHint'))}">+</div>` : ''}</div>
  </div>`;

  let result;
  const { predictions, vector } = state.current;
  if (!vector) {
    result = `<span class="muted">${t('pred.notReady')}</span>`;
  } else if (!predictions.length) {
    result = `<b>${t('pred.untrained')}</b><br><span class="muted">${t('pred.untrainedHint')}</span>`;
    if (!state.manualPick) $('mv-part').value = '';
  } else {
    const top = predictions[0];
    const unknown = top.similarity < ai.UNKNOWN_SIMILARITY;
    result = `<div class="pred-list">
      ${unknown ? `<div class="tag warn">${t('pred.unknown')}</div>` : ''}
      ${predictions.map((p, i) => `
        <button type="button" class="pred-item ${i === 0 ? 'active' : ''}" data-id="${esc(p.partId)}">
          <span class="name-cell">${partThumb(state.partById.get(p.partId), partName(p.partId), 'sm')}<span>${esc(partName(p.partId))}</span></span>
          <span class="bar"><i style="width:${pct(p.confidence)}"></i></span>
          <b>${pct(p.confidence)}</b>
        </button>`).join('')}
      ${n < 3 ? `<span class="muted small">${t('shot.moreHint')}</span>` : ''}
    </div>`;
    if (!state.manualPick) $('mv-part').value = unknown ? '' : top.partId;
  }
  $('pred').innerHTML = `${strip}<div class="pred-result">${result}</div>`;
  highlightPrediction();
}

function highlightPrediction() {
  document.querySelectorAll('.pred-item').forEach((b) => b.classList.toggle('active', b.dataset.id === $('mv-part').value));
}
$('pred').addEventListener('click', (e) => {
  const del = e.target.closest('[data-shot]');
  if (del) {
    state.shots.splice(Number(del.dataset.shot), 1);
    recompute();
    return msg($('mv-msg'), t(state.shots.length ? 'shot.removed' : 'shot.discarded'), 'info');
  }
  if (e.target.closest('.shot-clear')) {
    state.shots = [];
    recompute();
    return msg($('mv-msg'), t('shot.discarded'), 'info');
  }
  if (e.target.closest('.shot-slot') && !$('btn-capture').disabled) return $('btn-capture').click();
  const b = e.target.closest('.pred-item');
  if (!b) return;
  $('mv-part').value = b.dataset.id;
  state.manualPick = true;
  highlightPrediction();
});
$('mv-part').addEventListener('change', () => { state.manualPick = true; highlightPrediction(); });

$('btn-capture').addEventListener('click', () => addShot($('video')).catch((e) => msg($('mv-msg'), tError(e), 'err')));
$('file').addEventListener('change', async (e) => {
  // Bir nechta rasm tanlash mumkin — qolgan joy (7 tagacha) miqdorida olinadi
  const files = [...e.target.files].slice(0, MAX_SHOTS - state.shots.length);
  e.target.value = '';
  for (const f of files) {
    try { await addShot(await loadImage(f)); } catch (err) { msg($('mv-msg'), tError(err), 'err'); }
  }
});

function loadImage(file) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(img.src); ok(img); };
    img.onerror = () => fail(new Error(t('err.image')));
    img.src = URL.createObjectURL(file);
  });
}

// ---------- skaner: katalogda yo'q yangi detal ----------
// Oqim: suratga olish → "+ Katalogda yo'q detal" → SKU/nom → detal yaratiladi va tanlanadi →
// Tasdiqlash: kirim yoziladi va shu surat yangi detalning birinchi AI namunasi bo'ladi.
function toggleNewPart(open) {
  $('np-box').hidden = !open;
  if (open) $('np-sku').focus();
  else ['np-sku', 'np-name', 'np-name-ko', 'np-unit', 'np-cat'].forEach((id) => ($(id).value = ''));
}
$('np-open').addEventListener('click', () => toggleNewPart($('np-box').hidden));
$('np-cancel').addEventListener('click', () => toggleNewPart(false));
$('np-box').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('np-save').click(); } });
$('np-save').addEventListener('click', async () => {
  try {
    const p = await api.createPart({
      sku: $('np-sku').value,
      name: $('np-name').value,
      unit: $('np-unit').value,
      category: $('np-cat').value,
      labels: { ko: { name: $('np-name-ko').value } },
    });
    await loadParts();
    $('mv-part').value = p.id;
    highlightPrediction();
    toggleNewPart(false);
    state.type = 'IN';
    $('mv-type').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === 'IN'));
    msg($('mv-msg'), t('np.added', { name: L(p).name }), 'info');
  } catch (err) {
    msg($('np-msg'), tError(err), 'err');
  }
});

// ---------- skaner: tasdiqlash ----------
$('mv-type').addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v) return;
  state.type = v;
  $('mv-type').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === v));
});

$('mv-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const partId = $('mv-part').value;
  if (!partId) return msg($('mv-msg'), t('mv.choosePart'), 'err');
  const top = state.current?.predictions?.[0];
  try {
    const m = await api.recordMovement({
      partId,
      type: state.type,
      qty: Number($('mv-qty').value), // kim yozgani — server sessiyadan oladi
      note: $('mv-note').value,
      predictedPartId: top?.partId ?? null,
      confidence: top?.confidence ?? null,
    });
    // Faol o'qitish: AI xato qilgan yoki bilmagan bo'lsa, operator tanlovi yangi namuna bo'ladi.
    let learned = '';
    if ($('mv-learn').checked && state.current?.vectors?.length && (!top || top.partId !== partId)) {
      for (const v of state.current.vectors) await saveSample(partId, v); // har bir burchak — alohida namuna
      learned = t('mv.learnedN', { n: state.current.vectors.length });
    }
    const p = state.partById.get(partId);
    msg($('mv-msg'), t('mv.done', { type: t(m.type === 'IN' ? 'mv.in' : 'mv.out'), name: L(p).name, qty: m.qty, unit: L(p).unit, balance: m.balanceAfter }) + learned);
    $('mv-qty').value = 1;
    $('mv-note').value = '';
    ensurePartPhoto(partId, state.shots[0]?.url);
    showIntakeBanner(m, p);
    loadIntake();
    setFlow(4);
    setTimeout(() => setFlow(state.stream ? 2 : 1), 4000);
    state.current = null;
    state.shots = [];
    state.manualPick = false;
    updateCaptureButton();
    $('pred').innerHTML = `<span class="muted">${t('pred.next')}</span>`;
  } catch (err) {
    if (err.code === 'INSUFFICIENT_STOCK' && err.params) {
      const lp = L(state.partById.get(partId));
      err.params = { ...err.params, name: lp.name, unit: lp.unit };
    }
    msg($('mv-msg'), tError(err), 'err');
  }
});

// ---------- detal rasmi: birinchi olingan surat ----------
const THUMB = 96;

/** Kvadrat rasm (canvas yoki data URL) → 96px JPEG data URL. */
async function makeThumb(source) {
  let img = source;
  if (typeof source === 'string') {
    img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = source; });
  }
  const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, side = Math.min(w, h);
  const c = document.createElement('canvas');
  c.width = c.height = THUMB;
  c.getContext('2d').drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, THUMB, THUMB);
  return c.toDataURL('image/jpeg', 0.75);
}

/** Detalda hali rasm bo'lmasa — shu suratni uning rasmi qilib saqlaydi (xato bo'lsa jim o'tadi). */
async function ensurePartPhoto(partId, source) {
  const part = state.partById.get(partId);
  if (!part || part.photo || !source || !can('sample:create')) return;
  try {
    const r = await api.setPartPhoto(partId, await makeThumb(source));
    if (r.part.photo) part.photo = r.part.photo;
    renderCatalog();
    renderTrain();
    loadIntake();
  } catch (err) {
    console.warn('photo', err);
  }
}

// ---------- AI o'qitish ----------
const SAMPLE_TARGET = 10; // bir detal uchun tavsiya etilgan namuna soni
const SAMPLE_OK = 5;      // shundan keyin tanish odatda ishonchli bo'ladi
const thumbs = [];        // shu sessiyada olingan rasmlar (faqat ko'rsatish uchun)

async function saveSample(partId, vector) {
  const saved = await api.addSample(partId, Array.from(vector));
  ai.addLocalSample(partId, vector, saved.id);
  return saved;
}

async function trainFrom(source) {
  const partId = $('train-part').value;
  if (!partId) throw new Error(t('mv.choosePart'));
  const canvas = ai.snapshot(source, $('shot'));
  const vector = await ai.embed(canvas);
  const saved = await saveSample(partId, vector);
  thumbs.unshift({ id: saved.id, partId, url: canvas.toDataURL('image/jpeg', 0.7) });
  thumbs.length = Math.min(thumbs.length, 16);
  ensurePartPhoto(partId, canvas);
  flash();
  renderTrain();
}

function flash() {
  const f = $('train-flash');
  f.classList.remove('on');
  void f.offsetWidth; // animatsiyani qayta boshlash
  f.classList.add('on');
}

/** O'qitish amalini bitta joyda bajaradi: tugmalarni bloklaydi, xatoni ko'rsatadi. */
async function runTraining(fn) {
  if (state.training) return;
  state.training = true;
  updateButtons();
  try {
    await fn();
  } catch (e) {
    msg($('train-msg'), tError(e), 'err');
  } finally {
    state.training = false;
    updateButtons();
  }
}

$('btn-sample').addEventListener('click', () => runTraining(async () => {
  await trainFrom($('video2'));
  msg($('train-msg'), t('train.saved'));
}));

$('btn-burst').addEventListener('click', () => runTraining(async () => {
  for (let i = 1; i <= 5; i++) {
    msg($('train-msg'), t('train.burstStep', { i }), 'info');
    await new Promise((r) => setTimeout(r, 700));
    await trainFrom($('video2'));
  }
  msg($('train-msg'), t('train.burstDone'));
}));

$('train-files').addEventListener('change', (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  runTraining(async () => {
    if (!ai.isReady()) throw new Error(t('err.modelNotLoaded'));
    for (const [i, f] of files.entries()) {
      msg($('train-msg'), t('train.fileStep', { i: i + 1, n: files.length }), 'info');
      await trainFrom(await loadImage(f));
    }
    msg($('train-msg'), t('train.filesDone', { n: files.length }));
  });
});

// AI hozir kameradagi detalni nima deb taniyotganini ko'rsatadi (namuna saqlanmaydi).
let checkTimer;
$('btn-check').addEventListener('click', () => runTraining(async () => {
  const box = $('train-check');
  const vector = await ai.embed(ai.snapshot($('video2'), $('shot')));
  const [top] = ai.predict(vector);
  let text, kind;
  if (!top) { text = t('train.checkEmpty'); kind = 'warn'; }
  else if (top.similarity < ai.UNKNOWN_SIMILARITY) { text = t('train.checkUnknown'); kind = 'warn'; }
  else { text = t('train.checkResult', { name: partName(top.partId), pct: pct(top.confidence) }); kind = 'ok'; }
  box.textContent = text;
  box.className = `check-overlay ${kind}`;
  box.hidden = false;
  clearTimeout(checkTimer);
  checkTimer = setTimeout(() => { box.hidden = true; }, 3500);
}));

// Space — tez namuna olish (faqat AI o'qitish bo'limida, matn maydonida emas).
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat) return;
  if (!$('tab-train').classList.contains('active')) return;
  if (e.target.closest('input, select, textarea, button')) return;
  e.preventDefault();
  if (!$('btn-sample').disabled) $('btn-sample').click();
});

$('train-part').addEventListener('change', renderTrainProgress);

// ---------- AI o'qitish: katalogda yo'q yangi detal ----------
// Oqim: "+ 새 부품" → nomi (kategoriya/birlik ixtiyoriy) → detal yaratiladi va o'qitish uchun tanlanadi → namuna olish.
function toggleTrainNew(open) {
  $('tn-box').hidden = !open;
  if (!open) return ['tn-name', 'tn-name-ko', 'tn-cat', 'tn-unit'].forEach((id) => ($(id).value = ''));
  // Mavjud kategoriya/birliklardan taklif
  const cats = [...new Set(state.parts.map((p) => p.category).filter(Boolean))].sort();
  const units = [...new Set(['pcs', 'set', ...state.parts.map((p) => p.unit).filter(Boolean)])].sort();
  $('tn-cats').innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join('');
  $('tn-units').innerHTML = units.map((u) => `<option value="${esc(u)}">`).join('');
  $('tn-msg').textContent = '';
  $('tn-name').focus();
}
$('tn-open').addEventListener('click', () => toggleTrainNew($('tn-box').hidden));
$('tn-cancel').addEventListener('click', () => toggleTrainNew(false));
$('tn-box').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('tn-save').click(); } });

/** Mavjud detallardan kategoriya/birlik tarjimalarini olish (qayta yozmaslik uchun). */
function knownLabel(field, value, lang) {
  if (!value) return '';
  return state.parts.find((p) => p[field] === value && p.labels?.[lang]?.[field])?.labels[lang][field] ?? '';
}

$('tn-save').addEventListener('click', async () => {
  const category = $('tn-cat').value.trim();
  const unit = $('tn-unit').value.trim();
  try {
    const p = await api.createPart({
      name: $('tn-name').value,
      category,
      unit,
      labels: {
        ko: { name: $('tn-name-ko').value, category: knownLabel('category', category, 'ko'), unit: knownLabel('unit', unit, 'ko') },
      },
    });
    await loadParts();
    $('train-part').value = p.id;
    toggleTrainNew(false);
    renderTrain();
    msg($('train-msg'), t('train.newCreated', { name: L(p).name, sku: p.sku }), 'info');
    $('video2').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!state.stream) $('btn-cam2').classList.add('pulse');
  } catch (err) {
    msg($('tn-msg'), tError(err), 'err');
  }
});

function renderTrainProgress() {
  const p = state.partById.get($('train-part').value);
  if (!p) { $('train-progress-label').textContent = ''; $('train-bar').style.width = '0'; return; }
  const n = ai.sampleCounts().get(p.id) || 0;
  $('train-progress-label').textContent = t(n >= SAMPLE_TARGET ? 'train.progressDone' : 'train.progress', { name: L(p).name, n, target: SAMPLE_TARGET });
  $('train-bar').style.width = `${Math.min(100, (n / SAMPLE_TARGET) * 100)}%`;
  $('train-bar').className = n >= SAMPLE_OK ? 'ok' : '';
}

function renderTrain() {
  const counts = ai.sampleCounts();
  const selected = $('train-part').value;
  $('train-body').innerHTML = [...state.parts]
    .sort((a, b) => L(a).name.localeCompare(L(b).name, locale()))
    .map((p) => {
      const n = counts.get(p.id) || 0;
      const w = Math.min(100, (n / SAMPLE_TARGET) * 100);
      return `<tr class="pick ${p.id === selected ? 'selected' : ''}" data-pick="${esc(p.id)}">
        <td><div class="name-cell">${partThumb(p, L(p).name)}<div>${esc(L(p).name)} ${newBadge(p)}<div class="sub mono">${esc(p.sku)}</div></div></div></td>
        <td><span class="bar mini"><i class="${n >= SAMPLE_OK ? 'ok' : ''}" style="width:${w}%"></i></span></td>
        <td class="num"><span class="tag ${n >= SAMPLE_OK ? 'ok' : n ? 'warn' : ''}">${n}</span></td>
        <td class="num">${n && can('sample:delete') ? `<button class="link" data-clear="${esc(p.id)}">${t('train.clear')}</button>` : ''}</td></tr>`;
    }).join('');
  // Har bir olingan namunada ✕ — noto'g'ri rasmni o'chirish (o'zi olganini; menejer — istalganini)
  $('train-thumbs').innerHTML = thumbs
    .map((th) => `<figure><img src="${th.url}" alt=""><button type="button" class="thumb-del" data-del-sample="${esc(th.id)}" title="${esc(t('train.deleteSample'))}" aria-label="${esc(t('train.deleteSample'))}">✕</button><figcaption>${esc(partName(th.partId))}</figcaption></figure>`).join('');
  renderTrainProgress();
  renderCatalog();
  if (ai.isReady()) pill('ai', 'st.aiReady', { n: [...counts.values()].reduce((a, b) => a + b, 0) }, 'ok');
}

$('train-thumbs').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-del-sample]');
  if (!b) return;
  const id = b.dataset.delSample;
  b.disabled = true;
  try {
    await api.deleteSample(id);
    ai.removeLocalSample(id);
    const k = thumbs.findIndex((th) => th.id === id);
    if (k >= 0) thumbs.splice(k, 1);
    renderTrain();
    msg($('train-msg'), t('train.sampleDeleted'), 'info');
  } catch (err) {
    b.disabled = false;
    msg($('train-msg'), tError(err), 'err');
  }
});

$('train-body').addEventListener('click', async (e) => {
  const clearId = e.target.dataset.clear;
  if (clearId) {
    const n = ai.sampleCounts().get(clearId) || 0;
    if (!confirm(t('train.clearConfirm', { name: partName(clearId), n }))) return;
    try {
      await api.clearSamples(clearId); // faqat admin (avval /admin da kiring)
    } catch (err) {
      return msg($('train-msg'), tError(err), 'err');
    }
    ai.removeLocalSamples(clearId);
    for (let i = thumbs.length - 1; i >= 0; i--) if (thumbs[i].partId === clearId) thumbs.splice(i, 1);
    renderTrain();
    return;
  }
  const row = e.target.closest('tr[data-pick]');
  if (row) {
    $('train-part').value = row.dataset.pick;
    renderTrain();
  }
});

// ---------- til ----------
function renderLangSwitch() {
  $('lang').innerHTML = Object.entries(LANGS)
    .map(([k, name]) => `<button type="button" data-lang="${k}" class="${k === getLang() ? 'active' : ''}">${esc(name)}</button>`)
    .join('');
}
$('lang').addEventListener('click', async (e) => {
  const l = e.target.closest('button')?.dataset.lang;
  if (!l || l === getLang()) return;
  setLang(l);
  renderLangSwitch();
  renderUserMenu($('user-menu'));
  // Dinamik qismlarni joriy tilda qayta chizish
  syncCameraUI();
  for (const [which, p] of Object.entries(state.pills)) if (p) pill(which, ...p);
  if (state.shots.length) renderPrediction();
  updateCaptureButton();
  for (const id of ['mv-msg', 'np-msg', 'part-msg', 'train-msg']) $(id).textContent = '';
  if (state.parts.length) await loadParts();
  loadIntake();
  renderTrain();
  const active = document.querySelector('#tabs button.active')?.dataset.tab;
  if (active === 'stock') renderStock();
  if (active === 'history') renderHistory();
});

// ---------- ishga tushirish ----------
// Boshqalar qo'shgan yangi detallar ko'rinsin: har daqiqada katalogni yangilash (sahifa ko'rinib turganda)
setInterval(() => { if (!document.hidden && state.parts.length) loadParts().catch(() => {}); }, 60_000);

async function init() {
  applyStatic();
  renderLangSwitch();
  // Kirmagan bo'lsa — /login ga yo'naltiriladi
  await requireSession('stock:read');
  document.body.classList.remove('booting');
  renderUserMenu($('user-menu'));
  $('link-admin').hidden = !(can('stock:adjust') || can('user:manage'));
  $('np-open').hidden = !can('part:create');
  $('tn-open').hidden = !can('part:create');
  setFlow(1);
  try {
    const h = await api.health();
    pill('server', 'st.server', { s: h.storage }, 'ok');
  } catch {
    pill('server', 'st.serverDown', {}, 'err');
    return;
  }
  await loadParts();
  loadIntake();

  pill('ai', 'st.aiLoading', {}, 'info');
  try {
    const [, samples] = await Promise.all([ai.loadModel(), api.samples()]);
    ai.setSamples(samples);
    pill('ai', 'st.aiReady', { n: samples.length }, 'ok');
  } catch (err) {
    console.error(err);
    pill('ai', 'st.aiNone', {}, 'err');
  }
  renderTrain();
  updateButtons();
}
init();
