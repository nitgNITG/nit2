import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { makeModel } from "./helpers/memoryPrisma";

const { mongo } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>> }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("next/navigation", () => ({
    notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
    permanentRedirect: (url: string) => { throw new Error(`NEXT_REDIRECT 308 ${url}`); },
}));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock("@/app/[locale]/components/Navbar", () => ({ default: () => null }));
vi.mock("@/app/[locale]/components/Footer", () => ({ default: () => null }));

import ArticlePage from "@/app/[locale]/blog/[articleId]/page";
import sitemap from "@/app/sitemap";

const FUTURE = new Date(Date.now() + 24 * 3600 * 1000);
beforeEach(async () => {
    mongo.article = makeModel();
    await mongo.article.create({
        data: {
            slug: "live", title: "منشور", img: "/uploads/articles/1.webp", publishedAt: new Date("2026-10-01T00:00:00Z"),
            content: "راجع [مقال الشحن](/ar/blog/shipping) أولاً",
            Section: [{ id: "s1", title: "قسم", content: "المصدر: [moodledev](https://moodledev.io)", list: [{ title: "بند", content: "انظر [هنا](/ar/blog/x)" }] }],
        },
    });
    await mongo.article.create({ data: { slug: "soon", title: "مجدول", content: "سر", img: "/uploads/articles/2.webp", publishedAt: FUTURE, Section: [] } });
});

describe("public article page", () => {
    it("renders [label](href) as real links in the intro, section paragraphs and H3 items", async () => {
        const html = renderToStaticMarkup(await ArticlePage({ params: { articleId: "live", locale: "ar" } }));
        expect(html).toContain('<a class="text-[#1E7D67] underline underline-offset-2 hover:opacity-80" href="/ar/blog/shipping">مقال الشحن</a>');
        expect(html).toMatch(/<a href="https:\/\/moodledev.io" target="_blank" rel="noopener noreferrer"[^>]*>moodledev<\/a>/);
        expect(html).toContain('href="/ar/blog/x"');
        expect(html).not.toContain("](");
    });

    it("moves an article opened by its old id URL to its slug URL for good", async () => {
        const { id } = await mongo.article.create({ data: { slug: "بوابات-الدفع", title: "قديم", content: "م", img: "/uploads/articles/3.webp", publishedAt: new Date("2026-01-01T00:00:00Z"), Section: [] } });
        await expect(ArticlePage({ params: { articleId: id as string, locale: "en" } }))
            .rejects.toThrow(`NEXT_REDIRECT 308 /en/blog/${encodeURIComponent("بوابات-الدفع")}`);
    });

    it("serves an article opened by its slug without redirecting", async () => {
        await expect(ArticlePage({ params: { articleId: "live", locale: "ar" } })).resolves.toBeTruthy();
    });

    it("404s an article before its publish time", async () => {
        await expect(ArticlePage({ params: { articleId: "soon", locale: "ar" } })).rejects.toThrow("NEXT_NOT_FOUND");
    });
});

describe("sitemap", () => {
    it("lists published articles only", async () => {
        const urls = (await sitemap()).map((e) => e.url);
        expect(urls.some((u) => u.endsWith("/blog/live"))).toBe(true);
        expect(urls.some((u) => u.endsWith("/blog/soon"))).toBe(false);
    });
});

describe("article structured data", () => {
    const schema = async (locale: string) => {
        const html = renderToStaticMarkup(await ArticlePage({ params: { articleId: "live", locale } }));
        const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        return JSON.parse(m![1])["@graph"];
    };

    it("describes the article as a BlogPosting published by N.I.T Egypt", async () => {
        const [post] = await schema("ar");
        expect(post).toMatchObject({
            "@type": "BlogPosting",
            headline: "منشور",
            datePublished: "2026-10-01T00:00:00.000Z",
            inLanguage: "ar",
            image: "https://www.nitg-eg.com/uploads/articles/1.webp",
            url: "https://www.nitg-eg.com/ar/blog/live",
            publisher: { name: "N.I.T Egypt" },
        });
        expect(post.description).toBe("راجع مقال الشحن أولاً");
    });

    it("places it under Home › Blog in the breadcrumb, in the page's language", async () => {
        const [, crumbs] = await schema("en");
        expect(crumbs["@type"]).toBe("BreadcrumbList");
        expect(crumbs.itemListElement.map((c: { name: string; item: string }) => [c.name, c.item])).toEqual([
            ["Home", "https://www.nitg-eg.com/en"],
            ["Blog", "https://www.nitg-eg.com/en/blog"],
            ["منشور", "https://www.nitg-eg.com/en/blog/live"],
        ]);
    });
});
