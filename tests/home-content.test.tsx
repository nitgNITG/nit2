import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { makeModel } from "./helpers/memoryPrisma";

const { mongo } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>> }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("next/cache", () => ({ unstable_cache: <F,>(fn: F) => fn }));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock("next-intl/server", () => ({
    getLocale: async () => locale.current,
    getTranslations: async () => (key: string) => key,
}));
const locale = vi.hoisted(() => ({ current: "ar" }));
vi.mock("next-intl", async () => {
    // The real site text, so repeated headings show up as repeated words.
    const { readFileSync } = await vi.importActual<typeof import("node:fs")>("node:fs");
    const text = (l: string) => JSON.parse(readFileSync(`public/languages/${l}.json`, "utf8"));
    return {
        useLocale: () => locale.current,
        useTranslations: (ns: string) => (key: string) =>
            [ns, ...key.split(".")].reduce((o, k) => o?.[k], text(locale.current)) ?? key,
    };
});

import { getHomeProjects, getHomeSponsors, getArticlesBySlug, HOME_CASE_STUDIES, HOME_PICKED_ARTICLES } from "@/lib/homeContent";
import HomepageBlog from "@/app/[locale]/components/HomepageBlog";
import { websiteJsonLd } from "@/lib/seo/website";
import { generateMetadata } from "@/app/[locale]/page";
import OurServices from "@/app/[locale]/components/OurServices";
import ServiceCards from "@/app/[locale]/components/ServiceCards";
import HomepageServices from "@/app/[locale]/components/HomepageServices";

const FUTURE = new Date(Date.now() + 24 * 3600 * 1000);
const article = (slug: string, title: string, publishedAt = new Date("2026-12-01T00:00:00Z")) =>
    ({ data: { slug, title, titleEn: `${title} EN`, content: "مقدمة", contentEn: "intro", img: "/uploads/articles/x.webp", publishedAt } });

beforeEach(async () => {
    locale.current = "ar";
    mongo.project = makeModel({ defaults: { order: 0, types: [], links: [] } });
    mongo.sponser = makeModel();
    mongo.article = makeModel();
    await mongo.project.create({ data: { title: "أكاديمية لندن", titleEn: "London Academy", description: "منصة", descriptionEn: "Platform", img: "a.png", types: ["lms"], important: true, order: 2 } });
    await mongo.project.create({ data: { title: "نايل مول", titleEn: "Nile Mall", description: "متجر", descriptionEn: "Store", img: "b.png", types: ["ecommerce"], important: true, order: 1 } });
    await mongo.project.create({ data: { title: "متجر صغير", titleEn: "Small shop", description: "متجر", descriptionEn: "Store", img: "c.png", types: ["ecommerce"], important: false, order: 3 } });
});

describe("home projects and clients come from the server", () => {
    it("lists every project in order, in the page's language", async () => {
        expect((await getHomeProjects("ar")).map((p) => p.title)).toEqual(["نايل مول", "أكاديمية لندن", "متجر صغير"]);
        expect((await getHomeProjects("en")).map((p) => p.title)).toEqual(["Nile Mall", "London Academy", "Small shop"]);
    });

    it("keeps only the important projects of a type for the platforms grid", async () => {
        expect((await getHomeProjects("en", { type: "ecommerce", important: true })).map((p) => p.title)).toEqual(["Nile Mall"]);
    });

    it("hides a section instead of breaking the page when the DB fails", async () => {
        mongo.project.findMany = async () => { throw new Error("Atlas down"); };
        mongo.sponser.findMany = async () => { throw new Error("Atlas down"); };
        expect(await getHomeProjects("ar")).toEqual([]);
        expect(await getHomeSponsors()).toEqual([]);
    });
});

