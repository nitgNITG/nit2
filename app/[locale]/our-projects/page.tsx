import React from 'react'
import OurProjectsHeader from './components/OurProjectsHeader'
import ProjectsGrid, { type ProjectType } from './components/ProjectsGrid'
import FeaturedProjectsBand from './components/FeaturedProjectsBand'
import Footer from '../components/Footer'
import BreadcrumbsJsonLd from '../components/BreadcrumbsJsonLd'
import { PromoLightboxProvider } from '../components/promo/PromoLightbox'
import { getFeaturedProjects, getPromos } from '@/lib/projectShowcase'
import { publicPlatformLinks } from '@/lib/publicReads'
import { localizePlatform, type PlatformLinkRow } from '@/lib/platformLinks'
import prisma from '@/prisma/client'
import { videoObjectJsonLd } from '@/lib/promo'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
const OurProjectsPage = async ({ params: { locale } }: { params: { locale: string } }) => {
    unstable_setRequestLocale(locale);
    // 0 featured promos → no band, and the hero keeps its normal padding (page as before).
    const featured = await getFeaturedProjects(locale)
    let projects: PlatformLinkRow[] = []
    let types: ProjectType[] = []
    try {
        [projects, types] = await Promise.all([publicPlatformLinks(), prisma.projectType.findMany({ orderBy: { id: 'asc' } })])
    } catch (error: any) {
        console.error('[OurProjects]', error.message)
    }
    const promos = await getPromos(locale)
    // The cards as a list, for search engines: name, picture and where each one lives.
    const listLd = projects.length ? {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: locale === 'ar' ? 'مشروعاتنا' : 'Our Projects',
        itemListElement: projects.map((p, i) => {
            const { name, description } = localizePlatform(p, locale)
            return {
                '@type': 'ListItem',
                position: i + 1,
                item: {
                    '@type': 'CreativeWork',
                    name,
                    description,
                    ...(/^https?:\/\//.test(p.img) ? { image: p.img } : {}),
                    ...(p.webUrl ? { url: p.webUrl } : {}),
                    creator: { '@type': 'Organization', name: 'N.I.T Egypt', url: 'https://www.nitg-eg.com' },
                },
            }
        }),
    } : null
    const videoLd = featured.map((p) => videoObjectJsonLd(p, locale)).filter(Boolean)

    return (
        <main>
            <BreadcrumbsJsonLd items={[{ path: 'our-projects', ar: 'مشروعاتنا', en: 'Our Projects' }]} />
            {listLd && <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd) }} />}
            {videoLd.length > 0 && (
                <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(videoLd.length === 1 ? videoLd[0] : videoLd) }} />
            )}
            <PromoLightboxProvider locale={locale}>
                <OurProjectsHeader withFeatured={featured.length > 0} />
                {featured.length > 0 && <FeaturedProjectsBand projects={featured} locale={locale} />}

                <section aria-label={locale === 'ar' ? 'مشروعاتنا' : 'Our projects'} className='w-full max-w-6xl mx-auto px-5 py-12'>
                    <ProjectsGrid projects={projects} types={types} promos={promos} locale={locale} />
                </section>
            </PromoLightboxProvider>

            <Footer />
        </main>
    )
}

export default OurProjectsPage
