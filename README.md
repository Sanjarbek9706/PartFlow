# PartFlow

Avtomobil ehtiyot qismlari omborini boshqarish tizimi.
Kamera detalni suratga oladi → tayyor AI model (MobileNet) detal turini taxmin qiladi → operator tasdiqlaydi yoki tuzatadi → backend kirim-chiqimni yozib, qoldiqni yangilaydi.

## Tezkor ishga tushirish

Talab: **Node.js 22.18+** (TypeScript'ni build'siz to'g'ridan-to'g'ri ishga tushiradi).

```bash
npm install        # faqat workspace'larni bog'laydi + typescript (dev)
npm start          # http://localhost:3000
```

Brauzerda `http://localhost:3000` ni oching → login sahifasi. Birinchi ishga tushishda **admin** akkaunti
yaratiladi (parol terminalda chiqadi yoki `.env` dagi `ADMIN_PASSWORD`). Boshqa xodimlarni `/admin` → **Foydalanuvchilar**
bo'limida qo'shing.

**Internetga joylashtirish (bepul, telefondan sinash uchun):** [docs/DEPLOY.md](docs/DEPLOY.md)

Ishchi sahifa:

1. **Skaner** → "Kamerani yoqish" → detalni suratga oling (yoki "Rasm yuklash").
2. AI top-3 taxminni ko'rsatadi → to'g'risini tanlang → Kirim/Chiqim, miqdor → **Tasdiqlash**.
3. **Qoldiq** va **Tarix** bo'limlarida natija darhol ko'rinadi.

Birinchi marta AI hech narsani bilmaydi. **AI o'qitish** bo'limida har bir detal uchun 5–15 ta rasm oling
(yoki skanerda qo'lda tanlang — tasdiqlangan rasm avtomatik namuna bo'ladi).

```bash
npm run dev        # fayl o'zgarsa server qayta yuklanadi
npm test           # core + API testlari
npm run typecheck  # tsc
```

## Monorepo tuzilmasi

```
PartFlow/
├── packages/
│   ├── core/       @partflow/core     domen modeli, Repository interfeysi, InventoryService (HTTP/DB'ga bog'liq emas)
│   └── storage/    @partflow/storage  Repository realizatsiyalari: memory, mongo (Atlas)
├── apps/
│   ├── api/        @partflow/api      HTTP API + veb fayllarni berish
│   └── web/        @partflow/web      ishchi sahifa (kamera, AI, qoldiq, tarix) + /admin
├── tools/colab/                       Google Colab'da model sinovlari (keyin)
├── render.yaml                        Render'ga bepul deploy (Blueprint)
└── docs/                              ARCHITECTURE.md, DEPLOY.md
```

Batafsil: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Sozlamalar (`.env.example`)

