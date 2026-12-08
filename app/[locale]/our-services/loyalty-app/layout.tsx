import type { Metadata } from "next";
import { localeAlternates } from "@/lib/seo/alternates";

export async function generateMetadata({
    params: { locale },
}: {
    params: { locale: string };
}): Promise<Metadata> {
    const isAr = locale === "ar";
    return {
        title: isAr
            ? "تطوير أنظمة ولاء العملاء والنقاط والمكافآت"
            : "Customer Loyalty & Rewards App Development",
        description: isAr
            ? "تطوير برامج ولاء العملاء وأنظمة النقاط والمكافآت في مصر والخليج — تطبيق نقاط وكوبونات وبطاقات عضوية رقمية مع لوحة تحليلات وتكامل نقاط البيع."
            : "Customer loyalty program & rewards app development in Egypt & the Gulf — points, coupons and digital membership cards with an analytics dashboard and POS integration.",
        alternates: localeAlternates(locale, "/our-services/loyalty-app"),
        openGraph: {
            title: isAr ? "تطوير أنظمة ولاء العملاء والنقاط والمكافآت | N.I.T Egypt" : "Customer Loyalty & Rewards App Development | N.I.T Egypt",
            description: isAr ? "تطوير برامج ولاء العملاء وأنظمة النقاط والمكافآت في مصر والخليج — تطبيق نقاط وكوبونات وبطاقات عضوية رقمية مع لوحة تحليلات وتكامل نقاط البيع." : "Loyalty apps with points, coupons, digital cards and a CRM analytics dashboard. Built in Egypt since 2013.",
            url: `https://www.nitg-eg.com/${locale}/our-services/loyalty-app`,
            type: "website",
            locale: isAr ? "ar_EG" : "en_US",
            images: [{ url: "https://www.nitg-eg.com/og-image.png", width: 1200, height: 630, alt: "Customer Loyalty App Development — N.I.T Egypt" }],
        },
        twitter: {
            card: "summary_large_image",
            title: isAr ? "تطوير أنظمة ولاء العملاء والنقاط والمكافآت | N.I.T Egypt" : "Customer Loyalty & Rewards App Development | N.I.T Egypt",
            description: isAr ? "تطوير برامج ولاء العملاء وأنظمة النقاط والمكافآت في مصر والخليج — تطبيق نقاط وكوبونات وبطاقات عضوية رقمية مع لوحة تحليلات وتكامل نقاط البيع." : "Points, coupons & rewards loyalty apps — built in Egypt since 2013.",
        },
    };
}

export default function LoyaltyLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "Service",
                        name: "Customer Loyalty App Development",
                        alternateName: "تطوير أنظمة ولاء العملاء",
                        provider: { "@type": "Organization", name: "N.I.T Egypt", url: "https://www.nitg-eg.com" },
                        areaServed: ["EG", "SA", "AE", "KW", "QA", "BH", "OM"],
                        description: "Customer loyalty and rewards apps with a points engine, coupons, digital membership cards, CRM analytics and POS integration.",
                        serviceType: "Customer Loyalty & Rewards App Development",
                        url: "https://www.nitg-eg.com/en/our-services/loyalty-app",
                    }),
                }}
            />
        </>
    );
}
