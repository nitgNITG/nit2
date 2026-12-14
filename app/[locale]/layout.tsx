import { NextIntlClientProvider } from "next-intl";
import { getMessages, unstable_setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import clsx from "clsx";
import Script from "next/script";
import SocialMedia from "./components/SocialMedia";
import ChatWidgetLoader from "./components/ChatWidget/ChatWidgetLoader";
import LeadClickTracker from "./components/LeadClickTracker";
import PageViewTracker from "./components/PageViewTracker";
import GoogleAnalytics from "./components/GoogleAnalytics";
import IsharatWidget from "./components/IsharatWidget";
import CookieConsent from "./components/CookieConsent";
import { siteVerification } from "@/lib/seoIntegrations";

const cairo = Cairo({ subsets: ["latin", "arabic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.nitg-eg.com"),
  title: {
    default: "N.I.T Egypt | شركة برمجة مواقع وتطبيقات في مصر",
    template: "%s | N.I.T Egypt",
  },
  description:
    "الشركة الوطنية لهندسة البرمجيات — نطوّر منصات Moodle التعليمية، تطبيقات التوصيل والمطاعم، المتاجر الإلكترونية، وأنظمة ولاء العملاء لمصر والخليج منذ 2013. N.I.T Egypt: LMS, delivery, restaurant, eCommerce & loyalty app development since 2013.",
  authors: [{ name: "N.I.T Egypt", url: "https://www.nitg-eg.com" }],
  creator: "N.I.T Egypt",
  publisher: "N.I.T Egypt",
  icons: {
    icon: [
      { url: "/favicon.png", type: "image/png", sizes: "32x32" },
      { url: "/logo.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  openGraph: {
    siteName: "N.I.T Egypt",
    type: "website",
    locale: "ar_EG",
    alternateLocale: ["en_US"],
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "N.I.T Egypt — حلول برمجية متكاملة لمصر والخليج" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@nitgEgypt",
  },
  robots: { index: true, follow: true },
  // Search Console / Bing Webmaster / Yandex ownership tags — only those set in env.
  verification: siteVerification(),
};

export function generateStaticParams() {
  return [{ locale: "ar" }, { locale: "en" }];
}

export default async function LocaleLayout({
  children,
  params: { locale },
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  // Lets every public page render statically (next-intl 3 reads the locale from the
  // request otherwise, which forces each page to render per request).
  unstable_setRequestLocale(locale);
  const messages = await getMessages();
  return (
    // suppressHydrationWarning: the accessibility widget below marks <html> with the
    // visitor's saved choices (data-nit-a11y) before React hydrates.
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://ish-test-jswidget.testingserver.diginovia.dev" />
        {/* Our accessibility widget (public/widgets/a11y.js, docs/A11Y_WIDGET.md), the same
            line every N.I.T site uses. It stands beside Isharat's button (bottom-left) and
            follows it; data-offset is where it waits until Isharat loads (Isharat loads on
            the first interaction, see IsharatWidget.tsx). Decision 2026-12-12: both show. */}
        <script
          src="/widgets/a11y.js"
          defer
          data-beside="#isharat-widget-trigger-button"
          data-side="left"
          data-offset="96"
          data-credit="off"
        />
        {/* hreflang comes from each page's metadata `alternates.languages` — a site-wide
            pair here would tell crawlers every page's alternate is the home page. */}
      </head>
      <body
        className={clsx(
          `${cairo.className}`,
          { "text-left": locale == "en" },
          { "text-right": locale == "ar" }
        )}
      >
        <NextIntlClientProvider messages={messages}>
          {children}
          {/* Global floating share widget (was only on the home page). */}
          <SocialMedia />
          {/* AI assistant — loads after the page is idle; hidden on dashboard/payment/sign-in. */}
          <ChatWidgetLoader locale={locale} />
          {/* First-party WhatsApp / tel: click tracking (renders nothing). */}
          <LeadClickTracker />
          {/* First-party anonymous page views for the dashboard Traffic page. */}
          <PageViewTracker />
          {/* GA4 + Consent Mode v2; renders nothing without NEXT_PUBLIC_GA_MEASUREMENT_ID
              and nothing on the dashboard / account / payment pages. */}
          <GoogleAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
          <Toaster
            toastOptions={{ position: "top-right" }}
            containerStyle={{ zIndex: 9999999 }}
          />
        </NextIntlClientProvider>
        {/* Plain <script>, not next/script: JSON-LD must be in the server HTML, since
            next/script injects it client-side where crawlers that don't run JS miss it. */}
        <script
          id="org-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "N.I.T Egypt — National Software Engineering",
              alternateName: "الشركة الوطنية لهندسة البرمجيات",
              url: "https://www.nitg-eg.com",
              logo: "https://www.nitg-eg.com/og-image.png",
              foundingDate: "2013",
              knowsAbout: [
                "Moodle LMS Development",
                "E-Learning Platforms",
                "eCommerce App Development",
                "Multi-Vendor Marketplaces",
                "Delivery App Development",
                "Restaurant Apps & POS Systems",
                "Customer Loyalty & Rewards Systems",
                "Mobile App Development",
                "Moodle",
                "Learning management systems",
                "E-learning platform development",
                "E-commerce development",
                "Arabic RTL",
              ],
              address: {
                "@type": "PostalAddress",
                streetAddress: "168 King Faisal Street",
                addressLocality: "Giza",
                addressCountry: "EG",
              },
              contactPoint: [
                { "@type": "ContactPoint", telephone: "+201091568240", contactType: "customer service", areaServed: ["EG", "SA", "AE", "KW", "QA", "GB", "CA"], availableLanguage: ["Arabic", "English"] },
                { "@type": "ContactPoint", telephone: "+201149830855", contactType: "sales", areaServed: ["EG", "SA", "AE", "KW", "QA", "GB", "CA"], availableLanguage: ["Arabic", "English"] },
              ],
              email: "info@nitg-eg.com",
              sameAs: ["https://www.facebook.com/nitgEgypt", "https://www.linkedin.com/company/the-national-company-for-sw-engineering-and-information-technology---nit/"],
            }),
          }}
        />
        <script
          id="localbusiness-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              "@id": "https://www.nitg-eg.com/#localbusiness",
              name: "N.I.T Egypt — National Software Engineering",
              alternateName: "الشركة الوطنية لهندسة البرمجيات",
              url: "https://www.nitg-eg.com",
              logo: "https://www.nitg-eg.com/og-image.png",
              image: "https://www.nitg-eg.com/og-image.png",
              description: "شركة مصرية متخصصة في تطوير منصات Moodle التعليمية، تطبيقات التوصيل والمطاعم، المتاجر الإلكترونية، وأنظمة ولاء العملاء لمصر والخليج منذ 2013.",
              foundingDate: "2013",
              telephone: ["+201091568240", "+201149830855"],
              email: "info@nitg-eg.com",
              address: {
                "@type": "PostalAddress",
                streetAddress: "168 King Faisal Street",
                addressLocality: "Giza",
                addressRegion: "Giza",
                addressCountry: "EG",
              },
              geo: {
                "@type": "GeoCoordinates",
                latitude: 30.0120,
                longitude: 31.2050,
              },
              areaServed: [
                { "@type": "Country", name: "Egypt" },
                { "@type": "Country", name: "Saudi Arabia" },
                { "@type": "Country", name: "United Arab Emirates" },
                { "@type": "Country", name: "Kuwait" },
                { "@type": "Country", name: "Qatar" },
                { "@type": "Country", name: "United Kingdom" },
                { "@type": "Country", name: "Canada" },
              ],
              priceRange: "$$",
              openingHours: "Sa,Su,Mo,Tu,We 09:00-18:00",
              sameAs: [
                "https://www.facebook.com/nitgEgypt",
                "https://www.linkedin.com/company/the-national-company-for-sw-engineering-and-information-technology---nit/",
              ],
            }),
          }}
        />
        {/* Cloudflare Web Analytics — one token per hostname so www and dev report separately; nothing loads on localhost. */}
        <Script id="cf-web-analytics" strategy="afterInteractive">
          {`(function(){var t={"www.nitg-eg.com":"f8f5ad5cf83e4318bad0b316fa3df080","nitg-eg.com":"f8f5ad5cf83e4318bad0b316fa3df080","dev.nitg-eg.com":"541e854387564348986adbd1e207de55"}[location.hostname];if(!t)return;var s=document.createElement("script");s.defer=true;s.src="https://static.cloudflareinsights.com/beacon.min.js";s.setAttribute("data-cf-beacon",JSON.stringify({token:t}));document.body.appendChild(s);})();`}
        </Script>
        <IsharatWidget />
        <CookieConsent />
      </body>
    </html>
  );
}
