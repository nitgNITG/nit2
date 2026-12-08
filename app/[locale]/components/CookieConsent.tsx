'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isPrivatePath } from '@/lib/leadTracking';
import { browserStorage } from '@/lib/attribution';
import { needsConsentBanner, OPEN_SETTINGS_EVENT, readConsent, saveConsent, type ConsentChoice } from '@/lib/cookieConsent';

/**
 * UK / EU cookie consent (lib/cookieConsent.ts). Accept and Reject have equal weight
 * (UK ICO guidance); the footer's "Cookie settings" reopens it. Mounted once in the
 * locale layout; renders nothing for everyone else.
 */
export default function CookieConsent() {
    const pathname = usePathname() ?? '';
    const isAr = pathname.startsWith('/ar');
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (isPrivatePath(pathname)) return;
        let zone = '';
        try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { /* old browser */ }
        if (needsConsentBanner(zone) && !readConsent(browserStorage())) setOpen(true);
        const reopen = () => setOpen(true);
        window.addEventListener(OPEN_SETTINGS_EVENT, reopen);
        return () => window.removeEventListener(OPEN_SETTINGS_EVENT, reopen);
    }, [pathname]);

    if (!open || isPrivatePath(pathname)) return null;
    const choose = (c: ConsentChoice) => { saveConsent(browserStorage(), c); setOpen(false); };
    const btn = 'px-5 py-2 rounded-md text-sm font-bold border border-[#1E7D67] transition-colors';

    return (
        <div role='dialog' aria-live='polite' aria-label={isAr ? 'ملفات تعريف الارتباط' : 'Cookies'} dir={isAr ? 'rtl' : 'ltr'}
            className='fixed inset-x-3 bottom-3 z-[100000] mx-auto max-w-3xl rounded-xl bg-[#0F1922] text-white shadow-2xl p-4 sm:p-5'>
            <p className='text-sm leading-relaxed'>
                {isAr
                    ? 'نستخدم ملفات تعريف الارتباط التحليلية (Google Analytics) لفهم كيفية استخدام الموقع وتحسينه، فقط إذا وافقت. لا نستخدم ملفات تعريف ارتباط إعلانية. '
                    : 'We use analytics cookies (Google Analytics) to understand how the site is used and improve it — only if you agree. We use no advertising cookies. '}
                <a href={`/${isAr ? 'ar' : 'en'}/privacy-policy`} className='underline text-[#00FFCD]'>
                    {isAr ? 'سياسة الخصوصية' : 'Privacy policy'}
                </a>
            </p>
            <div className='mt-3 flex flex-wrap gap-3 justify-end'>
                <button type='button' onClick={() => choose('denied')} className={`${btn} bg-transparent text-white hover:bg-white/10`}>
                    {isAr ? 'رفض' : 'Reject'}
                </button>
                <button type='button' onClick={() => choose('granted')} className={`${btn} bg-[#1E7D67] text-white hover:bg-[#268F79]`}>
                    {isAr ? 'قبول' : 'Accept'}
                </button>
            </div>
        </div>
    );
}