describe("home articles are picked, not just the newest", () => {
    it("keeps the picked order and skips one that is not published yet", async () => {
        await mongo.article.create(article("b", "ب"));
        await mongo.article.create(article("a", "أ"));
        await mongo.article.create(article("soon", "مجدول", FUTURE));
        expect((await getArticlesBySlug(["a", "soon", "b"])).map((a) => a.slug)).toEqual(["a", "b"]);
    });

    it("tops up with the latest articles, never a case study", async () => {
        await mongo.article.create(article("picked", "مختار"));
        await mongo.article.create(article(HOME_CASE_STUDIES[0], "دراسة حالة", new Date("2026-12-10T00:00:00Z")));
        await mongo.article.create(article("newest", "أحدث", new Date("2026-12-09T00:00:00Z")));
        await mongo.article.create(article("older", "أقدم", new Date("2026-11-01T00:00:00Z")));
        expect((await getArticlesBySlug(["picked", "missing"], 3)).map((a) => a.slug)).toEqual(["picked", "newest", "older"]);
    });

    it("renders the case studies as links and the picked guides as cards", async () => {
        for (const slug of HOME_CASE_STUDIES) await mongo.article.create(article(slug, `دراسة ${slug}`));
        for (const slug of HOME_PICKED_ARTICLES) await mongo.article.create(article(slug, `دليل ${slug}`));
        const html = renderToStaticMarkup(await HomepageBlog());
        expect(html).toContain("دراسات حالة من مشروعاتنا");
        for (const slug of HOME_CASE_STUDIES) expect(html).toContain(`href="/ar/blog/${slug}"`);
        for (const slug of HOME_PICKED_ARTICLES) expect(html).toContain(`دليل ${slug}`);
    });
});

describe("home SEO head", () => {
    it("names the priority services in the Arabic title, with no template suffix", async () => {
        const meta = await generateMetadata({ params: { locale: "ar" } });
        expect(meta.title).toEqual({ absolute: "تطوير منصات Moodle والمتاجر الإلكترونية في مصر والخليج | N.I.T" });
    });

    it("declares the site's name and the names people search it by", () => {
        const ld = websiteJsonLd("ar");
        expect(ld["@type"]).toBe("WebSite");
        expect(ld.name).toBe("N.I.T");
        expect(ld.alternateName).toContain("الشركة الوطنية لهندسة البرمجيات");
        expect(ld.url).toBe("https://www.nitg-eg.com/");
    });
});

// H7 (2026-12-12): the three service sections at the top of the home page said the
// same thing twice — two H2s with one meaning, the H3s «منصات Moodle التعليمية» /
// «تطبيقات التجارة الإلكترونية» twice, and the blog link styled as a service H3.
describe("home service sections: no repeated headings", () => {
    const headings = (html: string) =>
        Array.from(html.matchAll(/<(h[23])[^>]*>([\s\S]*?)<\/\1>/g)).map((m) => `${m[1]} ${m[2].replace(/<[^>]+>/g, "").trim()}`);

    it.each(["ar", "en"])("%s: every H2/H3 of the three sections is said once", async (l) => {
        locale.current = l;
        const html =
            renderToStaticMarkup(<OurServices />) +
            renderToStaticMarkup(await ServiceCards()) +
            renderToStaticMarkup(await HomepageServices());
        const list = headings(html);
        expect(new Set(list).size).toBe(list.length);
        expect(list.filter((h) => h.startsWith("h2"))).toHaveLength(3);
    });

    it("the short services list is text and the blog card is a link, not headings", async () => {
        locale.current = "ar";
        expect(renderToStaticMarkup(<OurServices />)).not.toMatch(/<h3/);
        const cards = renderToStaticMarkup(await ServiceCards());
        expect(headings(cards)).not.toContain("h3 مدونة ومحتوى لجذب العملاء");
        expect(cards).toContain("مدونة ومحتوى لجذب العملاء");
        expect(cards).toContain('href="/ar/blog"');
    });

    it("the specializations section has its own H2", async () => {
        locale.current = "ar";
        expect(headings(renderToStaticMarkup(await HomepageServices()))).toContain("h2 تخصصنا: منصات Moodle والمتاجر الإلكترونية");
        locale.current = "en";
        expect(headings(renderToStaticMarkup(await HomepageServices()))).toContain("h2 Our Focus: Moodle LMS &amp; eCommerce Stores");
    });
});
