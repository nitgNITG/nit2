'use client'
import React from 'react'
import Marquee from 'react-fast-marquee'
import Image from 'next/image'
import type { HomeSponsor } from '@/lib/homeContent'

// Client logos, read on the server (lib/homeContent) — no browser fetch, no layout jump.
const Sponsors = ({ sponsors }: { sponsors: HomeSponsor[] }) => {

    return (
        <section>
            {/* ── Marquee strip ── */}
            <div className='bg-gradient-to-l from-[#1E7D67] to-[#0B2923]'>
                <div dir='ltr' style={{ height: 120, display: 'flex', alignItems: 'center' }}>
                    {sponsors.length === 0 ? (
                        <div style={{ width: '100%' }} />
                    ) : (
                        <Marquee direction='right' speed={40} gradient={false}>
                            {sponsors.map((sponsor) => (
                                <div
                                    key={sponsor.id}
                                    style={{
                                        background: '#ffffff',
                                        borderRadius: 16,
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                        width: 130,
                                        height: 80,
                                        margin: '0 20px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        padding: '10px 14px',
                                        flexShrink: 0,
                                    }}
                                >
                                    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                                        <Image
                                            src={sponsor.img}
                                            alt='شعار أحد شركاء وعملاء شركة NIT'
                                            fill
                                            sizes='130px'
                                            loading='lazy'
                                            style={{ objectFit: 'contain' }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </Marquee>
                    )}
                </div>
            </div>
        </section>
    )
}

export default Sponsors
