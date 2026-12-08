// Blog helpers shared by the public pages, the dashboard editor and the API routes.

/** Prisma filter for articles visitors may see: anything whose publish time has come. */
export const publishedWhere = (now: Date = new Date()) => ({ publishedAt: { lte: now } });

/** Sections in their saved position; older sections without `order` keep creation order. */
export const SECTION_ORDER = [{ order: "asc" as const }, { id: "asc" as const }];

/**
 * An article with no sections is only its title + intro paragraph — too thin to index.
 * (Audit 2026-11-28: 39 such stubs, published Jul → Oct 2026 when the daily publisher's
 * sections never arrived.) Such articles get noindex,follow and stay out of the sitemap.
 */
export function isThinArticle(article: { Section?: readonly unknown[] | null }): boolean {
    return (article.Section?.length ?? 0) === 0;
}

export const isScheduled =(publishedAt: Date | string | null | undefined, now: Date = new Date()) =>
    !!publishedAt && new Date(publishedAt).getTime() > now.getTime();

/**
 * Article title for the <title> tag. Search engines cut (and Bing flags) titles over ~70
 * characters, so long ones end at the last whole word with "…". The H1 and social cards
 * keep the full title.
 */
export function seoTitle(title: string, max = 65): string {
    const clean = title.trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max);
    const space = cut.lastIndexOf(" ");
    return (space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s:|,،\-–—?؟]+$/, "") + "…";
}

type JsonLdArticle = {
    id: string; slug: string | null; img: string; publishedAt: Date | null;
    title: string; titleEn: string | null; content: string; contentEn: string | null;
    metaDesc: string | null; metaDescEn: string | null;
};

const SITE = "https://www.nitg-eg.com";

/**
 * BlogPosting + BreadcrumbList JSON-LD, so search engines and AI answers know what the
 * article is, who published it and when, and where it sits in the site.
 */
export function articleJsonLd(article: JsonLdArticle, locale: string) {
    const isAr = locale === "ar";
    const url = `${SITE}/${locale}/blog/${encodeURIComponent(article.slug ?? article.id)}`;
    const title = isAr ? article.title : (article.titleEn || article.title);
    const description = isAr
        ? (article.metaDesc || stripRichText(article.content).slice(0, 155))
        : (article.metaDescEn || stripRichText(article.contentEn || article.content).slice(0, 155));
    const org = { "@type": "Organization", name: "N.I.T Egypt", url: SITE };
    const crumbs = [
        [isAr ? "الرئيسية" : "Home", `${SITE}/${locale}`],
        [isAr ? "المدونة" : "Blog", `${SITE}/${locale}/blog`],
        [title, url],
    ];
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BlogPosting",
                headline: seoTitle(title, 110),
                description,
                image: article.img.startsWith("/") ? `${SITE}${article.img}` : article.img,
                datePublished: article.publishedAt?.toISOString(),
                dateModified: article.publishedAt?.toISOString(),
                inLanguage: isAr ? "ar" : "en",
                url,
                mainEntityOfPage: { "@type": "WebPage", "@id": url },
                author: org,
                publisher: { ...org, logo: { "@type": "ImageObject", url: `${SITE}/og-image.png` } },
            },
            {
                "@type": "BreadcrumbList",
                itemListElement: crumbs.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
            },
        ],
    };
}

/**
 * Parse an optional publish time sent by the dashboard (ISO string).
 * `undefined` → not sent, `null` → invalid.
 */
export function parsePublishedAt(value: FormDataEntryValue | string | null | undefined): Date | null | undefined {
    if (value == null || value === "") return undefined;
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d;
}

export type RichToken =
    | { type: "text"; value: string }
    | { type: "link"; label: string; href: string; external: boolean }
    | { type: "break" };

// [label](href) — label without brackets, href without spaces or parentheses.
const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** Site-relative paths ("/ar/blog/x") and http(s) URLs only; anything else stays plain text. */
export function safeHref(href: string): { href: string; external: boolean } | null {
    if (href.startsWith("/") && !href.startsWith("//")) return { href, external: false };
    if (/^https?:\/\/[^\s]+$/i.test(href)) return { href, external: true };
    return null;
}

/** Split article text into plain text, links written as [label](href), and line breaks. */
export function parseRichText(text: string | null | undefined): RichToken[] {
    const out: RichToken[] = [];
    const pushText = (s: string) => {
        s.split("\n").forEach((part, i) => {
            if (i > 0) out.push({ type: "break" });
            if (part) out.push({ type: "text", value: part });
        });
    };
    if (!text) return out;
    let last = 0;
    const re = new RegExp(LINK.source, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
        const safe = safeHref(m[2]);
        if (!safe) continue;
        pushText(text.slice(last, m.index));
        out.push({ type: "link", label: m[1], ...safe });
        last = m.index + m[0].length;
    }
    pushText(text.slice(last));
    return out;
}

/** Plain text for excerpts and meta descriptions: links keep their label, breaks become spaces. */
export function stripRichText(text: string | null | undefined): string {
    return parseRichText(text)
        .map((t) => (t.type === "text" ? t.value : t.type === "link" ? t.label : " "))
        .join("")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * A slug as one RFC 3986 path segment: Arabic and other non-ASCII letters
 * percent-encoded, and a slug that is already percent-encoded left as it is
 * (decoded first, so it is never encoded twice). For sitemap / feed URLs.
 */
export function slugSegment(slug: string): string {
    let decoded = slug;
    try { decoded = decodeURIComponent(slug); } catch { /* not valid %-encoding — encode as is */ }
    return encodeURIComponent(decoded);
}
