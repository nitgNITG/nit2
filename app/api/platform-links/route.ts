import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { purgeCdn } from '@/lib/cdnPurge';
import { cdnPublic, noStore } from '@/lib/cdnCache';
import prisma from '@/prisma/client';
import { authAdmin } from '@/lib/predict';
import { uploadImage } from '@/utils/cloudinary';
import { fromProject, parsePlatformLink, toProjectData } from '@/lib/platformLinks';
import { PROJECTS_TAG } from '@/lib/projectShowcase';
import { publicPlatformLinks } from '@/lib/publicReads';

/** Public: visible projects. Admin: `?all=1` every project, uncached; `?legacy=1` the retired platform rows. */
export async function GET(req: NextRequest) {
    try {
        if (req.nextUrl.searchParams.get('legacy') === '1') {
            if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
            return noStore(NextResponse.json({ platforms: await prisma.platformLink.findMany({ orderBy: { order: 'asc' } }) }));
        }
        if (req.nextUrl.searchParams.get('all') === '1') {
            if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
            const platforms = (await prisma.project.findMany({ orderBy: [{ order: 'asc' }, { id: 'asc' }] })).map(fromProject);
            return noStore(NextResponse.json({ platforms }));
        }
        return cdnPublic(NextResponse.json({ platforms: await publicPlatformLinks() }));
    } catch (error: any) {
        console.error('[GET /api/platform-links]', error.message);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const body = await req.formData();
        const parsed = parsePlatformLink((k) => body.get(k));
        if ('error' in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });
        const file = body.get('img') as File | null;
        if (!file || !file.size) return NextResponse.json({ message: 'Image is required' }, { status: 400 });
        const img = await uploadImage(file, 'projects');
        if (!img) return NextResponse.json({ message: 'Failed to upload image' }, { status: 500 });

        // New projects go to the end.
        const last = await prisma.project.findFirst({ orderBy: { order: 'desc' }, select: { order: true } });
        const created = await prisma.project.create({
            data: { ...toProjectData(parsed.data), img, order: last ? last.order + 1 : 0 },
        });
        const platform = fromProject(created);
        revalidateTag(PROJECTS_TAG);
        purgeCdn();
        return NextResponse.json({ platform, message: 'Platform added' }, { status: 201 });
    } catch (error: any) {
        console.error('[POST /api/platform-links]', error.message);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
