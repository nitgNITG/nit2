import prisma from "@/prisma/client";
import { buildPageViewRow } from "@/lib/pageViews";
import { readCappedBody } from "@/lib/leadEvents";
import { isBotUserAgent } from "@/lib/trafficSource";

// First-party page views for the dashboard "Traffic & Search" page. Sent by
// lib/pageViewTracking.ts with navigator.sendBeacon. Stores no personal data: the user agent
// is only used here to skip crawlers, and the IP is never read (the country is Cloudflare's
// CF-IPCountry header). Like /api/track it must never break the site: any failure is a 204.
export const dynamic = "force-dynamic";

const empty = (status: number) => new Response(null, { status });

export async function POST(req: Request) {
    try {
        if (isBotUserAgent(req.headers.get("user-agent"))) return empty(204);
        const text = await readCappedBody(req);
        if (text === null) return empty(413);
        let raw: unknown;
        try {
            raw = JSON.parse(text);
        } catch {
            return empty(400);
        }
        const row = buildPageViewRow(raw, req.headers);
        if (!row) return empty(400);
        await prisma.pageView.create({ data: row });
        return empty(204);
    } catch (error) {
        console.error("[track/view] page view not stored:", (error as Error)?.message);
        return empty(204);
    }
}
