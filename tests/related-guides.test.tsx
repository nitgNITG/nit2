// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RelatedGuides, { RELATED_GUIDES } from "@/app/[locale]/components/RelatedGuides";

// Internal links (handoff §B/§6 Phase 4): the two money pages linked to none of the
// buying guides, and the 4 articles published 2026-11-30 had no internal links in.
// Each service page lists its guides, in the page's language, as crawlable <a href>.

describe.each(["moodle", "ecommerce"] as const)("Related guides — %s", (service) => {
    it.each(["ar", "en"] as const)("renders 4 crawlable links in %s, to /<locale>/blog/<encoded slug>", (locale) => {
        const { container } = render(<RelatedGuides service={service} locale={locale} />);
        const links = Array.from(container.querySelectorAll("a"));
        expect(links).toHaveLength(4);
        links.forEach((a, i) => {
            const g = RELATED_GUIDES[service][i];
            expect(a.getAttribute("href")).toBe(`/${locale}/blog/${encodeURIComponent(g.slug)}`);
            expect(a.textContent).toContain(locale === "ar" ? g.ar : g.en);
        });
        expect(container.querySelector("h2")?.textContent).toMatch(locale === "ar" ? /[؀-ۿ]/ : /Guides/);
    });
});

describe("service pages", () => {
    it.each([["moodle-lms", "moodle"], ["ecommerce-app", "ecommerce"]])("our-services/%s includes its related guides", async (dir, service) => {
        const { readFileSync } = await import("node:fs");
        const src = readFileSync(`app/[locale]/our-services/${dir}/page.tsx`, "utf8");
        expect(src).toContain(`<RelatedGuides service="${service}" locale={locale} />`);
    });
});
