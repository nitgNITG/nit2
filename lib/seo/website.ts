// WebSite structured data for the home page: tells Google the site's name and the other
// names people search it by, so the result shows "N.I.T" rather than a guessed name.
const SITE = "https://www.nitg-eg.com";

export function websiteJsonLd(locale: string) {
    return {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "N.I.T",
        alternateName: ["N.I.T Egypt", "NIT", "نيت", "الشركة الوطنية لهندسة البرمجيات"],
        url: `${SITE}/`,
        inLanguage: locale === "en" ? "en" : "ar",
        publisher: { "@type": "Organization", name: "N.I.T Egypt — National Software Engineering", url: SITE },
    };
}
