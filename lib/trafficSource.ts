// Where a visit came from, from the two things the browser tells us: the referrer host and
// the UTM tags. Pure (shared by the server route and the tests). The AI group is the one the
// dashboard was asked for: visits that arrive from ChatGPT, Gemini, Perplexity, Copilot, Claude…

export type SourceGroup = "search" | "social" | "ai" | "paid" | "referral" | "direct";
export type Source = { group: SourceGroup; source: string };

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");

// [match on the bare host (equal or ends with "." + it), label]
const AI: Array<[string, string]> = [
    ["chatgpt.com", "ChatGPT"], ["chat.openai.com", "ChatGPT"], ["openai.com", "ChatGPT"],
    ["perplexity.ai", "Perplexity"], ["gemini.google.com", "Gemini"], ["bard.google.com", "Gemini"],
    ["copilot.microsoft.com", "Copilot"], ["copilot.com", "Copilot"], ["claude.ai", "Claude"],
    ["chat.deepseek.com", "DeepSeek"], ["deepseek.com", "DeepSeek"], ["grok.com", "Grok"],
    ["you.com", "You.com"], ["phind.com", "Phind"], ["poe.com", "Poe"], ["meta.ai", "Meta AI"],
];
const SEARCH: Array<[string, string]> = [
    ["bing.com", "Bing"], ["duckduckgo.com", "DuckDuckGo"], ["yahoo.com", "Yahoo"], ["yandex.com", "Yandex"],
    ["yandex.ru", "Yandex"], ["baidu.com", "Baidu"], ["ecosia.org", "Ecosia"], ["search.brave.com", "Brave Search"],
];
const SOCIAL: Array<[string, string]> = [
    ["facebook.com", "Facebook"], ["fb.com", "Facebook"], ["fb.me", "Facebook"], ["instagram.com", "Instagram"],
    ["linkedin.com", "LinkedIn"], ["lnkd.in", "LinkedIn"], ["twitter.com", "X"], ["x.com", "X"], ["t.co", "X"],
    ["youtube.com", "YouTube"], ["youtu.be", "YouTube"], ["whatsapp.com", "WhatsApp"], ["wa.me", "WhatsApp"],
    ["t.me", "Telegram"], ["telegram.org", "Telegram"], ["tiktok.com", "TikTok"], ["pinterest.com", "Pinterest"],
    ["reddit.com", "Reddit"],
];

const matches = (host: string, needle: string) => host === needle || host.endsWith("." + needle);
const lookup = (host: string, table: Array<[string, string]>) => table.find(([n]) => matches(host, n))?.[1];

/** utm_source values people use for the same places (ChatGPT itself adds utm_source=chatgpt.com). */
function fromUtmName(name: string): Source | null {
    const n = name.toLowerCase().trim();
    const host = bare(n);
    const ai = lookup(host, AI) ?? (/^(chatgpt|openai|perplexity|gemini|copilot|claude|deepseek|grok)$/.test(n)
        ? { chatgpt: "ChatGPT", openai: "ChatGPT", perplexity: "Perplexity", gemini: "Gemini", copilot: "Copilot", claude: "Claude", deepseek: "DeepSeek", grok: "Grok" }[n] : undefined);
    if (ai) return { group: "ai", source: ai };
    if (/^google(\.|$)/.test(host) || n === "google") return { group: "search", source: "Google" };
    const s = lookup(host, SEARCH) ?? lookup(`${n}.com`, SEARCH);
    if (s) return { group: "search", source: s };
    const so = lookup(host, SOCIAL) ?? lookup(`${n}.com`, SOCIAL);
    if (so) return { group: "social", source: so };
    return null;
}

export function classifySource(input: { referrerHost?: string | null; utmSource?: string | null; utmMedium?: string | null; ownHosts?: string[] }): Source {
    const medium = (input.utmMedium ?? "").toLowerCase();
    const paid = /^(cpc|ppc|paid|paidsearch|paid_social|display|banner)$/.test(medium);
    const utm = input.utmSource?.trim();
    if (utm) {
        const named = fromUtmName(utm);
        if (paid) return { group: "paid", source: named?.source ?? utm.slice(0, 40) };
        if (named) return named;
    }
    const raw = input.referrerHost?.trim();
    if (!raw) return utm ? { group: paid ? "paid" : "referral", source: utm.slice(0, 40) } : { group: "direct", source: "Direct" };
    const host = bare(raw);
    // Android's Google app sends android-app://com.google.android.googlequicksearchbox as the referrer.
    if (/^com\.google\.android\.(googlequicksearchbox|apps\.searchlite)$/.test(host) || /^google\.[a-z.]+$/.test(host) || host === "google.com") {
        return paid ? { group: "paid", source: "Google" } : { group: "search", source: "Google" };
    }
    const ai = lookup(host, AI);
    if (ai) return { group: "ai", source: ai };
    const search = lookup(host, SEARCH);
    if (search) return { group: paid ? "paid" : "search", source: search };
    const social = lookup(host, SOCIAL);
    if (social) return { group: paid ? "paid" : "social", source: social };
    if ((input.ownHosts ?? []).some((h) => matches(host, bare(h)))) return { group: "direct", source: "Direct" };
    return { group: "referral", source: host.slice(0, 60) };
}

// Crawlers and monitors that run JavaScript (Googlebot renders pages). Their visits aren't people.
const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|lighthouse|pagespeed|pingdom|uptime|monitor|gtmetrix|chrome-lighthouse|python-requests|curl\/|wget|go-http|java\/|axios|node-fetch|preview/i;
export const isBotUserAgent = (ua: string | null | undefined): boolean => !ua || BOT.test(ua);

/** The two-letter country Cloudflare adds (CF-IPCountry); "XX" = unknown, "T1" = Tor. */
export function countryFromHeaders(h: { get(name: string): string | null }): string | undefined {
    const c = (h.get("cf-ipcountry") ?? "").trim().toUpperCase();
    return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : undefined;
}
