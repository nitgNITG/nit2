import { NextRequest, NextResponse } from "next/server";
import prisma from "@/prisma/client";
import { authAdmin } from "@/lib/predict";
import { aggregateTraffic, explainChanges, DAY_MS } from "@/lib/trafficStats";
import { classifySource } from "@/lib/trafficSource";

// Admin-only roll-up of the first-party page views (PageView, written by app/api/track/view)
// and lead events for the dashboard "Traffic & Search" page: `?days=` (7, 28 or 90; default 28)
// and the same number of days before it, so the page can say what went up or down and where.
export const dynamic = "force-dynamic";

const MAX_ROWS = 300_000;

export async function GET(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: "Not allow" }, { status: 401 });
        const n = parseInt(new URL(req.url).searchParams.get("days") ?? "", 10);
        const days = n === 7 || n === 90 ? n : 28;
        const now = new Date();
        const since = new Date(now.getTime() - 2 * days * DAY_MS);
        const curStart = new Date(now.getTime() - days * DAY_MS);

        const [views, firstView, leadRows, articles] = await Promise.all([
            prisma.pageView.findMany({
                where: { createdAt: { gte: since } },
                select: { createdAt: true, page: true, entry: true, sid: true, sourceGroup: true, source: true, country: true },
                take: MAX_ROWS,
            }),
            prisma.pageView.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
            prisma.leadEvent.findMany({
                where: { createdAt: { gte: since } },
                select: { type: true, page: true, referrerHost: true, utmSource: true, utmMedium: true, createdAt: true },
            }),
            prisma.article.findMany({
                where: { publishedAt: { gte: curStart, lte: now } },
                select: { slug: true, title: true, publishedAt: true },
                orderBy: { publishedAt: "asc" },
            }),
        ]);

        const stats = aggregateTraffic(views, { now, days });
        // The very first row may be older than the window: keep the real start for "tracking since".
        if (firstView) stats.trackingSince = new Date(firstView.createdAt).toISOString();
        stats.comparable = !!firstView && new Date(firstView.createdAt).getTime() <= since.getTime() + DAY_MS;

        const leads = { current: {} as Record<string, number>, previous: {} as Record<string, number>, bySource: {} as Record<string, number> };
        for (const l of leadRows) {
            const isCurrent = new Date(l.createdAt).getTime() >= curStart.getTime();
            const bucket = isCurrent ? leads.current : leads.previous;
            bucket[l.type] = (bucket[l.type] ?? 0) + 1;
            if (isCurrent) {
                const s = classifySource({ referrerHost: l.referrerHost, utmSource: l.utmSource, utmMedium: l.utmMedium, ownHosts: ["nitg-eg.com"] });
                leads.bySource[s.source] = (leads.bySource[s.source] ?? 0) + 1;
            }
        }

        return NextResponse.json({
            ...stats,
            changes: explainChanges(stats),
            leads,
            articlesPublished: articles.map((a) => ({ slug: a.slug, title: a.title, publishedAt: a.publishedAt })),
            truncated: views.length >= MAX_ROWS,
        });
    } catch (error) {
        console.error("[traffic]", (error as Error)?.message);
        return NextResponse.json({ message: "There is error in server!!" }, { status: 500 });
    }
}
