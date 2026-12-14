import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeModel } from "./helpers/memoryPrisma";
import { aggregateTraffic, explainChanges, cairoDay, DAY_MS, type TrafficRow } from "@/lib/trafficStats";

const NOW = new Date("2026-12-14T12:00:00Z");
const ago = (d: number) => new Date(NOW.getTime() - d * DAY_MS);
const v = (daysAgo: number, o: Partial<TrafficRow> = {}): TrafficRow =>
    ({ createdAt: ago(daysAgo), page: "/ar", entry: true, sid: "s", sourceGroup: "search", source: "Google", country: "EG", ...o });

describe("aggregateTraffic", () => {
    const rows = [
        v(1), v(2, { source: "ChatGPT", sourceGroup: "ai", country: "SA" }), v(2, { entry: false, source: "Internal", sourceGroup: "direct", page: "/ar/contact" }),
        v(10, { source: "Facebook", sourceGroup: "social" }),
        v(40), v(41), v(41, { source: "Facebook", sourceGroup: "social" }), // previous period (days 28..56)
        v(90), // outside both
    ];
    const s = aggregateTraffic(rows, { now: NOW, days: 28 });

    it("counts page views and visits (entry views) per period", () => {
        expect(s.current).toEqual({ pageviews: 4, visits: 3 });
        expect(s.previous).toEqual({ pageviews: 3, visits: 3 });
    });
    it("breaks visits down by group, source, country and landing page, with the earlier period beside", () => {
        expect(s.groups.find((g) => g.key === "ai")).toMatchObject({ current: 1, previous: 0 });
        expect(s.sources.find((x) => x.key === "Google")).toMatchObject({ current: 1, previous: 2, group: "search" });
        expect(s.sources.find((x) => x.key === "Facebook")).toMatchObject({ current: 1, previous: 1 });
        expect(s.countries.find((x) => x.key === "SA")).toMatchObject({ current: 1, previous: 0 });
        expect(s.landing.find((x) => x.key === "/ar")?.current).toBe(3);
    });
    it("top pages count every page view, not only entries", () => {
        expect(s.pages.find((p) => p.key === "/ar/contact")?.current).toBe(1);
    });
    it("daily series has one row per day of the period, in Cairo days", () => {
        expect(s.daily).toHaveLength(28);
        expect(s.daily.at(-1)?.date).toBe(cairoDay(NOW));
        expect(s.daily.reduce((n, d) => n + d.visits, 0)).toBe(3);
    });
    it("an unknown country is grouped as ??", () => {
        expect(aggregateTraffic([v(1, { country: null })], { now: NOW, days: 7 }).countries[0].key).toBe("??");
    });
    it("is comparable only when tracking began before the earlier period", () => {
        expect(s.comparable).toBe(true);
        expect(aggregateTraffic([v(10), v(2)], { now: NOW, days: 28 }).comparable).toBe(false);
        expect(aggregateTraffic([], { now: NOW, days: 28 })).toMatchObject({ comparable: false, trackingSince: null });
    });
});

describe("explainChanges", () => {
    it("lists the biggest movers by absolute change and the overall percentage", () => {
        const rows = [
            ...Array.from({ length: 10 }, () => v(3, { source: "ChatGPT", sourceGroup: "ai" })), // +10
            ...Array.from({ length: 5 }, () => v(3)),                                              // Google 5 now …
            ...Array.from({ length: 9 }, () => v(35)),                                             // … 9 before: -4
        ];
        const e = explainChanges(aggregateTraffic(rows, { now: NOW, days: 28 }));
        expect(e.totalDelta).toBe(6);
        expect(e.totalPct).toBe(67);
        expect(e.movers[0]).toMatchObject({ dimension: "source", key: "ChatGPT", delta: 10 });
        expect(e.movers.some((m) => m.key === "Google" && m.delta === -4)).toBe(true);
    });
    it("leaves out small noise and has no percentage when there was nothing before", () => {
        const e = explainChanges(aggregateTraffic([v(1), v(2)], { now: NOW, days: 28 }));
        expect(e.movers).toEqual([]);
        expect(e.totalPct).toBeNull();
    });
});

// ---- the route ----
const { mongo, authAdmin } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>, authAdmin: vi.fn() }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
import { GET as traffic } from "@/app/api/dashboard/traffic/route";

describe("GET /api/dashboard/traffic", () => {
    beforeEach(() => {
        mongo.pageView = makeModel(); mongo.leadEvent = makeModel(); mongo.article = makeModel();
        vi.clearAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    const get = (q = "") => traffic(new Request(`http://localhost/api/dashboard/traffic${q}`) as never);

    it("refuses anyone who is not the admin", async () => {
        authAdmin.mockResolvedValue(false);
        expect((await get()).status).toBe(401);
    });

    it("rolls up views, leads by source and the articles published in the period", async () => {
        authAdmin.mockResolvedValue(true);
        const now = Date.now();
        await mongo.pageView.create({ data: { page: "/ar", locale: "ar", entry: true, sid: "a".repeat(16), sourceGroup: "ai", source: "ChatGPT", country: "EG", createdAt: new Date(now - DAY_MS) } });
        await mongo.leadEvent.create({ data: { type: "whatsapp_click", page: "/ar", locale: "ar", referrerHost: "www.google.com", createdAt: new Date(now - DAY_MS) } });
        await mongo.article.create({ data: { slug: "a-1", title: "A", img: "", publishedAt: new Date(now - 2 * DAY_MS) } });
        const body = await (await get("?days=7")).json();
        expect(body.days).toBe(7);
        expect(body.current).toEqual({ pageviews: 1, visits: 1 });
        expect(body.groups[0]).toMatchObject({ key: "ai", current: 1 });
        expect(body.leads.current.whatsapp_click).toBe(1);
        expect(body.leads.bySource.Google).toBe(1);
        expect(body.articlesPublished.map((a: { slug: string }) => a.slug)).toEqual(["a-1"]);
        expect(body.comparable).toBe(false);
    });

    it("clamps an odd ?days= to 28", async () => {
        authAdmin.mockResolvedValue(true);
        expect((await (await get("?days=5")).json()).days).toBe(28);
    });
});

import { summarizeChanges } from "@/lib/trafficStats";
describe("summarizeChanges", () => {
    it("says counting has not started / there is nothing to compare yet", () => {
        const empty = aggregateTraffic([], { now: NOW, days: 28 });
        expect(summarizeChanges(empty, explainChanges(empty))[0]).toMatch(/No visits have been recorded/);
        const fresh = aggregateTraffic([v(3)], { now: NOW, days: 28 });
        expect(summarizeChanges(fresh, explainChanges(fresh))[0]).toMatch(/no earlier period.*appears from 2027-/);
    });
    it("states the move, the movers and the articles that went live", () => {
        const rows = [...Array.from({ length: 12 }, () => v(3, { source: "ChatGPT", sourceGroup: "ai" })), ...Array.from({ length: 4 }, () => v(35)), v(57)];
        const s = aggregateTraffic(rows, { now: NOW, days: 28 });
        const lines = summarizeChanges(s, explainChanges(s), [{ title: "مقال جديد", publishedAt: ago(2) }]);
        expect(lines[0]).toMatch(/Visits went up 200%: 12 in the last 28 days against 4/);
        expect(lines.some((l) => /\+12 visits from ChatGPT \(0 → 12\)/.test(l))).toBe(true);
        expect(lines.some((l) => /-4 visits from Google \(4 → 0\)/.test(l))).toBe(true);
        expect(lines.at(-1)).toMatch(/1 article went live.*مقال جديد/);
    });
});
