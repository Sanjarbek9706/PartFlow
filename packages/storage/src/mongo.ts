import { MongoClient, type ClientSession, type Collection, type Db } from 'mongodb';
import type { Movement, Part, Repository, Sample, User } from '@partflow/core';

/**
 * MongoDB (Atlas) repository — mongodb driver v6.
 * Har bir hujjatda _id = domen id (string), shuning uchun ObjectId kerak emas.
 * Qoldiq alohida `balances` kolleksiyasida; kirim/chiqim transaction ichida yoziladi
 * (Atlas — replica set, transaction qo'llab-quvvatlanadi).
 */
type PartDoc = Part & { _id: string; skuLower: string };
type BalanceDoc = { _id: string; qty: number };
type MovementDoc = Movement & { _id: string };
type SampleDoc = Sample & { _id: string };
type UserDoc = User & { _id: string };

class InsufficientStock extends Error {}

function strip<T extends { _id: string }>(doc: T): Omit<T, '_id' | 'skuLower'> {
  const { _id, skuLower, ...rest } = doc as T & { skuLower?: string };
  return rest;
}

export class MongoRepository implements Repository {
  private client: MongoClient;
  private parts: Collection<PartDoc>;
  private balances: Collection<BalanceDoc>;
  private movements: Collection<MovementDoc>;
  private samples: Collection<SampleDoc>;
  private users: Collection<UserDoc>;

  private constructor(client: MongoClient, db: Db) {
    this.client = client;
    this.parts = db.collection<PartDoc>('parts');
    this.balances = db.collection<BalanceDoc>('balances');
    this.movements = db.collection<MovementDoc>('movements');
    this.samples = db.collection<SampleDoc>('samples');
    this.users = db.collection<UserDoc>('users');
  }

  static async connect(url: string, dbName: string): Promise<MongoRepository> {
    const client = new MongoClient(url, { serverSelectionTimeoutMS: 10_000 });
    await client.connect();
    const repo = new MongoRepository(client, client.db(dbName));
    await Promise.all([
      repo.parts.createIndex({ skuLower: 1 }, { unique: true }),
      repo.movements.createIndex({ partId: 1, createdAt: -1 }),
      repo.movements.createIndex({ createdAt: -1 }),
      repo.samples.createIndex({ partId: 1 }),
      repo.users.createIndex({ username: 1 }, { unique: true }),
    ]);
    const shutdown = () => { client.close().finally(() => process.exit(0)); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    return repo;
  }

  // ---------- katalog ----------
  async listParts() {
    const docs = await this.parts.find({}).sort({ name: 1 }).toArray();
    return docs.map((d) => strip(d) as Part);
  }
  async getPart(id: string) {
    const d = await this.parts.findOne({ _id: id });
    return d ? (strip(d) as Part) : null;
  }
  async findPartBySku(sku: string) {
    const d = await this.parts.findOne({ skuLower: sku.toLowerCase() });
    return d ? (strip(d) as Part) : null;
  }
  async insertPart(part: Part) {
    await this.parts.insertOne({ ...part, _id: part.id, skuLower: part.sku.toLowerCase() });
    await this.balances.updateOne({ _id: part.id }, { $setOnInsert: { qty: 0 } }, { upsert: true });
  }
  async updatePart(part: Part) {
    await this.parts.replaceOne({ _id: part.id }, { ...part, skuLower: part.sku.toLowerCase() });
  }
  async deletePart(id: string) {
    await Promise.all([
      this.parts.deleteOne({ _id: id }),
      this.balances.deleteOne({ _id: id }),
      this.samples.deleteMany({ partId: id }),
    ]);
  }
  async hasMovements(partId: string) {
    return (await this.movements.countDocuments({ partId }, { limit: 1 })) > 0;
  }

  // ---------- qoldiq ----------
  async getBalance(partId: string) {
    return (await this.balances.findOne({ _id: partId }))?.qty ?? 0;
  }
  async getAllBalances() {
    const docs = await this.balances.find({}).toArray();
    return new Map(docs.map((d) => [d._id, d.qty]));
  }

  async applyMovement(m: Omit<Movement, 'balanceAfter'>, delta: number): Promise<Movement | null> {
    const session: ClientSession = this.client.startSession();
    try {
      let saved: Movement | null = null;
      await session.withTransaction(async () => {
        // Chiqimda qoldiq yetarli bo'lsagina kamaytiramiz — tekshirish va yozish bitta atomik amal
        const filter = delta < 0 ? { _id: m.partId, qty: { $gte: -delta } } : { _id: m.partId };
        const bal = await this.balances.findOneAndUpdate(
          filter,
          { $inc: { qty: delta } },
          { returnDocument: 'after', upsert: delta >= 0, session },
        );
        if (!bal) throw new InsufficientStock();
        saved = { ...m, balanceAfter: bal.qty };
        await this.movements.insertOne({ ...saved, _id: m.id }, { session });
      });
      return saved;
    } catch (err) {
      if (err instanceof InsufficientStock) return null;
      throw err;
    } finally {
      await session.endSession();
    }
  }

  async listMovements({ partId, limit }: { partId?: string; limit: number }) {
    const docs = await this.movements
      .find(partId ? { partId } : {})
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
    return docs.map((d) => strip(d) as Movement);
  }

  // ---------- AI namunalar ----------
  async listSamples() {
    const docs = await this.samples.find({}).toArray();
    return docs.map((d) => strip(d) as Sample);
  }
  async insertSample(sample: Sample) {
    await this.samples.insertOne({ ...sample, _id: sample.id });
  }
  async getSample(id: string) {
    const d = await this.samples.findOne({ _id: id });
    return d ? (strip(d) as Sample) : null;
  }
  async deleteSample(id: string) {
    await this.samples.deleteOne({ _id: id });
  }
  async deleteSamplesByPart(partId: string) {
    return (await this.samples.deleteMany({ partId })).deletedCount;
  }

  // ---------- foydalanuvchilar ----------
  async listUsers() {
    const docs = await this.users.find({}).sort({ username: 1 }).toArray();
    return docs.map((d) => strip(d) as User);
  }
  async getUser(id: string) {
    const d = await this.users.findOne({ _id: id });
    return d ? (strip(d) as User) : null;
  }
  async findUserByUsername(username: string) {
    const d = await this.users.findOne({ username });
    return d ? (strip(d) as User) : null;
  }
  async insertUser(user: User) {
    await this.users.insertOne({ ...user, _id: user.id });
  }
  async updateUser(user: User) {
    await this.users.replaceOne({ _id: user.id }, { ...user });
  }
}
