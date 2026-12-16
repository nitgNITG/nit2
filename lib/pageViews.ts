// Server half of page-view tracking: validate what /api/track/view receives and turn it into a
// PageView row. Browser half: lib/pageViewTracking.ts. Nothing personal is read or stored.
import { classifySource, countryFromHeaders } from "@/lib/trafficSource";
import { MAX_PAGE_PATH } from "@/lib/readablePath";

const SID = /^[a-z0-9]{8,32}$/;
const HOST = /^[a-z0-9.-]{1,253}$/i;
const opt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export type PageViewRow = {
    page: string; locale: "ar" | "en"; entry: boolean; sid: string;
    sourceGroup: string; source: string;
    referrerHost?: string; utmSource?: string; utmMedium?: string; utmCampaign?: string; country?: string;
};

/** The row to store, or null when the input is not a valid page view. Unknown keys are dropped. */
export function buildPageViewRow(raw: unknown, headers: { get(name: string): string | null }, ownHosts: string[] = ["nitg-eg.com"]): PageViewRow | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.page !== "string" || !r.page.startsWith("/") || r.page.length > MAX_PAGE_PATH || /\s/.test(r.page)) return null;
    if (/^(\/(ar|en))?\/(dashboard|account|payment)(\/|$)/.test(r.page)) return null;
    if (r.locale !== "ar" && r.locale !== "en") return null;
    if (typeof r.entry !== "boolean") return null;
    if (typeof r.sid !== "string" || !SID.test(r.sid)) return null;
    const host = opt(r.referrerHost, 253);
    const row: PageViewRow = { page: r.page, locale: r.locale, entry: r.entry, sid: r.sid, sourceGroup: "direct", source: "Internal" };
    if (r.entry) {
        const referrerHost = host && HOST.test(host) ? host.toLowerCase() : undefined;
        const utmSource = opt(r.utmSource, 100), utmMedium = opt(r.utmMedium, 100), utmCampaign = opt(r.utmCampaign, 100);
        const s = classifySource({ referrerHost, utmSource, utmMedium, ownHosts });
        row.sourceGroup = s.group;
        row.source = s.source;
        for (const [k, v] of Object.entries({ referrerHost, utmSource, utmMedium, utmCampaign })) if (v) (row as Record<string, unknown>)[k] = v;
    }
    const country = countryFromHeaders(headers);
    if (country) row.country = country;
    return row;
}
