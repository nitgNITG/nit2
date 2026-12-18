import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { unstable_setRequestLocale } from 'next-intl/server'
import OurProjectsPage from '../../page'
import { SECTION_COPY } from '@/lib/projectSections'
import { localeAlternates } from '@/lib/seo/alternates'
import { publicPlatformLinks } from '@/lib/publicReads'

// One section of the projects page, at its public address /ar/our-projects?type=games (rewritten
// here by next.config.mjs, so the address never changes). A path segment instead of searchParams so
// it is kept (ISR) like the page itself: a page that reads searchParams renders on every visit.
export const revalidate = 3600

export function generateStaticParams() {
    return []
}

type Props = { params: { locale: string; type: string } }

export async function generateMetadata({ params: { locale, type } }: Props): Promise<Metadata> {
    const copy = SECTION_COPY[type]
    if (!copy) return {}
    const [title, description] = locale === 'ar' ? copy.ar : copy.en
    // The section's first visible project lends its picture to the preview.
    let image = 'https://www.nitg-eg.com/og-image.png'
    try {
        const first = (await publicPlatformLinks()).find((p) => p.types?.includes(type) && /^https:\/\//.test(p.img))
        if (first) image = first.img
    } catch { /* the site's own picture is fine */ }
    return {
        title,
        description,
        // The same list as /our-projects, filtered: one page for search engines, its own preview for people.
        alternates: localeAlternates(locale, '/our-projects'),
        openGraph: {
            title, description, type: 'website', locale: locale === 'ar' ? 'ar_EG' : 'en_US',
            url: `https://www.nitg-eg.com/${locale}/our-projects?type=${type}`,
            images: [{ url: image, alt: title }],
        },
        twitter: { card: 'summary_large_image', title, description, images: [image] },
    }
}

export default function SectionPage({ params }: Props) {
    unstable_setRequestLocale(params.locale)
    if (!SECTION_COPY[params.type]) notFound()
    return OurProjectsPage({ params: { locale: params.locale } })
}
