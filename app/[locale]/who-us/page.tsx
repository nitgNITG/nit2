import React from 'react'
import WhoUsHeader from './components/WhoUsHeader'
import WhyUs from './components/WhyUs'
import Footer from '../components/Footer'
import SecuritySection from './components/SecuritySection'
import NotionalCompany from './components/NotionalCompany'
import WhoUsCards from './components/WhoUsCards'
import BreadcrumbsJsonLd from '../components/BreadcrumbsJsonLd'
import ScrollReveal from '../components/ScrollReveal'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
const page = ({ params: { locale } }: { params: { locale: string } }) => {
    unstable_setRequestLocale(locale);
    return (
        <div>
            <BreadcrumbsJsonLd items={[{ path: 'who-us', ar: 'من نحن', en: 'About Us' }]} />
            <WhoUsHeader />
            <ScrollReveal><WhyUs /></ScrollReveal>
            <ScrollReveal><SecuritySection /></ScrollReveal>
            <ScrollReveal><NotionalCompany /></ScrollReveal>
            <ScrollReveal><WhoUsCards /></ScrollReveal>
            <Footer />
        </div>
    )
}

export default page