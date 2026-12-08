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

    it("adds no site-wide hreflang — each page declares its own alternates", async () => {
        const html = renderToStaticMarkup(await LocaleLayout({ children: <main />, params: { locale: "en" } }));
        expect(html).not.toMatch(/hreflang/i);
    });
});
