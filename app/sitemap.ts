import { MetadataRoute } from "next";
import { isThinArticle, publishedWhere, slugSegment } from "@/lib/blog";
import { movedArticleTarget } from "@/lib/blogRedirects";
import prisma from "@/prisma/client";

// Rebuilt hourly so new and newly-due scheduled articles get listed without a redeploy.
export const revalidate = 3600;

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.nitg-eg.com";
const locales = ["ar", "en"];

const staticPages = [
    { path: "", priority: 1.0, changeFrequency: "weekly" as const },
    { path: "/our-projects", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/our-services/moodle-lms", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/ecommerce-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/ecommerce-app/saudi-arabia", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/our-services/delivery-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/restaurant-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/loyalty-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/school-management", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/educational-platforms", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/ai-educational-platforms", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/android-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/ios-app", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/our-services/website-design", priority: 0.9, changeFrequency: "monthly" as const },
    { path: "/blog", priority: 0.8, changeFrequency: "daily" as const },
    { path: "/videos", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/who-us", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/contact", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/get-quote", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/privacy-policy", priority: 0.3, changeFrequency: "yearly" as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const now = new Date();

    // Static pages — one entry per locale
    const staticEntries: MetadataRoute.Sitemap = staticPages.flatMap(({ path, priority, changeFrequency }) =>
        locales.map((locale) => ({
            url: `${BASE_URL}/${locale}${path}`,
            lastModified: now,
            changeFrequency,
            priority,
        }))
    );

    // Blog articles
    let articleEntries: MetadataRoute.Sitemap = [];
    try {
        const articles = await prisma.article.findMany({
            where: publishedWhere(),
            select: { id: true, slug: true, publishedAt: true, Section: { select: { id: true } } },
            orderBy: { publishedAt: "desc" },
        });

        // Intro-only articles are noindex and merged ones redirect — listing either would ask
        // Google to crawl a page that isn't the final address.
        articleEntries = articles.filter((a) => !isThinArticle(a) && !(a.slug && movedArticleTarget(a.slug))).flatMap((article) =>
            locales.map((locale) => ({
                // SEO slug when available (else the MongoDB id), percent-encoded: Arabic slugs
                // must be RFC 3986 in a sitemap.
                url: `${BASE_URL}/${locale}/blog/${slugSegment(article.slug ?? article.id)}`,
                lastModified: article.publishedAt ?? now,
                changeFrequency: "monthly" as const,
                priority: 0.6,
            }))
        );
    } catch {
        // DB unavailable at build time — skip articles
    }

    return [...staticEntries, ...articleEntries];
}
