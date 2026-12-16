import React from 'react'
import { COUNTRY_SECTIONS, countryHref, type CountryLink, type Loc } from '@/lib/countryContent'

export function CountryAnchor({ link, locale, className }: { link: CountryLink; locale: Loc; className?: string }) {
    return (
        <a
            href={countryHref(link, locale)}
            className={className || 'text-[#1E7D67] font-semibold text-sm underline underline-offset-4 hover:text-[#0B2923]'}
            {...(link.url ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
            {link.label[locale]}
        </a>
    )
}

// ClickUp K4: the Saudi and UAE sections of a service page (#saudi-arabia, #uae).
export default function CountrySections({ service, locale }: { service: keyof typeof COUNTRY_SECTIONS; locale: string }) {
    const l: Loc = locale === 'ar' ? 'ar' : 'en'
    return (
        <div dir={l === 'ar' ? 'rtl' : 'ltr'} className='bg-gray-50'>
            <div className='p-container py-14 space-y-10'>
                {COUNTRY_SECTIONS[service].map((s) => (
                    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className='scroll-mt-28 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 md:p-10 space-y-6'>
                        <div className='space-y-3'>
                            <h2 id={`${s.id}-title`} className='text-xl md:text-2xl font-bold text-[#0B2923]'>
                                <span aria-hidden='true'>{s.flag} </span>{s.title[l]}
                            </h2>
                            <p className='text-gray-600 leading-relaxed max-w-3xl'>{s.intro[l]}</p>
                        </div>
                        <div className='grid md:grid-cols-2 gap-5'>
                            {s.points.map((p) => (
                                <div key={p.title.en} className='border border-gray-100 rounded-xl p-5 space-y-2'>
                                    <h3 className='font-bold text-[#0B2923]'>{p.title[l]}</h3>
                                    <p className='text-sm text-gray-600 leading-relaxed'>{p.text[l]}</p>
                                    {p.link && <p><CountryAnchor link={p.link} locale={l} /></p>}
                                </div>
                            ))}
                        </div>
                        {s.note && <p className='text-xs text-gray-500'>{s.note[l]}</p>}
                        {s.cta && (
                            <a href={countryHref({ label: s.cta.label, href: s.cta.href }, l)}
                                className='inline-block bg-[#0B2923] text-[#00FFB2] font-bold px-6 py-3 rounded-lg hover:bg-[#1E7D67] transition-colors'>
                                {s.cta.label[l]}
                            </a>
                        )}
                    </section>
                ))}
            </div>
        </div>
    )
}
