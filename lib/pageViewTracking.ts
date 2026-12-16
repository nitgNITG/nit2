// First-party page-view tracking, browser side (mounted by PageViewTracker). Counts visits for
// the dashboard "Traffic & Search" page — never who the visitor is: no cookie, no IP, no user
// agent is stored. The only id is a random one kept in sessionStorage, which dies with the tab,
// so a visit can be counted once. Server half: lib/pageViews.ts + app/api/track/view.
import { isPrivatePath, localeFromPath, type LeadLocale } from "@/lib/leadTracking";
import { clipPath } from "@/lib/readablePath";

export const VIEW_URL = "/api/track/view";
const SID_KEY = "nit_sid";

export type PageViewPayload = {
    page: string;
    locale: LeadLocale;
    /** First page of this tab session — only this one carries the referrer and UTMs. */
    entry: boolean;
    sid: string;
    referrerHost?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
};

const opt = (v: string | null | undefined, max: number) => (v && v.trim() ? v.trim().slice(0, max) : undefined);

export function newSid(random: () => number = Math.random): string {
    let s = "";
    while (s.length < 16) s += Math.floor(random() * 36).toString(36);
    return s;
}

/** The payload for one page view, or null for pages that must not be counted (signed-in areas). */
export function buildPageViewPayload(input: {
    location: { pathname: string; search: string; hostname: string };
    referrer: string;
    sid: string;
    entry: boolean;
}): PageViewPayload | null {
    const { location, referrer, sid, entry } = input;
    if (isPrivatePath(location.pathname)) return null;
    const payload: PageViewPayload = { page: clipPath(location.pathname), locale: localeFromPath(location.pathname), entry, sid };
    if (!entry) return payload;
    let referrerHost: string | undefined;
    try {
        const h = referrer ? new URL(referrer).hostname : "";
        const own = location.hostname.replace(/^www\./, "");
        referrerHost = h && h.replace(/^www\./, "") !== own ? h : undefined;
    } catch {
        referrerHost = undefined;
    }
    const params = new URLSearchParams(location.search);
    const extra = {
        referrerHost,
        utmSource: opt(params.get("utm_source"), 100),
        utmMedium: opt(params.get("utm_medium"), 100),
        utmCampaign: opt(params.get("utm_campaign"), 100),
    };
    for (const [k, v] of Object.entries(extra)) if (v) (payload as unknown as Record<string, string>)[k] = v;
    return payload;
}

/** True when the visitor asked not to be tracked (Do Not Track / Global Privacy Control). */
export function optedOut(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean }): boolean {
    return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

/** Fire-and-forget; never throws. */
export function trackPageView(): void {
    if (typeof window === "undefined") return;
    try {
        if (optedOut(navigator as unknown as { doNotTrack?: string | null; globalPrivacyControl?: boolean })) return;
        let sid: string | null = null;
        try { sid = window.sessionStorage.getItem(SID_KEY); } catch { /* storage blocked: every view is an entry */ }
        const entry = !sid;
        if (!sid) {
            sid = newSid();
            try { window.sessionStorage.setItem(SID_KEY, sid); } catch { /* ignore */ }
        }
        const payload = buildPageViewPayload({ location: window.location, referrer: document.referrer, sid, entry });
        if (!payload) return;
        const body = JSON.stringify(payload);
        if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(VIEW_URL, body)) return;
        void fetch(VIEW_URL, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain;charset=UTF-8" } }).catch(() => {});
    } catch {
        // tracking must never surface to the visitor
    }
}
