import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import Image from 'next/image'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import RichText from '../../components/RichText'
import { articleJsonLd, isThinArticle, stripRichText } from '@/lib/blog'
import { getArticle } from './getArticle'
import { localeAlternates } from '@/lib/seo/alternates'
import { movedArticleTarget } from '@/lib/blogRedirects'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
// ── Dynamic metadata is handled by layout.tsx ─────────────────────────────
// (kept here as a no-op stub so the route doesn't lose metadata if layout fails)
export async function generateMetadata(
    { params }: { params: { articleId: string; locale: string } }
): Promise<Metadata> {
    const article = await getArticle(params.articleId)
    if (!article) return {}

    const isAr = params.locale === 'ar'
    const title = isAr ? article.title : (article.titleEn || article.title)
    const desc = isAr
        ? (article.metaDesc || stripRichText(article.content).slice(0, 155) + '…')
        : (article.metaDescEn || stripRichText(article.contentEn || article.content).slice(0, 155) + '…')

    return {
        title,
        description: desc,
        // Page metadata overrides the layout's, so this must also point at the
        // slug — an article opened by its old id URL is a duplicate of the slug URL.
        alternates: localeAlternates(params.locale, `/blog/${article.slug ?? params.articleId}`),
        // Intro-only article (no sections) — keep it out of the index until it's completed.
        ...(isThinArticle(article) && { robots: { index: false, follow: true } }),
        openGraph: {
            title,
            description: desc,
            type: 'article',
            publishedTime: article.publishedAt?.toISOString(),
            authors: ['N.I.T Egypt'],
            images: [{ url: article.img, width: 1200, height: 630, alt: title }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description: desc,
            images: [article.img],
        },
    }
}

// ── Page ─────────────────────────────────────────────────────────────────
export default async function ArticlePage(
    { params }: { params: { articleId: string; locale: string } }
) {
    unstable_setRequestLocale(params.locale);
    const toArticle = (slug: string) => permanentRedirect(`/${params.locale}/blog/${encodeURIComponent(slug)}`)

    // A merged intro-only article moves for good to its full article — checked before the
    // DB so the redirect still works once the old article is deleted (lib/blogRedirects.ts).
    const moved = movedArticleTarget(params.articleId)
    if (moved) toArticle(moved)

    const article = await getArticle(params.articleId)
    if (!article) notFound()

    // Its old id URL goes straight to the final address (one hop, not id → old slug → new).
    const movedById = article.slug ? movedArticleTarget(article.slug) : null
    if (movedById) toArticle(movedById)

    // An article opened by its old id URL moves for good to its slug URL, so Google keeps
    // one address per article (the id URLs still get clicks from the old index).
    if (article.slug && params.articleId === article.id) toArticle(article.slug)

    const isAr = params.locale === 'ar'
    const dir = isAr ? 'rtl' : 'ltr'

    const displayTitle = isAr ? article.title : (article.titleEn || article.title)
    const displayContent = isAr ? article.content : (article.contentEn || article.content)

    return (
        <>
            <script
                type='application/ld+json'
                dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd(article, params.locale)) }}
            />
            <Navbar />

            {/*
              ── SEO HEADER HIERARCHY ──────────────────────────────────────────
              H1  → article title           (one per page, the main topic)
              H2  → each section title      (major subtopics)
              H3  → each list item title    (supporting points inside a section)
              ─────────────────────────────────────────────────────────────────
            */}
            <article dir={dir} className="py-10 lg:py-16 p-container max-w-3xl mx-auto">

                {/* ── Hero image ── */}
                <div className="mb-8 rounded-xl overflow-hidden">
                    <Image
                        src={article.img}
                        alt={displayTitle}
                        priority
                        quality={90}
                        sizes="(max-width: 768px) 100vw, 800px"
                        width={800}
                        height={500}
                        className="w-full object-cover"
                        unoptimized={article.img?.startsWith('/uploads/')}
                    />
                </div>

                {/* ── H1: article title ── */}
                <h1 className={`text-2xl md:text-3xl lg:text-4xl font-bold leading-snug mb-4 ${isAr ? 'text-right' : 'text-left'}`}>
                    {displayTitle}
                </h1>

                {/* ── Publish date (shown + in schema) ── */}
                <time
                    dateTime={article.publishedAt?.toISOString()}
                    className="block text-sm text-gray-400 mb-6"
                >
                    {article.publishedAt?.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
                        year: 'numeric', month: 'long', day: 'numeric'
                    })}
                </time>

                {/* ── Intro paragraph ── */}
                <p className={`text-base lg:text-lg text-gray-700 leading-relaxed mb-10 ${isAr ? 'text-right' : 'text-left'}`}>
                    <RichText text={displayContent} />
                </p>

                {/* ── Sections ── */}
                <div className="space-y-10">
                    {article.Section.map((section) => {
                        const sectionTitle = isAr ? section.title : (section.titleEn || section.title)
                        const sectionContent = isAr ? section.content : (section.contentEn || section.content)
                        return (
                            <section key={section.id}>
                                {/* ── H2: section title (major subtopic) ── */}
                                <h2 className={`text-xl md:text-2xl font-bold mb-3 text-gray-900 ${isAr ? 'text-right' : 'text-left'}`}>
                                    {sectionTitle}
                                </h2>

                                {sectionContent && (
                                    <p className={`text-base lg:text-lg text-gray-700 leading-relaxed mb-5 ${isAr ? 'text-right' : 'text-left'}`}>
                                        <RichText text={sectionContent} />
                                    </p>
                                )}

                                {section.list.length > 0 && (
                                    <ul className="space-y-5 mt-4">
                                        {section.list.map((item, i) => {
                                            const itemTitle = isAr ? item.title : (item.titleEn || item.title)
                                            const itemContent = isAr ? item.content : (item.contentEn || item.content)
                                            return (
                                                <li key={i} className={`border-r-4 border-[#1E7D67] pr-4 ${isAr ? 'text-right' : 'border-r-0 border-l-4 pl-4 text-left'}`}>
                                                    {/* ── H3: list item title (supporting point) ── */}
                                                    <h3 className="text-lg font-bold text-gray-800 mb-1">
                                                        {itemTitle}
                                                    </h3>
                                                    {itemContent && (
                                                        <p className="text-gray-600 text-base leading-relaxed"><RichText text={itemContent} /></p>
                                                    )}
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </section>
                        )
                    })}
                </div>

                {/* ── CTA at end of article ── */}
                <div className="mt-14 p-6 bg-gradient-to-r from-[#0B2923] to-[#1E7D67] rounded-xl text-center">
                    <p className="text-white font-bold text-lg mb-2">
                        {isAr ? 'هل تحتاج منصة Moodle أو تطبيق تجارة إلكترونية؟' : 'Need a Moodle platform or eCommerce app?'}
                    </p>
                    <p className="text-white/70 text-sm mb-5">
                        {isAr ? 'نرد عليك بعرض سعر مفصّل خلال 24 ساعة' : "We'll send you a detailed proposal within 24 hours"}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <a
                            href={`/${params.locale}/get-quote`}
                            className="inline-block bg-[#00FFB2] text-[#0B2923] font-bold px-6 py-2.5 rounded-lg hover:opacity-90 transition-opacity"
                        >
                            {isAr ? 'احصل على عرض سعر' : 'Get a Free Quote'}
                        </a>
                        <a
                            href="https://wa.me/201091568240"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block border-2 border-green-400 text-green-300 font-bold px-6 py-2.5 rounded-lg hover:bg-green-400/10 transition-colors"
                        >
                            💬 WhatsApp
                        </a>
                    </div>
                </div>
            </article>

            <Footer />
        </>
    )
}
