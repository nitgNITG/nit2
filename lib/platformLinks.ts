// Our platforms: validation and layout helpers shared by the API, the public page,
// the dashboard and the PDF document. Client-safe (no server imports).

export type PlatformLinkRow = {
    id: string;
    nameAr: string;
    nameEn?: string | null;
    descriptionAr: string;
    descriptionEn?: string | null;
    img: string;
    webUrl?: string | null;
    androidUrl?: string | null;
    iosUrl?: string | null;
    types?: string[];
    category?: string | null;
    country?: string | null;
    status?: string | null;
    partnerAr?: string | null;
    partnerEn?: string | null;
    order: number;
    visible: boolean;
};

export const CATEGORIES = [
    { value: "education", ar: "التعليم الإلكتروني", en: "E-Learning" },
    { value: "ecommerce", ar: "التجارة الإلكترونية", en: "E-Commerce" },
    { value: "simulation", ar: "محاكاة Unity ثلاثية الأبعاد", en: "3D Unity Simulations" },
    { value: "games", ar: "الألعاب", en: "Games" },
    { value: "meetings", ar: "الاجتماعات المرئية", en: "Video Meetings" },
] as const;
export type Category = (typeof CATEGORIES)[number]["value"];
export const isCategory = (v: unknown): v is Category => CATEGORIES.some((c) => c.value === v);

/** Heading of a group in the document; platforms with no category yet are "other". */
export function categoryLabel(category: string | null | undefined, locale: string) {
    const found = CATEGORIES.find((c) => c.value === category);
    if (!found) return locale === "en" ? "Other projects" : "مشروعات أخرى";
    return locale === "en" ? found.en : found.ar;
}

/** `first`'s group leads, then the others as listed above, then unclassified; each keeps its saved order. */
export function categoryFirst<T extends { category?: string | null }>(items: T[], first: Category): T[] {
    const rank = (p: T) => {
        if (p.category === first) return -1;
        const at = CATEGORIES.findIndex((c) => c.value === p.category);
        return at < 0 ? CATEGORIES.length : at;
    };
    return [...items].sort((a, b) => rank(a) - rank(b)); // Array sort is stable
}

/** A country needs its flag in public/flags/<code>.svg. */
export const COUNTRIES = {
    eg: { ar: "مصر", en: "Egypt" },
    sa: { ar: "السعودية", en: "Saudi Arabia" },
    kw: { ar: "الكويت", en: "Kuwait" },
    gb: { ar: "بريطانيا", en: "United Kingdom" },
    ca: { ar: "كندا", en: "Canada" },
} as const;
export type Country = keyof typeof COUNTRIES;
export const isCountry = (v: unknown): v is Country => typeof v === "string" && Object.prototype.hasOwnProperty.call(COUNTRIES, v);
export const MAX_PARTNER = 100;

export const MAX_NAME = 80;
/** A PDF card has a fixed height, so a longer description would be cut off. */
export const MAX_DESCRIPTION = 280;
/** Cards on one A4 page of the document. */
export const PER_PAGE = 3;

export type PlatformLinkInput = Pick<PlatformLinkRow,
    "nameAr" | "nameEn" | "descriptionAr" | "descriptionEn" | "webUrl" | "androidUrl" | "iosUrl" | "country" | "status" | "partnerAr" | "partnerEn" | "visible"> & { types: string[] };

/** "" → null, "example.com" → https://example.com, anything but http(s) → undefined (invalid). */
export function normalizeUrl(raw: string): string | null | undefined {
    const value = raw.trim();
    if (!value) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    try {
        const url = new URL(withScheme);
        if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
        if (!url.hostname.includes(".")) return undefined;
        return url.href;
    } catch {
        return undefined;
    }
}

/** `saved`: the descriptions already stored. An older, longer one is kept as long as it isn't edited. */
export function parsePlatformLink(
    get: (key: string) => unknown,
    saved: { description?: string | null; descriptionEn?: string | null } = {},
): { data: PlatformLinkInput } | { error: string } {
    const text = (key: string) => {
        const v = get(key);
        return typeof v === "string" ? v.trim() : "";
    };
    const nameAr = text("nameAr");
    const nameEn = text("nameEn");
    const descriptionAr = text("descriptionAr");
    const descriptionEn = text("descriptionEn");
    if (!nameAr) return { error: "Arabic name is required" };
    if (!descriptionAr) return { error: "Arabic description is required" };
    if (nameAr.length > MAX_NAME || nameEn.length > MAX_NAME) return { error: `Name is limited to ${MAX_NAME} characters` };
    // A form sends a textarea's line breaks as CRLF.
    const plain = (v?: string | null) => (v ?? "").replace(/\r\n/g, "\n").trim();
    const tooLong = (value: string, old?: string | null) => value.length > MAX_DESCRIPTION && plain(value) !== plain(old);
    if (tooLong(descriptionAr, saved.description) || tooLong(descriptionEn, saved.descriptionEn))
        return { error: `Description is limited to ${MAX_DESCRIPTION} characters` };
    let types: string[] = [];
    try {
        const list: unknown = JSON.parse(text("types") || "[]");
        if (Array.isArray(list)) types = Array.from(new Set(list.filter((t): t is string => typeof t === "string" && !!t.trim())));
    } catch { /* reported below */ }
    if (!types.length) return { error: "Choose at least one type" };
    const country = text("country");
    if (country && !isCountry(country)) return { error: "Unknown country" };
    const partnerAr = text("partnerAr");
    const partnerEn = text("partnerEn");
    if (partnerAr.length > MAX_PARTNER || partnerEn.length > MAX_PARTNER)
        return { error: `Partner is limited to ${MAX_PARTNER} characters` };
    const status = text("status") === "development" ? "development" : "live";
    const urls = {} as Pick<PlatformLinkInput, "webUrl" | "androidUrl" | "iosUrl">;
    for (const [key, label] of [["webUrl", "Web"], ["androidUrl", "Android"], ["iosUrl", "iOS"]] as const) {
        const url = normalizeUrl(text(key));
        if (url === undefined) return { error: `${label} link is not a valid web address` };
        urls[key] = url;
    }
    return {
        data: {
            nameAr, nameEn: nameEn || null, descriptionAr, descriptionEn: descriptionEn || null,
            ...urls, types, country: country || null, status,
            partnerAr: partnerAr || null, partnerEn: partnerEn || null, visible: text("visible") !== "false",
        },
    };
}

