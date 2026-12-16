import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import RelatedGuides from '../../components/RelatedGuides'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import EcommerceHeader from './components/EcommerceHeader'
import EcommerceFeatures from './components/EcommerceFeatures'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import EcommerceMarkets from './components/EcommerceMarkets'
import EcommerceProcess from './components/EcommerceProcess'
import Contact from '../../components/Contact'
import CountrySections from '../../components/CountrySections'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function EcommercePage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="ecommerce" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/ecommerce-app', ar: 'تطوير تطبيقات التجارة الإلكترونية', en: 'eCommerce App Development' }]} />
            <EcommerceHeader />
            <ScrollReveal><EcommerceFeatures /></ScrollReveal>
            <ScrollReveal><EcommerceMarkets /></ScrollReveal>
            <CountrySections service="ecommerce" locale={locale} />
            <ScrollReveal><ServiceOfferings service="ecommerce" /></ScrollReveal>
            <ProjectShowcaseSection service='ecommerce-app' />
            <ScrollReveal><EcommerceProcess /></ScrollReveal>
            <ScrollReveal><RelatedGuides service="ecommerce" locale={locale} /></ScrollReveal>
            <ScrollReveal><FAQSection page="ecommerce" /></ScrollReveal>
            <ScrollReveal><Contact key='ecommerce-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
