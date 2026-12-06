// @vitest-environment jsdom
//
// The embeddable accessibility widget (public/widgets/a11y.js). The real file is
// run in jsdom the way a site loads it (a <script src=…/a11y.js> tag in the page);
// assertions are on what the page gets: the tokens on <html>, the CSS variables,
// the saved choices, the panel's ARIA state and the media elements.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const CODE = readFileSync(path.resolve(__dirname, "../public/widgets/a11y.js"), "utf8");
const KEY = "nit_a11y_v1";

type State = Record<string, number | boolean | string>;
type Api = {
    version: string;
    open(): void;
    close(): void;
    reset(): void;
    set(key: string, level: number): void;
    profile(name: string): void;
    destroy(): void;
    getState(): State;
};
type Win = Window & { NitA11y?: Api };
const win = window as Win;

function boot(opts: { lang?: string; dir?: string; attrs?: Record<string, string>; saved?: unknown } = {}): Api {
    win.NitA11y?.destroy();
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    document.documentElement.setAttribute("lang", opts.lang ?? "en");
    document.documentElement.setAttribute("dir", opts.dir ?? "ltr");
    localStorage.clear();
    if (opts.saved !== undefined) {
        localStorage.setItem(KEY, typeof opts.saved === "string" ? opts.saved : JSON.stringify(opts.saved));
    }
    const tag = document.createElement("script");
    tag.src = "https://nitg-eg.com/widgets/a11y.js";
    for (const [k, v] of Object.entries(opts.attrs ?? {})) tag.setAttribute(`data-${k}`, v);
    document.head.appendChild(tag);
    (0, eval)(CODE);
    return win.NitA11y!;
}

const tokens = () => (document.documentElement.getAttribute("data-nit-a11y") ?? "").split(" ").filter(Boolean);
const vars = () => document.getElementById("nit-a11y-vars")?.textContent ?? "";
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? "null");
const shadow = () => document.getElementById("nit-a11y-host")!.shadowRoot!;
const q = <T extends Element = HTMLElement>(sel: string) => shadow().querySelector(sel) as T;
const tile = (k: string) => q<HTMLButtonElement>(`.tile[data-k="${k}"]`);
const toggle = () => q<HTMLButtonElement>(".toggle");
const panel = () => q<HTMLElement>("#p");
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
    win.NitA11y?.destroy();
    vi.restoreAllMocks();
});

describe("saved choices", () => {
    it("are applied to the page as soon as the script runs", () => {
        boot({ saved: { fontSize: 2, contrast: 1, letterSpacing: 3 } });
        expect(tokens()).toEqual(expect.arrayContaining(["fs", "contrast-1", "ls-3", "filter"]));
        expect(vars()).toContain("--nit-a11y-fs-k:1.25");
        expect(vars()).toContain("--nit-a11y-filter:contrast(1.3)");
        expect(toggle().className).toContain("changed");
    });

    it("ignore corrupted storage instead of breaking the page", () => {
        const api = boot({ saved: "{not json" });
        expect(tokens()).toEqual([]);
        expect(api.getState().fontSize).toBe(0);
        expect(toggle().className).not.toContain("changed");
    });

    it("drop out-of-range, non-integer and unknown values, keeping the valid ones", () => {
        const api = boot({ saved: { fontSize: 9, bold: "yes", contrast: 1.5, align: -1, links: 1, profile: "evil", x: 3 } });
        expect(tokens()).toEqual(["links"]);
        expect(api.getState()).toMatchObject({ fontSize: 0, bold: 0, contrast: 0, align: 0, links: 1, profile: "" });
        expect(api.getState()).not.toHaveProperty("x");
    });
});

