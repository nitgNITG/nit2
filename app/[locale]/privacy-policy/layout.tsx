import type { Metadata } from "next";
import { localeAlternates } from "@/lib/seo/alternates";

export async function generateMetadata({
    params: { locale },
}: {
    params: { locale: string };
}): Promise<Metadata> {
    const isAr = locale === "ar";
    return {
        title: isAr ? "سياسة الخصوصية | N.I.T Egypt" : "Privacy Policy | N.I.T Egypt",
        description: isAr
            ? "سياسة الخصوصية لشركة N.I.T Egypt: البيانات التي نجمعها، وكيف نستخدمها ومع من نشاركها، وملفات تعريف الارتباط، وحقك في الاطلاع على بياناتك أو تصحيحها أو حذفها."
            : "N.I.T Egypt privacy policy: the data we collect, how we use and share it, our use of cookies, and your right to access, correct or delete your data.",
        alternates: localeAlternates(locale, "/privacy-policy"),
        robots: { index: true, follow: true },
    };
}

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "WebPage",
                        "@id": "https://www.nitg-eg.com/ar/privacy-policy",
                        name: "سياسة الخصوصية — N.I.T Egypt",
                        url: "https://www.nitg-eg.com/ar/privacy-policy",
                        description: "سياسة الخصوصية لشركة الشركة الوطنية لهندسة البرمجيات",
                        publisher: {
                            "@type": "Organization",
                            name: "N.I.T Egypt",
                            url: "https://www.nitg-eg.com",
                        },
                        inLanguage: ["ar", "en"],
                    }),
                }}
            />
        </>
    );
}
