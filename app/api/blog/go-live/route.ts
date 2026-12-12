import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { announceDueArticles, goLiveToken } from "@/lib/blogGoLive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// POST /api/blog/go-live — publishes the scheduled articles whose time has come (see
// lib/blogGoLive.ts). Called every minute by the server itself (instrumentation.ts) with
// x-go-live-token; an external scheduler may call it with x-cron-secret. Idempotent.
export async function POST(req: NextRequest) {
    const token = goLiveToken();
    const cron = process.env.CRON_SECRET ?? "";
    const sentToken = req.headers.get("x-go-live-token") ?? "";
    const sentCron = req.headers.get("x-cron-secret") ?? "";
    if (!(token && same(sentToken, token)) && !(cron && same(sentCron, cron)))
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    try {
        const announced = await announceDueArticles();
        return NextResponse.json({ announced }, { status: 200 });
    } catch (e: any) {
        console.error("[blog go-live]", e);
        return NextResponse.json({ error: e?.message ?? "failed" }, { status: 500 });
    }
}
