import React from 'react'
import { KSA_PAGE, type Loc } from '@/lib/countryContent'
import { CountryAnchor } from '../../../components/CountrySections'

const WHATSAPP = 'https://wa.me/201091568240'

export default function SaudiContent({ locale }: { locale: string }) {
    const l: Loc = locale === 'ar' ? 'ar' : 'en'
    const p = KSA_PAGE
    return (
        <div dir={l === 'ar' ? 'rtl' : 'ltr'} className='bg-gray-50'>
            <div className='p-container py-14 space-y-8'>
                {p.sections.map((s) => (
                    <section key={s.title.en} className='bg-white rounded-2xl border border-gray-100 shadow-sm p-6 md:p-8 space-y-3'>
                        <h2 className='text-xl md:text-2xl font-bold text-[#0B2923]'>{s.title[l]}</h2>
                        <p className='text-gray-600 leading-relaxed max-w-3xl'>{s.text[l]}</p>
                        {s.bullets && (
                            <ul className='grid sm:grid-cols-2 gap-x-6 gap-y-2 list-disc list-inside text-sm text-[#0B2923] font-medium'>
                                {s.bullets.map((b) => <li key={b.en}>{b[l]}</li>)}
                            </ul>
                        )}
                        {s.links && (
                            <p className='flex flex-wrap gap-x-6 gap-y-2'>
                                {s.links.map((link) => <CountryAnchor key={link.label.en} link={link} locale={l} />)}
                            </p>
                        )}
                    </section>
                ))}

                <section className='bg-[#0B2923] rounded-2xl p-6 md:p-8 space-y-3'>
                    <h2 className='text-xl md:text-2xl font-bold text-white'>{p.proof.title[l]}</h2>
                    <p className='text-white/80 leading-relaxed max-w-3xl'>{p.proof.text[l]}</p>
                    <p className='flex flex-wrap gap-x-6 gap-y-2'>
                        {p.proof.links.map((link) => (
                            <CountryAnchor key={link.label.en} link={link} locale={l} className='text-[#00FFB2] font-semibold text-sm underline underline-offset-4' />
                        ))}
                    </p>
                </section>

                <section className='text-center space-y-4 py-4'>
                    <h2 className='text-xl md:text-2xl font-bold text-[#0B2923]'>{p.ctaTitle[l]}</h2>
                    <p className='text-gray-600'>{p.ctaText[l]}</p>
                    <div className='flex flex-wrap justify-center gap-4'>
                        <a href={`/${l}/contact`} className='bg-[#0B2923] text-[#00FFB2] font-bold px-8 py-3 rounded-lg hover:bg-[#1E7D67] transition-colors'>
                            {l === 'ar' ? 'تواصل معنا' : 'Contact us'}
                        </a>
                        <a href={WHATSAPP} target='_blank' rel='noopener noreferrer' className='border border-[#1E7D67] text-[#1E7D67] font-bold px-8 py-3 rounded-lg hover:bg-[#1E7D67]/10 transition-colors'>
                            {l === 'ar' ? 'واتساب' : 'WhatsApp'}
                        </a>
                    </div>
                </section>
            </div>
        </div>
    )
}
