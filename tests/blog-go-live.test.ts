import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Scheduling from the dashboard: a scheduled article stays hidden, the dashboard can list
// scheduled articles, and at its time the go-live job refreshes its pages and tells Bing
// exactly once (lib/blogGoLive.ts, POST /api/blog/go-live, instrumentation.ts).

const { mongo, authAdmin, revalidatePath, uploadImage, deleteImage, fetchMock } = vi.hoisted(() => ({
    mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
    authAdmin: vi.fn(),
    revalidatePath: vi.fn(),
    uploadImage: vi.fn(async () => "/uploads/articles/1.webp"),
    deleteImage: vi.fn(),
    fetchMock: vi.fn(async () => new Response(null, { status: 202 })),
}));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/utils/cloudinary", () => ({ uploadImage, deleteImage }));

import { GET as listArticles, POST as createArticle } from "@/app/api/blog/article/route";
import { PUT as updateArticle } from "@/app/api/blog/article/[aricleId]/route";
import { POST as goLive } from "@/app/api/blog/go-live/route";
import { announceDueArticles, goLiveToken } from "@/lib/blogGoLive";

const HOUR = 3600_000;
const form = (o: Record<string, string | Blob>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
const create = async (title: string, publishedAt?: Date) => {
    const res = await createArticle(new NextRequest("http://x/api/blog/article", { method: "POST",
        body: form({ title, content: "نص", img: new Blob(["x"], { type: "image/png" }), ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {}) }) }));
    return (await res.json()).article;
};
const pinged = () => fetchMock.mock.calls.flatMap(([, init]: any) => JSON.parse(init.body).urlList as string[]);

beforeEach(() => {
    mongo.article = makeModel({ unique: [["slug"]], defaults: { publishedAt: () => new Date() } });
    mongo.section = makeModel();
    authAdmin.mockResolvedValue(true);
    revalidatePath.mockClear();
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://www.nitg-eg.com");
    vi.stubEnv("SECRET_JWT", "test-secret");
    vi.stubEnv("CRON_SECRET", "");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("scheduling an article", () => {
    it("a scheduled article waits unannounced; an immediate one is announced on save", async () => {
        const later = await create("مقال مجدول", new Date(Date.now() + 24 * HOUR));
        const now = await create("مقال الآن");
        expect((await mongo.article.findUnique({ where: { id: later.id } }))!.announcedAt).toBeNull();
        expect((await mongo.article.findUnique({ where: { id: now.id } }))!.announcedAt).toBeInstanceOf(Date);
    });

    it("moving an article back to a future date makes it wait again; publishing it now announces it", async () => {
        const a = await create("مقال");
        const put = (when: Date) => updateArticle(new NextRequest(`http://x/api/blog/article/${a.id}`, { method: "PUT", body: form({ publishedAt: when.toISOString() }) }), { params: { aricleId: a.id } });
        await put(new Date(Date.now() + 2 * HOUR));
        expect((await mongo.article.findUnique({ where: { id: a.id } }))!.announcedAt).toBeNull();
        await put(new Date());
        expect((await mongo.article.findUnique({ where: { id: a.id } }))!.announcedAt).toBeInstanceOf(Date);
    });
});

describe("the dashboard list", () => {
    it("filters scheduled (soonest first) and published, and counts the scheduled ones", async () => {
        await create("قديم");
        await create("بعد يومين", new Date(Date.now() + 48 * HOUR));
        await create("بكرة", new Date(Date.now() + 24 * HOUR));
        const list = async (q: string) => (await listArticles(new NextRequest(`http://x/api/blog/article?page=1&pageSize=12${q}`))).json();
        const scheduled = await list("&status=scheduled");
        expect(scheduled.articles.map((a: any) => a.title)).toEqual(["بكرة", "بعد يومين"]);
        expect(scheduled.scheduled).toBe(2);
        expect((await list("&status=published")).articles.map((a: any) => a.title)).toEqual(["قديم"]);
        expect((await list("")).total).toBe(3);
    });

    it("visitors never see scheduled articles or the count, whatever they ask for", async () => {
        await create("قديم");
        await create("بكرة", new Date(Date.now() + 24 * HOUR));
        authAdmin.mockResolvedValue(false);
        const body = await (await listArticles(new NextRequest("http://x/api/blog/article?page=1&status=scheduled"))).json();
        expect(body.articles.map((a: any) => a.title)).toEqual(["قديم"]);
        expect(body).not.toHaveProperty("scheduled");
    });
});

describe("going live at the scheduled time", () => {
    it("announces a due article once: refreshes its pages, the list, home and sitemap, and pings IndexNow", async () => {
        const a = await create("مقال مجدول", new Date(Date.now() + HOUR));
        fetchMock.mockClear(); revalidatePath.mockClear();

        expect(await announceDueArticles(new Date())).toEqual([]); // not yet
        expect(fetchMock).not.toHaveBeenCalled();

        const at = new Date(Date.now() + HOUR + 60_000);
        expect(await announceDueArticles(at)).toEqual([a.slug]);
        const paths = revalidatePath.mock.calls.map((c) => c[0]);
        expect(paths).toEqual(expect.arrayContaining(["/ar/blog", "/en", `/ar/blog/${a.slug}`, `/en/blog/${a.slug}`, "/sitemap.xml", "/llms.txt"]));
        expect(pinged()).toEqual([`https://www.nitg-eg.com/ar/blog/${a.slug}`, `https://www.nitg-eg.com/en/blog/${a.slug}`]);

        fetchMock.mockClear();
        expect(await announceDueArticles(new Date(at.getTime() + 60_000))).toEqual([]); // only once
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("leaves older articles alone (they have no announcedAt field at all)", async () => {
        await mongo.article.create({ data: { slug: "old", title: "قديم", content: "x", img: "/i.webp", publishedAt: new Date(Date.now() - 24 * HOUR) } });
        expect(await announceDueArticles()).toEqual([]);
    });

    it("off the live site it still refreshes pages but never pings Bing", async () => {
        vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://dev.nitg-eg.com");
        await create("مقال", new Date(Date.now() + HOUR));
        fetchMock.mockClear();
        expect((await announceDueArticles(new Date(Date.now() + 2 * HOUR))).length).toBe(1);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("the route needs the server's own token (or the cron secret)", async () => {
        const call = (headers: Record<string, string>) => goLive(new NextRequest("http://x/api/blog/go-live", { method: "POST", headers }));
        expect((await call({})).status).toBe(401);
        expect((await call({ "x-go-live-token": "wrong" })).status).toBe(401);
        expect((await call({ "x-cron-secret": "" })).status).toBe(401);
        const ok = await call({ "x-go-live-token": goLiveToken() });
        expect(ok.status).toBe(200);
        expect(await ok.json()).toEqual({ announced: [] });
        vi.stubEnv("CRON_SECRET", "cron-123");
        expect((await call({ "x-cron-secret": "cron-123" })).status).toBe(200);
    });

    it("has no token, so never runs, when SECRET_JWT is missing", () => {
        vi.stubEnv("SECRET_JWT", "");
        expect(goLiveToken()).toBe("");
    });
});
