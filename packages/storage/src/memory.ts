import type { Movement, Part, Repository, Sample, User } from '@partflow/core';

/** Sinov bosqichi uchun: hamma narsa RAMda. Server qayta ishga tushsa ma'lumot o'chadi. */
export class MemoryRepository implements Repository {
  private parts = new Map<string, Part>();
  private balances = new Map<string, number>();
  private movements: Movement[] = [];
  private samples: Sample[] = [];
  private users = new Map<string, User>();

  async listParts() {
    return [...this.parts.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  async getPart(id: string) {
    return this.parts.get(id) ?? null;
  }
  async findPartBySku(sku: string) {
    const s = sku.toLowerCase();
    return [...this.parts.values()].find((p) => p.sku.toLowerCase() === s) ?? null;
  }
  async insertPart(part: Part) {
    this.parts.set(part.id, part);
    this.balances.set(part.id, 0);
  }
  async updatePart(part: Part) {
    this.parts.set(part.id, part);
  }
  async deletePart(id: string) {
    this.parts.delete(id);
    this.balances.delete(id);
    this.samples = this.samples.filter((s) => s.partId !== id);
  }
  async hasMovements(partId: string) {
    return this.movements.some((m) => m.partId === partId);
  }

  async getBalance(partId: string) {
    return this.balances.get(partId) ?? 0;
  }
  async getAllBalances() {
    return new Map(this.balances);
  }

  async applyMovement(m: Omit<Movement, 'balanceAfter'>, delta: number) {
    // Node bitta oqimli: tekshirish va yozish orasida boshqa so'rov aralasha olmaydi.
    const next = (this.balances.get(m.partId) ?? 0) + delta;
    if (next < 0) return null;
    this.balances.set(m.partId, next);
    const saved: Movement = { ...m, balanceAfter: next };
    this.movements.push(saved);
    return saved;
  }
  async listMovements({ partId, limit }: { partId?: string; limit: number }) {
    const out: Movement[] = [];
    for (let i = this.movements.length - 1; i >= 0 && out.length < limit; i--) {
      const m = this.movements[i];
      if (!partId || m.partId === partId) out.push(m);
    }
    return out; // eng yangisi birinchi
  }

  async listSamples() {
    return [...this.samples];
  }
  async insertSample(sample: Sample) {
    this.samples.push(sample);
  }
  async getSample(id: string) {
    return this.samples.find((s) => s.id === id) ?? null;
  }
  async deleteSample(id: string) {
    this.samples = this.samples.filter((s) => s.id !== id);
  }
  async deleteSamplesByPart(partId: string) {
    const before = this.samples.length;
    this.samples = this.samples.filter((s) => s.partId !== partId);
    return before - this.samples.length;
  }

  async listUsers() {
    return [...this.users.values()].sort((a, b) => a.username.localeCompare(b.username));
  }
  async getUser(id: string) {
    return this.users.get(id) ?? null;
  }
  async findUserByUsername(username: string) {
    return [...this.users.values()].find((u) => u.username === username) ?? null;
  }
  async insertUser(user: User) {
    this.users.set(user.id, user);
  }
  async updateUser(user: User) {
    this.users.set(user.id, user);
  }
}