describe("panel", () => {
    it("opens from its button, focuses the title, and Escape closes it back onto the button", () => {
        boot();
        expect(panel().hidden).toBe(true);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        toggle().click();
        expect(panel().hidden).toBe(false);
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(shadow().activeElement?.id).toBe("t");
        panel().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
        expect(panel().hidden).toBe(true);
        expect(shadow().activeElement).toBe(toggle());
    });

    it("closes on a click outside, unless 'keep open' is on", () => {
        boot();
        const outside = () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
        toggle().click();
        outside();
        expect(panel().hidden).toBe(true);

        toggle().click();
        q<HTMLInputElement>("[data-keep]").click();
        outside();
        expect(panel().hidden).toBe(false);
        expect(saved()).toMatchObject({ keepOpen: true });
    });

    it("opens from any page element marked data-nit-a11y-open", () => {
        boot();
        const link = document.createElement("a");
        link.href = "#";
        link.setAttribute("data-nit-a11y-open", "");
        document.body.appendChild(link);
        link.click();
        expect(panel().hidden).toBe(false);
    });
});

describe("options", () => {
    it("a multi-level tile cycles 1 → 2 → 3 → off, says its level, and is saved", () => {
        boot();
        const lh = tile("lineHeight");
        lh.click();
        lh.click();
        lh.click();
        expect(tokens()).toContain("lh-3");
        expect(lh.getAttribute("aria-pressed")).toBe("true");
        expect(lh.getAttribute("aria-label")).toBe("Line height: Large");
        expect(lh.querySelectorAll(".dots i.on")).toHaveLength(3);
        expect(saved()).toMatchObject({ lineHeight: 3 });

        lh.click();
        expect(tokens()).toEqual([]);
        expect(lh.getAttribute("aria-pressed")).toBe("false");
        expect(lh.getAttribute("aria-label")).toBe("Line height: Off");
        expect(localStorage.getItem(KEY)).toBeNull(); // nothing left to remember
    });

    it("text size stays within 90 %–140 % and its buttons stop at the ends", () => {
        const api = boot();
        const plus = q<HTMLButtonElement>('[data-fs="1"]');
        const minus = q<HTMLButtonElement>('[data-fs="-1"]');
        for (let i = 0; i < 5; i++) plus.click();
        expect(api.getState().fontSize).toBe(3);
        expect(plus.disabled).toBe(true);
        expect(q("[data-fsv]").textContent).toBe("140%");
        expect(vars()).toContain("--nit-a11y-fs-k:1.4");

        for (let i = 0; i < 6; i++) minus.click();
        expect(api.getState().fontSize).toBe(-1);
        expect(minus.disabled).toBe(true);
        expect(tokens()).toContain("fs");
        expect(vars()).toContain("--nit-a11y-fs-k:0.9");
    });

    it("filters combine into one value, and the colour-blind filter exists in the page", () => {
        const api = boot();
        api.set("saturation", 3);
        api.set("colorBlind", 2);
        expect(vars()).toContain("--nit-a11y-filter:grayscale(1) url(#nit-a11y-cb-2)");
        const matrix = document.querySelector("#nit-a11y-cb-2 feColorMatrix")!.getAttribute("values")!.split(" ");
        expect(matrix).toHaveLength(20);
        // Red-green correction keeps red and moves the lost difference into green and blue.
        expect(matrix.slice(0, 5).map(Number)).toEqual([1, 0, 0, 0, 0]);
        expect(matrix.slice(5, 10).map(Number)).not.toEqual([0, 1, 0, 0, 0]);

        api.set("saturation", 0);
        api.set("colorBlind", 0);
        expect(tokens()).not.toContain("filter");
        expect(vars()).toBe("");
    });

    it("dark contrast never filters the widget's host, so its fixed button stays on screen", () => {
        // A filter on the host makes it the containing block of the fixed button,
        // which then sat at the end of the page — and, saved, never came back.
        const api = boot({ saved: { contrast: 2 } });
        const host = document.getElementById("nit-a11y-host")!;
        const pageCss = document.getElementById("nit-a11y-css")!.textContent!;
        const darkRules = pageCss.split("}").filter((r) => r.includes('"contrast-2"]'));
        expect(darkRules.length).toBeGreaterThan(0);
        for (const r of darkRules) expect(r).not.toContain("nit-a11y-host");
        // The button and panel turn themselves back from inside the Shadow DOM.
        expect(host.hasAttribute("data-inv")).toBe(true);
        expect(q("style").textContent).toContain(":host([data-inv]) .toggle,:host([data-inv]) .panel{filter:invert(1)");

        api.set("contrast", 1);
        expect(host.hasAttribute("data-inv")).toBe(false);
        api.set("contrast", 2);
        expect(host.hasAttribute("data-inv")).toBe(true);
        api.reset();
        expect(host.hasAttribute("data-inv")).toBe(false);
    });

    it("on a phone the panel keeps a 12px margin on both sides, whichever corner the button is in", () => {
        boot({ dir: "rtl", lang: "ar" }); // button on the left: .left .panel{left:0} must not win
        const css = q("style").textContent!;
        expect(css).toMatch(/@media \(max-width:480px\)\{\.w \.panel\{[^}]*left:12px;right:12px/);
        expect(css.indexOf("@media (max-width:480px)")).toBeGreaterThan(css.indexOf(".left .panel{left:0}"));
    });

    it("a profile applies its preset; choosing it again clears it", () => {
        boot();
        const seizure = q<HTMLButtonElement>('.tile[data-p="seizure"]');
        seizure.click();
        expect(tokens()).toEqual(expect.arrayContaining(["motion", "sat-1", "video", "filter"]));
        expect(seizure.getAttribute("aria-pressed")).toBe("true");
        expect(tile("motion").getAttribute("aria-pressed")).toBe("true");

        seizure.click();
        expect(tokens()).toEqual([]);
        expect(seizure.getAttribute("aria-pressed")).toBe("false");
    });

    it("switching profiles replaces the previous one instead of stacking", () => {
        const api = boot();
        api.profile("lowVision");
        api.profile("dyslexia");
        expect(api.getState()).toMatchObject({ profile: "dyslexia", fontSize: 0, contrast: 0, font: 2, lineHeight: 2 });
    });

    it("reset clears every choice but keeps 'keep open'", () => {
        const api = boot({ saved: { bold: 1, images: 1, cursor: 2, keepOpen: true } });
        q<HTMLButtonElement>("[data-reset]").click();
        expect(tokens()).toEqual([]);
        expect(api.getState()).toMatchObject({ bold: 0, images: 0, cursor: 0, keepOpen: true });
        expect(saved()).toMatchObject({ bold: 0, keepOpen: true });
    });
});

describe("media", () => {
    it("mute silences current and later media, and un-mutes only what it muted", async () => {
        const api = boot();
        const a = document.body.appendChild(document.createElement("audio"));
        const v = document.body.appendChild(document.createElement("video"));
        v.muted = true; // the site's own muted background video
        api.set("mute", 1);
        expect(a.muted).toBe(true);
        const later = document.body.appendChild(document.createElement("audio"));
        await tick();
        expect(later.muted).toBe(true);

        api.set("mute", 0);
        expect(a.muted).toBe(false);
        expect(later.muted).toBe(false);
        expect(v.muted).toBe(true);
    });

    it("stop-autoplay pauses a video that starts without a user gesture, not one the user started", () => {
        const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
        const activation = { isActive: false };
        Object.defineProperty(navigator, "userActivation", { value: activation, configurable: true });
        const api = boot();
        const v = document.body.appendChild(document.createElement("video"));
        v.autoplay = true;
        api.set("video", 1);
        expect(v.autoplay).toBe(false);

        v.dispatchEvent(new Event("play"));
        expect(pause).toHaveBeenCalledTimes(1);
        activation.isActive = true;
        v.dispatchEvent(new Event("play"));
        expect(pause).toHaveBeenCalledTimes(1);

        api.set("video", 0);
        expect(v.autoplay).toBe(true);
        delete (navigator as { userActivation?: unknown }).userActivation;
    });
});

describe("language, placement and embedding", () => {
    it("speaks Arabic on an RTL page and sits in the end (left) corner, then follows a switch to English", async () => {
        boot({ lang: "ar", dir: "rtl" });
        expect(q("h2").textContent).toBe("أدوات الإتاحة");
        expect(q(".w").getAttribute("dir")).toBe("rtl");
        expect(q(".w").classList.contains("left")).toBe(true);

        document.documentElement.setAttribute("lang", "en");
        document.documentElement.setAttribute("dir", "ltr");
        await tick();
        expect(q("h2").textContent).toBe("Accessibility");
        expect(q(".w").classList.contains("right")).toBe(true);
    });

    it("script attributes set language, side, colour, offsets and the credit", () => {
        boot({ attrs: { lang: "ar", side: "start", color: "#123456", bottom: "90", credit: "off" } });
        const host = document.getElementById("nit-a11y-host")!;
        expect(q("h2").textContent).toBe("أدوات الإتاحة");
        expect(q(".w").classList.contains("left")).toBe(true); // start of an LTR page
        expect(host.style.getPropertyValue("--c")).toBe("#123456");
        expect(host.style.getPropertyValue("--g")).toBe("#123456"); // one colour → a flat button
        expect(host.style.getPropertyValue("--gh")).toBe("#123456");
        expect(host.style.getPropertyValue("--b")).toBe("90px");
        expect(q(".foot")).toBeNull();
    });

    it("the button is the N.I.T mark on the logo's gradient by default", () => {
        boot();
        const host = document.getElementById("nit-a11y-host")!;
        expect(host.style.getPropertyValue("--g")).toBe("linear-gradient(145deg,#0F1922,#1B564F,#2A9D82)");
        // header text stays readable: the gradient ends on the accent, not the light teal
        expect(host.style.getPropertyValue("--gh")).toBe("linear-gradient(120deg,#0F1922,#1F7361)");
        expect(host.style.getPropertyValue("--c")).toBe("#1F7361");
        const svg = toggle().querySelector("svg")!;
        expect(svg.getAttribute("aria-hidden")).toBe("true");
        expect(svg.querySelectorAll("circle")).toHaveLength(3); // the logo's circuit dots
        expect(toggle().getAttribute("aria-label")).toBeTruthy();
    });

    it("data-gradient sets the button's colours and ignores anything that is not a colour", () => {
        boot({ attrs: { gradient: "rgb(10, 20, 30), #abc ,navy", color: "#204060" } });
        let host = document.getElementById("nit-a11y-host")!;
        expect(host.style.getPropertyValue("--g")).toBe("linear-gradient(145deg,rgb(10, 20, 30),#abc,navy)");
        expect(host.style.getPropertyValue("--gh")).toBe("linear-gradient(120deg,rgb(10, 20, 30),#204060)");

        boot({ attrs: { gradient: "url(https://x.test/a.png),red;}*{color:red", color: "expression(1)" } });
        host = document.getElementById("nit-a11y-host")!;
        expect(host.style.getPropertyValue("--g")).toBe("linear-gradient(145deg,#0F1922,#1B564F,#2A9D82)");
        expect(host.style.getPropertyValue("--c")).toBe("#1F7361");
    });

    it("shows its button once the HTML is parsed, without waiting for a slow window load", () => {
        const ready = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
        boot({ saved: { bold: 1 } });
        expect(tokens()).toContain("bold"); // choices already on the page
        expect(document.getElementById("nit-a11y-host")).toBeNull();
        ready.mockReturnValue("interactive");
        document.dispatchEvent(new Event("DOMContentLoaded"));
        expect(document.getElementById("nit-a11y-host")?.isConnected).toBe(true);
    });

    it("loading the script twice keeps a single widget", () => {
        boot();
        (0, eval)(CODE);
        expect(document.querySelectorAll("#nit-a11y-host")).toHaveLength(1);
    });

    it("puts itself back when a framework re-render drops its nodes", async () => {
        boot({ saved: { bold: 1 } });
        document.getElementById("nit-a11y-host")!.remove();
        document.getElementById("nit-a11y-css")!.remove();
        await tick();
        expect(document.getElementById("nit-a11y-host")?.isConnected).toBe(true);
        expect(document.getElementById("nit-a11y-css")).not.toBeNull();
    });

    it("destroy() removes everything it added but keeps the saved choices", () => {
        const api = boot({ saved: { bold: 1, colorBlind: 1 } });
        api.destroy();
        expect(document.getElementById("nit-a11y-host")).toBeNull();
        expect(document.getElementById("nit-a11y-css")).toBeNull();
        expect(document.getElementById("nit-a11y-svg")).toBeNull();
        expect(tokens()).toEqual([]);
        expect(win.NitA11y).toBeUndefined();
        expect(saved()).toMatchObject({ bold: 1 });
    });
});

describe("data-beside: next to another floating button (Isharat on nitg-eg.com)", () => {
    // jsdom has no layout; the other button reports where a browser would draw it.
    function otherButton(rect: { left: number; bottom: number; size: number }) {
        const b = document.createElement("button");
        b.id = "isharat-widget-trigger-button";
        let r = rect;
        b.getBoundingClientRect = () =>
            ({ left: r.left, right: r.left + r.size, top: r.bottom - r.size, bottom: r.bottom, width: r.size, height: r.size }) as DOMRect;
        return { el: b, move(next: typeof rect) { r = next; b.setAttribute("style", `left:${next.left}px`); } };
    }
    const host = () => document.getElementById("nit-a11y-host")!;
    const css = (name: string) => host().style.getPropertyValue(name);
    const attrs = { beside: "#isharat-widget-trigger-button", side: "left", offset: "96" };

    it("stands to the right of a bottom-left button, on its row, never on top of it", () => {
        const H = window.innerHeight;
        const other = otherButton({ left: 20, bottom: H - 20, size: 36 });
        // The other widget is already there when ours mounts.
        boot({ attrs });
        document.body.appendChild(other.el);
        return tick().then(() => {
            expect(css("--x")).toBe("68px"); // 20 + 36 + 12 gap
            expect(css("--s")).toBe("44px"); // a 36 px button → ours at the 44 px touch minimum
            expect(css("--b")).toBe("16px"); // centred on the other button's row
            expect(q(".w").classList.contains("left")).toBe(true);
        });
    });

    it("waits at data-offset until the other button loads, then moves beside it", async () => {
        const H = window.innerHeight;
        boot({ attrs });
        expect(css("--x")).toBe("96px");
        expect(css("--s")).toBe("");
        document.body.appendChild(otherButton({ left: 20, bottom: H - 20, size: 64 }).el);
        await tick();
        expect(css("--x")).toBe("96px"); // 20 + 64 + 12
        expect(css("--s")).toBe("64px");
        expect(css("--b")).toBe("20px");
    });

    it("follows the other button when it is dragged, and goes to its left on the right half", async () => {
        const W = window.innerWidth, H = window.innerHeight;
        const other = otherButton({ left: 20, bottom: H - 20, size: 48 });
        boot({ attrs });
        document.body.appendChild(other.el);
        await tick();
        other.move({ left: W - 68, bottom: H - 100, size: 48 });
        await tick();
        expect(q(".w").classList.contains("right")).toBe(true);
        expect(css("--x")).toBe("80px"); // 68 from the right edge + 12 gap
        expect(css("--b")).toBe("100px");
    });

    it("goes back to its own corner when the other button is removed", async () => {
        const H = window.innerHeight;
        const other = otherButton({ left: 20, bottom: H - 20, size: 48 });
        boot({ attrs });
        document.body.appendChild(other.el);
        await tick();
        other.el.remove();
        await tick();
        expect(css("--x")).toBe("96px");
        expect(css("--b")).toBe("20px");
        expect(css("--s")).toBe("");
    });
});
