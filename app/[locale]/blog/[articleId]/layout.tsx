import type { Metadata } from "next";
import { isThinArticle } from "@/lib/blog";
import { getArticle } from "./getArticle";
import { localeAlternates } from "@/lib/seo/alternates";

export async function generateMetadata({
    params: { articleId, locale },
}: {
    params: { articleId: string; locale: string };
}): Promise<Metadata> {
    try {
        // Shared per-request lookup (slug first, then id) — the page reuses the same result.
        const article = await getArticle(articleId);

        // A scheduled article doesn't exist for visitors yet — don't leak its title.
        if (!article) {
            return { title: "Article | N.I.T Egypt Blog" };
        }

        const isAr = locale === "ar";
        const canonical = article.slug ?? articleId;
        const title = isAr ? article.title : (article.titleEn ?? article.title);
        const description = isAr
            ? (article.metaDesc ?? "")
            : (article.metaDescEn ?? article.metaDesc ?? "");
        const imgUrl = article.img?.startsWith("/") ? `https://www.nitg-eg.com${article.img}` : article.img;

        return {
            title,
            description,
            alternates: localeAlternates(locale, `/blog/${canonical}`),
            ...(isThinArticle(article) && { robots: { index: false, follow: true } }),
            openGraph: {
                title,
                description,
                url: `https://www.nitg-eg.com/${locale}/blog/${canonical}`,
                type: "article",
                publishedTime: article.publishedAt?.toISOString(),
                authors: ["N.I.T Egypt"],
                images: imgUrl ? [{ url: imgUrl, width: 1200, height: 630, alt: title }] : [],
                locale: isAr ? "ar_EG" : "en_US",
            },
            twitter: {
                card: "summary_large_image",
                title,
                description,
                images: imgUrl ? [imgUrl] : [],
            },
        };
    } catch {
        return { title: "Article | N.I.T Egypt Blog" };
    }
}

// Layout renders nothing extra — the page itself handles Navbar + Footer
export default function ArticleLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
