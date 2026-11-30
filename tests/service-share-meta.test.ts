import { describe, expect, it } from "vitest";

// Bug (ClickUp): sharing an Arabic service page on WhatsApp / LinkedIn / X showed an
// English title and description — og:/twitter: tags were fixed English strings on all
// 11 service layouts (live check 2026-11-30). Arabic pages must share Arabic text;
// English pages keep their English share copy.

const SERVICES = [
    "ai-educational-platforms", "android-app", "delivery-app", "ecommerce-app", "educational-platforms",
    "ios-app", "loyalty-app", "moodle-lms", "restaurant-app", "school-management", "website-design",
] as const;

const ARABIC = /[؀-ۿ]/;
const text = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "absolute" in v ? String((v as { absolute: string }).absolute) : "");

describe.each(SERVICES)("share preview — /our-services/%s", (slug) => {
    const load = async (locale: "ar" | "en") => {
        const mod = await import(`@/app/[locale]/our-services/${slug}/layout`);
        return mod.generateMetadata({ params: { locale } });
    };

    it("Arabic page shares an Arabic title and description", async () => {
        const m = await load("ar");
        expect(text(m.openGraph?.title)).toMatch(ARABIC);
        expect(text(m.openGraph?.description)).toMatch(ARABIC);
        if (m.twitter?.title) expect(text(m.twitter.title)).toMatch(ARABIC);
        if (m.twitter?.description) expect(text(m.twitter.description)).toMatch(ARABIC);
    });

    it("English page shares English text", async () => {
        const m = await load("en");
        expect(text(m.openGraph?.title)).not.toMatch(ARABIC);
        expect(text(m.openGraph?.description)).not.toMatch(ARABIC);
        expect(text(m.openGraph?.title)).toContain("N.I.T Egypt");
    });
});
