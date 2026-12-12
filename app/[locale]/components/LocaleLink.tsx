'use client'
import { useLocale } from 'next-intl'
import Link from 'next/link'
import React from 'react'

const LocaleLink = ({
    children,
    href,
    target,
    className,
    onClick,
    'aria-current': ariaCurrent,
}: {
    children: React.ReactNode,
    href: string,
    target?: string,
    className?: string,
    onClick?: () => void,
    'aria-current'?: 'page',
}) => {
    const locale = useLocale()
    return (
        <Link
            href={`/${locale}${href}`}
            locale={locale}
            target={target}
            className={className || ""}
            onClick={onClick}
            aria-current={ariaCurrent}
        >
            {children}
        </Link>
    )
}

export default LocaleLink
