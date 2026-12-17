# 🏰 Silkroad Hub

بوت سلك رود **حديث من الصفر** — معماريته من نوع Session-based عشان يدعم **المالتي أكونت الحقيقي**: كل حساب = تاب من فوق زي المتصفح، ومحرك واحد بيدير كل السشنات جنب بعض (مش كل حساب نافذة لوحدها زي البوتات القديمة).

> مبني بـ **Tauri 2 + React + TypeScript** — بدون أي كود من OasisBot. الاستخدام شخصي فقط.

---

## ✅ الحالة الآن — Phase 1: الهب + التيبات (شغّال)

| المكوّن | الحالة |
|---|---|
| تيبات شكل المتصفح (Hub + تاب لكل حساب + زر إضافة) | ✅ شغّال |
| صفحة الهب: كروت الحسابات، Start all / Stop all | ✅ شغّال |
| صفحة الحساب: إحصائيات (Level / EXP / Gold / Kills / Uptime) + لوق لايف | ✅ شغّال |
| نافذة إضافة حساب | ✅ شغّال |
| محرك سشنات متعدد (Instance-based) + حفظ الحسابات على диск | ✅ شغّال |
| محاكاة كاملة للدورة (launching → connecting → authenticating → ingame) | ✅ Demo mode |
| injection DLL (C++ x86 + Detours) | ⏳ Phase 2 |
| عقل البوت (ترينج، لوت، حماية…) | ⏳ Phase 3 |
| وضع Clientless | ⏳ Phase 4 |

## 🚀 التشغيل

```bash
npm install

# في terminal 1: المحرك
npm run dev:engine        # ws://127.0.0.1:4789

# في terminal 2: الواجهة
npm run dev:ui            # http://localhost:5173
```

- الحسابات بتتحفظ في `engine/data/accounts.json` (بيانات محلية بس).
- أول تشغيل بينزّل حسابين تجريبيين (Demo) — امسحهم وضيف حساباتك الحقيقية.

### بناء نسخة سطح المكتب (على ويندوز)

```bash
# مطلوب: Rust (rustup) + WebView2
cargo install tauri-cli
npm run tauri dev         # تشغيل تطوير
npm run tauri build       # نسخة نهائية (فعّل bundle في src-tauri/tauri.conf.json الأول)
```

## 🗺️ خارطة الطريق

1. **Phase 1** ✅ — الهب، التيبات، المحرك المتعدد (الحاجة الأساسية).
2. **Phase 2** — طبقة الـ injection: DLL بالـ C++ (x86 + Detours) بتشتغل جوه كلاينت Rigid (Zenger Online) وتبعت الباكتات للمحرك عبر Named Pipe. مطلوبة لأن السيرفر بيمنع البروكسي (ديسكونكت).
3. **Phase 3** — عقل البوت: ترينج، لوت، حماية، سكربتات Town loop (موديولات التيب بتاع الحساب).
4. **Phase 4** — وضع Clientless (نفس المحرك، ترانسبورت TCP مباشر).

التفاصيل المعمارية في [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 📁 البنية

```
├── ui/          واجهة React (التيبات، الهب، اللوق) — Vite + TS
├── engine/      محرك السشنات (Node + TS) — مصدر الحقيقة الوحيد للحسابات
├── shared/      بروتوكول الرسائل المشترك (أنواع TS) بين الواجهة والمحرك
├── src-tauri/   قشرة Tauri (نافذة سطح المكتب) — بتتبني على ويندوز
└── dll/         (Phase 2) مكتبة الـ injection بالـ C++
```
