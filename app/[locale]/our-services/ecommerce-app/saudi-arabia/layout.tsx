import type { Metadata } from "next";
import { localeAlternates } from "@/lib/seo/alternates";
import { KSA_PAGE_PATH } from "@/lib/countryContent";

export async function generateMetadata({
    params: { locale },
}: {
    params: { locale: string };
}): Promise<Metadata> {
    const isAr = locale === "ar";
    const title = isAr ? "متجر إلكتروني وتطبيق عربي RTL في السعودية" : "Arabic RTL eCommerce Store & App – Saudi Arabia";
    const description = isAr
        ? "متاجر إلكترونية وتطبيقات تسوق عربي RTL للتجار في السعودية: مدى وApple Pay وSTC Pay وتابي وتمارا، مع ربط الفوترة الإلكترونية ZATCA."
        : "Arabic RTL online stores and iOS/Android shopping apps for Saudi merchants: mada, Apple Pay, STC Pay, Tabby, Tamara and ZATCA e-invoicing connection.";
    const share = `${title} | N.I.T Egypt`;
    return {
        title,
        description,
        alternates: localeAlternates(locale, KSA_PAGE_PATH),
        openGraph: {
            title: share,
            description,
            url: `https://www.nitg-eg.com/${locale}${KSA_PAGE_PATH}`,
            type: "website",
            locale: isAr ? "ar_SA" : "en_US",
            images: [{ url: "https://www.nitg-eg.com/og-image.png", width: 1200, height: 630, alt: share }],
        },
        twitter: { card: "summary_large_image", title: share, description },
    };
}

export default function SaudiEcommerceLayout({ children }: { children: React.ReactNode }) {
    return children;
}
