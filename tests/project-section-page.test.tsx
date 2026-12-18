import { describe, it, expect, vi } from "vitest";

const { rows } = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("@/lib/publicReads", () => ({ publicPlatformLinks: async () => rows }));
vi.mock("@/app/[locale]/our-projects/page", () => ({ default: vi.fn(async () => "page") }));
vi.mock("next-intl/server", () => ({ unstable_setRequestLocale: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

import SectionPage, { generateMetadata } from "@/app/[locale]/our-projects/t/[type]/page";

const row = (img: string, types: string[]) => ({ id: img, img, types });

describe("a shared link to one projects section", () => {
    it("gets its own title, description and the section's first picture", async () => {
        rows.length = 0;
        rows.push(row("/local.png", ["games"]), row("https://res.cloudinary.com/x/games.png", ["games"]), row("https://res.cloudinary.com/x/shop.png", ["ecommerce"]));
        const m = await generateMetadata({ params: { locale: "ar", type: "games" } });
        expect(m.title).toContain("الألعاب");
        expect(m.openGraph?.url).toBe("https://www.nitg-eg.com/ar/our-projects?type=games");
        expect(JSON.stringify(m.openGraph?.images)).toContain("games.png");
        expect(m.alternates?.canonical).toBe("https://www.nitg-eg.com/ar/our-projects");
    });

    it("falls back to the site picture when the section has no hosted image", async () => {
        rows.length = 0;
        const m = await generateMetadata({ params: { locale: "en", type: "meetings" } });
        expect(m.title).toContain("Video Meetings");
        expect(JSON.stringify(m.openGraph?.images)).toContain("og-image.png");
    });

    it("an unknown section is a 404 and has no metadata of its own", async () => {
        expect(await generateMetadata({ params: { locale: "ar", type: "zzz" } })).toEqual({});
        expect(() => SectionPage({ params: { locale: "ar", type: "zzz" } })).toThrow("NEXT_NOT_FOUND");
    });
});
