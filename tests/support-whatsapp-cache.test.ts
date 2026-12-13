import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeMysql, resetAll } from "./helpers/memoryPrisma";

const { mysql, getCurrentUser } = vi.hoisted(() => ({
    mysql: {} as ReturnType<typeof import("./helpers/memoryPrisma").makeMysql>,
    getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/prismaMysql", () => ({ default: mysql }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/lib/telegram", () => ({ notifyTelegram: vi.fn() }));
vi.mock("@/lib/mailer", () => ({ mailerConfigured: () => false, sendEmail: vi.fn() }));

import { clearSupportWhatsappCache, supportWhatsapp, supportWhatsappCached } from "@/lib/adminAlert";
import { PUT } from "@/app/api/server-settings/route";
import { ttlCache } from "@/lib/ttlCache";

const put = (body: unknown) =>
    PUT(new Request("http://localhost/api/server-settings", { method: "PUT", body: JSON.stringify(body) }) as never);

beforeEach(async () => {
    delete (mysql as { $transaction?: unknown }).$transaction; // resetAll expects models only
    Object.assign(mysql, makeMysql());
    resetAll(mysql);
    // memoryPrisma has no $transaction: run the queued operations.
    (mysql as unknown as { $transaction: (ops: Promise<unknown>[]) => Promise<unknown[]> }).$transaction = (ops) => Promise.all(ops);
    clearSupportWhatsappCache();
    vi.useRealTimers();
    getCurrentUser.mockResolvedValue({ id: "admin-1", role: "admin" });
    await mysql.platformSetting.create({ data: { key: "support_whatsapp", value: "+20 100 000 0001" } });
});

describe("supportWhatsappCached (the chat widget's WhatsApp, on every page view)", () => {
    it("reads the setting once a minute", async () => {
        const read = vi.spyOn(mysql.platformSetting, "findUnique");
        for (let i = 0; i < 5; i++) expect(await supportWhatsappCached()).toBe("+20 100 000 0001");
        expect(read).toHaveBeenCalledTimes(1);
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now() + 61_000);
        await supportWhatsappCached();
        expect(read).toHaveBeenCalledTimes(2);
    });

    it("an admin saving it in server settings shows at once; supportWhatsapp() always reads fresh", async () => {
        expect(await supportWhatsappCached()).toBe("+20 100 000 0001");
        expect((await put({ support_whatsapp: "+20 100 000 0002" })).status).toBe(200);
        expect(await supportWhatsappCached()).toBe("+20 100 000 0002");
        await mysql.platformSetting.update({ where: { key: "support_whatsapp" }, data: { value: "+20 100 000 0003" } });
        expect(await supportWhatsapp()).toBe("+20 100 000 0003");
    });

    it("a non-admin can't change it (and the cache keeps the saved value)", async () => {
        getCurrentUser.mockResolvedValue({ id: "c1", role: "client" });
        expect((await put({ support_whatsapp: "+1" })).status).toBe(403);
        expect(await supportWhatsappCached()).toBe("+20 100 000 0001");
    });
});

describe("ttlCache", () => {
    it("shares one load between concurrent callers", async () => {
        const load = vi.fn(async () => 1);
        const c = ttlCache(60_000, load);
        expect(await Promise.all([c.get(), c.get(), c.get()])).toEqual([1, 1, 1]);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("a clear() during a load doesn't keep the value that load returns", async () => {
        let n = 0;
        let release!: () => void;
        const c = ttlCache(60_000, async () => {
            const v = ++n;
            if (v === 1) await new Promise<void>((r) => { release = r; });
            return v;
        });
        const first = c.get();
        c.clear();
        release();
        expect(await first).toBe(1);
        expect(await c.get()).toBe(2);
    });

    it("doesn't keep a value `keep` rejects", async () => {
        const load = vi.fn(async () => ({ ok: false }));
        const c = ttlCache(60_000, load, (v) => v.ok);
        await c.get();
        await c.get();
        expect(load).toHaveBeenCalledTimes(2);
    });
});
