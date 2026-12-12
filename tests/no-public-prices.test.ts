import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Decision 2026-12-12: the public site quotes no prices — services are priced per project
// (cost factors + "detailed quote within 24 hours"). The Academy self-serve plans on /pricing
// are the product's checkout and are out of scope here.

const { mongo, authAdmin } = vi.hoisted(() => ({
    mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
    authAdmin: vi.fn(async () => false),
}));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: vi.fn() }));

import { GET } from "@/app/api/plans/route";
import { FAQS } from "@/lib/faqData";
import { servicesData } from "@/lib/servicesData";

const ROOT = path.resolve(__dirname, "..");
const MONEY = /\d[\d,.]*\s*(?:ألف|مليون)?\s*(?:\$|USD|EGP|SAR|AED|جنيه|ريال|دولار|درهم)|(?:\$|USD|EGP|SAR|AED)\s*\d|(?:starts?|starting) from|تبدأ من|يبدأ من/i;

/** Every string in a nested object, with its dotted path. */
function strings(o: unknown, at = ""): [string, string][] {
    if (typeof o === "string") return [[at, o]];
    if (Array.isArray(o)) return o.flatMap((v, i) => strings(v, `${at}[${i}]`));
    if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => strings(v, at ? `${at}.${k}` : k));
    return [];
}

describe("no prices on the public site", () => {
    it.each(["ar", "en"])("the %s site text quotes no price (the quote form's budget choices aside)", (l) => {
        const json = JSON.parse(fs.readFileSync(path.join(ROOT, `public/languages/${l}.json`), "utf8"));
        const priced = strings(json).filter(([at, s]) => MONEY.test(s) && !at.startsWith("contact.form.budget."));
        expect(priced).toEqual([]);
    });

    it("no FAQ answer quotes a price", () => {
        expect(strings(FAQS).filter(([, s]) => MONEY.test(s))).toEqual([]);
    });

    it("no service page shows a price-package section", () => {
        const dir = path.join(ROOT, "app/[locale]/our-services");
        for (const service of fs.readdirSync(dir)) {
            const page = path.join(dir, service, "page.tsx");
            if (fs.existsSync(page)) expect(fs.readFileSync(page, "utf8"), service).not.toMatch(/Pricing/);
        }
    });

    it("names the loyalty project PayPoins, as everywhere else on the site", () => {
        expect(JSON.stringify(servicesData)).not.toContain("PayPoints");
    });
});

describe("GET /api/plans", () => {
    beforeEach(async () => {
        mongo.servicePlan = makeModel();
        await mongo.servicePlan.create({ data: { service: "moodle", nameAr: "باقة", nameEn: "Plan", price: 3000, currency: "USD", featuresAr: [], featuresEn: [], isActive: true, order: 0 } });
    });
    const get = async () => (await (await GET(new NextRequest("http://x/api/plans?service=moodle"))).json()).plans;

    it("gives visitors the plans without price or currency", async () => {
        authAdmin.mockResolvedValue(false);
        const [plan] = await get();
        expect(plan.nameEn).toBe("Plan");
        expect(plan).not.toHaveProperty("price");
        expect(plan).not.toHaveProperty("currency");
    });

    it("still gives the admin dashboard the price", async () => {
        authAdmin.mockResolvedValue(true);
        expect((await get())[0]).toMatchObject({ price: 3000, currency: "USD" });
    });
});
