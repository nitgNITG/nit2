import { NextRequest, NextResponse } from "next/server";
import prisma from "@/prisma/client";
import { authAdmin } from "@/lib/predict";
import sitemap from "@/app/sitemap";
import { explainCoverage, gscConfig, indexState, inspectUrl } from "@/lib/searchConsole";

// Admin-only indexing status of every sitemap URL, from Google's URL Inspection API.
//   GET  -> every sitemap URL with what Google last said (or "unchecked"), plus the last IndexNow pings
//   POST -> inspect the next `limit` URLs (never checked first, then the oldest check), default 20, max 40
// The API allows 2,000 inspections a day per property; the site has a few hundred URLs.
export const dynamic = "force-dynamic";

const decode = (u: string) => { try { return decodeURI(u); } catch { return u; } };

export async function GET(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: "Not allow" }, { status: 401 });
        const [entries, checks, pings] = await Promise.all([
            sitemap(),
            prisma.indexCheck.findMany(),
            prisma.indexNowLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
        ]);
        const byUrl = new Map(checks.map((c) => [c.url, c]));
        const rows = entries.map((e) => {
            const c = byUrl.get(e.url) ?? null;
            return {
                url: e.url, path: decode(e.url.replace(/^https?:\/\/[^/]+/, "")),
                state: indexState(c), coverage: c?.coverageState ?? null, advice: c ? explainCoverage(c.coverageState) : explainCoverage(null),
                lastCrawlTime: c?.lastCrawlTime ?? null, checkedAt: c?.checkedAt ?? null,
                googleCanonical: c?.googleCanonical ?? null, userCanonical: c?.userCanonical ?? null, error: c?.error ?? null,
            };
        });
        const count = (s: string) => rows.filter((r) => r.state === s).length;
        return NextResponse.json({
            configured: !!gscConfig(),
            total: rows.length, indexed: count("indexed"), notIndexed: count("not_indexed"), unchecked: count("unchecked"),
            rows, indexNow: pings,
        });
    } catch (error) {
        console.error("[indexing]", (error as Error)?.message);
        return NextResponse.json({ message: "There is error in server!!" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: "Not allow" }, { status: 401 });
        const cfg = gscConfig();
        if (!cfg) return NextResponse.json({ message: "Search Console is not connected (GSC_SERVICE_ACCOUNT)" }, { status: 400 });
        const body = (await req.json().catch(() => ({}))) as { limit?: number };
        const limit = Math.min(40, Math.max(1, Number.isFinite(body.limit) ? Math.floor(body.limit as number) : 20));
        const [entries, checks] = await Promise.all([sitemap(), prisma.indexCheck.findMany({ select: { url: true, checkedAt: true } })]);
        const checkedAt = new Map(checks.map((c) => [c.url, c.checkedAt.getTime()]));
        const queue = entries.map((e) => e.url).sort((a, b) => (checkedAt.get(a) ?? 0) - (checkedAt.get(b) ?? 0)).slice(0, limit);

        let done = 0, failed = 0;
        for (let i = 0; i < queue.length; i += 5) {
            await Promise.all(queue.slice(i, i + 5).map(async (url) => {
                try {
                    const r = await inspectUrl(cfg, url);
                    const data = {
                        verdict: r.verdict ?? null, coverageState: r.coverageState ?? null, indexingState: r.indexingState ?? null,
                        robotsTxtState: r.robotsTxtState ?? null, pageFetchState: r.pageFetchState ?? null,
                        googleCanonical: r.googleCanonical ?? null, userCanonical: r.userCanonical ?? null,
                        lastCrawlTime: r.lastCrawlTime ? new Date(r.lastCrawlTime) : null, error: null, checkedAt: new Date(),
                    };
                    await prisma.indexCheck.upsert({ where: { url }, create: { url, ...data }, update: data });
                    done++;
                } catch (e) {
                    failed++;
                    await prisma.indexCheck.upsert({ where: { url }, create: { url, error: (e as Error).message, checkedAt: new Date() }, update: { error: (e as Error).message, checkedAt: new Date() } });
                }
            }));
        }
        return NextResponse.json({ checked: done, failed, remaining: Math.max(0, entries.length - queue.length) });
    } catch (error) {
        console.error("[indexing]", (error as Error)?.message);
        return NextResponse.json({ message: "There is error in server!!" }, { status: 500 });
    }
}
