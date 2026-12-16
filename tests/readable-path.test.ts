import { describe, it, expect } from "vitest";
import { MAX_PAGE_PATH, clipPath, readablePath } from "@/lib/readablePath";
import { buildPageViewPayload } from "@/lib/pageViewTracking";
import { buildPageViewRow } from "@/lib/pageViews";

const arabic = `/ar/blog/${encodeURI("مقال-طويل-عن-المتاجر-الإلكترونية-".repeat(4))}`;

describe("readablePath", () => {
    it("decodes a whole address", () => {
        expect(readablePath("/ar/blog/%D9%85%D9%82%D8%A7%D9%84")).toBe("/ar/blog/مقال");
    });

    it("never throws, wherever the address was cut", () => {
        for (let n = 9; n <= arabic.length; n++) expect(() => readablePath(arabic.slice(0, n))).not.toThrow();
        expect(readablePath(arabic.slice(0, 300))).toMatch(/^\/ar\/blog\/مقال/);
        expect(readablePath("/ar/blog/%D9%85%D9")).toBe("/ar/blog/م…");
    });

    it("leaves an address that is broken in the middle as it is", () => {
        expect(readablePath("/a/%ZZ/b")).toBe("/a/%ZZ/b");
    });
});

describe("long Arabic addresses", () => {
    const view = (pathname: string) =>
        buildPageViewPayload({ location: { pathname, search: "", hostname: "www.nitg-eg.com" }, referrer: "", sid: "abcdefgh12345678", entry: false })!;

    it("are stored whole, not cut at 300 characters", () => {
        expect(arabic.length).toBeGreaterThan(300);
        expect(view(arabic).page).toBe(arabic);
        expect(buildPageViewRow(view(arabic), { get: () => null })?.page).toBe(arabic);
    });

    it("past the limit are cut between escapes, and still accepted", () => {
        const huge = `/ar/${"%D8%A7".repeat(300)}`;
        const page = view(huge).page;
        expect(page.length).toBeLessThanOrEqual(MAX_PAGE_PATH);
        expect(page).not.toMatch(/%[0-9A-F]?$/);
        expect(clipPath("/a%D8", 4)).toBe("/a");
        expect(buildPageViewRow(view(huge), { get: () => null })).not.toBeNull();
    });
});
