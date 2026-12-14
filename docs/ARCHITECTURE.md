# PartFlow arxitekturasi

## Oqim

```
 Kamera ──► Brauzer (apps/web)
             │ 1. surat → 224×224 markaziy kesim
             │ 2. MobileNet v2 → 1280 o'lchamli embedding (brauzerda, TF.js)
             │ 3. k-NN: saqlangan namunalar bilan kosinus o'xshashlik → top-3 taxmin
             ▼
          Operator tasdiqlaydi yoki tuzatadi (detal, kirim/chiqim, miqdor)
             │
             ▼  POST /api/movements { partId, type, qty, predictedPartId, confidence }
          API (apps/api) ──► InventoryService (packages/core)
                                 │ validatsiya, qoldiq manfiy bo'lmasligi, AI tuzatish belgisi
                                 ▼
                             Repository (packages/storage)
                                 memory  → hozir
                                 mongo   → keyingi bosqich
```

**Nega k-NN + tayyor MobileNet?** Yangi detal qo'shish uchun modelni qayta o'qitish shart emas — faqat 5–15 ta rasm.
Operator har safar AI xatosini tuzatganda rasm yangi namuna bo'ladi (faol o'qitish), ya'ni tizim ishlagan sari aniqlashadi.
Har bir harakatda `predictedPartId`, `confidence`, `corrected` saqlanadi → AI aniqligini tarixdan o'lchash mumkin.

## Qatlamlar va qoidalar

| Paket | Vazifasi | Nimaga bog'liq bo'lishi mumkin |
|---|---|---|
| `@partflow/core` | Domen turlari, `Repository` interfeysi, `InventoryService`, `AppError` | hech narsaga (faqat `node:crypto`) |
| `@partflow/storage` | `Repository` realizatsiyalari | `core`, DB drayverlari |
| `@partflow/api` | HTTP marshrutlar, konfiguratsiya, statik fayllar | `core`, `storage` |
| `@partflow/web` | Brauzer UI, AI tanish | faqat HTTP API |

Qoida: biznes mantiq faqat `core`da. API — yupqa qatlam (JSON ↔ servis). Bu keyinchalik Express/Fastify'ga o'tish,
CLI, worker yoki boshqa ilova qo'shishni oson qiladi.

TypeScript build'siz ishlaydi (Node 22.18+ type stripping). Shuning uchun: `enum` va constructor parameter property ishlatilmaydi
(`erasableSyntaxOnly`), importlarda `.ts` kengaytmasi yoziladi.

## Autentifikatsiya va avtorizatsiya

- **Foydalanuvchilar** — `users` kolleksiyasi (`packages/core/src/users.ts`): login, ism, rol, faollik, scrypt xesh, `tokenVersion`.
- **Sessiya** — JWT (HS256) `pf_session` cookie'da (`HttpOnly`, `SameSite=Strict`, HTTPS'da `Secure`), 12 soat.
  Har so'rovda imzo, muddat va foydalanuvchi holati (faol + `tokenVersion` mosligi) tekshiriladi (10 soniyalik kesh).
- **Avtorizatsiya (RBAC)** — marshrutlar rolni emas, **ruxsatni** tekshiradi (`ROLE_PERMISSIONS`):

| Ruxsat | operator | manager | admin |
|---|:-:|:-:|:-:|
| `stock:read`, `movement:create`, `part:create`, `sample:create` | ✓ | ✓ | ✓ |
| `part:update`, `part:delete`, `stock:adjust`, `sample:delete` |  | ✓ | ✓ |
| `user:manage` |  |  | ✓ |

- Birinchi admin — bo'sh bazada `ADMIN_USERNAME`/`ADMIN_PASSWORD` dan yaratiladi.
- Himoyalar: bir xil login xatosi (login borligini oshkor qilmaydi, vaqt ham tenglashtirilgan), brute-force limiti,
  `alg: none`/soxta imzo rad etiladi, oxirgi admin himoyasi, o'z rolini o'zgartirish taqiqi, `?next=` faqat ichki yo'l.

## API

