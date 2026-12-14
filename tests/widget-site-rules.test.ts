import { describe, it, expect } from "vitest";
import {
    cairoInputToUtc, denyReason, domainsCover, normalizeDomain, normalizeHost, siteStatus, utcToCairoInput,
} from "@/lib/widgetSiteRules";

describe("normalizeHost", () => {
    it("reduces an Origin, URL or host to a bare lowercase host", () => {
        expect(normalizeHost("https://WWW.Example.com:8443/path?x=1")).toBe("example.com");
        expect(normalizeHost("http://localhost:3000")).toBe("localhost");
        expect(normalizeHost("example.com.")).toBe("example.com");
    });
    it("gives '' for nothing usable", () => {
        expect(normalizeHost("")).toBe("");
        expect(normalizeHost("null")).toBe("");
    });
});

describe("normalizeDomain", () => {
    it("accepts hosts, wildcards and localhost, and cleans what an admin pastes", () => {
        expect(normalizeDomain("https://www.Example.com/")).toBe("example.com");
        expect(normalizeDomain("*.Example.com")).toBe("*.example.com");
        expect(normalizeDomain("localhost")).toBe("localhost");
    });
    it("refuses things that are not a host name", () => {
        for (const bad of ["", "not a host", "*.", "*.localhost", "example", "-a.com", "a..com", "exa_mple.com"]) {
            expect(normalizeDomain(bad), bad).toBeNull();
        }
    });
});

describe("domainsCover", () => {
    it("example.com covers itself and www, nothing else", () => {
        const d = ["example.com"];
        expect(domainsCover(d, "example.com")).toBe(true);
        expect(domainsCover(d, "www.example.com")).toBe(true);
        expect(domainsCover(d, "EXAMPLE.com:8080")).toBe(true);
        expect(domainsCover(d, "shop.example.com")).toBe(false);
    });
    it("does not let a look-alike host through", () => {
        const d = ["example.com"];
        expect(domainsCover(d, "evil-example.com")).toBe(false);
        expect(domainsCover(d, "example.com.evil.io")).toBe(false);
        expect(domainsCover(d, "notexample.com")).toBe(false);
    });
    it("*.example.com covers subdomains but not the apex", () => {
        const d = ["*.example.com"];
        expect(domainsCover(d, "shop.example.com")).toBe(true);
        expect(domainsCover(d, "www.shop.example.com")).toBe(true);
        expect(domainsCover(d, "www.example.com")).toBe(true);
        expect(domainsCover(d, "example.com")).toBe(false);
        expect(domainsCover(d, "evil-example.com")).toBe(false);
    });
    it("localhost only when listed", () => {
        expect(domainsCover(["example.com"], "localhost")).toBe(false);
        expect(domainsCover(["localhost"], "localhost")).toBe(true);
    });
    it("ignores a malformed domains value and an empty host", () => {
        expect(domainsCover(null, "example.com")).toBe(false);
        expect(domainsCover({ a: 1 }, "example.com")).toBe(false);
        expect(domainsCover([1, null], "example.com")).toBe(false);
        expect(domainsCover(["example.com"], "")).toBe(false);
    });
});

describe("denyReason / siteStatus", () => {
    const site = { active: true, startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-20T00:00:00Z" };
    it("runs only between start and end", () => {
        expect(denyReason(site, new Date("2026-12-09T23:59:59Z"))).toBe("not_started");
        expect(denyReason(site, new Date("2026-12-10T00:00:00Z"))).toBeNull();
        expect(denyReason(site, new Date("2026-12-19T23:59:59Z"))).toBeNull();
        expect(denyReason(site, new Date("2026-12-20T00:00:00Z"))).toBe("expired");
    });
    it("has no end when endsAt is null", () => {
        expect(denyReason({ ...site, endsAt: null }, new Date("2040-01-01T00:00:00Z"))).toBeNull();
    });
    it("a switched-off row is disabled whatever its dates say", () => {
        expect(denyReason({ ...site, active: false }, new Date("2026-12-15T00:00:00Z"))).toBe("disabled");
        expect(siteStatus({ ...site, active: false }, new Date("2026-12-15T00:00:00Z"))).toBe("disabled");
        expect(siteStatus({ ...site, active: false }, new Date("2030-01-01T00:00:00Z"))).toBe("disabled");
    });
    it("names the dashboard states", () => {
        expect(siteStatus(site, new Date("2026-12-05T00:00:00Z"))).toBe("scheduled");
        expect(siteStatus(site, new Date("2026-12-15T00:00:00Z"))).toBe("live");
        expect(siteStatus(site, new Date("2026-12-25T00:00:00Z"))).toBe("expired");
    });
});

describe("Cairo time", () => {
    it("winter is UTC+2, summer UTC+3", () => {
        expect(cairoInputToUtc("2026-12-14T09:00")?.toISOString()).toBe("2026-12-14T07:00:00.000Z");
        expect(cairoInputToUtc("2026-07-14T09:00")?.toISOString()).toBe("2026-07-14T06:00:00.000Z");
    });
    it("reads a stored UTC time back as the Cairo time that was typed", () => {
        expect(utcToCairoInput("2026-12-14T07:00:00.000Z")).toBe("2026-12-14T09:00");
        expect(utcToCairoInput("2026-07-14T06:00:00.000Z")).toBe("2026-07-14T09:00");
        expect(utcToCairoInput(null)).toBe("");
    });
    it("rejects malformed input", () => {
        expect(cairoInputToUtc("14/12/2026 09:00")).toBeNull();
        expect(cairoInputToUtc("")).toBeNull();
    });
});
