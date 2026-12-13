import { uploadImage } from "@/utils/cloudinary";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import prisma from '@/prisma/client';
import { authAdmin } from "@/lib/predict";
import { parseShowcaseForm } from "@/lib/promo";
import { promoCloudName } from "@/lib/promoCloudinary";
import { PROJECTS_TAG } from "@/lib/projectShowcase";
import { publicProjects } from "@/lib/publicReads";

export async function POST(req: NextRequest) {
    console.log('[POST /api/project]');
    try {
        if (!(await authAdmin(req))) return NextResponse.json({ message: 'Not allowed' }, { status: 401 });
        const body = await req.formData();
        const img = body.get('img') as File | null;
        const title = body.get('title') as string | null;
        const description = body.get('description') as string | null;
        const titleEn = body.get('titleEn') as string | null;
        const descriptionEn = body.get('descriptionEn') as string | null;
        const important = body.get('important') as string | null;
        const typesRaw = body.get('types') as string | null;
        const linksRaw = body.get('links') as string | null;

        console.log('[POST /api/project] Fields:', { title, titleEn, typesRaw, hasImg: !!img, imgSize: img?.size });

        if (!img || !title || !description || !titleEn || !descriptionEn)
            return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });

        const showcase = parseShowcaseForm(body, promoCloudName());
        if (!showcase.ok) return NextResponse.json({ message: showcase.error }, { status: 400 });

        const url = await uploadImage(img, 'projects');
        if (!url) return NextResponse.json({ message: 'Failed to upload image' }, { status: 500 });

        let types: string[] = [];
        try { if (typesRaw) types = JSON.parse(typesRaw); } catch { types = ['lms']; }
        if (types.length === 0) types = ['lms'];

        let links: { headerEn: string; headerAr: string; link: string }[] = [];
        try { if (linksRaw) links = JSON.parse(linksRaw); } catch { links = []; }

        const lastProject = await prisma.project.findFirst({ orderBy: { order: 'desc' }, select: { order: true } });
        const nextOrder = (lastProject?.order ?? -1) + 1;

        const project = await prisma.project.create({
            data: { img: url, title, description, titleEn, descriptionEn, types, important: important === 'true', links, order: nextOrder, ...showcase.data }
        });
        revalidateTag(PROJECTS_TAG);
        console.log('[POST /api/project] ✅ Created:', project.id);
        return NextResponse.json({ project, message: 'Successfully Created' }, { status: 201 });
    } catch (error: any) {
        console.error('[POST /api/project] ❌', error.message);
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        // type=all (or omitted) → no filter; otherwise filter where types array has the value
        const typeParam = searchParams.get('type');
        const important = !!searchParams.get('important');
        const lang = searchParams.get('lang');

        // Public pages: cached 60 s (lib/publicReads); every project write clears it.
        if (searchParams.get('dashboard') !== 'true') {
            return NextResponse.json({ data: await publicProjects(typeParam, important, lang) }, { status: 200 });
        }

        // The dashboard always reads fresh.
        const select = {
            img: true, id: true, types: true, promo: true,
            title: true, description: true, titleEn: true, descriptionEn: true, important: true, links: true,
            featuredOrder: true, services: true, categoryEn: true, categoryAr: true, features: true, keyResults: true,
        };
        const where: any = {};
        if (typeParam && typeParam !== 'all') where.types = { has: typeParam };
        if (important) where.important = true;
        const projects = await prisma.project.findMany({ where, select, orderBy: { order: 'asc' } });
        return NextResponse.json({ data: projects }, { status: 200 });
    } catch (error: any) {
        console.error('[GET /api/project] ❌', error.message);
        return NextResponse.json({ error: error.message, message: 'Server error' }, { status: 500 });
    }
}
