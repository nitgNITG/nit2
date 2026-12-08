import * as React from 'react'
import prisma from '@/prisma/client'
import { isScheduled, SECTION_ORDER } from '@/lib/blog'

// React.cache ships in the server React build Next uses; plain React 18 (vitest) lacks it,
// so tests just run the lookup without per-request de-duplication.
const cache = (React as { cache?: <F>(fn: F) => F }).cache ?? (<F>(fn: F) => fn)

const ARTICLE_SELECT = {
    id: true,
    slug: true,
    title: true,
    titleEn: true,
    content: true,
    contentEn: true,
    metaDesc: true,
    metaDescEn: true,
    img: true,
    publishedAt: true,
    Section: {
        select: {
            id: true,
            title: true,
            titleEn: true,
            content: true,
            contentEn: true,
            list: true,
        },
        orderBy: SECTION_ORDER,
    }
}

// Tries slug first, then falls back to MongoDB id
async function findArticle(slugOrId: string) {
    // Next.js may or may not decode the URL param — normalise to be safe
    let decoded = slugOrId;
    try { decoded = decodeURIComponent(slugOrId); } catch { /* already decoded */ }

    // 1. Try as slug (findFirst avoids issues with nullable @unique on MongoDB).
    // DB errors are NOT swallowed: the page is cached (ISR), and turning an Atlas hiccup
    // into "not found" would cache a 404 for a live article. A thrown error keeps the
    // last good version served instead.
    const bySlug = await prisma.article.findFirst({
        where: { slug: decoded },
        select: ARTICLE_SELECT,
    });
    if (bySlug) return bySlug;

    // 2. Fallback: try as ObjectId (old bookmarks / backward compat). Anything that isn't
    // a 24-hex id can't be one — skip the query (Prisma would throw on a malformed id).
    if (!/^[a-f0-9]{24}$/i.test(slugOrId)) return null;
    return prisma.article.findUnique({
        where: { id: slugOrId },
        select: ARTICLE_SELECT,
    });
}

/**
 * The article a visitor may see — never one before its publish time. Wrapped in React
 * `cache` so the layout's metadata, the page's metadata and the page itself share one
 * lookup per request instead of querying the DB three times.
 */
export const getArticle = cache(async (slugOrId: string) => {
    const article = await findArticle(slugOrId)
    return article && !isScheduled(article.publishedAt) ? article : null
})
