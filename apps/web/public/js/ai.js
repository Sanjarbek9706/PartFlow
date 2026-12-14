// AI tanish moduli.
// Tayyor MobileNet v2 rasmni 1280 o'lchamli vektor (embedding)ga aylantiradi.
// Har bir detal uchun saqlangan namuna vektorlari bilan kosinus o'xshashlik solishtiriladi (k-NN).
// Afzalligi: yangi detal qo'shish uchun modelni qayta o'qitish kerak emas — faqat namuna rasmlar.

const INPUT = 224;
let model = null;
let samples = []; // { partId, vector: Float32Array (normalizatsiyalangan) }

export const UNKNOWN_SIMILARITY = 0.55; // bundan past bo'lsa "noma'lum detal" deb hisoblanadi

export async function loadModel() {
  if (!window.tf || !window.mobilenet) throw new Error('TensorFlow.js failed to load (internet or CDN)');
  await tf.ready();
  model = await mobilenet.load({ version: 2, alpha: 1.0 });
  return model;
}
export const isReady = () => model !== null;

/** Video/rasm/canvas dan markaziy kvadratni 224x224 canvasga kesib oladi. */
export function snapshot(source, canvas) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const side = Math.min(w, h);
  canvas.width = INPUT;
  canvas.height = INPUT;
  canvas.getContext('2d').drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, INPUT, INPUT);
  return canvas;
}

/** Rasmdan L2-normalizatsiyalangan embedding vektori. */
export async function embed(canvas) {
  if (!model) throw new Error('AI model not loaded');
  const vec = tf.tidy(() => {
    const t = model.infer(canvas, true).flatten();
    return t.div(t.norm());
  });
  const data = await vec.data();
  vec.dispose();
  return Float32Array.from(data);
}

export function setSamples(list) {
  samples = list.map((s) => ({ id: s.id, partId: s.partId, vector: normalize(Float32Array.from(s.vector)) }));
}
export function addLocalSample(partId, vector, id) {
  samples.push({ id, partId, vector });
}
/** Bitta namunani (id bo'yicha) xotiradan olib tashlash. */
export function removeLocalSample(id) {
  samples = samples.filter((s) => s.id !== id);
}
export function removeLocalSamples(partId) {
  samples = samples.filter((s) => s.partId !== partId);
}
export function sampleCounts() {
  const m = new Map();
  for (const s of samples) m.set(s.partId, (m.get(s.partId) || 0) + 1);
  return m;
}

/**
 * Har bir detal uchun ball = eng yaqin 3 namunaning o'rtacha o'xshashligi.
 * Ishonch = ballar bo'yicha softmax. Natija: [{ partId, similarity, confidence }] kamayish tartibida.
 */
export function predict(vector, topN = 3) {
  if (!samples.length) return [];
  const byPart = new Map();
  for (const s of samples) {
    const sim = dot(vector, s.vector);
    if (!byPart.has(s.partId)) byPart.set(s.partId, []);
    byPart.get(s.partId).push(sim);
  }
  const scored = [...byPart.entries()].map(([partId, sims]) => {
    sims.sort((a, b) => b - a);
    const top = sims.slice(0, 3);
    return { partId, similarity: top.reduce((a, b) => a + b, 0) / top.length };
  });
  const T = 0.05; // harorat: kichik bo'lsa farqlar keskinroq
  const max = Math.max(...scored.map((s) => s.similarity));
  const exps = scored.map((s) => Math.exp((s.similarity - max) / T));
  const sum = exps.reduce((a, b) => a + b, 0);
  return scored
    .map((s, i) => ({ ...s, confidence: exps[i] / sum }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, topN);
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
function normalize(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}
