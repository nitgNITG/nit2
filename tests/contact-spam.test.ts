import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Request 2026-12-06: 13 of the day's 13 contact-form leads were bots — random
// mixed-case strings in name / subject / message ("qKnHvifVQyKkDrTaKoX"), invalid
// +20 numbers, the top answer of every select (sa / moodle / under5k / immediate /
// owner), which the lead score rated Opportunity. They got past the honeypot and
// the per-IP rate limit. Spam is now kept but flagged, out of the leads, with a
// signed form token + time trap, and a Spam tab in the dashboard.

const { mongo, authAdmin } = vi.hoisted(() => ({
    mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
    authAdmin: vi.fn(),
}));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));

import { POST, GET, PATCH, DELETE } from "@/app/api/contact/route";
import { GET as TOKEN } from "@/app/api/contact/token/route";
import { looksRandom, signFormToken, checkFormToken, checkContactSpam, MIN_FILL_MS, MAX_TOKEN_AGE_MS } from "@/lib/contactSpam";
import { computeLeadScore } from "@/utils/leadScore";

let ipSeq = 0;
const post = (body: Record<string, unknown>) =>
    POST(new NextRequest("http://localhost/api/contact", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${++ipSeq}` },
    }));
const get = (qs: string) => GET(new NextRequest(`http://localhost/api/contact?${qs}`));
const patch = (body: unknown) => PATCH(new NextRequest("http://localhost/api/contact", { method: "PATCH", body: JSON.stringify(body) }));
const del = (qs: string) => DELETE(new NextRequest(`http://localhost/api/contact?${qs}`, { method: "DELETE" }));

/** A token issued `ago` ms before now — what the form holds once a person has filled it in. */
const tokenFrom = (ago: number) => signFormToken(Date.now() - ago);

// What the bots sent (shapes copied from the 2026-12-06 submissions).
const bot = {
    name: "qKnHvifVQyKkDrTaKoX", email: "kelvinfrancisco1993@gmail.com", phone: "+203803357640",
    subject: "VbUoMwRxTqPlNcAe", message: "ZyXwVuTsRqPoNmLkJiHg", country: "sa", service: "moodle",
    budget: "under5k", timeline: "immediate", role: "owner", sourcePage: "/en",
};
const real = {
    name: "Sara Ahmed", email: "sara@acme-academy.com", phone: "+201001234567", subject: "Moodle academy",
    message: "We need a Moodle academy for 500 students", country: "eg", service: "moodle",
    budget: "5to20k", timeline: "1to3months", role: "manager", sourcePage: "/ar/contact",
};

beforeEach(() => {
    vi.stubEnv("SECRET_JWT", "test-secret");
    for (const k of ["WHATSAPP_VERIFY_NUMBER", "WHATSAPP_APP_SECRET", "WHATSAPP_WEBHOOK_VERIFY_TOKEN"]) vi.stubEnv(k, "");
    mongo.contact = makeModel({ defaults: { score: 0, stage: "lead", status: "new", isReaded: false, waStatus: "none" } });
    authAdmin.mockReset().mockResolvedValue(true);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("looksRandom", () => {
    it.each(["qKnHvifVQyKkDrTaKoX", "VbUoMwRxTqPlNcAe", "ZyXwVuTsRqPoNmLkJiHg", "aBcDeFgHiJ"])("flags %s", (s) => {
        expect(looksRandom(s)).toBe(true);
    });
    it.each([
        "Sara Ahmed", "Moodle academy", "مرحباً، أريد منصة تعليمية", "JavaScript", "McDonalds",
        "abcdefghijklmno", "ABCDEFGHIJKL", "iPhoneApp", "0123456789", "ahmed.ncit2020", "", "short",
    ])("leaves %s alone", (s) => {
        expect(looksRandom(s)).toBe(false);
    });
    it("ignores non-strings", () => {
        expect(looksRandom(undefined)).toBe(false);
        expect(looksRandom(12345678901)).toBe(false);
    });
});

describe("form token", () => {
    it("accepts a token held for more than a few seconds", () => {
        expect(checkFormToken(tokenFrom(MIN_FILL_MS + 1000))).toBe("ok");
    });
    it("flags a form sent right after it was issued (a script, not a person)", () => {
        expect(checkFormToken(tokenFrom(200))).toBe("too_fast");
    });
    it("calls a day-old token expired", () => {
        expect(checkFormToken(tokenFrom(MAX_TOKEN_AGE_MS + 1000))).toBe("expired");
    });
    it("rejects a forged or tampered token", () => {
        const t = tokenFrom(10_000);
        const [ts, nonce, sig] = t.split(".");
        expect(checkFormToken(`${ts}.${nonce}.${sig.slice(0, -2)}xx`)).toBe("invalid");
        expect(checkFormToken(`${(parseInt(ts, 36) - 5000).toString(36)}.${nonce}.${sig}`)).toBe("invalid");
        expect(checkFormToken("garbage")).toBe("invalid");
    });
    it("rejects a token signed with another secret", () => {
        const t = tokenFrom(10_000);
        vi.stubEnv("SECRET_JWT", "other-secret");
        expect(checkFormToken(t)).toBe("invalid");
    });
    it("reports a missing token as missing", () => {
        expect(checkFormToken(undefined)).toBe("missing");
        expect(checkFormToken("")).toBe("missing");
    });
    it("GET /api/contact/token hands out a token that checks out once a person has had time", async () => {
        const res = await TOKEN();
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        const { token } = await res.json();
        expect(checkFormToken(token)).toBe("too_fast");
        expect(checkFormToken(token, Date.now() + MIN_FILL_MS + 100)).toBe("ok");
    });
});

describe("checkContactSpam", () => {
    it("random text in two fields is spam on its own", () => {
        expect(checkContactSpam({ ...real, name: bot.name, message: bot.message, token: "ok" })).toMatchObject({ spam: true, reasons: ["random_text"] });
    });
    it("one weak sign is not spam: a company landline, or a page opened before the deploy", () => {
        expect(checkContactSpam({ ...real, phone: "+20223456789", token: "ok" })).toEqual({ spam: false, reasons: ["invalid_phone"] });
        expect(checkContactSpam({ ...real, token: "missing" })).toEqual({ spam: false, reasons: ["no_token"] });
    });
    it("two weak signs together are spam", () => {
        expect(checkContactSpam({ ...real, phone: "+203803357640", token: "missing" }).spam).toBe(true);
    });
    it("a forged token or a form sent too fast is spam", () => {
        expect(checkContactSpam({ ...real, token: "invalid" }).spam).toBe(true);
        expect(checkContactSpam({ ...real, token: "too_fast" }).spam).toBe(true);
    });
    it("a real lead with a valid token is clean", () => {
        expect(checkContactSpam({ ...real, token: "ok" })).toEqual({ spam: false, reasons: [] });
    });
});

describe("lead score", () => {
    it("never rates a random-text message as a hot lead, whatever the selects say", () => {
        expect(computeLeadScore({ ...bot, message: bot.message })).toEqual({ score: 0, stage: "lead" });
    });
    it("still scores a real message with the same answers", () => {
        expect(computeLeadScore({ ...bot, phone: "+966501234567", message: "We want a Moodle platform for our training centre" }).stage).toBe("opportunity");
    });
});

describe("POST /api/contact", () => {
    it("saves a bot submission as spam, scored 0, and answers it like any other", async () => {
        const res = await post(bot);
        expect(res.status).toBe(201);
        expect(await res.json()).toEqual({ message: "تم الارسال بنجاح" });
        expect(mongo.contact.rows).toHaveLength(1);
        expect(mongo.contact.rows[0]).toMatchObject({ spam: true, score: 0, stage: "lead" });
        expect(mongo.contact.rows[0].spamReasons).toEqual(expect.arrayContaining(["random_text", "invalid_phone", "no_token"]));
    });

    it("flags a real-looking form sent straight to the API too fast", async () => {
        await post({ ...real, formToken: tokenFrom(100) });
        expect(mongo.contact.rows[0]).toMatchObject({ spam: true, spamReasons: ["too_fast"] });
    });

    it("keeps a real lead sent from the form as a lead, scored normally", async () => {
        await post({ ...real, formToken: tokenFrom(20_000) });
        const row = mongo.contact.rows[0];
        expect(row.spam).toBeUndefined();
        expect(row.spamReasons).toBeUndefined();
        expect(row.score).toBeGreaterThan(0);
    });

    it("keeps a lead with one weak sign, and records it for sales to see", async () => {
        await post({ ...real, phone: "+20223456789", formToken: tokenFrom(20_000) });
        expect(mongo.contact.rows[0]).toMatchObject({ spamReasons: ["invalid_phone"] });
        expect(mongo.contact.rows[0].spam).toBeUndefined();
    });

    it("issues no WhatsApp verification code to spam", async () => {
        vi.stubEnv("WHATSAPP_VERIFY_NUMBER", "201091568240");
        vi.stubEnv("WHATSAPP_APP_SECRET", "s");
        vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "t");
        const res = await post({ ...bot, phone: "+201001234567" });
        expect(res.status).toBe(201);
        expect((await res.json()).whatsappVerify).toBeUndefined();
        expect(mongo.contact.rows[0]).toMatchObject({ spam: true, waStatus: "none" });
        expect(mongo.contact.rows[0].waCode).toBeUndefined();
    });
});

describe("dashboard API", () => {
    const seed = async () => {
        const lead = await mongo.contact.create({ data: { ...real, stage: "mql", isReaded: false } });  // saved before the flag existed
        const ok = await mongo.contact.create({ data: { ...real, name: "Omar", stage: "sql", spam: false } });
        const spam = await mongo.contact.create({ data: { ...bot, stage: "lead", spam: true, spamReasons: ["random_text"] } });
        return { lead, ok, spam };
    };

    it("lists leads without spam, and spam only with ?spam=1", async () => {
        const { lead, ok, spam } = await seed();
        const leads = (await (await get("skip=0")).json()).contacts.map((c: { id: string }) => c.id);
        expect(leads.sort()).toEqual([lead.id, ok.id].sort());
        const junk = (await (await get("skip=0&spam=1")).json()).contacts.map((c: { id: string }) => c.id);
        expect(junk).toEqual([spam.id]);
    });

    it("keeps spam out of the unread count and the funnel, and counts it apart", async () => {
        await seed();
        expect((await (await get("isRead=1")).json()).count).toBe(2);
        const summary = await (await get("summary=1")).json();
        expect(summary).toMatchObject({ lead: 0, mql: 1, sql: 1, spam: 1 });
        expect(summary.countries).toEqual({ eg: 2 });
    });

    it("marks leads as spam, and back as not spam with a fresh score", async () => {
        const { lead, spam } = await seed();
        expect((await patch({ ids: [lead.id], spam: true })).status).toBe(200);
        expect(mongo.contact.rows.find((r) => r.id === lead.id)).toMatchObject({ spam: true, spamReasons: ["manual"] });

        // A false positive: a real message that tripped the rules.
        await mongo.contact.update({ where: { id: spam.id }, data: { message: "We need a Moodle academy for 500 students", score: 0 } });
        expect((await patch({ ids: [spam.id], spam: false })).status).toBe(200);
        const back = mongo.contact.rows.find((r) => r.id === spam.id)!;
        expect(back).toMatchObject({ spam: false, spamReasons: [] });
        expect(back.score).toBeGreaterThan(0);
    });

    it("re-checks saved leads and moves the bots to Spam, leaving real leads", async () => {
        const { lead, ok } = await seed();
        const oldBot = await mongo.contact.create({ data: { ...bot, score: 95, stage: "opportunity" } });
        const res = await patch({ action: "recheck" });
        expect(await res.json()).toEqual({ checked: 3, flagged: 1 });
        expect(mongo.contact.rows.find((r) => r.id === oldBot.id)).toMatchObject({ spam: true, score: 0, stage: "lead" });
        expect(mongo.contact.rows.find((r) => r.id === lead.id)!.spam).toBeUndefined();
        expect(mongo.contact.rows.find((r) => r.id === ok.id)!.spam).toBe(false);
    });

    it("deletes several leads at once, and every spam lead at once", async () => {
        const { lead, ok } = await seed();
        await mongo.contact.create({ data: { ...bot, spam: true } });
        expect(await (await del("spam=all")).json()).toMatchObject({ count: 2 });
        expect(mongo.contact.rows.map((r) => r.id).sort()).toEqual([lead.id, ok.id].sort());
        expect(await (await del(`ids=${lead.id},not-an-id`)).json()).toMatchObject({ count: 1 });
        expect(mongo.contact.rows.map((r) => r.id)).toEqual([ok.id]);
    });

    it("refuses bad id lists", async () => {
        await seed();
        expect((await del("ids=not-an-id")).status).toBe(400);
        expect((await patch({ ids: ["nope"], spam: true })).status).toBe(400);
        expect(mongo.contact.rows).toHaveLength(3);
    });

    it("refuses everything to a non-admin", async () => {
        await seed();
        authAdmin.mockResolvedValue(false);
        expect((await get("skip=0&spam=1")).status).toBe(401);
        expect((await patch({ action: "recheck" })).status).toBe(401);
        expect((await patch({ ids: [mongo.contact.rows[0].id], spam: true })).status).toBe(401);
        expect((await del("spam=all")).status).toBe(401);
        expect(mongo.contact.rows).toHaveLength(3);
        expect(mongo.contact.rows.filter((r) => r.spam === true)).toHaveLength(1);
    });
});
