// What a shared link to one section of "Our Projects" (/ar/our-projects?type=games) shows in
// a WhatsApp / LinkedIn preview and in the page's head. Types not listed keep the page's own.
export const SECTION_COPY: Record<string, { ar: [string, string]; en: [string, string] }> = {
    ecommerce: {
        ar: ["تطبيقات ومتاجر التجارة الإلكترونية | مشروعاتنا | NIT", "متاجر وتطبيقات تجارة إلكترونية بنتها الشركة الوطنية لهندسة البرمجيات لعملاء في مصر والسعودية والخليج، على الويب وGoogle Play وApp Store."],
        en: ["E-Commerce Stores & Apps | Our Projects | N.I.T Egypt", "E-commerce stores and apps built by N.I.T Egypt for clients in Egypt, Saudi Arabia and the Gulf, on the web, Google Play and the App Store."],
    },
    lms: {
        ar: ["منصات التعليم الإلكتروني | مشروعاتنا | NIT", "منصات تعليم إلكتروني على Moodle وتطبيقات موبايل لأكاديميات ووزارات وجهات تدريب، من تنفيذ الشركة الوطنية لهندسة البرمجيات."],
        en: ["E-Learning Platforms | Our Projects | N.I.T Egypt", "Moodle e-learning platforms and mobile apps for academies, ministries and training providers, built by N.I.T Egypt."],
    },
    games: {
        ar: ["الألعاب | مشروعاتنا | NIT", "ألعاب موبايل وويب من تنفيذ الشركة الوطنية لهندسة البرمجيات، منها ألعابي دومينو وسبيدو وقصص الأطفال ثلاثية الأبعاد."],
        en: ["Games | Our Projects | N.I.T Egypt", "Mobile and web games by N.I.T Egypt, including Al3aby Domino, Speedo and 360° 3D children's stories."],
    },
    "unity-simulations": {
        ar: ["محاكاة Unity ثلاثية الأبعاد | مشروعاتنا | NIT", "محاكاة تعليمية تفاعلية ثلاثية الأبعاد بمحرك Unity تعمل على المتصفح، مثل فك وتركيب سوكيت الشحن ودوائر الثلاجة المنزلية."],
        en: ["3D Unity Simulations | Our Projects | N.I.T Egypt", "Interactive 3D educational simulations built with Unity that run in the browser, such as a charger socket teardown and household refrigerator circuits."],
    },
    meetings: {
        ar: ["الاجتماعات المرئية | مشروعاتنا | NIT", "N.I.T Meet: منصة اجتماعات مرئية على الويب وGoogle Play وApp Store من الشركة الوطنية لهندسة البرمجيات."],
        en: ["Video Meetings | Our Projects | N.I.T Egypt", "N.I.T Meet: a video-meeting platform on the web, Google Play and the App Store by N.I.T Egypt."],
    },
};

/** Only a known section is rewritten to its own static route; anything else stays the plain page. */
export const SECTION_TYPES = Object.keys(SECTION_COPY);
