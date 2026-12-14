// GET /api/widgets/a11y/license (public, called by public/widgets/a11y.js from a
// customer's page). The site is recognised by the host of the Origin header, which
// the browser sets and the page cannot change: a key in the <script> tag would be
// visible to everyone and prove nothing.
//   200 { ok: true, until, options }   the widget may run
//   403 { ok: false, reason }          unknown_site | disabled | not_started | expired
//   503 { ok: false, reason: "error" } we could not look it up (the widget keeps a
//                                      stored approval for a while, see a11y.js)
// Never cached: Cloudflare ignores `Vary: Origin` on the normal plan, so a stored
// answer for one site could be served to another.
//
// A11Y_LICENSE_ENFORCE=0 is the look-before-you-lock mode for production's first
// week: everyone gets ok, and the hosts we would have refused are logged. Default 1.
import { NextRequest, NextResponse } from "next/server";
import { checkLicense, stampSeen } from "@/lib/widgetSites";
import { normalizeHost } from "@/lib/widgetSiteRules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Origin of the request; the Referer's origin when the browser sent none (a same-origin GET). */
function requestOrigin(req: NextRequest): string | null {
    for (const value of [req.headers.get("origin"), req.headers.get("referer")]) {
        if (!value) continue;
        try {
            const u = new URL(value);
            if (u.protocol === "http:" || u.protocol === "https:") return u.origin;
        } catch { /* "null" or junk: try the next one */ }
    }
    return null;
}

function reply(body: Record<string, unknown>, status: number, origin: string | null) {
    const res = NextResponse.json(body, { status });
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("Vary", "Origin");
    // The page must be able to read the refusal too, or it would see a network error.
    if (origin) res.headers.set("Access-Control-Allow-Origin", origin);
    return res;
}

const enforcing = () => process.env.A11Y_LICENSE_ENFORCE !== "0";

// One log line per host and reason per process and hour, not one per page view.
const logged = new Map<string, number>();
function logOnce(host: string, what: string) {
    const key = `${host} ${what}`;
    const now = Date.now();
    if (now - (logged.get(key) ?? 0) < 3_600_000) return;
    if (logged.size > 2000) logged.clear();
    logged.set(key, now);
    console.warn(`[a11y-license] would refuse (${what}): ${host}`);
}

export async function GET(req: NextRequest) {
    const origin = requestOrigin(req);
    const host = origin ? normalizeHost(origin) : "";

    let verdict;
    try {
        verdict = await checkLicense(host);
    } catch (e) {
        console.error("[a11y-license] lookup failed:", e instanceof Error ? e.message : e);
        return reply({ ok: false, reason: "error" }, 503, origin);
    }
    if (verdict.site) stampSeen(verdict.site);

    if (verdict.ok) {
        const opts = verdict.site.options;
        return reply(
            { ok: true, until: verdict.site.endsAt?.toISOString() ?? null, options: opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {} },
            200,
            origin,
        );
    }
    if (!enforcing()) {
        logOnce(host || "(no origin)", verdict.reason);
        return reply({ ok: true, until: null, options: {} }, 200, origin);
    }
    return reply({ ok: false, reason: verdict.reason }, 403, origin);
}
