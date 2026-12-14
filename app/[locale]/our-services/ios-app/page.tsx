import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import IosHeader from './components/IosHeader'
import IosFeatures from './components/IosFeatures'
import RelatedGuides from '../../components/RelatedGuides'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import IosMarkets from './components/IosMarkets'
import IosProcess from './components/IosProcess'
import Contact from '../../components/Contact'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function IosPage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="ios" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/ios-app', ar: 'تصميم تطبيقات الآيفون', en: 'iPhone App Development' }]} />
            <IosHeader />
            <ScrollReveal><IosFeatures /></ScrollReveal>
            <ScrollReveal><IosMarkets /></ScrollReveal>
            <ScrollReveal><ServiceOfferings service="ios" /></ScrollReveal>
            <ProjectShowcaseSection service='ios-app' />
            <ScrollReveal><IosProcess /></ScrollReveal>
            <ScrollReveal><RelatedGuides service="mobile" locale={locale} /></ScrollReveal>
            <ScrollReveal><FAQSection page="ios" /></ScrollReveal>
            <ScrollReveal><Contact key='ios-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
