// E1 — GET /api/agent/config?locale=ar&page=/ar/moodle-lms (public).
// Widget config + page-aware prompt. Runs on every page view, so it reads cached
// settings and creates nothing: the agent_session cookie is set by the first chat
// message (POST /api/agent/chat). A visitor who already has one keeps it alive.
import { NextRequest, NextResponse } from "next/server";
import { supportWhatsappCached } from "@/lib/adminAlert";
import { getWidgetAgentConfig, pickPagePrompt, widgetAllowedOn } from "@/lib/agent";
import { workingHoursStatus } from "@/lib/agent/runtime/hours";
import { signedSessionId, touchSession } from "@/lib/agent/security/visitor-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    const url = new URL(req.url);
    const locale = url.searchParams.get("locale") === "en" ? "en" : "ar";
    const page = (url.searchParams.get("page") ?? "").slice(0, 300) || null;

    const [cfg, whatsapp] = await Promise.all([getWidgetAgentConfig(), supportWhatsappCached()]);
    const wh = workingHoursStatus(cfg.workingHours);
    // Off (→ the widget shows the WhatsApp button, FR-W8) when switched off or with no budget.
    const enabled = cfg.enabled.web && cfg.dailyBudgetUsd > 0;

    const res = NextResponse.json({
        enabled,
        hidden: !widgetAllowedOn(page), // dashboard / payment / sign-in pages (FR-W1)
        greeting: cfg.greeting[locale],
        suggestions: cfg.suggestions[locale],
        whatsapp,
        workingHours: { open: wh.open, tz: cfg.workingHours.tz, nextOpenAt: wh.nextOpenAt?.toISOString() ?? null },
        proactivePrompt: enabled ? pickPagePrompt(cfg.pagePromptRules, page, locale) : null,
    });
    res.headers.set("Cache-Control", "no-store");

    // A visitor who has chatted: keep their session (and its chat list) alive while
    // they browse. At most one write an hour per session; none for everyone else.
    const sessionId = enabled ? signedSessionId(req) : null;
    if (sessionId) await touchSession(sessionId);
    return res;
}
