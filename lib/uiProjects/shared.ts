// Virtual UI/UX: static HTML mockups (a folder of pages, css, js and images) that the
// admin uploads from the dashboard and shares with a client at
//   /<locale>/our-projects/<slug>/ui/<path inside the folder>
// This file has no Node imports: the dashboard (browser) and the API both use it.

/** Lower-case letters, digits and dashes; it is the project's part of the link. */
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;

/** Names the API already uses under /api/ui-projects/. */
const RESERVED = new Set(["upload", "commit"]);

export const isSlug = (s: unknown): s is string => typeof s === "string" && SLUG_RE.test(s) && !RESERVED.has(s);

/** "BENU Mockup 2" -> "benu-mockup-2" (what the slug box does as you type). */
export function toSlug(input: string): string {
    return input
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+/, "")
        .slice(0, 50);
}

/** The files a mockup may contain, and what they are served as. Anything else is skipped. */
export const CONTENT_TYPES: Record<string, string> = {
    html: "text/html; charset=utf-8",
    htm: "text/html; charset=utf-8",
    css: "text/css; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    mjs: "text/javascript; charset=utf-8",
    json: "application/json; charset=utf-8",
    map: "application/json; charset=utf-8",
    txt: "text/plain; charset=utf-8",
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    ico: "image/x-icon",
    woff: "font/woff",
    woff2: "font/woff2",
    ttf: "font/ttf",
    otf: "font/otf",
    mp4: "video/mp4",
    webm: "video/webm",
    mp3: "audio/mpeg",
    pdf: "application/pdf",
};

export const extOf = (p: string) => {
    const name = p.slice(p.lastIndexOf("/") + 1);
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

export const isPage = (p: string) => /\.html?$/i.test(p);

/** Largest single file we accept. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/**
 * A path inside the uploaded folder, cleaned: forward slashes, no empty / "." / ".."
 * parts, no hidden files or OS junk (.DS_Store, __MACOSX, Thumbs.db), and a known
 * file type. Returns null for anything that must not be stored.
 */
export function cleanPath(raw: string): string | null {
    if (typeof raw !== "string" || raw.includes("\0")) return null;
    const parts = raw.replace(/\\/g, "/").split("/").filter((p) => p !== "");
    if (!parts.length || parts.length > 20) return null;
    for (const p of parts) {
        if (p === "." || p === ".." || p.startsWith(".") || p === "__MACOSX" || p.length > 120) return null;
        if (/^(thumbs\.db|desktop\.ini)$/i.test(p)) return null;
        if (/[<>:"|?*\x00-\x1f]/.test(p)) return null;
    }
    const clean = parts.join("/");
    return CONTENT_TYPES[extOf(clean)] ? clean : null;
}

/**
 * Cleans every path and, when every file sits inside the same top folder (a zipped
 * "Mockup" folder, or the folder picked in the browser), drops that folder so its
 * contents become the project root: "Mockup/guest/index.html" -> "guest/index.html".
 * Returns the kept files (with their new path) and how many were skipped.
 */
export function prepareFiles<T>(entries: { path: string; data: T }[]): { files: { path: string; data: T }[]; skipped: number } {
    const kept = entries
        .map((e) => ({ path: cleanPath(e.path), data: e.data }))
        .filter((e): e is { path: string; data: T } => e.path !== null);
    let files = kept;
    const first = kept[0]?.path.split("/")[0];
    if (first && kept.every((e) => e.path.includes("/") && e.path.split("/")[0] === first)) {
        files = kept.map((e) => ({ path: e.path.slice(first.length + 1), data: e.data }));
    }
    return { files, skipped: entries.length - kept.length };
}

/** The page a link should open first: index.html at the root, else the first folder's index.html, else the first page. */
export function entryPage(pages: string[]): string | null {
    if (pages.includes("index.html")) return "index.html";
    const sorted = [...pages].sort();
    return sorted.find((p) => /^[^/]+\/index\.html$/.test(p)) ?? sorted[0] ?? null;
}

/**
 * Splits an upload into requests of up to ~4 MB or 40 files, so a big project never
 * hits the server's request-size limit. A file larger than that goes alone.
 */
export function batches<T extends { data: { size: number } }>(files: T[], maxBytes = 4 * 1024 * 1024, maxFiles = 40): T[][] {
    const out: T[][] = [];
    let cur: T[] = [];
    let size = 0;
    for (const f of files) {
        if (cur.length && (size + f.data.size > maxBytes || cur.length >= maxFiles)) {
            out.push(cur);
            cur = [];
            size = 0;
        }
        cur.push(f);
        size += f.data.size;
    }
    if (cur.length) out.push(cur);
    return out;
}

/**
 * One link per top-level folder (guest, student, admin…), each opening that folder's
 * index.html, or its first page when it has none. Pages at the project root come
 * first, with folder "". A folder gets a link as soon as it is uploaded.
 */
export function folderLinks(pages: string[]): { folder: string; page: string; pages: number }[] {
    const groups = new Map<string, string[]>();
    for (const page of [...pages].sort()) {
        const folder = page.includes("/") ? page.slice(0, page.indexOf("/")) : "";
        groups.set(folder, [...(groups.get(folder) ?? []), page]);
    }
    return Array.from(groups)
        .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)))
        .map(([folder, list]) => {
            const index = folder ? `${folder}/index.html` : "index.html";
            return { folder, page: list.includes(index) ? index : list[0], pages: list.length };
        });
}

/** The link a client opens. */
export const projectUrl = (origin: string, slug: string, page = "") =>
    `${origin.replace(/\/+$/, "")}/ar/our-projects/${slug}/ui/${page}`;

export type UiProject = {
    slug: string;
    updatedAt: string;
    files: number;
    bytes: number;
    /** Every .html file, relative to the project root, sorted. */
    pages: string[];
};
