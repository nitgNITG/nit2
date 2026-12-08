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
            ? "شركة تصميم متجر إلكتروني وتطبيق تجارة إلكترونية"
            : "Arabic RTL eCommerce Store & App Development",
        description: isAr
            ? "تطوير تطبيقات التجارة الإلكترونية في مصر والخليج. تطبيقات iOS وAndroid على Google Play وApp Store. متاجر متعددة البائعين، تكامل فوري وباي موب وسترايب، أنظمة نقاط البيع."
            : "eCommerce stores and iOS & Android shopping apps for Egypt and the Gulf: full Arabic RTL, multi-vendor marketplaces, POS, and Mada, STC Pay, KNET or Fawry payments.",
        alternates: localeAlternates(locale, "/our-services/ecommerce-app"),
        openGraph: {
            title: isAr ? "شركة تصميم متجر إلكتروني وتطبيق تجارة إلكترونية | N.I.T Egypt" : "Arabic RTL eCommerce Store & App Development | N.I.T Egypt",
            description: isAr ? "تطوير تطبيقات التجارة الإلكترونية في مصر والخليج. تطبيقات iOS وAndroid على Google Play وApp Store. متاجر متعددة البائعين، تكامل فوري وباي موب وسترايب، أنظمة نقاط البيع." : "Live eCommerce apps on Google Play & App Store. Multivendor, single-store, POS and payment gateway solutions built in Egypt since 2013.",
            url: `https://www.nitg-eg.com/${locale}/our-services/ecommerce-app`,
            type: "website",
            locale: isAr ? "ar_EG" : "en_US",
            images: [{ url: "https://www.nitg-eg.com/og-image.png", width: 1200, height: 630, alt: "eCommerce App Development — N.I.T Egypt" }],
        },
        twitter: {
            card: "summary_large_image",
            title: isAr ? "شركة تصميم متجر إلكتروني وتطبيق تجارة إلكترونية | N.I.T Egypt" : "Arabic RTL eCommerce Store & App Development | N.I.T Egypt",
            description: isAr ? "تطوير تطبيقات التجارة الإلكترونية في مصر والخليج. تطبيقات iOS وAndroid على Google Play وApp Store. متاجر متعددة البائعين، تكامل فوري وباي موب وسترايب، أنظمة نقاط البيع." : "iOS & Android eCommerce apps with Fawry, PayMob & Stripe — built in Egypt since 2013.",
        },
    };
}

export default function EcommerceLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "Service",
                        name: "eCommerce App Development",
                        alternateName: "تطوير تطبيقات التجارة الإلكترونية",
                        provider: { "@type": "Organization", name: "N.I.T Egypt", url: "https://www.nitg-eg.com" },
                        areaServed: ["EG", "SA", "AE", "KW", "QA", "BH", "OM"],
                        description: "Native iOS and Android eCommerce apps with multivendor support, Fawry/PayMob/Stripe payment integration, and POS systems.",
                        serviceType: "eCommerce App Development",
                        url: "https://www.nitg-eg.com/en/our-services/ecommerce-app",
                    }),
                }}
            />
        </>
    );
}
