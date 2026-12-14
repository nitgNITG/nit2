// Admin API for the sites allowed to run the accessibility widget (WidgetSite).
//   GET     list every row
//   POST    add a row
//   PATCH   change a row (body carries `id`)
//   DELETE  remove a row (?id=…)
// Admin only: every method starts with authAdmin. Dates travel as ISO strings with
// an offset (the dashboard turns Cairo wall-clock time into UTC before sending).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "prismamysql";
import mysql from "@/lib/prismaMysql";
import { authAdmin } from "@/lib/predict";
import { clearWidgetSitesCache } from "@/lib/widgetSites";
import { normalizeDomain, siteStatus } from "@/lib/widgetSiteRules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The data-* attributes of the <script> tag the server may set for a site (see docs/A11Y_WIDGET.md).
const OPTION_KEYS = ["lang", "side", "bottom", "offset", "color", "gradient", "credit", "beside", "gap"] as const;
const Options = z
    .strictObject(Object.fromEntries(OPTION_KEYS.map((k) => [k, z.string().max(200).optional()])) as Record<(typeof OPTION_KEYS)[number], z.ZodOptional<z.ZodString>>)
    .transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")));

const Domain = z.string().transform((s, ctx) => {
    const d = normalizeDomain(s);
    if (!d) ctx.addIssue({ code: "custom", message: `Not a valid domain: ${s}` });
    return d ?? "";
});
const Instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const Fields = {
    name: z.string().trim().min(1).max(120),
    domains: z.array(Domain).min(1).max(20).transform((a) => Array.from(new Set(a))),
    startsAt: Instant,
    endsAt: Instant.nullable(),
    active: z.boolean(),
    options: Options.nullable(),
    tenantSlug: z.string().trim().max(120).nullable().transform((s) => s || null),
    notes: z.string().max(5000).nullable().transform((s) => (s?.trim() ? s : null)),
};

const endsAfterStart = (v: { startsAt?: Date; endsAt?: Date | null }) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt;
const DATE_MSG = { message: "endsAt must be after startsAt", path: ["endsAt"] };

const CreateBody = z
    .strictObject({
        ...Fields,
        endsAt: Fields.endsAt.default(null),
        active: Fields.active.default(true),
        options: Fields.options.default(null),
        tenantSlug: Fields.tenantSlug.default(null),
        notes: Fields.notes.default(null),
    })
    .refine(endsAfterStart, DATE_MSG);

const PatchBody = z
    .strictObject({
        id: z.string().min(1),
        name: Fields.name.optional(),
        domains: Fields.domains.optional(),
        startsAt: Fields.startsAt.optional(),
        endsAt: Fields.endsAt.optional(),
        active: Fields.active.optional(),
        options: Fields.options.optional(),
        tenantSlug: Fields.tenantSlug.optional(),
        notes: Fields.notes.optional(),
    })
    .refine(endsAfterStart, DATE_MSG);

const deny = () => NextResponse.json({ message: "Unauthorized" }, { status: 401 });
const bad = (e: z.ZodError) =>
    NextResponse.json({ message: e.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ") }, { status: 400 });

const withStatus = <T extends { active: boolean; startsAt: Date; endsAt: Date | null }>(row: T, now = new Date()) => ({ ...row, status: siteStatus(row, now) });

async function body(req: NextRequest): Promise<unknown> {
    try { return await req.json(); } catch { return undefined; }
}

export async function GET(req: NextRequest) {
    if (!(await authAdmin(req))) return deny();
    const rows = await mysql.widgetSite.findMany({ where: { widget: "a11y" }, orderBy: [{ createdAt: "desc" }] });
    const now = new Date();
    return NextResponse.json({ items: rows.map((r: any) => withStatus(r, now)) });
}

export async function POST(req: NextRequest) {
    if (!(await authAdmin(req))) return deny();
    const parsed = CreateBody.safeParse(await body(req));
    if (!parsed.success) return bad(parsed.error);
    const { options, ...rest } = parsed.data;
    const row = await mysql.widgetSite.create({ data: { ...rest, ...(options ? { options } : {}) } });
    clearWidgetSitesCache();
    return NextResponse.json({ item: withStatus(row as any) }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
    if (!(await authAdmin(req))) return deny();
    const parsed = PatchBody.safeParse(await body(req));
    if (!parsed.success) return bad(parsed.error);
    const { id, options, ...rest } = parsed.data;

    const current = await mysql.widgetSite.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ message: "Site not found" }, { status: 404 });
    // The dates may each change on their own: check the pair as it will be stored.
    const startsAt = rest.startsAt ?? current.startsAt;
    const endsAt = rest.endsAt === undefined ? current.endsAt : rest.endsAt;
    if (endsAt && endsAt <= startsAt) return bad(new z.ZodError([{ code: "custom", message: DATE_MSG.message, path: ["endsAt"], input: undefined }]));

    const row = await mysql.widgetSite.update({
        where: { id },
        data: { ...rest, ...(options === undefined ? {} : { options: options ?? Prisma.DbNull }) },
    });
    clearWidgetSitesCache();
    return NextResponse.json({ item: withStatus(row as any) });
}

export async function DELETE(req: NextRequest) {
    if (!(await authAdmin(req))) return deny();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id is required" }, { status: 400 });
    const found = await mysql.widgetSite.findUnique({ where: { id }, select: { id: true } });
    if (!found) return NextResponse.json({ message: "Site not found" }, { status: 404 });
    await mysql.widgetSite.delete({ where: { id } });
    clearWidgetSitesCache();
    return NextResponse.json({ ok: true });
}
