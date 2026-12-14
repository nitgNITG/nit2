// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RelatedGuides, { RELATED_GUIDES } from "@/app/[locale]/components/RelatedGuides";

// Internal links (handoff §B/§6 Phase 4): the two money pages linked to none of the
// buying guides, and the 4 articles published 2026-11-30 had no internal links in.
// Each service page lists its guides, in the page's language, as crawlable <a href>.

describe.each(["moodle", "ecommerce", "mobile"] as const)("Related guides — %s", (service) => {
    it.each(["ar", "en"] as const)("renders its crawlable links in %s, to /<locale>/blog/<encoded slug>", (locale) => {
        const { container } = render(<RelatedGuides service={service} locale={locale} />);
        const links = Array.from(container.querySelectorAll("a"));
        expect(links).toHaveLength(RELATED_GUIDES[service].length);
        links.forEach((a, i) => {
            const g = RELATED_GUIDES[service][i];
            expect(a.getAttribute("href")).toBe(`/${locale}/blog/${encodeURIComponent(g.slug)}`);
            expect(a.textContent).toContain(locale === "ar" ? g.ar : g.en);
        });
        expect(container.querySelector("h2")?.textContent).toMatch(locale === "ar" ? /[؀-ۿ]/ : /Guides/);
    });
});

describe("service pages", () => {
    it.each([["moodle-lms", "moodle"], ["ecommerce-app", "ecommerce"], ["android-app", "mobile"], ["ios-app", "mobile"]])("our-services/%s includes its related guides", async (dir, service) => {
        const { readFileSync } = await import("node:fs");
        const src = readFileSync(`app/[locale]/our-services/${dir}/page.tsx`, "utf8");
        expect(src).toContain(`<RelatedGuides service="${service}" locale={locale} />`);
    });
});

// Search Console 2026-12-14: these articles were "discovered, not indexed" with no page
// linking to them. Every one now has a link from a service page.
describe("articles Google had found but not indexed", () => {
    it.each([
        ["moodle", "استضافة-moodle-وتحديثاته-كيف-تختار-الإصدار-وتخطط-للأداء"],
        ["moodle", "تكلفة-تشغيل-منصة-تعليمية-بالبث-المباشر-السيرفرات-والفيديو-وأجور-المحاضرين"],
        ["moodle", "منصة-تدريب-مهني-أونلاين-في-مصر-المجالات-الأنسب-وكيف-تطلق-أكاديميتك"],
        ["ecommerce", "الاشتراكات-والدفع-المتكرر-في-مصر-كيف-تبني-نموذج-اشتراك-شهري-لموقعك-أو-تطبيقك"],
        ["mobile", "تطبيق-قرآن-كريم-يعمل-بدون-إنترنت-المميزات-وما-الذي-يحدد-تكلفة-تطويره"],
    ] as const)("%s links to %s", (service, slug) => {
        expect(RELATED_GUIDES[service].map((g) => g.slug)).toContain(slug);
    });
});

describe("middleware hreflang", () => {
    it("does not add its own Link alternates (they named the old id URL on redirects)", async () => {
        const { readFileSync } = await import("node:fs");
        expect(readFileSync("middleware.ts", "utf8")).toMatch(/alternateLinks:\s*false/);
    });
});
