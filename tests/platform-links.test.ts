import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeModel } from "./helpers/memoryPrisma";

const { mongo, authAdmin, revalidateTag, uploadImage, deleteImage, purgeCdn, destroyPromoVideo } = vi.hoisted(() => ({
    destroyPromoVideo: vi.fn(),
    mongo: {} as { project: ReturnType<typeof import("./helpers/memoryPrisma").makeModel> },
    authAdmin: vi.fn(),
    revalidateTag: vi.fn(),
    uploadImage: vi.fn(),
    deleteImage: vi.fn(),
    purgeCdn: vi.fn(),
}));
vi.mock("@/lib/promoCloudinary", () => ({ destroyPromoVideo }));
vi.mock("@/lib/cdnPurge", () => ({ purgeCdn }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/prismaMysql", () => ({ default: {} }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
vi.mock("next/cache", () => ({ revalidateTag, unstable_cache: (fn: unknown) => fn }));
vi.mock("@/utils/cloudinary", () => ({ uploadImage, deleteImage }));

import { GET, POST } from "@/app/api/platform-links/route";
import { PUT, DELETE } from "@/app/api/platform-links/[id]/route";
import { PUT as reorder } from "@/app/api/platform-links/reorder/route";
import { categoryFirst, fromProject, localizePlatform, mergeLinks, normalizeUrl, paginate } from "@/lib/platformLinks";

const image = () => new File(["x"], "a.png", { type: "image/png" });
const form = (fields: Record<string, string | Blob>, method = "POST") => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    return new Request("http://localhost/api/platform-links", { method, body: fd }) as never;
};
const get = (query = "") => ({ nextUrl: new URL(`http://localhost/api/platform-links${query}`) }) as never;
const order = (ids: unknown) => new Request("http://localhost/x", { method: "PUT", body: JSON.stringify({ ids }) }) as never;
const ctx = (id: string) => ({ params: { id } });
const valid = { nameAr: "منصة", descriptionAr: "وصف", types: JSON.stringify(["lms"]) };
const add = async (extra: Record<string, string> = {}) =>
    (await (await POST(form({ ...valid, ...extra, img: image() }))).json()).platform as { id: string; order: number };

beforeEach(() => {
    vi.clearAllMocks();
    mongo.project = makeModel({ defaults: { order: 0, visible: true } });
    authAdmin.mockResolvedValue(true);
    uploadImage.mockResolvedValue("/uploads/projects/1.webp");
});

describe("platform links API: who may change it", () => {
    it("refuses every write and the full list to a non-admin, changing nothing", async () => {
        const { id } = await add();
        authAdmin.mockResolvedValue(false);
        const results = [
            await POST(form({ ...valid, img: image() })),
            await PUT(form({ ...valid, nameAr: "x" }, "PUT"), ctx(id)),
            await DELETE(form({}), ctx(id)),
            await reorder(order([id])),
            await GET(get("?all=1")),
        ];
        expect(results.map((r) => r.status)).toEqual([401, 401, 401, 401, 401]);
        expect(mongo.project.rows).toHaveLength(1);
        expect(mongo.project.rows[0].title).toBe("منصة");
    });
});

describe("platform links API", () => {
    it("adds at the end, normalising links and keeping empty ones empty", async () => {
        const first = await add({ webUrl: "example.com" });
        const second = await add({ androidUrl: "https://play.google.com/store/apps/details?id=a" });
        expect([first.order, second.order]).toEqual([0, 1]);
        expect(mongo.project.rows[0]).toMatchObject({
            title: "منصة", description: "وصف", types: ["lms"], visible: true,
            links: [{ headerEn: "Website", headerAr: "الموقع الإلكتروني", link: "https://example.com/" }],
        });
        expect(revalidateTag).toHaveBeenCalledWith("projects");
    });

    it.each([
        ["no name", { nameAr: " " }],
        ["no description", { descriptionAr: "" }],
        ["no type", { types: "[]" }],
        ["unreadable types", { types: "{oops" }],
        ["an unknown country", { country: "xx" }],
        ["a script link", { webUrl: "javascript:alert(1)" }],
        ["a too long description", { descriptionEn: "a".repeat(281) }],
    ])("rejects %s without uploading", async (_label, bad) => {
        const res = await POST(form({ ...valid, ...bad, img: image() }));
        expect(res.status).toBe(400);
        expect(uploadImage).not.toHaveBeenCalled();
        expect(mongo.project.rows).toHaveLength(0);
    });

    it("keeps the country, partner and status, and defaults to live with none", async () => {
        await add({ country: "eg", partnerAr: "وزارة العمل", status: "development" });
        await add();
        expect(mongo.project.rows[0]).toMatchObject({ country: "eg", partnerAr: "وزارة العمل", status: "development" });
        expect(mongo.project.rows[1]).toMatchObject({ country: null, partnerAr: null, status: "live" });
    });

    it("requires an image for a new platform, and reports a failed upload", async () => {
        expect((await POST(form(valid))).status).toBe(400);
        uploadImage.mockResolvedValue(null);
        expect((await POST(form({ ...valid, img: image() }))).status).toBe(500);
        expect(mongo.project.rows).toHaveLength(0);
    });

    it("the public list hides hidden platforms and follows the order", async () => {
        const a = await add({ nameAr: "أ" });
        const b = await add({ nameAr: "ب" });
        await add({ nameAr: "مخفي", visible: "false" });
        const all = (await (await GET(get("?all=1"))).json()).platforms as { id: string }[];
        expect((await reorder(order([all[2].id, b.id, a.id]))).status).toBe(200);
        const shown = (await (await GET(get())).json()).platforms as { nameAr: string }[];
        expect(shown.map((p) => p.nameAr)).toEqual(["ب", "أ"]);
    });

    it("refuses a partial, duplicated or unknown order", async () => {
        const a = await add();
        const b = await add();
        for (const ids of [[a.id], [a.id, a.id], [a.id, "nope"]]) {
            expect((await reorder(order(ids))).status).toBe(409);
        }
        expect((await reorder(order("x"))).status).toBe(400);
        expect(mongo.project.rows.map((r) => [r.id, r.order])).toEqual([[a.id, 0], [b.id, 1]]);
    });

    it("editing keeps the old image unless a new one is sent", async () => {
        const { id } = await add();
        await PUT(form({ ...valid, nameEn: "Name" }, "PUT"), ctx(id));
        expect(deleteImage).not.toHaveBeenCalled();
        uploadImage.mockResolvedValue("/uploads/projects/2.webp");
        await PUT(form({ ...valid, img: image() }, "PUT"), ctx(id));
        expect(deleteImage).toHaveBeenCalledWith("/uploads/projects/1.webp");
        expect(mongo.project.rows[0].img).toBe("/uploads/projects/2.webp");
    });

    it("deletes the platform and its image; unknown ids are 404", async () => {
        const { id } = await add();
        expect((await DELETE(form({}), ctx(id))).status).toBe(200);
        expect(deleteImage).toHaveBeenCalledWith("/uploads/projects/1.webp");
        expect((await DELETE(form({}), ctx(id))).status).toBe(404);
        expect((await PUT(form(valid, "PUT"), ctx(id))).status).toBe(404);
    });
});

describe("platform links and Cloudflare", () => {
    it("every change clears Cloudflare's copy; the admin list is never stored there", async () => {
        const { id } = await add();
        await PUT(form(valid, "PUT"), ctx(id));
        await reorder(order([id]));
        await DELETE(form({}), ctx(id));
        expect(purgeCdn).toHaveBeenCalledTimes(4);
        expect((await GET(get())).headers.get("cache-control")).toContain("s-maxage=60");
        expect((await GET(get("?all=1"))).headers.get("cache-control")).toBe("private, no-store");
    });
});

describe("platform link helpers", () => {
    it("normalises addresses", () => {
        expect(normalizeUrl("  ")).toBeNull();
        expect(normalizeUrl("nitg-eg.com/x")).toBe("https://nitg-eg.com/x");
        expect(normalizeUrl("ftp://a.com")).toBeUndefined();
        expect(normalizeUrl("hello")).toBeUndefined();
    });

    it("falls back to Arabic when there is no English text", () => {
        const p = { nameAr: "عربي", nameEn: null, descriptionAr: "وصف", descriptionEn: "Desc" } as never;
        expect(localizePlatform(p, "en")).toEqual({ name: "عربي", description: "Desc", partner: "" });
        expect(localizePlatform(p, "ar")).toEqual({ name: "عربي", description: "وصف", partner: "" });
    });

    it("leads with the chosen category and keeps the saved order inside each group", () => {
        const items = [["a", "ecommerce"], ["b", "education"], ["c", null], ["d", "ecommerce"], ["e", "education"]]
            .map(([id, category]) => ({ id, category }));
        expect(categoryFirst(items, "education").map((p) => p.id).join("")).toBe("beadc");
        expect(categoryFirst(items, "ecommerce").map((p) => p.id).join("")).toBe("adbec");
        expect(items.map((p) => p.id).join("")).toBe("abcde");
    });

    it("puts three platforms on each page", () => {
        expect(paginate([1, 2, 3, 4, 5, 6, 7])).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
        expect(paginate([])).toEqual([]);
    });
});

describe("projects as cards", () => {
    const link = (url: string) => ({ headerEn: url, headerAr: url, link: url });
    const web = link("https://a.example.com/");
    const merchant = link("https://play.google.com/store/apps/details?id=merchant");
    const app = link("https://play.google.com/store/apps/details?id=app");
    const huawei = link("https://appgallery.huawei.com/app/1");
    const record = { id: "1", img: "/i.png", title: "اسم", description: "وصف", types: ["3d", "lms"], links: [app, web, merchant, huawei] };

    it("reads the buttons from the project's links, and treats an older row as visible and live", () => {
        expect(fromProject(record)).toMatchObject({
            nameAr: "اسم", category: "education", visible: true, status: "live",
            webUrl: web.link, androidUrl: app.link, iosUrl: null,
        });
        expect(fromProject({ ...record, types: ["deaf"], links: [], visible: false })).toMatchObject({ category: null, visible: false });
    });

    it("keeps a project's extra links when a button is edited or removed", () => {
        const out = mergeLinks({ webUrl: null, androidUrl: app.link, iosUrl: "https://apps.apple.com/app/1" }, record.links);
        expect(out.map((l) => l.link)).toEqual([app.link, "https://apps.apple.com/app/1", merchant.link, huawei.link]);
        expect(out[0]).toBe(app); // an unchanged button keeps its own label
    });

    it("still gives the admin the retired platform rows, and nobody else", async () => {
        const legacy = makeModel();
        await legacy.create({ data: { nameAr: "قديم", order: 0 } });
        (mongo as unknown as { platformLink: unknown }).platformLink = legacy;
        expect((await (await GET(get("?legacy=1"))).json()).platforms).toHaveLength(1);
        authAdmin.mockResolvedValue(false);
        expect((await GET(get("?legacy=1"))).status).toBe(401);
    });

    it("removes a deleted project's promo video too", async () => {
        const { id } = await add();
        mongo.project.rows[0].promo = { publicId: "promo/1" };
        await DELETE(form({}), ctx(id));
        expect(destroyPromoVideo).toHaveBeenCalledWith("promo/1");
    });
});

describe("a project with an older, longer description", () => {
    const long = `${"ا".repeat(300)}\nسطر`;

    it("can still be hidden, but a new long text is refused", async () => {
        const { id } = await add();
        mongo.project.rows[0].description = long;
        const same = { ...valid, descriptionAr: long.replace("\n", "\r\n"), visible: "false" };
        expect((await PUT(form(same, "PUT"), ctx(id))).status).toBe(200);
        expect(mongo.project.rows[0].visible).toBe(false);
        expect((await PUT(form({ ...valid, descriptionAr: `${long}!` }, "PUT"), ctx(id))).status).toBe(400);
    });
});
