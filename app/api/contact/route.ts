import { NextRequest, NextResponse } from "next/server";
import prisma from '@/prisma/client';
import { authAdmin } from "@/lib/predict";
import { computeLeadScore } from "@/utils/leadScore";
// Disposable / known-spam email domains — shared with the AI agent's capture_lead.
import { BLOCKED_DOMAINS } from "@/lib/spamRules";
import { whatsappVerifyConfig, newVerifyCode, verifyLink, isPlausibleLeadPhone } from "@/lib/whatsappVerify";
import { localeFromPath } from "@/lib/leadTracking";
import { checkContactSpam, checkFormToken, NOT_SPAM } from "@/lib/contactSpam";
import { sendLeadAlert } from "@/lib/leadAlert";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// ── Simple in-memory rate limiter: max 3 submissions per IP per 10 min ────────
const ipCache = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = ipCache.get(ip);
    if (!entry || now > entry.resetAt) {
        ipCache.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
        return true; // allowed
    }
    if (entry.count >= RATE_LIMIT) return false; // blocked
    entry.count++;
    return true;
}

/** A code no other lead holds (a clash in 32^6 is vanishingly rare, but cheap to rule out). */
async function uniqueVerifyCode(): Promise<string> {
    for (let i = 0; i < 4; i++) {
        const code = newVerifyCode();
        if (!(await prisma.contact.findFirst({ where: { waCode: code }, select: { id: true } }))) return code;
    }
    return newVerifyCode();
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { name, email, phone, subject, message, country, service, budget, timeline, role, pain, _hp, locale } = body;
        // Lead source — browser-supplied text: strings only, trimmed (see lib/attribution.ts).
        const src = (v: unknown, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
        const sourcePage = src(body.sourcePage), landingPage = src(body.landingPage), sourceRef = src(body.sourceRef, 200);
        const utmSource = src(body.utmSource, 100), utmMedium = src(body.utmMedium, 100), utmCampaign = src(body.utmCampaign, 150);

        // ── Honeypot check (bots fill hidden fields, humans don't) ────────────
        if (_hp) {
            console.warn('[Contact] 🍯 Honeypot triggered');
            return NextResponse.json({ message: 'تم الارسال بنجاح' }, { status: 201 }); // fake success
        }

        // ── Rate limit by IP ──────────────────────────────────────────────────
        const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
        if (!checkRateLimit(ip)) {
            console.warn(`[Contact] 🚫 Rate limit hit: ${ip}`);
            return NextResponse.json({ message: 'لقد تجاوزت الحد المسموح. يرجى المحاولة لاحقاً.' }, { status: 429 });
        }

        if (!name || !email || !phone || !subject || !message)
            return NextResponse.json({ message: 'يرجي ادخال جميع البيانات' }, { status: 400 });

        // ── Blocked / disposable email domain ────────────────────────────────
        const domain = email.split('@')[1]?.toLowerCase();
        if (!domain || BLOCKED_DOMAINS.has(domain)) {
            console.warn(`[Contact] 🚫 Blocked domain: ${domain}`);
            return NextResponse.json({ message: 'يرجى استخدام بريد إلكتروني صحيح' }, { status: 400 });
        }

        // ── Message too short (likely spam) ──────────────────────────────────
        if (message.trim().length < 10) {
            return NextResponse.json({ message: 'يرجى كتابة رسالة أكثر تفصيلاً' }, { status: 400 });
        }

        // ── WhatsApp verification (dormant unless WHATSAPP_* env vars are set) ─
        const waConfig = whatsappVerifyConfig();
        if (waConfig && !isPlausibleLeadPhone(phone)) {
            return NextResponse.json({ message: 'يرجى التأكد من رقم الهاتف وكود الدولة', code: 'invalid_phone' }, { status: 400 });
        }

        // ── Spam (lib/contactSpam.ts): saved, but flagged and kept out of the leads ─
        // The bot gets the same answer as everyone else, so it learns nothing.
        const verdict = checkContactSpam({ name, subject, message, pain, phone, token: checkFormToken(body.formToken) });
        if (verdict.spam) {
            await prisma.contact.create({
                data: {
                    name, email, phone, subject, message, country, service, budget, timeline, role, pain,
                    score: 0, stage: 'lead', spam: true, spamReasons: verdict.reasons,
                    sourcePage, landingPage, sourceRef, utmSource, utmMedium, utmCampaign,
                },
            });
            console.warn(`[Contact] 🗑 Spam (${verdict.reasons.join(', ')}): ${email} ip:${ip}`);
            return NextResponse.json({ message: 'تم الارسال بنجاح' }, { status: 201 });
        }

        const waCode = waConfig ? await uniqueVerifyCode() : undefined;

        const { score, stage } = computeLeadScore({ email, phone, role, service, budget, timeline, pain, message });

        await prisma.contact.create({
            data: {
                name, email, phone, subject, message, country, service, budget, timeline, role, pain, score, stage,
                ...(verdict.reasons.length ? { spamReasons: verdict.reasons } : {}), // weak signals, shown to sales
                sourcePage, landingPage, sourceRef, utmSource, utmMedium, utmCampaign,
                ...(waCode ? { waStatus: 'pending', waCode } : {}),
            },
        });

        console.log(`[Contact] ✅ ${email} → stage:${stage} score:${score} | from:${sourcePage} ref:${sourceRef ?? 'direct'} utm:${utmSource ?? '-'}`);

        // Not awaited: the visitor doesn't wait for the mail server, and sendLeadAlert never throws.
        void sendLeadAlert({ name, email, phone, subject, message, country, service, budget, timeline, role, pain, stage, score, sourcePage, sourceRef, utmSource });

        // WhatsApp notification for hot leads (SQL / Opportunity)
        if (stage === 'sql' || stage === 'opportunity') {
            const NOTIFY_NUMBER = process.env.WHATSAPP_NOTIFY_NUMBER; // e.g. +201091568240
            if (NOTIFY_NUMBER) {
                const msg = encodeURIComponent(
                    `🔥 Lead جديد!\nالاسم: ${name}\nالخدمة: ${service ?? '—'}\nالميزانية: ${budget ?? '—'}\nالدولة: ${country ?? '—'}\nالهاتف: ${phone ?? '—'}\nمن: ${sourcePage ?? '/'}`
                );
                // Log the WhatsApp link — can be used with any WA gateway/webhook
                console.log(`[Contact] 🔔 Hot lead WA link: https://wa.me/${NOTIFY_NUMBER.replace('+','')}?text=${msg}`);
            }
        }
        if (waConfig && waCode) {
            const lang = locale === 'en' || locale === 'ar' ? locale : localeFromPath(typeof sourcePage === 'string' ? sourcePage : '');
            return NextResponse.json({
                message: 'تم الارسال بنجاح',
                whatsappVerify: { url: verifyLink(waCode, lang, waConfig.number), code: waCode },
            }, { status: 201 });
        }
        return NextResponse.json({ message: 'تم الارسال بنجاح' }, { status: 201 });
    } catch (error: any) {
        console.error('[Contact POST]', error.message);
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}

export async function GET(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });

        const { searchParams } = new URL(req.url);

        // Unread count
        if (searchParams.get('isRead')) {
            const count = await prisma.contact.count({ where: { isReaded: false, ...NOT_SPAM } });
            return NextResponse.json({ count }, { status: 200 });
        }

        // Funnel summary + service breakdown + country breakdown
        if (searchParams.get('summary')) {
            const COUNTRIES = ['sa', 'ae', 'qa', 'kw', 'bh', 'om', 'jo', 'eg', 'other'];
            const SOURCE_PAGES = ['/', '/contact', '/moodle-lms', '/ecommerce-app', '/get-quote', '/blog', '/who-us', '/our-projects'];
            const real = (where: Record<string, unknown>) => prisma.contact.count({ where: { ...where, ...NOT_SPAM } });
            const [spam, lead, mql, sql, opportunity, moodle, ecommerce, custom, svcOther, ...rest] = await Promise.all([
                prisma.contact.count({ where: { spam: true } }),
                real({ stage: 'lead' }),
                real({ stage: 'mql' }),
                real({ stage: 'sql' }),
                real({ stage: 'opportunity' }),
                real({ service: 'moodle' }),
                real({ service: 'ecommerce' }),
                real({ service: 'custom' }),
                real({ service: 'other' }),
                ...COUNTRIES.map(c => real({ country: c })),
                ...SOURCE_PAGES.map(p => real({ sourcePage: { contains: p } })),
            ]);
            const countryCounts = rest.slice(0, COUNTRIES.length);
            const pageCounts    = rest.slice(COUNTRIES.length);
            const countries = Object.fromEntries(
                COUNTRIES.map((c, i) => [c, countryCounts[i]]).filter(([, v]) => (v as number) > 0)
            );
            const pages = Object.fromEntries(
                SOURCE_PAGES.map((p, i) => [p, pageCounts[i]]).filter(([, v]) => (v as number) > 0)
            );
            return NextResponse.json({ lead, mql, sql, opportunity, spam, services: { moodle, ecommerce, custom, other: svcOther }, countries, pages }, { status: 200 });
        }

        // Paginated list (with optional stage/status/sort filter). Spam only with ?spam=1.
        const onlySpam = searchParams.get('spam') === '1';
        const skip    = parseInt(searchParams.get('skip') || '0');
        const stage   = searchParams.get('stage')    || undefined;
        const status  = searchParams.get('status')   || undefined;
        const rawWa   = searchParams.get('waStatus');
        const waStatus = rawWa === 'verified' || rawWa === 'pending' ? rawWa : undefined;
        const rawSort = searchParams.get('orderBy')  || 'createdAt';
        const rawDir  = searchParams.get('orderDir') || 'desc';

        const ALLOWED_SORT = ['createdAt', 'score', 'name', 'country', 'service', 'budget', 'stage'];
        const sortField = ALLOWED_SORT.includes(rawSort) ? rawSort : 'createdAt';
        const sortDir   = rawDir === 'asc' ? 'asc' : 'desc';

        const contacts = await prisma.contact.findMany({
            where: {
                ...(stage ? { stage } : {}), ...(status ? { status } : {}), ...(waStatus ? { waStatus } : {}),
                ...(onlySpam ? { spam: true } : NOT_SPAM),
            },
            skip,
            take: 20,
            orderBy: { [sortField]: sortDir },
        });
        return NextResponse.json({ contacts }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}

