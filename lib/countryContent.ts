// ClickUp K4 (2026-12-16): Saudi Arabia and UAE content for the two money pages.
// Rules: no prices (decision 2026-12-12), and only claims we can back —
// PayPoins is the one public Saudi project; no UAE project is named.

export type Loc = 'ar' | 'en'
export type L = Record<Loc, string>
export type CountryLink = { label: L; href?: string; slug?: string; url?: string }
export type CountryPoint = { title: L; text: L; link?: CountryLink }
export type CountrySection = {
    id: 'saudi-arabia' | 'uae'
    flag: string
    title: L
    intro: L
    points: CountryPoint[]
    note?: L
    cta?: { label: L; href: string }
}

/** `href` = a page of ours, `slug` = a blog article, `url` = an official outside page. */
export function countryHref(link: CountryLink, locale: Loc): string {
    if (link.url) return link.url
    if (link.slug) return `/${locale}/blog/${encodeURIComponent(link.slug)}`
    return `/${locale}${link.href}`
}

export const KSA_PAGE_PATH = '/our-services/ecommerce-app/saudi-arabia'

const ZATCA_URL = 'https://zatca.gov.sa/en/E-Invoicing/Pages/default.aspx'
const PDPL_URL = 'https://dgp.sdaia.gov.sa/wps/portal/pdp/home'
const NELC_URL = 'https://nelc.gov.sa/en/regulations-and-standards/elearning-standards'
const UAE_EINVOICE_URL = 'https://mof.gov.ae/en/news/ministry-of-finance-announces-the-issuance-of-two-ministerial-decisions-on-the-scope-of-obligations-and-the-timelines-for-implementing-the-electronic-invoicing-system-2/'

