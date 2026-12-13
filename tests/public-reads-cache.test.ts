import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeModel } from "./helpers/memoryPrisma";

// A working stand-in for Next's data cache: keeps each result by key + arguments for
// `revalidate` seconds, and revalidateTag() drops every entry under that tag.
const { mongo, mysql, authAdmin, getCurrentUser, nextCache } = vi.hoisted(() => {
    type Entry = { v: unknown; at: number; tags: string[] };
    const store = new Map<string, Entry>();
    return {
        mongo: {} as Record<"project" | "sponser" | "servicePlan", ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
        mysql: {} as Record<"license" | "tenant", ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
        authAdmin: vi.fn(),
        getCurrentUser: vi.fn(),
        nextCache: {
            store,
            unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>, keyParts: string[], opts: { tags?: string[]; revalidate?: number }) =>
                async (...args: A): Promise<R> => {
                    const key = JSON.stringify([keyParts, args]);
                    const hit = store.get(key);
                    if (hit && Date.now() - hit.at < (opts.revalidate ?? Infinity) * 1000) return structuredClone(hit.v) as R;
                    const v = await fn(...args);
                    store.set(key, { v: structuredClone(v), at: Date.now(), tags: opts.tags ?? [] });
                    return v;
                },
            revalidateTag: vi.fn((tag: string) => { store.forEach((e, k) => { if (e.tags.includes(tag)) store.delete(k); }); }),
        },
    };
});
vi.mock("next/cache", () => ({ unstable_cache: nextCache.unstable_cache, revalidateTag: nextCache.revalidateTag }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/prismaMysql", () => ({ default: mysql }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/utils/cloudinary", () => ({ uploadImage: vi.fn(async () => "/uploads/x.webp"), deleteImage: vi.fn(async () => true) }));

import { GET as listProjects } from "@/app/api/project/route";
import { PUT as updateProject } from "@/app/api/project/[id]/route";
import { GET as listSponsors, POST as addSponsor } from "@/app/api/sponser/route";
import { DELETE as deleteSponsor } from "@/app/api/sponser/[id]/route";
import { GET as listPlans, POST as addPlan } from "@/app/api/plans/route";
import { PUT as updatePlan, DELETE as deletePlan } from "@/app/api/plans/[planId]/route";
import { GET as listLicenses, POST as addLicense } from "@/app/api/licenses/route";
import { DELETE as deleteLicense } from "@/app/api/licenses/[key]/route";

const req = (path: string, method = "GET", body?: unknown) =>
    new Request(`http://localhost${path}`, {
        method,
        ...(body instanceof FormData ? { body } : body !== undefined ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}),
    }) as never;
const json = async (res: Response) => res.json();

beforeEach(async () => {
    nextCache.store.clear();
    vi.clearAllMocks();
    vi.useRealTimers();
    Object.assign(mongo, { project: makeModel(), sponser: makeModel(), servicePlan: makeModel() });
    Object.assign(mysql, { license: makeModel(), tenant: makeModel() });
    authAdmin.mockResolvedValue(false);
    getCurrentUser.mockResolvedValue(null);
    await mongo.project.create({ data: { img: "/a.webp", title: "أ", titleEn: "A", description: "د", descriptionEn: "D", types: ["lms"], important: true, links: [], order: 0, promo: null } });
    await mongo.sponser.create({ data: { img: "/s1.webp" } });
    await mongo.servicePlan.create({ data: { service: "lms", nameAr: "أساسي", nameEn: "Basic", price: 100, currency: "USD", featuresAr: [], featuresEn: [], isActive: true, order: 0 } });
    await mysql.license.create({ data: { key: "basic", name: "Basic", product: "academy", order: 0, price: 0 } });
    await mysql.license.create({ data: { key: "store-basic", name: "Store Basic", product: "store", order: 1, price: 0 } });
});

describe("public list APIs read the database once a minute, not on every page view", () => {
    it.each([
        ["/api/project?type=lms&lang=en", () => listProjects(req("/api/project?type=lms&lang=en")), "project"],
        ["/api/sponser", () => listSponsors(req("/api/sponser")), "sponser"],
        ["/api/plans?service=lms", () => listPlans(req("/api/plans?service=lms")), "servicePlan"],
        ["/api/licenses", () => listLicenses(req("/api/licenses")), "license"],
    ] as const)("%s", async (_path, call, model) => {
        const db = (model === "license" ? mysql.license : mongo[model]) as { findMany: (...a: unknown[]) => unknown };
        const read = vi.spyOn(db, "findMany");
        vi.useFakeTimers({ toFake: ["Date"] });
        const first = await json(await call());
        for (let i = 0; i < 4; i++) expect(await json(await call())).toEqual(first);
        expect(read).toHaveBeenCalledTimes(1);
        vi.setSystemTime(Date.now() + 61_000); // a change made elsewhere (dev, direct DB edit) shows within a minute
        await call();
        expect(read).toHaveBeenCalledTimes(2);
    });

    it("keeps the public shape: projects per language, plans without prices", async () => {
        const en = (await json(await listProjects(req("/api/project?lang=en")))).data[0];
        expect(en).toMatchObject({ titleEn: "A", descriptionEn: "D", types: ["lms"] });
        expect(en).not.toHaveProperty("title");
        expect(en).not.toHaveProperty("important");
        const ar = (await json(await listProjects(req("/api/project?important=true")))).data[0];
        expect(ar).toMatchObject({ title: "أ", description: "د" });
        expect(ar).not.toHaveProperty("titleEn");
        const plan = (await json(await listPlans(req("/api/plans")))).plans[0];
        expect(plan).toMatchObject({ nameEn: "Basic" });
        expect(plan).not.toHaveProperty("price");
        expect(plan).not.toHaveProperty("currency");
    });
});

