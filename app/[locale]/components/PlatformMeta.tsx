/* eslint-disable @next/next/no-img-element */
import React from 'react'
import { LuBox, LuGamepad2, LuGraduationCap, LuShoppingCart, LuVideo } from 'react-icons/lu'
import { COUNTRIES, isCountry, type PlatformLinkRow } from '@/lib/platformLinks'

const BADGES = {
    education: { Icon: LuGraduationCap, ar: 'تعليم إلكتروني', en: 'E-Learning', color: '#1F7361' },
    ecommerce: { Icon: LuShoppingCart, ar: 'تجارة إلكترونية', en: 'E-Commerce', color: '#C2620E' },
    simulation: { Icon: LuBox, ar: 'محاكاة 3D', en: '3D Simulation', color: '#4C3FB0' },
    games: { Icon: LuGamepad2, ar: 'ألعاب', en: 'Games', color: '#A8325E' },
    meetings: { Icon: LuVideo, ar: 'اجتماعات مرئية', en: 'Video Meetings', color: '#1D5F99' },
}

/** Laid over the platform's picture: which line of work it belongs to. */
export const CategoryBadge = ({ platform, locale }: { platform: PlatformLinkRow; locale: string }) => {
    const badge = BADGES[platform.category as keyof typeof BADGES]
    if (!badge) return null
    return (
        <span style={{ backgroundColor: badge.color }}
            className='inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-white px-3 py-1 text-[11px] font-bold text-white shadow-md'>
            <badge.Icon aria-hidden className='size-3.5' />
            {locale === 'en' ? badge.en : badge.ar}
        </span>
    )
}

/** The client's country with its flag, and "under development" when it isn't live yet. */
export const CountryAndStatus = ({ platform, locale }: { platform: PlatformLinkRow; locale: string }) => {
    const en = locale === 'en'
    const country = isCountry(platform.country) ? COUNTRIES[platform.country] : null
    const building = platform.status === 'development'
    if (!country && !building) return null
    return (
        <span className='flex flex-wrap items-center gap-1.5'>
            {country && (
                <span className='inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#9CC9BC] bg-white py-0.5 pe-3 ps-1 text-[12px] font-bold text-[#1F2A27]'>
                    <img src={`/flags/${platform.country}.svg`} alt='' className='h-[18px] w-6 rounded-[4px] object-cover shadow-sm' />
                    {en ? country.en : country.ar}
                </span>
            )}
            {building && (
                <span className='whitespace-nowrap rounded-full border border-dashed border-amber-500 bg-amber-50 px-3 py-0.5 text-[12px] font-bold text-amber-800'>
                    {en ? 'Under development' : 'تحت التنفيذ'}
                </span>
            )}
        </span>
    )
}
