import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import RelatedGuides from '../../components/RelatedGuides'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import MoodleHeader from './components/MoodleHeader'
import MoodleFeatures from './components/MoodleFeatures'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import MoodleMarkets from './components/MoodleMarkets'
import MoodleProcess from './components/MoodleProcess'
import Contact from '../../components/Contact'
import CountrySections from '../../components/CountrySections'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function MoodlePage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="moodle" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/moodle-lms', ar: 'تطوير منصات Moodle', en: 'Moodle LMS Development' }]} />
            <MoodleHeader />
            <ScrollReveal><MoodleFeatures /></ScrollReveal>
            <ScrollReveal><MoodleMarkets /></ScrollReveal>
            <CountrySections service="moodle" locale={locale} />
            <ScrollReveal><ServiceOfferings service="moodle" /></ScrollReveal>
            <ProjectShowcaseSection service='moodle-lms' />
            <ScrollReveal><MoodleProcess /></ScrollReveal>
            <ScrollReveal><RelatedGuides service="moodle" locale={locale} /></ScrollReveal>
            <ScrollReveal><FAQSection page="moodle" /></ScrollReveal>
            <ScrollReveal><Contact key='moodle-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