Barcha marshrutlar (health va login'dan tashqari) kirishni talab qiladi: yo'q bo'lsa `401 UNAUTHORIZED`, ruxsat yetmasa `403 FORBIDDEN`.

| Metod | Yo'l | Ruxsat | Tavsif |
|---|---|---|---|
| GET | `/api/health` | ochiq | holat |
| POST | `/api/auth/login` | ochiq | `{ username, password }` → cookie + `{ user, permissions }` |
| POST | `/api/auth/logout` | ochiq | cookie'ni o'chiradi |
| GET | `/api/auth/config` | ochiq | `{ signup: 'open' \| 'approval' \| 'off' }` |
| POST | `/api/auth/signup` | ochiq | `{ username, name?, password }` → rol har doim operator; open — sessiya, approval — `{ pending: true }`; IP bo'yicha soatiga 5 ta |
| GET | `/api/auth/me` | kirgan | `{ user, permissions }` |
| POST | `/api/auth/password` | kirgan | `{ current, next }` — boshqa sessiyalar bekor, joriysi yangilanadi |
| GET | `/api/parts`, `/api/stock`, `/api/movements?partId=&limit=`, `/api/samples` | `stock:read` | o'qish |
| POST | `/api/movements` | `movement:create` | `{ partId, type, qty, note?, predictedPartId?, confidence? }`; "kim" — sessiyadan |
| POST | `/api/parts` | `part:create` | `{ sku, name, category?, unit?, minStock?, labels? }` |
| POST | `/api/samples` | `sample:create` | `{ partId, vector }` |
| POST | `/api/parts/:id/photo` | `sample:create` | `{ photo }` — kichik rasm (data URL ≤30 KB). Rasm bo'lmasa — o'rnatiladi; bor bo'lsa almashtirish/o'chirish (`null`) — faqat `part:update` |
| DELETE | `/api/samples/item/:id` | `sample:create` | bitta namuna: o'zinikini — operator, istalganini — `sample:delete` |
| GET | `/api/admin/stock` | `stock:adjust` | qoldiq, arxivlanganlar bilan |
| PATCH | `/api/parts/:id` | `part:update` | `{ name?, category?, unit?, minStock?, labels?, archived? }` |
| DELETE | `/api/parts/:id` | `part:delete` | tarixi bo'lsa arxiv, bo'lmasa o'chirish → `{ result }` |
| POST | `/api/admin/stock/:id` | `stock:adjust` | inventarizatsiya `{ qty, note? }` |
| POST | `/api/admin/movements` | `stock:adjust` | menejer kirim/chiqimi |
| DELETE | `/api/samples/:partId` | `sample:delete` | AI namunalarni tozalash |
| GET / POST | `/api/users` | `user:manage` | ro'yxat / `{ username, name?, role, password }` |
| PATCH | `/api/users/:id` | `user:manage` | `{ name?, role?, active?, password? }` — rol/holat/parol o'zgarsa sessiyalar bekor |

Xatolar: `{ error, code, params }` — `code` bo'yicha brauzer xabarni tanlangan tilda ko'rsatadi.

## Kengaytirish rejasi

### 1. MongoDB ga o'tish ✅ (packages/storage/src/mongo.ts — `MONGO_URL` bilan yoqiladi)
1. `npm i mongodb -w @partflow/storage`
2. `packages/storage/src/mongo.ts` — `Repository` interfeysini realizatsiya qiling. Kolleksiyalar:
   `parts` (unique index `sku`), `balances` (`{ partId, qty }`), `movements` (index `{ partId, createdAt: -1 }`), `samples` (index `partId`).
3. `applyMovement` — transaction ichida:
   `balances.findOneAndUpdate({ partId, qty: { $gte: -delta } }, { $inc: { qty: delta } })` → null bo'lsa 409; aks holda `movements.insertOne`.
   (Transaction uchun MongoDB replica set kerak; bitta node'da ham `--replSet` bilan ishga tushirish mumkin.)
4. `packages/storage/src/index.ts` dagi `createRepository('mongo')` ni ulang, `.env`: `PARTFLOW_STORAGE=mongo`.
5. Mavjud testlarni Mongo repo bilan ham ishga tushiring — servis kodi o'zgarmaydi.

### 2. Offline model (zavod tarmog'i internetsiz)
`mobilenet.load({ version: 2, alpha: 1.0, modelUrl: '/models/mobilenet_v2/model.json' })` va model fayllarini
`apps/web/public/models/` ga joylang; TF.js skriptlarini ham `public/vendor/` ga ko'chiring.

### 3. Keyingi funksiyalar (taxminiy tartib)
- ✅ Foydalanuvchilar, rollar (operator / ombor boshlig'i / admin), JWT sessiya
- Audit jurnali (kim qachon nimani o'zgartirdi — katalog va foydalanuvchilar uchun)
- Bir nechta ombor/zona (`warehouseId`), joylashuv (javon/yacheyka)
- Kirim hujjatlari (yetkazuvchi, nakladnoy), chiqim — buyurtma/ish naryadi bilan bog'lash
- AI aniqligi hisobotlari (`corrected` ulushi, detal bo'yicha), kam qolgan detallar haqida ogohlantirish
- Excel/CSV eksport, shtrix-kod/QR skaner (AI bilan birga)
- Agar MobileNet k-NN yetmasa: Colab'da fine-tune qilingan model (`tools/colab/`) → TF.js formatiga eksport → `modelUrl`
- Server tomonda tanish (Python/ONNX servis `apps/vision`) — kuchsiz qurilmalar yoki IP-kameralar uchun
