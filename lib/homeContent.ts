/**
 * Server-side reads for the home page, so its projects, clients and picked articles are in
 * the HTML Google indexes (they used to be fetched in the browser, invisible to crawlers).
 * Projects are cached under the "projects" tag, which the project API revalidates on every
 * write. Every loader returns [] when the DB is unreachable: the section hides, the page renders.
 */
import { unstable_cache } from 'next/cache';
import prisma from '@/prisma/client';
import { PROJECTS_TAG } from '@/lib/projectShowcase';
import { publishedWhere } from '@/lib/blog';

export type HomeProject = { id: string; img: string; title: string; description: string };
export type HomeSponsor = { id: string; img: string };
export type HomeArticle = {
    id: string; slug: string | null; title: string; titleEn: string | null;
    content: string; contentEn: string | null; img: string; publishedAt: Date;
};

/** Case studies shown as their own strip on the home page, in this order. */
export const HOME_CASE_STUDIES = [
    'case-study-london-academy-for-excellence',
    'case-study-nile-mall-ecommerce',
    'case-study-paypoins-loyalty-platform',
];

/** Buying-intent articles shown in the home blog block, in this order (latest fill any gap). */
export const HOME_PICKED_ARTICLES = [
    'تكلفة-إنشاء-منصة-تعليمية-إلكترونية-في-مصر-2025-دليل-الأسعار-الحقيقية',
    'moodle-vs-custom-lms',
    'متجر-إلكتروني-مخصص-بدل-سلة-وزد',
];

const PROJECT_SELECT = { id: true, img: true, title: true, titleEn: true, description: true, descriptionEn: true } as const;

const loadProjects = unstable_cache(
    async (type: string | null, important: boolean) => (await prisma.project.findMany({
        where: { ...(type ? { types: { has: type } } : {}), ...(important ? { important: true } : {}) },
        select: { ...PROJECT_SELECT, visible: true },
        orderBy: { order: 'asc' },
    })).filter((p) => p.visible !== false),
    ['home-projects'],
    { tags: [PROJECTS_TAG], revalidate: 3600 },
);

/** All projects (the marquee), or only the important ones of a type (the platforms grid). */
export async function getHomeProjects(locale: string, filter: { type?: string; important?: boolean } = {}): Promise<HomeProject[]> {
    try {
        const rows = await loadProjects(filter.type ?? null, filter.important ?? false);
        const en = locale === 'en';
        return rows.map((p) => ({
            id: p.id,
            img: p.img,
            title: (en ? p.titleEn : p.title) || p.title,
            description: (en ? p.descriptionEn : p.description) || p.description,
        }));
    } catch (e) {
        console.error('[homeContent] projects query failed:', (e as Error).message);
        return [];
    }
}

export async function getHomeSponsors(): Promise<HomeSponsor[]> {
    try {
        return await prisma.sponser.findMany({ select: { id: true, img: true } });
    } catch (e) {
        console.error('[homeContent] sponsors query failed:', (e as Error).message);
        return [];
    }
}

const ARTICLE_SELECT = {
    id: true, slug: true, title: true, titleEn: true, content: true, contentEn: true, img: true, publishedAt: true,
} as const;

/**
 * Published articles with these slugs, in the order given. With `fill`, the latest published
 * articles top the list up to `fill` items when a picked one is missing or unpublished.
 */
export async function getArticlesBySlug(slugs: string[], fill = 0): Promise<HomeArticle[]> {
    try {
        const found = await prisma.article.findMany({ where: { ...publishedWhere(), slug: { in: slugs } }, select: ARTICLE_SELECT });
        const picked = slugs
            .map((s) => found.find((a) => a.slug === s))
            .filter((a): a is HomeArticle => Boolean(a));
        if (picked.length >= fill) return picked;
        const latest = await prisma.article.findMany({
            where: { ...publishedWhere(), id: { notIn: picked.map((a) => a.id) }, slug: { notIn: HOME_CASE_STUDIES } },
            select: ARTICLE_SELECT,
            orderBy: { publishedAt: 'desc' },
            take: fill - picked.length,
        });
        return [...picked, ...latest];
    } catch (e) {
        console.error('[homeContent] articles query failed:', (e as Error).message);
        return [];
    }
}
