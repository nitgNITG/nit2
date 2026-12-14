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
const LIC_KEY = "nit_a11y_lic_v1";

type State = Record<string, number | boolean | string>;
type Api = {
    version: string;
    open(view?: string): void;
    close(): void;
    reset(): void;
    set(key: string, level: number): void;
    color(key: string, hex: string): void;
    profile(name: string): void;
    destroy(): void;
    getState(): State;
};
type Win = Window & { NitA11y?: Api };
const win = window as Win;

// What our licence server answers (GET /api/widgets/a11y/license). The default is "yes", and
// `boot` stores a fresh approval, so the widget starts at once as it does for a returning
// visitor; the licence tests further down choose the answer and the stored record themselves.
type Reply = { status: number; body: unknown } | "network";
const reply = (r: Reply) => (r === "network" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ status: r.status, json: async () => r.body }));
const OK: Reply = { status: 200, body: { ok: true, until: null, options: {} } };
const NO: Reply = { status: 403, body: { ok: false, reason: "expired" } };
const stubServer = (r: Reply = OK) => vi.stubGlobal("fetch", vi.fn(() => reply(r)));
const fresh = (extra: Record<string, unknown> = {}) => ({ ok: true, until: null, checkedAt: Date.now(), options: {}, ...extra });

function boot(opts: { lang?: string; dir?: string; attrs?: Record<string, string>; saved?: unknown; license?: unknown; server?: Reply } = {}): Api {
    win.NitA11y?.destroy();
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    document.documentElement.setAttribute("lang", opts.lang ?? "en");
    document.documentElement.setAttribute("dir", opts.dir ?? "ltr");
    localStorage.clear();
    if (opts.saved !== undefined) {
        localStorage.setItem(KEY, typeof opts.saved === "string" ? opts.saved : JSON.stringify(opts.saved));
    }
    const license = opts.license === undefined ? fresh() : opts.license;
    if (license !== null) localStorage.setItem(LIC_KEY, typeof license === "string" ? license : JSON.stringify(license));
    stubServer(opts.server);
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
    vi.unstubAllGlobals();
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
        const inv = /((?::host\(\[data-inv\]\) \.[a-z]+,?)+)\{filter:invert\(1\)/.exec(q("style").textContent!);
        expect(inv).not.toBeNull();
        for (const part of ["toggle", "panel", "mask", "ruler", "bubble", "skip", "vkb"]) {
            expect(inv![1]).toContain(`:host([data-inv]) .${part}`);
        }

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

    it("follows the other button when a parent moves it (a side drawer opening), after the click", async () => {
        const H = window.innerHeight;
        const other = otherButton({ left: 20, bottom: H - 20, size: 48 });
        boot({ attrs });
        document.body.appendChild(other.el);
        await tick();
        expect(css("--x")).toBe("80px"); // 20 + 48 + 12
        // London Academy: the drawer's class on #page moves the social button by CSS;
        // the button itself changes no attribute, so only the click tells us.
        const r = other.el.getBoundingClientRect;
        other.el.getBoundingClientRect = () => ({ ...r(), left: 305, right: 353 }) as DOMRect;
        await tick();
        expect(css("--x")).toBe("80px");
        document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        await new Promise((done) => setTimeout(done, 450));
        expect(css("--x")).toBe("365px"); // 305 + 48 + 12
    });

    it("looks again when a CSS transition ends", async () => {
        const H = window.innerHeight;
        const other = otherButton({ left: 20, bottom: H - 20, size: 48 });
        boot({ attrs });
        document.body.appendChild(other.el);
        await tick();
        const r = other.el.getBoundingClientRect;
        other.el.getBoundingClientRect = () => ({ ...r(), left: 120, right: 168 }) as DOMRect;
        document.body.dispatchEvent(new Event("transitionend", { bubbles: true }));
        await new Promise((done) => setTimeout(done, 450));
        expect(css("--x")).toBe("180px");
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

// ---------------------------------------------------------------------------
// The rest of the Isharat comparison: the real dyslexia font, the two missing
// profiles and every "medium" item (reading mask, magnifier, page structure,
// own colours, read aloud, keyboard navigation, on-screen keyboard, image
// descriptions). jsdom has no layout or speech; what a browser would report is
// passed in where it matters.
// ---------------------------------------------------------------------------
const key = (init: KeyboardEventInit) =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, composed: true, ...init }));
const move = (target: Element, x: number, y: number) =>
    target.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, composed: true, clientX: x, clientY: y }));
