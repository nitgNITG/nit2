import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { makeModel } from "./helpers/memoryPrisma";
import { explainCoverage, gscConfig, indexState, isoDay, signJwt } from "@/lib/searchConsole";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const KEY_JSON = JSON.stringify({ client_email: "gsc@nit.iam.gserviceaccount.com", private_key: privateKey });

describe("gscConfig", () => {
    it("is null until GSC_SERVICE_ACCOUNT is set, and for a broken value", () => {
        expect(gscConfig({} as never)).toBeNull();
        expect(gscConfig({ GSC_SERVICE_ACCOUNT: "not json" } as never)).toBeNull();
        expect(gscConfig({ GSC_SERVICE_ACCOUNT: JSON.stringify({ client_email: "x" }) } as never)).toBeNull();
    });
    it("reads raw JSON or base64 JSON, and defaults the property to the domain", () => {
        const a = gscConfig({ GSC_SERVICE_ACCOUNT: KEY_JSON } as never);
        const b = gscConfig({ GSC_SERVICE_ACCOUNT: Buffer.from(KEY_JSON).toString("base64"), GSC_SITE_URL: "https://www.nitg-eg.com/" } as never);
        expect(a).toMatchObject({ email: "gsc@nit.iam.gserviceaccount.com", site: "sc-domain:nitg-eg.com" });
        expect(b?.site).toBe("https://www.nitg-eg.com/");
    });
});

describe("signJwt", () => {
    it("is an RS256 JWT for the webmasters scope that the service account's public key verifies", () => {
        const jwt = signJwt(gscConfig({ GSC_SERVICE_ACCOUNT: KEY_JSON } as never)!, 1_800_000_000);
        const [h, c, s] = jwt.split(".");
        expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
        expect(JSON.parse(Buffer.from(c, "base64url").toString())).toMatchObject({ iss: "gsc@nit.iam.gserviceaccount.com", scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: 1_800_000_000, exp: 1_800_003_600 });
        expect(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
    });
});

describe("explainCoverage / indexState", () => {
    it.each([
        ["Discovered - currently not indexed", /link to it/i],
        ["Crawled - currently not indexed", /thin|overlap/i],
        ["Duplicate, Google chose different canonical than user", /canonical/i],
        ["Excluded by ‘noindex’ tag", /noindex/i],
        ["Blocked by robots.txt", /robots/i],
        ["Page with redirect", /sitemap/i],
        ["Not found (404)", /404/],
        ["Soft 404", /soft 404/i],
        ["Server error (5xx)", /server/i],
        ["Submitted and indexed", /^Indexed/],
        [null, /not checked/i],
    ])("%s", (state, re) => expect(explainCoverage(state)).toMatch(re));
    it("PASS is indexed, anything else checked is not, no verdict is unchecked", () => {
        expect(indexState({ verdict: "PASS" })).toBe("indexed");
        expect(indexState({ verdict: "NEUTRAL" })).toBe("not_indexed");
        expect(indexState({ verdict: "FAIL" })).toBe("not_indexed");
        expect(indexState({ verdict: null })).toBe("unchecked");
        expect(indexState(null)).toBe("unchecked");
    });
    it("isoDay counts back from now", () => expect(isoDay(new Date("2026-12-14T10:00:00Z"), 3)).toBe("2026-12-11"));
});

// ---- the routes ----
const { mongo, authAdmin } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>, authAdmin: vi.fn() }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
vi.mock("@/app/sitemap", () => ({ default: async () => ["a", "b", "c"].map((p) => ({ url: `https://www.nitg-eg.com/ar/${p}` })) }));
import { GET as perf } from "@/app/api/dashboard/search-console/route";
import { GET as indexingGet, POST as indexingPost } from "@/app/api/dashboard/indexing/route";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init) as never;

