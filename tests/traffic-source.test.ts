import { describe, expect, it } from "vitest";
import { classifySource, countryFromHeaders, isBotUserAgent } from "@/lib/trafficSource";

const own = ["nitg-eg.com"];
const c = (referrerHost?: string, utmSource?: string, utmMedium?: string) => classifySource({ referrerHost, utmSource, utmMedium, ownHosts: own });

describe("classifySource", () => {
    it.each([
        ["www.google.com", "search", "Google"],
        ["google.com.eg", "search", "Google"],
        ["com.google.android.googlequicksearchbox", "search", "Google"],
        ["www.bing.com", "search", "Bing"],
        ["duckduckgo.com", "search", "DuckDuckGo"],
        ["l.facebook.com", "social", "Facebook"],
        ["m.facebook.com", "social", "Facebook"],
        ["l.instagram.com", "social", "Instagram"],
        ["lnkd.in", "social", "LinkedIn"],
        ["www.linkedin.com", "social", "LinkedIn"],
        ["t.co", "social", "X"],
        ["chatgpt.com", "ai", "ChatGPT"],
        ["chat.openai.com", "ai", "ChatGPT"],
        ["www.perplexity.ai", "ai", "Perplexity"],
        ["gemini.google.com", "ai", "Gemini"],
        ["copilot.microsoft.com", "ai", "Copilot"],
        ["claude.ai", "ai", "Claude"],
        ["some-blog.example", "referral", "some-blog.example"],
    ])("referrer %s is %s / %s", (host, group, source) => {
        expect(c(host)).toEqual({ group, source });
    });

    it("gemini.google.com is AI, not Google search", () => {
        expect(c("gemini.google.com").group).toBe("ai");
    });

    it("no referrer, or our own site, is direct", () => {
        expect(c()).toEqual({ group: "direct", source: "Direct" });
        expect(c("www.nitg-eg.com")).toEqual({ group: "direct", source: "Direct" });
    });

    it("ChatGPT's utm_source=chatgpt.com is recognised even with no referrer", () => {
        expect(c(undefined, "chatgpt.com")).toEqual({ group: "ai", source: "ChatGPT" });
    });

    it("a utm_source names the source when the referrer is missing or generic", () => {
        expect(c(undefined, "linkedin")).toEqual({ group: "social", source: "LinkedIn" });
        expect(c("l.facebook.com", "facebook")).toEqual({ group: "social", source: "Facebook" });
        expect(c(undefined, "newsletter")).toEqual({ group: "referral", source: "newsletter" });
    });

    it("cpc / paid medium is the paid group", () => {
        expect(c("www.google.com", "google", "cpc")).toEqual({ group: "paid", source: "Google" });
        expect(c(undefined, "facebook", "paid_social")).toEqual({ group: "paid", source: "Facebook" });
    });
});

describe("isBotUserAgent", () => {
    it.each(["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 AppleWebKit Chrome-Lighthouse", "facebookexternalhit/1.1", "curl/8.4.0", "", undefined])("%s is a bot", (ua) => {
        expect(isBotUserAgent(ua as string | undefined)).toBe(true);
    });
    it("real browsers are not", () => {
        expect(isBotUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1")).toBe(false);
        expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36")).toBe(false);
    });
});

describe("countryFromHeaders", () => {
    const h = (v: string | null) => ({ get: (n: string) => (n === "cf-ipcountry" ? v : null) });
    it("reads Cloudflare's country, upper-cased", () => {
        expect(countryFromHeaders(h("eg"))).toBe("EG");
        expect(countryFromHeaders(h("SA"))).toBe("SA");
    });
    it.each(["XX", "T1", "", "EGY", null])("%s is unknown", (v) => {
        expect(countryFromHeaders(h(v))).toBeUndefined();
    });
});
