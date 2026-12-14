// Google Search Console API (search performance + URL Inspection) for the dashboard
// "Traffic & Search" page. Auth is a service account: create it in Google Cloud, add its
// e-mail as a user of the Search Console property, and set
//   GSC_SERVICE_ACCOUNT  = the key file's JSON, or that JSON base64-encoded (use base64 in a
//                          .env file: the key holds \n and $ characters)
//   GSC_SITE_URL         = the property, default "sc-domain:nitg-eg.com"
// Nothing here throws on a missing config: gscConfig() is null and the dashboard says so.
import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";

export type GscConfig = { email: string; privateKey: string; site: string };

export function gscConfig(env: NodeJS.ProcessEnv = process.env): GscConfig | null {
    const raw = env.GSC_SERVICE_ACCOUNT?.trim();
    if (!raw) return null;
    try {
        const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
        const k = JSON.parse(json) as { client_email?: string; private_key?: string };
        if (!k.client_email || !k.private_key) return null;
        return { email: k.client_email, privateKey: k.private_key, site: env.GSC_SITE_URL?.trim() || "sc-domain:nitg-eg.com" };
    } catch {
        return null;
    }
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signJwt(cfg: GscConfig, nowSec: number): string {
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = b64url(JSON.stringify({ iss: cfg.email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }));
    const sig = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(cfg.privateKey);
    return `${head}.${claims}.${b64url(sig)}`;
}

let cached: { token: string; until: number; email: string } | null = null;

async function accessToken(cfg: GscConfig): Promise<string> {
    if (cached && cached.email === cfg.email && cached.until > Date.now() + 60_000) return cached.token;
    const res = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signJwt(cfg, Math.floor(Date.now() / 1000)) }),
        signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number; error_description?: string } | null;
    if (!res.ok || !json?.access_token) throw new Error(`Google sign-in failed: ${json?.error_description ?? res.status}`);
    cached = { token: json.access_token, until: Date.now() + (json.expires_in ?? 3600) * 1000, email: cfg.email };
    return cached.token;
}

async function api<T>(cfg: GscConfig, url: string, body: unknown): Promise<T> {
    const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${await accessToken(cfg)}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
    });
    const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
    if (!res.ok) throw new Error(json?.error?.message ?? `Search Console answered ${res.status}`);
    return json as T;
}

export type GscRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

export async function searchAnalytics(
    cfg: GscConfig,
    q: { startDate: string; endDate: string; dimensions?: ("date" | "query" | "page" | "country" | "device")[]; rowLimit?: number },
): Promise<GscRow[]> {
    const out = await api<{ rows?: GscRow[] }>(cfg, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(cfg.site)}/searchAnalytics/query`, {
        startDate: q.startDate, endDate: q.endDate, dimensions: q.dimensions ?? [], rowLimit: q.rowLimit ?? 25, dataState: "final",
    });
    return out.rows ?? [];
}

export type InspectResult = {
    verdict?: string; coverageState?: string; indexingState?: string; robotsTxtState?: string; pageFetchState?: string;
    googleCanonical?: string; userCanonical?: string; lastCrawlTime?: string;
};

export async function inspectUrl(cfg: GscConfig, url: string): Promise<InspectResult> {
    const out = await api<{ inspectionResult?: { indexStatusResult?: InspectResult } }>(
        cfg, "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { inspectionUrl: url, siteUrl: cfg.site, languageCode: "en-US" });
    return out.inspectionResult?.indexStatusResult ?? {};
}

/** yyyy-mm-dd, `daysAgo` days before `now` (UTC — Search Console dates are Pacific; a day's slack is fine). */
export const isoDay = (now: Date, daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);

export type IndexState = "indexed" | "not_indexed" | "unchecked";

/** One line a person can act on, for each reason Search Console gives. */
export function explainCoverage(state: string | null | undefined): string {
    const s = (state ?? "").toLowerCase();
    if (!s) return "Not checked yet.";
    if (s.includes("discovered")) return "Google knows the URL but has not crawled it yet: link to it from related pages, then request indexing.";
    if (s.includes("crawled")) return "Google crawled it and chose not to index it: the page is thin or overlaps another one. Improve it, or merge it into the stronger page.";
    if (s.includes("duplicate") && s.includes("different canonical")) return "Google treats another URL as the original: check that the canonical tag and redirects point at the page you want.";
    if (s.includes("duplicate")) return "Duplicate of another page: add a canonical tag to the original, or merge the two.";
    if (s.includes("alternate page")) return "Fine: this is an alternate (e.g. the other language) of an indexed page.";
    if (s.includes("noindex")) return "The page tells Google not to index it (noindex): remove the tag if it should appear in search.";
    if (s.includes("robots")) return "robots.txt blocks Google from crawling it: allow the path if it should appear in search.";
    if (s.includes("redirect")) return "The URL redirects elsewhere, so Google indexes the target instead. Remove it from the sitemap.";
    if (s.includes("soft 404")) return "The page looks empty to Google (soft 404): give it real content or return a 404.";
    if (s.includes("not found") || s.includes("404")) return "The URL returns 404: restore it, redirect it, or remove it from the sitemap.";
    if (s.includes("server error") || s.includes("5xx")) return "The server failed when Google fetched it: check the logs around the crawl time.";
    if (s.includes("submitted and indexed") || s.includes("indexed")) return "Indexed.";
    return "See the Search Console inspection for this URL.";
}

export function indexState(c: { verdict?: string | null } | null | undefined): IndexState {
    if (!c || !c.verdict) return "unchecked";
    return c.verdict === "PASS" ? "indexed" : "not_indexed";
}
