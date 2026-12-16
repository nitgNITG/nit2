// Email the team when a contact / quote form lead arrives (app/api/contact).
// Without it a lead is only seen by whoever happens to open the dashboard.
// Spam (lib/contactSpam.ts) never gets here.
//
// Env (server-only), on top of the MAIL_* account of lib/mailer.ts:
//   LEAD_NOTIFY_EMAIL  who gets the alert, comma-separated. Empty = MAIL_USER.
import { mailerConfigured, sendEmail } from "@/lib/mailer";

export interface Lead {
    name: string;
    email: string;
    phone?: string;
    subject: string;
    message: string;
    country?: string;
    service?: string;
    budget?: string;
    timeline?: string;
    role?: string;
    pain?: string;
    stage?: string;
    score?: number;
    sourcePage?: string;
    sourceRef?: string;
    utmSource?: string;
}

const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const oneLine = (s: unknown, max = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function leadAlertRecipients(): string {
    return (process.env.LEAD_NOTIFY_EMAIL || process.env.MAIL_USER || "").trim();
}

export function buildLeadAlert(lead: Lead): { subject: string; text: string; html: string } {
    const site = (process.env.NEXT_PUBLIC_BASE_URL || "https://www.nitg-eg.com").replace(/\/$/, "");
    const link = `${site}/ar/dashboard/contacts`;
    const hot = lead.stage === "sql" || lead.stage === "opportunity";
    const rows = ([
        ["الاسم", lead.name],
        ["الهاتف", lead.phone],
        ["البريد", lead.email],
        ["الموضوع", lead.subject],
        ["الخدمة", lead.service],
        ["الدولة", lead.country],
        ["الميزانية", lead.budget],
        ["المدى الزمني", lead.timeline],
        ["الدور", lead.role],
        ["المشكلة", lead.pain],
        ["الرسالة", lead.message],
        ["التقييم", lead.stage ? `${lead.stage} (${lead.score ?? 0})` : undefined],
        ["من صفحة", lead.sourcePage],
        ["المصدر", lead.utmSource || lead.sourceRef || "direct"],
    ] as [string, unknown][])
        .filter(([, v]) => typeof v === "string" && v.trim())
        .map(([k, v]) => [k, String(v).trim().slice(0, 4000)] as const);

    const title = `${hot ? "🔥 " : ""}رسالة جديدة من الموقع — ${oneLine(lead.name, 60)}`;
    return {
        subject: title,
        text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${link}`,
        html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:14px;color:#1F2A27">
<h2 style="color:#1F7361;font-size:16px">${escapeHtml(title)}</h2>
<table cellpadding="6" style="border-collapse:collapse">${rows
            .map(([k, v]) => `<tr><td style="color:#1F7361;vertical-align:top;white-space:nowrap">${k}</td><td style="white-space:pre-wrap"><bdi>${escapeHtml(v)}</bdi></td></tr>`)
            .join("")}</table>
<p><a href="${escapeHtml(link)}">فتح الرسائل في لوحة التحكم</a></p>
</div>`,
    };
}

/** Never throws: the visitor's message is already saved, and mail trouble must not fail it. */
export async function sendLeadAlert(lead: Lead): Promise<boolean> {
    const to = leadAlertRecipients();
    if (!to || !mailerConfigured()) {
        console.warn("[Contact] lead alert not sent: MAIL_HOST / MAIL_USER / MAIL_PASS are not set");
        return false;
    }
    try {
        await sendEmail({ to, ...buildLeadAlert(lead) });
        return true;
    } catch (error) {
        console.error("[Contact] lead alert failed:", error instanceof Error ? error.message : error);
        return false;
    }
}
