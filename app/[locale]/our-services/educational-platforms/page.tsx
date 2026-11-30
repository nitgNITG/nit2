import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import Contact from '../../components/Contact'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import EduHeader from './components/EduHeader'
import EduFeatures from './components/EduFeatures'
import EduMarkets from './components/EduMarkets'
import EduProcess from './components/EduProcess'
import EduPricing from './components/EduPricing'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function EducationalPlatformsPage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="edu" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/educational-platforms', ar: 'منصات تعليمية', en: 'Educational Platforms' }]} />
            <EduHeader />
            <ScrollReveal><EduFeatures /></ScrollReveal>
            <ScrollReveal><EduMarkets /></ScrollReveal>
            <ScrollReveal><ServiceOfferings service="edu" /></ScrollReveal>
            <ProjectShowcaseSection service='educational-platforms' />
            <ScrollReveal><EduProcess /></ScrollReveal>
            <ScrollReveal><EduPricing /></ScrollReveal>
            <ScrollReveal><FAQSection page="edu" /></ScrollReveal>
            <ScrollReveal><Contact key='edu-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
