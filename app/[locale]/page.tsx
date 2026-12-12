import type { Metadata } from "next";
import dynamic from "next/dynamic";
import FAQSchema from "./components/FAQSchema";
import FAQSection from "./components/FAQSection";
import Header from "./components/Header";
import OurServices from "./components/OurServices";
import Footer from "./components/Footer";
import DownSide from "./components/DownSide";
import ServiceCards from "./components/ServiceCards";
import HomepageServices from "./components/HomepageServices";
import ScrollReveal from "./components/ScrollReveal";
import Sponsors from "./components/Sponsors";
import Projects from "./components/Projects";
import Platforms from "./components/Platforms";
import { localeAlternates } from "@/lib/seo/alternates";
import { getHomeProjects, getHomeSponsors } from "@/lib/homeContent";
import { websiteJsonLd } from "@/lib/seo/website";

import { unstable_setRequestLocale } from "next-intl/server";

// Static + hourly refresh (ISR); content changes also revalidate on demand.
export const revalidate = 3600;
// Lazy-load heavy below-the-fold client components to reduce initial JS bundle.
// Sponsors, Projects and Platforms are NOT here: they render on the server with data from
// lib/homeContent, so Google sees the projects and clients (they were browser-only before).
const Experience = dynamic(() => import("./components/Experience"));
const ProjectsCost = dynamic(() => import("./components/ProjectsCost"));
const Contact = dynamic(() => import("./components/Contact"));
const Location = dynamic(() => import("./components/Location"));
const HomepageBlog = dynamic(() => import("./components/HomepageBlog"));
const GovernmentProjects = dynamic(() => import("./components/GovernmentProjects"));

export async function generateMetadata({ params: { locale } }: { params: { locale: string } }): Promise<Metadata> {
  const isAr = locale === "ar";
  return {
    title: isAr
      ? { absolute: "تطوير منصات Moodle والمتاجر الإلكترونية في مصر والخليج | N.I.T" }
      : { absolute: "N.I.T Egypt | Moodle LMS & eCommerce App Development Since 2013" },
    description: isAr
      ? "الشركة الوطنية لهندسة البرمجيات وتكنولوجيا المعلومات — أفضل شركة برمجة في مصر. نطوّر منصات Moodle التعليمية، تطبيقات التوصيل والمطاعم، المتاجر الإلكترونية، وأنظمة ولاء العملاء لمصر والخليج منذ 2013."
      : "Egypt's leading software company building Moodle LMS platforms, delivery & restaurant apps, eCommerce stores and customer loyalty systems for Egypt and the Gulf. 150+ projects, 13+ years since 2013.",
    alternates: localeAlternates(locale, ""),
    openGraph: {
      title: isAr ? "الشركة الوطنية لهندسة البرمجيات | N.I.T Egypt" : "N.I.T Egypt — Moodle LMS & eCommerce App Development",
      description: isAr
        ? "أفضل شركة برمجة في مصر — منصات Moodle التعليمية وتطبيقات التجارة الإلكترونية منذ 2013"
        : "Egypt's top Moodle LMS & eCommerce app developer. 150+ projects for Egypt and Gulf clients.",
      url: `https://www.nitg-eg.com/${locale}`,
      locale: isAr ? "ar_EG" : "en_US",
    },
  };
}

export default async function Home({ params: { locale } }: { params: { locale: string } }) {
    unstable_setRequestLocale(locale);
  const [projects, platforms, sponsors] = await Promise.all([
    getHomeProjects(locale),
    getHomeProjects(locale, { type: "ecommerce", important: true }),
    getHomeSponsors(),
  ]);
  return (
    <div className="overflow-y-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd(locale)) }} />
      <FAQSchema page="home" />
      <Header />
      <ScrollReveal><OurServices /></ScrollReveal>
      <ScrollReveal><ServiceCards /></ScrollReveal>
      <ScrollReveal><HomepageServices /></ScrollReveal>
      <ScrollReveal><GovernmentProjects /></ScrollReveal>
      <ScrollReveal><Sponsors sponsors={sponsors} /></ScrollReveal>
      <ScrollReveal><Experience /></ScrollReveal>
      <ScrollReveal><Projects projects={projects} /></ScrollReveal>
      <ScrollReveal><Platforms platforms={platforms} /></ScrollReveal>
      <ScrollReveal><ProjectsCost /></ScrollReveal>
      <ScrollReveal><HomepageBlog /></ScrollReveal>
      <ScrollReveal><FAQSection page="home" /></ScrollReveal>
      <ScrollReveal><Contact key="home-contact" /></ScrollReveal>
      <ScrollReveal><Location /></ScrollReveal>
      <Footer />
      <DownSide />
    </div>
  );
}
