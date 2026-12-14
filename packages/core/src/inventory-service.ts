import { randomUUID } from 'node:crypto';
import type { Movement, MovementType, Part, PartLabel, Sample, StockRow } from './domain.ts';
import type { Repository } from './repository.ts';
import { AppError } from './errors.ts';

const now = () => new Date().toISOString();
const str = (v: unknown, field: string, max = 200): string => {
  if (typeof v !== 'string' || !v.trim()) throw new AppError(400, 'REQUIRED', `"${field}" is required`, { field });
  if (v.length > max) throw new AppError(400, 'TOO_LONG', `"${field}" is too long`, { field });
  return v.trim();
};
const optStr = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** { ko: { name, category, unit }, uz: {...} } — til kodi 2–5 harf, ko'pi bilan 10 ta til. */
function parseLabels(v: unknown): Record<string, PartLabel> {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new AppError(400, 'INVALID', '"labels" must be an object', { field: 'labels' });
  const out: Record<string, PartLabel> = {};
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > 10) throw new AppError(400, 'INVALID', 'too many label languages', { field: 'labels' });
  for (const [lang, raw] of entries) {
    if (!/^[a-z]{2,5}$/.test(lang) || !raw || typeof raw !== 'object') throw new AppError(400, 'INVALID', `bad label "${lang}"`, { field: 'labels' });
    const r = raw as Record<string, unknown>;
    const label: PartLabel = {};
    const name = optStr(r.name, 200), category = optStr(r.category, 100), unit = optStr(r.unit, 20);
    if (name) label.name = name;
    if (category) label.category = category;
    if (unit) label.unit = unit;
    if (Object.keys(label).length) out[lang] = label;
  }
  return out;
}

/** Detal rasmi: faqat kichik JPEG/PNG/WebP data URL (ro'yxatlarda ko'rsatish uchun). */
export const PHOTO_MAX_CHARS = 40_000; // ~30 KB
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const VECTOR_MIN = 64;
export const VECTOR_MAX = 4096;

/** Biznes mantiq: katalog, kirim/chiqim, qoldiq, AI namunalar. */
export class InventoryService {
  private repo: Repository;
  constructor(repo: Repository) {
    this.repo = repo;
  }

  // ---------- Katalog ----------
  /** Odatda arxivlanganlar ko'rsatilmaydi; admin uchun includeArchived=true. */
  async listParts(includeArchived = false) {
    const parts = await this.repo.listParts();
    return includeArchived ? parts : parts.filter((p) => !p.archived);
  }

  /**
   * Admin: detalni olib tashlash. Harakat tarixi bo'lsa — audit buzilmasligi uchun arxivlanadi,
   * bo'lmasa — butunlay o'chiriladi.
   */
  async removePart(id: string): Promise<{ result: 'deleted' | 'archived' }> {
    const part = await this.mustGetPart(id);
    if (await this.repo.hasMovements(id)) {
      await this.repo.updatePart({ ...part, archived: true });
      return { result: 'archived' };
    }
    await this.repo.deletePart(id);
    return { result: 'deleted' };
  }

