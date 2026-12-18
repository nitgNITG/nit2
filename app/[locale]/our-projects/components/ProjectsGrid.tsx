/* eslint-disable @next/next/no-img-element */
'use client'
import React, { useEffect, useRef, useState } from 'react'
import { localizePlatform, type PlatformLinkRow } from '@/lib/platformLinks'
import type { ShowcaseProject } from '@/lib/promo'
import PlatformButtons from '../../components/PlatformButtons'
import { CategoryBadge, CountryAndStatus } from '../../components/PlatformMeta'
import { usePromoLightbox } from '../../components/promo/PromoLightbox'
import { promoCopy } from '../../components/promo/promoCopy'
import { PlayIcon } from '../../components/promo/icons'

export type ProjectType = { value: string; labelAr: string; labelEn: string }

/** The project cards in their saved order, filtered by type (types are managed in the dashboard). */
const ProjectsGrid = ({ projects, types, promos, locale }: {
    projects: PlatformLinkRow[]
    types: ProjectType[]
    promos: ShowcaseProject[]
    locale: string
}) => {
    const ar = locale === 'ar'
    const [type, setType] = useState('')
    const lightbox = usePromoLightbox()
    // A type shows up once something visible carries it.
    const used = types.filter((t) => projects.some((p) => p.types?.includes(t.value)))
    const shown = type ? projects.filter((p) => p.types?.includes(type)) : projects
    const [copied, setCopied] = useState(false)
    const top = useRef<HTMLDivElement>(null)
    // ?type=ecommerce opens the page on that section. Read here, so the page itself stays static.
    useEffect(() => {
        const wanted = new URLSearchParams(window.location.search).get('type')
        if (!wanted || !projects.some((p) => p.types?.includes(wanted))) return
        setType(wanted)
        top.current?.scrollIntoView?.()
    }, [projects])
    const choose = (value: string) => {
        setType(value)
        setCopied(false)
        const url = new URL(window.location.href)
        if (value) url.searchParams.set('type', value)
        else url.searchParams.delete('type')
        window.history.replaceState(null, '', url)
    }
    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setCopied(true)
        } catch { /* no clipboard: the address bar holds the same link */ }
    }
    const chips = [{ value: '', label: ar ? 'الكل' : 'All' }, ...used.map((t) => ({ value: t.value, label: ar ? t.labelAr : t.labelEn }))]

    if (!projects.length) return <p className='text-center text-gray-500'>{ar ? 'ستُضاف المشروعات قريباً' : 'Projects are coming soon'}</p>

    return (
        <div ref={top} className='scroll-mt-6 space-y-8'>
            {used.length > 0 && (
                <div role='group' aria-label={ar ? 'تصفية المشروعات' : 'Filter projects'} className='flex flex-wrap justify-center gap-2'>
                    {chips.map((c) => (
                        <button key={c.value} type='button' aria-pressed={type === c.value} onClick={() => choose(c.value)}
                            className={`rounded-full border-2 px-5 py-2 text-sm font-bold transition-colors ${type === c.value
                                ? 'border-[#1F7361] bg-[#1F7361] text-white' : 'border-[#9CC9BC] bg-white text-[#1F7361] hover:border-[#1F7361]'}`}>
                            {c.label}
                        </button>
                    ))}
                </div>
            )}
            {type && (
                <p className='!mt-3 text-center'>
                    <button type='button' onClick={copyLink} className='text-sm font-bold text-[#1F7361] underline underline-offset-4'>
                        {copied ? (ar ? 'تم نسخ الرابط ✓' : 'Link copied ✓') : (ar ? 'نسخ رابط هذا القسم' : 'Copy the link to this section')}
                    </button>
                </p>
            )}
            <ul className='grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
                {shown.map((p) => {
                    const { name, description, partner } = localizePlatform(p, locale)
                    const promo = promos.find((v) => v.id === p.id)
                    return (
                        <li key={p.id} className='flex flex-col overflow-hidden rounded-2xl border border-[#9CC9BC]/60 bg-white shadow-sm transition-shadow hover:shadow-lg'>
                            <div className='group relative h-56 overflow-hidden bg-[#E6F3EF] p-4 pb-11'>
                                <img src={p.img} alt={name} loading='lazy'
                                    className='h-full w-full cursor-zoom-in object-contain transition-transform duration-500 ease-out group-hover:scale-[1.3] motion-reduce:transition-none' />
                                <span className='absolute bottom-2 start-2'><CategoryBadge platform={p} locale={locale} /></span>
                                {promo && (
                                    <button type='button' onClick={(e) => lightbox.open(promo, 'our-projects', e.currentTarget, promos)}
                                        aria-label={`${promoCopy(locale).watchPromo}: ${name}`}
                                        className='absolute bottom-2 end-2 inline-flex items-center gap-2 rounded-full bg-[#0B2923] py-1 pe-3 ps-1 text-[12px] font-bold text-white'>
                                        <span className='flex size-6 items-center justify-center rounded-full bg-[#00FFCD]'><PlayIcon className='size-[10px]' /></span>
                                        {promoCopy(locale).watchPromo}
                                    </button>
                                )}
                            </div>
                            <div className='flex flex-1 flex-col gap-3 p-5'>
                                <h2 className='text-lg font-bold text-[#1F7361]'>{name}</h2>
                                <CountryAndStatus platform={p} locale={locale} />
                                {partner && <p className='border-s-4 border-[#1F7361] bg-[#E6F3EF] px-3 py-1 text-xs font-bold text-[#1F2A27]'>{partner}</p>}
                                <p className='flex-1 text-sm leading-7 text-[#1F2A27]'>{description}</p>
                                <PlatformButtons platform={p} locale={locale} name={name} />
                            </div>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

export default ProjectsGrid