export const COUNTRY_SECTIONS: Record<'ecommerce' | 'moodle', CountrySection[]> = {
    ecommerce: [
        {
            id: 'saudi-arabia',
            flag: '🇸🇦',
            title: {
                ar: 'متاجر إلكترونية وتطبيقات تسوق للتجار في السعودية',
                en: 'Online stores and shopping apps for Saudi merchants',
            },
            intro: {
                ar: 'متجر وتطبيق بواجهة عربية RTL، بطرق الدفع التي يستخدمها عملاؤك، ومربوط بحل الفوترة الإلكترونية لديك.',
                en: 'A store and app with a full Arabic RTL interface, the payment methods your customers use, connected to your e-invoicing solution.',
            },
            points: [
                { title: { ar: 'الدفع', en: 'Payments' }, text: { ar: 'مدى وApple Pay وSTC Pay، والتقسيط عبر تابي وتمارا.', en: 'mada, Apple Pay and STC Pay, plus Tabby and Tamara instalments.' } },
                { title: { ar: 'الفوترة الإلكترونية', en: 'E-invoicing' }, text: { ar: 'نربط طلبات المتجر ومرتجعاته بحل الفوترة المتوافق مع هيئة الزكاة والضريبة والجمارك.', en: 'We connect the store’s orders and refunds to your ZATCA-compliant invoicing solution.' } },
                { title: { ar: 'مشروع سعودي منشور', en: 'A live Saudi project' }, text: { ar: 'بايبوينس، منصة ولاء بنقاط المكافآت تعمل في المملكة.', en: 'PayPoins, a reward-points loyalty platform operating in the Kingdom.' } },
            ],
            cta: {
                label: { ar: 'تفاصيل خدمة المتاجر في السعودية', en: 'eCommerce development in Saudi Arabia' },
                href: KSA_PAGE_PATH,
            },
        },
        {
            id: 'uae',
            flag: '🇦🇪',
            title: {
                ar: 'متاجر وتطبيقات تسوق ثنائية اللغة للعلامات التجارية في الإمارات',
                en: 'Bilingual online stores and shopping apps for UAE brands',
            },
            intro: {
                ar: 'واجهة عربية RTL وإنجليزية في متجر واحد وتطبيق يعمل على iOS وAndroid، للبيع للأفراد أو للشركات.',
                en: 'Arabic RTL and English in one store and one iOS and Android app, for retail or wholesale selling.',
            },
            points: [
                { title: { ar: 'الدفع', en: 'Payments' }, text: { ar: 'البطاقات وApple Pay وGoogle Pay، والتقسيط عبر تابي.', en: 'Cards, Apple Pay and Google Pay, plus Tabby instalments.' } },
                {
                    title: { ar: 'الفوترة الإلكترونية للشركات', en: 'E-invoicing for B2B' },
                    text: { ar: 'نظام الفوترة الإلكترونية الإماراتي يغطي معاملات الشركات والجهات الحكومية (B2B وB2G) ويُطبَّق على مراحل. في متاجر الجملة والمنصات نجهّز ربط الطلبات به عبر مزود الخدمة المعتمد لديك.', en: 'The UAE e-invoicing system covers business-to-business and business-to-government transactions and is being phased in. For wholesale stores and marketplaces we prepare the order flow to connect through your accredited service provider.' },
                    link: { label: { ar: 'إعلان وزارة المالية', en: 'Ministry of Finance announcement' }, url: UAE_EINVOICE_URL },
                },
                {
                    title: { ar: 'حماية البيانات', en: 'Data protection' },
                    text: { ar: 'نراعي متطلبات قانون حماية البيانات الشخصية الإماراتي (المرسوم بقانون اتحادي رقم 45 لسنة 2021) في جمع بيانات العملاء وحفظها.', en: 'We plan how customer data is collected and kept around the UAE Personal Data Protection Law (Federal Decree-Law No. 45 of 2021).' },
                },
                {
                    title: { ar: 'متعدد البائعين', en: 'Multi-vendor' },
                    text: { ar: 'منصات يبيع عليها أكثر من تاجر، لكل منهم لوحة تحكمه.', en: 'Marketplaces where several sellers trade, each with their own dashboard.' },
                    link: { label: { ar: 'ما الذي يحدد تكلفة منصة متعددة البائعين؟', en: 'What drives the cost of a marketplace?' }, slug: 'multi-vendor-marketplace-development-cost-uae-ksa' },
                },
            ],
        },
    ],
    moodle: [
        {
            id: 'saudi-arabia',
            flag: '🇸🇦',
            title: {
                ar: 'منصات تعليم إلكتروني عربية RTL للجامعات والمدارس ومراكز التدريب في السعودية',
                en: 'Arabic RTL e-learning platforms for Saudi universities, schools and training providers',
            },
            intro: {
                ar: 'منصة على Moodle™ بواجهة عربية وإنجليزية، مع تطبيق جوال وفصول مباشرة واختبارات وشهادات إلكترونية.',
                en: 'A Moodle™ platform in Arabic and English, with a mobile app, live classes, quizzes and e-certificates.',
            },
            points: [
                {
                    title: { ar: 'معايير المركز الوطني للتعليم الإلكتروني', en: 'National eLearning Center standards' },
                    text: { ar: 'نبني ما تصفه المعايير من إمكانات في المنصة: الوصول الرقمي، والعمل على مختلف الأجهزة، والتقييم، والتقارير.', en: 'We build the platform capabilities the standards describe: accessibility, cross-device use, assessment and reporting.' },
                    link: { label: { ar: 'قائمة متطلبات NELC لنظام إدارة التعلم', en: 'NELC requirements checklist for an LMS' }, slug: 'متطلبات-nelc-لنظام-إدارة-التعلم' },
                },
                {
                    title: { ar: 'المعايير الرسمية', en: 'The official standards' },
                    text: { ar: 'الترخيص مسؤولية الجهة التعليمية، ويصدره المركز.', en: 'Licensing is the institution’s responsibility and is granted by the Center.' },
                    link: { label: { ar: 'معايير التعليم الإلكتروني — NELC', en: 'eLearning standards — NELC' }, url: NELC_URL },
                },
                {
                    title: { ar: 'الاستضافة وحماية البيانات', en: 'Hosting and data protection' },
                    text: { ar: 'استضافة سحابية مُدارة أو على بنيتكم التحتية، حسب متطلباتكم لحفظ البيانات وفق نظام حماية البيانات الشخصية.', en: 'Managed cloud hosting or your own infrastructure, depending on your data-residency needs under the Personal Data Protection Law.' },
                    link: { label: { ar: 'استضافة Moodle في السعودية', en: 'Hosting Moodle in Saudi Arabia' }, slug: 'moodle-hosting-saudi-arabia-data-residency' },
                },
            ],
            note: {
                ar: 'N.I.T ليست جهة معتمدة من المركز الوطني للتعليم الإلكتروني ولا تمنح تراخيص أو اعتماداً. Moodle™ علامة تجارية مسجلة لشركة Moodle Pty Ltd.',
                en: 'N.I.T is not an accredited body of the National eLearning Center and does not grant licences or accreditation. Moodle™ is a registered trademark of Moodle Pty Ltd.',
            },
        },
        {
            id: 'uae',
            flag: '🇦🇪',
            title: {
                ar: 'منصات تعليم ثنائية اللغة للجامعات والمدارس والتدريب المؤسسي في الإمارات',
                en: 'Bilingual e-learning for UAE universities, schools and corporate academies',
            },
            intro: {
                ar: 'منصة واحدة على Moodle™ للمتعلمين بالعربية والإنجليزية، يختار كل مستخدم لغته.',
                en: 'One Moodle™ platform for Arabic and English learners, each choosing their own language.',
            },
            points: [
                { title: { ar: 'ثنائية اللغة أولاً', en: 'Bilingual first' }, text: { ar: 'واجهة عربية RTL وإنجليزية مع التبديل بينهما.', en: 'Arabic RTL and English interfaces with a language switch.' } },
                { title: { ar: 'التدريب المؤسسي', en: 'Corporate training' }, text: { ar: 'مسارات تدريب للموظفين واختبارات وشهادات وتقارير، مع تكامل Zoom وMicrosoft Teams.', en: 'Staff training paths, quizzes, certificates and reports, with Zoom and Microsoft Teams integration.' } },
                { title: { ar: 'حماية البيانات', en: 'Data protection' }, text: { ar: 'نراعي متطلبات قانون حماية البيانات الشخصية الإماراتي (المرسوم بقانون اتحادي رقم 45 لسنة 2021) في إعداد المنصة واستضافتها.', en: 'We plan setup and hosting around the UAE Personal Data Protection Law (Federal Decree-Law No. 45 of 2021).' } },
            ],
            note: {
                ar: 'Moodle™ علامة تجارية مسجلة لشركة Moodle Pty Ltd.',
                en: 'Moodle™ is a registered trademark of Moodle Pty Ltd.',
            },
        },
    ],
}

