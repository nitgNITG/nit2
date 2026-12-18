/**
 * Cloudflare keeps a copy of the public pages (the "www pages" Cache Rule, which follows the
 * page's own Cache-Control: s-maxage=3600 for the ISR pages, nothing for the rest). After an
 * edit from the dashboard Next rebuilds the page on its next request (revalidateTag /
 * revalidatePath), but Cloudflare would keep serving its old copy for up to an hour, so every
 * public-content write calls purgeCdn() next to its revalidate call.
 *
 * - Purges the whole site host (CDN_PURGE_HOST, else the host of NEXT_PUBLIC_BASE_URL): every
 *   page, both languages, the sitemap. The hashed /_next/static files come back from nginx's
 *   own cache, so a full purge costs little.
 * - Debounced: one purge PURGE_DELAY_MS after the last call. A burst of edits (reordering
 *   projects) is one API call, and the delay lets Next record the revalidation first, so the
 *   copy Cloudflare fetches next is the new page.
 * - Off unless CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN (a token with only "Zone → Cache
 *   Purge" on nitg-eg.com) are set, as on dev and in tests. Never throws: a failed purge only
 *   means the old copy lives until its hour is up.
 */
const API = "https://api.cloudflare.com/client/v4";
export const PURGE_DELAY_MS = 3_000;

let timer: ReturnType<typeof setTimeout> | null = null;

function purgeHost(): string | null {
    const explicit = process.env.CDN_PURGE_HOST?.trim();
    if (explicit) return explicit;
    try {
        return new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.nitg-eg.com").host;
    } catch {
        return null;
    }
}

async function callPurge(zone: string, token: string, body: object): Promise<boolean> {
    const res = await fetch(`${API}/zones/${encodeURIComponent(zone)}/purge_cache`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; errors?: { message?: string }[] } | null;
    if (res.ok && json?.success) return true;
    console.error("[cdn purge] Cloudflare refused", JSON.stringify(body), res.status, json?.errors?.map((e) => e.message).join("; "));
    return false;
}

/** Purge now (not debounced). Returns whether Cloudflare confirmed it. */
export async function purgeCdnNow(): Promise<boolean> {
    const zone = process.env.CLOUDFLARE_ZONE_ID?.trim();
    const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
    const host = purgeHost();
    if (!zone || !token || !host) return false;
    try {
        if (await callPurge(zone, token, { hosts: [host] })) return true;
        // Purge by hostname should work on every plan; if this zone's plan refuses it, clear
        // the whole zone instead (also dev's copies and the static files, which come back).
        return await callPurge(zone, token, { purge_everything: true });
    } catch (e) {
        console.error("[cdn purge] failed", e);
        return false;
    }
}

/** Ask for a purge after the current edit (debounced, fire-and-forget). */
export function purgeCdn(): void {
    if (!process.env.CLOUDFLARE_ZONE_ID || !process.env.CLOUDFLARE_API_TOKEN) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
        timer = null;
        void purgeCdnNow();
    }, PURGE_DELAY_MS);
    // Never keep a script or test process alive just for this.
    (timer as { unref?: () => void }).unref?.();
}
