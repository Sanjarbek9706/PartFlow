import type { Movement, Part, Sample } from './domain.ts';
import type { User } from './users.ts';

/**
 * Saqlash qatlami interfeysi.
 * Hozir: MemoryRepository (RAM). Keyin: MongoRepository — xuddi shu interfeys,
 * servis va API kodi o'zgarmaydi.
 */
export interface Repository {
  // Katalog
  listParts(): Promise<Part[]>;
  getPart(id: string): Promise<Part | null>;
  findPartBySku(sku: string): Promise<Part | null>;
  insertPart(part: Part): Promise<void>;
  updatePart(part: Part): Promise<void>;
  /** Detalni, uning qoldig'i va AI namunalarini butunlay o'chiradi (faqat harakatsiz detal uchun). */
  deletePart(id: string): Promise<void>;
  hasMovements(partId: string): Promise<boolean>;

  // Qoldiq
  getBalance(partId: string): Promise<number>;
  getAllBalances(): Promise<Map<string, number>>;

  /**
   * Harakatni atomik tarzda yozadi va qoldiqni yangilaydi.
   * delta: kirimda +qty, chiqimda -qty.
   * Qoldiq manfiy bo'lib qolsa null qaytaradi (hech narsa yozilmaydi).
   * Mongo'da: findOneAndUpdate({partId, qty: {$gte: -delta}}, {$inc}) + insert, transaction ichida.
   */
  applyMovement(movement: Omit<Movement, 'balanceAfter'>, delta: number): Promise<Movement | null>;
  listMovements(filter: { partId?: string; limit: number }): Promise<Movement[]>;

  // AI namunalar
  listSamples(): Promise<Sample[]>;
  insertSample(sample: Sample): Promise<void>;
  deleteSamplesByPart(partId: string): Promise<number>;
  getSample(id: string): Promise<Sample | null>;
  deleteSample(id: string): Promise<void>;

  // Foydalanuvchilar (username — kichik harflarda, noyob)
  listUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | null>;
  findUserByUsername(username: string): Promise<User | null>;
  insertUser(user: User): Promise<void>;
  updateUser(user: User): Promise<void>;
}
