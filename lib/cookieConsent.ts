/**
 * Cookie consent for UK / EU visitors (decision 2026-11-30). GA4 starts "denied" there
 * (Consent Mode v2, lib/seoIntegrations.ts); this is how a visitor says yes or no.
 * No CDN country header on this server, so who sees the banner is decided by the
 * browser time zone. Only analytics_storage is ever granted — ad signals stay denied.
 */
export const CONSENT_KEY = "nit_consent";
export const OPEN_SETTINGS_EVENT = "nit:cookie-settings";
export type ConsentChoice = "granted" | "denied";

// The EEA's Atlantic islands use Atlantic/* zones; everything in Europe/* is shown the
// banner (UK, EU, EEA, CH — and a few non-EEA European zones, which is harmless).
const ATLANTIC_EEA = new Set(["Atlantic/Reykjavik", "Atlantic/Canary", "Atlantic/Madeira", "Atlantic/Azores", "Atlantic/Faroe"]);

export function needsConsentBanner(timeZone: string | undefined): boolean {
    if (!timeZone) return false;
    return timeZone.startsWith("Europe/") || ATLANTIC_EEA.has(timeZone);
}

export function readConsent(storage: Storage | null): ConsentChoice | null {
    try {
        const v = JSON.parse(storage?.getItem(CONSENT_KEY) ?? "null") as { choice?: string } | null;
        return v?.choice === "granted" || v?.choice === "denied" ? v.choice : null;
    } catch {
        return null;
    }
}

export function saveConsent(storage: Storage | null, choice: ConsentChoice): void {
    try { storage?.setItem(CONSENT_KEY, JSON.stringify({ choice, at: Date.now() })); } catch { /* storage blocked */ }
    const gtag = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
    if (typeof gtag === "function") gtag("consent", "update", { analytics_storage: choice });
}

/** Inline snippet for the GA bootstrap: re-apply a stored "granted" right after the defaults. */
export const STORED_CONSENT_SNIPPET =
    `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(CONSENT_KEY)})||'null');` +
    `if(c&&c.choice==='granted'){gtag('consent','update',{analytics_storage:'granted'});}}catch(e){}`;