const bubble = () => q<HTMLElement>(".bubble");
const page = (html: string) => {
    const main = document.createElement("div");
    main.innerHTML = html;
    document.body.insertBefore(main, document.body.firstChild);
    return main;
};

describe("the dyslexia font is shipped with the widget", () => {
    const dir = path.resolve(__dirname, "../public/widgets/fonts");

    it("has OpenDyslexic regular + bold as real WOFF2 files, with their OFL licence", () => {
        for (const f of ["OpenDyslexic-Regular.woff2", "OpenDyslexic-Bold.woff2"]) {
            const buf = readFileSync(path.join(dir, f));
            expect(buf.subarray(0, 4).toString("latin1")).toBe("wOF2");
            expect(buf.length).toBeGreaterThan(50_000);
        }
        expect(readFileSync(path.join(dir, "OFL.txt"), "utf8")).toContain("SIL Open Font License");
    });

    it("loads it from next to the script, and the site serves it to other origins (CORS)", async () => {
        boot();
        const css = document.getElementById("nit-a11y-css")!.textContent!;
        expect(css).toContain('src:url("https://nitg-eg.com/widgets/fonts/OpenDyslexic-Regular.woff2")');
        expect(css).toContain('src:url("https://nitg-eg.com/widgets/fonts/OpenDyslexic-Bold.woff2")');
        const config = (await import("../next.config.mjs")).default as { headers(): Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
        const rule = (await config.headers()).find((r) => r.source === "/widgets/fonts/:file*");
        expect(rule?.headers).toContainEqual({ key: "Access-Control-Allow-Origin", value: "*" });
    });
});

describe("profiles for ADHD and motor impairment", () => {
    it("ADHD = reading mask + no motion; motor = keyboard navigation + big cursor", () => {
        const api = boot();
        q<HTMLButtonElement>('.tile[data-p="adhd"]').click();
        expect(api.getState()).toMatchObject({ profile: "adhd", mask: 1, motion: 1, keyboard: 0 });
        expect(q(".mask.top").hidden).toBe(false);
        q<HTMLButtonElement>('.tile[data-p="motor"]').click();
        expect(api.getState()).toMatchObject({ profile: "motor", keyboard: 1, cursor: 1, mask: 0, motion: 0 });
        expect(tokens()).toEqual(expect.arrayContaining(["kbd", "cursor-1"]));
        expect(q(".mask.top").hidden).toBe(true);
    });
});

describe("reading mask and ruler", () => {
    it("the mask leaves a 120px band around the pointer; the ruler sits under its line; off hides both", () => {
        const api = boot();
        const p = page("<p>line</p>").firstElementChild!;
        api.set("mask", 1);
        expect(q(".mask.top").hidden).toBe(false);
        expect(q(".ruler").hidden).toBe(true);
        move(p, 10, 300);
        expect(q(".mask.top").style.height).toBe("240px");
        expect(q(".mask.bot").style.height).toBe(`${window.innerHeight - 360}px`);

        api.set("mask", 2);
        expect(q(".mask.top").hidden).toBe(true);
        expect(q(".ruler").hidden).toBe(false);
        move(p, 10, 200);
        expect(q(".ruler").style.top).toBe("214px");

        api.set("mask", 0);
        expect(q(".ruler").hidden).toBe(true);
        expect(q(".mask.bot").hidden).toBe(true);
    });

    it("follows keyboard focus too", () => {
        const api = boot();
        const b = page("<button>go</button>").firstElementChild as HTMLButtonElement;
        b.getBoundingClientRect = () => ({ top: 500, height: 40, width: 80, left: 0, right: 80, bottom: 540 }) as DOMRect;
        api.set("mask", 1);
        b.focus();
        expect(q(".mask.top").style.height).toBe("460px"); // centre 520 − 60
    });
});

describe("text magnifier and image descriptions", () => {
    it("shows the line under the pointer, large, and nothing over empty space or the widget", () => {
        const api = boot();
        const wrap = page('<p id="x">Hello <b>big</b> world</p><div id="empty"><span></span></div>');
        api.set("magnify", 1);
        move(wrap.querySelector("b")!, 50, 60);
        expect(bubble().hidden).toBe(false);
        expect(bubble().textContent).toBe("Hello big world");
        expect(bubble().className).toContain("mag");
        expect(bubble().style.top).toBe("84px");

        move(wrap.querySelector("#empty span")!, 50, 60);
        expect(bubble().hidden).toBe(true);
        move(wrap.querySelector("b")!, 50, 60);
        move(document.getElementById("nit-a11y-host")!, 50, 60);
        expect(bubble().hidden).toBe(true);

        api.set("magnify", 0);
        move(wrap.querySelector("b")!, 50, 60);
        expect(bubble().hidden).toBe(true);
    });

    it("says what an image is: its alt, 'decorative' for alt=\"\", 'no description' when alt is missing", () => {
        const api = boot({ lang: "ar", dir: "rtl" });
        const wrap = page('<img id="a" alt="فريق العمل"><img id="b" alt=""><img id="c"><span role="img" aria-label="نجمة">★</span>');
        api.set("altText", 1);
        move(wrap.querySelector("#a")!, 10, 10);
        expect(bubble().textContent).toBe("فريق العمل");
        expect(bubble().className).toContain("alt");
        expect(bubble().dir).toBe("rtl");
        move(wrap.querySelector("#b")!, 10, 10);
        expect(bubble().textContent).toBe("صورة زخرفية بدون وصف");
        move(wrap.querySelector("#c")!, 10, 10);
        expect(bubble().textContent).toBe("صورة بدون وصف");
        move(wrap.querySelector("[role=img]")!, 10, 10);
        expect(bubble().textContent).toBe("نجمة");
    });
});

describe("read aloud (Web Speech)", () => {
    type Utter = { text: string; lang: string; rate: number; voice: unknown; onend?: () => void };
    function speechStub() {
        const spoken: Utter[] = [];
        const synth = {
            speak: vi.fn((u: Utter) => spoken.push(u)),
            cancel: vi.fn(),
            getVoices: () => [
                { lang: "en-US", name: "Samantha", localService: true },
                { lang: "ar-SA", name: "Online", localService: false },
                { lang: "ar-EG", name: "Tarik", localService: true },
            ],
        };
        class SpeechSynthesisUtterance { lang = ""; rate = 1; voice: unknown = null; constructor(public text: string) {} }
        Object.assign(window, { speechSynthesis: synth, SpeechSynthesisUtterance });
        return { synth, spoken };
    }
    afterEach(() => {
        delete (window as { speechSynthesis?: unknown }).speechSynthesis;
        delete (window as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    });

    it("has no tile where the browser cannot speak", () => {
        boot();
        expect(tile("speech")).toBeNull();
    });

    it("reads the clicked paragraph with an Arabic voice, marks it while reading, and Esc stops", () => {
        const { synth, spoken } = speechStub();
        const api = boot({ lang: "ar", dir: "rtl" });
        const p = page("<p>مرحباً <b>بكم</b> في الموقع</p>").firstElementChild as HTMLElement;
        api.set("speech", 1);
        expect(q("[data-speech-hint]").hidden).toBe(false);
        p.querySelector("b")!.click();
        expect(spoken.at(-1)).toMatchObject({ text: "مرحباً بكم في الموقع", lang: "ar-SA", rate: 1 });
        expect((spoken.at(-1)!.voice as { name: string }).name).toBe("Tarik"); // on-device voice first
        expect(p.hasAttribute("data-nit-a11y-reading")).toBe(true);
        spoken.at(-1)!.onend!();
        expect(p.hasAttribute("data-nit-a11y-reading")).toBe(false);

        api.set("speech", 2);
        p.click();
        expect(spoken.at(-1)!.rate).toBe(0.7);
        synth.cancel.mockClear();
        key({ key: "Escape" });
        expect(synth.cancel).toHaveBeenCalled();
        expect(p.hasAttribute("data-nit-a11y-reading")).toBe(false);
    });

    it("reads a selection instead of the whole paragraph, an image's description, and stops when turned off", async () => {
        const { synth, spoken } = speechStub();
        const api = boot();
        const wrap = page('<p id="p">One two three four</p><img id="i" alt="Our office">');
        api.set("speech", 1);
        const range = document.createRange();
        range.setStart(wrap.querySelector("#p")!.firstChild!, 4);
        range.setEnd(wrap.querySelector("#p")!.firstChild!, 13);
        getSelection()!.removeAllRanges();
        getSelection()!.addRange(range);
        wrap.querySelector("#p")!.dispatchEvent(new Event("pointerup", { bubbles: true }));
        (wrap.querySelector("#p") as HTMLElement).click();
        await tick();
        expect(spoken.map((u) => u.text)).toEqual(["two three"]);
        getSelection()!.removeAllRanges();

        await new Promise((r) => setTimeout(r, 520));
        (wrap.querySelector("#i") as HTMLElement).click();
        expect(spoken.at(-1)).toMatchObject({ text: "Our office", lang: "en-US" });
        synth.cancel.mockClear();
        api.set("speech", 0);
        expect(synth.cancel).toHaveBeenCalled();
    });

    it("never cancels speech the site started itself", () => {
        const { synth } = speechStub();
        const api = boot();
        api.set("bold", 1);
        api.set("speech", 1);
        api.set("speech", 0);
        expect(synth.cancel).not.toHaveBeenCalled();
    });
});

describe("keyboard navigation", () => {
    const html = '<header><a href="/">Home</a></header><nav aria-label="Main menu"><a href="/a">A</a></nav>' +
        '<main><h1>Title</h1><p>text</p><h2 id="h2">Part</h2><h3 id="h3">Sub</h3></main><footer>f</footer>';

    it("does nothing until it is on; then a strong focus ring and the shortcut list", () => {
        const api = boot();
        page(html);
        key({ key: "m", code: "KeyM", altKey: true });
        expect(document.activeElement).toBe(document.body);
        api.set("keyboard", 1);
        expect(tokens()).toContain("kbd");
        expect(document.getElementById("nit-a11y-css")!.textContent).toContain('[data-nit-a11y~="kbd"] :focus{outline:3px solid #ffbf47');
        expect(q("[data-kbd-hint]").hidden).toBe(false);
    });

    it("Tab at the top of the page shows the skip links; 'skip to content' lands in <main>", () => {
        const api = boot();
        const wrap = page(html);
        api.set("keyboard", 1);
        const ev = new KeyboardEvent("keydown", { key: "Tab", code: "Tab", bubbles: true, cancelable: true });
        document.body.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(q(".skip").hidden).toBe(false);
        expect(shadow().activeElement).toBe(q('[data-go="main"]'));
        q<HTMLButtonElement>('[data-go="main"]').click();
        const main = wrap.querySelector("main")!;
        expect(document.activeElement).toBe(main);
        expect(main.getAttribute("tabindex")).toBe("-1");
        expect(q(".skip").hidden).toBe(true);
        (wrap.querySelector("a") as HTMLElement).focus(); // leaving it puts the page back as it was
        expect(main.hasAttribute("tabindex")).toBe(false);
    });

    it("Alt+H / Alt+Shift+H walk the headings, Alt+S opens the structure, Alt+A the panel", () => {
        const api = boot();
        const wrap = page(html);
        api.set("keyboard", 1);
        key({ key: "h", code: "KeyH", altKey: true });
        expect(document.activeElement?.textContent).toBe("Title");
        key({ key: "h", code: "KeyH", altKey: true });
        expect(document.activeElement).toBe(wrap.querySelector("#h2"));
        key({ key: "H", code: "KeyH", altKey: true, shiftKey: true });
        expect(document.activeElement?.textContent).toBe("Title");
        key({ key: "H", code: "KeyH", altKey: true, shiftKey: true }); // wraps to the last
        expect(document.activeElement).toBe(wrap.querySelector("#h3"));

        key({ key: "s", code: "KeyS", altKey: true });
        expect(panel().hidden).toBe(false);
        expect(q("[data-structure]").hidden).toBe(false);
        key({ key: "a", code: "KeyA", altKey: true });
        expect(panel().hidden).toBe(true);
        key({ key: "a", code: "KeyA", altKey: true });
        expect(panel().hidden).toBe(false);
        expect(q("[data-structure]").hidden).toBe(true); // the main view again
    });
});

describe("keyboard navigation from a container", () => {
    it("Alt+H after Alt+M goes to the first heading inside <main>, not past it", () => {
        const api = boot();
        const wrap = page('<header><h1 id="top">Site</h1></header><main><h2 id="in">Inside</h2></main>');
        api.set("keyboard", 1);
        key({ key: "m", code: "KeyM", altKey: true });
        expect(document.activeElement).toBe(wrap.querySelector("main"));
        key({ key: "h", code: "KeyH", altKey: true });
        expect(document.activeElement).toBe(wrap.querySelector("#in"));
    });
});

describe("page structure", () => {
    const items = () => Array.from(shadow().querySelectorAll("[data-list] button")).map((b) => b.textContent);

    it("lists headings by level, landmarks by role, and each link once — only what is shown", () => {
        boot({ lang: "ar", dir: "rtl" });
        page('<header><a href="/">الرئيسية</a></header><nav aria-label="القائمة"><a href="/a">خدماتنا</a><a href="/a">خدماتنا</a></nav>' +
            '<main><h1>عنوان</h1><article><header>ليس معلماً</header><h2>قسم</h2></article>' +
            '<div hidden><h2>مخفي</h2><a href="/x">مخفي</a></div><a href="https://other.example/p" aria-label="شريك"></a></main>' +
            '<footer><a href="/c"><img alt="تواصل"></a></footer>');
        q<HTMLButtonElement>('[data-view="structure"]').click();
        expect(q(".body").hidden).toBe(true);
        expect(q('[data-tab="headings"]').getAttribute("aria-selected")).toBe("true");
        expect(items()).toEqual(["عنوانH1", "قسمH2"]);
        expect(shadow().activeElement?.id).toBe("st");

        q<HTMLButtonElement>('[data-tab="landmarks"]').click();
        expect(items()).toEqual(["رأس الصفحة", "قائمة تنقّل: القائمة", "المحتوى الرئيسي", "تذييل الصفحة"]);

        q<HTMLButtonElement>('[data-tab="links"]').click();
        expect(items()).toEqual(["الرئيسية", "خدماتنا", "شريكother.example", "تواصل"]);

        q<HTMLButtonElement>("[data-back]").click();
        expect(q(".body").hidden).toBe(false);
    });

    it("choosing an item closes the panel and moves focus there", () => {
        boot();
        const wrap = page("<main><h1>Top</h1><h2>Prices</h2></main>");
        toggle().click();
        q<HTMLButtonElement>('[data-view="structure"]').click();
        shadow().querySelectorAll<HTMLButtonElement>("[data-list] button")[1].click();
        expect(panel().hidden).toBe(true);
        expect(document.activeElement).toBe(wrap.querySelector("h2"));
    });

    it("says so when there is nothing to list", () => {
        boot();
        q<HTMLButtonElement>('[data-view="structure"]').click();
        expect(q(".list .empty").textContent).toBe("Nothing here");
    });
});

describe("own colours for text, headings and background", () => {
    it("a swatch sets the colour (a CSS variable, saved); choosing it again or × clears it", () => {
        const api = boot();
        const blue = q<HTMLButtonElement>('[data-col="textColor"][data-hex="#0b3d91"]');
        blue.click();
        expect(tokens()).toContain("tc");
        expect(vars()).toContain("--nit-a11y-tc:#0b3d91");
        expect(blue.getAttribute("aria-pressed")).toBe("true");
        expect(saved()).toMatchObject({ textColor: "#0b3d91" });
        expect(toggle().className).toContain("changed");
        blue.click();
        expect(tokens()).not.toContain("tc");

        q<HTMLButtonElement>('[data-col="bgColor"][data-hex="#fdf6e3"]').click();
        q<HTMLButtonElement>('[data-col="headColor"][data-hex="#8b1a1a"]').click();
        expect(tokens()).toEqual(expect.arrayContaining(["bc", "hc"]));
        q<HTMLButtonElement>('[data-col-off="bgColor"]').click();
        expect(api.getState()).toMatchObject({ bgColor: "", headColor: "#8b1a1a" });
        api.reset();
        expect(api.getState().headColor).toBe("");
    });

    it("takes any colour from the picker, but only #rrggbb ever reaches the page's CSS", () => {
        const api = boot({ saved: { textColor: "red;}body{display:none", bgColor: "#FFEEDD" } });
        expect(api.getState()).toMatchObject({ textColor: "", bgColor: "#ffeedd" });
        const input = q<HTMLInputElement>('[data-col-in="headColor"]');
        input.value = "#123456";
        input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        expect(vars()).toContain("--nit-a11y-hc:#123456");
        api.color("textColor", "url(x)");
        api.color("nope", "#000000");
        expect(api.getState()).toMatchObject({ textColor: "" });
        expect(api.getState()).not.toHaveProperty("nope");
    });

    it("heading colour wins over text colour on headings (more specific, later rule)", () => {
        boot();
        const css = document.getElementById("nit-a11y-css")!.textContent!;
        const tc = css.indexOf('[data-nit-a11y~="tc"] body *:not([id=nit-a11y-host])');
        const hc = css.indexOf('[data-nit-a11y~="hc"] body :is(h1,h2,h3,h4,h5,h6,[role=heading]):not([id=nit-a11y-host])');
        expect(tc).toBeGreaterThan(-1);
        expect(hc).toBeGreaterThan(tc);
    });
});

describe("on-screen keyboard", () => {
    const vkb = () => q<HTMLElement>(".vkb");
    const press = (ch: string) => q<HTMLButtonElement>(`.vkb [data-vk="${ch}"]`).click();
    const cmd = (c: string) => q<HTMLButtonElement>(`.vkb [data-vk-cmd="${c}"]`).click();

    it("appears on a text field in the page's language and types into it the way a framework notices", () => {
        const api = boot({ lang: "ar", dir: "rtl" });
        const input = page('<input id="name">').firstElementChild as HTMLInputElement;
        // React keeps its own copy of value behind an instance setter; typing must go
        // round it (prototype setter + input event) or onChange never fires.
        const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
        const tracked = vi.fn();
        Object.defineProperty(input, "value", { configurable: true, get() { return proto.get!.call(this); }, set(v) { tracked(v); proto.set!.call(this, v); } });
        const onInput = vi.fn();
        input.addEventListener("input", onInput);
        api.set("vkb", 1);
        expect(vkb().hidden).toBe(true);
        input.focus();
        expect(vkb().hidden).toBe(false);
        press("ب");
        press("ا");
        cmd("space");
        press("ب");
        expect(input.value).toBe("با ب");
        expect(onInput).toHaveBeenCalledTimes(4);
        expect(tracked).not.toHaveBeenCalled();
        cmd("back");
        expect(input.value).toBe("با ");
        expect(document.activeElement).toBe(input);
    });

    it("types at the caret, Shift is one key, the language switches, Enter submits", () => {
        const api = boot();
        const form = page('<form><input id="q" value="ac"></form>').firstElementChild as HTMLFormElement;
        const input = form.querySelector("input")!;
        const submit = vi.fn((e: Event) => e.preventDefault());
        form.addEventListener("submit", submit);
        api.set("vkb", 1);
        input.focus();
        input.setSelectionRange(1, 1);
        press("b");
        expect(input.value).toBe("abc");
        cmd("shift");
        press("D");
        press("e");
        expect(input.value).toBe("abDec");
        cmd("lang");
        expect(q('.vkb [data-vk="ض"]')).not.toBeNull();
        cmd("enter");
        expect(submit).toHaveBeenCalledTimes(1);
    });

    it("keeps the focus in the field, adds a new line in a textarea, and hides off text fields or on ×", () => {
        const api = boot();
        const wrap = page('<textarea id="t"></textarea><button id="b">x</button><div contenteditable="true" id="ce"></div>');
        api.set("vkb", 1);
        const ta = wrap.querySelector("textarea")!;
        ta.focus();
        const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true, composed: true });
        q('.vkb [data-vk="a"]').dispatchEvent(down);
        expect(down.defaultPrevented).toBe(true);
        press("a");
        cmd("enter");
        press("b");
        expect(ta.value).toBe("a\nb");

        (wrap.querySelector("#b") as HTMLElement).focus();
        expect(vkb().hidden).toBe(true);
        const ce = wrap.querySelector("#ce") as HTMLElement;
        ce.focus();
        ce.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); // jsdom: contenteditable is not focusable
        expect(vkb().hidden).toBe(false);
        press("h");
        expect(ce.textContent).toBe("h");
        cmd("hide");
        expect(vkb().hidden).toBe(true);
        api.set("vkb", 0);
        ta.focus();
        expect(vkb().hidden).toBe(true);
    });
});