  /** Admin: inventarizatsiya — haqiqiy sanalgan miqdorni kiritadi, farq kirim/chiqim bo'lib yoziladi. */
  async setStock(partId: string, input: Record<string, unknown>): Promise<Movement> {
    await this.mustGetPart(partId);
    const qty = Number(input.qty);
    if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000) throw new AppError(400, 'INVALID', '"qty" must be a non-negative integer', { field: 'qty' });
    const delta = qty - (await this.repo.getBalance(partId));
    if (delta === 0) throw new AppError(400, 'NO_CHANGE', 'Stock already equals the counted quantity');
    return this.recordMovement({
      partId,
      type: delta > 0 ? 'IN' : 'OUT',
      qty: Math.abs(delta),
      operator: optStr(input.operator, 60) || 'admin',
      userId: input.userId,
      note: optStr(input.note) || 'Stock count',
    });
  }

  /**
   * Yangi detal.
   * - sku bo'sh bo'lsa — avtomatik: kategoriya (yoki nom) harflaridan prefiks + tartib raqam, masalan "BRA-007".
   * - initialQty > 0 bo'lsa — darhol boshlang'ich kirim yoziladi (alohida qadam shart emas).
   * - createdBy — kim qo'shgani (route sessiyadan beradi); "NEW" belgisi shunga qarab ko'rsatiladi.
   */
  async createPart(input: Record<string, unknown>): Promise<Part> {
    const name = str(input.name, 'name');
    const category = optStr(input.category, 100);
    const rawSku = typeof input.sku === 'string' ? input.sku.trim() : '';
    if (rawSku.length > 64) throw new AppError(400, 'TOO_LONG', '"sku" is too long', { field: 'sku' });
    const sku = rawSku || (await this.nextSku(category || name));
    if (await this.repo.findPartBySku(sku)) throw new AppError(409, 'DUPLICATE_SKU', `SKU "${sku}" already exists`, { sku });
    const minStock = Number(input.minStock || 0);
    if (!Number.isInteger(minStock) || minStock < 0) throw new AppError(400, 'INVALID', '"minStock" must be a non-negative integer', { field: 'minStock' });
    const initialQty = Number(input.initialQty || 0);
    if (!Number.isInteger(initialQty) || initialQty < 0 || initialQty > 100_000) throw new AppError(400, 'INVALID', '"initialQty" must be a non-negative integer', { field: 'initialQty' });
    const cb = input.createdBy as { id?: unknown; name?: unknown } | undefined;
    const createdBy = cb && typeof cb.id === 'string' ? { id: cb.id, name: optStr(cb.name, 60) } : null;

    const part: Part = {
      id: randomUUID(),
      sku,
      name,
      category,
      unit: optStr(input.unit, 20) || 'pcs',
      labels: parseLabels(input.labels),
      minStock,
      createdBy,
      createdAt: now(),
    };
    await this.repo.insertPart(part);
    if (initialQty > 0) {
      await this.recordMovement({
        partId: part.id, type: 'IN', qty: initialQty, note: 'Initial stock',
        operator: input.operator, userId: input.userId,
      });
    }
    return part;
  }

  /** "Brake System" → "BRA-001", "BRA-002"…; lotin harflari bo'lmasa — "PRT-…". */
  private async nextSku(source: string): Promise<string> {
    const letters = source.toUpperCase().replace(/[^A-Z]/g, '');
    const prefix = letters.slice(0, 3).padEnd(3, 'X') === 'XXX' ? 'PRT' : letters.slice(0, 3).padEnd(3, 'X');
    const used = new Set((await this.repo.listParts()).map((p) => p.sku.toUpperCase()));
    for (let n = 1; ; n++) {
      const sku = `${prefix}-${String(n).padStart(3, '0')}`;
      if (!used.has(sku)) return sku;
    }
  }

  async updatePart(id: string, input: Record<string, unknown>): Promise<Part> {
    const part = await this.mustGetPart(id);
    const next: Part = { ...part };
    if (input.name !== undefined) next.name = str(input.name, 'name');
    if (input.category !== undefined) next.category = optStr(input.category, 100);
    if (input.unit !== undefined) next.unit = optStr(input.unit, 20) || 'pcs';
    if (input.labels !== undefined) next.labels = parseLabels(input.labels);
    if (input.archived !== undefined) next.archived = input.archived === true;
    if (input.minStock !== undefined) {
      const n = Number(input.minStock);
      if (!Number.isInteger(n) || n < 0) throw new AppError(400, 'INVALID', '"minStock" must be a non-negative integer', { field: 'minStock' });
      next.minStock = n;
    }
    await this.repo.updatePart(next);
    return next;
  }

  // ---------- Qoldiq ----------
  async getStock(includeArchived = false): Promise<StockRow[]> {
    const [parts, balances] = await Promise.all([this.listParts(includeArchived), this.repo.getAllBalances()]);
    return parts.map((part) => {
      const qty = balances.get(part.id) ?? 0;
      return { part, qty, low: qty <= part.minStock };
    });
  }

  // ---------- Kirim / chiqim ----------
  /**
   * Operator tasdiqlagan harakatni yozadi.
   * predictedPartId/confidence — AI nima degan edi (audit va aniqlikni o'lchash uchun).
   */
  async recordMovement(input: Record<string, unknown>): Promise<Movement> {
    const partId = str(input.partId, 'partId', 64);
    const part = await this.mustGetPart(partId);

    const type = input.type;
    if (type !== 'IN' && type !== 'OUT') throw new AppError(400, 'INVALID', '"type" must be IN or OUT', { field: 'type' });

    const qty = Number(input.qty);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 100_000) throw new AppError(400, 'INVALID', '"qty" must be a positive integer', { field: 'qty' });

    let predictedPartId: string | null = null;
    if (typeof input.predictedPartId === 'string' && input.predictedPartId) {
      predictedPartId = input.predictedPartId;
    }
    let confidence: number | null = null;
    if (input.confidence !== undefined && input.confidence !== null) {
      const c = Number(input.confidence);
      if (!Number.isFinite(c) || c < 0 || c > 1) throw new AppError(400, 'INVALID', '"confidence" must be between 0 and 1', { field: 'confidence' });
      confidence = c;
    }

    const delta = (type as MovementType) === 'IN' ? qty : -qty;
    const saved = await this.repo.applyMovement(
      {
        id: randomUUID(),
        partId,
        type,
        qty,
        predictedPartId,
        confidence,
        corrected: predictedPartId !== null && predictedPartId !== partId,
        operator: optStr(input.operator, 60) || 'operator',
        userId: typeof input.userId === 'string' ? input.userId : null,
        note: optStr(input.note),
        createdAt: now(),
      },
      delta,
    );
    if (!saved) {
      const bal = await this.repo.getBalance(partId);
      throw new AppError(409, 'INSUFFICIENT_STOCK', `Insufficient stock for "${part.name}": ${bal} ${part.unit}, requested ${qty}`, { name: part.name, balance: bal, unit: part.unit, qty });
    }
    return saved;
  }

  listMovements(partId: string | undefined, limit: number) {
    const l = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 1000) : 100;
    return this.repo.listMovements({ partId: partId || undefined, limit: l });
  }

  // ---------- AI namunalar ----------
  listSamples() {
    return this.repo.listSamples();
  }

  async addSample(input: Record<string, unknown>): Promise<Sample> {
    const partId = str(input.partId, 'partId', 64);
    await this.mustGetPart(partId);
    const v = input.vector;
    if (!Array.isArray(v) || v.length < VECTOR_MIN || v.length > VECTOR_MAX || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
      throw new AppError(400, 'INVALID', '"vector" must be an array of numbers', { field: 'vector' });
    }
    const samples = await this.repo.listSamples();
    if (samples.length && samples[0].vector.length !== v.length) {
      throw new AppError(400, 'VECTOR_MISMATCH', `Vector length mismatch: expected ${samples[0].vector.length}, got ${v.length}`, { expected: samples[0].vector.length, got: v.length });
    }
    const createdBy = typeof input.createdBy === 'string' ? input.createdBy : null;
    const sample: Sample = { id: randomUUID(), partId, vector: v as number[], createdBy, createdAt: now() };
    await this.repo.insertSample(sample);
    return sample;
  }

  /**
   * Detal rasmini o'rnatish. Rasm bo'lmasa — istalgan operator qo'yadi (birinchi surat);
   * bor bo'lsa — faqat canOverwrite (part:update) almashtira oladi, aks holda o'zgarishsiz qaytadi.
   */
  async setPartPhoto(id: string, photo: unknown, canOverwrite: boolean): Promise<{ updated: boolean; part: Part }> {
    const part = await this.mustGetPart(id);
    if (photo === null) {
      if (!canOverwrite) throw new AppError(403, 'FORBIDDEN', 'Only managers can remove a photo');
      const next = { ...part, photo: null };
      await this.repo.updatePart(next);
      return { updated: true, part: next };
    }
    if (typeof photo !== 'string' || photo.length > PHOTO_MAX_CHARS || !PHOTO_RE.test(photo)) {
      throw new AppError(400, 'INVALID', 'Photo must be a small base64 image data URL', { field: 'photo' });
    }
    if (part.photo && !canOverwrite) return { updated: false, part };
    const next = { ...part, photo };
    await this.repo.updatePart(next);
    return { updated: true, part: next };
  }

  /**
   * Bitta namunani o'chirish (noto'g'ri olingan rasm).
   * canDeleteAny — menejer/admin; aks holda faqat o'zi olgan namunani o'chira oladi.
   */
  async deleteSample(id: string, userId: string, canDeleteAny: boolean) {
    const sample = await this.repo.getSample(id);
    if (!sample) throw new AppError(404, 'NOT_FOUND', 'Sample not found');
    if (!canDeleteAny && sample.createdBy !== userId) throw new AppError(403, 'FORBIDDEN', 'You can delete only your own samples');
    await this.repo.deleteSample(id);
    return { deleted: 1, partId: sample.partId };
  }

  async clearSamples(partId: string) {
    await this.mustGetPart(partId);
    return this.repo.deleteSamplesByPart(partId);
  }

  // ---------- yordamchi ----------
  private async mustGetPart(id: string): Promise<Part> {
    const p = await this.repo.getPart(id);
    if (!p) throw new AppError(404, 'NOT_FOUND', 'Part not found');
    return p;
  }
}
