// Roll-up of PageView rows for the dashboard "Traffic & Search" page: totals, daily series and
// the breakdowns (source, country, page) for the chosen period AND the one before it, plus the
// plain-language "what changed" list. Pure: the route reads the rows, this does the sums.

export type TrafficRow = {
    createdAt: Date | string;
    page: string;
    entry: boolean;
    sid?: string | null;
    sourceGroup: string;
    source: string;
    country?: string | null;
};

export type Pair = { key: string; current: number; previous: number };
export type Totals = { pageviews: number; visits: number };

export type TrafficStats = {
    days: number;
    current: Totals;
    previous: Totals;
    /** The first stored view: before this there is nothing to compare with. */
    trackingSince: string | null;
    comparable: boolean;
    daily: { date: string; pageviews: number; visits: number }[];
    groups: Pair[];
    sources: (Pair & { group: string })[];
    countries: Pair[];
    pages: Pair[];
    landing: Pair[];
};

export const DAY_MS = 86_400_000;

/** yyyy-mm-dd in Cairo time (the team's day). */
export function cairoDay(d: Date): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

const inc = (m: Map<string, Pair>, key: string, which: "current" | "previous") => {
    const p = m.get(key) ?? { key, current: 0, previous: 0 };
    p[which]++;
    m.set(key, p);
};
const top = (m: Map<string, Pair>, n: number) =>
    Array.from(m.values()).sort((a, b) => b.current - a.current || b.previous - a.previous || a.key.localeCompare(b.key)).slice(0, n);

export function aggregateTraffic(rows: TrafficRow[], opts: { now: Date; days: number; topN?: number }): TrafficStats {
    const { now, days, topN = 15 } = opts;
    const curStart = now.getTime() - days * DAY_MS;
    const prevStart = curStart - days * DAY_MS;
    const current: Totals = { pageviews: 0, visits: 0 };
    const previous: Totals = { pageviews: 0, visits: 0 };
    const daily = new Map<string, { date: string; pageviews: number; visits: number }>();
    for (let i = days - 1; i >= 0; i--) {
        const date = cairoDay(new Date(now.getTime() - i * DAY_MS));
        daily.set(date, { date, pageviews: 0, visits: 0 });
    }
    const groups = new Map<string, Pair>(), sources = new Map<string, Pair>(), countries = new Map<string, Pair>();
    const pages = new Map<string, Pair>(), landing = new Map<string, Pair>();
    const sourceGroup = new Map<string, string>();
    let first: number | null = null;

    for (const r of rows) {
        const t = new Date(r.createdAt).getTime();
        if (first === null || t < first) first = t;
        const which = t >= curStart && t <= now.getTime() ? "current" : t >= prevStart && t < curStart ? "previous" : null;
        if (!which) continue;
        const tot = which === "current" ? current : previous;
        tot.pageviews++;
        inc(pages, r.page, which);
        if (which === "current") {
            const d = daily.get(cairoDay(new Date(t)));
            if (d) { d.pageviews++; if (r.entry) d.visits++; }
        }
        if (!r.entry) continue;
        tot.visits++;
        inc(groups, r.sourceGroup, which);
        inc(sources, r.source, which);
        sourceGroup.set(r.source, r.sourceGroup);
        inc(countries, r.country || "??", which);
        inc(landing, r.page, which);
    }
    return {
        days, current, previous,
        trackingSince: first === null ? null : new Date(first).toISOString(),
        // A comparison only means something when tracking already ran for the whole earlier period.
        comparable: first !== null && first <= prevStart + DAY_MS,
        daily: Array.from(daily.values()),
        groups: top(groups, 10),
        sources: top(sources, topN).map((p) => ({ ...p, group: sourceGroup.get(p.key) ?? "referral" })),
        countries: top(countries, topN),
        pages: top(pages, topN),
        landing: top(landing, topN),
    };
}

export type Mover = { dimension: "source" | "group" | "country" | "landing"; key: string; current: number; previous: number; delta: number };

/**
 * The biggest changes between the two periods, by absolute change: what a person reads as
 * "why did visits go up / down". Small noise (fewer than `minDelta` visits) is left out.
 */
export function explainChanges(stats: TrafficStats, minDelta = 3, limit = 6): { totalDelta: number; totalPct: number | null; movers: Mover[] } {
    const totalDelta = stats.current.visits - stats.previous.visits;
    const totalPct = stats.previous.visits > 0 ? Math.round((totalDelta / stats.previous.visits) * 100) : null;
    const all: Mover[] = [];
    const add = (dimension: Mover["dimension"], list: Pair[]) => {
        for (const p of list) all.push({ dimension, key: p.key, current: p.current, previous: p.previous, delta: p.current - p.previous });
    };
    add("source", stats.sources);
    add("country", stats.countries);
    add("landing", stats.landing);
    const movers = all.filter((m) => Math.abs(m.delta) >= minDelta).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, limit);
    return { totalDelta, totalPct, movers };
}

const arrow = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/**
 * The "why" in plain sentences for the dashboard: the overall move, the biggest movers, and the
 * articles that went live in the period. It only states what the numbers show — a correlation,
 * not a proof — and says so when there is nothing to compare with yet.
 */
export function summarizeChanges(
    stats: Pick<TrafficStats, "days" | "current" | "previous" | "comparable" | "trackingSince">,
    changes: ReturnType<typeof explainChanges>,
    articles: { title: string; publishedAt: Date | string }[] = [],
): string[] {
    const out: string[] = [];
    if (!stats.trackingSince) return ["No visits have been recorded yet. Counting starts the first time a visitor opens a page after this version is live."];
    if (!stats.comparable) {
        const from = new Date(new Date(stats.trackingSince).getTime() + stats.days * DAY_MS).toISOString().slice(0, 10);
        out.push(`Counting started on ${stats.trackingSince.slice(0, 10)}, so there is no earlier period to compare with yet. The comparison appears from ${from}.`);
        return out;
    }
    const { totalDelta, totalPct } = changes;
    if (totalDelta === 0) out.push(`Visits are flat: ${stats.current.visits} in the last ${stats.days} days, the same as the ${stats.days} before.`);
    else out.push(`Visits went ${totalDelta > 0 ? "up" : "down"}${totalPct === null ? "" : ` ${Math.abs(totalPct)}%`}: ${stats.current.visits} in the last ${stats.days} days against ${stats.previous.visits} in the ${stats.days} before.`);
    for (const m of changes.movers) {
        const what = m.dimension === "source" ? `from ${m.key}` : m.dimension === "country" ? `from ${m.key === "??" ? "unknown country" : m.key}` : `landing on ${m.key}`;
        out.push(`${arrow(m.delta)} visits ${what} (${m.previous} → ${m.current}).`);
    }
    if (articles.length) {
        out.push(`${articles.length} article${articles.length > 1 ? "s" : ""} went live in this period (${articles.slice(0, 3).map((a) => a.title).join("، ")}${articles.length > 3 ? "…" : ""}). Search visits to a new article usually start a few days after Google indexes it.`);
    }
    return out;
}
