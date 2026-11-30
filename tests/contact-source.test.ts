import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Lead source: the contact API stores where the lead first landed (landing page) next to
// the submit page, referrer and UTMs, so the dashboard can tell an ad / Google / direct lead
// apart. Free text from the browser — trimmed to a sane length.

const { mongo } = vi.hoisted(() => ({ mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>> }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin: vi.fn() }));
import { POST } from "@/app/api/contact/route";

let ip = 0;
const post = (body: Record<string, unknown>) =>
    POST(new NextRequest("http://localhost/api/contact", {
        method: "POST", body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.0.${++ip}` },
    }));
const lead = { name: "Omar", email: "omar@acme-store.com", phone: "+966501234567", subject: "Store", message: "We need a custom store with mada", service: "ecommerce" };

beforeEach(() => {
    mongo.contact = makeModel({ defaults: { score: 0, stage: "lead", status: "new", isReaded: false, waStatus: "none" } });
    vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("POST /api/contact — lead source", () => {
    it("stores the landing page with the submit page, referrer and UTMs", async () => {
        const res = await post({ ...lead, sourcePage: "/ar/contact", landingPage: "/ar/our-services/ecommerce-app", sourceRef: "www.google.com", utmSource: "google", utmMedium: "cpc", utmCampaign: "store-ksa" });
        expect(res.status).toBe(201);
        const [c] = await mongo.contact.findMany({});
        expect(c).toMatchObject({ sourcePage: "/ar/contact", landingPage: "/ar/our-services/ecommerce-app", sourceRef: "www.google.com", utmSource: "google", utmMedium: "cpc", utmCampaign: "store-ksa" });
    });

    it("trims oversized source fields and ignores non-strings", async () => {
        await post({ ...lead, landingPage: "/ar/" + "x".repeat(1000), utmCampaign: { evil: true } });
        const [c] = await mongo.contact.findMany({});
        expect(String(c.landingPage).length).toBeLessThanOrEqual(300);
        expect(c.utmCampaign).toBeUndefined();
    });
});
