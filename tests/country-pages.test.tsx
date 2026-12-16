// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CountrySections from "@/app/[locale]/components/CountrySections";
import SaudiContent from "@/app/[locale]/our-services/ecommerce-app/saudi-arabia/SaudiContent";
import { generateMetadata } from "@/app/[locale]/our-services/ecommerce-app/saudi-arabia/layout";
import { COUNTRY_SECTIONS, KSA_PAGE, KSA_PAGE_PATH } from "@/lib/countryContent";
import { FAQS } from "@/lib/faqData";

vi.mock("@/prisma/client", () => ({ default: { article: { findMany: vi.fn(async () => []) } } }));

// ClickUp K4 (2026-12-16): Saudi e-commerce page + Saudi/UAE sections, without prices.
const MONEY = /\d[\d,.]*\s*(?:ألف|مليون)?\s*(?:\$|USD|EGP|SAR|AED|جنيه|ريال|دولار|درهم)|(?:\$|USD|EGP|SAR|AED)\s*\d|(?:starts?|starting) from|تبدأ من|يبدأ من/i;
const ALL_TEXT = JSON.stringify([COUNTRY_SECTIONS, KSA_PAGE, FAQS.ecommerceKsa]);
const read = (p: string) => readFileSync(p, "utf8");

describe("country content", () => {
    it("quotes no price", () => {
        expect(ALL_TEXT).not.toMatch(MONEY);
    });

    it("cites only the Saudi project that can still be checked (Buzz left the App Store)", () => {
        expect(ALL_TEXT).not.toMatch(/Buzz|باز /);
        expect(ALL_TEXT).toContain("PayPoins");
        expect(ALL_TEXT).not.toContain("PayPoints");
    });

    it("claims no accreditation", () => {
        expect(ALL_TEXT).not.toMatch(/(ZATCA|NELC)[- ]certified|معتمدون من|معتمدة لدى/i);
        expect(COUNTRY_SECTIONS.moodle[0].note?.en).toContain("not an accredited body");
    });
});

describe.each(["moodle", "ecommerce"] as const)("%s service page country sections", (service) => {
    it.each(["ar", "en"])("renders #saudi-arabia and #uae in %s with that language's text", (locale) => {
        const { container } = render(<CountrySections service={service} locale={locale} />);
        expect(Array.from(container.querySelectorAll("section")).map((s) => s.id)).toEqual(["saudi-arabia", "uae"]);
        container.querySelectorAll("h2").forEach((h) => expect(/[؀-ۿ]/.test(h.textContent ?? "")).toBe(locale === "ar"));
    });

    it("is on the page, and the Gulf card links to both anchors", () => {
        const dir = service === "moodle" ? "moodle-lms" : "ecommerce-app";
        const comp = service === "moodle" ? "MoodleMarkets" : "EcommerceMarkets";
        expect(read(`app/[locale]/our-services/${dir}/page.tsx`)).toContain(`<CountrySections service="${service}" locale={locale} />`);
        const markets = read(`app/[locale]/our-services/${dir}/components/${comp}.tsx`);
        expect(markets).toContain("href='#saudi-arabia'");
        expect(markets).toContain("href='#uae'");
    });
});

describe("Saudi e-commerce page", () => {
    it.each(["ar", "en"])("links to it from the %s eCommerce section", (locale) => {
        const { container } = render(<CountrySections service="ecommerce" locale={locale} />);
        expect(container.querySelector(`a[href="/${locale}${KSA_PAGE_PATH}"]`)).not.toBeNull();
    });

    it.each(["ar", "en"])("renders its %s content with encoded article links and safe outside links", (locale) => {
        const { container } = render(<SaudiContent locale={locale} />);
        expect(container.querySelector(`a[href="/${locale}/blog/case-study-paypoins-loyalty-platform"]`)).not.toBeNull();
        expect(container.querySelector(`a[href="/${locale}/contact"]`)).not.toBeNull();
        container.querySelectorAll('a[href^="http"]').forEach((a) => expect(a.getAttribute("rel")).toContain("noopener"));
    });

    it.each(["ar", "en"] as const)("has its own %s title, description and canonical", async (locale) => {
        const m = await generateMetadata({ params: { locale } });
        expect(/[؀-ۿ]/.test(String(m.title))).toBe(locale === "ar");
        expect(String(m.description).length).toBeLessThanOrEqual(165);
        expect(m.alternates?.canonical).toBe(`https://www.nitg-eg.com/${locale}${KSA_PAGE_PATH}`);
        expect(m.openGraph?.title).toContain("N.I.T Egypt");
    });

    it("has the same questions in both languages", () => {
        expect(FAQS.ecommerceKsa.ar).toHaveLength(FAQS.ecommerceKsa.en.length);
    });

    it("is in the sitemap in both languages and in llms.txt", async () => {
        const { default: sitemap } = await import("@/app/sitemap");
        const urls = (await sitemap()).map((e) => e.url);
        for (const l of ["ar", "en"]) expect(urls).toContain(`https://www.nitg-eg.com/${l}${KSA_PAGE_PATH}`);
        expect(read("app/llms.txt/route.ts")).toContain(KSA_PAGE_PATH);
    });
});

// Decision 2026-12-16: Buzz is off the site — its apps left the App Store.
describe("Buzz is not named by the site's code or project data", () => {
    it.each(["lib/servicesData.ts", "scripts/data/promos.json", "lib/faqData.ts", "public/languages/ar.json", "public/languages/en.json"])("%s", (file) => {
        expect(read(file)).not.toMatch(/Buzz|(?<![\u0621-\u064A])باز(?![\u0621-\u064A])/);
    });
});
