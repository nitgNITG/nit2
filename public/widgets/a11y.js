/*!
 * N.I.T accessibility widget (nit-a11y) — https://www.nitg-eg.com/widgets/a11y.js
 *
 * One line on any site:
 *   <script src="https://www.nitg-eg.com/widgets/a11y.js" defer></script>
 * (In <head> without `defer` the saved choices are applied before first paint.)
 *
 * Optional attributes on that <script> tag:
 *   data-lang="ar|en|auto"           labels; auto follows <html lang> (default auto)
 *   data-side="start|end|left|right" corner for the button (default end)
 *   data-bottom="20" data-offset="20" distance from the bottom / side, px
 *   data-color="#1F7361"              accent colour of the panel; alone, also the
 *                                     button's (one flat colour instead of the gradient)
 *   data-gradient="#0F1922,#2A9D82"   the button's gradient, 2+ colours (default: the
 *                                     N.I.T logo's, dark navy to teal)
 *   data-credit="off"                 hide the small "N.I.T" credit
 *   data-beside="#some-button"        sit next to that element (another floating
 *                                     button, e.g. Isharat's) instead of on top of it;
 *                                     follows it when it moves, resizes or appears late
 *   data-gap="12"                     space between the two, px
 * Any element with [data-nit-a11y-open] opens the panel (e.g. a footer link).
 *
 * Licence: the widget only runs on sites we have added in the dashboard, between their
 * start and end dates. It asks GET /api/widgets/a11y/license on the server it was
 * loaded from (the site is recognised by the page's Origin, nothing is put in the tag)
 * and keeps the answer in localStorage ("nit_a11y_lic_v1"): up to an hour it is used
 * without waiting; if our server cannot be reached, a stored approval is used for up
 * to 24 hours, never past its end date. A refusal removes the widget completely.
 *
 *
 * How it works: every choice is a token in <html data-nit-a11y="…">, styled by
 * one injected stylesheet; filters, colours and the text-size factor are CSS
 * variables. Choices are kept in localStorage ("nit_a11y_v1") for that site. The
 * panel and the reading tools (mask, magnifier, on-screen keyboard…) live in a
 * Shadow DOM so the site's CSS cannot reach them, and nothing the site's framework
 * owns (class, style) is written. Docs: docs/A11Y_WIDGET.md.
 */
