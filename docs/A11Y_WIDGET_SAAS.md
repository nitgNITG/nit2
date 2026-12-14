# ويدجيت إمكانية الوصول (nit-a11y) كخدمة SaaS — تسليم للمطوّر

> التاريخ: 2026-12-14 · الريبو: `nitgNITG/nit2` · المرجع الحالي للويدجيت: [`docs/A11Y_WIDGET.md`](A11Y_WIDGET.md)

## 1. الهدف

الويدجيت شغالة اليوم على سيرفر N.I.T، وأي موقع يقدر يحمّلها بسطر واحد. المطلوب أن تتحول
إلى خدمة نتحكم فيها من عندنا، زي فكرة ويدجيت إشارات:

- **تشتغل على مواقع معيّنة فقط**: الدومينات اللي نضيفها من الداشبورد.
- **لها مدة**: متاحة من تاريخ معيّن إلى تاريخ معيّن. قبل البداية أو بعد النهاية لا تظهر.
- **كل ده متخزن في قاعدة البيانات**، ونغيّره من داشبورد nit2 من غير نشر ومن غير ما نلمس موقع العميل.

## 2. الوضع الحالي (اتأكدت منه 2026-12-14)

| | |
| --- | --- |
| الكود | `public/widgets/a11y.js` (ملف واحد، بلا build، بلا dependencies، النسخة `1.1.1`) |
| الخطوط | `public/widgets/fonts/` (OpenDyslexic + رخصة OFL)، ومعها هيدر CORS في `next.config.mjs` |
| صفحة تجربة | `public/widgets/demo.html` → `/widgets/demo.html` |
| الاختبارات | `tests/a11yWidget.test.ts` (57 اختبار، Vitest + jsdom) |
| التوثيق | `docs/A11Y_WIDGET.md` (الخصائص `data-*`، الـ API، المميزات) |
| شغال على | `https://www.nitg-eg.com/widgets/a11y.js` و`https://dev.nitg-eg.com/widgets/a11y.js` |
| الريبوهات | `nitgNITG/nit2` (dev) و`nitgNITG/nit` (production)، نفس الملفات في الاتنين |

- **nitg-eg.com نفسه لا يشغّل الويدجيت**: الموقع عليه إشارات فقط (قرار 2026-12-06). هو يقدّم الملف بس.
- **أول عميل هو موقع ألعابي** (اللي إنت شغال عليه): هنجرّب عليه الخدمة من الأول للآخر. يتضاف له سطر
  الويدجيت، ودومينه يتضاف كصف في الداشبورد الجديدة.
- أكاديمية لندن هتيجي بعده: عندها branch جاهز (`NITGg/lae_web`، `feat/nit-a11y-widget`) فيه إعداد في قالب
  `theme_nit` يحمّل الويدجيت من nitg-eg.com، ولم يُدمج في `develop` بعد.
- رابط التضمين لازم يكون بالـ **`www.`**. الدومين من غير `www` بيعمل redirect، وطلب الخط بعد الـ redirect
  يفقد هيدر CORS فلا يتحمّل خط الـ dyslexia.

## 3. فين نشتغل؟ (التوصية: داخل nit2، مش ريبو جديد)

**اشتغل في `nitgNITG/nit2` على branch جديد** (مثلاً `feat/a11y-saas`)، والـ PR على `main` يطلع على
dev.nitg-eg.com. بعد ما يتجرّب، نفس التعديل يتنقل لـ `nitgNITG/nit` (production / www) كـ commit توأم،
زي ما بنعمل في كل تعديل.

ليه مش ريبو لوحده:

1. **nit2 هو الـ control plane بتاعنا أصلاً**: فيه MySQL للتراخيص والاشتراكات (`Tenant`, `License`,
   `Subscription`)، وتسجيل دخول الأدمن، والداشبورد، والكاش (`lib/ttlCache.ts`)، وKashier لو حبينا ندفّع بعدين.
   ريبو جديد يعني نبني كل ده من الأول ونشغّل سيرفر ودومين وقاعدة بيانات زيادة.
