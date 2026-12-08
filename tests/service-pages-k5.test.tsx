import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// ClickUp K5 (competitor study 2026-11-28): Gulf buyers search for "Arabic" / "Arabic RTL"
// and the agencies that rank say it in the title; ours didn't. The English titles of the two
// money pages now say it, within the ~60-char SERP limit once " | N.I.T Egypt" is added.
// Also: the English Moodle H1 read "Moodle LMS LMS Development & Customization".

const BRAND = " | N.I.T Egypt";
const title = async (dir: string, locale: string) =>
    String((await (await import(`@/app/[locale]/our-services/${dir}/layout`)).generateMetadata({ params: { locale } })).title);

describe("K5 — Arabic / RTL in the English service titles", () => {
    it.each(["moodle-lms", "ecommerce-app"])("%s: English title names Arabic and fits the SERP", async (dir) => {
        const t = await title(dir, "en");
        expect(t).toMatch(/Arabic/);
        expect((t + BRAND).length).toBeLessThanOrEqual(60);
    });

    it("eCommerce English title and description name the Gulf / RTL, not Egypt only", async () => {
        const m = await (await import("@/app/[locale]/our-services/ecommerce-app/layout")).generateMetadata({ params: { locale: "en" } });
        expect(String(m.title)).toMatch(/RTL/);
        expect(String(m.description)).toMatch(/Gulf/);
        expect(String(m.description).length).toBeLessThanOrEqual(165);
    });

    it("the English Moodle H1 doesn't repeat 'LMS'", () => {
        const src = readFileSync("app/[locale]/our-services/moodle-lms/components/MoodleHeader.tsx", "utf8");
        const h1 = src.slice(src.indexOf("<h1"), src.indexOf("</h1>"));
        const en = "Moodle LMS " + (h1.match(/: '([^']+)'\}/)?.[1] ?? "");
        expect(en).not.toMatch(/LMS LMS/);
    });
});
