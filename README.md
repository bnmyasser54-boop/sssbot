# 🏰 Silkroad Hub

بوت سلك رود **حديث من الصفر** — معماريته Session-based عشان يدعم **المالتي أكونت الحقيقي**: كل حساب = تاب من فوق زي المتصفح، ومحرك واحد بيدير كل السشنات جنب بعض (مش كل حساب نافذة لوحدها زي البوتات القديمة).

> مبني بـ **Tauri 2 + React + TypeScript + Tailwind** — بدون أي كود من OasisBot. الاستخدام شخصي فقط.

---

## ⬇️ التحميل (من غير ما تشغّل أي كود)

كل نسخة بتنزل **كـ GitHub Release** — الريبو بيبقى خفيف ومساحته بتنضف لوحدها:

1. افتح صفحة **Releases** في الريبو
2. نزّل `Silkroad-Hub-vX.X.X-win64.zip`
3. فك الضغط وشغّل `SilkroadHub.exe` (المحرك `engine.exe` بيفتح لوحده جنبه — **من غير Node أو أي تثبيت**)

> أول ما تعملوا Tag جديد (`v0.1.0` مثلاً) — GitHub Actions بيبني النسخة وينزلها على الريليس أوتوماتيك.

## ✅ الحالة الآن — Phase 1: الهب + التيبات (شغّال)

| المكوّن | الحالة |
|---|---|
| شكل OasisBot الحديث: TitleBar بالتيبات + سايدبار الصفحات + ControlBar | ✅ |
| صفحات: All Accounts, General, Training, Skills, Protection, Party, Inventory, Items, Map, Statistics, Chat, Log | ✅ |
| تيبات شكل المتصفح (كل حساب تاب + زر إضافة + حالة متحركة) | ✅ |
| محرك سشنات متعدد (Instance-based) + حفظ الحسابات على диск | ✅ |
| دورة كاملة: launching → connecting → authenticating → ingame (وضع Demo) | ✅ |
| GitHub Actions: بناء تلقائي مع كل Push + نسخة على Releases مع كل Tag | ✅ |
| injection DLL (C++ x86 + Detours) | ⏳ Phase 2 |
| عقل البوت الحقيقي (ترينج، لوت، حماية…) | ⏳ Phase 3 |
| وضع Clientless | ⏳ Phase 4 |

## 🚀 التشغيل للتطوير

```bash
npm install

# terminal 1: المحرك
npm run dev:engine        # ws://127.0.0.1:4789

# terminal 2: الواجهة
npm run dev:ui            # http://localhost:5173
```

- الحسابات بتتحفظ في `engine/data/accounts.json` (بيانات محلية بس — مش بتتسجل في الجيت).
- أول تشغيل بينزّل حسابين تجريبيين (Demo) — امسحهم وضيف حساباتك.

### بناء سطح المكتب (ويندوز)

```bash
# مطلوب: Rust (rustup) + WebView2 + Bun
bun install
bun build ./engine/src/index.ts --compile --outfile src-tauri/engine.exe   # محرك مدمج
npm run tauri build      # نسخة التطوير: npm run tauri dev (مع تشغيل المحرك يدويًا)
```

## 🤖 GitHub Actions

| الويركفلو | بيشغل إمتى | بيعمل إيه |
|---|---|---|
| `CI` | مع كل Push / PR | Typecheck + بناء الواجهة + رفع الـ build كـ artifact مؤقت (7 أيام) |
| `Release` | مع كل Tag `v*` | بيبني محرك مدمج (exe) + تطبيق Tauri + ينزلهم **كـ Release** |

**مفيش أي ملف كبير بيتخزن في الجيت** — كل الخرجيات بتروح للـ Artifacts المؤقتة أو الـ Releases.

## 🗺️ خارطة الطريق

1. **Phase 1** ✅ — الهب، التيبات، المحرك المتعدد، الشكل الحديث، CI/Releases.
2. **Phase 2** — طبقة الـ injection: DLL بالـ C++ (x86 + Detours) جوه كلاينت Rigid (Zenger Online) وتبعت الباكتات للمحرك عبر Named Pipe. مطلوبة لأن السيرفر بيمنع البروكسي (ديسكونكت).
3. **Phase 3** — عقل البوت: ترينج، لوت، حماية، سكربتات (صفحات الإعدادات جاهزة وبتتكلم مع المحرك).
4. **Phase 4** — وضع Clientless (نفس المحرك، ترانسبورت TCP مباشر).

التفاصيل المعمارية في [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 📁 البنية

```
├── ui/          واجهة React (التيبات، السايدبار، الصفحات) — Vite + Tailwind v4
├── engine/      محرك السشنات (Node/Bun + TS) — مصدر الحقيقة الوحيد للحسابات
├── shared/      بروتوكول الرسائل المشترك (أنواع TS) بين الواجهة والمحرك
├── src-tauri/   قشرة Tauri (تفتح المحرك مع النافذة)
└── .github/     وركفلوهات CI + Release
```
