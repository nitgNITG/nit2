// ── Shared FAQ content ────────────────────────────────────────────────────────
// Single source of truth consumed by BOTH:
//   • FAQSchema.tsx     → emits FAQPage JSON-LD (for Google / AI engines)
//   • FAQSection.tsx    → renders the SAME Q&A visibly on the page
// Keeping one source guarantees the structured data always matches what the
// user actually sees — a requirement for valid FAQ rich results.

export type FAQ = { q: string; a: string }
export type FAQPageKey = 'home' | 'moodle' | 'ecommerce' | 'ecommerceKsa' | 'delivery' | 'restaurant' | 'loyalty' | 'edu' | 'aiEdu' | 'school' | 'android' | 'ios' | 'web'

export const FAQS: Record<FAQPageKey, { ar: FAQ[]; en: FAQ[] }> = {

    home: {
        ar: [
            {
                q: 'هل تخدمون السعودية والخليج العربي؟',
                a: 'نعم، ننفذ مشاريع في السعودية والإمارات وقطر والكويت والبحرين وعُمان والأردن ومصر منذ 2013. لدينا خبرة واسعة بمتطلبات السوق الخليجي، بوابات الدفع المحلية، والأنظمة الحكومية.',
            },
            {
                q: 'كم سنة خبرة شركة N.I.T في البرمجة؟',
                a: 'تأسست شركة N.I.T عام 2013، ولدينا أكثر من 13 سنة خبرة في تطوير المنصات التعليمية وتطبيقات التجارة الإلكترونية. نفذنا أكثر من 150 مشروعاً ناجحاً للجامعات والشركات في الخليج ومصر.',
            },
            {
                q: 'هل يوجد ضمان بعد تسليم المشروع؟',
                a: 'نعم، جميع مشاريعنا تشمل ضماناً لمدة سنة كاملة مع دعم فني مستمر وتدريب الفريق.',
            },
            {
                q: 'كيف أحصل على عرض سعر من شركة N.I.T؟',
                a: 'يمكنك ملء نموذج طلب عرض السعر على موقعنا وسنرد عليك خلال 24 ساعة بعرض مفصّل، أو التواصل مباشرة عبر واتساب على الرقم 201091568240+.',
            },
        ],
        en: [


            {
                q: 'Do you serve Saudi Arabia and the Gulf region?',
                a: 'Yes, we deliver projects in Saudi Arabia, UAE, Qatar, Kuwait, Bahrain, Oman, Jordan and Egypt since 2013. We have extensive experience with Gulf market requirements, local payment gateways, and government systems.',
            },
            {
                q: 'How many years of experience does N.I.T have?',
                a: 'N.I.T was founded in 2013 and has 13+ years of experience in LMS platform and eCommerce app development. We have successfully delivered 150+ projects for universities and businesses across the Gulf and Egypt.',
            },
            {
                q: 'Is there a warranty after project delivery?',
                a: 'Yes, all our projects include a full 1-year warranty with ongoing technical support and team training.',
            },
            {
                q: 'How do I get a quote from N.I.T?',
                a: 'Fill out the quote request form on our website and we\'ll respond within 24 hours with a detailed proposal, or contact us directly via WhatsApp at +201091568240.',
            },
        ],
    },

    moodle: {
        ar: [
            {
                q: 'ما الفرق بين Moodle وBlackboard؟',
                a: 'Moodle مفتوح المصدر (مجاني الترخيص) وأقل تكلفة بكثير من Blackboard التجاري. Moodle أكثر مرونة في التخصيص، يدعم العربية بالكامل، ولديه مجتمع دعم ضخم. معظم الجامعات العربية تفضل Moodle لهذه الأسباب.',
            },
            {
                q: 'هل تدعمون اللغة العربية والواجهة RTL في Moodle؟',
                a: 'نعم، جميع منصات Moodle التي نطورها تدعم اللغة العربية كاملاً مع واجهة RTL احترافية، وتدعم التبديل بين العربية والإنجليزية.',
            },
            {
                q: 'هل تقدمون استضافة منصة Moodle؟',
                a: 'نعم، نقدم خدمة استضافة Moodle على سيرفرات سحابية عالية الأداء. يمكننا أيضاً الاستضافة على بنيتكم التحتية الخاصة.',
            },
            {
                q: 'هل Moodle مناسب للجامعات في السعودية والخليج؟',
                a: 'نعم، نفذنا منصات Moodle للجامعات والمؤسسات التعليمية في السعودية والإمارات وقطر والكويت. نفهم متطلبات السوق الخليجي واشتراطات وزارات التعليم.',
            },
            {
                q: 'كم تكلفة إنشاء منصة تعليمية؟',
                a: 'تختلف تكلفة إنشاء منصة تعليمية حسب عدد المستخدمين والمميزات (تطبيق جوال، بث مباشر، اختبارات، تكامل أنظمة). نقدم باقات مرنة من إعداد منصة Moodle أساسية حتى منصة مخصصة كاملة — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
            {
                q: 'كيف أنشئ منصة تعليمية إلكترونية لمدرستي أو جامعتي؟',
                a: 'نتولى عنك كل خطوات إنشاء المنصة التعليمية: تحليل احتياجك، إعداد وتخصيص Moodle، تصميم الواجهة بالعربية RTL، إضافة المقررات وأنظمة الاختبارات والشهادات، تطبيق جوال iOS وAndroid، ثم الاستضافة والتدريب والدعم.',
            },
        ],
        en: [
            {
                q: 'What is the difference between Moodle and Blackboard?',
                a: 'Moodle is open-source (free license) and much more affordable than commercial Blackboard. Moodle is highly customizable, has full Arabic RTL support, and a large support community. Most Arab universities prefer Moodle for these reasons.',
            },
            {
                q: 'Do you support Arabic and RTL in Moodle?',
                a: 'Yes, all Moodle platforms we develop have full Arabic RTL support with a professional interface, and support switching between Arabic and English.',
            },
            {
                q: 'Do you offer Moodle hosting?',
                a: 'Yes, we offer Moodle hosting on high-performance cloud servers. We can also deploy on your own infrastructure.',
            },
            {
                q: 'Is Moodle suitable for universities in Saudi Arabia and the Gulf?',
                a: 'Yes, we have delivered Moodle platforms for universities and educational institutions in Saudi Arabia, UAE, Qatar and Kuwait. We understand Gulf market requirements and Ministry of Education standards.',
            },
            {
                q: 'How much does it cost to build an e-learning platform?',
                a: 'The cost of building an e-learning platform depends on the number of users and features (mobile app, live streaming, quizzes, integrations). We offer flexible packages from a basic Moodle setup to a fully custom platform — contact us for a detailed quote within 24 hours.',
            },
            {
                q: 'How do I create an e-learning platform for my school or university?',
                a: 'We handle every step: analyzing your needs, installing and customizing Moodle, designing the Arabic RTL interface, adding courses, quizzes and certificates, building iOS & Android apps, then hosting, training and support.',
            },
        ],
    },

    ecommerce: {
        ar: [
            {
                q: 'هل تدعمون بوابات الدفع الخليجية؟',
                a: 'نعم، ندعم جميع بوابات الدفع الخليجية: مدى (السعودية)، KNET (الكويت)، STC Pay، Apple Pay، Google Pay، والتقسيط عبر تابي وتمارا، وبوابات الدفع المصرية (فوري، فودافون كاش).',
            },
            {
                q: 'هل يعمل التطبيق على iOS وAndroid معاً؟',
                a: 'نعم، نطور تطبيقاً واحداً يعمل على iOS وAndroid معاً باستخدام Flutter، مما يوفر تكلفة التطوير ويضمن تجربة موحدة على جميع الأجهزة.',
            },
            {
                q: 'كم يستغرق تطوير تطبيق تجارة إلكترونية؟',
                a: 'يستغرق تطوير تطبيق تجارة إلكترونية من 6 إلى 14 أسبوعاً حسب التعقيد. التطبيق الأساسي ينتهي في 6 أسابيع، والتطبيقات متعددة البائعين أو المتكاملة مع ERP تستغرق أكثر.',
            },
            {
                q: 'هل يوجد لوحة تحكم لإدارة المتجر؟',
                a: 'نعم، كل تطبيق نطوره يأتي مع لوحة تحكم ويب متكاملة لإدارة المنتجات، الطلبات، العملاء، التقارير، والكوبونات.',
            },
            {
                q: 'هل تدعمون multi-vendor (متعدد البائعين)؟',
                a: 'نعم، نطور منصات تجارة إلكترونية multi-vendor (مثل أمازون وجملة) تتيح لعدة بائعين البيع على نفس المنصة مع لوحة تحكم مستقلة لكل بائع.',
            },
            {
                q: 'كم تكلفة تصميم متجر إلكتروني احترافي؟',
                a: 'تعتمد تكلفة تصميم متجر إلكتروني على نوعه (متجر فردي أم متعدد التجار)، المميزات، وبوابات الدفع والشحن المطلوبة. نقدم باقات تناسب المشاريع الناشئة والمؤسسات — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'How much does eCommerce app development cost in Egypt?',
                a: 'The cost depends on the app type (single store or multi-vendor), its features, and the payment and shipping integrations it needs, such as multi-vendor support or ERP connections. We build one iOS & Android app with a full admin dashboard — contact us for a detailed quote within 24 hours.',
            },
            {
                q: 'Do you support Gulf payment gateways?',
                a: 'Yes, we support all Gulf payment gateways: Mada (Saudi Arabia), KNET (Kuwait), STC Pay, Apple Pay, Google Pay, Tabby and Tamara instalments (buy now, pay later), and Egyptian gateways (Fawry, Vodafone Cash).',
            },
            {
                q: 'Does the app work on both iOS and Android?',
                a: 'Yes, we develop a single cross-platform app for iOS and Android using Flutter, which saves development cost and ensures a consistent experience across all devices.',
            },
            {
                q: 'How long does eCommerce app development take?',
                a: 'eCommerce app development takes 6–14 weeks depending on complexity. A standard app is finished in 6 weeks; multi-vendor or ERP-integrated apps take longer.',
            },
            {
                q: 'Is there an admin dashboard to manage the store?',
                a: 'Yes, every app we develop comes with a full web admin dashboard to manage products, orders, customers, reports, and discount codes.',
            },
            {
                q: 'Do you support multi-vendor eCommerce?',
                a: 'Yes, we develop multi-vendor eCommerce platforms (like Amazon or Jumia) that allow multiple sellers on the same platform, each with their own independent dashboard.',
            },
        ],
    },

    ecommerceKsa: {
        ar: [
            { q: 'هل تربطون المتجر بمدى وApple Pay وSTC Pay؟', a: 'نعم، ومعها التقسيط عبر تابي وتمارا. نربط بوابة الدفع التي تتعاقد معها بالمتجر والتطبيق.' },
            { q: 'هل يعمل المتجر مع الفوترة الإلكترونية ZATCA؟', a: 'تصدر الفاتورة من حلّك المتوافق مع هيئة الزكاة والضريبة والجمارك (نظام ERP أو مزود خدمة)، ونحن نربط طلبات المتجر ومرتجعاته به.' },
            { q: 'هل يمكن الانتقال من سلة أو زد إلى متجر مخصص؟', a: 'نعم. نبدأ بمراجعة ما يمكن تصديره من متجرك الحالي من منتجات وعملاء وطلبات، ثم نخطط للنقل.' },
            { q: 'كم يستغرق تنفيذ المتجر والتطبيق؟', a: 'من 6 إلى 14 أسبوعاً حسب التعقيد. المتاجر متعددة البائعين أو المربوطة بنظام ERP تستغرق أكثر.' },
            { q: 'هل الواجهة بالعربية والإنجليزية؟', a: 'نعم، واجهة عربية RTL كاملة مع التبديل إلى الإنجليزية، في المتجر والتطبيق.' },
        ],
        en: [
            { q: 'Do you connect the store to mada, Apple Pay and STC Pay?', a: 'Yes, and Tabby and Tamara instalments too. We connect the payment gateway you sign up with to both the store and the app.' },
            { q: 'Does the store work with ZATCA e-invoicing?', a: 'The invoice is issued by your ZATCA-compliant solution (an ERP or a service provider); we connect the store’s orders and refunds to it.' },
            { q: 'Can we move from Salla or Zid to a custom store?', a: 'Yes. We start by reviewing what can be exported from your current store (products, customers, orders) and then plan the move.' },
            { q: 'How long does the store and app take?', a: '6–14 weeks depending on complexity. Multi-vendor or ERP-connected stores take longer.' },
            { q: 'Is the interface in Arabic and English?', a: 'Yes, a full Arabic RTL interface with a switch to English, in both the store and the app.' },
        ],
    },

    delivery: {
        ar: [
            {
                q: 'هل تطوّرون تطبيقات توصيل مثل مرسول وهنقرستيشن وجاهز؟',
                a: 'نعم، نطوّر تطبيقات توصيل طلبات متكاملة مشابهة لمرسول وهنقرستيشن وجاهز، تشمل تطبيق العميل وتطبيق السائق ولوحة تحكم إدارية، مع تتبع مباشر للطلب على الخريطة.',
            },
            {
                q: 'هل يشمل التطبيق تطبيقاً خاصاً للسائق؟',
                a: 'نعم، نسلّم منظومة من ثلاثة أطراف: تطبيق للعميل لطلب الخدمة، تطبيق للسائق لاستلام وتوصيل الطلبات، ولوحة تحكم ويب لإدارة الطلبات والسائقين والعمولات.',
            },
            {
                q: 'هل يمكن للتطبيق توصيل أكثر من نوع (طعام، بقالة، صيدلية)؟',
                a: 'نعم، نطوّر تطبيقات توصيل متعددة الخدمات والفئات تجمع الطعام والبقالة والصيدلية والتوريدات في تطبيق واحد مع بائعين متعددين.',
            },
            {
                q: 'هل تدعمون الدفع الإلكتروني ومحافظ السائقين؟',
                a: 'نعم، ندعم مدى وSTC Pay وKNET وفوري والدفع عند الاستلام، مع نظام محافظ للسائقين وتسوية تلقائية للأرباح.',
            },
            {
                q: 'كم تكلفة تطبيق توصيل مثل هنقرستيشن أو مرسول؟',
                a: 'تختلف تكلفة تطبيق التوصيل حسب عدد التطبيقات (عميل، سائق، تاجر)، نوع الخدمة (توصيل طلبات أو ركاب)، والمميزات مثل التتبع المباشر وبوابات الدفع. نبني نسخة أولية (MVP) قابلة للتوسّع — تواصل معنا لعرض سعر مفصّل.',
            },
        ],
        en: [
            {
                q: 'Do you build delivery apps like Mrsool, HungerStation and Jahez?',
                a: 'Yes, we build complete delivery apps similar to Mrsool, HungerStation and Jahez — including a customer app, a driver app, and an admin dashboard, with live map order tracking.',
            },
            {
                q: 'Does the solution include a dedicated driver app?',
                a: 'Yes, we deliver a 3-sided system: a customer ordering app, a driver app to accept and deliver orders, and a web admin dashboard to manage orders, drivers and commissions.',
            },
            {
                q: 'Can one app deliver multiple categories (food, grocery, pharmacy)?',
                a: 'Yes, we build multi-service, multi-category delivery apps that combine food, groceries, pharmacy and supplies in a single app with multiple vendors.',
            },
            {
                q: 'Do you support online payments and driver wallets?',
                a: 'Yes, we support Mada, STC Pay, KNET, Fawry and cash on delivery, with a driver wallet system and automated earnings settlement.',
            },
            {
                q: 'How much does a delivery app like HungerStation or Mrsool cost?',
                a: 'The cost depends on the number of apps (customer, driver, merchant), the service type (parcel or ride-hailing) and features like live tracking and payment gateways. We build a scalable MVP first — contact us for a detailed quote.',
            },
        ],
    },

    restaurant: {
        ar: [
            {
                q: 'هل تطوّرون تطبيق طلبات باسم مطعمي الخاص؟',
                a: 'نعم، نطوّر تطبيق طلب ودليفري بهوية مطعمك على Google Play وApp Store، بحيث تمتلك عملاءك مباشرة دون عمولات تطبيقات الوسطاء.',
            },
            {
                q: 'هل يشمل النظام نقاط بيع POS وإدارة المطبخ؟',
                a: 'نعم، يشمل النظام نقاط بيع للكاشير، شاشة عرض طلبات للمطبخ، وإدارة الطاولات والفروع، بالإضافة إلى تطبيق العملاء.',
            },
            {
                q: 'هل يدعم التطبيق الطلب داخل الصالة والتيك أواي والتوصيل؟',
                a: 'نعم، يدير النظام الطلب داخل الصالة عبر QR، والتيك أواي، والتوصيل للمنزل من منصة واحدة.',
            },
            {
                q: 'هل يناسب النظام المطاعم متعددة الفروع؟',
                a: 'نعم، نطوّر أنظمة مطاعم متعددة الفروع مع قوائم وأسعار وتقارير مستقلة لكل فرع من لوحة تحكم موحدة.',
            },
            {
                q: 'كم تكلفة تصميم و برمجة تطبيق مطعم؟',
                a: 'تعتمد تكلفة تطبيق المطعم على المميزات المطلوبة: تطبيق طلب فقط، أم منظومة كاملة بنقاط بيع وإدارة فروع ومطبخ. نقدم باقات مرنة باسم مطعمك — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'Do you build an ordering app under my own restaurant brand?',
                a: 'Yes, we build a branded ordering & delivery app on Google Play and the App Store so you own your customers directly, without aggregator commissions.',
            },
            {
                q: 'Does the system include POS and kitchen management?',
                a: 'Yes, it includes a cashier POS, a kitchen display for orders, and table/branch management, alongside the customer app.',
            },
            {
                q: 'Does the app support dine-in, takeaway and delivery?',
                a: 'Yes, the system handles dine-in QR ordering, takeaway pickup, and home delivery from a single platform.',
            },
            {
                q: 'Is the system suitable for multi-branch restaurants?',
                a: 'Yes, we build multi-branch restaurant systems with per-branch menus, pricing and reports from one unified dashboard.',
            },
        ],
    },

    loyalty: {
        ar: [
            {
                q: 'ما هو نظام ولاء العملاء وكيف يفيد نشاطي؟',
                a: 'نظام ولاء العملاء هو تطبيق يكافئ عملاءك بنقاط وعروض مقابل مشترياتهم وتفاعلهم، مما يزيد تكرار الشراء ويحوّل العملاء العابرين إلى عملاء دائمين.',
            },
            {
                q: 'هل يدعم النظام النقاط والكوبونات وبطاقات العضوية؟',
                a: 'نعم، نطوّر محرك نقاط ومكافآت مرن مع كوبونات خصم، مستويات عضوية، وبطاقات عضوية رقمية بـ QR/باركود يمسحها العميل في المتجر.',
            },
            {
                q: 'هل يمكن ربط نظام الولاء بنقاط البيع أو متجري الإلكتروني؟',
                a: 'نعم، نربط النظام بنقاط البيع أو المتجر الإلكتروني لاحتساب النقاط تلقائياً عند كل عملية شراء.',
            },
            {
                q: 'هل يصلح نظام الولاء للمطاعم والمتاجر والصالونات؟',
                a: 'نعم، نظام الولاء يناسب أي نشاط يريد عملاء يعودون: المتاجر، المطاعم، الكافيهات، الصالونات، الأندية، ومحطات الخدمة.',
            },
            {
                q: 'ما أنواع أنظمة الولاء التي تطوّرونها؟',
                a: 'نطوّر مختلف أنواع أنظمة الولاء: برامج النقاط والمكافآت، أنظمة الكاش باك، بطاقات العضوية ومستوياتها (Tiers)، الكوبونات والعروض، وبرامج الإحالة — مع لوحة تحليلات ودعم السوق السعودي والمصري والخليجي.',
            },
        ],
        en: [
            {
                q: 'What is a customer loyalty system and how does it help my business?',
                a: 'A customer loyalty system is an app that rewards your customers with points and offers for their purchases and engagement, increasing repeat purchases and turning one-time buyers into regulars.',
            },
            {
                q: 'Does the system support points, coupons and membership cards?',
                a: 'Yes, we build a flexible points & rewards engine with discount coupons, membership tiers, and QR/barcode digital membership cards customers scan in-store.',
            },
            {
                q: 'Can the loyalty system integrate with my POS or online store?',
                a: 'Yes, we connect the system to your POS or online store so points are earned automatically on every purchase.',
            },
            {
                q: 'Is a loyalty system suitable for restaurants, retail and salons?',
                a: 'Yes, a loyalty system fits any business that wants returning customers: retail stores, restaurants, cafés, salons, gyms and service stations.',
            },
            {
                q: 'What types of loyalty systems do you build?',
                a: 'We build all types of loyalty systems: points & rewards programs, cashback systems, tiered membership cards, coupons & offers, and referral programs — with an analytics dashboard and support for the Saudi, Egyptian and Gulf markets.',
            },
        ],
    },

    edu: {
        ar: [
            {
                q: 'ما الفرق بين المنصة التعليمية الجاهزة والمنصة المخصصة؟',
                a: 'المنصة الجاهزة تعطيك مميزات قياسية بسرعة وتكلفة أقل، بينما المنصة المخصصة تُبنى حسب احتياجك بالكامل — هويتك، تدفق التسجيل، أنظمة الاختبارات والتكاملات. نساعدك في اختيار الأنسب لمشروعك.',
            },
            {
                q: 'هل تدعمون اللغة العربية والواجهة RTL في المنصة؟',
                a: 'نعم، جميع المنصات التعليمية التي نطوّرها تدعم العربية كاملاً مع واجهة RTL احترافية، مع إمكانية التبديل بين العربية والإنجليزية.',
            },
            {
                q: 'هل تشمل المنصة بثاً مباشراً واختبارات إلكترونية؟',
                a: 'نعم، ندمج الفصول المباشرة عبر Zoom وTeams، والدروس المسجلة، ونظام اختبارات إلكترونية مع تصحيح آلي وبنوك أسئلة وشهادات تلقائية.',
            },
            {
                q: 'هل تطوّرون تطبيق جوال للطلاب؟',
                a: 'نعم، نطوّر تطبيقات iOS وAndroid للطلاب للوصول للمقررات والواجبات والإشعارات، مع إمكانية النشر باسم مؤسستك على المتاجر.',
            },
            {
                q: 'كم تكلفة إنشاء منصة تعليمية إلكترونية؟',
                a: 'تعتمد التكلفة على عدد المستخدمين والمميزات (تطبيق جوال، بث مباشر، اختبارات، تكاملات). نقدم باقات مرنة من منصة أساسية حتى منصة مخصصة كاملة — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'What is the difference between a ready-made and a custom platform?',
                a: 'A ready-made platform gives you standard features quickly and at lower cost, while a custom platform is built fully around your needs — your branding, enrollment flow, assessment systems and integrations. We help you pick what fits your project.',
            },
            {
                q: 'Do you support Arabic and RTL in the platform?',
                a: 'Yes, all educational platforms we develop have full Arabic RTL support with a professional interface, and support switching between Arabic and English.',
            },
            {
                q: 'Does the platform include live streaming and e-assessments?',
                a: 'Yes, we integrate live classes via Zoom and Teams, recorded lessons, and an online exam system with auto-grading, question banks and auto-generated certificates.',
            },
            {
                q: 'Do you build a mobile app for students?',
                a: 'Yes, we build iOS and Android student apps to access courses, assignments and notifications, and can publish them under your institution brand on the stores.',
            },
            {
                q: 'How much does it cost to build an e-learning platform?',
                a: 'The cost depends on the number of users and features (mobile app, live streaming, quizzes, integrations). We offer flexible packages from a basic platform to a fully custom one — contact us for a detailed quote within 24 hours.',
            },
        ],
    },

    aiEdu: {
        ar: [
            {
                q: 'ما هي منصة التعليم بالذكاء الاصطناعي؟',
                a: 'هي منصة تعليمية تستخدم الذكاء الاصطناعي لتخصيص رحلة التعلم لكل طالب — مسارات تكيفية، مساعدون افتراضيون، تصحيح آلي، وتحليلات تنبؤية ترصد الطلاب المتعثرين مبكراً.',
            },
            {
                q: 'كيف يخصص الذكاء الاصطناعي المحتوى لكل طالب؟',
                a: 'نستخدم خوارزميات تحلل أداء الطالب وسرعته وفجوات تعلمه، ثم تعدّل المنهج وتقترح اختبارات ومواد دراسية مناسبة لمستواه تلقائياً.',
            },
            {
                q: 'هل تدمجون مساعدين افتراضيين (Chatbots) في المنصة؟',
                a: 'نعم، ندمج روبوتات محادثة ومدرّسين افتراضيين يعملون على مدار الساعة للإجابة على أسئلة الطلاب وتقديم الدعم والإرشاد.',
            },
            {
                q: 'هل يمكن إضافة الذكاء الاصطناعي لمنصتي التعليمية الحالية؟',
                a: 'نعم، يمكننا دمج ميزات الذكاء الاصطناعي مثل التوصيات والتصحيح الآلي والتحليلات التنبؤية في منصتك الحالية عبر تكاملات وواجهات برمجية.',
            },
            {
                q: 'كم تكلفة تطوير منصة تعليمية بالذكاء الاصطناعي؟',
                a: 'تعتمد التكلفة على نطاق ميزات الذكاء الاصطناعي المطلوبة (تخصيص المحتوى، المساعدين، التحليلات) وحجم المنصة. نبني نسخة قابلة للتوسّع — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'What is an AI educational platform?',
                a: 'It is a learning platform that uses AI to personalize each student\'s journey — adaptive paths, virtual assistants, automated grading, and predictive analytics that flag at-risk students early.',
            },
            {
                q: 'How does AI personalize content for each student?',
                a: 'We use algorithms that analyze a student\'s performance, pace and learning gaps, then automatically adjust the curriculum and suggest quizzes and study materials suited to their level.',
            },
            {
                q: 'Do you integrate virtual assistants (chatbots) into the platform?',
                a: 'Yes, we integrate chatbots and virtual tutors that operate 24/7 to answer student questions and provide support and guidance.',
            },
            {
                q: 'Can AI be added to my existing educational platform?',
                a: 'Yes, we can integrate AI features such as recommendations, auto-grading and predictive analytics into your existing platform via integrations and APIs.',
            },
            {
                q: 'How much does it cost to build an AI educational platform?',
                a: 'The cost depends on the scope of AI features required (content personalization, assistants, analytics) and the platform size. We build a scalable version first — contact us for a detailed quote within 24 hours.',
            },
        ],
    },

    school: {
        ar: [
            {
                q: 'ما الفرق بين نظام إدارة المدارس والمنصة التعليمية (LMS)؟',
                a: 'نظام إدارة المدارس يدير الجانب الإداري للمدرسة — القبول، ملفات الطلاب، الحضور، الجداول، الرسوم وكشوف النتائج، بينما المنصة التعليمية (LMS) تركز على المحتوى والمقررات والاختبارات. يمكننا بناء النظامين أو ربطهما معاً.',
            },
            {
                q: 'هل يشمل النظام تطبيقاً لأولياء الأمور والمعلمين؟',
                a: 'نعم، نطوّر تطبيقات iOS وAndroid لأولياء الأمور والمعلمين تعرض الدرجات والحضور والرسوم والإعلانات، وتتيح التواصل المباشر بين المعلم وولي الأمر.',
            },
            {
                q: 'هل يدعم النظام الدفع الإلكتروني للرسوم المدرسية؟',
                a: 'نعم، ندمج بوابات الدفع المصرية والخليجية مثل فوري ومدى لتحصيل الرسوم والأقساط إلكترونياً مع إصدار الفواتير وتقارير التحصيل.',
            },
            {
                q: 'هل النظام مناسب للمدارس متعددة الفروع والحضانات؟',
                a: 'نعم، نبني أنظمة تناسب الحضانات والمدارس الفردية وسلاسل المدارس متعددة الفروع، مع بيانات وصلاحيات وتقارير مستقلة لكل فرع من لوحة تحكم موحدة.',
            },
            {
                q: 'كم تكلفة تطوير نظام إدارة مدرسي؟',
                a: 'تعتمد التكلفة على عدد الطلاب والفروع والمميزات المطلوبة (تطبيق جوال، دفع إلكتروني، نقل بيانات). نقدم باقات مرنة — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'What is the difference between a school management system and an LMS?',
                a: 'A school management system handles the administrative side of a school — admissions, student records, attendance, timetables, fees and report cards, while an LMS focuses on content, courses and assessments. We can build either or connect both together.',
            },
            {
                q: 'Does the system include an app for parents and teachers?',
                a: 'Yes, we build iOS & Android apps for parents and teachers showing grades, attendance, fees and announcements, with direct parent–teacher messaging.',
            },
            {
                q: 'Does the system support online payment of school fees?',
                a: 'Yes, we integrate Egyptian and Gulf payment gateways such as Fawry and Mada to collect fees and installments online, with invoices and collection reports.',
            },
            {
                q: 'Is the system suitable for multi-branch schools and nurseries?',
                a: 'Yes, we build systems for nurseries, single schools and multi-branch school chains, with per-branch data, roles and reports from one unified dashboard.',
            },
            {
                q: 'How much does a school management system cost?',
                a: 'The cost depends on the number of students and branches and the features required (mobile app, online payments, data migration). We offer flexible packages — contact us for a detailed quote within 24 hours.',
            },
        ],
    },

    android: {
        ar: [
            {
                q: 'بأي تقنية تطوّرون تطبيقات الأندرويد؟',
                a: 'نطوّر تطبيقات الأندرويد باستخدام Flutter، وهي تقنية حديثة تتيح بناء تطبيق واحد يعمل على أندرويد و iOS معاً بأداء عالٍ مع توفير الوقت والتكلفة.',
            },
            {
                q: 'هل تتولّون نشر التطبيق على Google Play؟',
                a: 'نعم، ننشر التطبيق على متجر Google Play نيابة عنك، ونحسّن صفحة المتجر (الوصف والصور والكلمات المفتاحية)، ونوفر التحديثات والدعم بعد الإطلاق.',
            },
            {
                q: 'هل التطبيق يدعم اللغة العربية وكل أحجام الشاشات؟',
                a: 'نعم، جميع تطبيقاتنا تدعم العربية بالكامل (RTL) واللغة الإنجليزية، ومصممة لتعمل بسلاسة على الهواتف والأجهزة اللوحية بمختلف المقاسات.',
            },
            {
                q: 'كم تكلفة وكم يستغرق تطوير تطبيق أندرويد؟',
                a: 'تعتمد التكلفة والمدة على عدد الشاشات والمميزات والتكاملات المطلوبة. عادةً يستغرق المشروع من 6 إلى 14 أسبوعاً — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'Which technology do you use to build Android apps?',
                a: 'We build Android apps using Flutter — a modern framework that lets one app run on both Android and iOS with high performance, saving time and cost.',
            },
            {
                q: 'Do you handle publishing on Google Play?',
                a: 'Yes, we publish the app to Google Play on your behalf, optimize the store listing (description, screenshots, keywords), and provide updates and support after launch.',
            },
            {
                q: 'Does the app support Arabic and all screen sizes?',
                a: 'Yes, all our apps fully support Arabic (RTL) and English, and are designed to run smoothly on phones and tablets of all sizes.',
            },
            {
                q: 'How much does an Android app cost and how long does it take?',
                a: 'Cost and timeline depend on the number of screens, features and integrations required. A typical project takes 6 to 14 weeks — contact us for a detailed quote within 24 hours.',
            },
        ],
    },

    ios: {
        ar: [
            {
                q: 'بأي تقنية تطوّرون تطبيقات الآيفون؟',
                a: 'نطوّر تطبيقات iOS باستخدام Flutter، وهي تقنية حديثة تتيح بناء تطبيق واحد يعمل على iOS وأندرويد معاً بتجربة سلسة وأداء عالٍ.',
            },
            {
                q: 'هل تتولّون نشر التطبيق على App Store؟',
                a: 'نعم، ندير عملية رفع التطبيق ومراجعته من Apple ونشره على App Store بالكامل نيابة عنك، مع الالتزام بكل متطلبات أبل لتجنّب الرفض.',
            },
            {
                q: 'هل تدعمون Apple Pay والإشعارات والتكامل مع منظومة أبل؟',
                a: 'نعم، ندمج Apple Pay والإشعارات الفورية وتسجيل الدخول عبر Apple وغيرها من خدمات منظومة أبل حسب احتياج مشروعك.',
            },
            {
                q: 'كم تكلفة وكم يستغرق تطوير تطبيق آيفون؟',
                a: 'تعتمد التكلفة والمدة على المميزات والتكاملات المطلوبة. عادةً يستغرق المشروع من 6 إلى 14 أسبوعاً — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'Which technology do you use to build iPhone apps?',
                a: 'We build iOS apps using Flutter — a modern framework that lets one app run on both iOS and Android with a smooth, high-performance experience.',
            },
            {
                q: 'Do you handle publishing on the App Store?',
                a: 'Yes, we manage the full submission, Apple review and App Store publishing process on your behalf, following all Apple guidelines to avoid rejection.',
            },
            {
                q: 'Do you support Apple Pay, push notifications and Apple ecosystem integration?',
                a: 'Yes, we integrate Apple Pay, push notifications, Sign in with Apple and other Apple ecosystem services as your project requires.',
            },
            {
                q: 'How much does an iPhone app cost and how long does it take?',
                a: 'Cost and timeline depend on the features and integrations required. A typical project takes 6 to 14 weeks — contact us for a detailed quote within 24 hours.',
            },
        ],
    },

    web: {
        ar: [
            {
                q: 'ما أنواع المواقع التي تصممونها؟',
                a: 'نطوّر مواقع الشركات والمواقع التعريفية، صفحات الهبوط، المتاجر الإلكترونية، المدونات، وتطبيقات الويب ولوحات التحكم المخصصة.',
            },
            {
                q: 'هل المواقع متجاوبة ومهيأة لمحركات البحث (SEO)؟',
                a: 'نعم، كل المواقع متجاوبة بالكامل مع الجوال والكمبيوتر، وسريعة التحميل، ومبنية وفق أفضل ممارسات SEO لتظهر في نتائج بحث Google.',
            },
            {
                q: 'هل أستطيع تحديث محتوى الموقع بنفسي؟',
                a: 'نعم، نسلّمك الموقع مع نظام إدارة محتوى (CMS) سهل يتيح لك تعديل النصوص والصور والصفحات بنفسك دون الحاجة لمبرمج.',
            },
            {
                q: 'كم تكلفة وكم يستغرق تصميم موقع إنترنت؟',
                a: 'تعتمد التكلفة والمدة على عدد الصفحات والمميزات (متجر، حجز، لوحة تحكم). عادةً من 3 إلى 8 أسابيع — تواصل معنا لعرض سعر مفصّل خلال 24 ساعة.',
            },
        ],
        en: [
            {
                q: 'What types of websites do you design?',
                a: 'We develop corporate and brochure websites, landing pages, online stores, blogs, and custom web apps and dashboards.',
            },
            {
                q: 'Are the websites responsive and SEO-ready?',
                a: 'Yes, all websites are fully responsive on mobile and desktop, load fast, and are built following SEO best practices to rank on Google.',
            },
            {
                q: 'Can I update the website content myself?',
                a: 'Yes, we deliver the website with an easy content management system (CMS) so you can edit text, images and pages yourself without a developer.',
            },
            {
                q: 'How much does a website cost and how long does it take?',
                a: 'Cost and timeline depend on the number of pages and features (store, booking, dashboard). Typically 3 to 8 weeks — contact us for a detailed quote within 24 hours.',
            },
        ],
    },
}
