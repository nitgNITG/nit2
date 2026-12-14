// Pure rules for the embeddable-widget licence (no database, safe to import in the
// browser): which hosts a site row covers, whether its dates and switch let the
// widget run right now, and the Cairo <-> UTC conversion the dashboard needs.

export type WidgetSiteLike = {
    active: boolean;
    startsAt: Date | string;
    endsAt: Date | string | null;
};

export type SiteStatus = "live" | "scheduled" | "expired" | "disabled";
export type DenyReason = "unknown_site" | "disabled" | "not_started" | "expired";

const time = (d: Date | string) => new Date(d).getTime();

/**
 * Host of a domain, URL or Origin: lowercase, no scheme, port, path or `www.`.
 * Returns "" for anything that is not a host name.
 */
export function normalizeHost(input: string): string {
    let h = String(input ?? "").trim().toLowerCase();
    if (!h || h === "null") return "";
    h = h.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // scheme
    h = h.split(/[/?#]/)[0]; // path
    h = h.replace(/^[^@]*@/, ""); // user:pass@
    h = h.replace(/:\d+$/, ""); // port
    h = h.replace(/\.$/, ""); // trailing dot of an absolute name
    return h.replace(/^www\./, "");
}

const LABEL = "[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?";
const HOST_RE = new RegExp(`^(${LABEL}\\.)+[a-z]{2,63}$|^(${LABEL}\\.)+xn--[a-z0-9-]+$`);

/** A stored domain: `example.com`, `*.example.com` or `localhost`; null when invalid. */
export function normalizeDomain(input: string): string | null {
    const raw = String(input ?? "").trim().toLowerCase();
    const wildcard = raw.startsWith("*.");
    const host = normalizeHost(wildcard ? raw.slice(2) : raw);
    if (!host) return null;
    if (host === "localhost") return wildcard ? null : host;
    return HOST_RE.test(host) ? (wildcard ? `*.${host}` : host) : null;
}

/**
 * Does one of the row's domains cover this host?
 *  - `example.com` covers `example.com` and `www.example.com`, nothing else
 *    (`evil-example.com` and `example.com.evil.io` do not match);
 *  - `*.example.com` covers any subdomain (`shop.example.com`, `www.shop.example.com`),
 *    not `example.com` itself;
 *  - `localhost` matches only when it is listed.
 */
export function domainsCover(domains: unknown, host: string): boolean {
    if (!Array.isArray(domains)) return false;
    const bare = normalizeHost(host);
    if (!bare) return false;
    const raw = String(host).trim().toLowerCase().replace(/:\d+$/, "");
    for (const d of domains) {
        if (typeof d !== "string") continue;
        const pattern = d.trim().toLowerCase();
        if (pattern.startsWith("*.")) {
            const base = normalizeHost(pattern.slice(2));
            if (base && (raw.endsWith(`.${base}`) || bare.endsWith(`.${base}`))) return true;
        } else if (normalizeHost(pattern) === bare) return true;
    }
    return false;
}

/** Why the widget may not run on this row right now; null when it may. */
export function denyReason(site: WidgetSiteLike, now: Date = new Date()): Exclude<DenyReason, "unknown_site"> | null {
    if (!site.active) return "disabled";
    if (now.getTime() < time(site.startsAt)) return "not_started";
    if (site.endsAt && now.getTime() >= time(site.endsAt)) return "expired";
    return null;
}

/** The row's state for the dashboard. A switched-off row is "disabled" whatever its dates say. */
export function siteStatus(site: WidgetSiteLike, now: Date = new Date()): SiteStatus {
    const r = denyReason(site, now);
    return r === null ? "live" : r === "not_started" ? "scheduled" : r;
}

// ---- Cairo time -------------------------------------------------------------
// Dates are typed and shown in Africa/Cairo (which has summer time) and stored as UTC.

const CAIRO = "Africa/Cairo";
const partsFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: CAIRO, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

function cairoParts(d: Date) {
    const p: Record<string, string> = {};
    for (const x of partsFmt.formatToParts(d)) p[x.type] = x.value;
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A UTC instant as the `YYYY-MM-DDTHH:mm` an <input type="datetime-local"> takes, in Cairo time. */
export function utcToCairoInput(d: Date | string | null | undefined): string {
    if (!d) return "";
    const date = new Date(d);
    if (Number.isNaN(date.getTime())) return "";
    const p = cairoParts(date);
    return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
}

/** `YYYY-MM-DDTHH:mm` typed as Cairo wall-clock time -> the UTC instant; null when malformed. */
export function cairoInputToUtc(value: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value ?? "").trim());
    if (!m) return null;
    const [y, mo, d, h, mi] = m.slice(1).map(Number);
    const asUtc = Date.UTC(y, mo - 1, d, h, mi);
    // Cairo is UTC+2 or UTC+3: try both and keep the one that reads back as the same wall-clock time.
    for (const offsetH of [2, 3]) {
        const cand = new Date(asUtc - offsetH * 3_600_000);
        if (utcToCairoInput(cand) === value.trim()) return cand;
    }
    return null; // a time that does not exist (the hour skipped when summer time starts)
}

/** For display: `14 Dec 2026, 09:00` in Cairo time. */
export function formatCairo(d: Date | string | null | undefined): string {
    if (!d) return "—";
    return new Date(d).toLocaleString("en-GB", {
        timeZone: CAIRO, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
}
