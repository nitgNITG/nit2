import { createHmac } from "crypto";
import prisma from "@/prisma/client";
import { revalidateBlog } from "@/lib/blogRevalidate";
import { articleUrls, submitToIndexNow } from "@/lib/indexNow";

// Scheduled articles go live at their exact minute: the blog pages are ISR (hourly), so
// without this a scheduled article showed up to an hour late, and Bing was never told.
// Every minute the server's own timer (instrumentation.ts) calls POST /api/blog/go-live,
// which runs announceDueArticles(): each scheduled article whose time has come is claimed
// once (announcedAt stamped atomically, so a second instance or a retry does nothing),
// then its pages, the blog list, home, sitemap and llms.txt are refreshed and IndexNow pinged.

/** announcedAt for an article saved now with this publish time: null while scheduled. */
export function announcedAtFor(publishedAt: Date | null | undefined, now: Date = new Date()): Date | null {
    return publishedAt && publishedAt.getTime() > now.getTime() ? null : now;
}

/** Token the server's own timer sends to /api/blog/go-live; derived, so no new env var. */
export function goLiveToken(): string {
    const secret = process.env.SECRET_JWT;
    return secret ? createHmac("sha256", secret).update("blog-go-live").digest("hex") : "";
}

export async function announceDueArticles(now: Date = new Date()): Promise<string[]> {
    const due = await prisma.article.findMany({
        where: { announcedAt: null, publishedAt: { lte: now } },
        select: { id: true, slug: true, publishedAt: true },
        orderBy: { publishedAt: "asc" },
    });
    const announced: { slug: string | null; publishedAt: Date }[] = [];
    for (const a of due) {
        const { count } = await prisma.article.updateMany({ where: { id: a.id, announcedAt: null }, data: { announcedAt: now } });
        if (count === 1) announced.push(a);
    }
    if (!announced.length) return [];
    revalidateBlog(...announced.map((a) => a.slug));
    await submitToIndexNow(announced.flatMap((a) => articleUrls(a.slug, a.publishedAt, now)));
    return announced.map((a) => a.slug ?? "");
}
