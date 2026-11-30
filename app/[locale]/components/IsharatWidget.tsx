import Script from "next/script";

// Isharat accessibility widget (WCAG / DGA) by Diginovia — renewed v3 script sent
// 2026-11-30. The vendor's snippet goes before </body> on every page; this component
// is mounted once at the end of <body> in app/[locale]/layout.tsx.
// lazyOnload: injected once the page has loaded (after hydration, so the widget's DOM
// changes can't race it — the reason for 4cca42f) and off the critical path for speed.
// NOTE: the vendor sent a *testing-server* URL; swap it here when they give production.
export const ISHARAT_SCRIPT_SRC = "https://ish-test-jswidget.testingserver.diginovia.dev/script.js";

export default function IsharatWidget() {
    return (
        <Script
            id="IsharatJSWidget"
            strategy="lazyOnload"
            type="module"
            crossOrigin="anonymous"
            data-icon="bottom-20,left-20"
            data-icon-movable="desktop,mobile"
            data-key="68f64ee820c34"
            src={ISHARAT_SCRIPT_SRC}
        />
    );
}
