import React from 'react'
import FAQSchema from '../../components/FAQSchema'
import FAQSection from '../../components/FAQSection'
import BreadcrumbsJsonLd from '../../components/BreadcrumbsJsonLd'
import DeliveryHeader from './components/DeliveryHeader'
import DeliveryFeatures from './components/DeliveryFeatures'
import DeliveryMarkets from './components/DeliveryMarkets'
import ServiceOfferings from '../../components/ServiceOfferings'
import ProjectShowcaseSection from '../../components/promo/ProjectShowcaseSection'
import DeliveryProcess from './components/DeliveryProcess'
import DeliveryPricing from './components/DeliveryPricing'
import Contact from '../../components/Contact'
import Footer from '../../components/Footer'
import SocialMedia from '../../components/SocialMedia'
import DownSide from '../../components/DownSide'
import ScrollReveal from '../../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
export default function DeliveryPage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="delivery" />
            <BreadcrumbsJsonLd items={[{ path: 'our-services/delivery-app', ar: 'تطوير تطبيقات التوصيل', en: 'Delivery App Development' }]} />
            <DeliveryHeader />
            <ScrollReveal><DeliveryFeatures /></ScrollReveal>
            <ScrollReveal><DeliveryMarkets /></ScrollReveal>
            <ScrollReveal><ServiceOfferings service="delivery" /></ScrollReveal>
            <ProjectShowcaseSection service='delivery-app' />
            <ScrollReveal><DeliveryProcess /></ScrollReveal>
            <ScrollReveal><DeliveryPricing /></ScrollReveal>
            <ScrollReveal><FAQSection page="delivery" /></ScrollReveal>
            <ScrollReveal><Contact key='delivery-contact' /></ScrollReveal>
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
