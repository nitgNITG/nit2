import { describe, expect, it } from "vitest";
import { generateMetadata } from "@/app/[locale]/videos/layout";

// GSC 2026-11-28: /ar/videos took ~40% of all clicks (258) from the unrelated search
// "مدونة معرض التقنية" — matching "معرض الفيديوهات" in its title. Decision 2026-11-30:
// change it. The Arabic title/share text describe what the page shows (project and app
// videos) without "معرض", so the data reflects real interest.

describe("/ar/videos title", () => {
    it("no longer uses «معرض» anywhere in the title or share text", async () => {
        const m = await generateMetadata({ params: { locale: "ar" } });
        for (const v of [m.title, m.openGraph?.title, m.twitter?.title, m.description]) expect(String(v)).not.toContain("معرض");
    });

    it("still names the projects / Moodle / apps in Arabic", async () => {
        const t = String((await generateMetadata({ params: { locale: "ar" } })).title);
        expect(t).toMatch(/فيديو/);
        expect(t).toMatch(/Moodle|مشاريع|تطبيقات/);
    });
});
