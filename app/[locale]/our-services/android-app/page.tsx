import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import AndroidHeader from './components/AndroidHeader'
import AndroidFeatures from './components/AndroidFeatures'
import RelatedGuides from '../../components/RelatedGuides'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import AndroidMarkets from './components/AndroidMarkets'
import AndroidProcess from './components/AndroidProcess'
import Contact from '../../components/Contact'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function AndroidPage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="android" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/android-app', ar: 'تصميم تطبيقات الأندرويد', en: 'Android App Development' }]} />
            <AndroidHeader />
            <ScrollReveal><AndroidFeatures /></ScrollReveal>
            <ScrollReveal><AndroidMarkets /></ScrollReveal>
            <ScrollReveal><ServiceOfferings service="android" /></ScrollReveal>
            <ProjectShowcaseSection service='android-app' />
            <ScrollReveal><AndroidProcess /></ScrollReveal>
            <ScrollReveal><RelatedGuides service="mobile" locale={locale} /></ScrollReveal>
            <ScrollReveal><FAQSection page="android" /></ScrollReveal>
            <ScrollReveal><Contact key='android-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