describe("clean-up of the new tools", () => {
    it("destroy() stops reading and gives back any tabindex it added", () => {
        const api = boot();
        const wrap = page("<main><h1>x</h1></main>");
        api.set("keyboard", 1);
        key({ key: "m", code: "KeyM", altKey: true });
        expect(wrap.querySelector("main")!.getAttribute("tabindex")).toBe("-1");
        api.destroy();
        expect(wrap.querySelector("main")!.hasAttribute("tabindex")).toBe(false);
        expect(document.querySelector("[data-nit-a11y-tabindex]")).toBeNull();
    });
});

describe("own colours: readable text on a chosen background", () => {
    it("a background alone gives the text black or white, whichever contrasts more; a chosen text colour wins", () => {
        const api = boot();
        api.color("bgColor", "#fdf6e3");
        expect(tokens()).toEqual(expect.arrayContaining(["bc", "tc"]));
        expect(vars()).toContain("--nit-a11y-tc:#000000");
        expect(api.getState().textColor).toBe(""); // derived, not saved as a choice
        api.color("bgColor", "#0b3d91");
        expect(vars()).toContain("--nit-a11y-tc:#ffffff");
        api.color("textColor", "#fff3b0");
        expect(vars()).toContain("--nit-a11y-tc:#fff3b0");
        api.color("bgColor", "");
        expect(vars()).toContain("--nit-a11y-tc:#fff3b0");
        api.color("textColor", "");
        expect(tokens()).not.toContain("tc");
    });
});

