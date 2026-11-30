import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Decision 2026-11-30 (ClickUp bug "أرقام متضاربة"): the site said 10+, 11+?, 12+ and 15+
// years and both 100+ and 150+ projects. Official figures: **150+ projects, 13+ years**
// (founded 2013). Other counters measure different things (live Moodle platforms,
// websites, apps, clients, projects in progress) and are not touched here.

const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) return /dashboard|node_modules/.test(p) ? [] : walk(p);
        return /\.(tsx?|json)$/.test(f) ? [p] : [];
    });
const files = [...walk("app"), ...walk("lib"), "public/languages/ar.json", "public/languages/en.json"].filter((f) => !f.startsWith("app/api"));
const src = files.map((f) => [f, readFileSync(f, "utf8")] as const);

describe("official figures — 13+ years, 150+ projects", () => {
    it("no other years-of-experience figure anywhere", () => {
        const wrong = /\b(1[0-24-9])\+\s*(years?|yrs|سنة|سنوات)|أكثر من (1[0-24-9]) (سنة|سنوات|عام)/i;
        for (const [f, s] of src) expect(s.match(wrong)?.[0], f).toBeUndefined();
    });

    it("no project total other than 150+", () => {
        const wrong = /\b(100|120|200)\+\s*(live )?(successful )?(projects|مشروع)|أكثر من (100|120|200) مشروع/i;
        for (const [f, s] of src) expect(s.match(wrong)?.[0], f).toBeUndefined();
    });

    it("stat counters labelled as years / projects show the official figures", () => {
        for (const [f, s] of src) {
            for (const m of Array.from(s.matchAll(/>(\d+)\+<\/div>\s*<div[^>]*>\{[^}]*\}/g))) {
                const label = m[0];
                if (/سنة خبرة|Years? Experience/i.test(label)) expect(m[1], f).toBe("13");
                if (/مشروع ناجح|Projects Delivered|Successful Projects/i.test(label)) expect(m[1], f).toBe("150");
            }
        }
        const hint = readFileSync("app/[locale]/components/HeaderHint.tsx", "utf8");
        expect(hint).toMatch(/t\('item3'\), value: '13\+'/); // hitHeader.item3 = "Years of Experience"
        expect(readFileSync("app/[locale]/get-quote/page.tsx", "utf8")).toMatch(/num: '13\+', label: t\('stat1'\)/);
    });
});
