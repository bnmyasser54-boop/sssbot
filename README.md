# 🏰 Silkroad Hub

بوت سلك رود **حديث من الصفر** — معماريته Session-based عشان يدعم **المالتي أكونت الحقيقي**: كل حساب = تاب من فوق زي المتصفح، ومحرك واحد بيدير كل السشنات جنب بعض (مش كل حساب نافذة لوحدها زي البوتات القديمة).

> مبني بـ **Tauri 2 + React + TypeScript + Tailwind** — بدون أي كود من OasisBot. الاستخدام شخصي فقط.

---

## ⬇️ التحميل (من غير ما تشغّل أي كود)

كل نسخة بتنزل **كـ GitHub Release** — الريبو بيبقى خفيف ومساحته بتنضف لوحدها:

1. افتح صفحة **Releases** في الريبو
2. نزّل `Silkroad-Hub-vX.X.X-win64.zip` — **الحجم ≈ 45 ميجابايت بس** (ميجا مش جيجا! النسخة بتتنزّل مرة واحدة، والتطبيق بيفتح من غير ما يسحب أي بيانات من النت)
3. فك الضغط وشغّل `SilkroadHub.exe`

> **ملاحظة:** جوه المجلد هتلاقي `engine.exe.xz` — **متعمّلش حاجة**، التطبيق بيفكّه لوحده أول مرة وبيحذف الملف المضغوط. محرك `engine.exe` بعد كده بيفتح لوحده جنبه — **من غير Node أو أي تثبيت**.

> أول ما تعملوا Tag جديد — GitHub Actions بيبني النسخة وينزلها على الريليس أوتوماتيك.

## ✅ الحالة الآن — Phase 2: طبقة الحقن (شغّال)

| المكوّن | الحالة |
|---|---|
| شكل OasisBot الحديث: TitleBar بالتيبات + سايدبار الصفحات + ControlBar | ✅ |
| صفحات: All Accounts, General, Training, Skills, Protection, Party, Inventory, Items, Map, Statistics, Chat, Log | ✅ |
| تيبات شكل المتصفح (كل حساب تاب + زر إضافة + حالة متحركة) | ✅ |
| محرك سشنات متعدد (Instance-based) + حفظ الحسابات على диск | ✅ |
| دورة كاملة: launching → connecting → authenticating → ingame (وضع Demo) | ✅ |
| GitHub Actions: بناء تلقائي مع كل Push + نسخة على Releases مع كل Tag | ✅ |
| **DLL حقن C++ x86** — IAT hooks لـ winsock (WSASend/WSARecv/…) + IOCP + named pipe | ✅ |
| **injector.exe** — يفتح اللعبة معلّقة ويعمل LoadLibrary عن بُعد | ✅ |
| محرك بيفهم باكتات SRO الحقيقية (`[u16 size][u16 opcode]`) وحالات اللوجين | ✅ |
| اختبارات E2E آلية: دورة Demo + خط الأنابيب الكامل بـ DLL وهمي | ✅ |
| عقل البوت الحقيقي (ترينج، لوت، حماية…) | ⏳ Phase 3 |
| وضع Clientless | ⏳ Phase 4 |

### التشغيل بالوضع الحقيقي (الحقن)

السيرفر بيمنع البروكسي فـ العميل لازم يتشرح — الخطوات:

1. نزّل آخر Release وفك الضغط (فيه `SilkroadHub.exe` + `engine.exe.xz` + `injector.exe` + `silkroad_inject.dll` — **الاتنين دول x86 عشان الكلاينت 32-بت**).
2. افتح التطبيق → هتلاقي صندوق **Engine · Game client** في أول شاشة (**All Accounts**) — أو جوه أي حساب في صفحة **General**.
3. اختار **Real client (injection)** → دوس **Browse** وورّه على `sro_client.exe` (أو اكتب المسار بإيدك) → **Save engine settings**.
4. اعمل Start للحساب — المحرك بيفتح اللعبة معلّقة، بينزّل الـ DLL جواها، وبعدين بيتابع اللوجين لحد ما يدخل العالم (المراحل بتظهر في التابلت والتيب).

> الحسابات نفسها بتتضاف من زر **Add account** (فيه اختيار السيرفر — Zenger Online هو الافتراضي).

> في وضع **Demo** (الافتراضي) كل حاجة بتتسجّل تلقائيًا من غير اللعبة — للتجربة والتطوير.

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
| `CI` | مع كل Push / PR | Typecheck + بناء الواجهة + **اختبارات E2E** + بناء الـ DLL والـ injector (compile check) + رفع الـ artifacts المؤقتة (7 أيام) |
| `Release` | مع كل Tag `v*` | بيبني محرك مدمج (exe) + تطبيق Tauri + طبقة الحقن (x86) + ينزلهم **كـ Release واحد** |

**مفيش أي ملف كبير بيتخزن في الجيت** — كل الخرجيات بتروح للـ Artifacts المؤقتة أو الـ Releases.

## 🗺️ خارطة الطريق

1. **Phase 1** ✅ — الهب، التيبات، المحرك المتعدد، الشكل الحديث، CI/Releases.
2. **Phase 2** ✅ — طبقة الـ injection: DLL x86 (IAT hooks + IOCP) جوه كلاينت Rigid + injector + محرك بيقرأ باكتات SRO الحقيقية، كله بيتبني على GitHub Actions.
3. **Phase 3** — عقل البوت: ترينج، لوت، حماية، إرسال باكتات (الأنابيب والإرسال من المحرك للـ DLL جاهزين).
4. **Phase 4** — وضع Clientless (نفس المحرك، ترانسبورت TCP مباشر).

التفاصيل المعمارية في [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### اختبارات

```bash
npm run test:e2e     # دورة Demo كاملة + خط أنابيب الحقن بـ DLL وهمي (من غير ويندوز)
npm run build:native # بناء الـ DLL والـ injector محليًا (محتاج ziglang فقط)
```

## 📁 البنية

```
├── ui/          واجهة React (التيبات، السايدبار، الصفحات) — Vite + Tailwind v4
├── engine/      محرك السشنات (Node/Bun + TS) — مصدر الحقيقة الوحيد للحسابات
├── shared/      بروتوكول الرسائل المشترك (أنواع TS) بين الواجهة والمحرك
├── native/      طبقة الحقن: dll/ (C++ x86 hooks) + injector/ + build.sh
├── src-tauri/   قشرة Tauri (تفتح المحرك مع النافذة)
└── .github/     وركفلوهات CI + Release
```
