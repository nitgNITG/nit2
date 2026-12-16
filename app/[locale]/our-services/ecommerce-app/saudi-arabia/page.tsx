import React from 'react'
import FAQSchema from '../../../components/FAQSchema'
import FAQSection from '../../../components/FAQSection'
import BreadcrumbsJsonLd from '../../../components/BreadcrumbsJsonLd'
import Navbar from '../../../components/Navbar'
import Contact from '../../../components/Contact'
import Footer from '../../../components/Footer'
import SocialMedia from '../../../components/SocialMedia'
import DownSide from '../../../components/DownSide'
import SaudiContent from './SaudiContent'
import { KSA_PAGE, KSA_PAGE_PATH } from '@/lib/countryContent'

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR), like the other service pages.
export const revalidate = 3600;
export default function SaudiEcommercePage({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
    const l = locale === 'ar' ? 'ar' : 'en'
    return (
        <div className='overflow-y-hidden'>
            <FAQSchema page="ecommerceKsa" />
            <BreadcrumbsJsonLd items={[
                { path: 'our-services/ecommerce-app', ar: 'تطوير تطبيقات التجارة الإلكترونية', en: 'eCommerce App Development' },
                { path: KSA_PAGE_PATH.slice(1), ar: 'السعودية', en: 'Saudi Arabia' },
            ]} />
            <header className='relative overflow-hidden flex flex-col bg-[url("/header_img.jpg")] bg-center bg-cover bg-no-repeat p-container'>
                <div className='absolute inset-0' style={{ background: 'linear-gradient(135deg, rgba(10,21,32,0.75) 0%, rgba(13,40,24,0.70) 100%)' }} />
                <div className='py-10 relative z-[99]'>
                    <Navbar />
                </div>
                <div className='relative z-10 text-center max-w-3xl mx-auto px-4 pt-6 pb-16 space-y-5'>
                    <span className='inline-block border border-[#268F79] text-[#00FFCD] text-xs font-semibold px-4 py-2 rounded-full bg-[#268F79]/10'>
                        {KSA_PAGE.badge[l]}
                    </span>
                    <h1 className='text-2xl md:text-3xl 2xl:text-5xl font-bold leading-snug text-white drop-shadow-lg'>{KSA_PAGE.h1[l]}</h1>
                    <p className='text-white/80 text-base md:text-lg leading-relaxed'>{KSA_PAGE.lead[l]}</p>
                </div>
            </header>
            <SaudiContent locale={l} />
            <FAQSection page="ecommerceKsa" />
            <Contact key='ecommerce-ksa-contact' />
            <Footer />
            <SocialMedia />
            <DownSide />
        </div>
    )
}