2. **الملف بيتقدّم من nitg-eg.com فعلاً**، ورابطه متحط عند العملاء. لو نقلناه لريبو/دومين تاني
   هنضطر نغيّر الرابط عند كل عميل.
3. **الزميل عنده أكسس على الريبو** خلاص، فمفيش حاجة نفصلها عشان نشاركها.

الريبو المنفصل يبقى منطقي بس لو الويدجيت بقت منتج مستقل ببيع ونشر خاص بيه، أو لو حد من برّه الفريق
هيشتغل عليها. ده مش الوضع دلوقتي.

> **لا تشتغل على `nitgNITG/nit` (production) مباشرة.** التعديل يبدأ في nit2 ويتجرّب على dev الأول.

## 4. التشغيل المحلي

```bash
git clone https://github.com/nitgNITG/nit2.git
cd nit2
git checkout -b feat/a11y-saas origin/main
npm install            # بيعمل prisma generate للعميلين (Mongo + MySQL)
cp .env.example .env   # القيم من أحمد؛ في .env الـ $ تتكتب \$
```

**قاعدة MySQL محلية، مش الحقيقية.** فيه أجهزة عندنا `.env` بتاعها متوصل بقاعدة الـ control plane الحقيقية.
أي `migrate` عليها هيغيّر الـ production. اعمل واحدة محلية:

```bash
docker run -d --name nit2-mysql -e MYSQL_ROOT_PASSWORD=dev -e MYSQL_DATABASE=nit2 -p 3307:3306 mysql:8
```

```bash
# في .env
MYSQL_DATABASE_URL="mysql://root:dev@127.0.0.1:3307/nit2"
```

```bash
npm run mysql:migrate                                     # ينشئ الجداول من prisma/mysql/migrations
node scripts/seed-admin.mjs you@nitg-eg.com 'YourPass#1'  # أدمن محلي (المستخدمين في MySQL)
npm run dev                                               # http://localhost:3000
```

- `DATABASE_URL` (MongoDB) لازم يكون موجود عشان الموقع يقوم، لكن الشغل ده كله في MySQL.
- `SECRET_JWT` أي قيمة محلية.
- جرّب الويدجيت على `http://localhost:3000/widgets/demo.html`، وشغّل اختباراتها بـ
  `npx vitest run tests/a11yWidget.test.ts`.

## 5. التصميم المقترح

### 5.1 الفكرة

```
موقع العميل                        nitg-eg.com (nit2)
<script src=".../widgets/a11y.js">
   │  ① يحمّل الملف (static، زي دلوقتي)
   │  ② GET /api/widgets/a11y/license   ← Origin: https://www.example.com
   │                                     يدوّر على الدومين في WidgetSite (MySQL)
   │  ③ { ok: true, until, options }     ويتأكد إن النهارده بين startsAt و endsAt
   ▼
يظهر الزرار — أو لا يظهر خالص
```

**التعرّف على الموقع بالدومين (هيدر `Origin`)، مش بمفتاح في الـ tag.** أي مفتاح في الصفحة بيبقى مكشوف
فمش بيضيف أمان. الـ `Origin` المتصفح هو اللي بيحطه ومحدش يقدر يغيّره من صفحته. وكمان كده **مش محتاجين
نغيّر حاجة عند العملاء** غير سطر الـ script نفسه، والتفعيل والإيقاف والمدة كلها من داشبوردنا.

### 5.2 قاعدة البيانات (MySQL — `prisma/mysql/schema.prisma`)

```prisma
// A site allowed to run one of our embeddable widgets (the accessibility widget first),
// and for how long. Looked up by the request's Origin host.
model WidgetSite {
  id         String    @id @default(uuid())
  widget     String    @default("a11y")   // a11y — later other widgets
  name       String                       // client / site name shown in the dashboard
  domains    Json                         // ["example.com", "*.example.com"]
  startsAt   DateTime                     // UTC; entered in Cairo time in the dashboard
  endsAt     DateTime?                    // null = open-ended
  active     Boolean   @default(true)     // manual on/off, whatever the dates say
  options    Json?                        // default data-* values: {"color":"#1F7361","side":"start"}
  tenantSlug String?                      // when the site is one of our tenants
  notes      String?   @db.Text
  lastSeenAt DateTime?                    // last license check, written at most once an hour
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt

  @@index([widget, active])
}
```