describe("the dashboard sees its own changes at once", () => {
    it("projects: the dashboard view is never cached, and an edit clears the public list", async () => {
        const { id } = (await mongo.project.findFirst({}))!;
        const read = vi.spyOn(mongo.project, "findMany");
        await listProjects(req("/api/project?dashboard=true"));
        await listProjects(req("/api/project?dashboard=true"));
        expect(read).toHaveBeenCalledTimes(2);
        expect((await json(await listProjects(req("/api/project?lang=en")))).data[0].titleEn).toBe("A");

        authAdmin.mockResolvedValue(true);
        const form = new FormData();
        form.set("titleEn", "A2");
        expect((await updateProject(req(`/api/project/${id}`, "PUT", form), { params: { id: String(id) } })).status).toBe(200);
        expect((await json(await listProjects(req("/api/project?lang=en")))).data[0].titleEn).toBe("A2");
    });

    it("sponsors: adding and deleting show at once", async () => {
        expect((await json(await listSponsors(req("/api/sponser")))).sponsers).toHaveLength(1);
        authAdmin.mockResolvedValue(true);
        const form = new FormData();
        form.set("img", new File(["x"], "s2.webp", { type: "image/webp" }));
        const added = await json(await addSponsor(req("/api/sponser", "POST", form)));
        expect((await json(await listSponsors(req("/api/sponser")))).sponsers).toHaveLength(2);
        await deleteSponsor(req(`/api/sponser/${added.sponser.id}`, "DELETE"), { params: { id: String(added.sponser.id) } });
        expect((await json(await listSponsors(req("/api/sponser")))).sponsers).toHaveLength(1);
    });

    it("plans: an admin reads fresh with prices; create, edit and delete clear the public list", async () => {
        const publicNames = async () => (await json(await listPlans(req("/api/plans")))).plans.map((p: { nameEn: string }) => p.nameEn);
        expect(await publicNames()).toEqual(["Basic"]);
        authAdmin.mockResolvedValue(true);
        expect((await json(await listPlans(req("/api/plans")))).plans[0]).toMatchObject({ price: 100, currency: "USD" });
        const created = await json(await addPlan(req("/api/plans", "POST", { service: "lms", nameAr: "برو", nameEn: "Pro", price: 200, order: 1 })));
        await updatePlan(req(`/api/plans/${created.plan.id}`, "PUT", { nameEn: "Pro+" }), { params: { planId: String(created.plan.id) } });
        authAdmin.mockResolvedValue(false);
        expect(await publicNames()).toEqual(["Basic", "Pro+"]);
        authAdmin.mockResolvedValue(true);
        await deletePlan(req(`/api/plans/${created.plan.id}`, "DELETE"), { params: { planId: String(created.plan.id) } });
        authAdmin.mockResolvedValue(false);
        expect(await publicNames()).toEqual(["Basic"]);
    });

    it("licences: create and delete clear the list", async () => {
        const keys = async (q = "?product=academy") => (await json(await listLicenses(req(`/api/licenses${q}`)))).licenses.map((l: { key: string }) => l.key);
        expect(await keys()).toEqual(["basic"]);
        getCurrentUser.mockResolvedValue({ id: "admin-1", role: "admin" });
        expect((await addLicense(req("/api/licenses", "POST", { key: "pro", name: "Pro", product: "academy" }))).status).toBe(201);
        expect(await keys()).toEqual(["basic", "pro"]);
        expect((await deleteLicense(req("/api/licenses/pro", "DELETE"), { params: { key: "pro" } })).status).toBe(200);
        expect(await keys()).toEqual(["basic"]);
    });

    it("licences: each product's catalogue is cached on its own", async () => {
        const keys = async (q: string) => (await json(await listLicenses(req(`/api/licenses${q}`)))).licenses.map((l: { key: string }) => l.key);
        expect(await keys("?product=store")).toEqual(["store-basic"]);
        expect(await keys("?product=academy")).toEqual(["basic"]);
        expect(await keys("")).toEqual(["basic", "store-basic"]);
        expect(await keys("?product=nonsense")).toEqual(["basic", "store-basic"]);
    });

    it("a failed read is not cached", async () => {
        const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
        vi.spyOn(mysql.license, "findMany").mockRejectedValueOnce(new Error("mysql down"));
        expect((await json(await listLicenses(req("/api/licenses")))).licenses).toEqual([]);
        expect((await json(await listLicenses(req("/api/licenses")))).licenses).toHaveLength(2);
        err.mockRestore();
    });
});
