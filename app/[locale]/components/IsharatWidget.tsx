"use client";

import { useEffect } from "react";

// Isharat accessibility widget (WCAG / DGA) by Diginovia — renewed v3 script sent
// 2026-11-30. The vendor's snippet goes before </body> on every page; this component
// is mounted once at the end of <body> in app/[locale]/layout.tsx.
// NOTE: the vendor sent a *testing-server* URL; swap it here when they give production.
export const ISHARAT_SCRIPT_SRC = "https://ish-test-jswidget.testingserver.diginovia.dev/script.js";

// P4 (2026-12-05): the widget is ~166 KB of JS (40% unused on first view), injects a
// ~19 KB @font-face block and a ~113 KB icon — Lighthouse's biggest "unused JS / CSS"
// items on every page. Nobody uses it before they touch the page, so it now loads on
// the visitor's first interaction (pointer, key, touch, scroll, focus), or after
// ISHARAT_FALLBACK_MS at the latest so it still appears for someone who only reads.
// Keyboard and screen-reader users trigger it with their first key / focus move.
export const ISHARAT_TRIGGER_EVENTS = ["pointerdown", "pointermove", "keydown", "touchstart", "scroll", "focusin"] as const;
export const ISHARAT_FALLBACK_MS = 15_000;

/** Inject the vendor's script tag (same attributes as their snippet). Idempotent. */
export function loadIsharat(doc: Document = document): boolean {
    if (doc.getElementById("IsharatJSWidget")) return false;
    const s = doc.createElement("script");
    s.id = "IsharatJSWidget";
    s.type = "module";
    s.crossOrigin = "anonymous";
    s.setAttribute("data-icon", "bottom-20,left-20");
    s.setAttribute("data-icon-movable", "desktop,mobile");
    s.setAttribute("data-key", "68f64ee820c34");
    s.src = ISHARAT_SCRIPT_SRC;
    doc.body.appendChild(s);
    return true;
}

export default function IsharatWidget() {
    useEffect(() => {
        let done = false;
        const opts: AddEventListenerOptions = { passive: true, capture: true };
        const cleanup = () => {
            window.clearTimeout(timer);
            for (const e of ISHARAT_TRIGGER_EVENTS) window.removeEventListener(e, go, opts);
        };
        function go() {
            if (done) return;
            done = true;
            cleanup();
            loadIsharat();
        }
        for (const e of ISHARAT_TRIGGER_EVENTS) window.addEventListener(e, go, opts);
        const timer = window.setTimeout(go, ISHARAT_FALLBACK_MS);
        return cleanup;
    }, []);
    return null;
}
