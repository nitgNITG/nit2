/* eslint-disable @next/next/no-img-element */
'use client'
import React, { useEffect, useState } from 'react'
import { CATEGORIES, categoryFirst, categoryLabel, isCategory, localizePlatform, paginate, sectionUrl, type Category, type PlatformLinkRow } from '@/lib/platformLinks'
import PlatformButtons from '../../components/PlatformButtons'
import { CategoryBadge, CountryAndStatus } from '../../components/PlatformMeta'
import PrintButton from './PrintButton'

/** This browser's choices for the PDF (what is in it, and in which order). The website is not touched. */
export const PICKS_KEY = 'nit-platforms-pdf'

/** `items` in the chosen order; anything added since it was chosen goes last. */
const arrange = (items: PlatformLinkRow[], ids: string[]) => {
    const at = (p: PlatformLinkRow) => { const i = ids.indexOf(p.id); return i < 0 ? ids.length : i }
    return [...items].sort((a, b) => at(a) - at(b))
}

/** The sheets of the document, with a panel (never printed) to choose what goes in and where. */
const Sheets = ({ saved, locale, first, today, fileName }: {
    saved: PlatformLinkRow[]
    locale: string
    first: Category | null
    today: string
    fileName: string
}) => {
    const ar = locale === 'ar'
    const [picks, setPicks] = useState<Record<string, boolean>>({})
    const [order, setOrder] = useState<string[]>([])
    const [dragId, setDragId] = useState('')
    const [open, setOpen] = useState(true)
    useEffect(() => {
        try {
            const stored = JSON.parse(window.localStorage.getItem(PICKS_KEY) || '{}') || {}
            setPicks(stored.picks ?? {})
            // A link that names a section ("?first=") decides the order itself.
            if (!first && Array.isArray(stored.order)) setOrder(stored.order)
        } catch { /* storage blocked or damaged: start from the website's */ }
    }, [first])
    const save = (nextPicks: Record<string, boolean>, nextOrder: string[]) => {
        setPicks(nextPicks)
        setOrder(nextOrder)
        try { window.localStorage.setItem(PICKS_KEY, JSON.stringify({ picks: nextPicks, order: nextOrder })) } catch { /* keep for this visit only */ }
    }
    const included = (p: PlatformLinkRow) => picks[p.id] ?? p.visible
    const setAll = (on: boolean) => save(Object.fromEntries(saved.map((p) => [p.id, on])), order)

    // Section headings: on once the document starts from a section, here or by the link.
    const [leading, setLeading] = useState<Category | ''>(first ?? '')
    const base = first ? categoryFirst(saved, first) : saved
    const ordered = order.length ? arrange(base, order) : base
    const move = (id: string, to: number) => {
        const ids = ordered.map((p) => p.id)
        const from = ids.indexOf(id)
        if (from < 0 || to < 0 || to >= ids.length || from === to) return
        ids.splice(to, 0, ...ids.splice(from, 1))
        save(picks, ids)
    }
    const startWith = (value: string) => {
        setLeading(isCategory(value) ? value : '')
        if (isCategory(value)) save(picks, categoryFirst(ordered, value).map((p) => p.id))
    }
    const platforms = ordered.filter(included)
    const heading = (p: PlatformLinkRow) => categoryLabel(p.category, locale)
    // A group's heading goes above its first card only.
    const opensGroup = new Set(leading ? platforms.filter((p, i) => i === 0 || heading(p) !== heading(platforms[i - 1])).map((p) => p.id) : [])
    const title = ar ? 'مشروعاتنا وروابطها' : 'Our Projects and Links'

    return (
        <>
            <div className='nit-toolbar'>
                <div className='flex justify-end gap-2'>
                    <button type='button' aria-expanded={open} onClick={() => setOpen(!open)}
                        className='rounded-full border-2 border-[#1F7361] bg-white px-5 py-2 text-sm font-bold text-[#1F7361] shadow-lg'>
                        {ar ? 'اختيار المشروعات' : 'Choose projects'} ({platforms.length}/{saved.length})
                    </button>
                    <PrintButton label={ar ? 'حفظ PDF' : 'Save as PDF'} fileName={fileName} />
                </div>
                {open && (
                    <div className='nit-picker'>
                        <div className='flex gap-4 pb-2 text-xs font-bold text-[#1F7361]'>
                            <button type='button' onClick={() => setAll(true)}>{ar ? 'إظهار الكل' : 'Show all'}</button>
                            <button type='button' onClick={() => setAll(false)}>{ar ? 'إخفاء الكل' : 'Hide all'}</button>
                            <button type='button' onClick={() => { setLeading(''); save({}, []) }}>{ar ? 'زي الموقع' : 'Same as website'}</button>
                        </div>
                        <label className='flex items-center gap-2 pb-2 text-xs font-bold text-gray-600'>
                            {ar ? 'ابدأ بقسم' : 'Start with'}
                            <select value={leading} onChange={(e) => startWith(e.target.value)} className='flex-1 rounded-md border bg-white px-2 py-1'>
                                <option value=''>{ar ? 'بدون عناوين أقسام' : 'No section headings'}</option>
                                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{ar ? c.ar : c.en}</option>)}
                            </select>
                        </label>
                        <ul>
                            {ordered.map((p, i) => {
                                const { name } = localizePlatform(p, locale)
                                const on = included(p)
                                return (
                                    <li key={p.id} draggable
                                        onDragStart={() => setDragId(p.id)}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => { e.preventDefault(); move(dragId, i) }}
                                        className='flex cursor-grab items-center justify-between gap-2 border-t border-gray-100 py-1.5'>
                                        <span className='flex flex-none flex-col text-[10px] leading-3 text-[#1F7361]'>
                                            <button type='button' disabled={i === 0} onClick={() => move(p.id, i - 1)} aria-label={`${ar ? 'لأعلى' : 'Move up'}: ${name}`} className='disabled:opacity-20'>▲</button>
                                            <button type='button' disabled={i === ordered.length - 1} onClick={() => move(p.id, i + 1)} aria-label={`${ar ? 'لأسفل' : 'Move down'}: ${name}`} className='disabled:opacity-20'>▼</button>
                                        </span>
                                        <span className={`flex-1 text-sm ${on ? 'font-bold' : 'text-gray-400'}`}>
                                            {name}
                                            {!p.visible && <span className='ms-2 text-[10px] font-normal text-amber-700'>{ar ? 'مخفية في الموقع' : 'hidden on website'}</span>}
                                        </span>
                                        <button type='button' role='switch' aria-checked={on} aria-label={name}
                                            onClick={() => save({ ...picks, [p.id]: !on }, order)}
                                            className={`relative h-5 w-9 flex-none rounded-full ${on ? 'bg-[#1F7361]' : 'bg-gray-300'}`}>
                                            <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow ${on ? 'end-0.5' : 'start-0.5'}`} />
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    </div>
                )}
            </div>

            <section className='nit-sheet nit-cover'>
                <img src='/brand-doc/cover.jpg' alt='' />
                {/* The address is part of the picture; this box over it makes it clickable. */}
                <a className='site' href='https://nitg-eg.com/' aria-label='https://nitg-eg.com' />
                <div className='title'>
                    <span className='pill'>{ar ? 'دليل المشروعات' : 'Projects Catalogue'}</span>
                    <h1>{title}</h1>
                    <p className='date' dir='ltr'>{today}</p>
                </div>
            </section>

            {paginate(platforms).map((page) => (
                <section key={page[0].id} className='nit-sheet'>
                    <img className='nit-head' src='/brand-doc/header.png' alt='The National company for Information Technology' />
                    <div className='nit-cards'>
                        {page.map((p) => {
                            const { name, description, partner } = localizePlatform(p, locale)
                            return (
                                <React.Fragment key={p.id}>
                                    {opensGroup.has(p.id) && <h3 className='nit-group'><a href={sectionUrl(p.category, locale)}>{heading(p)}</a></h3>}
                                    <article className='nit-card'>
                                        <div className='shot'>
                                            <img src={p.img} alt={name} />
                                            <span className='badge'><CategoryBadge platform={p} locale={locale} /></span>
                                        </div>
                                        <div className='body'>
                                            <div className='top'>
                                                <h2>{name}</h2>
                                                <CountryAndStatus platform={p} locale={locale} />
                                            </div>
                                            {partner && <p className='partner'>{partner}</p>}
                                            <p className='text'>{description}</p>
                                            <div className='links'>
                                                {p.webUrl && <p className='url'><a href={p.webUrl}>{p.webUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></p>}
                                                <PlatformButtons platform={p} locale={locale} name={name} />
                                            </div>
                                        </div>
                                    </article>
                                </React.Fragment>
                            )
                        })}
                    </div>
                    <div className='nit-foot'>
                        <img className='bar' src='/brand-doc/footer-bar.png' alt='' />
                        <img className='qr' src='/brand-doc/footer-qr.png' alt='' />
                        <p>01091568240 - 01149830855 | 168 King Faisal St. Saudi Buildings, Giza, EG</p>
                    </div>
                </section>
            ))}
        </>
    )
}

export default Sheets
