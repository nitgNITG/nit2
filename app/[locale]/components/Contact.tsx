import React from 'react'
import ContactForm from './ContactForm'
import { EmailIcon, LocationIcon, PhoneIcon, WhatsappIcon } from './icons'
import { useTranslations } from 'next-intl'

const Contact = () => {
    const t = useTranslations('contact');
    // Each number is a real link — callable / tappable, and counted by LeadClickTracker
    // (tel: → phone_click, wa.me → whatsapp_click).
    const NUMBERS = [
        { e164: '+201091568240', label: '+20 109 156 8240' },
        { e164: '+201149830855', label: '+20 114 983 0855' },
    ]
    const contacts: { id: string; icon: React.ReactNode; text: string; desc?: string; links?: { href: string; label: string }[] }[] = [
        {
            id: 'phone',
            icon: <PhoneIcon />,
            text: t('item1'),
            links: NUMBERS.map((n) => ({ href: `tel:${n.e164}`, label: n.label })),
        },
        {
            id: 'address',
            icon: <LocationIcon />,
            text: t('item3.title'),
            desc: t('item3.desc'),
        },
        {
            id: 'whatsapp',
            icon: <WhatsappIcon />,
            text: t('item4'),
            links: NUMBERS.map((n) => ({ href: `https://wa.me/${n.e164.slice(1)}`, label: n.label })),
        },
    ]
    return (
        <section className='p-container py-10'>
            <div className='grid grid-cols-12 space-y-10 lg:space-y-0 lg:gap-20 mt-10 lg:mt-20'>
                <div className='col-span-12 lg:col-span-6'>
                    <div className='flex flex-col gap-10 justify-end'>
                        <div className='flex flex-col items-end'>
                            <div>
                                <span className='text-6xl' role='img' aria-label='تواصل مع فريق تطوير شركة NIT'>📞</span>
                            </div>
                            <div>
                                <span className='text-xl lg:text-2xl font-bold text-[#1E7D67]'>{t('hint')}</span>
                            </div>
                        </div>
                        <div className='space-y-5'>
                            {
                                contacts.map((con, index) => {
                                    return (
                                        <div className='' key={con.id}>
                                            <div className='flex justify-end items-center gap-5'>
                                                <div>
                                                    <p className='text-lg font-semibold'>{con.text}</p>
                                                    {con.links ? (
                                                        <p className='text-lg font-bold flex flex-wrap gap-x-3' dir='ltr'>
                                                            {con.links.map((l) => (
                                                                <a key={l.href} href={l.href} className='hover:text-[#1E7D67] underline-offset-4 hover:underline'
                                                                    {...(l.href.startsWith('https') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                                                                    {l.label}
                                                                </a>
                                                            ))}
                                                        </p>
                                                    ) : (
                                                        <p className='text-lg font-bold'>{con.desc}</p>
                                                    )}
                                                </div>
                                                <div>
                                                    {con.icon}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })
                            }
                        </div>
                    </div>
                </div>
                <div className='col-span-12 lg:col-span-6'>
                    <ContactForm />
                </div>
            </div>
        </section>
    )
}

export default Contact