// Mark all as read
export async function PUT(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        await prisma.contact.updateMany({ data: { isReaded: true } });
        return NextResponse.json({ message: 'Successfully updated' }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}

// Delete one contact (?id=), several (?ids=a,b,c) or every spam one (?spam=all)
export async function DELETE(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const { searchParams } = new URL(req.url);
        if (searchParams.get('spam') === 'all') {
            const { count } = await prisma.contact.deleteMany({ where: { spam: true } });
            return NextResponse.json({ message: 'Deleted', count }, { status: 200 });
        }
        const ids = searchParams.get('ids');
        if (ids) {
            const list = ids.split(',').map(s => s.trim()).filter(s => OBJECT_ID.test(s)).slice(0, 500);
            if (!list.length) return NextResponse.json({ message: 'ids required' }, { status: 400 });
            const { count } = await prisma.contact.deleteMany({ where: { id: { in: list } } });
            return NextResponse.json({ message: 'Deleted', count }, { status: 200 });
        }
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ message: 'id required' }, { status: 400 });
        await prisma.contact.delete({ where: { id } });
        return NextResponse.json({ message: 'Deleted' }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}

// Update status / notes per contact; mark spam / not spam ({ ids, spam }); re-check
// every lead against the spam rules ({ action: 'recheck' }).
export async function PATCH(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const body = await req.json();
        const { id, status, notes } = body;

        if (body.action === 'recheck') {
            const leads = await prisma.contact.findMany({
                where: NOT_SPAM, take: 5000,
                select: { id: true, name: true, subject: true, message: true, pain: true, phone: true },
            });
            const flagged = leads
                .map(c => ({ id: c.id, ...checkContactSpam(c) }))
                .filter(v => v.spam);
            for (const v of flagged) {
                await prisma.contact.update({ where: { id: v.id }, data: { spam: true, spamReasons: v.reasons, score: 0, stage: 'lead' } });
            }
            return NextResponse.json({ checked: leads.length, flagged: flagged.length }, { status: 200 });
        }

        if (Array.isArray(body.ids) && typeof body.spam === 'boolean') {
            const ids = (body.ids as unknown[]).filter((s): s is string => typeof s === 'string' && OBJECT_ID.test(s)).slice(0, 500);
            if (!ids.length) return NextResponse.json({ message: 'ids required' }, { status: 400 });
            if (body.spam) {
                const { count } = await prisma.contact.updateMany({ where: { id: { in: ids } }, data: { spam: true, spamReasons: ['manual'] } });
                return NextResponse.json({ count }, { status: 200 });
            }
            // Not spam: back among the leads, scored as a real submission would be.
            const rows = await prisma.contact.findMany({ where: { id: { in: ids } } });
            for (const c of rows) {
                const { score, stage } = computeLeadScore({
                    email: c.email, phone: c.phone ?? undefined, role: c.role ?? undefined, service: c.service ?? undefined,
                    budget: c.budget ?? undefined, timeline: c.timeline ?? undefined, pain: c.pain ?? undefined, message: c.message,
                });
                await prisma.contact.update({ where: { id: c.id }, data: { spam: false, spamReasons: [], score, stage } });
            }
            return NextResponse.json({ count: rows.length }, { status: 200 });
        }

        if (!id) return NextResponse.json({ message: 'id required' }, { status: 400 });
        const updated = await prisma.contact.update({
            where: { id },
            data: { ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}) },
        });
        return NextResponse.json({ contact: updated }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}
