// PartFlow domen modellari.
// Eslatma: Node type-stripping uchun enum va parameter property ishlatilmaydi.

export type MovementType = 'IN' | 'OUT';

/** Detalning boshqa tildagi nomi (bo'sh maydon — asosiy qiymat ishlatiladi). */
export interface PartLabel {
  name?: string;
  category?: string;
  unit?: string;
}

/** Katalogdagi detal (ehtiyot qism). Asosiy maydonlar ingliz tilida, tarjimalar labels ichida. */
export interface Part {
  id: string;
  sku: string;          // artikul, masalan "BRK-PAD-F"
  name: string;         // asosiy (inglizcha) nom: "Front Brake Pad"
  category: string;     // "Brake System"
  unit: string;         // "pcs", "set"
  labels: Record<string, PartLabel>; // { ko: { name: "전륜 브레이크 패드", ... }, uz: {...} }
  minStock: number;     // shu miqdordan kam bo'lsa ogohlantirish
  archived?: boolean;   // arxivlangan: tarixi bor, lekin skaner/qoldiqda ko'rinmaydi
  createdBy?: { id: string; name: string } | null; // kim qo'shgan (seed/eski yozuvlarda yo'q)
  photo?: string | null; // kichik rasm (data:image/jpeg;base64, ~96px) — birinchi olingan surat
  createdAt: string;
}

/** Kirim yoki chiqim yozuvi (o'zgarmas, faqat qo'shiladi). */
export interface Movement {
  id: string;
  partId: string;
  type: MovementType;
  qty: number;
  balanceAfter: number;          // shu harakatdan keyingi qoldiq
  predictedPartId: string | null; // AI taxmini (bo'lmasa null)
  confidence: number | null;      // 0..1
  corrected: boolean;             // operator AI taxminini tuzatdimi
  operator: string;               // kim yozgan (ko'rsatish uchun ism)
  userId: string | null;          // kim yozgan (foydalanuvchi id; seed/eski yozuvlarda null)
  note: string;
  createdAt: string;
}

/** AI tanish uchun namuna: MobileNet embedding vektori + qaysi detal. */
export interface Sample {
  id: string;
  partId: string;
  vector: number[];
  createdBy?: string | null; // kim olgan (foydalanuvchi id) — o'z namunasini o'chira olishi uchun
  createdAt: string;
}

export interface StockRow {
  part: Part;
  qty: number;
  low: boolean;
}
