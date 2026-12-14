'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageView } from '@/lib/pageViewTracking';

/**
 * Counts one first-party page view per page the visitor opens (the pages are served from
 * Cloudflare's cache, so this has to happen in the browser). Anonymous: see
 * lib/pageViewTracking.ts. Mounted once in app/[locale]/layout.tsx. Renders nothing.
 */
export default function PageViewTracker() {
    const pathname = usePathname();
    const last = useRef<string | null>(null);
    useEffect(() => {
        if (!pathname || last.current === pathname) return;
        last.current = pathname;
        trackPageView();
    }, [pathname]);
    return null;
}
