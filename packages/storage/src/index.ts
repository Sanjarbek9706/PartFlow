import type { Repository } from '@partflow/core';
import { MemoryRepository } from './memory.ts';

export { MemoryRepository };

export type StorageKind = 'memory' | 'mongo';

export interface StorageOptions {
  mongoUrl?: string;
  mongoDb?: string;
}

/**
 * Konfiguratsiyaga qarab Repository yaratadi.
 * mongo — `mongodb` paketi kerak (npm install bilan o'rnatiladi); faqat kerak bo'lganda yuklanadi.
 */
export async function createRepository(kind: StorageKind, opts: StorageOptions = {}): Promise<Repository> {
  switch (kind) {
    case 'memory':
      return new MemoryRepository();
    case 'mongo': {
      if (!opts.mongoUrl) throw new Error('MONGO_URL berilmagan');
      const { MongoRepository } = await import('./mongo.ts');
      return MongoRepository.connect(opts.mongoUrl, opts.mongoDb ?? 'partflow');
    }
    default:
      throw new Error(`Noma'lum saqlash turi: ${kind as string}`);
  }
}
