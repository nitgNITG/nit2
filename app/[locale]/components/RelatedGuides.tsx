import Link from "next/link";

// Buying guides linked from the two money pages (Moodle LMS, eCommerce). Internal links
// both ways: visitors comparing options find the guides, and the guides — 4 of them
// published 2026-11-30 — get links from the site's strongest commercial pages.
// Titles match each article's H1. Keep slugs in sync if an article is renamed.
export const RELATED_GUIDES = {
    moodle: [
        { slug: "كراسة-شروط-منصة-تعليم-إلكتروني-نموذج-rfp", ar: "كراسة شروط منصة تعليم إلكتروني: نموذج متطلبات LMS", en: "LMS RFP Template: An E-Learning Requirements Document" },
        { slug: "bilingual-arabic-english-moodle-lms", ar: "منصة Moodle ثنائية اللغة عربي إنجليزي: RTL والخطوط والمحتوى", en: "Bilingual Arabic English LMS on Moodle: RTL and Pitfalls" },
        { slug: "تكلفة-تطوير-منصة-moodle-في-مصر-والخليج-دليل-شامل-2024", ar: "تكلفة تطوير منصة Moodle في مصر والخليج: دليل شامل 2026", en: "Cost of Moodle LMS Development in Egypt & the Gulf: A Complete 2026 Guide" },
        { slug: "moodle-for-corporate-training", ar: "Moodle لتدريب الموظفين: المميزات والفوائد ودليل التنفيذ للشركات", en: "Moodle for Corporate Training: Benefits, Features and Implementation Guide" },
        // Google had found these three but not yet indexed them (Search Console, 2026-12-14): no page linked to them.
        { slug: "استضافة-moodle-وتحديثاته-كيف-تختار-الإصدار-وتخطط-للأداء", ar: "استضافة Moodle وتحديثاته: كيف تختار الإصدار وتخطط للأداء", en: "Moodle hosting and updates: choosing a version and planning for performance" },
        { slug: "تكلفة-تشغيل-منصة-تعليمية-بالبث-المباشر-السيرفرات-والفيديو-وأجور-المحاضرين", ar: "تكلفة تشغيل منصة تعليمية بالبث المباشر: السيرفرات والفيديو وأجور المحاضرين", en: "The Cost of Running a Live Online Teaching Platform: Servers, Video and Instructor Pay" },
        { slug: "منصة-تدريب-مهني-أونلاين-في-مصر-المجالات-الأنسب-وكيف-تطلق-أكاديميتك", ar: "منصة تدريب مهني أونلاين في مصر: المجالات الأنسب وكيف تطلق أكاديميتك", en: "Launching an Online Vocational Training Platform in Egypt: Best Fields and Steps" },
    ],
    ecommerce: [
        { slug: "متجر-إلكتروني-مخصص-بدل-سلة-وزد", ar: "متجر إلكتروني مخصص بدل سلة وزد: متى تنتقل ومتى تبقى؟", en: "Salla vs Custom Ecommerce Store: When Should You Migrate?" },
        { slug: "outsource-ecommerce-development-egypt", ar: "الاستعانة بفريق مصري لتطوير متجرك الإلكتروني: دليل للخليج", en: "Outsource Ecommerce Development to Egypt: A GCC Guide" },
        { slug: "تكلفة-إنشاء-متجر-إلكتروني-في-مصر-والخليج-2025-الدليل-الشامل", ar: "تكلفة إنشاء متجر إلكتروني في مصر والخليج 2026 | الدليل الشامل", en: "eCommerce Store Cost in Egypt & Gulf 2026 | Complete Guide" },
        { slug: "أفضل-بوابات-الدفع-الإلكتروني-في-مصر-للمتاجر-الإلكترونية-2025", ar: "أفضل بوابات الدفع الإلكتروني في مصر للمتاجر الإلكترونية 2026", en: "Best Payment Gateways in Egypt for eCommerce Stores 2026" },
        { slug: "الاشتراكات-والدفع-المتكرر-في-مصر-كيف-تبني-نموذج-اشتراك-شهري-لموقعك-أو-تطبيقك", ar: "الاشتراكات والدفع المتكرر في مصر: كيف تبني نموذج اشتراك شهري لموقعك أو تطبيقك؟", en: "Subscriptions and Recurring Payments in Egypt: Building a Monthly Subscription Model" },
    ],
    mobile: [
        { slug: "تطبيق-قرآن-كريم-يعمل-بدون-إنترنت-المميزات-وما-الذي-يحدد-تكلفة-تطويره", ar: "تطبيق قرآن كريم يعمل بدون إنترنت: المميزات وما الذي يحدد تكلفة تطويره؟", en: "An Offline Quran App: Features and What Determines Development Cost" },
        { slug: "كم-تكلفة-تطوير-تطبيق-flutter-في-مصر-والخليج", ar: "تكلفة تطوير تطبيق Flutter في مصر والخليج: ما الذي يحددها؟", en: "What Drives Flutter App Development Cost in Egypt & the Gulf" },
        { slug: "ios-أم-android-أم-web-app-دليلك-لاختيار-المنصة-الصحيحة-لمشروعك", ar: "iOS أم Android أم Web App؟ دليلك لاختيار المنصة الصحيحة لمشروعك", en: "iOS vs Android vs Web App: Your Guide to Choosing the Right Platform" },
    ],
} as const;

export default function RelatedGuides({ service, locale }: { service: keyof typeof RELATED_GUIDES; locale: string }) {
    const isAr = locale === "ar";
    return (
        <section className="p-container py-14 bg-white" dir={isAr ? "rtl" : "ltr"}>
            <h2 className="text-2xl md:text-3xl font-bold text-[#0F1922] mb-2">
                {isAr ? "أدلة تساعدك قبل أن تبدأ" : "Guides to read before you start"}
            </h2>
            <p className="text-gray-600 mb-8">
                {isAr ? "إجابات عملية عن التكلفة والمتطلبات والاختيار — من مدونة N.I.T." : "Practical answers on cost, requirements and choosing a partner — from the N.I.T blog."}
            </p>
            <ul className="grid gap-4 sm:grid-cols-2">
                {RELATED_GUIDES[service].map((g) => (
                    <li key={g.slug}>
                        <Link
                            href={`/${locale}/blog/${encodeURIComponent(g.slug)}`}
                            className="flex h-full items-start gap-3 rounded-xl border border-gray-200 p-5 hover:border-[#1E7D67] hover:shadow-md transition"
                        >
                            <span aria-hidden className="mt-1 text-[#1E7D67]">{isAr ? "←" : "→"}</span>
                            <span className="font-semibold text-[#0F1922] leading-relaxed">{isAr ? g.ar : g.en}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