(function (window, document) {
    "use strict";
    if (window.NitA11y && window.NitA11y.version) return; // loaded twice
    if (window.__nitA11yBoot) return; // loaded twice, first copy still waiting for its licence

    var VERSION = "1.2.0";
    var KEY = "nit_a11y_v1";
    var ATTR = "data-nit-a11y";
    var root = document.documentElement;
    var offs = []; // undo functions for every listener / observer, run by destroy()
    function on(target, type, fn, capture) {
        target.addEventListener(type, fn, capture);
        offs.push(function () { target.removeEventListener(type, fn, capture); });
    }
    function watch(target, opts, fn) {
        if (!window.MutationObserver || !target) return null;
        var mo = new MutationObserver(fn);
        mo.observe(target, opts);
        offs.push(function () { mo.disconnect(); });
        return mo;
    }

    var script = document.currentScript || (function () {
        var s = document.querySelectorAll('script[src*="a11y"]');
        return s.length ? s[s.length - 1] : null;
    })();
    // Settings the site's licence row carries (data-* names, see license()). The tag's own
    // data-* attribute always wins, so a site can still override what we set from the dashboard.
    var serverOpts = {};
    function opt(name, dflt) {
        var v = script && script.getAttribute("data-" + name);
        if (v == null || v === "") v = serverOpts[name];
        return v == null || v === "" ? dflt : String(v);
    }
    // data-color / data-gradient → accent (--c), button background (--g) and panel
    // header (--gh). Only plain colour values are accepted; anything else falls back.
    var COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|(rgb|hsl)a?\([\d.,%\s/]+\))$/i;
    var GRADIENT = ["#0F1922", "#1B564F", "#2A9D82"]; // the logo's tiles, brightened at the end
    function colors() {
        var c = opt("color", ""), g = opt("gradient", "");
        var stops = (g.match(/(?:[^,(]|\([^)]*\))+/g) || []).map(function (x) { return x.trim(); })
            .filter(function (x) { return COLOR_RE.test(x); });
        c = COLOR_RE.test(c) ? c : "";
        if (stops.length < 2) stops = c ? [c] : GRADIENT;
        var accent = c || "#1F7361";
        var multi = stops.length > 1;
        return {
            c: accent,
            g: multi ? "linear-gradient(145deg," + stops.join(",") + ")" : stops[0],
            gh: multi ? "linear-gradient(120deg," + stops[0] + "," + accent + ")" : accent
        };
    }
    var BASE = script && script.src ? script.src.replace(/[^/]*$/, "") : "";

    // ---------------------------------------------------------------- options
    // t = token prefix, max = highest level (1 = on/off), min = lowest level.
    var DEFS = [
        { k: "fontSize", t: "fs", min: -1, max: 3, g: "text" },
        { k: "bold", t: "bold", max: 1, g: "text" },
        { k: "font", t: "font", max: 2, g: "text" },
        { k: "letterSpacing", t: "ls", max: 3, g: "text" },
        { k: "wordSpacing", t: "ws", max: 3, g: "text" },
        { k: "lineHeight", t: "lh", max: 3, g: "text" },
        { k: "align", t: "align", max: 3, g: "text" },
        { k: "links", t: "links", max: 1, g: "text" },
        { k: "contrast", t: "contrast", max: 2, g: "color" },
        { k: "saturation", t: "sat", max: 3, g: "color" },
        { k: "colorBlind", t: "cb", max: 3, g: "color" },
        { k: "motion", t: "motion", max: 1, g: "media" },
        { k: "cursor", t: "cursor", max: 2, g: "media" },
        { k: "images", t: "img", max: 1, g: "media" },
        { k: "mute", t: "mute", max: 1, g: "media" },
        { k: "video", t: "video", max: 1, g: "media" },
        { k: "mask", t: "mask", max: 2, g: "read" },
        { k: "magnify", t: "magnify", max: 1, g: "read" },
        { k: "speech", t: "speech", max: 2, g: "read" },
        { k: "altText", t: "alt", max: 1, g: "read" },
        { k: "keyboard", t: "kbd", max: 1, g: "nav" },
        { k: "vkb", t: "vkb", max: 1, g: "nav" }
    ];
    var DEF = {};
    DEFS.forEach(function (d) { DEF[d.k] = d; });
    // Text, heading and background colours: "" or "#rrggbb" (nothing else is ever
    // written into the page's CSS).
    var COLOR_KEYS = [{ k: "textColor", t: "tc" }, { k: "headColor", t: "hc" }, { k: "bgColor", t: "bc" }];
    var HEX_RE = /^#[0-9a-f]{6}$/i;
    var SWATCHES = ["#000000", "#ffffff", "#fdf6e3", "#fff3b0", "#dbeafe", "#0b3d91", "#8b1a1a", "#14532d"];

    var FONT_K = { "-1": 0.9, 1: 1.12, 2: 1.25, 3: 1.4 };
    var PROFILES = {
        seizure: { motion: 1, saturation: 1, video: 1 },
        lowVision: { fontSize: 2, bold: 1, contrast: 1, cursor: 1 },
        dyslexia: { font: 2, letterSpacing: 1, wordSpacing: 1, lineHeight: 2 },
        adhd: { mask: 1, motion: 1 },
        motor: { keyboard: 1, cursor: 1 }
    };

    function blank() {
        var s = { keepOpen: false, profile: "" };
        DEFS.forEach(function (d) { s[d.k] = 0; });
        COLOR_KEYS.forEach(function (c) { s[c.k] = ""; });
        return s;
    }
    /** Anything read from storage or passed in: unknown keys dropped, bad levels → 0. */
    function sanitize(raw) {
        var s = blank();
        if (!raw || typeof raw !== "object") return s;
        DEFS.forEach(function (d) {
            var v = raw[d.k];
            if (typeof v === "number" && v % 1 === 0 && v >= (d.min || 0) && v <= d.max) s[d.k] = v;
        });
        COLOR_KEYS.forEach(function (c) {
            var v = raw[c.k];
            if (typeof v === "string" && HEX_RE.test(v)) s[c.k] = v.toLowerCase();
        });
        s.keepOpen = raw.keepOpen === true;
        s.profile = Object.prototype.hasOwnProperty.call(PROFILES, raw.profile) ? raw.profile : "";
        return s;
    }
    function isDefault(s) {
        return DEFS.every(function (d) { return !s[d.k]; }) && COLOR_KEYS.every(function (c) { return !s[c.k]; });
    }
    function load() {
        try { return sanitize(JSON.parse(window.localStorage.getItem(KEY) || "null")); }
        catch (e) { return blank(); }
    }
    function save() {
        try {
            if (isDefault(state) && !state.keepOpen) window.localStorage.removeItem(KEY);
            else window.localStorage.setItem(KEY, JSON.stringify(state));
        } catch (e) { /* private mode / storage full: choices last for this page */ }
    }

    var state = load();

    // ------------------------------------------------------------ page styles
    function tokens(s) {
        var out = [];
        DEFS.forEach(function (d) {
            var v = s[d.k];
            if (!v) return;
            out.push(d.k === "fontSize" ? "fs" : d.max === 1 ? d.t : d.t + "-" + v);
        });
        COLOR_KEYS.forEach(function (c) { if (colorVar(s, c.k)) out.push(c.t); });
        if (filterValue(s)) out.push("filter");
        return out;
    }
    // A background chosen alone keeps text readable: black or white, whichever
    // contrasts more (white site text on a cream background would vanish).
    function contrastText(hex) {
        var lum = [1, 3, 5].map(function (i) {
            var c = parseInt(hex.substr(i, 2), 16) / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        var L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
        return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#000000" : "#ffffff";
    }
    function colorVar(s, k) {
        if (k === "textColor" && !s.textColor && s.bgColor) return contrastText(s.bgColor);
        return s[k];
    }
    function filterValue(s) {
        var f = [];
        if (s.contrast === 1) f.push("contrast(1.3)");
        if (s.contrast === 2) f.push("invert(1) hue-rotate(180deg)");
        if (s.saturation === 1) f.push("saturate(0.5)");
        if (s.saturation === 2) f.push("saturate(1.6)");
        if (s.saturation === 3) f.push("grayscale(1)");
        if (s.colorBlind) f.push("url(#nit-a11y-cb-" + s.colorBlind + ")");
        return f.join(" ");
    }

    // Colour-blind correction ("daltonize"): M = I + E·(I − S), S = Machado 2009
    // simulation at full severity, E shifts the lost channel into the ones left.
    var SIM = {
        1: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
        2: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
        3: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
    };
    var SHIFT_RG = [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]];
    var SHIFT_B = [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]];
    function daltonize(level) {
        var S = SIM[level], E = level === 3 ? SHIFT_B : SHIFT_RG, M = [];
        for (var i = 0; i < 3; i++) {
            M[i] = [];
            for (var j = 0; j < 3; j++) {
                var sum = 0;
                for (var k = 0; k < 3; k++) sum += E[i][k] * ((k === j ? 1 : 0) - S[k][j]);
                M[i][j] = (i === j ? 1 : 0) + sum;
            }
        }
        return M;
    }
    function svgFilters() {
        var f = "";
        [1, 2, 3].forEach(function (l) {
            var M = daltonize(l), v = [];
            M.forEach(function (r) { v.push(r.map(function (n) { return n.toFixed(4); }).join(" ") + " 0 0"); });
            v.push("0 0 0 1 0");
            f += '<filter id="nit-a11y-cb-' + l + '" color-interpolation-filters="linearRGB">' +
                '<feColorMatrix type="matrix" values="' + v.join(" ") + '"/></filter>';
        });
        return f;
    }

    function cursorUrl(kind, dark) {
        var fill = dark ? "#000" : "#fff", line = dark ? "#fff" : "#000";
        var d = kind === "hand"
            ? "M9 11V4.5a1.5 1.5 0 0 1 3 0V10h.5V8.5a1.5 1.5 0 0 1 3 0V10h.5V9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.6 14a1.5 1.5 0 0 1 2.4-1.8L9 14z"
            : "M4 2l15 9-6.5 1.6L9 19z";
        var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24'><path d='" + d +
            "' fill='" + fill + "' stroke='" + line + "' stroke-width='1.2' stroke-linejoin='round'/></svg>";
        var hot = kind === "hand" ? " 21 6" : " 8 4";
        return "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\")" + hot;
    }

    function pageCss() {
        var H = "html[" + ATTR + "~=";
        var body = "body *:not(#nit-a11y-host)";
        var notHost = ":not([id=nit-a11y-host])"; // attribute, not #id: keeps specificity low
        var heads = ":is(h1,h2,h3,h4,h5,h6,[role=heading])";
        var textEls = "body :is(p,li,dd,dt,blockquote,figcaption,td,th,label,h1,h2,h3,h4,h5,h6)";
        var spacedEls = "body :is(p,li,dd,dt,blockquote,figcaption,td,th,label,h1,h2,h3,h4,h5,h6,a,span,div)";
        var noIcons = ":not(i):not(svg):not(svg *):not([class*='icon']):not([class^='fa']):not([class*=' fa'])";
        var readable = 'Verdana, Tahoma, "Noto Sans Arabic", "Segoe UI", Arial, sans-serif';
        var css = "";
        css += H + '"fs"]{font-size:calc(var(--nit-a11y-fs-base,16px) * var(--nit-a11y-fs-k,1)) !important}';
        css += H + '"bold"] ' + body + noIcons + "{font-weight:700 !important}";
        css += H + '"font-1"] ' + body + noIcons + "{font-family:" + readable + " !important}";
        css += H + '"font-2"] ' + body + noIcons + '{font-family:"OpenDyslexic",' + readable + " !important}";
        [0.02, 0.08, 0.12].forEach(function (v, i) {
            css += H + '"ls-' + (i + 1) + '"] ' + body + ":not(:lang(ar)){letter-spacing:" + v + "em !important}";
        });
        [0.08, 0.14, 0.18].forEach(function (v, i) {
            css += H + '"ws-' + (i + 1) + '"] ' + body + "{word-spacing:" + v + "em !important}";
        });
        [1.6, 1.9, 2.2].forEach(function (v, i) {
            css += H + '"lh-' + (i + 1) + '"] ' + spacedEls + "{line-height:" + v + " !important}";
        });
        ["start", "center", "justify"].forEach(function (v, i) {
            css += H + '"align-' + (i + 1) + '"] ' + textEls + "{text-align:" + v + " !important}";
        });
        css += H + '"links"] a[href]{text-decoration:underline !important;text-decoration-thickness:2px !important;' +
            "text-underline-offset:.2em !important;outline:2px solid #ffbf47 !important;outline-offset:2px !important}";
        // Own colours. Headings come after text and are more specific, so both can be set.
        css += H + '"tc"] body *' + notHost + "{color:var(--nit-a11y-tc) !important}";
        css += H + '"hc"] body ' + heads + notHost + "," + H + '"hc"] body ' + heads + " *" + notHost +
            "{color:var(--nit-a11y-hc) !important}";
        css += H + '"bc"],' + H + '"bc"] body,' + H + '"bc"] body *' + notHost + "{background-color:var(--nit-a11y-bc) !important}";
        css += H + '"filter"]{filter:var(--nit-a11y-filter) !important}';
        css += H + '"contrast-1"] a[href]{text-decoration:underline !important}';
        // Dark (inverted) contrast: photos and video turned back so they look like themselves.
        // Not our host: a filter there makes it the containing block of the fixed button,
        // which then drops to the end of the page. The panel turns itself back (data-inv).
        css += H + '"contrast-2"]{background-color:#fff !important}';
        css += H + '"contrast-2"] :is(img,video,picture img,canvas,iframe){filter:invert(1) hue-rotate(180deg) !important}';
        css += H + '"motion"] *,' + H + '"motion"] *::before,' + H + '"motion"] *::after{animation-duration:.001ms !important;' +
            "animation-iteration-count:1 !important;transition-duration:.001ms !important;transition-delay:0s !important;scroll-behavior:auto !important}";
        css += H + '"motion"]{scroll-behavior:auto !important}';
        [1, 2].forEach(function (l) {
            var dark = l === 1;
            css += H + '"cursor-' + l + '"],' + H + '"cursor-' + l + '"] *{cursor:' + cursorUrl("arrow", dark) + ",auto !important}";
            css += H + '"cursor-' + l + '"] :is(a[href],button,[role=button],label,select,summary,input[type=checkbox],input[type=radio]),' +
                H + '"cursor-' + l + '"] :is(a[href],button,[role=button],summary) *{cursor:' + cursorUrl("hand", dark) + ",pointer !important}";
        });
        css += H + '"img"] body :is(img,picture,[role=img]:not(svg)){visibility:hidden !important}';
        css += H + '"img"] body [style*="background-image"]{background-image:none !important}';
        // Keyboard navigation: a focus ring nobody can miss, on every focused element.
        css += H + '"kbd"] :focus{outline:3px solid #ffbf47 !important;outline-offset:2px !important;' +
            "box-shadow:0 0 0 6px #1F2A27 !important}";
        // What read-aloud is reading right now.
        css += "[data-nit-a11y-reading]{outline:3px solid #ffbf47 !important;outline-offset:2px !important;" +
            "background-color:rgba(255,191,71,.25) !important}";
        if (BASE) {
            css += '@font-face{font-family:"OpenDyslexic";src:url("' + BASE + 'fonts/OpenDyslexic-Regular.woff2") format("woff2");font-display:swap}';
            css += '@font-face{font-family:"OpenDyslexic";font-weight:700;src:url("' + BASE + 'fonts/OpenDyslexic-Bold.woff2") format("woff2");font-display:swap}';
        }
        return css;
    }

    function styleEl(id) {
        var el = document.getElementById(id);
        if (!el) {
            el = document.createElement("style");
            el.id = id;
            (document.head || root).appendChild(el);
        }
        return el;
    }

    var fsBase = 0;
    function measureBase() {
        var saved = root.getAttribute(ATTR);
        root.removeAttribute(ATTR);
        fsBase = parseFloat(window.getComputedStyle(root).fontSize) || 16;
        if (saved != null) root.setAttribute(ATTR, saved);
    }

    function apply() {
        styleEl("nit-a11y-css").textContent = pageCss();
        if (state.fontSize) measureBase();
        var t = tokens(state);
        if (t.length) root.setAttribute(ATTR, t.join(" "));
        else root.removeAttribute(ATTR);
        var vars = "";
        if (state.fontSize) vars += "--nit-a11y-fs-base:" + fsBase + "px;--nit-a11y-fs-k:" + FONT_K[state.fontSize] + ";";
        var f = filterValue(state);
        if (f) vars += "--nit-a11y-filter:" + f + ";";
        COLOR_KEYS.forEach(function (c) { var v = colorVar(state, c.k); if (v) vars += "--nit-a11y-" + c.t + ":" + v + ";"; });
        styleEl("nit-a11y-vars").textContent = vars ? "html{" + vars + "}" : "";
        if (state.colorBlind) ensureSvg();
        syncInvert();
        syncMedia();
        syncTools();
    }
    // Under dark contrast the whole page is inverted; the widget's own parts invert
    // themselves back inside the Shadow DOM so they keep their own colours.
    function syncInvert() {
        if (!host) return;
        if (state.contrast === 2) host.setAttribute("data-inv", "");
        else host.removeAttribute("data-inv");
    }

    function ensureSvg() {
        if (!document.body || document.getElementById("nit-a11y-svg")) return;
        var wrap = document.createElement("div");
        wrap.innerHTML = '<svg id="nit-a11y-svg" aria-hidden="true" focusable="false" ' +
            'style="position:absolute;width:0;height:0;overflow:hidden"><defs>' + svgFilters() + "</defs></svg>";
        document.body.appendChild(wrap.firstChild);
    }

    // ------------------------------------------------------------------ media
    function userActive() {
        var ua = window.navigator.userActivation;
        return ua ? ua.isActive : true; // no API: never block what may be a click
    }
    function quietPause(el) { try { el.pause(); } catch (e) { /* not ready */ } }
    function applyMedia(el) {
        if (state.mute) {
            if (!el.muted) { el.muted = true; el.setAttribute("data-nit-a11y-muted", ""); }
        } else if (el.hasAttribute("data-nit-a11y-muted")) {
            el.muted = false;
            el.removeAttribute("data-nit-a11y-muted");
        }
        if (el.tagName !== "VIDEO") return;
        if (state.video) {
            if (el.autoplay) { el.autoplay = false; el.setAttribute("data-nit-a11y-autoplay", ""); }
            if (!el.paused) quietPause(el);
        } else if (el.hasAttribute("data-nit-a11y-autoplay")) {
            el.autoplay = true; // restored for the next load; nothing restarts now
            el.removeAttribute("data-nit-a11y-autoplay");
        }
    }
    var mediaObserver = null;
    function syncMedia() {
        var list = document.querySelectorAll("audio,video");
        for (var i = 0; i < list.length; i++) applyMedia(list[i]);
        var want = !!(state.mute || state.video);
        if (want && !mediaObserver && window.MutationObserver) {
            mediaObserver = new MutationObserver(function (recs) {
                recs.forEach(function (r) {
                    for (var j = 0; j < r.addedNodes.length; j++) {
                        var n = r.addedNodes[j];
                        if (n.nodeType !== 1) continue;
                        if (/^(AUDIO|VIDEO)$/.test(n.tagName)) applyMedia(n);
                        var inner = n.querySelectorAll ? n.querySelectorAll("audio,video") : [];
                        for (var m = 0; m < inner.length; m++) applyMedia(inner[m]);
                    }
                });
            });
            mediaObserver.observe(root, { childList: true, subtree: true });
        } else if (!want && mediaObserver) {
            mediaObserver.disconnect();
            mediaObserver = null;
        }
    }
    on(document, "play", function (e) {
        var el = e.target;
        if (!el || !/^(AUDIO|VIDEO)$/.test(el.tagName)) return;
        if (state.mute && !el.muted) { el.muted = true; el.setAttribute("data-nit-a11y-muted", ""); }
        if (state.video && el.tagName === "VIDEO" && !userActive()) quietPause(el);
    }, true);

    // ---------------------------------------------------------------- strings
    var STR = {
        ar: {
            title: "أدوات الإتاحة", open: "فتح أدوات الإتاحة", close: "إغلاق",
            profiles: "أنماط جاهزة", text: "النص", color: "الألوان والتباين", media: "الحركة والوسائط",
            read: "أدوات القراءة", nav: "التنقل والكتابة",
            settings: "إعدادات", keepOpen: "لا تغلق الأداة عند النقر خارجها", reset: "إعادة ضبط الكل",
            resetDone: "تمت إعادة ضبط كل التعديلات", off: "إيقاف", on: "مفعّل", credit: "بواسطة",
            smaller: "تصغير النص", larger: "تكبير النص",
            seizure: ["آمن لنوبات الصرع", "بدون وميض وألوان أهدأ"],
            lowVision: ["ضعف الرؤية", "نص أكبر وتباين أعلى"],
            dyslexia: ["صعوبات القراءة", "خط وتباعد أسهل للقراءة"],
            adhd: ["تشتّت الانتباه", "قناع قراءة وبدون حركة"],
            motor: ["الإعاقة الحركية", "تنقّل بلوحة المفاتيح ومؤشر كبير"],
            fontSize: "حجم النص", bold: "خط عريض", font: ["خط مقروء", "مقروء", "دسليكسيا"],
            letterSpacing: ["تباعد الحروف", "قليل", "متوسط", "كبير"],
            wordSpacing: ["تباعد الكلمات", "قليل", "متوسط", "كبير"],
            lineHeight: ["تباعد الأسطر", "قليل", "متوسط", "كبير"],
            align: ["محاذاة النص", "للبداية", "توسيط", "ضبط"], links: "تمييز الروابط",
            contrast: ["التباين", "عالٍ", "داكن"],
            saturation: ["تشبع الألوان", "منخفض", "عالٍ", "أبيض وأسود"],
            colorBlind: ["عمى الألوان", "الأحمر", "الأخضر", "الأزرق"],
            textColor: "لون النصوص", headColor: "لون العناوين", bgColor: "لون الخلفية",
            custom: "لون آخر", noColor: "بدون لون",
            colorNames: ["أسود", "أبيض", "كريمي", "أصفر فاتح", "أزرق فاتح", "أزرق غامق", "أحمر غامق", "أخضر غامق"],
            motion: "إيقاف الحركة", cursor: ["مؤشر كبير", "داكن", "فاتح"], images: "إخفاء الصور",
            mute: "كتم الأصوات", video: "إيقاف تشغيل الفيديو التلقائي",
            mask: ["قناع القراءة", "قناع", "مسطرة"], magnify: "مكبّر النصوص",
            speech: ["القراءة الصوتية", "عادية", "بطيئة"], altText: "وصف الصور",
            noAlt: "صورة بدون وصف", decorative: "صورة زخرفية بدون وصف",
            keyboard: "التنقل بلوحة المفاتيح", vkb: "لوحة مفاتيح على الشاشة", structure: "هيكل الصفحة",
            kbdHint: "Alt (⌥) مع: M المحتوى الرئيسي · H العنوان التالي (Shift للسابق) · S هيكل الصفحة · A أدوات الإتاحة. " +
                "و Tab من أول الصفحة يُظهر روابط التخطّي.",
            speechHint: "انقر على أي نص أو حدّده ليُقرأ، و Esc للإيقاف.",
            headings: "العناوين", landmarks: "المناطق", linksTab: "الروابط", back: "رجوع", none: "لا يوجد شيء هنا",
            skipMain: "تخطَّ إلى المحتوى",
            roles: {
                banner: "رأس الصفحة", navigation: "قائمة تنقّل", main: "المحتوى الرئيسي", complementary: "محتوى جانبي",
                contentinfo: "تذييل الصفحة", search: "بحث", region: "منطقة", form: "نموذج"
            },
            space: "مسافة", backspace: "حذف", enter: "إدخال", shift: "الحروف الإضافية", switchLang: "English",
            hideKb: "إخفاء لوحة المفاتيح", kbName: "لوحة المفاتيح"
        },
        en: {
            title: "Accessibility", open: "Open accessibility tools", close: "Close",
            profiles: "Profiles", text: "Text", color: "Colour and contrast", media: "Motion and media",
            read: "Reading aids", nav: "Navigation and typing",
            settings: "Settings", keepOpen: "Keep open when I click outside", reset: "Reset all",
            resetDone: "All adjustments reset", off: "Off", on: "On", credit: "by",
            smaller: "Smaller text", larger: "Larger text",
            seizure: ["Seizure safe", "No flashing, calmer colours"],
            lowVision: ["Low vision", "Bigger text, more contrast"],
            dyslexia: ["Dyslexia", "Easier font and spacing"],
            adhd: ["ADHD friendly", "Reading mask, no motion"],
            motor: ["Motor impaired", "Keyboard navigation, big cursor"],
            fontSize: "Text size", bold: "Bold text", font: ["Readable font", "Readable", "Dyslexia"],
            letterSpacing: ["Letter spacing", "Small", "Medium", "Large"],
            wordSpacing: ["Word spacing", "Small", "Medium", "Large"],
            lineHeight: ["Line height", "Small", "Medium", "Large"],
            align: ["Text align", "Start", "Centre", "Justify"], links: "Highlight links",
            contrast: ["Contrast", "High", "Dark"],
            saturation: ["Saturation", "Low", "High", "Greyscale"],
            colorBlind: ["Colour blindness", "Red-blind", "Green-blind", "Blue-blind"],
            textColor: "Text colour", headColor: "Heading colour", bgColor: "Background colour",
            custom: "Other colour", noColor: "No colour",
            colorNames: ["Black", "White", "Cream", "Light yellow", "Light blue", "Dark blue", "Dark red", "Dark green"],
            motion: "Stop animations", cursor: ["Big cursor", "Dark", "Light"], images: "Hide images",
            mute: "Mute sounds", video: "Stop autoplay video",
            mask: ["Reading mask", "Mask", "Ruler"], magnify: "Text magnifier",
            speech: ["Read aloud", "Normal", "Slow"], altText: "Image descriptions",
            noAlt: "Image without a description", decorative: "Decorative image, no description",
            keyboard: "Keyboard navigation", vkb: "On-screen keyboard", structure: "Page structure",
            kbdHint: "Alt (⌥) with: M main content · H next heading (Shift for previous) · S page structure · " +
                "A accessibility tools. Tab at the top of the page shows the skip links.",
            speechHint: "Click or select any text to hear it; Esc stops.",
            headings: "Headings", landmarks: "Landmarks", linksTab: "Links", back: "Back", none: "Nothing here",
            skipMain: "Skip to content",
            roles: {
                banner: "Header", navigation: "Navigation", main: "Main content", complementary: "Complementary",
                contentinfo: "Footer", search: "Search", region: "Region", form: "Form"
            },
            space: "Space", backspace: "Backspace", enter: "Enter", shift: "Shift", switchLang: "عربي",
            hideKb: "Hide keyboard", kbName: "Keyboard"
        }
    };
    function lang() {
        var l = opt("lang", "auto");
        if (l === "auto") l = (root.getAttribute("lang") || window.navigator.language || "en").slice(0, 2).toLowerCase();
        return l === "ar" ? "ar" : "en";
    }
    function L() { return STR[lang()]; }
    function label(k) { var v = L()[k]; return typeof v === "string" ? v : v[0]; }
    function valueText(k, lvl) {
        if (k === "fontSize") return Math.round(100 * (FONT_K[lvl] || 1)) + "%";
        if (!lvl) return L().off;
        var v = L()[k];
        return typeof v === "string" ? L().on : v[lvl];
    }
    function colorName(hex) {
        var i = SWATCHES.indexOf((hex || "").toLowerCase());
        return i < 0 ? hex : L().colorNames[i];
    }

    // ------------------------------------------------------------------ icons
    var ICON = {
        // The button: the N.I.T logo's rounded diamond tile, and in it the logo's "i"
        // drawn as the accessibility person (diamond head, legs ending in circuit dots).
        mark: '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
            '<path d="M21.5 6.5Q24 4 26.5 6.5L41.5 21.5Q44 24 41.5 26.5L26.5 41.5Q24 44 21.5 41.5L6.5 26.5Q4 24 6.5 21.5Z" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/>' +
            '<g transform="matrix(.78 0 0 .78 5.28 5.67)" fill="#fff" stroke="#fff">' +
            '<path d="M24 4.6 28 8.6 24 12.6 20 8.6Z" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<path d="M11.5 15.2Q24 19.2 36.5 15.2" fill="none" stroke-width="3.6" stroke-linecap="round"/>' +
            '<rect x="20.2" y="16.4" width="7.6" height="12.4" rx="1.6" stroke="none"/>' +
            '<path d="M20.9 28v7.4M24 28v10.4M27.1 28v5.6" fill="none" stroke-width="2"/>' +
            '<g fill="none" stroke-width="1.5"><circle cx="20.9" cy="37.2" r="1.8"/><circle cx="24" cy="40.2" r="1.8"/><circle cx="27.1" cy="35.4" r="1.8"/></g>' +
            "</g></svg>",
        seizure: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
        lowVision: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M8 10h4M10 8v4"/>',
        dyslexia: '<path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/>',
        adhd: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
        motor: '<path d="M9 11V5a1.5 1.5 0 0 1 3 0v5m0-1a1.5 1.5 0 0 1 3 0v2m0-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L5 15a1.5 1.5 0 0 1 2.4-1.8L9 15"/>',
        bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
        font: '<path d="M3 19 8 5h1l5 14M5 14h7M16 12.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM18.5 12v7"/>',
        letterSpacing: '<path d="M4 6v12M20 6v12M8 12h8M10 10l-2 2 2 2M14 10l2 2-2 2"/>',
        wordSpacing: '<path d="M3 8h5M3 12h5M3 16h5M16 8h5M16 12h5M16 16h5M10.5 12h3"/>',
        lineHeight: '<path d="M10 6h10M10 12h10M10 18h10M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2"/>',
        align: '<path d="M4 6h16M4 10h16M4 14h16M4 18h10"/>',
        links: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
        contrast: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
        saturation: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/><path d="M8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>',
        colorBlind: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        motion: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
        cursor: '<path d="M5 3l14 8-6 1.5L10 19z"/>',
        images: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8M3 3l18 18"/>',
        mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6"/>',
        video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3M3 3l18 18"/>',
        mask: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 14h18"/><path d="M3 4h18v6H3zM3 14h18v6H3z" fill="currentColor" fill-opacity=".25" stroke="none"/>',
        magnify: '<circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6M7.5 12.5 10 7l2.5 5.5M8.3 11h3.4"/>',
        speech: '<path d="M4 9h3l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
        altText: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6.5 15 9 9l2.5 6M7.4 13h3.2M14 9v6h3"/>',
        keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
        vkb: '<rect x="3" y="3" width="18" height="12" rx="1.5"/><path d="M7 7h.01M10.5 7h.01M14 7h.01M17 7h.01M8 11h8M12 15v3M8 21h8"/>',
        structure: '<rect x="3" y="3" width="7" height="5" rx="1"/><rect x="14" y="10" width="7" height="4.5" rx="1"/><rect x="14" y="16.5" width="7" height="4.5" rx="1"/><path d="M6.5 8v4.3H14M6.5 12v6.8H14"/>'
    };
    function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[k] + "</svg>"; }

    // --------------------------------------------------------------------- UI
    var INV = ":host([data-inv]) ";
    var UI_CSS =
        ":host{all:initial}*{box-sizing:border-box}[hidden]{display:none !important}" +
        ".w{position:fixed;z-index:2147483000;bottom:var(--b);font:14px/1.4 system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;color:#1F2A27}" +
        ".w.left{left:var(--x)}.w.right{right:var(--x)}" +
        ".toggle{position:relative;width:var(--s,56px);height:var(--s,56px);padding:0;border-radius:50%;border:2px solid #fff;background:var(--g);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.28)}" +
        ".toggle svg{width:100%;height:100%}" +
        ".toggle .dot{position:absolute;top:0;right:0;width:14px;height:14px;border-radius:50%;background:#ffbf47;border:2px solid #fff;display:none}" +
        ".toggle.changed .dot{display:block}" +
        "button:focus-visible,input:focus-visible,a:focus-visible,h2:focus-visible,h3:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}" +
        ".panel{position:absolute;bottom:calc(var(--s,56px) + 12px);width:min(390px,calc(100vw - 24px));max-height:min(680px,calc(100vh - var(--b) - 84px));overflow:auto;background:#fff;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.3)}" +
        ".left .panel{left:0}.right .panel{right:0}" +
        INV + ".toggle," + INV + ".panel," + INV + ".mask," + INV + ".ruler," + INV + ".bubble," + INV + ".skip," + INV + ".vkb" +
        "{filter:invert(1) hue-rotate(180deg)}" +
        "@media (max-width:480px){.w .panel{position:fixed;left:12px;right:12px;width:auto;bottom:calc(var(--b) + var(--s,56px) + 12px)}}" +
        "@media (prefers-reduced-motion:no-preference){.panel{animation:pop .15s ease-out}}@keyframes pop{from{opacity:0;transform:translateY(8px)}}" +
        ".head{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;background:var(--gh);color:#fff}" +
        "h2{margin:0;font-size:17px;font-weight:700}" +
        ".x{width:36px;height:36px;border:0;border-radius:8px;background:rgba(255,255,255,.15);color:#fff;font-size:22px;line-height:1;cursor:pointer}" +
        ".body,.view{padding:4px 16px 16px}" +
        "h3{margin:16px 0 8px;font-size:13px;font-weight:700;color:#4a5a56}" +
        ".grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}" +
        ".tile{display:flex;flex-direction:column;align-items:center;gap:5px;min-height:96px;padding:10px 6px 8px;border:2px solid #dfe9e6;border-radius:12px;background:#f5faf8;color:inherit;font:inherit;font-size:12.5px;line-height:1.25;text-align:center;cursor:pointer}" +
        ".tile:hover{border-color:var(--c)}" +
        ".tile[aria-pressed=true]{border-color:var(--c);background:var(--c);color:#fff}" +
        ".tile svg{width:26px;height:26px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}" +
        ".val{font-size:11px;opacity:.85}.desc{font-size:11px;opacity:.8}" +
        ".dots{display:flex;gap:3px;margin-top:auto}.dots i{width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.25}.dots i.on{opacity:1}" +
        ".size{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:2px solid #dfe9e6;border-radius:12px;background:#f5faf8;margin-bottom:8px}" +
        ".size b{display:block;font-size:13.5px}.size .val{font-size:12px}" +
        ".size button{width:42px;height:42px;border:2px solid var(--c);border-radius:10px;background:#fff;color:var(--c);font:700 22px/1 system-ui,sans-serif;cursor:pointer}" +
        ".size button:disabled{opacity:.35;cursor:not-allowed}" +
        ".pick{margin-top:12px}.pick b{display:block;font-size:12.5px;margin-bottom:6px}" +
        ".sws{display:flex;flex-wrap:wrap;gap:6px;align-items:center}" +
        ".swc,.custom,.swoff{width:28px;height:28px;border-radius:50%;border:2px solid #b9c9c4;padding:0;cursor:pointer;flex:none}" +
        ".swc[aria-pressed=true]{outline:3px solid var(--c);outline-offset:2px}" +
        ".custom{position:relative;overflow:hidden;background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red)}" +
        ".custom input{position:absolute;inset:-8px;width:46px;height:46px;opacity:0;cursor:pointer}" +
        ".custom:focus-within{outline:3px solid #ffbf47;outline-offset:2px}" +
        ".swoff{background:#fff;color:#4a5a56;font:700 16px/1 system-ui,sans-serif}" +
        ".hint{margin:8px 0 0;font-size:12px;line-height:1.6;color:#4a5a56}" +
        ".sw{display:flex;align-items:center;gap:10px;padding:8px 0;cursor:pointer;font-size:13px}" +
        ".sw input{width:20px;height:20px;accent-color:var(--c);margin:0}" +
        ".reset{width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;background:#1F2A27;color:#fff;font:inherit;font-weight:700;cursor:pointer}" +
        ".foot{padding:0 16px 12px;text-align:center;font-size:11px;color:#5d6d69}.foot a{color:inherit}" +
        ".vhead{display:flex;align-items:center;gap:10px;margin:12px 0 10px}.vhead h3{margin:0;font-size:15px;color:inherit}" +
        ".back{padding:6px 12px;border:2px solid #dfe9e6;border-radius:8px;background:#fff;color:inherit;font:inherit;cursor:pointer}" +
        ".tabs{display:flex;gap:6px;margin-bottom:10px}" +
        ".tabs button{flex:1;padding:8px 4px;border:2px solid #dfe9e6;border-radius:8px;background:#f5faf8;color:inherit;font:inherit;font-size:13px;cursor:pointer}" +
        ".tabs button[aria-selected=true]{background:var(--c);border-color:var(--c);color:#fff}" +
        ".list{list-style:none;margin:0;padding:0}.list li{margin:0 0 5px}" +
        ".list button{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:8px 10px;border:1px solid #dfe9e6;border-radius:8px;background:#fff;color:inherit;font:inherit;font-size:13px;text-align:start;cursor:pointer}" +
        ".list button:hover{border-color:var(--c)}.list .kind{flex:none;font-size:11px;color:#5d6d69}" +
        ".list .empty{padding:14px;text-align:center;color:#5d6d69}" +
        ".mask{position:fixed;left:0;right:0;z-index:2147482990;pointer-events:none;background:rgba(10,16,15,.6)}" +
        ".mask.top{top:0}.mask.bot{bottom:0}" +
        ".ruler{position:fixed;left:0;right:0;height:10px;z-index:2147482990;pointer-events:none;background:rgba(255,191,71,.85);border-top:2px solid #1F2A27;border-bottom:2px solid #1F2A27}" +
        ".bubble{position:fixed;z-index:2147482995;pointer-events:none;max-width:min(480px,calc(100vw - 16px));padding:10px 14px;border-radius:10px;background:#1F2A27;color:#fff;" +
        "font:600 26px/1.4 system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);overflow-wrap:anywhere}" +
        ".bubble.alt{font-size:15px;font-weight:500}" +
        ".skip{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483001;display:flex;flex-wrap:wrap;gap:8px;padding:8px;border-radius:12px;background:#1F2A27;box-shadow:0 8px 24px rgba(0,0,0,.35)}" +
        ".skip button{padding:10px 14px;border:0;border-radius:8px;background:#fff;color:#1F2A27;font:700 14px/1.2 system-ui,sans-serif;cursor:pointer}" +
        ".vkb{position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:2147483001;width:min(780px,calc(100vw - 16px));padding:8px;border-radius:14px;background:#dfe7e4;box-shadow:0 10px 30px rgba(0,0,0,.35)}" +
        ".vkb .row{display:flex;gap:5px;margin-bottom:5px}.vkb .row:last-child{margin-bottom:0}" +
        ".vkb button{flex:1 1 0;min-width:0;height:46px;padding:0;border:0;border-radius:8px;background:#fff;color:#1F2A27;font:500 19px/1 system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;cursor:pointer;box-shadow:0 1px 0 rgba(0,0,0,.25)}" +
        ".vkb button.mod{background:#c5d4cf;font-size:14px}.vkb button.wide{flex-grow:4}.vkb button[aria-pressed=true]{background:var(--c);color:#fff}" +
        ".sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}";

    var host = null, shadow = null, els = {}, isOpen = false;
    var placed = null; // {side, x, b, s} while sitting beside data-beside's element

    function side() {
        if (placed) return placed.side;
        var s = opt("side", "end");
        var rtl = (root.getAttribute("dir") || (lang() === "ar" ? "rtl" : "ltr")).toLowerCase() === "rtl";
        if (s === "left" || s === "right") return s;
        if (s === "start") return rtl ? "right" : "left";
        return rtl ? "left" : "right";
    }

    function canSpeak() { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }

    function tileHtml(k) {
        var d = DEF[k], dots = "";
        if (d.max > 1) {
            dots = '<span class="dots" aria-hidden="true">';
            for (var i = 1; i <= d.max; i++) dots += "<i></i>";
            dots += "</span>";
        }
        return '<button type="button" class="tile" data-k="' + k + '" aria-pressed="false">' + icon(k) +
            "<span>" + label(k) + '</span><span class="val" aria-hidden="true"></span>' + dots + "</button>";
    }
    function groupHtml(g, extra) {
        return '<div class="grid">' + DEFS.filter(function (d) {
            return d.g === g && d.k !== "fontSize" && (d.k !== "speech" || canSpeak());
        }).map(function (d) { return tileHtml(d.k); }).join("") + (extra || "") + "</div>";
    }
    function pickHtml(k) {
        var s = L(), sw = SWATCHES.map(function (hex, i) {
            return '<button type="button" class="swc" data-col="' + k + '" data-hex="' + hex + '" aria-pressed="false" aria-label="' +
                s.colorNames[i] + '" title="' + s.colorNames[i] + '"></button>';
        }).join("");
        return '<div class="pick" role="group" aria-labelledby="pl-' + k + '"><b id="pl-' + k + '">' + s[k] + "</b>" +
            '<div class="sws">' + sw +
            '<label class="custom" title="' + s.custom + '"><input type="color" data-col-in="' + k + '" aria-label="' +
            s[k] + ": " + s.custom + '"></label>' +
            '<button type="button" class="swoff" data-col-off="' + k + '" aria-label="' + s[k] + ": " + s.noColor +
            '" title="' + s.noColor + '">×</button></div></div>';
    }

    function render() {
        var s = L(), dir = lang() === "ar" ? "rtl" : "ltr";
        var prof = Object.keys(PROFILES).map(function (p) {
            return '<button type="button" class="tile" data-p="' + p + '" aria-pressed="false">' + icon(p) +
                "<span>" + s[p][0] + '</span><span class="desc">' + s[p][1] + "</span></button>";
        }).join("");
        var credit = opt("credit", "on") === "off" ? "" :
            '<div class="foot">' + s.credit + ' <a href="https://nitg-eg.com" target="_blank" rel="noopener">N.I.T</a></div>';
        var structureTile = '<button type="button" class="tile" data-view="structure">' + icon("structure") +
            "<span>" + s.structure + "</span></button>";
        shadow.innerHTML = "<style>" + UI_CSS + "</style>" +
            '<div class="mask top" hidden></div><div class="mask bot" hidden></div><div class="ruler" hidden></div>' +
            '<div class="bubble" aria-hidden="true" hidden></div>' +
            '<div class="skip" dir="' + dir + '" role="navigation" aria-label="' + s.title + '" hidden>' +
            '<button type="button" data-go="main">' + s.skipMain + "</button>" +
            '<button type="button" data-go="structure">' + s.structure + "</button>" +
            '<button type="button" data-go="tools">' + s.title + "</button></div>" +
            '<div class="vkb" dir="ltr" role="group" aria-label="' + s.kbName + '" hidden></div>' +
            '<div class="w ' + side() + '" dir="' + dir + '" lang="' + lang() + '">' +
            '<div class="panel" id="p" role="dialog" aria-modal="false" aria-labelledby="t" hidden>' +
            '<div class="head"><h2 id="t" tabindex="-1">' + s.title + '</h2>' +
            '<button type="button" class="x" data-close aria-label="' + s.close + '">×</button></div>' +
            '<div class="body">' +
            "<h3>" + s.profiles + '</h3><div class="grid">' + prof + "</div>" +
            "<h3>" + s.text + "</h3>" +
            '<div class="size" role="group" aria-labelledby="fsl">' +
            '<button type="button" data-fs="-1" aria-label="' + s.smaller + '">−</button>' +
            '<div><b id="fsl">' + label("fontSize") + '</b><span class="val" data-fsv></span></div>' +
            '<button type="button" data-fs="1" aria-label="' + s.larger + '">+</button></div>' +
            groupHtml("text") +
            "<h3>" + s.color + "</h3>" + groupHtml("color") +
            COLOR_KEYS.map(function (c) { return pickHtml(c.k); }).join("") +
            "<h3>" + s.media + "</h3>" + groupHtml("media") +
            "<h3>" + s.read + "</h3>" + groupHtml("read") +
            '<p class="hint" data-speech-hint hidden>' + s.speechHint + "</p>" +
            "<h3>" + s.nav + "</h3>" + groupHtml("nav", structureTile) +
            '<p class="hint" data-kbd-hint hidden>' + s.kbdHint + "</p>" +
            "<h3>" + s.settings + "</h3>" +
            '<label class="sw"><input type="checkbox" role="switch" data-keep> ' + s.keepOpen + "</label>" +
            '<button type="button" class="reset" data-reset>' + s.reset + "</button>" +
            "</div>" +
            '<div class="view" data-structure hidden>' +
            '<div class="vhead"><button type="button" class="back" data-back>' + s.back + '</button><h3 id="st" tabindex="-1">' +
            s.structure + "</h3></div>" +
            '<div class="tabs" role="tablist">' +
            '<button type="button" role="tab" data-tab="headings" aria-selected="false">' + s.headings + "</button>" +
            '<button type="button" role="tab" data-tab="landmarks" aria-selected="false">' + s.landmarks + "</button>" +
            '<button type="button" role="tab" data-tab="links" aria-selected="false">' + s.linksTab + "</button></div>" +
            '<ul class="list" role="tabpanel" aria-labelledby="st" data-list></ul></div>' +
            credit + "</div>" +
            '<button type="button" class="toggle" aria-expanded="false" aria-controls="p" aria-label="' + s.open +
            '" title="' + s.title + '">' + ICON.mark + '<span class="dot" aria-hidden="true"></span></button>' +
            '<div class="sr" role="status" aria-live="polite" data-live></div>' +
            "</div>";
        els.w = shadow.querySelector(".w");
        els.panel = shadow.getElementById("p");
        els.body = shadow.querySelector(".body");
        els.view = shadow.querySelector("[data-structure]");
        els.list = shadow.querySelector("[data-list]");
        els.toggle = shadow.querySelector(".toggle");
        els.live = shadow.querySelector("[data-live]");
        els.maskTop = shadow.querySelector(".mask.top");
        els.maskBot = shadow.querySelector(".mask.bot");
        els.ruler = shadow.querySelector(".ruler");
        els.bubble = shadow.querySelector(".bubble");
        els.skip = shadow.querySelector(".skip");
        els.vkb = shadow.querySelector(".vkb");
        els.kbdHint = shadow.querySelector("[data-kbd-hint]");
        els.speechHint = shadow.querySelector("[data-speech-hint]");
        els.panel.hidden = !isOpen;
        els.toggle.setAttribute("aria-expanded", String(isOpen));
        vk.target = null;
        update();
        syncTools();
    }

    function update() {
        if (!shadow) return;
        var tiles = shadow.querySelectorAll(".tile[data-k]");
        for (var i = 0; i < tiles.length; i++) {
            var b = tiles[i], k = b.getAttribute("data-k"), v = state[k], d = DEF[k];
            b.setAttribute("aria-pressed", String(!!v));
            b.querySelector(".val").textContent = d.max > 1 ? valueText(k, v) : "";
            b.setAttribute("aria-label", label(k) + (d.max > 1 ? ": " + valueText(k, v) : ""));
            var dots = b.querySelectorAll(".dots i");
            for (var j = 0; j < dots.length; j++) dots[j].className = j < v ? "on" : "";
        }
        var ps = shadow.querySelectorAll(".tile[data-p]");
        for (var p = 0; p < ps.length; p++) ps[p].setAttribute("aria-pressed", String(state.profile === ps[p].getAttribute("data-p")));
        var sw = shadow.querySelectorAll(".swc");
        for (var c = 0; c < sw.length; c++) {
            sw[c].setAttribute("aria-pressed", String(state[sw[c].getAttribute("data-col")] === sw[c].getAttribute("data-hex")));
            sw[c].style.background = sw[c].getAttribute("data-hex");
        }
        COLOR_KEYS.forEach(function (ck) {
            var inp = shadow.querySelector('[data-col-in="' + ck.k + '"]');
            if (inp) inp.value = state[ck.k] || "#000000";
        });
        shadow.querySelector("[data-fsv]").textContent = valueText("fontSize", state.fontSize);
        shadow.querySelector('[data-fs="-1"]').disabled = state.fontSize <= DEF.fontSize.min;
        shadow.querySelector('[data-fs="1"]').disabled = state.fontSize >= DEF.fontSize.max;
        shadow.querySelector("[data-keep]").checked = state.keepOpen;
        els.toggle.className = "toggle" + (isDefault(state) ? "" : " changed");
    }

    function announce(msg) {
        if (!els.live) return;
        els.live.textContent = "";
        setTimeout(function () { if (els.live) els.live.textContent = msg; }, 30);
    }

    function commit(msg) {
        save();
        apply();
        update();
        if (msg) announce(msg);
    }

    function setLevel(k, v) {
        var d = DEF[k];
        if (!d) return;
        state[k] = Math.max(d.min || 0, Math.min(d.max, v | 0));
        commit(label(k) + ": " + valueText(k, state[k]));
    }

    function cycle(k) {
        var d = DEF[k];
        setLevel(k, state[k] >= d.max ? 0 : state[k] + 1);
    }

    function setColor(k, hex) {
        var known = COLOR_KEYS.some(function (c) { return c.k === k; });
        if (!known) return;
        hex = hex ? String(hex).toLowerCase() : "";
        if (hex && !HEX_RE.test(hex)) return;
        state[k] = hex;
        commit(L()[k] + ": " + (hex ? colorName(hex) : L().off));
    }

    function useProfile(p) {
        var keep = state.keepOpen;
        if (state.profile === p) {
            state = blank();
            state.keepOpen = keep;
            commit(L()[p][0] + ": " + L().off);
            return;
        }
        state = sanitize(PROFILES[p]);
        state.profile = p;
        state.keepOpen = keep;
        commit(L()[p][0] + ": " + L().on);
    }

    function reset() {
        var keep = state.keepOpen;
        state = blank();
        state.keepOpen = keep;
        commit(L().resetDone);
    }

    function open(view) {
        if (!shadow) return;
        isOpen = true;
        els.panel.hidden = false;
        els.toggle.setAttribute("aria-expanded", "true");
        if (view === "structure") showStructure("headings");
        else { showMain(); shadow.getElementById("t").focus(); }
    }
    function close(returnFocus) {
        if (!shadow || !isOpen) return;
        isOpen = false;
        els.panel.hidden = true;
        els.toggle.setAttribute("aria-expanded", "false");
        showMain();
        if (returnFocus) els.toggle.focus();
    }
    function showMain() {
        if (!els.view) return;
        els.view.hidden = true;
        els.body.hidden = false;
    }

    // ------------------------------------------------- page helpers (no layout lib)
    // jsdom and other layout-less hosts report no boxes at all; there, only
    // [hidden] / aria-hidden decide what counts as shown.
    function shown(el) {
        if (!el || !el.isConnected || (el.closest && el.closest('[hidden],[aria-hidden="true"]'))) return false;
        if (!el.getClientRects) return true;
        if (el.getClientRects().length) return true;
        return !root.getClientRects().length;
    }
    function isFocusable(el) {
        return el.tabIndex >= 0 && !el.disabled && shown(el);
    }
    function clean(t, max) {
        t = String(t || "").replace(/\s+/g, " ").trim();
        max = max || 300;
        return t.length > max ? t.slice(0, max - 1) + "…" : t;
    }
    function textOfEl(el) { return clean(el.innerText != null ? el.innerText : el.textContent, 2000); }
    function ownText(el) {
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true;
        return false;
    }
    // The nearest element that holds text of its own (a word under the pointer may
    // sit in a <span> or <b>; its line is the paragraph or link around it).
    var BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,[role=heading],td,th,dt,dd,blockquote,figcaption,caption,label,summary,a,button,legend,option";
    function textBlock(el) {
        if (!el || el.nodeType !== 1 || el === host) return null;
        var b = el.closest(BLOCKS);
        if (b && textOfEl(b)) return b;
        for (var n = el, i = 0; n && n !== document.body && i < 4; n = n.parentElement, i++) if (ownText(n)) return n;
        return null;
    }
    function imageOf(el) {
        return el && el.closest ? el.closest('img,input[type="image"],area,[role="img"]') : null;
    }
    function altOf(im) {
        var s = L();
        if (im.getAttribute("role") === "img" || im.tagName === "SVG" || im.tagName === "svg") {
            return clean(im.getAttribute("aria-label") || im.getAttribute("title")) || s.noAlt;
        }
        if (!im.hasAttribute("alt")) return clean(im.getAttribute("aria-label") || im.getAttribute("title")) || s.noAlt;
        return clean(im.getAttribute("alt")) || s.decorative;
    }
    function isArabic(t) {
        var a = (t.match(/[؀-ۿ]/g) || []).length, l = (t.match(/[A-Za-z]/g) || []).length;
        return a || l ? a >= l : lang() === "ar";
    }
    /** What a screen reader would call the element, near enough for reading aloud. */
    function nameOf(el) {
        var lb = el.getAttribute("aria-label");
        if (lb) return clean(lb);
        var by = el.getAttribute("aria-labelledby");
        if (by) {
            var parts = by.split(/\s+/).map(function (id) { var x = document.getElementById(id); return x ? textOfEl(x) : ""; });
            if (clean(parts.join(" "))) return clean(parts.join(" "));
        }
        if (el.labels && el.labels.length) return textOfEl(el.labels[0]);
        if (imageOf(el) === el) return altOf(el);
        return textOfEl(el) || clean(el.getAttribute("placeholder") || el.getAttribute("title") || el.value || "");
    }
    function inHost(e) {
        var path = e.composedPath ? e.composedPath() : [];
        return e.target === host || path.indexOf(host) !== -1;
    }
    /** Move to an element (focusing it, even when it is not focusable by itself). */
    function focusEl(el) {
        if (!el) return;
        if (!isFocusable(el)) {
            el.setAttribute("tabindex", "-1");
            el.setAttribute("data-nit-a11y-tabindex", "");
            var undo = function () {
                el.removeEventListener("blur", undo);
                if (!el.hasAttribute("data-nit-a11y-tabindex")) return;
                el.removeAttribute("tabindex");
                el.removeAttribute("data-nit-a11y-tabindex");
            };
            el.addEventListener("blur", undo);
        }
        if (el.scrollIntoView) { try { el.scrollIntoView({ block: "center" }); } catch (e) { el.scrollIntoView(); } }
        try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }

    // ---------------------------------------------------------- page structure
    var HEADINGS = "h1,h2,h3,h4,h5,h6,[role=heading]";
    var LANDMARKS = "header,nav,main,aside,footer,form[aria-label],form[aria-labelledby],section[aria-label],section[aria-labelledby]," +
        "[role=banner],[role=navigation],[role=main],[role=complementary],[role=contentinfo],[role=search],[role=region],[role=form]";
    var TAG_ROLE = { HEADER: "banner", NAV: "navigation", MAIN: "main", ASIDE: "complementary", FOOTER: "contentinfo", FORM: "form", SECTION: "region" };
    function roleOf(el) {
        var r = el.getAttribute("role");
        if (r) return r;
        // A <header>/<footer> inside an article or section is not a page landmark.
        if ((el.tagName === "HEADER" || el.tagName === "FOOTER") && el.parentElement &&
            el.parentElement.closest("article,aside,main,nav,section")) return "";
        return TAG_ROLE[el.tagName] || "";
    }
    function headingLevel(el) {
        var m = /^H([1-6])$/.exec(el.tagName);
        return m ? +m[1] : (parseInt(el.getAttribute("aria-level"), 10) || 2);
    }
    function collect(tab) {
        var s = L(), out = [], seen = {};
        if (tab === "headings") {
            Array.prototype.forEach.call(document.querySelectorAll(HEADINGS), function (el) {
                var t = nameOf(el);
                if (t && shown(el)) out.push({ el: el, text: clean(t, 120), kind: "H" + headingLevel(el), level: headingLevel(el) });
            });
        } else if (tab === "landmarks") {
            Array.prototype.forEach.call(document.querySelectorAll(LANDMARKS), function (el) {
                var r = roleOf(el);
                if (!r || !s.roles[r] || !shown(el)) return;
                var name = clean(el.getAttribute("aria-label") || "", 80);
                if (!name && el.getAttribute("aria-labelledby")) name = clean(nameOf(el), 80);
                out.push({ el: el, text: s.roles[r] + (name ? ": " + name : ""), kind: "" });
            });
        } else {
            Array.prototype.forEach.call(document.querySelectorAll("a[href]"), function (el) {
                if (out.length >= 300 || !shown(el)) return;
                var t = clean(nameOf(el), 120);
                if (!t) {
                    var im = el.querySelector("img[alt]");
                    t = im ? clean(im.getAttribute("alt"), 120) : "";
                }
                var href = el.getAttribute("href");
                if (!t) t = href;
                if (seen[t + "\n" + href]) return;
                seen[t + "\n" + href] = 1;
                var ext = el.host && el.host !== window.location.host;
                out.push({ el: el, text: t, kind: ext ? el.host : "" });
            });
        }
        return out;
    }
    var structItems = [];
    function showStructure(tab) {
        els.body.hidden = true;
        els.view.hidden = false;
        var tabs = shadow.querySelectorAll("[data-tab]");
        for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute("aria-selected", String(tabs[i].getAttribute("data-tab") === tab));
        structItems = collect(tab);
        var list = els.list;
        list.textContent = "";
        if (!structItems.length) {
            var none = document.createElement("li");
            none.className = "empty";
            none.textContent = L().none;
            list.appendChild(none);
        }
        structItems.forEach(function (it, n) {
            var li = document.createElement("li"), b = document.createElement("button"), t = document.createElement("span");
            b.type = "button";
            b.setAttribute("data-go-i", String(n));
            t.textContent = it.text;
            b.appendChild(t);
            if (it.kind) {
                var k = document.createElement("span");
                k.className = "kind";
                k.textContent = it.kind;
                b.appendChild(k);
            }
            if (it.level) b.style.marginInlineStart = (it.level - 1) * 12 + "px";
            li.appendChild(b);
            list.appendChild(li);
        });
        var title = shadow.getElementById("st");
        if (title) title.focus();
    }
    function goTo(el) {
        if (!el) return;
        if (!state.keepOpen) close(false);
        focusEl(el);
    }
    function mainEl() {
        return document.querySelector("main,[role=main]") || document.querySelector("#main,#content,#main-content") ||
            document.querySelector("h1");
    }
    function nextHeading(dir) {
        var list = collect("headings").map(function (it) { return it.el; });
        if (!list.length) return;
        var cur = document.activeElement, pick = null;
        if (!cur || cur === document.body || cur === host) pick = dir > 0 ? list[0] : list[list.length - 1];
        else if (dir > 0) {
            for (var i = 0; i < list.length && !pick; i++) {
                // FOLLOWING also covers headings inside the current element (e.g. after Alt+M on <main>).
                if (cur.compareDocumentPosition(list[i]) & 4) pick = list[i];
            }
            pick = pick || list[0];
        } else {
            for (var j = list.length - 1; j >= 0 && !pick; j--) {
                if (cur.compareDocumentPosition(list[j]) & 2) pick = list[j];
            }
            pick = pick || list[list.length - 1];
        }
        focusEl(pick);
        announce(nameOf(pick));
    }

    // ------------------------------------------------ reading mask and ruler
    var py = -1, px = 0;
    function drawMask() {
        if (!els.maskTop) return;
        var vh = window.innerHeight || root.clientHeight, y = py >= 0 ? py : vh / 2, half = 60;
        if (state.mask === 1) {
            els.maskTop.style.height = Math.max(0, Math.round(y - half)) + "px";
            els.maskBot.style.height = Math.max(0, Math.round(vh - y - half)) + "px";
        } else if (state.mask === 2) {
            els.ruler.style.top = Math.round(y + 14) + "px";
        }
    }

    // ------------------------------------------- magnifier and image descriptions
    var bubbleFor = null;
    function hideBubble() {
        bubbleFor = null;
        if (els.bubble) els.bubble.hidden = true;
    }
    function showBubble(text, kind, x, y) {
        var b = els.bubble;
        if (!b) return;
        b.textContent = text;
        b.className = "bubble " + kind;
        b.dir = isArabic(text) ? "rtl" : "ltr";
        b.hidden = false;
        var r = b.getBoundingClientRect(), vw = root.clientWidth || window.innerWidth, vh = window.innerHeight;
        var left = x + 16, top = y + 24;
        if (left + r.width > vw - 8) left = Math.max(8, Math.min(x - 16 - r.width, vw - 8 - r.width));
        if (top + r.height > vh - 8) top = Math.max(8, y - 16 - r.height);
        b.style.left = Math.round(left) + "px";
        b.style.top = Math.round(top) + "px";
    }
    function bubbleAt(target, x, y) {
        if (!target || target.nodeType !== 1 || target === host) return hideBubble();
        var im = state.altText ? imageOf(target) : null;
        if (im) { bubbleFor = im; return showBubble(altOf(im), "alt", x, y); }
        if (!state.magnify) return hideBubble();
        var blk = textBlock(target);
        var t = blk ? clean(textOfEl(blk), 300) : "";
        if (!t) return hideBubble();
        if (bubbleFor === blk && !els.bubble.hidden) return showBubble(els.bubble.textContent, "mag", x, y);
        bubbleFor = blk;
        showBubble(t, "mag", x, y);
    }

    function onPointerMove(e) {
        if (!(state.mask || state.magnify || state.altText)) return;
        px = e.clientX;
        py = e.clientY;
        if (state.mask) drawMask();
        if (state.magnify || state.altText) bubbleAt(e.target, px, py);
    }

    // -------------------------------------------------------------- read aloud
    var reading = null, ourSpeech = false, selSpokenAt = 0, lastKeyAt = 0;
    function markReading(el) {
        if (reading && reading.removeAttribute) reading.removeAttribute("data-nit-a11y-reading");
        reading = el || null;
        if (reading) reading.setAttribute("data-nit-a11y-reading", "");
    }
    function pickVoice(l) {
        var ss = window.speechSynthesis, vs = ss && ss.getVoices ? ss.getVoices() : [];
        var match = vs.filter(function (v) { return String(v.lang || "").toLowerCase().indexOf(l) === 0; });
        return match.filter(function (v) { return v.localService; })[0] || match[0] || null;
    }
    function speak(text, el) {
        text = clean(text, 4000);
        if (!text || !canSpeak()) return;
        var ss = window.speechSynthesis;
        ss.cancel();
        var u = new window.SpeechSynthesisUtterance(text), ar = isArabic(text);
        u.lang = ar ? "ar-SA" : "en-US";
        var v = pickVoice(ar ? "ar" : "en");
        if (v) u.voice = v;
        u.rate = state.speech === 2 ? 0.7 : 1;
        markReading(el);
        u.onend = u.onerror = function () { if (reading === el) markReading(null); ourSpeech = false; };
        ourSpeech = true;
        ss.speak(u);
    }
    function stopSpeech() {
        if (ourSpeech && window.speechSynthesis) window.speechSynthesis.cancel();
        ourSpeech = false;
        markReading(null);
    }
    function onPointerUp(e) {
        if (!state.speech || inHost(e)) return;
        setTimeout(function () {
            var sel = window.getSelection ? String(window.getSelection()) : "";
            if (clean(sel).length > 1) {
                selSpokenAt = Date.now();
                speak(sel, null);
            }
        }, 0);
    }
    function onPageClick(e) {
        var opener = e.target && e.target.closest ? e.target.closest("[data-nit-a11y-open]") : null;
        if (opener) { e.preventDefault(); open(); return; }
        if (!state.speech || inHost(e) || Date.now() - selSpokenAt < 500) return;
        // A click that ends a text selection: pointerup reads the selection instead.
        if (window.getSelection && clean(String(window.getSelection())).length > 1) return;
        var im = imageOf(e.target);
        if (im) return speak(altOf(im), im);
        var blk = textBlock(e.target);
        if (blk) speak(textOfEl(blk), blk);
    }

    // --------------------------------------------------- on-screen keyboard
    var VK = {
        en: [["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
            ["a", "s", "d", "f", "g", "h", "j", "k", "l", "'"], ["z", "x", "c", "v", "b", "n", "m", ",", ".", "@"]],
        enShift: [["!", "?", "#", "$", "%", "&", "*", "(", ")", "-"], ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
            ["A", "S", "D", "F", "G", "H", "J", "K", "L", "\""], ["Z", "X", "C", "V", "B", "N", "M", "_", "/", ":"]],
        ar: [["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج"],
            ["ش", "س", "ي", "ب", "ل", "ا", "ت", "ن", "م", "ك", "ط"], ["ء", "ئ", "ؤ", "ر", "ى", "ة", "و", "ز", "ظ", "د", "ذ"]],
        arShift: [["َ", "ً", "ُ", "ٌ", "ِ", "ٍ", "ّ", "ْ", "ـ"], ["آ", "أ", "إ", "لا", "لأ", "لإ", "لآ"],
            ["،", "؛", "؟", ".", "!", "-", "@", "(", ")"], ["١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩", "٠"]]
    };
    var vk = { target: null, lang: "en", shift: false };
    function editable(el) {
        if (!el || el.nodeType !== 1 || el === host || el.disabled || el.readOnly) return false;
        if (el.tagName === "TEXTAREA") return true;
        if (el.tagName === "INPUT") return /^(text|search|email|url|tel|password|number)$/.test(el.type || "text");
        var ce = el.getAttribute("contenteditable");
        return el.isContentEditable === true || ce === "" || ce === "true" || ce === "plaintext-only";
    }
    function isCE(el) { return el.tagName !== "INPUT" && el.tagName !== "TEXTAREA"; }
    function drawVkb() {
        var box = els.vkb, s = L();
        if (!box) return;
        box.textContent = "";
        var rows = VK[vk.lang + (vk.shift ? "Shift" : "")];
        function key(txt, attrs, cls) {
            var b = document.createElement("button");
            b.type = "button";
            b.textContent = txt;
            if (cls) b.className = cls;
            for (var a in attrs) if (Object.prototype.hasOwnProperty.call(attrs, a)) b.setAttribute(a, attrs[a]);
            return b;
        }
        rows.forEach(function (r) {
            var row = document.createElement("div");
            row.className = "row";
            if (/[\u0621-\u064A]/.test(r.join(""))) row.dir = "rtl"; // letters right-to-left, digits as usual
            r.forEach(function (ch) { row.appendChild(key(ch, { "data-vk": ch, lang: vk.lang })); });
            box.appendChild(row);
        });
        var last = document.createElement("div");
        last.className = "row";
        last.appendChild(key("⇧", { "data-vk-cmd": "shift", "aria-label": s.shift, "aria-pressed": String(vk.shift) }, "mod"));
        last.appendChild(key(vk.lang === "ar" ? "EN" : "ع", { "data-vk-cmd": "lang", "aria-label": vk.lang === "ar" ? "English" : "عربي" }, "mod"));
        last.appendChild(key(s.space, { "data-vk-cmd": "space" }, "wide"));
        last.appendChild(key("⌫", { "data-vk-cmd": "back", "aria-label": s.backspace }, "mod"));
        last.appendChild(key("⏎", { "data-vk-cmd": "enter", "aria-label": s.enter }, "mod"));
        last.appendChild(key("×", { "data-vk-cmd": "hide", "aria-label": s.hideKb }, "mod"));
        box.appendChild(last);
    }
    function showVkb(el) {
        if (!els.vkb) return;
        if (vk.target !== el) {
            var l = el.closest("[lang]");
            vk.lang = ((l && l.getAttribute("lang")) || lang()).slice(0, 2).toLowerCase() === "ar" ? "ar" : "en";
            vk.shift = false;
        }
        vk.target = el;
        drawVkb();
        els.vkb.hidden = false;
        // Never cover the field being typed into: scroll it up above the keyboard.
        var kr = els.vkb.getBoundingClientRect(), fr = el.getBoundingClientRect();
        if (kr.height && fr.bottom > kr.top - 8 && window.scrollBy) window.scrollBy(0, fr.bottom - kr.top + 16);
    }
    function hideVkb() {
        vk.target = null;
        if (els.vkb) els.vkb.hidden = true;
    }
    function setNativeValue(el, v) {
        var proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        var d = Object.getOwnPropertyDescriptor(proto, "value");
        // The prototype's setter, so React and friends see a real change (onChange fires).
        if (d && d.set) d.set.call(el, v);
        else el.value = v;
    }
    function fire(el) {
        var ev;
        try { ev = new window.InputEvent("input", { bubbles: true }); } catch (e) { ev = new window.Event("input", { bubbles: true }); }
        el.dispatchEvent(ev);
    }
    function exec(cmd, arg) {
        if (typeof document.execCommand !== "function") return false;
        try { return document.execCommand(cmd, false, arg); } catch (e) { return false; }
    }
    function typeText(t) {
        var el = vk.target;
        if (!el || !el.isConnected) return hideVkb();
        if (document.activeElement !== el) el.focus();
        if (exec("insertText", t)) return;
        if (isCE(el)) {
            var sel = window.getSelection();
            if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
                var r = sel.getRangeAt(0), tn = document.createTextNode(t);
                r.deleteContents();
                r.insertNode(tn);
                r.setStartAfter(tn);
                r.collapse(true);
                sel.removeAllRanges();
                sel.addRange(r);
            } else el.appendChild(document.createTextNode(t));
            return fire(el);
        }
        var v = el.value || "", a = null, b = null;
        try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* email/number: no selection API */ }
        if (a == null) a = b = v.length;
        setNativeValue(el, v.slice(0, a) + t + v.slice(b));
        try { el.setSelectionRange(a + t.length, a + t.length); } catch (e) { /* see above */ }
        fire(el);
    }
    function backspace() {
        var el = vk.target;
        if (!el || !el.isConnected) return hideVkb();
        if (document.activeElement !== el) el.focus();
        if (exec("delete")) return;
        if (isCE(el)) {
            var sel = window.getSelection();
            if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
                var r = sel.getRangeAt(0);
                if (r.collapsed && r.startContainer.nodeType === 3 && r.startOffset > 0) r.setStart(r.startContainer, r.startOffset - 1);
                r.deleteContents();
            } else if (el.lastChild && el.lastChild.nodeType === 3) {
                el.lastChild.nodeValue = el.lastChild.nodeValue.slice(0, -1);
            }
            return fire(el);
        }
        var v = el.value || "", a = null, b = null;
        try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* no selection API */ }
        if (a == null) a = b = v.length;
        if (a === b && a > 0) a -= 1;
        setNativeValue(el, v.slice(0, a) + v.slice(b));
        try { el.setSelectionRange(a, a); } catch (e) { /* see above */ }
        fire(el);
    }
    function enter() {
        var el = vk.target;
        if (!el) return;
        if (el.tagName === "INPUT") {
            var f = el.form;
            if (f) { if (f.requestSubmit) f.requestSubmit(); else f.submit(); }
            return;
        }
        if (isCE(el) && exec("insertParagraph")) return;
        typeText("\n");
    }
    function onVkCmd(cmd) {
        if (cmd === "shift") vk.shift = !vk.shift;
        else if (cmd === "lang") { vk.lang = vk.lang === "ar" ? "en" : "ar"; vk.shift = false; }
        else if (cmd === "space") typeText(" ");
        else if (cmd === "back") backspace();
        else if (cmd === "enter") enter();
        else if (cmd === "hide") return hideVkb();
        drawVkb();
    }

    // ----------------------------------------------------- keyboard navigation
    function atStart() {
        var a = document.activeElement;
        return !a || a === document.body || a === root;
    }
    function showSkip() {
        if (!els.skip) return;
        els.skip.hidden = false;
        els.skip.querySelector("button").focus();
    }
    function onKey(e) {
        lastKeyAt = Date.now();
        if (e.key === "Escape") {
            if (ourSpeech) stopSpeech();
            hideBubble();
            if (els.skip && !els.skip.hidden) els.skip.hidden = true;
        }
        if (!state.keyboard) return;
        if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && atStart()) {
            e.preventDefault();
            showSkip();
            return;
        }
        if (!e.altKey || e.ctrlKey || e.metaKey) return;
        // e.code: the key's place, whatever the layout (Arabic) or the ⌥ character.
        var c = e.code || "";
        if (c === "KeyM") { e.preventDefault(); goTo(mainEl()); }
        else if (c === "KeyH") { e.preventDefault(); nextHeading(e.shiftKey ? -1 : 1); }
        else if (c === "KeyS") { e.preventDefault(); open("structure"); }
        else if (c === "KeyA") { e.preventDefault(); if (isOpen) close(true); else open(); }
    }
    function onFocusIn(e) {
        var t = e.target;
        if (!t || t === host || t.nodeType !== 1) return;
        if (state.mask) {
            var r = t.getBoundingClientRect ? t.getBoundingClientRect() : null;
            if (r && (r.width || r.height)) { py = r.top + r.height / 2; drawMask(); }
        }
        if (state.vkb) {
            if (editable(t)) showVkb(t);
            else if (vk.target) hideVkb();
        }
        if (state.speech && Date.now() - lastKeyAt < 700) speak(nameOf(t), t);
    }

    function syncTools() {
        if (!els.maskTop) return;
        els.maskTop.hidden = els.maskBot.hidden = state.mask !== 1;
        els.ruler.hidden = state.mask !== 2;
        if (state.mask) drawMask();
        if (!state.magnify && !state.altText) hideBubble();
        if (!state.speech && ourSpeech) stopSpeech();
        if (!state.vkb) hideVkb();
        else if (!vk.target && editable(document.activeElement)) showVkb(document.activeElement);
        if (!state.keyboard) els.skip.hidden = true;
        els.kbdHint.hidden = !state.keyboard;
        els.speechHint.hidden = !state.speech;
    }

    function onClick(e) {
        var t = e.target.closest ? e.target.closest("button,input") : null;
        if (!t) return;
        if (t === els.toggle) return isOpen ? close(true) : open();
        if (t.hasAttribute("data-close")) return close(true);
        if (t.hasAttribute("data-reset")) return reset();
        if (t.hasAttribute("data-keep")) { state.keepOpen = t.checked; return commit(); }
        if (t.hasAttribute("data-fs")) return setLevel("fontSize", state.fontSize + Number(t.getAttribute("data-fs")));
        if (t.hasAttribute("data-p")) return useProfile(t.getAttribute("data-p"));
        if (t.hasAttribute("data-k")) return cycle(t.getAttribute("data-k"));
        if (t.hasAttribute("data-col")) {
            var k = t.getAttribute("data-col"), hex = t.getAttribute("data-hex");
            return setColor(k, state[k] === hex ? "" : hex);
        }
        if (t.hasAttribute("data-col-off")) return setColor(t.getAttribute("data-col-off"), "");
        if (t.hasAttribute("data-view")) return showStructure("headings");
        if (t.hasAttribute("data-tab")) return showStructure(t.getAttribute("data-tab"));
        if (t.hasAttribute("data-back")) { showMain(); return shadow.getElementById("t").focus(); }
        if (t.hasAttribute("data-go-i")) { var it = structItems[+t.getAttribute("data-go-i")]; return goTo(it && it.el); }
        if (t.hasAttribute("data-go")) {
            var go = t.getAttribute("data-go");
            els.skip.hidden = true;
            if (go === "main") return goTo(mainEl());
            return open(go === "structure" ? "structure" : undefined);
        }
        if (t.hasAttribute("data-vk")) {
            typeText(t.getAttribute("data-vk"));
            if (vk.shift) { vk.shift = false; drawVkb(); }
            return;
        }
        if (t.hasAttribute("data-vk-cmd")) return onVkCmd(t.getAttribute("data-vk-cmd"));
    }

    function num(name, dflt) {
        var n = parseInt(opt(name, String(dflt)), 10);
        return isNaN(n) ? dflt : n;
    }
    function setPlacement() {
        host.style.setProperty("--x", (placed ? placed.x : num("offset", 20)) + "px");
        host.style.setProperty("--b", (placed ? placed.b : num("bottom", 20)) + "px");
        if (placed) host.style.setProperty("--s", placed.s + "px");
        else host.style.removeProperty("--s");
        if (els.w) els.w.className = "w " + side();
    }

    // data-beside: stand next to another floating button (same row, same height,
    // on the side of it facing the middle of the screen) and follow it around.
    var besideEl = null, besideObs = null;
    function placeBeside() {
        var sel = opt("beside", "");
        if (!sel || !host) return;
        var el = null;
        try { el = document.querySelector(sel); } catch (e) { /* bad selector: ignore */ }
        if (el !== besideEl) {
            if (besideObs) besideObs.disconnect();
            besideObs = null;
            besideEl = el;
            if (el && window.MutationObserver) {
                besideObs = new MutationObserver(placeBeside);
                besideObs.observe(el, { attributes: true, attributeFilter: ["style", "class", "hidden"] });
            }
        }
        var r = el && el.isConnected ? el.getBoundingClientRect() : null;
        var next = null;
        if (r && r.width && r.height) {
            var vw = root.clientWidth || window.innerWidth, vh = root.clientHeight || window.innerHeight;
            var size = Math.max(44, Math.min(64, Math.round(r.height)));
            var gap = num("gap", 12);
            var onLeft = r.left + r.width / 2 < vw / 2;
            next = {
                side: onLeft ? "left" : "right",
                x: Math.round(onLeft ? r.right + gap : vw - r.left + gap),
                b: Math.max(0, Math.round(vh - r.bottom + (r.height - size) / 2)),
                s: size
            };
        }
        if (JSON.stringify(next) === JSON.stringify(placed)) return;
        placed = next;
        setPlacement();
    }

    // The other button can move with no change of its own: a parent's class moves
    // it (a side drawer opening pushes it along). Look again after a click and
    // after a CSS transition — once on the next frame, once when it has settled.
    var followTimer = null;
    function followSoon() {
        if (!besideEl) return;
        (window.requestAnimationFrame || setTimeout)(placeBeside);
        clearTimeout(followTimer);
        followTimer = setTimeout(placeBeside, 400);
    }

    function mount() {
        if (host || !document.body) return;
        host = document.createElement("div");
        host.id = "nit-a11y-host";
        var col = colors();
        host.style.setProperty("--c", col.c);
        host.style.setProperty("--g", col.g);
        host.style.setProperty("--gh", col.gh);
        shadow = host.attachShadow({ mode: "open" });
        shadow.addEventListener("click", onClick);
        shadow.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && isOpen) { e.stopPropagation(); close(true); }
        });
        // Keys of the on-screen keyboard must not take the focus from the field.
        shadow.addEventListener("mousedown", function (e) {
            if (e.target.closest && e.target.closest(".vkb")) e.preventDefault();
        });
        shadow.addEventListener("input", function (e) {
            var t = e.target;
            if (t && t.hasAttribute && t.hasAttribute("data-col-in")) setColor(t.getAttribute("data-col-in"), t.value);
        });
        shadow.addEventListener("focusout", function (e) {
            if (els.skip && !els.skip.hidden && !els.skip.contains(e.relatedTarget)) els.skip.hidden = true;
        });
        on(document, "keydown", function (e) {
            if (e.key === "Escape" && isOpen && !state.keepOpen) close(false);
        });
        on(document, "pointerdown", function (e) {
            if (!isOpen || state.keepOpen) return;
            var path = e.composedPath ? e.composedPath() : [];
            if (path.indexOf(host) === -1) close(false);
        }, true);
        on(document, "click", onPageClick);
        on(document, "keydown", onKey, true);
        on(document, "pointermove", onPointerMove, true);
        on(document, "pointerup", onPointerUp, true);
        on(document, "focusin", onFocusIn, true);
        on(window, "scroll", function () { if (bubbleFor) hideBubble(); }, true);
        render();
        setPlacement();
        syncInvert();
        document.body.appendChild(host);
        ensureSvg();
        placeBeside();
        on(window, "resize", placeBeside);
        on(document, "click", followSoon, true);
        on(document, "transitionend", followSoon, true);
        // A framework re-render (e.g. React hydration) may drop nodes it did not
        // create; put ours back. Language/direction switches re-render the labels.
        watch(document.body, { childList: true }, function () {
            if (!host.isConnected && document.body) document.body.appendChild(host);
            if (!document.getElementById("nit-a11y-css")) apply();
            if (state.colorBlind) ensureSvg();
            placeBeside(); // the element to stand beside may arrive late (lazy widgets)
        });
        watch(document.head, { childList: true }, function () {
            if (!document.getElementById("nit-a11y-css") || !document.getElementById("nit-a11y-vars")) apply();
        });
        watch(root, { attributes: true, attributeFilter: ["lang", "dir"] }, function () { render(); });
    }

    /** Take the widget off the page completely (the saved choices stay saved). */
    function destroy() {
        offs.forEach(function (off) { off(); });
        offs = [];
        stopSpeech();
        if (mediaObserver) { mediaObserver.disconnect(); mediaObserver = null; }
        if (besideObs) { besideObs.disconnect(); besideObs = null; }
        clearTimeout(followTimer);
        besideEl = placed = null;
        ["nit-a11y-host", "nit-a11y-css", "nit-a11y-vars", "nit-a11y-svg"].forEach(function (id) {
            var el = document.getElementById(id);
            if (el && el.parentNode) el.parentNode.removeChild(el);
        });
        Array.prototype.forEach.call(document.querySelectorAll("[data-nit-a11y-tabindex]"), function (el) {
            el.removeAttribute("tabindex");
            el.removeAttribute("data-nit-a11y-tabindex");
        });
        root.removeAttribute(ATTR);
        host = shadow = null;
        els = {};
        vk.target = null;
        isOpen = false;
        delete window.NitA11y;
        window.__nitA11yBoot = false;
    }

    // -------------------------------------------------------------------- run
    // The button goes up as soon as the HTML is parsed, not at window "load": one
    // slow image or third-party script would otherwise keep it off the page. It is
    // appended at the end of <body>, which React's hydration leaves alone.
    function start() {
        if (started) return;
        started = true;
        apply();
        if (document.readyState === "loading") {
            on(document, "DOMContentLoaded", function () { apply(); mount(); });
        } else mount();
        if (document.readyState !== "complete") {
            on(window, "load", function () { if (state.fontSize) apply(); }); // re-measure with all CSS in
        }
        window.NitA11y = api;
    }
    var started = false;

    var api = {
        version: VERSION,
        open: function (view) { open(view === "structure" ? view : undefined); },
        close: function () { close(false); },
        reset: reset,
        set: setLevel,
        color: setColor,
        profile: useProfile,
        destroy: destroy,
        getState: function () { return JSON.parse(JSON.stringify(state)); }
    };

    // ---------------------------------------------------------------- licence
    // Where we may run is decided on our server (docs/A11Y_WIDGET_SAAS.md). The answer is
    // kept in localStorage as {ok, until, checkedAt, options}.
    var LIC_KEY = "nit_a11y_lic_v1";
    var FRESH_MS = 60 * 60 * 1000;       // a stored approval is used without asking first
    var GRACE_MS = 24 * 60 * 60 * 1000;  // ...and when our server cannot be reached
    var API = (function () {
        try { return script && script.src ? new URL(script.src, document.baseURI).origin + "/api/widgets/a11y/license" : ""; }
        catch (e) { return ""; }
    })();

    function readLicense() {
        try {
            var v = JSON.parse(window.localStorage.getItem(LIC_KEY) || "null");
            if (!v || v.ok !== true || typeof v.checkedAt !== "number") return null;
            if (v.until != null && !(Date.parse(v.until) > Date.now())) return null; // its term is over
            return v;
        } catch (e) { return null; }
    }
    function storeLicense(v) {
        try {
            if (v) window.localStorage.setItem(LIC_KEY, JSON.stringify(v));
            else window.localStorage.removeItem(LIC_KEY);
        } catch (e) { /* private mode: the answer lasts for this page */ }
    }
    function cleanOptions(o) {
        var out = {};
        if (o && typeof o === "object") {
            Object.keys(o).forEach(function (k) { if (typeof o[k] === "string") out[k] = o[k]; });
        }
        return out;
    }

    /** Ask the server. Calls back with "ok" (+ the record), "no" (refused) or "down" (no usable answer). */
    function ask(done) {
        if (!API || !window.fetch) return done("down");
        var ctl = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
        window.fetch(API, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store", signal: ctl ? ctl.signal : undefined })
            .then(function (res) {
                return res.json().then(function (body) { return { status: res.status, body: body }; });
            })
            .then(function (r) {
                clearTimeout(timer);
                if (r.status === 200 && r.body && r.body.ok === true) {
                    done("ok", { ok: true, until: typeof r.body.until === "string" ? r.body.until : null,
                        checkedAt: Date.now(), options: cleanOptions(r.body.options) });
                } else if (r.status === 403 && r.body && r.body.ok === false) done("no");
                else done("down");
            })
            .catch(function () { clearTimeout(timer); done("down"); });
    }

    function boot() {
        var saved = readLicense();
        if (saved && Date.now() - saved.checkedAt < FRESH_MS) {
            // Approved a moment ago: run at once (no flash of the plain page), confirm in the background.
            serverOpts = cleanOptions(saved.options);
            start();
            ask(function (kind, rec) {
                if (kind === "ok") storeLicense(rec);
                else if (kind === "no") { storeLicense(null); destroy(); }
            });
            return;
        }
        ask(function (kind, rec) {
            if (kind === "ok") { storeLicense(rec); serverOpts = rec.options; start(); }
            else if (kind === "no") { storeLicense(null); window.__nitA11yBoot = false; }
            else if (saved && Date.now() - saved.checkedAt < GRACE_MS) { serverOpts = cleanOptions(saved.options); start(); }
            else window.__nitA11yBoot = false;
        });
    }
    window.__nitA11yBoot = true;
    boot();
})(window, document);
