import type { InventoryService } from './inventory-service.ts';

/**
 * Sinov uchun boshlang'ich katalog (PARTFLOW_SEED=0 — yuklanmaydi).
 * Asosiy nom — inglizcha; koreyscha va o'zbekcha nomlar labels ichida,
 * interfeys tanlangan tilga qarab ko'rsatadi.
 */
export const SEED_PARTS = [
  {
    sku: 'BRK-PAD-F', minStock: 5, name: 'Front Brake Pad', category: 'Brake System', unit: 'set',
    labels: { ko: { name: '전륜 브레이크 패드', category: '브레이크', unit: '세트' }, uz: { name: 'Old tormoz kolodkasi', category: 'Tormoz tizimi', unit: 'komplekt' } },
  },
  {
    sku: 'BRK-DSC-F', minStock: 4, name: 'Front Brake Disc', category: 'Brake System', unit: 'pcs',
    labels: { ko: { name: '전륜 브레이크 디스크', category: '브레이크', unit: '개' }, uz: { name: 'Old tormoz diski', category: 'Tormoz tizimi', unit: 'dona' } },
  },
  {
    sku: 'BRK-CAL', minStock: 2, name: 'Brake Caliper', category: 'Brake System', unit: 'pcs',
    labels: { ko: { name: '브레이크 캘리퍼', category: '브레이크', unit: '개' }, uz: { name: 'Tormoz supporti (kaliper)', category: 'Tormoz tizimi', unit: 'dona' } },
  },
  {
    sku: 'FLT-OIL', minStock: 10, name: 'Oil Filter', category: 'Filters', unit: 'pcs',
    labels: { ko: { name: '오일 필터', category: '필터', unit: '개' }, uz: { name: 'Moy filtri', category: 'Filtrlar', unit: 'dona' } },
  },
  {
    sku: 'FLT-AIR', minStock: 8, name: 'Air Filter', category: 'Filters', unit: 'pcs',
    labels: { ko: { name: '에어 필터', category: '필터', unit: '개' }, uz: { name: 'Havo filtri', category: 'Filtrlar', unit: 'dona' } },
  },
  {
    sku: 'IGN-PLG', minStock: 16, name: 'Spark Plug', category: 'Engine', unit: 'pcs',
    labels: { ko: { name: '점화 플러그', category: '엔진', unit: '개' }, uz: { name: "Svecha (o't oldirish shami)", category: 'Dvigatel', unit: 'dona' } },
  },
];

export async function seed(service: InventoryService) {
  for (const p of SEED_PARTS) {
    const part = await service.createPart(p);
    await service.recordMovement({ partId: part.id, type: 'IN', qty: p.minStock * 2, operator: 'seed', note: 'Initial stock' });
  }
}
