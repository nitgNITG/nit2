import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Lighthouse heading-order (Accessibility 98, home page): h1 → h4 (stat numbers), and
// h5/h6 under h3 sections. Numbers and supporting lines are text, not headings; card
// titles sit one level below their section heading.
const read = (f: string) => readFileSync(`app/[locale]/components/${f}`, "utf8");

describe("home page heading order", () => {
    it("stat numbers in the header hints are not headings", () => {
        expect(read("HeaderHint.tsx")).not.toMatch(/<h[1-6]/);
    });
    it.each(["Platforms.tsx", "ProjectsCost.tsx", "Projects.tsx"])("%s has no h5/h6 and no jump past h4", (f) => {
        const levels = Array.from(read(f).matchAll(/<h([1-6])/g)).map((m) => Number(m[1]));
        expect(levels.every((l) => l <= 4)).toBe(true);
        for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    });
});
