import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { purgeCdn } from '@/lib/cdnPurge';
import prisma from '@/prisma/client';
import { authAdmin } from '@/lib/predict';
import { PROJECTS_TAG } from '@/lib/projectShowcase';

/** Body `{ ids }`: every platform id, in the order they should appear. */
export async function PUT(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const { ids } = (await req.json().catch(() => ({}))) as { ids?: unknown };
        if (!Array.isArray(ids) || !ids.every((i) => typeof i === 'string'))
            return NextResponse.json({ message: 'ids must be a list' }, { status: 400 });
        const all = await prisma.project.findMany({ select: { id: true } });
        const known = new Set(all.map((p) => p.id));
        // A partial or stale list would leave two platforms on the same position.
        if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((i) => known.has(i)))
            return NextResponse.json({ message: 'The list changed, reload the page and try again' }, { status: 409 });
        await Promise.all((ids as string[]).map((id, order) => prisma.project.update({ where: { id }, data: { order } })));
        revalidateTag(PROJECTS_TAG);
        purgeCdn();
        return NextResponse.json({ message: 'Order saved' });
    } catch (error: any) {
        console.error('[PUT /api/platform-links/reorder]', error.message);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
