// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { readAttribution, recordVisit } from "@/lib/attribution";

// Lead source (handoff §4 "lead source, campaign, landing page"): the contact form read
// document.referrer and the UTM params on the *contact page* — after one click inside the
// site the referrer is nitg-eg.com itself and the UTMs are gone, so every lead looked
// "internal". The landing touch is now recorded on the first page and sent with the lead.

const visit = (url: string, referrer = "", now = Date.UTC(2026, 10, 30)) => {
    const u = new URL(url);
    recordVisit({ location: { pathname: u.pathname, search: u.search, hostname: u.hostname }, referrer, storage: window.localStorage, now });
};

beforeEach(() => window.localStorage.clear());

describe("lead attribution", () => {
    it("keeps the landing page, search engine and UTMs while the visitor moves around the site", () => {
        visit("https://www.nitg-eg.com/ar/our-services/moodle-lms?utm_source=google&utm_medium=cpc&utm_campaign=moodle-ksa", "https://www.google.com/");
        visit("https://www.nitg-eg.com/ar/blog/x", "https://www.nitg-eg.com/ar/our-services/moodle-lms");
        visit("https://www.nitg-eg.com/ar/contact", "https://www.nitg-eg.com/ar/blog/x");
        expect(readAttribution(window.localStorage, Date.UTC(2026, 10, 30))).toMatchObject({
            landingPage: "/ar/our-services/moodle-lms", referrer: "www.google.com",
            utmSource: "google", utmMedium: "cpc", utmCampaign: "moodle-ksa",
        });
    });

    it("records a direct visit as 'direct', and treats nitg-eg.com / www as the same site", () => {
        visit("https://www.nitg-eg.com/en", "");
        visit("https://www.nitg-eg.com/en/contact", "https://nitg-eg.com/en");
        expect(readAttribution(window.localStorage, Date.UTC(2026, 10, 30))).toMatchObject({ landingPage: "/en", referrer: "direct" });
    });

    it("a later visit from outside (new campaign) replaces the earlier touch; an internal reload doesn't", () => {
        visit("https://www.nitg-eg.com/ar", "");
        visit("https://www.nitg-eg.com/ar/our-services/ecommerce-app?utm_source=linkedin", "https://www.linkedin.com/");
        visit("https://www.nitg-eg.com/ar/our-services/ecommerce-app", "https://www.nitg-eg.com/ar");
        expect(readAttribution(window.localStorage, Date.UTC(2026, 10, 30))).toMatchObject({ landingPage: "/ar/our-services/ecommerce-app", referrer: "www.linkedin.com", utmSource: "linkedin" });
    });

    it("expires after 30 days", () => {
        visit("https://www.nitg-eg.com/ar", "https://www.bing.com/");
        expect(readAttribution(window.localStorage, Date.UTC(2026, 10, 30) + 31 * 864e5)).toBeNull();
    });

    it("never records signed-in pages, and survives a blocked localStorage", () => {
        visit("https://www.nitg-eg.com/ar/dashboard/contacts", "https://www.google.com/");
        expect(readAttribution(window.localStorage, Date.UTC(2026, 10, 30))).toBeNull();
        const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } as unknown as Storage;
        expect(() => recordVisit({ location: { pathname: "/ar", search: "", hostname: "www.nitg-eg.com" }, referrer: "", storage: broken, now: 0 })).not.toThrow();
        expect(readAttribution(broken, 0)).toBeNull();
    });
});

import { render } from "@testing-library/react";
import LeadClickTracker from "@/app/[locale]/components/LeadClickTracker";
import { leadSourceFields } from "@/lib/attribution";

describe("wiring", () => {
    it("LeadClickTracker (mounted on every page) records the landing touch", () => {
        window.history.replaceState({}, "", "/en/our-services/moodle-lms?utm_source=newsletter");
        render(<LeadClickTracker />);
        expect(JSON.parse(window.localStorage.getItem("nit_attribution")!)).toMatchObject({ landingPage: "/en/our-services/moodle-lms", utmSource: "newsletter" });
    });

    it("the form sends the landing touch, with the submit page as sourcePage", () => {
        visit("https://www.nitg-eg.com/ar?utm_source=google&utm_campaign=brand", "https://www.google.com/");
        expect(leadSourceFields(window.localStorage, { pathname: "/ar/contact", search: "" }, "https://www.nitg-eg.com/ar", Date.UTC(2026, 10, 30)))
            .toEqual({ sourcePage: "/ar/contact", landingPage: "/ar", sourceRef: "www.google.com", utmSource: "google", utmMedium: undefined, utmCampaign: "brand" });
    });

    it("falls back to this page when nothing was recorded (storage blocked)", () => {
        expect(leadSourceFields(null, { pathname: "/ar/contact", search: "?utm_source=x" }, "")).toMatchObject({ landingPage: "/ar/contact", sourceRef: "direct", utmSource: "x" });
    });
});
