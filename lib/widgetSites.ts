// The sites that may run our embeddable widgets (WidgetSite, MySQL): a cached read
// for the public licence check, which row a request's host belongs to, and the
// hourly "last seen" stamp. The pure rules (domain matching, dates) are in
// widgetSiteRules.ts so the dashboard can share them.
import mysql from "@/lib/prismaMysql";
import { ttlCache } from "@/lib/ttlCache";
import { denyReason, domainsCover, normalizeHost, type DenyReason } from "@/lib/widgetSiteRules";

export type SiteRow = {
    id: string;
    widget: string;
    domains: unknown;
    startsAt: Date;
    endsAt: Date | null;
    active: boolean;
    options: unknown;
    lastSeenAt: Date | null;
};

/** Up to 60 s old; other processes pick up a dashboard change within that. */
const SITES_TTL_MS = 60_000;
const SEEN_EVERY_MS = 60 * 60 * 1000;

const sites = ttlCache<SiteRow[]>(SITES_TTL_MS, async () => {
    // Every row of the widget, switched-off ones too: "disabled" must be told apart from "unknown".
    const rows = await mysql.widgetSite.findMany({
        where: { widget: "a11y" },
        select: { id: true, widget: true, domains: true, startsAt: true, endsAt: true, active: true, options: true, lastSeenAt: true },
    });
    return rows as SiteRow[];
});

/** Drop this process's copy; call after every write from the dashboard. */
export const clearWidgetSitesCache = () => sites.clear();

export type LicenseVerdict =
    | { ok: true; site: SiteRow }
    | { ok: false; reason: DenyReason; site: SiteRow | null };

/**
 * May the widget run on `host` now? A host can be listed on more than one row
 * (e.g. last year's term and this year's): any row that allows it wins, otherwise
 * the most recently started row explains the refusal.
 */
export async function checkLicense(host: string, now: Date = new Date()): Promise<LicenseVerdict> {
    const clean = normalizeHost(host);
    const matching = clean ? (await sites.get()).filter((s) => domainsCover(s.domains, host)) : [];
    if (matching.length === 0) return { ok: false, reason: "unknown_site", site: null };

    const allowed = matching.filter((s) => denyReason(s, now) === null);
    if (allowed.length > 0) {
        // The row that runs longest (open-ended counts as longest).
        allowed.sort((a, b) => (b.endsAt?.getTime() ?? Infinity) - (a.endsAt?.getTime() ?? Infinity));
        return { ok: true, site: allowed[0] };
    }
    matching.sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
    const site = matching[0];
    return { ok: false, reason: denyReason(site, now) as Exclude<DenyReason, "unknown_site">, site };
}

const lastStamped = new Map<string, number>();

/** Record that the site asked for its licence: at most one write an hour per row, never blocks the answer. */
export function stampSeen(site: SiteRow, now: Date = new Date()): void {
    const t = now.getTime();
    const last = Math.max(lastStamped.get(site.id) ?? 0, site.lastSeenAt?.getTime() ?? 0);
    if (t - last < SEEN_EVERY_MS) return;
    lastStamped.set(site.id, t);
    mysql.widgetSite
        .update({ where: { id: site.id }, data: { lastSeenAt: now } })
        .catch((e: unknown) => {
            lastStamped.delete(site.id);
            console.error("[widget-license] lastSeenAt not saved:", e instanceof Error ? e.message : e);
        });
}
