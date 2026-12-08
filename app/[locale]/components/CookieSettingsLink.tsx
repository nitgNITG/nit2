'use client';
import { OPEN_SETTINGS_EVENT } from '@/lib/cookieConsent';

/** Footer link that reopens the cookie banner, so a visitor can change their choice. */
export default function CookieSettingsLink({ isAr, className }: { isAr: boolean; className?: string }) {
    return (
        <button type='button' className={className} onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}>
            {isAr ? 'إعدادات ملفات تعريف الارتباط' : 'Cookie settings'}
        </button>
    );
}