describe("on-screen keyboard placement", () => {
    it("scrolls a field that would sit under the keyboard up above it", () => {
        const api = boot();
        const input = page("<input>").firstElementChild as HTMLInputElement;
        input.getBoundingClientRect = () => ({ top: 700, bottom: 740, left: 0, right: 100, width: 100, height: 40 }) as DOMRect;
        const scroll = vi.fn();
        window.scrollBy = scroll as unknown as typeof window.scrollBy;
        api.set("vkb", 1);
        q(".vkb").getBoundingClientRect = () => ({ top: 500, bottom: 760, left: 0, right: 800, width: 800, height: 260 }) as DOMRect;
        input.focus();
        expect(scroll).toHaveBeenCalledWith(0, 256); // 740 − 500 + 16
    });
});

// ---------------------------------------------------------------------------
// Licence: the widget runs only where our server says so (docs/A11Y_WIDGET_SAAS.md).
describe("licence", () => {
    const host = () => document.getElementById("nit-a11y-host");
    const stored = () => JSON.parse(localStorage.getItem(LIC_KEY) ?? "null");
    const fetchMock = () => (globalThis.fetch as unknown as ReturnType<typeof vi.fn>);
    const HOUR = 3_600_000;
    const SAVED = { fontSize: 2, contrast: 1 };

    it("shows nothing on a site we have not approved, and applies no saved choices", async () => {
        boot({ license: null, server: NO, saved: SAVED });
        await vi.waitFor(() => expect(fetchMock()).toHaveBeenCalled());
        await tick();
        expect(host()).toBeNull();
        expect(win.NitA11y).toBeUndefined();
        expect(tokens()).toEqual([]);
        expect(document.getElementById("nit-a11y-css")).toBeNull();
        expect(stored()).toBeNull();
    });

    it("waits for the server on a first visit, then shows and remembers the approval", async () => {
        boot({ license: null, saved: SAVED });
        expect(host()).toBeNull(); // not before the answer
        await vi.waitFor(() => expect(host()).not.toBeNull());
        expect(tokens()).toEqual(expect.arrayContaining(["fs", "contrast-1"]));
        expect(stored()).toMatchObject({ ok: true, until: null });
        expect(typeof stored().checkedAt).toBe("number");
    });

    it("asks the server it was loaded from, with no cookies", async () => {
        boot({ license: null });
        await vi.waitFor(() => expect(host()).not.toBeNull());
        const [url, init] = fetchMock().mock.calls[0];
        expect(url).toBe("https://nitg-eg.com/api/widgets/a11y/license");
        expect(init).toMatchObject({ credentials: "omit", cache: "no-store" });
    });

    it("starts at once, with the saved choices, on an approval less than an hour old (no flash)", () => {
        boot({ license: fresh({ checkedAt: Date.now() - 50 * 60_000 }), saved: SAVED });
        expect(host()).not.toBeNull();
        expect(tokens()).toEqual(expect.arrayContaining(["fs", "contrast-1"]));
    });

    it("still confirms with the server in the background, and renews the stored approval", async () => {
        const old = Date.now() - 30 * 60_000;
        boot({ license: fresh({ checkedAt: old }) });
        await vi.waitFor(() => expect(stored().checkedAt).toBeGreaterThan(old));
        expect(fetchMock()).toHaveBeenCalledTimes(1);
    });

    it("takes the widget off the page when the server refuses after it was shown", async () => {
        boot({ saved: SAVED, server: NO });
        expect(host()).not.toBeNull(); // shown at first, from the stored approval
        await vi.waitFor(() => expect(host()).toBeNull());
        expect(win.NitA11y).toBeUndefined();
        expect(tokens()).toEqual([]);
        expect(document.documentElement.hasAttribute("data-nit-a11y")).toBe(false);
        expect(document.getElementById("nit-a11y-css")).toBeNull();
        expect(document.getElementById("nit-a11y-vars")).toBeNull();
        expect(stored()).toBeNull();
        expect(saved()).toMatchObject(SAVED); // the visitor's own choices are kept, for if it comes back
    });

    it("asks first when the stored approval is over an hour old", async () => {
        boot({ license: fresh({ checkedAt: Date.now() - 2 * HOUR }), server: NO });
        await tick();
        expect(host()).toBeNull();
        await vi.waitFor(() => expect(fetchMock()).toHaveBeenCalled());
        expect(stored()).toBeNull();
    });

    describe("when our server cannot be reached", () => {
        it.each([
            ["a network error", "network" as Reply],
            ["a 503", { status: 503, body: { ok: false, reason: "error" } } as Reply],
            ["a 500 page that is not JSON", { status: 500, body: "<html>" } as Reply],
            ["an unexpected 200", { status: 200, body: { hello: "world" } } as Reply],
        ])("keeps a customer who was approved 3 hours ago running (%s)", async (_n, server) => {
            boot({ license: fresh({ checkedAt: Date.now() - 3 * HOUR }), server });
            await vi.waitFor(() => expect(host()).not.toBeNull());
        });

        it("does not start for someone approved over 24 hours ago", async () => {
            boot({ license: fresh({ checkedAt: Date.now() - 25 * HOUR }), server: "network" });
            await vi.waitFor(() => expect(fetchMock()).toHaveBeenCalled());
            await tick();
            await tick();
            expect(host()).toBeNull();
        });

        it("does not start past the approval's end date", async () => {
            boot({ license: fresh({ checkedAt: Date.now() - 3 * HOUR, until: new Date(Date.now() - 1000).toISOString() }), server: "network" });
            await vi.waitFor(() => expect(fetchMock()).toHaveBeenCalled());
            await tick();
            await tick();
            expect(host()).toBeNull();
        });

        it("does not start with no approval stored at all", async () => {
            boot({ license: null, server: "network" });
            await vi.waitFor(() => expect(fetchMock()).toHaveBeenCalled());
            await tick();
            await tick();
            expect(host()).toBeNull();
        });

        it("a refusal is not 'unreachable': a stored approval does not save the site", async () => {
            boot({ license: fresh({ checkedAt: Date.now() - 3 * HOUR }), server: NO });
            await tick();
            await tick();
            expect(host()).toBeNull();
            expect(stored()).toBeNull();
        });
    });

    it("an approval stored for a term that has ended is not used, even when fresh", async () => {
        boot({ license: fresh({ until: new Date(Date.now() - 1000).toISOString() }), server: NO });
        expect(host()).toBeNull();
    });

    it.each([
        ["not JSON", "{nope"],
        ["a refusal", { ok: false, checkedAt: Date.now() }],
        ["no check time", { ok: true }],
        ["null", "null"],
    ])("an unusable stored record (%s) is not trusted: it waits for the server", async (_n, bad) => {
        boot({ license: bad });
        expect(host()).toBeNull(); // a trusted record would have started it already
        await vi.waitFor(() => expect(host()).not.toBeNull()); // the server's yes does
    });

    describe("options from the server", () => {
        const accent = () => document.getElementById("nit-a11y-host")!.style.getPropertyValue("--c");

        it("are the defaults for the tag's data-* attributes", async () => {
            boot({ license: null, server: { status: 200, body: { ok: true, until: null, options: { color: "#112233" } } } });
            await vi.waitFor(() => expect(host()).not.toBeNull());
            expect(accent()).toBe("#112233");
        });

        it("lose to the same attribute on the tag", async () => {
            boot({ license: null, attrs: { color: "#445566" }, server: { status: 200, body: { ok: true, until: null, options: { color: "#112233" } } } });
            await vi.waitFor(() => expect(host()).not.toBeNull());
            expect(accent()).toBe("#445566");
        });

        it("are remembered for the next visit's instant start", async () => {
            boot({ license: fresh({ options: { color: "#778899" } }) });
            expect(accent()).toBe("#778899");
        });

        it("ignore values that are not text", async () => {
            boot({ license: null, server: { status: 200, body: { ok: true, until: null, options: { color: 5, side: { a: 1 } } } } });
            await vi.waitFor(() => expect(host()).not.toBeNull());
            expect(stored().options).toEqual({});
        });
    });

    it("keeps the end date it was given", async () => {
        const until = new Date(Date.now() + 5 * 86_400_000).toISOString();
        boot({ license: null, server: { status: 200, body: { ok: true, until, options: {} } } });
        await vi.waitFor(() => expect(stored()?.until).toBe(until));
    });
});
