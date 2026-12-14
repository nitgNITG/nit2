import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAQS } from "@/lib/faqData";

// Decision 2026-12-12 (article 12 review note): N.I.T sells Tabby and Tamara
// integrations, so the eCommerce service page says so (FAQ + FAQ schema + features).
describe("eCommerce service page: Tabby and Tamara", () => {
    it.each([
        ["ar", "تابي وتمارا"],
        ["en", "Tabby and Tamara"],
    ] as const)("%s payment-gateway FAQ names them", (lang, names) => {
        const qa = FAQS.ecommerce[lang].find((x) => /مدى|Mada/.test(x.a) && /KNET/.test(x.a));
        expect(qa?.a).toContain(names);
    });

    it("the payment feature card names them in both languages", () => {
        const src = readFileSync("app/[locale]/our-services/ecommerce-app/components/EcommerceFeatures.tsx", "utf8");
        expect(src).toContain("Tabby and Tamara instalments");
        expect(src).toContain("التقسيط عبر تابي وتمارا");
    });
});

// Decision 2026-12-14 (WhatsApp article review note): N.I.T builds WhatsApp
// Business integration into the store's order system, so the page lists it.
describe("eCommerce service page: WhatsApp Business", () => {
    it("has a WhatsApp Business feature card in both languages, after payments", () => {
        const src = readFileSync("app/[locale]/our-services/ecommerce-app/components/EcommerceFeatures.tsx", "utf8");
        expect(src).toContain("title: 'WhatsApp Business Integration'");
        expect(src).toContain("titleAr: 'ربط واتساب للأعمال'");
        expect(src.indexOf("WhatsApp Business Integration")).toBeGreaterThan(src.indexOf("Payment Gateway Integration"));
    });
});
