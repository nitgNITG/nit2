// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// next/script injects the tag on the client; render it as a plain <script> so the
// attributes the vendor asked for can be checked.
vi.mock("next/script", () => ({
    default: ({ strategy: _s, ...props }: Record<string, unknown>) => <script {...props} />,
}));

import IsharatWidget, { ISHARAT_SCRIPT_SRC } from "@/app/[locale]/components/IsharatWidget";

// 2026-11-30: Isharat (Diginovia) sent a renewed widget (v3.8.0) — an ES module with a
// movable icon at the bottom-left; the old v1.3 script (jswidget.isharat.net) stopped working.
describe("Isharat accessibility widget", () => {
    it("loads the renewed v3 script exactly as the vendor specified", () => {
        const { container } = render(<IsharatWidget />);
        const s = container.querySelector("script#IsharatJSWidget")!;
        expect(s).not.toBeNull();
        expect(s.getAttribute("src")).toBe("https://ish-test-jswidget.testingserver.diginovia.dev/script.js");
        expect(s.getAttribute("src")).toBe(ISHARAT_SCRIPT_SRC);
        expect(s.getAttribute("type")).toBe("module");
        expect(s.getAttribute("crossorigin")).toBe("anonymous");
        expect(s.getAttribute("data-key")).toBe("68f64ee820c34");
        expect(s.getAttribute("data-icon")).toBe("bottom-20,left-20");
        expect(s.getAttribute("data-icon-movable")).toBe("desktop,mobile");
    });

    it("is the only Isharat script in the site layout (old v1.3 removed)", async () => {
        const { readFileSync } = await import("node:fs");
        const layout = readFileSync("app/[locale]/layout.tsx", "utf8");
        expect(layout).not.toContain("script-dga-kfu-v1.3.js");
        expect(layout).toContain("<IsharatWidget");
    });
});
