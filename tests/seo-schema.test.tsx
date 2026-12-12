import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({ getMessages: async () => ({}), unstable_setRequestLocale: () => {} }));
vi.mock("next-intl", () => ({ NextIntlClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("next/font/google", () => ({ Cairo: () => ({ className: "cairo" }) }));
vi.mock("@/app/[locale]/components/SocialMedia", () => ({ default: () => null }));

import LocaleLayout from "@/app/[locale]/layout";

/** JSON-LD blocks a crawler that doesn't run JavaScript would read from the HTML. */
const jsonLd = (html: string) =>
    Array.from(html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g), (m) => JSON.parse(m[1]));

describe("site-wide SEO tags in the server HTML", () => {
    it("ships the Organization and LocalBusiness schema in the HTML itself", async () => {
        const html = renderToStaticMarkup(await LocaleLayout({ children: <main />, params: { locale: "ar" } }));
        const types = jsonLd(html).map((j) => j["@type"]);
        expect(types).toEqual(expect.arrayContaining(["Organization", "LocalBusiness"]));
        expect(jsonLd(html).find((j) => j["@type"] === "Organization").email).toBe("info@nitg-eg.com");
    });

    it("links the company's live LinkedIn page and the Sat–Wed working week in the schema", async () => {
        const html = renderToStaticMarkup(await LocaleLayout({ children: <main />, params: { locale: "en" } }));
        const blocks = jsonLd(html);
        const live = "https://www.linkedin.com/company/the-national-company-for-sw-engineering-and-information-technology---nit/";
        for (const type of ["Organization", "LocalBusiness"]) {
            const sameAs: string[] = blocks.find((j) => j["@type"] === type).sameAs;
            expect(sameAs).toContain(live);
            // linkedin.com/company/nitgEgypt doesn't exist ("This LinkedIn Page isn't available").
            expect(sameAs.filter((u) => u.includes("linkedin.com"))).toEqual([live]);
        }
        expect(blocks.find((j) => j["@type"] === "LocalBusiness").openingHours).toBe("Sa,Su,Mo,Tu,We 09:00-18:00");
    });

    it("adds no site-wide hreflang — each page declares its own alternates", async () => {
        const html = renderToStaticMarkup(await LocaleLayout({ children: <main />, params: { locale: "en" } }));
        expect(html).not.toMatch(/hreflang/i);
    });
});
