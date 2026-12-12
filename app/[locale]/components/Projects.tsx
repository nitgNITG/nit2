'use client'
import Image from 'next/image'
import React from 'react'
import Marquee from 'react-fast-marquee'
import LocaleLink from './LocaleLink'
import { useLocale, useTranslations } from 'next-intl'
import { cloudinaryOptimized, skipOptimization } from '@/utils/cloudinaryUrl'
import type { HomeProject } from '@/lib/homeContent'

// Projects arrive from the server (lib/homeContent) so they are in the indexed HTML.
const Projects = ({ projects }: { projects: HomeProject[] }) => {
    const t = useTranslations('Navbar')
    const locale = useLocale()
    if (projects.length === 0) return null

    return (
        <section className='p-container pb-10'>
            <div dir='ltr'>
                <Marquee pauseOnHover direction='right' className='hide-scrollbar items-stretch'>
                    {
                        projects.map((project) => {
                            const { title, description: desc } = project
                            return (
                                <div
                                    key={project.id}
                                    className='w-[85vw] md:w-[50vw] lg:w-[calc(100vw/3.2)] px-3 py-2'
                                >
                                    <div className='flex flex-col bg-white rounded-2xl overflow-hidden shadow-md border border-gray-100 hover:shadow-lg transition-shadow duration-200'>
                                        {/* Image */}
                                        <div style={{ position: 'relative', height: '208px', flexShrink: 0, overflow: 'hidden', background: '#f3f4f6' }}>
                                            <Image
                                                src={cloudinaryOptimized(project.img, 500)}
                                                alt={title}
                                                fill
                                                loading='lazy'
                                                unoptimized={skipOptimization(project.img)}
                                                sizes="(max-width: 768px) 85vw, (max-width: 1024px) 50vw, 31vw"
                                                className='object-contain'
                                            />
                                        </div>
                                        {/* Text */}
                                        <div className='px-5 py-4'>
                                            <h3 className='font-bold text-base uppercase line-clamp-1 mb-2'>{title}</h3>
                                            <p
                                                dir={locale === 'ar' ? 'rtl' : 'ltr'}
                                                className='text-gray-500 text-sm text-justify line-clamp-3'
                                            >
                                                {desc}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )
                        })
                    }
                </Marquee>
                <div className='flex flex-wrap items-center justify-center gap-4 pt-14'>
                    <LocaleLink href={'/our-projects'} className='border-2 border-[#1E7D67] text-[#1E7D67] font-bold px-5 py-2.5 rounded-md hover:bg-[#1E7D67] hover:text-white transition-colors'>
                        {locale === 'en' ? 'See all our projects' : 'شوف كل مشروعاتنا'}
                    </LocaleLink>
                    <LocaleLink href={'/contact'} target='_blank' className='hidden lg:block bg-gradient-to-r from-[#1E7D67] to-[#0B2923] px-5 py-3 rounded-md'>
                        <span className='text-[#00FFB2] font-bold'>
                            {t('btn')}
                        </span>
                    </LocaleLink>
                </div>
            </div>
        </section>
    )
}

export default Projects