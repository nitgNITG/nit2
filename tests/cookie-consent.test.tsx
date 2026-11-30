// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Decision 2026-11-30: a cookie consent banner for UK / EU visitors. GA4 starts
// "denied" there (Consent Mode v2); without a way to say yes, UK/EEA visits were
// cookieless pings only — and the UK is a target market. The site has no CDN country
// header (nginx direct), so the banner keys off the browser time zone (Europe/*, plus
// the Atlantic EEA islands); a few extra Europeans seeing it is harmless.

let pathname = "/en";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
import CookieConsent from "@/app/[locale]/components/CookieConsent";
import { CONSENT_KEY, needsConsentBanner } from "@/lib/cookieConsent";
import { gaBootstrapScript } from "@/lib/seoIntegrations";

const tz = (zone: string) => vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone: zone } as Intl.ResolvedDateTimeFormatOptions);

beforeEach(() => { window.localStorage.clear(); pathname = "/en"; (window as unknown as { gtag?: unknown }).gtag = undefined; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("who sees it", () => {
    it.each([["Europe/London", true], ["Europe/Paris", true], ["Europe/Dublin", true], ["Atlantic/Canary", true], ["Atlantic/Reykjavik", true],
             ["Africa/Cairo", false], ["Asia/Riyadh", false], ["Asia/Dubai", false], ["America/Toronto", false], ["", false]])(
        "%s → %s", (zone, show) => expect(needsConsentBanner(zone)).toBe(show));
});

describe("banner", () => {
    it("shows to a UK visitor with no choice yet, with equal Accept / Reject and a privacy link", () => {
        tz("Europe/London");
        render(<CookieConsent />);
        expect(screen.getByRole("button", { name: /accept/i })).toBeTruthy();
        expect(screen.getByRole("button", { name: /reject/i })).toBeTruthy();
        expect(screen.getByRole("link", { name: /privacy/i }).getAttribute("href")).toBe("/en/privacy-policy");
    });

    it("is not shown in Egypt / the Gulf, nor on signed-in pages", () => {
        tz("Africa/Cairo");
        const { container, unmount } = render(<CookieConsent />);
        expect(container.textContent).toBe("");
        unmount();
        tz("Europe/London"); pathname = "/en/dashboard/contacts";
        expect(render(<CookieConsent />).container.textContent).toBe("");
    });

    it("Accept grants analytics storage only, remembers it and hides", () => {
        tz("Europe/Berlin");
        const gtag = vi.fn(); (window as unknown as { gtag: unknown }).gtag = gtag;
        render(<CookieConsent />);
        fireEvent.click(screen.getByRole("button", { name: /accept/i }));
        expect(gtag).toHaveBeenCalledWith("consent", "update", { analytics_storage: "granted" });
        expect(window.localStorage.getItem(CONSENT_KEY)).toContain("granted");
        expect(screen.queryByRole("button", { name: /accept/i })).toBeNull();
    });

    it("Reject keeps analytics denied, remembers it, and the footer link reopens the banner", () => {
        tz("Europe/Madrid");
        const gtag = vi.fn(); (window as unknown as { gtag: unknown }).gtag = gtag;
        render(<CookieConsent />);
        fireEvent.click(screen.getByRole("button", { name: /reject/i }));
        expect(gtag).toHaveBeenCalledWith("consent", "update", { analytics_storage: "denied" });
        expect(window.localStorage.getItem(CONSENT_KEY)).toContain("denied");
        expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();
        act(() => { window.dispatchEvent(new Event("nit:cookie-settings")); });
        expect(screen.getByRole("button", { name: /accept/i })).toBeTruthy();
    });

    it("Arabic pages get Arabic text", () => {
        tz("Europe/London"); pathname = "/ar/contact";
        render(<CookieConsent />);
        expect(screen.getByRole("button", { name: "قبول" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "رفض" })).toBeTruthy();
    });
});

describe("GA4 bootstrap honours a stored choice", () => {
    const run = () => {
        (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
        new Function(gaBootstrapScript("G-TEST1234"))();
        return ((window as unknown as { dataLayer: IArguments[] }).dataLayer).map((a) => Array.from(a));
    };
    it("re-applies 'granted' right after the defaults on later visits", () => {
        window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "granted", at: 1 }));
        const dl = run();
        const iDefault = dl.findIndex((c) => c[0] === "consent" && c[1] === "default");
        const iUpdate = dl.findIndex((c) => c[0] === "consent" && c[1] === "update");
        expect(iUpdate).toBeGreaterThan(iDefault);
        expect(dl[iUpdate][2]).toEqual({ analytics_storage: "granted" });
    });
    it("adds nothing without a stored 'granted'", () => {
        expect(run().some((c) => c[1] === "update")).toBe(false);
    });
});
