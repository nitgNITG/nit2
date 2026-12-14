import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeModel } from "./helpers/memoryPrisma";

const { mongo } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>> }));
vi.mock("@/prisma/client", () => ({ default: mongo }));

import { POST as view } from "@/app/api/track/view/route";
import { buildPageViewRow } from "@/lib/pageViews";

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";
const post = (body: unknown, headers: Record<string, string> = {}) =>
    view(new Request("http://localhost/api/track/view", {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        headers: { "Content-Type": "text/plain;charset=UTF-8", "user-agent": BROWSER, ...headers },
    }) as never);

const entry = { page: "/ar/blog/moodle-vs-custom-lms", locale: "ar", entry: true, sid: "abcd1234efgh5678", referrerHost: "www.google.com" };

beforeEach(() => {
    mongo.pageView = makeModel();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/track/view", () => {
    it("stores an entry view with its classified source and Cloudflare's country, and nothing personal", async () => {
        const res = await post({ ...entry, email: "a@b.c", ip: "1.2.3.4" }, { "cf-ipcountry": "SA", "x-forwarded-for": "9.9.9.9" });
        expect(res.status).toBe(204);
        expect(mongo.pageView.rows).toHaveLength(1);
        const row = mongo.pageView.rows[0];
        expect(row).toMatchObject({ page: entry.page, locale: "ar", entry: true, sourceGroup: "search", source: "Google", referrerHost: "www.google.com", country: "SA" });
        for (const k of ["email", "ip", "userAgent", "ua"]) expect(row).not.toHaveProperty(k);
        expect(JSON.stringify(row)).not.toContain("9.9.9.9");
        expect(JSON.stringify(row)).not.toContain(BROWSER);
    });

    it("a later page of the same visit is stored without a source", async () => {
        await post({ page: "/ar/contact", locale: "ar", entry: false, sid: "abcd1234efgh5678", referrerHost: "evil.example" });
        expect(mongo.pageView.rows[0]).toMatchObject({ entry: false, sourceGroup: "direct", source: "Internal" });
        expect(mongo.pageView.rows[0]).not.toHaveProperty("referrerHost");
    });

    it("skips crawlers and requests with no user agent (204, nothing stored)", async () => {
        expect((await post(entry, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })).status).toBe(204);
        expect((await post(entry, { "user-agent": "" })).status).toBe(204);
        expect(mongo.pageView.rows).toHaveLength(0);
    });

    it.each([
        ["not JSON", "nope"],
        ["no sid", { ...entry, sid: undefined }],
        ["short sid", { ...entry, sid: "abc" }],
        ["sid with symbols", { ...entry, sid: "abcd1234<script>" }],
        ["entry not boolean", { ...entry, entry: "yes" }],
        ["page without slash", { ...entry, page: "https://evil.example/" }],
        ["page with whitespace", { ...entry, page: "/ar/a b" }],
        ["unknown locale", { ...entry, locale: "fr" }],
        ["dashboard page", { ...entry, page: "/ar/dashboard/contacts" }],
    ])("rejects %s with 400 and stores nothing", async (_l, body) => {
        expect((await post(body)).status).toBe(400);
        expect(mongo.pageView.rows).toHaveLength(0);
    });

    it("answers 413 for an oversized body", async () => {
        expect((await post("x".repeat(5000))).status).toBe(413);
    });

    it("still answers 204 when the database fails — tracking never breaks the site", async () => {
        mongo.pageView.create = vi.fn().mockRejectedValue(new Error("db down"));
        expect((await post(entry)).status).toBe(204);
    });
});

describe("buildPageViewRow", () => {
    const h = { get: () => null };
    it("uses UTM when the referrer is gone, and drops a bad host", () => {
        expect(buildPageViewRow({ ...entry, referrerHost: "<x>", utmSource: "chatgpt.com" }, h)).toMatchObject({ sourceGroup: "ai", source: "ChatGPT" });
        expect(buildPageViewRow({ ...entry, referrerHost: "<x>" }, h)).not.toHaveProperty("referrerHost");
    });
    it("a visit from our own host is direct", () => {
        expect(buildPageViewRow({ ...entry, referrerHost: "www.nitg-eg.com" }, h)).toMatchObject({ sourceGroup: "direct", source: "Direct" });
    });
});
