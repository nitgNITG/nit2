import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeMysql, resetAll } from "./helpers/memoryPrisma";

const { mysql, authAdmin } = vi.hoisted(() => ({
    mysql: {} as ReturnType<typeof import("./helpers/memoryPrisma").makeMysql>,
    authAdmin: vi.fn(),
}));
vi.mock("@/lib/prismaMysql", () => ({ default: mysql }));
vi.mock("@/lib/predict", () => ({ authAdmin }));

import { DELETE, GET, PATCH, POST } from "@/app/api/widgets/a11y/sites/route";
import { GET as license } from "@/app/api/widgets/a11y/license/route";

Object.assign(mysql, makeMysql());

const call = (method: string, body?: unknown, url = "http://x/api/widgets/a11y/sites") =>
    ({ GET, POST, PATCH, DELETE } as Record<string, (r: never) => Promise<Response>>)[method](
        new Request(url, { method, ...(body !== undefined ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}) }) as never,
    );
const asAdmin = () => authAdmin.mockResolvedValue(true);

const valid = {
    name: "Al3aby", domains: ["al3aby.com", "localhost"],
    startsAt: "2026-12-14T07:00:00.000Z", endsAt: "2027-12-14T07:00:00.000Z",
};

beforeEach(() => {
    resetAll(mysql);
    authAdmin.mockReset();
});

describe("who may use the sites API", () => {
    it.each([
        ["GET", undefined],
        ["POST", valid],
        ["PATCH", { id: "x", active: false }],
        ["DELETE", undefined],
    ])("%s answers 401 to someone who is not an admin, and changes nothing", async (method, body) => {
        authAdmin.mockResolvedValue(false);
        const before = mysql.widgetSite.rows.length;
        const res = await call(method, body, "http://x/api/widgets/a11y/sites?id=x");
        expect(res.status).toBe(401);
        expect(mysql.widgetSite.rows.length).toBe(before);
    });
});

describe("POST", () => {
    it("adds a site, tidies its domains and reports its status", async () => {
        asAdmin();
        const res = await call("POST", { ...valid, domains: ["https://WWW.Al3aby.com/", "al3aby.com", "localhost"], options: { color: "#123456" } });
        expect(res.status).toBe(201);
        const { item } = await res.json();
        expect(item.domains).toEqual(["al3aby.com", "localhost"]);
        expect(item.options).toEqual({ color: "#123456" });
        expect(item.active).toBe(true);
        expect(["live", "scheduled"]).toContain(item.status);
        expect(mysql.widgetSite.rows).toHaveLength(1);
    });

    it.each([
        ["no name", { ...valid, name: "" }],
        ["no domains", { ...valid, domains: [] }],
        ["a bad domain", { ...valid, domains: ["not a domain"] }],
        ["a non-date start", { ...valid, startsAt: "tomorrow" }],
        ["an end before the start", { ...valid, endsAt: "2026-12-01T00:00:00.000Z" }],
        ["an end equal to the start", { ...valid, endsAt: valid.startsAt }],
        ["an unknown option", { ...valid, options: { onclick: "alert(1)" } }],
        ["an unknown field", { ...valid, widget: "other" }],
    ])("refuses %s with 400", async (_n, body) => {
        asAdmin();
        const res = await call("POST", body);
        expect(res.status).toBe(400);
        expect(mysql.widgetSite.rows).toHaveLength(0);
    });

    it("refuses a body that is not JSON", async () => {
        asAdmin();
        const res = await POST(new Request("http://x", { method: "POST", body: "{nope" }) as never);
        expect(res.status).toBe(400);
    });
});

describe("GET / PATCH / DELETE", () => {
    it("lists rows with a computed status, expired and switched-off included", async () => {
        asAdmin();
        await call("POST", { ...valid, name: "Live" });
        await call("POST", { ...valid, name: "Old", startsAt: "2024-01-01T00:00:00.000Z", endsAt: "2024-12-31T00:00:00.000Z" });
        await call("POST", { ...valid, name: "Off", active: false });
        const { items } = await (await call("GET")).json();
        const by = Object.fromEntries(items.map((i: { name: string; status: string }) => [i.name, i.status]));
        expect(by).toEqual({ Live: "live", Old: "expired", Off: "disabled" });
    });

    it("switches a site off and on, and the licence follows at once (cache cleared)", async () => {
        asAdmin();
        const { item } = await (await call("POST", { ...valid, startsAt: "2020-01-01T00:00:00.000Z", endsAt: null })).json();
        const lic = () => license(new Request("http://x", { headers: { origin: "https://al3aby.com" } }) as never);
        expect((await lic()).status).toBe(200);
        expect((await call("PATCH", { id: item.id, active: false })).status).toBe(200);
        const off = await lic();
        expect(off.status).toBe(403);
        expect(await off.json()).toEqual({ ok: false, reason: "disabled" });
        await call("PATCH", { id: item.id, active: true });
        expect((await lic()).status).toBe(200);
    });

    it("checks the end against the start already stored", async () => {
        asAdmin();
        const { item } = await (await call("POST", valid)).json();
        const res = await call("PATCH", { id: item.id, endsAt: "2026-01-01T00:00:00.000Z" });
        expect(res.status).toBe(400);
        expect((await mysql.widgetSite.findUnique({ where: { id: item.id } }))?.endsAt).toEqual(new Date(valid.endsAt));
    });

    it("clears the end date and the options with null", async () => {
        asAdmin();
        const { item } = await (await call("POST", { ...valid, options: { side: "left" } })).json();
        const res = await call("PATCH", { id: item.id, endsAt: null, options: null });
        expect(res.status).toBe(200);
        const row = await mysql.widgetSite.findUnique({ where: { id: item.id } });
        expect(row?.endsAt).toBeNull();
        expect(row?.options).toBeNull();
    });

    it("404s on a site that does not exist", async () => {
        asAdmin();
        expect((await call("PATCH", { id: "nope", active: false })).status).toBe(404);
        expect((await call("DELETE", undefined, "http://x/api/widgets/a11y/sites?id=nope")).status).toBe(404);
    });

    it("deletes a site, and the widget stops there", async () => {
        asAdmin();
        const { item } = await (await call("POST", { ...valid, startsAt: "2020-01-01T00:00:00.000Z", endsAt: null })).json();
        const lic = () => license(new Request("http://x", { headers: { origin: "https://al3aby.com" } }) as never);
        expect((await lic()).status).toBe(200);
        expect((await call("DELETE", undefined, `http://x/api/widgets/a11y/sites?id=${item.id}`)).status).toBe(200);
        expect(mysql.widgetSite.rows).toHaveLength(0);
        expect((await lic()).status).toBe(403);
    });

    it("DELETE needs an id", async () => {
        asAdmin();
        expect((await call("DELETE")).status).toBe(400);
    });
});
