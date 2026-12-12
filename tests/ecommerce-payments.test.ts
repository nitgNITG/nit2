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
