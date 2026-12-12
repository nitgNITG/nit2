// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import IsharatWidget, {
    ISHARAT_FALLBACK_MS,
    ISHARAT_SCRIPT_SRC,
    loadIsharat,
} from "@/app/[locale]/components/IsharatWidget";

const widgetScript = () => document.querySelector("script#IsharatJSWidget");

beforeEach(() => {
    vi.useFakeTimers();
    document.querySelectorAll("script#IsharatJSWidget").forEach((s) => s.remove());
});
afterEach(() => vi.useRealTimers());

// 2026-11-30: Isharat (Diginovia) sent a renewed widget (v3.8.0) — an ES module with a
// movable icon at the bottom-left; the old v1.3 script (jswidget.isharat.net) stopped working.
describe("Isharat accessibility widget", () => {
    it("injects the renewed v3 script exactly as the vendor specified", () => {
        expect(loadIsharat()).toBe(true);
        const s = widgetScript()!;
        expect(s).not.toBeNull();
        expect(s.getAttribute("src")).toBe("https://ish-test-jswidget.testingserver.diginovia.dev/script.js");
        expect(s.getAttribute("src")).toBe(ISHARAT_SCRIPT_SRC);
        expect(s.getAttribute("type")).toBe("module");
        expect(s.getAttribute("crossorigin")).toBe("anonymous");
        expect(s.getAttribute("data-key")).toBe("68f64ee820c34");
        expect(s.getAttribute("data-icon")).toBe("bottom-20,left-20");
        expect(s.getAttribute("data-icon-movable")).toBe("desktop,mobile");
    });

    it("injects the script only once", () => {
        expect(loadIsharat()).toBe(true);
        expect(loadIsharat()).toBe(false);
        expect(document.querySelectorAll("script#IsharatJSWidget")).toHaveLength(1);
    });

    // P4: the widget is the biggest unused JS/CSS on first view — keep it off the initial load.
    it("does not load the widget on page load", () => {
        render(<IsharatWidget />);
        expect(widgetScript()).toBeNull();
        act(() => vi.advanceTimersByTime(ISHARAT_FALLBACK_MS - 1));
        expect(widgetScript()).toBeNull();
    });

    it.each(["pointerdown", "pointermove", "keydown", "touchstart", "scroll", "focusin"])(
        "loads the widget on the first %s",
        (type) => {
            render(<IsharatWidget />);
            act(() => {
                window.dispatchEvent(new Event(type));
            });
            expect(widgetScript()).not.toBeNull();
        },
    );

    it("loads it after the fallback delay for a visitor who never interacts", () => {
        render(<IsharatWidget />);
        act(() => vi.advanceTimersByTime(ISHARAT_FALLBACK_MS));
        expect(widgetScript()).not.toBeNull();
    });

    it("loads once even after many interactions and the fallback timer", () => {
        render(<IsharatWidget />);
        act(() => {
            window.dispatchEvent(new Event("scroll"));
            window.dispatchEvent(new Event("keydown"));
            vi.advanceTimersByTime(ISHARAT_FALLBACK_MS * 2);
        });
        expect(document.querySelectorAll("script#IsharatJSWidget")).toHaveLength(1);
    });

    it("stops waiting when the layout unmounts (no late injection)", () => {
        const { unmount } = render(<IsharatWidget />);
        unmount();
        act(() => {
            window.dispatchEvent(new Event("keydown"));
            vi.advanceTimersByTime(ISHARAT_FALLBACK_MS);
        });
        expect(widgetScript()).toBeNull();
    });

    it("is the only Isharat script in the site layout (old v1.3 removed)", async () => {
        const { readFileSync } = await vi.importActual<typeof import("node:fs")>("node:fs");
        const layout = readFileSync("app/[locale]/layout.tsx", "utf8");
        expect(layout).not.toContain("script-dga-kfu-v1.3.js");
        expect(layout).toContain("<IsharatWidget");
    });

    it("shows our accessibility widget beside Isharat's button, not on top of it (2026-12-12)", async () => {
        const { readFileSync } = await vi.importActual<typeof import("node:fs")>("node:fs");
        const layout = readFileSync("app/[locale]/layout.tsx", "utf8");
        const tag = layout.match(/<script\s+src="\/widgets\/a11y\.js"[\s\S]*?\/>/)?.[0] ?? "";
        expect(tag).toContain("defer");
        expect(tag).toContain('data-beside="#isharat-widget-trigger-button"');
        expect(tag).toContain('data-offset="96"');
        // The widget writes data-nit-a11y on <html> before React hydrates.
        expect(layout).toMatch(/<html[^>]*suppressHydrationWarning/);
    });
});
