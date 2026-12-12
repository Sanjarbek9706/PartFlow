# Google Colab sinovlari (keyingi bosqich)

Bu papka model tajribalari uchun: Colab notebooklari shu yerda saqlanadi.

Rejalashtirilgan:
1. `export_samples.ipynb` — `GET /api/samples` va tarixdan AI aniqligini tahlil qilish (qaysi detallar adashtiriladi).
2. `finetune_mobilenet.ipynb` — detal rasmlari bilan MobileNet/EfficientNet'ni fine-tune qilish va
   `tensorflowjs_converter` bilan TF.js formatiga eksport (`apps/web/public/models/`).

Colab'dan lokal serverga ulanish uchun tunnel kerak (masalan, `cloudflared tunnel --url http://localhost:3000`).
