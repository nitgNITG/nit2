import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { makeModel } from "./helpers/memoryPrisma";

const { mongo } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>> }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("next/navigation", () => ({
    notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
    permanentRedirect: (url: string) => { throw new Error(`NEXT_REDIRECT 308 ${url}`); },
}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "ar", unstable_setRequestLocale: () => {} }));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock("@/app/[locale]/components/Navbar", () => ({ default: () => null }));
vi.mock("@/app/[locale]/components/Footer", () => ({ default: () => null }));

import ArticlePage from "@/app/[locale]/blog/[articleId]/page";
import Articles from "@/app/[locale]/blog/components/Articles";
import { MOVED_ARTICLES, MOVED_ARTICLE_SLUGS, movedArticleTarget } from "@/lib/blogRedirects";

// A real pair from the map: an intro-only POS duplicate and the full POS guide.
const OLD = "أفضل-نظام-نقاط-بيع-pos-للمطاعم-في-مصر-2026-دليلك-الشامل";
const NEW = "أفضل-نظام-نقاط-بيع-pos-للمطاعم-في-مصر-2026-دليلك-الكامل";
const enc = encodeURIComponent;
const section = [{ id: "s1", title: "قسم", content: "نص", list: [] }];

beforeEach(async () => {
    mongo.article = makeModel();
    await mongo.article.create({ data: { slug: OLD, title: "مقدمة فقط", content: "م", img: "/uploads/articles/1.webp", publishedAt: new Date("2026-08-13T00:00:00Z"), Section: [] } });
    await mongo.article.create({ data: { slug: NEW, title: "الدليل الكامل", content: "م", img: "/uploads/articles/2.webp", publishedAt: new Date("2026-09-01T00:00:00Z"), Section: section } });
});

describe("merged intro-only articles", () => {
    it("move for good to their full article, in the page's language", async () => {
        await expect(ArticlePage({ params: { articleId: OLD, locale: "ar" } })).rejects.toThrow(`NEXT_REDIRECT 308 /ar/blog/${enc(NEW)}`);
        await expect(ArticlePage({ params: { articleId: enc(OLD), locale: "en" } })).rejects.toThrow(`NEXT_REDIRECT 308 /en/blog/${enc(NEW)}`);
    });

    it("still redirect after the old article is deleted", async () => {
        mongo.article = makeModel();
        await expect(ArticlePage({ params: { articleId: OLD, locale: "ar" } })).rejects.toThrow(`NEXT_REDIRECT 308 /ar/blog/${enc(NEW)}`);
    });

    it("send the old id URL straight to the full article in one hop", async () => {
        const old = await mongo.article.findFirst({ where: { slug: OLD } });
        await expect(ArticlePage({ params: { articleId: old!.id as string, locale: "ar" } })).rejects.toThrow(`NEXT_REDIRECT 308 /ar/blog/${enc(NEW)}`);
    });

    it("leave the full article itself served", async () => {
        await expect(ArticlePage({ params: { articleId: NEW, locale: "ar" } })).resolves.toBeTruthy();
    });

    it("are no longer listed on the blog page", async () => {
        const html = renderToStaticMarkup(await Articles({ page: 1 }));
        expect(html).toContain(`/ar/blog/${NEW}`);
        expect(html).not.toContain(`/ar/blog/${OLD}`);
    });
});

describe("the redirect map", () => {
    it("holds the 33 merged articles of the 2026-12-12 decision", () => {
        expect(MOVED_ARTICLE_SLUGS).toHaveLength(33);
    });

    it("never points at another moved article (no chains or loops)", () => {
        for (const target of Object.values(MOVED_ARTICLES)) expect(movedArticleTarget(target)).toBeNull();
    });

    it("ignores slugs it does not hold, including inherited object keys", () => {
        expect(movedArticleTarget(NEW)).toBeNull();
        expect(movedArticleTarget("constructor")).toBeNull();
        expect(movedArticleTarget("%E0%A4%A")).toBeNull(); // malformed %-encoding
    });
});