| O'zgaruvchi | Standart | Ma'nosi |
|---|---|---|
| `PORT` | 3000 | server porti |
| `ADMIN_USERNAME` | admin | birinchi admin logini (faqat bo'sh bazada yaratiladi) |
| `ADMIN_PASSWORD` | tasodifiy | birinchi admin paroli (production'da bo'sh bazada majburiy) |
| `SESSION_SECRET` | tasodifiy | JWT imzosi kaliti (production'da majburiy) |
| `SESSION_HOURS` | 12 | sessiya muddati |
| `SIGNUP_MODE` | open | ro'yxatdan o'tish: `open` (darhol, operator), `approval` (admin tasdiqlaydi), `off` |
| `MONGO_URL` | — | MongoDB/Atlas manzili; berilsa ma'lumotlar bazada saqlanadi |
| `MONGO_DB` | URL'dan | baza nomi; bo'lmasa `MONGO_URL` oxiridagi nom (`…mongodb.net/PartFlow`), u ham bo'lmasa `partflow` |
| `PARTFLOW_STORAGE` | avtomatik | `memory` yoki `mongo` (MONGO_URL bo'lsa — mongo) |
| `PARTFLOW_SEED` | 1 | `0` — boshlang'ich katalogsiz |

## Til

Interfeys koreys (standart) va o'zbek tillarida — yuqori o'ng burchakdagi tugma bilan almashadi, tanlov eslab qolinadi.
Barcha matnlar `apps/web/public/js/i18n.js` da. Yangi til qo'shish: shu faylga lug'at va `LANGS` ga nom qo'shing.
Server xatolari `code` + `params` bilan qaytadi va brauzerda tanlangan tilga o'giriladi.

Detal nomlari: asosiy nom **inglizcha** (`name`), tarjimalar `labels` ichida (`{ ko: { name, category, unit }, uz: {...} }`).
Interfeys tanlangan tildagi nomni ko'rsatadi, tarjima bo'lmasa — inglizchasini.

## Detal qo'shish (admin / ombor boshlig'i)

- **Tezkor qo'shish** (`/admin` tepasida): faqat nomi yetarli → Enter. Artikul avtomatik (`Brake System` → `BRA-001`),
  boshlang'ich miqdor kiritilsa — darhol kirim yoziladi. Kategoriya/birlik keyingi qo'shish uchun saqlanib qoladi,
  koreyscha/o'zbekcha tarjimasi mavjud detallardan avtomatik olinadi.
- **Excel'dan ko'p**: qatorlarni nusxalab qo'ying — ustunlar: nomi (EN), nomi (KO), kategoriya, birlik, miqdor, min. qoldiq, artikul.
- **Filtrlar**: barchasi / yangi / kam qolgan / arxiv + kategoriyalar.
- **AI o'qitishda yangi detal**: AI 학습 → "+ 새 부품" — nomini yozib qo'shing, u darhol o'qitish uchun tanlanadi.
- **NEW belgisi**: foydalanuvchi qo'shgan detal 3 kun davomida hamma sahifalarda `NEW` bilan ko'rinadi;
  ko'rilmagan yangilar soni menyuda qizil nuqta bilan chiqadi.

## Kirish va rollar

| Rol | Imkoniyatlar |
|---|---|
| **Operator** (작업자) | skaner, kirim/chiqim, AI o'qitish, yangi detal qo'shish |
| **Ombor boshlig'i** (창고 관리자) | + detallarni tahrirlash/o'chirish, qoldiqni to'g'rilash va sanoq, AI namunalarni o'chirish |
| **Admin** (관리자) | + foydalanuvchilarni qo'shish, rolini o'zgartirish, bloklash, parolini tiklash |

- Parollar **scrypt** bilan xeshlanadi; sessiya — **JWT (HS256)**, `HttpOnly` + `SameSite=Strict` (+ HTTPS'da `Secure`) cookie'da.
- Rol/parol o'zgarsa yoki foydalanuvchi bloklansa — uning barcha sessiyalari darhol bekor bo'ladi (`tokenVersion`).
- Kirim-chiqim tarixida "kim" — sessiyadagi foydalanuvchi (klient soxtalashtira olmaydi).
- Login: IP va login bo'yicha 10 daqiqada 5 ta xato urinish → vaqtincha blok.
- Kamida bitta faol admin qoladi; admin o'z rolini/holatini o'zgartira olmaydi.
- **Ro'yxatdan o'tish** (`/login` → 회원가입): yangi foydalanuvchi har doim **operator** bo'ladi.
  `SIGNUP_MODE=approval` bo'lsa — admin `/admin` → 사용자 bo'limida "승인" bosmaguncha kira olmaydi.
  Bitta IP'dan soatiga ko'pi bilan 5 ta ro'yxatdan o'tish.

## Muhim eslatmalar

- **`MONGO_URL` berilmasa ma'lumotlar RAMda** — server to'xtasa katalog, tarix va AI namunalar o'chadi.
- **Kamera faqat `localhost` yoki HTTPS'da ishlaydi.** Telefon/planshetdan LAN orqali ochish uchun HTTPS kerak (masalan, `mkcert` yoki reverse proxy).
- **AI model CDN'dan yuklanadi** (internet kerak). Zavodda internetsiz ishlatish — `docs/ARCHITECTURE.md` → "Offline model".
- Barcha sahifa va API'lar kirishni talab qiladi; ruxsatlar rol bo'yicha server tomonda tekshiriladi (quyida).
