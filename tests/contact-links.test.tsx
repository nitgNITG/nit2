// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (k: string) => k, useLocale: () => "ar" }));
vi.mock("@/app/[locale]/components/ContactForm", () => ({ default: () => null }));
import Contact from "@/app/[locale]/components/Contact";
import { leadTypeForHref } from "@/lib/leadTracking";

// The contact block showed both numbers as plain text (twice) — not callable, not tappable
// on mobile, and invisible to lead tracking (which counts tel: / wa.me clicks). All three
// items also shared key 1 (React duplicate-key warning), and the labels were h6 → h5
// (Lighthouse "heading order").

describe("contact block", () => {
    it("every number is a call or WhatsApp link that lead tracking counts", () => {
        const { container } = render(<Contact />);
        const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href")!);
        expect(hrefs).toEqual(expect.arrayContaining(["tel:+201091568240", "tel:+201149830855", "https://wa.me/201091568240", "https://wa.me/201149830855"]));
        for (const h of hrefs.filter((h) => /^tel:|wa\.me/.test(h))) expect(leadTypeForHref(h), h).not.toBeNull();
    });

    it("has no h5/h6 out of order and no duplicate keys", () => {
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        const { container } = render(<Contact />);
        expect(container.querySelectorAll("h5, h6")).toHaveLength(0);
        expect(err.mock.calls.some((c) => String(c[0]).includes("same key"))).toBe(false);
        err.mockRestore();
    });
});
