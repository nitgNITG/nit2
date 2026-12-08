import { isPrivatePath } from "@/lib/leadTracking";

/**
 * Where a lead came from — recorded on the visitor's landing page, sent with the contact
 * form. The form used to read the referrer / UTMs on the contact page itself, which after
 * one click inside the site are nitg-eg.com and nothing.
 *
 * Rule: the first page of a visit is recorded; a later arrival from *outside* the site
 * (another referrer or UTM-tagged link) replaces it; moving between our own pages never
 * does. Kept 30 days in localStorage (per browser, never sent anywhere else).
 */
export type Attribution = {
    landingPage: string;
    referrer: string; // external hostname, or "direct"
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    at: number;
};

const KEY = "nit_attribution";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

type Visit = {
    location: { pathname: string; search: string; hostname: string };
    referrer: string;
    storage: Storage;
    now: number;
};

export function readAttribution(storage: Storage, now = Date.now()): Attribution | null {
    try {
        const a = JSON.parse(storage.getItem(KEY) ?? "null") as Attribution | null;
        return a && now - a.at < TTL_MS ? a : null;
    } catch {
        return null;
    }
}

export function recordVisit({ location, referrer, storage, now }: Visit): void {
    if (isPrivatePath(location.pathname)) return;
    let refHost = "";
    try { refHost = referrer ? new URL(referrer).hostname : ""; } catch { /* malformed referrer */ }
    const external = refHost && bare(refHost) !== bare(location.hostname) ? refHost : "";
    const params = new URLSearchParams(location.search);
    const utm = {
        utmSource: params.get("utm_source") || undefined,
        utmMedium: params.get("utm_medium") || undefined,
        utmCampaign: params.get("utm_campaign") || undefined,
    };
    const fromOutside = Boolean(external || utm.utmSource || utm.utmMedium || utm.utmCampaign);
    const internal = Boolean(refHost) && !external;
    const existing = readAttribution(storage, now);
    if (existing && (internal || !fromOutside)) return; // still the same visit / a direct revisit
    const touch: Attribution = { landingPage: location.pathname.slice(0, 300), referrer: external || "direct", ...utm, at: now };
    try { storage.setItem(KEY, JSON.stringify(touch)); } catch { /* storage blocked — nothing to keep */ }
}

/** The source fields the contact form sends: the recorded landing touch, else this page. */
export function leadSourceFields(storage: Storage | null, location: { pathname: string; search: string }, referrer: string, now = Date.now()) {
    const a = storage ? readAttribution(storage, now) : null;
    const params = new URLSearchParams(location.search);
    let refHost = "direct";
    try { if (referrer) refHost = new URL(referrer).hostname; } catch { /* keep direct */ }
    return {
        sourcePage: location.pathname,
        landingPage: a?.landingPage ?? location.pathname,
        sourceRef: a?.referrer ?? refHost,
        utmSource: a?.utmSource ?? (params.get("utm_source") || undefined),
        utmMedium: a?.utmMedium ?? (params.get("utm_medium") || undefined),
        utmCampaign: a?.utmCampaign ?? (params.get("utm_campaign") || undefined),
    };
}

/** Safe localStorage handle (null when blocked — private mode, disabled storage). */
export function browserStorage(): Storage | null {
    try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}