/** Name and description in the page language; English falls back to Arabic. */
export function localizePlatform(p: PlatformLinkRow, locale: string) {
    const en = locale === "en";
    return {
        name: (en && p.nameEn) || p.nameAr,
        description: (en && p.descriptionEn) || p.descriptionAr,
        partner: (en && p.partnerEn) || p.partnerAr || "",
    };
}

export function paginate<T>(items: T[], perPage = PER_PAGE): T[][] {
    const pages: T[][] = [];
    for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage));
    return pages;
}

/** Project type → the group its badge and PDF heading come from; the first match wins. */
const TYPE_CATEGORY: [string, Category][] = [
    ["ecommerce", "ecommerce"], ["unity-simulations", "simulation"], ["games", "games"], ["meetings", "meetings"], ["lms", "education"],
];
export function categoryOf(types: string[]): Category | null {
    return TYPE_CATEGORY.find(([type]) => types.includes(type))?.[1] ?? null;
}

export type ProjectLink = { headerEn: string; headerAr: string; link: string };
type LinkKind = "webUrl" | "androidUrl" | "iosUrl";
const LINK_LABELS: Record<LinkKind, [string, string]> = {
    webUrl: ["Website", "الموقع الإلكتروني"], androidUrl: ["Google Play", "Google Play"], iosUrl: ["App Store", "App Store"],
};

function linkKind(url: string): LinkKind {
    try {
        const host = new URL(url).hostname;
        if (host === "play.google.com") return "androidUrl";
        if (host === "apps.apple.com" || host === "itunes.apple.com") return "iosUrl";
    } catch { /* a relative or broken address counts as a web link */ }
    return "webUrl";
}

/** The first link of each kind is the card's button; the rest (a second app, another store) stay on the project. */
function splitLinks(links: ProjectLink[]) {
    const picked: Partial<Record<LinkKind, ProjectLink>> = {};
    const others: ProjectLink[] = [];
    for (const l of links) {
        const kind = linkKind(l.link);
        if (picked[kind]) others.push(l);
        else picked[kind] = l;
    }
    return { picked, others };
}

export function mergeLinks(input: Pick<PlatformLinkInput, LinkKind>, current: ProjectLink[] = []): ProjectLink[] {
    const { picked, others } = splitLinks(current);
    const buttons = (Object.keys(LINK_LABELS) as LinkKind[]).flatMap((kind) => {
        const link = input[kind];
        if (!link) return [];
        const old = picked[kind];
        return [old?.link === link ? old : { headerEn: LINK_LABELS[kind][0], headerAr: LINK_LABELS[kind][1], link }];
    });
    return [...buttons, ...others.filter((o) => !buttons.some((b) => b.link === o.link))];
}

/** The form's fields as they are stored on a Project. */
export function toProjectData(input: PlatformLinkInput, current: ProjectLink[] = []) {
    const { nameAr, nameEn, descriptionAr, descriptionEn, webUrl, androidUrl, iosUrl, ...rest } = input;
    return {
        ...rest, title: nameAr, titleEn: nameEn, description: descriptionAr, descriptionEn,
        links: mergeLinks({ webUrl, androidUrl, iosUrl }, current),
    };
}

export type ProjectRecord = {
    id: string; img: string; title: string; titleEn?: string | null; description: string; descriptionEn?: string | null;
    types?: string[] | null; links?: ProjectLink[] | null; order?: number | null; visible?: boolean | null;
    country?: string | null; status?: string | null; partnerAr?: string | null; partnerEn?: string | null;
};

export function fromProject(p: ProjectRecord): PlatformLinkRow {
    const { picked } = splitLinks(p.links ?? []);
    const types = p.types ?? [];
    return {
        id: p.id, img: p.img, nameAr: p.title, nameEn: p.titleEn ?? null,
        descriptionAr: p.description, descriptionEn: p.descriptionEn ?? null,
        webUrl: picked.webUrl?.link ?? null, androidUrl: picked.androidUrl?.link ?? null, iosUrl: picked.iosUrl?.link ?? null,
        types, category: categoryOf(types), country: p.country ?? null, status: p.status ?? "live",
        partnerAr: p.partnerAr ?? null, partnerEn: p.partnerEn ?? null,
        order: p.order ?? 0, visible: p.visible !== false,
    };
}

/** The public page opened on one section: the link to send someone interested in it. */
export function sectionUrl(category: string | null | undefined, locale: string) {
    const type = TYPE_CATEGORY.find(([, c]) => c === category)?.[0];
    return `https://www.nitg-eg.com/${locale}/our-projects${type ? `?type=${type}` : ""}`;
}
