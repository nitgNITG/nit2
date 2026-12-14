import { describe, expect, it } from "vitest";
import { buildPageViewPayload, newSid, optedOut } from "@/lib/pageViewTracking";

const loc = (pathname: string, search = "", hostname = "www.nitg-eg.com") => ({ pathname, search, hostname });

describe("buildPageViewPayload", () => {
    it("an entry view carries the external referrer host and UTMs", () => {
        expect(buildPageViewPayload({ location: loc("/en/blog/x", "?utm_source=linkedin&utm_medium=social&utm_campaign=dec"), referrer: "https://l.facebook.com/l.php?u=1", sid: "s".repeat(16), entry: true }))
            .toEqual({ page: "/en/blog/x", locale: "en", entry: true, sid: "s".repeat(16), referrerHost: "l.facebook.com", utmSource: "linkedin", utmMedium: "social", utmCampaign: "dec" });
    });
    it("a later view carries no referrer or UTMs", () => {
        const p = buildPageViewPayload({ location: loc("/ar/contact", "?utm_source=x"), referrer: "https://www.google.com/", sid: "s".repeat(16), entry: false });
        expect(p).toEqual({ page: "/ar/contact", locale: "ar", entry: false, sid: "s".repeat(16) });
    });
    it("our own site is not a referrer", () => {
        expect(buildPageViewPayload({ location: loc("/ar"), referrer: "https://nitg-eg.com/en", sid: "s".repeat(16), entry: true })).not.toHaveProperty("referrerHost");
    });
    it.each(["/ar/dashboard/contacts", "/en/account", "/ar/payment/success", "/dashboard"])("%s is never counted", (p) => {
        expect(buildPageViewPayload({ location: loc(p), referrer: "", sid: "s".repeat(16), entry: true })).toBeNull();
    });
});

describe("session id and opt-out", () => {
    it("is 16 random base-36 characters", () => {
        expect(newSid()).toMatch(/^[a-z0-9]{16}$/);
        expect(newSid()).not.toBe(newSid());
    });
    it("honours Do Not Track and Global Privacy Control", () => {
        expect(optedOut({ doNotTrack: "1" })).toBe(true);
        expect(optedOut({ globalPrivacyControl: true })).toBe(true);
        expect(optedOut({ doNotTrack: "0" })).toBe(false);
        expect(optedOut({})).toBe(false);
    });
});
