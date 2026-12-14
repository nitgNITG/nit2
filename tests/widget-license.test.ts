import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMysql, resetAll } from "./helpers/memoryPrisma";

const { mysql } = vi.hoisted(() => ({ mysql: {} as ReturnType<typeof import("./helpers/memoryPrisma").makeMysql> }));
vi.mock("@/lib/prismaMysql", () => ({ default: mysql }));

import { GET } from "@/app/api/widgets/a11y/license/route";
import { clearWidgetSitesCache } from "@/lib/widgetSites";

Object.assign(mysql, makeMysql());

const NOW = new Date("2026-12-14T12:00:00Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

type Site = { name: string; domains: string[]; startsAt?: Date; endsAt?: Date | null; active?: boolean; options?: unknown };
const addSite = (s: Site) =>
    mysql.widgetSite.create({ data: { startsAt: at(-10), endsAt: at(10), ...s } });

const ask = (origin: string | null, extra: Record<string, string> = {}) =>
    GET(new Request("http://x/api/widgets/a11y/license", { headers: { ...(origin ? { origin } : {}), ...extra } }) as never);
const json = async (r: Response) => (await r.json()) as Record<string, unknown>;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    resetAll(mysql);
    clearWidgetSitesCache();
    delete process.env.A11Y_LICENSE_ENFORCE;
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("GET /api/widgets/a11y/license", () => {
    it("allows a listed site inside its term, with its end date and default options", async () => {
        await addSite({ name: "Al3aby", domains: ["al3aby.com"], options: { color: "#123456" } });
        const res = await ask("https://www.al3aby.com");
        expect(res.status).toBe(200);
        expect(await json(res)).toEqual({ ok: true, until: at(10).toISOString(), options: { color: "#123456" } });
    });

    it("an open-ended site gets until: null", async () => {
        await addSite({ name: "A", domains: ["a.com"], endsAt: null });
        expect((await json(await ask("https://a.com"))).until).toBeNull();
    });

    it("refuses a site that is not listed", async () => {
        await addSite({ name: "A", domains: ["a.com"] });
        const res = await ask("https://other.com");
        expect(res.status).toBe(403);
        expect(await json(res)).toEqual({ ok: false, reason: "unknown_site" });
    });

    it("refuses before the start and after the end", async () => {
        await addSite({ name: "Soon", domains: ["soon.com"], startsAt: at(1), endsAt: at(30) });
        await addSite({ name: "Gone", domains: ["gone.com"], startsAt: at(-30), endsAt: at(-1) });
        expect(await json(await ask("https://soon.com"))).toEqual({ ok: false, reason: "not_started" });
        expect(await json(await ask("https://gone.com"))).toEqual({ ok: false, reason: "expired" });
    });

    it("refuses a switched-off site even inside its dates", async () => {
        await addSite({ name: "Off", domains: ["off.com"], active: false });
        const res = await ask("https://off.com");
        expect(res.status).toBe(403);
        expect(await json(res)).toEqual({ ok: false, reason: "disabled" });
    });

    it("matches www and wildcards, and not look-alikes", async () => {
        await addSite({ name: "Ex", domains: ["example.com"] });
        await addSite({ name: "Wild", domains: ["*.school.org"] });
        expect((await ask("https://www.example.com")).status).toBe(200);
        expect((await ask("https://evil-example.com")).status).toBe(403);
        expect((await ask("https://example.com.evil.io")).status).toBe(403);
        expect((await ask("https://shop.school.org")).status).toBe(200);
        expect((await ask("https://school.org")).status).toBe(403);
    });

    it("ignores the port and scheme, but localhost needs its own row", async () => {
        await addSite({ name: "Ex", domains: ["example.com"] });
        expect((await ask("http://example.com:8080")).status).toBe(200);
        expect((await ask("http://localhost:3000")).status).toBe(403);
        await addSite({ name: "Local", domains: ["localhost"] });
        clearWidgetSitesCache();
        expect((await ask("http://localhost:3000")).status).toBe(200);
    });

    it("when two rows list a host, a current one wins over an expired one", async () => {
        await addSite({ name: "Last year", domains: ["a.com"], startsAt: at(-400), endsAt: at(-35) });
        await addSite({ name: "This year", domains: ["a.com"], startsAt: at(-30), endsAt: at(335) });
        const res = await ask("https://a.com");
        expect(res.status).toBe(200);
        expect((await json(res)).until).toBe(at(335).toISOString());
    });

    it("never gives a missing or unusable Origin a licence", async () => {
        await addSite({ name: "A", domains: ["a.com"] });
        expect((await ask(null)).status).toBe(403);
        expect((await ask("null")).status).toBe(403);
    });

    it("falls back to the Referer's origin for a same-origin request (no Origin header)", async () => {
        await addSite({ name: "A", domains: ["a.com"] });
        expect((await ask(null, { referer: "https://a.com/some/page?x=1" })).status).toBe(200);
    });

    it("sends no-store, Vary and the caller's own origin, on a refusal too", async () => {
        await addSite({ name: "A", domains: ["a.com"] });
        for (const origin of ["https://a.com", "https://b.com"]) {
            const res = await ask(origin);
            expect(res.headers.get("cache-control")).toBe("private, no-store");
            expect(res.headers.get("vary")).toBe("Origin");
            expect(res.headers.get("access-control-allow-origin")).toBe(origin);
        }
    });

    it("reveals only ok, until and options: not the client name or notes", async () => {
        await addSite({ name: "Secret client", domains: ["a.com"], notes: "paid in cash" } as Site);
        const text = JSON.stringify(await json(await ask("https://a.com")));
        expect(text).not.toMatch(/Secret client|paid in cash/);
    });

    it("answers 503 (not a refusal) when the database cannot be read", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(mysql.widgetSite, "findMany").mockRejectedValue(new Error("db down"));
        const res = await ask("https://a.com");
        expect(res.status).toBe(503);
        expect(await json(res)).toEqual({ ok: false, reason: "error" });
        expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    it("reads the table once a minute, not once a request", async () => {
        await addSite({ name: "A", domains: ["a.com"] });
        const spy = vi.spyOn(mysql.widgetSite, "findMany");
        await ask("https://a.com");
        await ask("https://a.com");
        await ask("https://b.com");
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it("writes lastSeenAt at most once an hour per site", async () => {
        const site = await addSite({ name: "A", domains: ["a.com"] });
        const spy = vi.spyOn(mysql.widgetSite, "update");
        await ask("https://a.com");
        await ask("https://a.com");
        expect(spy).toHaveBeenCalledTimes(1);
        expect((await mysql.widgetSite.findUnique({ where: { id: site.id } }))?.lastSeenAt).toEqual(NOW);
        vi.setSystemTime(new Date(NOW.getTime() + 61 * 60_000));
        await ask("https://a.com");
        expect(spy).toHaveBeenCalledTimes(2);
    });

    describe("A11Y_LICENSE_ENFORCE=0 (look first, lock later)", () => {
        beforeEach(() => { process.env.A11Y_LICENSE_ENFORCE = "0"; });

        it("lets an unknown site through and logs it once", async () => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
            const res = await ask("https://never-heard-of.com");
            expect(res.status).toBe(200);
            expect(await json(res)).toEqual({ ok: true, until: null, options: {} });
            await ask("https://never-heard-of.com");
            expect(warn).toHaveBeenCalledTimes(1);
            expect(String(warn.mock.calls[0][0])).toContain("never-heard-of.com");
        });

        it("still gives a listed site its own end date and options", async () => {
            await addSite({ name: "A", domains: ["a.com"], options: { side: "left" } });
            expect(await json(await ask("https://a.com"))).toEqual({ ok: true, until: at(10).toISOString(), options: { side: "left" } });
        });
    });

    it("enforces when the variable is set to 1", async () => {
        process.env.A11Y_LICENSE_ENFORCE = "1";
        expect((await ask("https://unknown.com")).status).toBe(403);
    });
});
