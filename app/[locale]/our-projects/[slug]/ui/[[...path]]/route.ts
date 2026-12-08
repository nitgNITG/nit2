import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { CONTENT_TYPES, entryPage, extOf } from "@/lib/uiProjects/shared";
import { describe, resolveFile } from "@/lib/uiProjects/server";

export const dynamic = "force-dynamic";

// The share link of a Virtual UI/UX project:
//   /ar/our-projects/benu/ui/guest/index.html  ->  <ui-projects>/benu/guest/index.html
// Pages load their css/js/images with relative paths, which land back here.
// Public: anyone with the link sees the project. Not indexed by search engines.

const BASE_HEADERS = {
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    // Re-uploads keep the same file names, so the browser checks for a newer copy each time.
    "Cache-Control": "no-cache",
};

const notFound = () => new NextResponse("Not found", { status: 404, headers: BASE_HEADERS });

export async function GET(req: NextRequest, { params }: { params: { locale: string; slug: string; path?: string[] } }) {
    const parts = params.path ?? [];
    const here = `/${params.locale}/our-projects/${params.slug}/ui`;
    const found = await resolveFile(params.slug, parts);

    if (!found) {
        // The bare project link opens its first page (e.g. guest/index.html).
        if (parts.length) return notFound();
        const project = await describe(params.slug).catch(() => null);
        const page = project && entryPage(project.pages);
        return page ? NextResponse.redirect(new URL(`${here}/${page}`, req.url), 307) : notFound();
    }
    // A folder link: send the browser to its index.html so the page's relative links resolve.
    if (found.isDir) return NextResponse.redirect(new URL(`${here}/${found.rel}`, req.url), 307);

    const stat = await fs.stat(found.file);
    const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
    const headers: Record<string, string> = {
        ...BASE_HEADERS,
        "Content-Type": CONTENT_TYPES[extOf(found.rel)],
        ETag: etag,
        "Last-Modified": stat.mtime.toUTCString(),
        "Accept-Ranges": "bytes",
    };
    if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });

    // Video and audio players ask for byte ranges (Safari will not play without them).
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (range && (range[1] || range[2])) {
        let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
        let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
        start = Math.max(0, start);
        end = Math.min(end, stat.size - 1);
        if (start > end) return new NextResponse(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${stat.size}` } });
        const fh = await fs.open(found.file, "r");
        try {
            const buf = Buffer.alloc(end - start + 1);
            await fh.read(buf, 0, buf.length, start);
            return new NextResponse(buf, {
                status: 206,
                headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": String(buf.length) },
            });
        } finally {
            await fh.close();
        }
    }

    return new NextResponse(await fs.readFile(found.file), { headers: { ...headers, "Content-Length": String(stat.size) } });
}
