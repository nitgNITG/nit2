/**
 * Cached reads behind the public list APIs (/api/project, /api/sponser, /api/plans,
 * /api/licenses). Public pages call them on every view, and from the server each
 * MongoDB round trip to Atlas costs ~270 ms (measured 12 Dec 2026). Each result is
 * kept up to 60 s under a tag; every dashboard write through these APIs revalidates
 * that tag, so admins see their change at once. The 60 s limit covers writes that
 * can't clear this app's cache: direct DB edits and the other app on the same
 * databases (www.nitg-eg.com runs repo nit, dev.nitg-eg.com runs nit2).
 */
import { fromProject } from '@/lib/platformLinks';
import { unstable_cache } from 'next/cache';
import prisma from '@/prisma/client';
import prismaMysql from '@/lib/prismaMysql';
import { PROJECTS_TAG } from '@/lib/projectShowcase';

export const PUBLIC_READ_TTL_S = 60;
export const SPONSORS_TAG = 'sponsors';
export const PLANS_TAG = 'plans';
export const LICENSES_TAG = 'licenses';

/** The public project list (Our Projects, home marquee, service pages); not the dashboard view. */
export const publicProjects = unstable_cache(
    async (type: string | null, important: boolean, lang: string | null) => {
        // promo is public: the Our Projects cards show the "Watch promo" badge from it.
        const select: Record<string, boolean> = { img: true, id: true, types: true, promo: true, links: true };
        if (lang === 'en') Object.assign(select, { titleEn: true, descriptionEn: true, categoryEn: true });
        else Object.assign(select, { title: true, description: true, categoryAr: true });
        const where: Record<string, unknown> = {};
        // Filter by type unless 'all' or omitted (home page marquee shows everything)
        if (type && type !== 'all') where.types = { has: type };
        if (important) where.important = true;
        const rows = await prisma.project.findMany({ where, select: { ...select, visible: true }, orderBy: { order: 'asc' } });
        return rows.filter((p) => p.visible !== false).map(({ visible: _, ...p }) => p);
    },
    ['public-projects'],
    { tags: [PROJECTS_TAG], revalidate: PUBLIC_READ_TTL_S },
);

export const publicSponsors = unstable_cache(
    async () => prisma.sponser.findMany(),
    ['public-sponsors'],
    { tags: [SPONSORS_TAG], revalidate: PUBLIC_READ_TTL_S },
);

/** Active plans without price/currency (the site shows no prices, decision 2026-12-12). */
export const publicPlans = unstable_cache(
    async (service: string | null) => {
        const plans = await prisma.servicePlan.findMany({
            where: { isActive: true, ...(service ? { service } : {}) },
            orderBy: [{ service: 'asc' }, { order: 'asc' }],
        });
        return plans.map(({ price: _price, currency: _currency, ...rest }) => rest);
    },
    ['public-plans'],
    { tags: [PLANS_TAG], revalidate: PUBLIC_READ_TTL_S },
);

/** The licence catalogue, optionally one product's (academy | store). */
export const allLicenses = unstable_cache(
    async (product: 'academy' | 'store' | null) =>
        prismaMysql.license.findMany({ where: product ? { product } : {}, orderBy: [{ order: 'asc' }, { price: 'asc' }] }),
    ['all-licenses'],
    { tags: [LICENSES_TAG], revalidate: PUBLIC_READ_TTL_S },
);

/** Visible projects in their chosen order, as cards (/our-projects and /api/platform-links). */
export const publicPlatformLinks = unstable_cache(
    async () => (await prisma.project.findMany({ orderBy: [{ order: 'asc' }, { id: 'asc' }] }))
        .map(fromProject)
        .filter((p) => p.visible),
    ['public-project-cards'],
    { tags: [PROJECTS_TAG], revalidate: PUBLIC_READ_TTL_S },
);