describe("dashboard Search Console routes", () => {
    const realFetch = global.fetch;
    beforeEach(() => {
        mongo.indexCheck = makeModel({ unique: [["url"]] }); mongo.indexNowLog = makeModel();
        vi.clearAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
        delete process.env.GSC_SERVICE_ACCOUNT;
        authAdmin.mockResolvedValue(true);
    });
    afterEach(() => { global.fetch = realFetch; delete process.env.GSC_SERVICE_ACCOUNT; });

    it("all three refuse a non-admin", async () => {
        authAdmin.mockResolvedValue(false);
        expect((await perf(req("/api/dashboard/search-console"))).status).toBe(401);
        expect((await indexingGet(req("/api/dashboard/indexing"))).status).toBe(401);
        expect((await indexingPost(req("/api/dashboard/indexing", { method: "POST", body: "{}" }))).status).toBe(401);
    });

    it("performance says it is not configured instead of failing", async () => {
        expect(await (await perf(req("/api/dashboard/search-console"))).json()).toEqual({ configured: false });
    });

    it("indexing GET lists every sitemap URL, 'unchecked' until inspected, and the IndexNow pings", async () => {
        await mongo.indexCheck.create({ data: { url: "https://www.nitg-eg.com/ar/a", verdict: "PASS", coverageState: "Submitted and indexed", checkedAt: new Date() } });
        await mongo.indexCheck.create({ data: { url: "https://www.nitg-eg.com/ar/b", verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed", checkedAt: new Date() } });
        await mongo.indexNowLog.create({ data: { urls: 2, sample: [], ok: true, status: 200 } });
        const body = await (await indexingGet(req("/api/dashboard/indexing"))).json();
        expect(body).toMatchObject({ configured: false, total: 3, indexed: 1, notIndexed: 1, unchecked: 1 });
        expect(body.rows.find((r: { path: string }) => r.path === "/ar/b")).toMatchObject({ state: "not_indexed", coverage: "Discovered - currently not indexed" });
        expect(body.rows.find((r: { path: string }) => r.path === "/ar/b").advice).toMatch(/link to it/i);
        expect(body.indexNow).toHaveLength(1);
    });

    it("indexing POST needs the service account", async () => {
        expect((await indexingPost(req("/api/dashboard/indexing", { method: "POST", body: "{}" }))).status).toBe(400);
    });

    it("indexing POST inspects never-checked URLs first and stores what Google says", async () => {
        process.env.GSC_SERVICE_ACCOUNT = KEY_JSON;
        await mongo.indexCheck.create({ data: { url: "https://www.nitg-eg.com/ar/a", verdict: "PASS", checkedAt: new Date() } });
        const inspected: string[] = [];
        global.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
            const u = String(url);
            if (u.includes("oauth2.googleapis.com")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
            const body = JSON.parse(String(init?.body));
            inspected.push(body.inspectionUrl);
            return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: "NEUTRAL", coverageState: "Crawled - currently not indexed", lastCrawlTime: "2026-12-01T10:00:00Z", googleCanonical: body.inspectionUrl } } }));
        }) as never;
        const res = await indexingPost(req("/api/dashboard/indexing", { method: "POST", body: JSON.stringify({ limit: 2 }) }));
        expect(await res.json()).toEqual({ checked: 2, failed: 0, remaining: 1 });
        expect(inspected.sort()).toEqual(["https://www.nitg-eg.com/ar/b", "https://www.nitg-eg.com/ar/c"]);
        const row = mongo.indexCheck.rows.find((r) => r.url === "https://www.nitg-eg.com/ar/b")!;
        expect(row).toMatchObject({ verdict: "NEUTRAL", coverageState: "Crawled - currently not indexed", error: null });
        expect(row.lastCrawlTime).toBeInstanceOf(Date);
    });

    it("a failed inspection is recorded on that URL and does not stop the others", async () => {
        process.env.GSC_SERVICE_ACCOUNT = KEY_JSON;
        global.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
            if (String(url).includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
            if (JSON.parse(String(init?.body)).inspectionUrl.endsWith("/b")) return new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 });
            return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: "PASS" } } }));
        }) as never;
        const res = await indexingPost(req("/api/dashboard/indexing", { method: "POST", body: JSON.stringify({ limit: 3 }) }));
        expect(await res.json()).toMatchObject({ checked: 2, failed: 1 });
        expect(mongo.indexCheck.rows.find((r) => String(r.url).endsWith("/b"))?.error).toBe("quota");
    });

    it("performance returns the current and earlier period side by side", async () => {
        process.env.GSC_SERVICE_ACCOUNT = KEY_JSON;
        global.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
            if (String(url).includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
            const b = JSON.parse(String(init?.body));
            const isCur = b.endDate === isoDay(new Date(), 3);
            const rows = b.dimensions.length ? [{ keys: [b.dimensions[0] === "query" ? "moodle" : "x"], clicks: isCur ? 30 : 10, impressions: 300, ctr: 0.1, position: 4.26 }] : [{ clicks: isCur ? 30 : 10, impressions: 300, ctr: 0.1, position: 4.26 }];
            return new Response(JSON.stringify({ rows }));
        }) as never;
        const body = await (await perf(req("/api/dashboard/search-console?days=28"))).json();
        expect(body).toMatchObject({ configured: true, days: 28, current: { clicks: 30, position: 4.3 }, previous: { clicks: 10 } });
        expect(body.queries[0]).toMatchObject({ key: "moodle", clicks: 30, prevClicks: 10 });
    });
});
