import { describe, it, expect, beforeEach, vi } from "vitest";

// GET /api/academies: signed in only; admin sees every tenant, a client only their own
// (never one being torn down); the encrypted passwords are never in the response.
const { db, getCurrentUser } = vi.hoisted(() => ({
    db: {
        tenant: { findMany: vi.fn() },
        user: { findMany: vi.fn() },
        platformSetting: { findMany: vi.fn() },
    },
    getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/prismaMysql", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/lib/licenseDefinition", () => ({ toLicenseDefinition: vi.fn(), computeUpgradable: vi.fn() }));
vi.mock("@/lib/brand", () => ({ sanitizeBrand: vi.fn() }));
vi.mock("@/lib/secretBox", () => ({ generateAdminPassword: vi.fn(), encryptSecret: vi.fn() }));
vi.mock("@/lib/integrations", () => ({ buildIntegrationEnv: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ notifyTelegram: vi.fn() }));
vi.mock("@/lib/serverHealth", () => ({
    evaluateServerHealth: vi.fn(), formatHealth: vi.fn(), creationBlockedMessage: vi.fn(), healthBlockAlertBody: vi.fn(),
}));
vi.mock("@/lib/adminAlert", () => ({ alertAdmins: vi.fn(), supportWhatsapp: vi.fn() }));
vi.mock("@/lib/mailer", () => ({ mailerConfigured: vi.fn() }));
vi.mock("@/lib/emailOtp", () => ({ createAndSendOtp: vi.fn() }));
vi.mock("@/lib/platformSettings", () => ({ settingOn: vi.fn(), settingInt: vi.fn() }));

import { GET } from "@/app/api/academies/route";

const TENANT = {
    id: "t1", slug: "acme", name: "Acme", status: "live", ownerId: "client-1",
    adminPasswordEnc: "enc-owner", nitAdminPasswordEnc: "enc-nit",
};
const list = (qs = "") => GET(new Request(`http://localhost/api/academies${qs}`) as any);

beforeEach(() => {
    vi.clearAllMocks();
    db.tenant.findMany.mockResolvedValue([TENANT]);
    db.user.findMany.mockResolvedValue([{ id: "client-1", name: "C", email: "c@x.test" }]);
    db.platformSetting.findMany.mockResolvedValue([
        { key: "google_client_id", value: "id" }, { key: "google_client_secret", value: "s" },
    ]);
});

describe("GET /api/academies", () => {
    it("401 without a signed-in user, and reads nothing", async () => {
        getCurrentUser.mockResolvedValue(null);
        const res = await list();
        expect(res.status).toBe(401);
        expect(db.tenant.findMany).not.toHaveBeenCalled();
    });

    it("a client gets only their own tenants, never one being deleted", async () => {
        getCurrentUser.mockResolvedValue({ id: "client-1", role: "client" });
        const res = await list();
        expect(res.status).toBe(200);
        expect(db.tenant.findMany.mock.calls[0][0].where).toEqual({ ownerId: "client-1", NOT: { status: "deleting" } });
        const body = await res.json();
        expect(body.academies).toHaveLength(1);
        expect(body.googleConfigured).toBeUndefined();
        expect(db.platformSetting.findMany).not.toHaveBeenCalled();
    });

    it("a client's ?status= filter still stays inside their own tenants", async () => {
        getCurrentUser.mockResolvedValue({ id: "client-1", role: "client" });
        await list("?status=live");
        expect(db.tenant.findMany.mock.calls[0][0].where).toEqual({ status: "live", ownerId: "client-1", NOT: { status: "deleting" } });
    });

    it("an admin gets every tenant and the Google check", async () => {
        getCurrentUser.mockResolvedValue({ id: "admin-1", role: "admin" });
        const res = await list("?status=branch_created");
        expect(db.tenant.findMany.mock.calls[0][0].where).toEqual({ status: "branch_created" });
        const body = await res.json();
        expect(body.googleConfigured).toBe(true);
        expect(body.academies[0].owner).toEqual({ id: "client-1", name: "C", email: "c@x.test" });
    });

    it.each(["admin", "client"])("never returns the encrypted passwords (%s)", async (role) => {
        getCurrentUser.mockResolvedValue({ id: role === "admin" ? "admin-1" : "client-1", role });
        const body = await (await list()).json();
        expect(body.academies[0]).not.toHaveProperty("adminPasswordEnc");
        expect(body.academies[0]).not.toHaveProperty("nitAdminPasswordEnc");
        expect(JSON.stringify(body)).not.toContain("enc-");
    });
});