بعدها `npm run mysql:migrate` باسم واضح (مثلاً `widget_sites`)، والـ migration تدخل في نفس الـ PR.

قواعد مطابقة الدومين:

- `example.com` يغطي `example.com` و`www.example.com`. أما `*.example.com` فيغطي أي subdomain.
- المقارنة بالـ hostname بس، lowercase، من غير port ومن غير `www.`.
- البورت والـ scheme ملهمش دعوة، إلا `localhost`: مسموح بس لو ضفناه صراحةً في صف للتجربة.

### 5.3 الـ endpoint العام: `GET /api/widgets/a11y/license`

**الرد عند الموافقة:** `200 { ok: true, until: "<endsAt ISO or null>", options: {...} }`

**الرد عند الرفض:** `403 { ok: false, reason }`، والـ `reason` واحد من:

| `reason` | معناه |
| --- | --- |
| `unknown_site` | الدومين مش موجود في أي صف |
| `disabled` | الصف موجود لكن `active` مقفول |
| `not_started` | لسه قبل `startsAt` |
| `expired` | عدّى `endsAt` |

**الهيدرز:**

- `Access-Control-Allow-Origin: <نفس الـ Origin>`
- `Vary: Origin`
- `Cache-Control: private, no-store`

**مهم مع Cloudflare.** production بقى يكاشّ الـ API العامة عند Cloudflare (`lib/cdnCache.ts` في nit،
commit `16494da`). الـ endpoint ده **لازم `no-store`**: رد موقع ممكن يتخزن ويتبعت لموقع تاني.
Cloudflare لا يحترم `Vary: Origin` في الخطة العادية.

**الحِمل:**

- السيرفر يحمّل الصفوف الـ active مرة كل 60 ثانية في `ttlCache` (`lib/ttlCache.ts`)، فمفيش query في كل طلب.
- أي حفظ من الداشبورد يعمل `clear()`.
- `lastSeenAt` يتكتب مرة في الساعة على الأكتر لكل صف، زي `GET /api/agent/config`.

**مفتاح الطوارئ.** متغير بيئة `A11Y_LICENSE_ENFORCE`:

- `1`: التطبيق الكامل. **dev بيبدأ بيه من أول يوم، و production بيتحوّل له في نفس يوم النشر** (بعد ما
  صفوفه تتضاف، شوف §7). مفيش موقع بيحمّل الويدجيت من production دلوقتي (nitg-eg.com نفسه مش بيشغّلها،
  وأكاديمية لندن لسه ما اتدمجتش)، فمفيش داعي لأسبوع تسجيل قبل القفل.
- `0`: الـ endpoint يرد `ok: true` لكل الدومينات، ويسجّل الدومينات المجهولة في اللوج. ده للطوارئ بس: لو
  حصلت مشكلة في الجدول أو القاعدة وعاوزين الويدجيت ترجع لكل العملاء لحد ما تتصلّح.
- القيمة الافتراضية لو المتغير مش موجود: `1`.

### 5.4 تعديل الويدجيت (`public/widgets/a11y.js`)

- **قبل أي حاجة**: الويدجيت النهارده بتطبّق اختيارات الزائر المحفوظة فوراً (عشان الصفحة ما ترمشش)،
  وبعدين ترسم الزرار. المطلوب:
  - **لو فيه موافقة محفوظة صالحة** في `localStorage` (مفتاح جديد مثلاً `nit_a11y_lic_v1` =
    `{ ok, until, checkedAt }`، ومش أقدم من ساعة، و`until` ما عدّاش): تطبّق وترسم فوراً كالمعتاد،
    وتتحقق من السيرفر في الخلفية.
  - **لو مفيش**: تسأل السيرفر الأول، ولو `ok` تطبّق وترسم.
  - **لو السيرفر قال لأ** (403): تمسح الموافقة المحفوظة، وتنادي `destroy()` لو كانت مرسومة. كده الصفحة
    ترجع زي ما هي من غير ما تفضل فيها ألوان أو تكبير.
