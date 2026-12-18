import React from 'react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import prisma from '@/prisma/client'
import { getCurrentUser } from '@/lib/auth'
import { fromProject, isCategory } from '@/lib/platformLinks'
import Sheets from './Sheets'
import './document.css'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'N.I.T Platforms', robots: { index: false, follow: false } }

/** The dashboard's "Export PDF": admin only, always the latest saved content. */
export default async function PlatformsDocument({ params: { locale }, searchParams }: {
    params: { locale: string }
    searchParams?: { first?: string }
}) {
    const user = await getCurrentUser()
    if (user?.role !== 'admin') redirect(`/${locale}/dashboard`)

    const ar = locale === 'ar'
    // Hidden ones come too: the panel can put them in this PDF without showing them on the site.
    const saved = (await prisma.project.findMany({
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
    })).map(fromProject)
    // ?first=education|ecommerce groups the document; without it, the saved order as is.
    const first = isCategory(searchParams?.first) ? searchParams.first : null
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })

    return (
        <div className='nit-doc' dir={ar ? 'rtl' : 'ltr'}>
            <Sheets saved={saved} locale={locale} first={first} today={today}
                fileName={`NIT-Platforms-${first ? `${first}-` : ''}${ar ? 'AR' : 'EN'}-${today}`} />
        </div>
    )
}
