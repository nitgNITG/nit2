import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Request 2026-12-16: a lead was only seen by whoever opened the dashboard.
// The team is now emailed about every real contact / quote form lead.

const { mongo, sendEmail, mailerConfigured } = vi.hoisted(() => ({
    mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
    sendEmail: vi.fn(),
    mailerConfigured: vi.fn(),
}));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin: vi.fn() }));
vi.mock("@/lib/mailer", () => ({ sendEmail, mailerConfigured }));

import { POST } from "@/app/api/contact/route";
import { signFormToken } from "@/lib/contactSpam";
import { buildLeadAlert, sendLeadAlert } from "@/lib/leadAlert";

const real = {
    name: "Sara Ahmed", email: "sara@acme-academy.com", phone: "+201001234567", subject: "Moodle academy",
    message: "We need a Moodle academy for 500 students", country: "eg", service: "moodle",
    budget: "5to20k", timeline: "1to3months", role: "manager", sourcePage: "/ar/contact",
};

let ipSeq = 0;
const post = (body: Record<string, unknown>) =>
    POST(new NextRequest("http://localhost/api/contact", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${++ipSeq}` },
    }));
const tokenFrom = (ago: number) => signFormToken(Date.now() - ago);

beforeEach(() => {
    vi.stubEnv("SECRET_JWT", "test-secret");
    vi.stubEnv("LEAD_NOTIFY_EMAIL", "sales@example.com,pm@example.com");
    vi.stubEnv("MAIL_USER", "sender@example.com");
    for (const k of ["WHATSAPP_VERIFY_NUMBER", "WHATSAPP_APP_SECRET", "WHATSAPP_WEBHOOK_VERIFY_TOKEN"]) vi.stubEnv(k, "");
    mongo.contact = makeModel({ defaults: { score: 0, stage: "lead", status: "new", isReaded: false } });
    sendEmail.mockReset().mockResolvedValue(undefined);
    mailerConfigured.mockReset().mockReturnValue(true);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("POST /api/contact → lead alert", () => {
    it("emails the team about a real lead", async () => {
        const res = await post({ ...real, formToken: tokenFrom(20_000) });
        expect(res.status).toBe(201);
        expect(sendEmail).toHaveBeenCalledTimes(1);
        const mail = sendEmail.mock.calls[0][0];
        expect(mail.to).toBe("sales@example.com,pm@example.com");
        expect(mail.subject).toContain("Sara Ahmed");
        expect(mail.text).toContain("+201001234567");
        expect(mail.text).toContain("We need a Moodle academy for 500 students");
        expect(mail.text).toContain("/ar/dashboard/contacts");
    });

    it("sends nothing for spam", async () => {
        await post({ ...real, formToken: "forged.token.here" });
        expect(sendEmail).not.toHaveBeenCalled();
    });

    it("sends nothing for a refused submission", async () => {
        const res = await post({ ...real, message: "hi" });
        expect(res.status).toBe(400);
        expect(sendEmail).not.toHaveBeenCalled();
    });

    it("still accepts the lead when the mail server fails or hangs", async () => {
        sendEmail.mockRejectedValue(new Error("535 bad credentials"));
        expect((await post({ ...real, formToken: tokenFrom(20_000) })).status).toBe(201);
        sendEmail.mockReturnValue(new Promise(() => {}));
        expect((await post({ ...real, formToken: tokenFrom(20_000) })).status).toBe(201);
    });
});

describe("lead alert", () => {
    it("escapes what the visitor typed, and keeps the subject on one line", () => {
        const mail = buildLeadAlert({ ...real, name: "Eve\r\nBcc: x@evil.com", message: '<a href="https://evil.example">click</a>' });
        expect(mail.subject).not.toMatch(/[\r\n]/);
        expect(mail.html).not.toContain("<a href=\"https://evil.example\"");
        expect(mail.html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;");
    });

    it("falls back to the sending account when no recipient is set", async () => {
        vi.stubEnv("LEAD_NOTIFY_EMAIL", "");
        expect(await sendLeadAlert(real)).toBe(true);
        expect(sendEmail.mock.calls[0][0].to).toBe("sender@example.com");
    });

    it("sends nothing, without failing, when mail is not configured", async () => {
        mailerConfigured.mockReturnValue(false);
        expect(await sendLeadAlert(real)).toBe(false);
        expect(sendEmail).not.toHaveBeenCalled();
    });
});