- **لو السيرفر مش بيرد** (شبكة أو 5xx): تعتمد على الموافقة المحفوظة لحد 24 ساعة، بشرط `until` ما يكونش
  عدّى. لو مفيش موافقة محفوظة ما تظهرش. كده العميل اللي دافع ما يتأثرش لو سيرفرنا وقع ساعة.
- **عنوان الـ API** يتحسب من `src` الملف نفسه، زي ما الخطوط بتتحسب النهارده (`BASE`)، يعني الويدجيت
  المحمّلة من dev تسأل dev.
- **`options` اللي راجعة من السيرفر** تبقى قيم افتراضية. لو الـ tag عليه `data-*` بنفس الاسم، الـ tag يكسب.
  كده نقدر نغيّر لون عميل من الداشبورد من غير ما نلمس موقعه.
- **nitg-eg.com نفسه** (`demo.html` والتجربة المحلية): نفس القاعدة، يعني نضيف صف لـ `nitg-eg.com`
  و`localhost`. مفيش استثناء في الكود.
- **زوّد `VERSION`** وحدّث `docs/A11Y_WIDGET.md` (جزء "Where it runs" والجدول).

### 5.5 الداشبورد (أدمن بس)

- **الصفحة:** `app/[locale]/dashboard/widgets/page.tsx` + رابط في الـ Sidebar.
- **الجدول:** الاسم، الدومينات، من، إلى، الحالة، آخر ظهور، ملاحظات.
  - الحالة محسوبة: شغال / مجدول / منتهي / موقوف.
  - "آخر ظهور" = `lastSeenAt`.
- **الإجراءات:** إضافة، تعديل، إيقاف/تشغيل، حذف (بتأكيد).
- **التواريخ** تتدخل وتتعرض بتوقيت القاهرة (`Africa/Cairo`) وتتخزن UTC.
- **الـ API:** `app/api/widgets/a11y/sites/route.ts` (GET / POST / PATCH / DELETE).
  - كل method تبدأ بـ `authAdmin(req)` من `lib/predict.ts` وترفض غير الأدمن بـ 401.
  - التحقق من المدخلات بـ zod: الدومين hostname صحيح، و`endsAt` بعد `startsAt`.
  - كل كتابة تعمل `clear()` للكاش.

### 5.6 ملاحظات أمان (عشان التوقعات تبقى واضحة)

- **ملف الـ JS نفسه عام.** أي حد يقدر ينسخه ويرفعه عنده من غير التحقق. التحقق بيمنع الاستخدام
  **من سيرفرنا** وبيدّينا التحكم في المدة. هو مش حماية للكود.
- **التصغير/التشويش (minify)** اختياري ومش مطلوب في المرحلة دي.
- **الـ endpoint العام ما يرجعش غير** `ok` و`until` و`options`. لا اسم العميل ولا الملاحظات.

## 6. الاختبارات المطلوبة (`AGENT_TESTING.md`)

كل اختبار لازم تتأكد إنه بيفشل لو كسرت الكود، قبل ما تعتبره شغال.

- **`tests/widget-license.test.ts`** (الـ route، مع Prisma MySQL mock زي باقي الاختبارات):
  - دومين مسموح داخل المدة → 200.
  - قبل البداية → `not_started`، وبعد النهاية → `expired`.
  - `active: false` → `disabled`.
  - دومين مش موجود → `unknown_site`.
  - `www.` وwildcard بيتطابقوا صح.
  - `evil-example.com` **ما يتطابقش** مع `example.com`.
  - الهيدرز: `no-store`، و`Allow-Origin` = الـ Origin.
  - `A11Y_LICENSE_ENFORCE=0` يرد ok للمجهول.
