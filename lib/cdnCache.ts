/**
 * Cache-Control for the public read APIs, so Cloudflare can answer them (the "www public
 * API" Cache Rule, which follows these headers and skips any request carrying the `token`
 * login cookie or an Authorization header).
 *
 * - The public variant (what any visitor gets) may be kept 60 s at Cloudflare, the same as
 *   this app's own cache of it (lib/publicReads.ts); browsers always ask again (max-age=0).
 *   Every dashboard write that changes it clears Cloudflare too (lib/cdnPurge.ts).
 * - Anything per user (the signed-in /api/me, the admin's priced plans) and every failure
 *   is no-store: never kept anywhere, even if the rule were wrong.
 */
import type { NextResponse } from "next/server";

export const PUBLIC_CDN_CACHE = "public, max-age=0, s-maxage=60";
export const NO_STORE = "private, no-store";

export function cdnPublic<T extends NextResponse>(res: T): T {
    res.headers.set("Cache-Control", PUBLIC_CDN_CACHE);
    return res;
}

export function noStore<T extends NextResponse>(res: T): T {
    res.headers.set("Cache-Control", NO_STORE);
    return res;
}
