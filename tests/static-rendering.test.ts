import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// ClickUp P2. Every public page used to render per request (ƒ): next-intl 3 reads the
// locale from the request unless it is set explicitly, which opts the whole page out of
// static rendering. Lighthouse: first visit to /ar scored 35 (LCP 8.4 s). Public pages
// must set the locale and opt into hourly ISR; signed-in / per-request pages are exempt.

const EXEMPT = /dashboard|our-projects\/document|account|payment|build-product|pricing|forgot-password|verify-email|\/blog\/page\.tsx$/;
const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
        const p = path.join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : f === "page.tsx" ? [p] : [];
    });
const pages = walk("app/[locale]").filter((p) => !EXEMPT.test(p));

describe("public pages render statically (ISR)", () => {
    it("finds the public pages", () => {
        expect(pages.length).toBeGreaterThanOrEqual(19);
    });

    it.each(pages)("%s sets the request locale and an hourly revalidate", (p) => {
        const src = readFileSync(p, "utf8");
        expect(src).toMatch(/unstable_setRequestLocale\((params\.)?locale\)/);
        expect(src).toMatch(/export const revalidate = \d+/);
    });

    it("?type=<section> on the projects page is rewritten to the kept our-projects/t/[type] (its own preview, still ISR)", async () => {
        for (const p of ["app/[locale]/our-projects/page.tsx", "app/[locale]/our-projects/t/[type]/page.tsx"]) {
            expect(readFileSync(p, "utf8")).not.toMatch(/\{\s*searchParams|searchParams[?.]|useSearchParams/);
        }
        expect(readFileSync("app/[locale]/our-projects/t/[type]/page.tsx", "utf8")).toMatch(/export function generateStaticParams\(\) \{\s*return \[\]/);
        const cfg = (await import("../next.config.mjs")) as unknown as {
            PROJECT_SECTION_REWRITE: { source: string; has: { value: string }[]; destination: string };
            default: { rewrites: () => Promise<{ beforeFiles: unknown[] }> };
        };
        const r = cfg.PROJECT_SECTION_REWRITE;
        expect(r).toMatchObject({ source: "/:locale(ar|en)/our-projects", destination: "/:locale/our-projects/t/:type" });
        expect((await cfg.default.rewrites()).beforeFiles).toContain(r);
        // Exactly the sections that have their own preview copy.
        const { SECTION_TYPES } = await import("@/lib/projectSections");
        const re = new RegExp(`^${r.has[0].value}$`);
        for (const t of SECTION_TYPES) expect(re.test(t)).toBe(true);
        for (const bad of ["", "3d", "ecommerce2", "../x"]) expect(re.test(bad)).toBe(false);
    });

    it("the locale layout sets the locale and lists both locales for static generation", () => {
        const src = readFileSync("app/[locale]/layout.tsx", "utf8");
        expect(src).toContain("unstable_setRequestLocale(locale)");
        expect(src).toMatch(/generateStaticParams[\s\S]*locale: "ar"[\s\S]*locale: "en"/);
    });
});