- **sites API:** غير الأدمن ياخد 401 في كل method، والمدخلات الغلط تترفض.
- **`tests/a11yWidget.test.ts`:**
  - mock لـ `fetch`.
  - ما يظهرش من غير موافقة.
  - يظهر فوراً بموافقة محفوظة.
  - `destroy()` لما السيرفر يرفض بعد الظهور.
  - يستخدم الموافقة المحفوظة لما الشبكة تقع، وما يستخدمهاش بعد `until`.
  - الـ tag يكسب على `options`.
  - الـ 57 اختبار الحاليين يفضلوا شغالين، مع fetch mock يرجع ok افتراضياً.
- **الداشبورد:** اختبار jsdom للإضافة والتعديل والإيقاف، وحالة "منتهي" بتتحسب صح.
- **قبل الـ PR:** `npm test` و`npx tsc --noEmit` و`npm run lint` (صفر مشاكل).
  - فيه 5 اختبارات provisioning (`destroy.sh` و`/inventory`) بتفشل من قبل كده على `main`. ملهاش دعوة بيك؛
    اذكرها في الـ PR.

## 7. النشر والترتيب

1. **PR على `nitgNITG/nit2` → `main`**، وعلى سيرفر dev: `git pull && npm run build && restart` +
   `npm run mysql:deploy`.
2. **على dev حط `A11Y_LICENSE_ENFORCE=1` من البداية**، وضيف الصفوف دي من الداشبورد قبل ما تجرّب
   (أي دومين مش مضاف الويدجيت مش هتظهر عليه):
   - `dev.nitg-eg.com`
   - `localhost`
   - دومين موقع ألعابي (أول عميل)
3. **انقل نفس التعديل لـ `nitgNITG/nit`** (commit توأم)، وانشر على www مع `mysql:deploy`
   و`A11Y_LICENSE_ENFORCE=0` **مؤقتاً لحد الخطوة 4 بس** (الجدول والداشبورد مش موجودين قبل النشر، فمش
   هتقدر تضيف الصفوف قبله).
   - اتأكد الأول إن production بيستخدم أي قاعدة MySQL، وإن الـ migration هتنزل عليها هي.
4. **ضيف صفوف production على طول** (ألعابي أولاً، وبعده `laeuk.com` لما branch أكاديمية لندن يتدمج)،
   **وحوّل `A11Y_LICENSE_ENFORCE=1` في نفس اليوم** وأعد التشغيل. بعدها اتأكد: ألعابي بتظهر عليه وبتختفي لما
   الصف يتقفل، ودومين مش مضاف ما يظهرش عليه الزرار، والـ endpoint بيرجع `Cache-Control: private, no-store`.

## 8. معايير القبول

- [ ] موقع مش مضاف → الزرار ما يظهرش، ومفيش أي أثر على الصفحة.
- [ ] موقع مضاف داخل مدته → يظهر زي النهارده بالظبط، ومن غير رمشة في الزيارة التانية.
- [ ] بعد `endsAt` بدقائق (أو لما نقفله) → يختفي في أول تحميل بعد ما تعدّي ساعة الكاش المحلي، أو فوراً
      لو مفيش كاش.
- [ ] سيرفرنا واقع → العميل اللي كان شغال يفضل شغال لحد 24 ساعة، ولو `until` عدّى ما يظهرش.
- [ ] موقع ألعابي يشتغل بسطر الـ script وصف في الداشبورد، ويختفي لما مدته تخلص أو الصف يتقفل.
- [ ] الداشبورد للأدمن بس، والتواريخ بتوقيت القاهرة.
- [ ] الاختبارات والـ typecheck والـ lint نضاف، والتوثيق متحدّث.

## 9. خارج النطاق (مراحل لاحقة)

- **الدفع عبر Kashier** وتجديد تلقائي: `Subscription` + billing cron موجودين في nit2.
- **إيميل تذكير قبل `endsAt`.**
- **إحصائيات استخدام** لكل موقع: عدد الفتح، أكتر الأدوات استخداماً.
- **صفحة للعميل** يشوف منها اشتراكه.
