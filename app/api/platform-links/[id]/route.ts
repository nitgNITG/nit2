import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { purgeCdn } from '@/lib/cdnPurge';
import prisma from '@/prisma/client';
import { authAdmin } from '@/lib/predict';
import { deleteImage, uploadImage } from '@/utils/cloudinary';
import { fromProject, parsePlatformLink, toProjectData } from '@/lib/platformLinks';
import { destroyPromoVideo } from '@/lib/promoCloudinary';
import { PROJECTS_TAG } from '@/lib/projectShowcase';

type Ctx = { params: { id: string } };

export async function PUT(req: NextRequest, { params: { id } }: Ctx) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const current = await prisma.project.findUnique({ where: { id } });
        if (!current) return NextResponse.json({ message: 'Platform not found' }, { status: 404 });
        const body = await req.formData();
        const parsed = parsePlatformLink((k) => body.get(k), current);
        if ('error' in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });

        const file = body.get('img') as File | null;
        let img = current.img;
        if (file && file.size) {
            const uploaded = await uploadImage(file, 'projects');
            if (!uploaded) return NextResponse.json({ message: 'Failed to upload image' }, { status: 500 });
            img = uploaded;
        }
        const platform = fromProject(await prisma.project.update({ where: { id }, data: { ...toProjectData(parsed.data, current.links), img } }));
        if (img !== current.img) await deleteImage(current.img);
        revalidateTag(PROJECTS_TAG);
        purgeCdn();
        return NextResponse.json({ platform, message: 'Platform saved' });
    } catch (error: any) {
        console.error('[PUT /api/platform-links]', error.message);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params: { id } }: Ctx) {
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const current = await prisma.project.findUnique({ where: { id } });
        if (!current) return NextResponse.json({ message: 'Platform not found' }, { status: 404 });
        await prisma.project.delete({ where: { id } });
        revalidateTag(PROJECTS_TAG);
        purgeCdn();
        await deleteImage(current.img);
        await destroyPromoVideo(current.promo?.publicId);
        return NextResponse.json({ message: 'Platform deleted' });
    } catch (error: any) {
        console.error('[DELETE /api/platform-links]', error.message);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
