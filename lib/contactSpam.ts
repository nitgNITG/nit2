// Contact-form spam rules (app/api/contact).
//
// Spam is *soft*: a flagged submission is still saved, with `spam: true` and the
// reasons, so the dashboard can show it in its own Spam tab and a human can say
// "not spam". The bot gets the same 201 as everyone else, so it learns nothing.
//
// What the bots that hit nitg-eg.com send (Dec 2026): random mixed-case strings
// in name, subject and message ("qKnHvifVQyKkDrTaKoX"), invalid phone numbers,
// and the top answer of every select, which the old lead score rated Opportunity.
// They post straight to the API (or fill only the visible fields), so the
// honeypot never fires and they come from many IPs, so the rate limit doesn't.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { isPlausibleLeadPhone } from "@/lib/whatsappVerify";

/**
 * A "word" no human types: one run of 10+ letters/digits, no spaces, with upper
 * and lower case mixed at random ("qKnHvifVQyKkDrTaKoX"). Real names, subjects
 * and messages have spaces; a run-on brand name ("McDonaldsCorp") flips case
 * far less often than random text does.
 */
export function looksRandom(value: unknown): boolean {
    if (typeof value !== "string") return false;
    const s = value.trim();
    if (s.length < 10 || !/^[A-Za-z0-9]+$/.test(s)) return false;
    const upper = (s.match(/[A-Z]/g) ?? []).length;
    const lower = (s.match(/[a-z]/g) ?? []).length;
    if (upper < 3 || lower < 3) return false;
    const letters = s.replace(/[^A-Za-z]/g, "");
    let flips = 0;
    for (let i = 1; i < letters.length; i++) {
        const a = letters[i - 1], b = letters[i];
        if ((a === a.toUpperCase()) !== (b === b.toUpperCase())) flips++;
    }
    return flips / (letters.length - 1) >= 0.4;
}

// ── Signed form token (+ time trap) ──────────────────────────────────────────
// The form asks GET /api/contact/token for a token when it renders and sends it
// back with the submission. It proves the post came from our page, and when:
// a person needs more than a few seconds to fill the form; a script does not.

export const MIN_FILL_MS = 3_000;
export const MAX_TOKEN_AGE_MS = 24 * 60 * 60 * 1000;

function tokenSecret(): string {
    return process.env.FORM_TOKEN_SECRET || process.env.SECRET_JWT || "";
}

function sign(payload: string): string {
    return createHmac("sha256", tokenSecret()).update(`contact-form:${payload}`).digest("base64url");
}

export function signFormToken(now = Date.now()): string {
    const payload = `${now.toString(36)}.${randomBytes(6).toString("base64url")}`;
    return `${payload}.${sign(payload)}`;
}

export type TokenCheck = "ok" | "missing" | "invalid" | "too_fast" | "expired";

export function checkFormToken(token: unknown, now = Date.now()): TokenCheck {
    if (typeof token !== "string" || !token) return "missing";
    const parts = token.split(".");
    if (parts.length !== 3 || !tokenSecret()) return "invalid";
    const payload = `${parts[0]}.${parts[1]}`;
    const want = Buffer.from(sign(payload));
    const got = Buffer.from(parts[2]);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return "invalid";
    const issued = parseInt(parts[0], 36);
    if (!Number.isFinite(issued)) return "invalid";
    const age = now - issued;
    if (age < MIN_FILL_MS) return "too_fast";
    if (age > MAX_TOKEN_AGE_MS) return "expired";
    return "ok";
}

// ── The verdict ──────────────────────────────────────────────────────────────

export interface SpamInput {
    name?: unknown;
    subject?: unknown;
    message?: unknown;
    pain?: unknown;
    phone?: unknown;
    /** Leave out when re-checking saved leads (tokens aren't stored). */
    token?: TokenCheck;
}

/**
 * Strong reasons flag a lead on their own; weak ones only in pairs, because each
 * alone has innocent causes: a company landline fails the mobile-number check,
 * and a page opened before a deploy posts without a token.
 */
export const STRONG_REASONS = new Set(["random_text", "bad_token", "too_fast"]);

export function checkContactSpam(input: SpamInput): { spam: boolean; reasons: string[] } {
    const reasons: string[] = [];
    const randomFields = [input.name, input.subject, input.message, input.pain].filter(looksRandom).length;
    if (randomFields >= 2) reasons.push("random_text");
    else if (randomFields === 1) reasons.push("random_field");

    if (typeof input.phone !== "string" || !isPlausibleLeadPhone(input.phone)) reasons.push("invalid_phone");

    if (input.token === "invalid") reasons.push("bad_token");
    else if (input.token === "too_fast") reasons.push("too_fast");
    else if (input.token === "missing") reasons.push("no_token");
    else if (input.token === "expired") reasons.push("old_token");

    const strong = reasons.some((r) => STRONG_REASONS.has(r));
    const weak = reasons.filter((r) => !STRONG_REASONS.has(r)).length;
    return { spam: strong || weak >= 2, reasons };
}

/** Prisma filter for leads not flagged as spam (leads saved before the flag existed have no `spam` field). */
export const NOT_SPAM = { OR: [{ spam: { isSet: false } }, { spam: false }] };