/** Body of the dedicated Saudi e-commerce page (the FAQ lives in lib/faqData.ts). */
export const KSA_PAGE: {
    badge: L
    h1: L
    lead: L
    sections: { title: L; text: L; bullets?: L[]; links?: CountryLink[] }[]
    proof: { title: L; text: L; links: CountryLink[] }
    ctaTitle: L
    ctaText: L
} = {
    badge: { ar: '🇸🇦 السعودية', en: '🇸🇦 Saudi Arabia' },
    h1: {
        ar: 'تصميم متجر إلكتروني وتطبيق تسوق عربي RTL في السعودية',
        en: 'Arabic RTL eCommerce Store & Shopping App Development in Saudi Arabia',
    },
    lead: {
        ar: 'للتجار والمطاعم والعلامات التجارية في المملكة التي تحتاج متجراً على مقاسها: متجر ويب وتطبيق iOS وAndroid ولوحة تحكم.',
        en: 'For retailers, restaurants and brands in the Kingdom that need a store built around them: web store, iOS and Android app, and an admin dashboard.',
    },
    sections: [
        {
            title: { ar: 'متى تحتاج متجراً مخصصاً؟', en: 'When do you need a custom store?' },
            text: {
                ar: 'المنصات الجاهزة مثل سلة وزد بداية مناسبة. المتجر المخصص يصبح الخيار حين تحتاج ما لا تقدمه: منصة متعددة البائعين، أو ربطاً بأنظمتك، أو تجربة شراء مختلفة.',
                en: 'Hosted platforms such as Salla and Zid are a good start. A custom store makes sense when you need what they do not offer: a multi-vendor marketplace, links to your own systems, or a different buying experience.',
            },
            links: [{ label: { ar: 'متجر مخصص بدل سلة وزد: متى تنتقل؟', en: 'Salla or a custom store: when to move' }, slug: 'متجر-إلكتروني-مخصص-بدل-سلة-وزد' }],
        },
        {
            title: { ar: 'الدفع بالطرق المستخدمة في المملكة', en: 'The payment methods used in the Kingdom' },
            text: { ar: 'نربط بوابة الدفع التي تتعاقد معها بالمتجر والتطبيق.', en: 'We connect the payment gateway you sign up with to both the store and the app.' },
            bullets: [
                { ar: 'مدى', en: 'mada' },
                { ar: 'Apple Pay وSTC Pay', en: 'Apple Pay and STC Pay' },
                { ar: 'التقسيط عبر تابي وتمارا', en: 'Tabby and Tamara instalments' },
            ],
            links: [{ label: { ar: 'ربط تابي وتمارا ومدى بمتجر مخصص', en: 'Tabby, Tamara and mada on a custom store' }, slug: 'ربط-تابي-وتمارا-ومدى-بمتجر-إلكتروني-مخصص' }],
        },
        {
            title: { ar: 'الفوترة الإلكترونية (ZATCA)', en: 'E-invoicing (ZATCA)' },
            text: {
                ar: 'بدأت المرحلة الأولى من الفوترة الإلكترونية في 4 ديسمبر 2021، ومرحلة الربط في 1 يناير 2023 على دفعات. تصدر الفاتورة من حلّك المتوافق (نظام ERP أو مزود خدمة)، ونحن نربط طلبات المتجر ومرتجعاته به. راجع التزاماتك مع محاسبك.',
                en: 'Phase one of e-invoicing started on 4 December 2021, and the integration phase on 1 January 2023, in waves. The invoice is issued by your compliant solution (an ERP or a service provider); we connect the store’s orders and refunds to it. Check your own obligations with your accountant.',
            },
            links: [
                { label: { ar: 'صفحة الفوترة الإلكترونية — ZATCA', en: 'E-invoicing page — ZATCA' }, url: ZATCA_URL },
                { label: { ar: 'الفوترة الإلكترونية لمتجر مخصص', en: 'ZATCA e-invoicing for a custom store' }, slug: 'zatca-e-invoicing-custom-online-store' },
            ],
        },
        {
            title: { ar: 'بيانات عملائك', en: 'Your customers’ data' },
            text: {
                ar: 'نراعي متطلبات نظام حماية البيانات الشخصية في ما يجمعه المتجر من عملائك وكيف يُحفظ، ونتفق معك على الاستضافة المناسبة.',
                en: 'We plan what the store collects from your customers and how it is kept around the Personal Data Protection Law, and agree the right hosting with you.',
            },
            links: [{ label: { ar: 'منصة حوكمة البيانات الوطنية — سدايا', en: 'National Data Governance Platform — SDAIA' }, url: PDPL_URL }],
        },
        {
            title: { ar: 'ما يأتي مع المتجر', en: 'What comes with the store' },
            text: { ar: 'تطبيق واحد بتقنية Flutter على iOS وAndroid، ولوحة تحكم ويب للمنتجات والطلبات والعملاء.', en: 'One Flutter app for iOS and Android, and a web dashboard for products, orders and customers.' },
            bullets: [
                { ar: 'واجهة عربية RTL وإنجليزية', en: 'Arabic RTL and English interface' },
                { ar: 'متعدد البائعين (اختياري)', en: 'Multi-vendor (optional)' },
                { ar: 'كوبونات وتقارير مبيعات', en: 'Coupons and sales reports' },
                { ar: 'تكامل مع شركات الشحن', en: 'Shipping company integration' },
                { ar: 'ربط نقاط البيع', en: 'POS connection' },
                { ar: 'برامج ولاء ونقاط', en: 'Loyalty points programmes' },
            ],
        },
    ],
    proof: {
        title: { ar: 'مشروع سعودي منشور: بايبوينس', en: 'A live Saudi project: PayPoins' },
        text: {
            ar: 'بايبوينس منصة ولاء بنقاط المكافآت تعمل في المملكة: يكسب العميل نقاطاً من متجر ويستبدلها في متجر آخر داخل الشبكة. بنت N.I.T تطبيق الجوال على iOS وAndroid والموقع ثنائي اللغة.',
            en: 'PayPoins is a reward-points loyalty platform operating in the Kingdom: customers earn points at one store and redeem them at another in the network. N.I.T built the iOS and Android app and the bilingual website.',
        },
        links: [
            { label: { ar: 'دراسة حالة بايبوينس', en: 'PayPoins case study' }, slug: 'case-study-paypoins-loyalty-platform' },
            { label: { ar: 'App Store', en: 'App Store' }, url: 'https://apps.apple.com/app/id6752801646' },
            { label: { ar: 'Google Play', en: 'Google Play' }, url: 'https://play.google.com/store/apps/details?id=com.nit.poins' },
            { label: { ar: 'paypoins.com', en: 'paypoins.com' }, url: 'https://www.paypoins.com' },
        ],
    },
    ctaTitle: { ar: 'استشارة مجانية لمدة 30 دقيقة', en: 'Free 30-minute consultation' },
    ctaText: { ar: 'نراجع معك متجرك الحالي وما تحتاجه، ونرسل عرض سعر مفصلاً خلال 24 ساعة.', en: 'We go through your current store and what you need, and send a detailed quote within 24 hours.' },
}
