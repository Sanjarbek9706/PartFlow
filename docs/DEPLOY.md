# PartFlow'ni bepul serverga joylashtirish

Natija: `https://partflow-xxxx.onrender.com` — har kim telefonidan ochib sinab ko'radi (HTTPS bo'lgani uchun kamera ishlaydi).
Admin sahifasi: `https://partflow-xxxx.onrender.com/admin` (admin va ombor boshlig'i uchun).

| Qism | Xizmat | Bepul tarif |
|---|---|---|
| Server | [Render](https://render.com) | 750 soat/oy; 15 daqiqa so'rovsiz qolsa "uxlaydi", keyingi ochilishda ~1 daqiqa uyg'onadi |
| Ma'lumotlar bazasi | [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) | Free cluster, 512 MB |

> Render bepul serveri uxlaganda RAMdagi hamma narsa o'chadi. Shuning uchun deploy'da **MONGO_URL majburiy** —
> katalog, kirim-chiqim tarixi va AI namunalari Atlas'da saqlanadi.

## 1. MongoDB Atlas (5 daqiqa)

1. mongodb.com/cloud/atlas → ro'yxatdan o'ting → **Create** → **Free** cluster (hudud: Seoul yoki Singapore).
2. **Database Access** → *Add New Database User* → login/parol (parolni saqlab qo'ying).
3. **Network Access** → *Add IP Address* → **Allow access from anywhere** (`0.0.0.0/0`).
   Render bepul serverining IP manzili doimiy emas, shuning uchun shunday qilish kerak.
4. **Connect** → *Drivers* → ulanish satrini nusxalang:
   `mongodb+srv://LOGIN:PAROL@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`

### Avval kompyuterda sinang (muhim)

Loyiha ildizida `.env` fayli yarating (u git'ga tushmaydi):
```
MONGO_URL=mongodb+srv://LOGIN:PAROL@cluster0.xxxxx.mongodb.net/PartFlow?retryWrites=true&w=majority
ADMIN_PASSWORD=parolingiz
```
So'ng `npm start` — `.env` avtomatik o'qiladi. Baza nomi URL oxiridan olinadi (`/PartFlow`) —
katta-kichik harf Compass'dagi bilan aynan bir xil bo'lsin.
Terminalda `saqlash: mongo` chiqishi kerak. Bir nechta kirim qilib, serverni to'xtatib qayta ishga tushiring —
ma'lumotlar saqlanib qolishi kerak.

## 2. GitHub'ga yuklash

```bash
git add -A
git commit -m "PartFlow: admin, MongoDB, Render deploy"
git push origin main
```

## 3. Render

1. render.com → GitHub bilan kiring.
2. **New** → **Blueprint** → `PartFlow` repozitoriyasini tanlang. Render `render.yaml` ni o'qiydi.
3. So'ralgan qiymatlarni kiriting:
   - `ADMIN_PASSWORD` — birinchi admin (`admin` logini) uchun kuchli parol
   - `MONGO_URL` — Atlas ulanish satri
4. **Apply** → 2–3 daqiqada tayyor. Manzil Render panelida ko'rinadi.

Keyinchalik `git push` qilsangiz, Render avtomatik yangilaydi.

## 4. Sinovchilar uchun

- Telefonda manzilni oching → **Kamera** ruxsatini bering → orqa kamera avtomatik tanlanadi.
- Agar sahifa uzoq ochilsa — server uyg'onmoqda (~1 daqiqa), kuting.
- Har kim o'z login/paroli bilan kiradi; admin `/admin` → Foydalanuvchilar bo'limida akkaunt yaratadi.
- Ombor boshlig'i: `/admin` → detal qo'shish/tahrirlash, qoldiqni `+`/`−` yoki "실사" (sanoq) bilan to'g'rilash.

## Xavfsizlik

- Sinovchilar `/login` → **회원가입** orqali o'zlari ro'yxatdan o'tadi (operator sifatida). Havola internetda ochiq
  bo'lgani uchun, notanish odamlar kirmasligi kerak bo'lsa — Render'da `SIGNUP_MODE=approval` qiling (admin tasdiqlaydi)
  yoki `off` (faqat admin qo'shadi: `/admin` → 사용자 → "+ 사용자 추가").
- Birinchi kirishdan keyin admin parolini almashtiring (o'ng yuqoridagi profil menyusi → 비밀번호 변경).
- Xodim ketsa — **bloklang** (o'chirilmaydi: tarixdagi yozuvlar unga bog'liq). Bloklangan foydalanuvchi darhol chiqariladi.
- `SESSION_SECRET` ni o'zgartirsangiz — hamma qayta kirishi kerak bo'ladi.
- Parollar scrypt bilan xeshlanadi, sessiya cookie'si HttpOnly + Secure + SameSite=Strict;
  10 daqiqada 5 ta xato urinishdan keyin IP/login vaqtincha bloklanadi.
