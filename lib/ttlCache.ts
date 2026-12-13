// A tiny per-process cache for hot settings reads (e.g. on every public page view).
// One value, kept `ttlMs`; concurrent callers share one in-flight load. A value
// `keep` rejects (e.g. a fallback after a DB error) is returned but not kept.
// Each Node process has its own copy: after `clear()` here, other processes see
// a change within `ttlMs`.
export function ttlCache<T>(ttlMs: number, load: () => Promise<T>, keep: (v: T) => boolean = () => true) {
    let value: { v: T; at: number } | null = null;
    let inflight: Promise<T> | null = null;
    let generation = 0;

    async function get(): Promise<T> {
        if (value && Date.now() - value.at < ttlMs) return value.v;
        if (inflight) return inflight;
        const gen = generation;
        inflight = load()
            .then((v) => {
                // A clear() during the load means the value may already be stale.
                if (gen === generation && keep(v)) value = { v, at: Date.now() };
                return v;
            })
            .finally(() => { if (gen === generation) inflight = null; });
        return inflight;
    }

    function clear() {
        generation++;
        value = null;
        inflight = null;
    }

    return { get, clear };
}
