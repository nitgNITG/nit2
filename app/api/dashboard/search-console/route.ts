import { NextRequest, NextResponse } from "next/server";
import { authAdmin } from "@/lib/predict";
import { gscConfig, isoDay, searchAnalytics, type GscRow } from "@/lib/searchConsole";

// Admin-only Search Console performance for the dashboard: totals, the daily series and the
// top queries / pages / countries for `?days=` (7, 28, 90) and the same span before it.
// `{ configured: false }` until GSC_SERVICE_ACCOUNT is set (lib/searchConsole.ts).
export const dynamic = "force-dynamic";

const LAG_DAYS = 3; // Search Console's newest final data is about 2-3 days old

type Pair = { key: string; clicks: number; impressions: number; position: number; prevClicks: number; prevImpressions: number };

function pair(cur: GscRow[], prev: GscRow[]): Pair[] {
    const before = new Map(prev.map((r) => [r.keys?.[0] ?? "", r]));
    return cur.map((r) => {
        const key = r.keys?.[0] ?? "";
        const p = before.get(key);
        return { key, clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10, prevClicks: p?.clicks ?? 0, prevImpressions: p?.impressions ?? 0 };
    });
}

export async function GET(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: "Not allow" }, { status: 401 });
        const cfg = gscConfig();
        if (!cfg) return NextResponse.json({ configured: false });
        const n = parseInt(new URL(req.url).searchParams.get("days") ?? "", 10);
        const days = n === 7 || n === 90 ? n : 28;
        const now = new Date();
        const cur = { startDate: isoDay(now, LAG_DAYS + days - 1), endDate: isoDay(now, LAG_DAYS) };
        const prev = { startDate: isoDay(now, LAG_DAYS + 2 * days - 1), endDate: isoDay(now, LAG_DAYS + days) };
        const [totC, totP, daily, qC, qP, pC, pP, cC, cP] = await Promise.all([
            searchAnalytics(cfg, { ...cur }), searchAnalytics(cfg, { ...prev }),
            searchAnalytics(cfg, { ...cur, dimensions: ["date"], rowLimit: 100 }),
            searchAnalytics(cfg, { ...cur, dimensions: ["query"], rowLimit: 15 }), searchAnalytics(cfg, { ...prev, dimensions: ["query"], rowLimit: 250 }),
            searchAnalytics(cfg, { ...cur, dimensions: ["page"], rowLimit: 15 }), searchAnalytics(cfg, { ...prev, dimensions: ["page"], rowLimit: 250 }),
            searchAnalytics(cfg, { ...cur, dimensions: ["country"], rowLimit: 10 }), searchAnalytics(cfg, { ...prev, dimensions: ["country"], rowLimit: 250 }),
        ]);
        const t = (rows: GscRow[]) => ({ clicks: rows[0]?.clicks ?? 0, impressions: rows[0]?.impressions ?? 0, position: Math.round((rows[0]?.position ?? 0) * 10) / 10 });
        return NextResponse.json({
            configured: true, site: cfg.site, days, range: cur, previousRange: prev,
            current: t(totC), previous: t(totP),
            daily: daily.map((r) => ({ date: r.keys?.[0], clicks: r.clicks, impressions: r.impressions })),
            queries: pair(qC, qP), pages: pair(pC, pP), countries: pair(cC, cP),
        });
    } catch (error) {
        console.error("[search-console]", (error as Error)?.message);
        return NextResponse.json({ configured: true, error: (error as Error)?.message ?? "Search Console request failed" }, { status: 502 });
    }
}
