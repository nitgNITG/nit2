import createMiddleware from 'next-intl/middleware';
import { NextRequest } from 'next/server';

const intl = createMiddleware({
    // A list of all locales that are supported
    locales: ['en', 'ar'],

    // Used when no locale matches — and for crawlers, which send no Accept-Language
    defaultLocale: 'ar',

    // Where "/" sends a visitor: the language they last picked (NEXT_LOCALE cookie,
    // refreshed on every /ar|/en page they open), else their browser language, else
    // Arabic. A URL that already has /ar or /en is never redirected.
    localeDetection: true,

    // hreflang comes from each page's metadata (localeAlternates). The middleware's own
    // Link header also went out on the 308 from an old /blog/<id> address, naming that id
    // URL as the en/ar alternate: Search Console then picked the id URL as the canonical of
    // the article that replaced it ("duplicate, Google chose a different canonical", 3 pages,
    // 2026-12-14).
    alternateLinks: false
});

// The dashboard layout needs the requested path server-side to decide which pages
// an AI-agent staff member may open. next-intl forwards the request headers on its
// rewrite, so set it here — always overwritten, so a client can't supply its own.
export default function middleware(req: NextRequest) {
    const headers = new Headers(req.headers);
    headers.set('x-nit-pathname', req.nextUrl.pathname);
    return intl(new NextRequest(req, { headers }));
}

export const config = {
    // Every page path, so a link without the language prefix (/blog, /contact,
    // /our-services/ios-app) is sent to /ar|/en instead of a 404 (GSC, 2026-11-30).
    // Left alone: API routes, Next internals, uploaded files, the Isharat proxy
    // rewrite, and anything with a file extension (robots.txt, sitemap.xml, llms.txt,
    // the IndexNow key, images).
    matcher: ['/((?!api|_next|_vercel|uploads|isharat-api|.*\\..*).*)']
};
