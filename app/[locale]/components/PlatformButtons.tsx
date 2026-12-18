import React from 'react'
import { FaApple, FaGooglePlay } from 'react-icons/fa'
import { LuGlobe } from 'react-icons/lu'
import type { PlatformLinkRow } from '@/lib/platformLinks'

const LINKS = [
    { key: 'webUrl', Icon: LuGlobe, ar: 'الموقع الإلكتروني', en: 'Website', color: '#1F7361' },
    { key: 'androidUrl', Icon: FaGooglePlay, ar: 'Google Play', en: 'Google Play', color: '#1F2A27' },
    { key: 'iosUrl', Icon: FaApple, ar: 'App Store', en: 'App Store', color: '#000000' },
] as const

/** One clickable icon button per link the platform has; used on the page and in the PDF. */
const PlatformButtons = ({ platform, locale, name }: { platform: PlatformLinkRow; locale: string; name: string }) => (
    <div className='flex flex-wrap gap-2'>
        {LINKS.map(({ key, Icon, ar, en, color }) => {
            const href = platform[key]
            const label = locale === 'en' ? en : ar
            return href ? (
                <a key={key} href={href} target='_blank' rel='noopener noreferrer' aria-label={`${name} – ${label}`}
                    style={{ backgroundColor: color }}
                    className='inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-bold text-white transition-opacity hover:opacity-85'>
                    <Icon aria-hidden className='size-4 shrink-0' />
                    <span dir='auto'>{label}</span>
                </a>
            ) : null
        })}
    </div>
)

export default PlatformButtons
