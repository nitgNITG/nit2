/*!
 * N.I.T accessibility widget (nit-a11y) — https://nitg-eg.com/widgets/a11y.js
 *
 * One line on any site:
 *   <script src="https://nitg-eg.com/widgets/a11y.js" defer></script>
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
 * How it works: every choice is a token in <html data-nit-a11y="…">, styled by
 * one injected stylesheet; filters and the text-size factor are CSS variables.
 * Choices are kept in localStorage ("nit_a11y_v1") for that site. The panel
 * lives in a Shadow DOM so the site's CSS cannot reach it, and nothing the
 * site's framework owns (class, style) is written. Docs: docs/A11Y_WIDGET.md.
 */
(function (window, document) {
    "use strict";
    if (window.NitA11y && window.NitA11y.version) return; // loaded twice

    var VERSION = "1.0.0";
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
    function opt(name, dflt) {
        var v = script && script.getAttribute("data-" + name);
        return v == null || v === "" ? dflt : v;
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
        { k: "video", t: "video", max: 1, g: "media" }
    ];
    var DEF = {};
    DEFS.forEach(function (d) { DEF[d.k] = d; });

    var FONT_K = { "-1": 0.9, 1: 1.12, 2: 1.25, 3: 1.4 };
    var PROFILES = {
        seizure: { motion: 1, saturation: 1, video: 1 },
        lowVision: { fontSize: 2, bold: 1, contrast: 1, cursor: 1 },
        dyslexia: { font: 2, letterSpacing: 1, wordSpacing: 1, lineHeight: 2 }
    };

    function blank() {
        var s = { keepOpen: false, profile: "" };
        DEFS.forEach(function (d) { s[d.k] = 0; });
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
        s.keepOpen = raw.keepOpen === true;
        s.profile = Object.prototype.hasOwnProperty.call(PROFILES, raw.profile) ? raw.profile : "";
        return s;
    }
    function isDefault(s) {
        return DEFS.every(function (d) { return !s[d.k]; });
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
        if (filterValue(s)) out.push("filter");
        return out;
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
        styleEl("nit-a11y-vars").textContent = vars ? "html{" + vars + "}" : "";
        if (state.colorBlind) ensureSvg();
        syncInvert();
        syncMedia();
    }
    // Under dark contrast the whole page is inverted; the button and panel invert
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
            settings: "إعدادات", keepOpen: "لا تغلق الأداة عند النقر خارجها", reset: "إعادة ضبط الكل",
            resetDone: "تمت إعادة ضبط كل التعديلات", off: "إيقاف", on: "مفعّل", credit: "بواسطة",
            smaller: "تصغير النص", larger: "تكبير النص",
            seizure: ["آمن لنوبات الصرع", "بدون وميض وألوان أهدأ"],
            lowVision: ["ضعف الرؤية", "نص أكبر وتباين أعلى"],
            dyslexia: ["صعوبات القراءة", "خط وتباعد أسهل للقراءة"],
            fontSize: "حجم النص", bold: "خط عريض", font: ["خط مقروء", "مقروء", "دسليكسيا"],
            letterSpacing: ["تباعد الحروف", "قليل", "متوسط", "كبير"],
            wordSpacing: ["تباعد الكلمات", "قليل", "متوسط", "كبير"],
            lineHeight: ["تباعد الأسطر", "قليل", "متوسط", "كبير"],
            align: ["محاذاة النص", "للبداية", "توسيط", "ضبط"], links: "تمييز الروابط",
            contrast: ["التباين", "عالٍ", "داكن"],
            saturation: ["تشبع الألوان", "منخفض", "عالٍ", "أبيض وأسود"],
            colorBlind: ["عمى الألوان", "الأحمر", "الأخضر", "الأزرق"],
            motion: "إيقاف الحركة", cursor: ["مؤشر كبير", "داكن", "فاتح"], images: "إخفاء الصور",
            mute: "كتم الأصوات", video: "إيقاف تشغيل الفيديو التلقائي"
        },
        en: {
            title: "Accessibility", open: "Open accessibility tools", close: "Close",
            profiles: "Profiles", text: "Text", color: "Colour and contrast", media: "Motion and media",
            settings: "Settings", keepOpen: "Keep open when I click outside", reset: "Reset all",
            resetDone: "All adjustments reset", off: "Off", on: "On", credit: "by",
            smaller: "Smaller text", larger: "Larger text",
            seizure: ["Seizure safe", "No flashing, calmer colours"],
            lowVision: ["Low vision", "Bigger text, more contrast"],
            dyslexia: ["Dyslexia", "Easier font and spacing"],
            fontSize: "Text size", bold: "Bold text", font: ["Readable font", "Readable", "Dyslexia"],
            letterSpacing: ["Letter spacing", "Small", "Medium", "Large"],
            wordSpacing: ["Word spacing", "Small", "Medium", "Large"],
            lineHeight: ["Line height", "Small", "Medium", "Large"],
            align: ["Text align", "Start", "Centre", "Justify"], links: "Highlight links",
            contrast: ["Contrast", "High", "Dark"],
            saturation: ["Saturation", "Low", "High", "Greyscale"],
            colorBlind: ["Colour blindness", "Red-blind", "Green-blind", "Blue-blind"],
            motion: "Stop animations", cursor: ["Big cursor", "Dark", "Light"], images: "Hide images",
            mute: "Mute sounds", video: "Stop autoplay video"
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
        video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3M3 3l18 18"/>'
    };
    function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[k] + "</svg>"; }

    // --------------------------------------------------------------------- UI
    var UI_CSS =
        ":host{all:initial}*{box-sizing:border-box}" +
        ".w{position:fixed;z-index:2147483000;bottom:var(--b);font:14px/1.4 system-ui,-apple-system,'Segoe UI',Tahoma,'Noto Sans Arabic',Arial,sans-serif;color:#1F2A27}" +
        ".w.left{left:var(--x)}.w.right{right:var(--x)}" +
        ".toggle{position:relative;width:var(--s,56px);height:var(--s,56px);padding:0;border-radius:50%;border:2px solid #fff;background:var(--g);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.28)}" +
        ".toggle svg{width:100%;height:100%}" +
        ".toggle .dot{position:absolute;top:0;right:0;width:14px;height:14px;border-radius:50%;background:#ffbf47;border:2px solid #fff;display:none}" +
        ".toggle.changed .dot{display:block}" +
        "button:focus-visible,input:focus-visible,a:focus-visible,h2:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}" +
        ".panel{position:absolute;bottom:calc(var(--s,56px) + 12px);width:min(390px,calc(100vw - 24px));max-height:min(680px,calc(100vh - var(--b) - 84px));overflow:auto;background:#fff;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.3)}" +
        ".left .panel{left:0}.right .panel{right:0}.panel[hidden]{display:none}" +
        ":host([data-inv]) .toggle,:host([data-inv]) .panel{filter:invert(1) hue-rotate(180deg)}" +
        "@media (max-width:480px){.w .panel{position:fixed;left:12px;right:12px;width:auto;bottom:calc(var(--b) + var(--s,56px) + 12px)}}" +
        "@media (prefers-reduced-motion:no-preference){.panel{animation:pop .15s ease-out}}@keyframes pop{from{opacity:0;transform:translateY(8px)}}" +
        ".head{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;background:var(--gh);color:#fff}" +
        "h2{margin:0;font-size:17px;font-weight:700}" +
        ".x{width:36px;height:36px;border:0;border-radius:8px;background:rgba(255,255,255,.15);color:#fff;font-size:22px;line-height:1;cursor:pointer}" +
        ".body{padding:4px 16px 16px}" +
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
        ".sw{display:flex;align-items:center;gap:10px;padding:8px 0;cursor:pointer;font-size:13px}" +
        ".sw input{width:20px;height:20px;accent-color:var(--c);margin:0}" +
        ".reset{width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;background:#1F2A27;color:#fff;font:inherit;font-weight:700;cursor:pointer}" +
        ".foot{padding:0 16px 12px;text-align:center;font-size:11px;color:#5d6d69}.foot a{color:inherit}" +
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
    function groupHtml(g) {
        return '<div class="grid">' + DEFS.filter(function (d) { return d.g === g && d.k !== "fontSize"; })
            .map(function (d) { return tileHtml(d.k); }).join("") + "</div>";
    }

    function render() {
        var s = L(), dir = lang() === "ar" ? "rtl" : "ltr";
        var prof = Object.keys(PROFILES).map(function (p) {
            return '<button type="button" class="tile" data-p="' + p + '" aria-pressed="false">' + icon(p) +
                "<span>" + s[p][0] + '</span><span class="desc">' + s[p][1] + "</span></button>";
        }).join("");
        var credit = opt("credit", "on") === "off" ? "" :
            '<div class="foot">' + s.credit + ' <a href="https://nitg-eg.com" target="_blank" rel="noopener">N.I.T</a></div>';
        shadow.innerHTML = "<style>" + UI_CSS + "</style>" +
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
            "<h3>" + s.media + "</h3>" + groupHtml("media") +
            "<h3>" + s.settings + "</h3>" +
            '<label class="sw"><input type="checkbox" role="switch" data-keep> ' + s.keepOpen + "</label>" +
            '<button type="button" class="reset" data-reset>' + s.reset + "</button>" +
            "</div>" + credit + "</div>" +
            '<button type="button" class="toggle" aria-expanded="false" aria-controls="p" aria-label="' + s.open +
            '" title="' + s.title + '">' + ICON.mark + '<span class="dot" aria-hidden="true"></span></button>' +
            '<div class="sr" role="status" aria-live="polite" data-live></div>' +
            "</div>";
        els.w = shadow.querySelector(".w");
        els.panel = shadow.getElementById("p");
        els.toggle = shadow.querySelector(".toggle");
        els.live = shadow.querySelector("[data-live]");
        els.panel.hidden = !isOpen;
        els.toggle.setAttribute("aria-expanded", String(isOpen));
        update();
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
        shadow.querySelector("[data-fsv]").textContent = valueText("fontSize", state.fontSize);
        shadow.querySelector('[data-fs="-1"]').disabled = state.fontSize <= DEF.fontSize.min;
        shadow.querySelector('[data-fs="1"]').disabled = state.fontSize >= DEF.fontSize.max;
        shadow.querySelector("[data-keep]").checked = state.keepOpen;
        els.toggle.className = "toggle" + (isDefault(state) ? "" : " changed");
    }

    function announce(msg) {
        if (!els.live) return;
        els.live.textContent = "";
        setTimeout(function () { els.live.textContent = msg; }, 30);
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

    function open() {
        if (!shadow) return;
        isOpen = true;
        els.panel.hidden = false;
        els.toggle.setAttribute("aria-expanded", "true");
        shadow.getElementById("t").focus();
    }
    function close(returnFocus) {
        if (!shadow || !isOpen) return;
        isOpen = false;
        els.panel.hidden = true;
        els.toggle.setAttribute("aria-expanded", "false");
        if (returnFocus) els.toggle.focus();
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
        on(document, "keydown", function (e) {
            if (e.key === "Escape" && isOpen && !state.keepOpen) close(false);
        });
        on(document, "pointerdown", function (e) {
            if (!isOpen || state.keepOpen) return;
            var path = e.composedPath ? e.composedPath() : [];
            if (path.indexOf(host) === -1) close(false);
        }, true);
        on(document, "click", function (e) {
            var opener = e.target && e.target.closest ? e.target.closest("[data-nit-a11y-open]") : null;
            if (opener) { e.preventDefault(); open(); }
        });
        render();
        setPlacement();
        syncInvert();
        document.body.appendChild(host);
        ensureSvg();
        placeBeside();
        on(window, "resize", placeBeside);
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
        if (mediaObserver) { mediaObserver.disconnect(); mediaObserver = null; }
        if (besideObs) { besideObs.disconnect(); besideObs = null; }
        besideEl = placed = null;
        ["nit-a11y-host", "nit-a11y-css", "nit-a11y-vars", "nit-a11y-svg"].forEach(function (id) {
            var el = document.getElementById(id);
            if (el && el.parentNode) el.parentNode.removeChild(el);
        });
        root.removeAttribute(ATTR);
        host = shadow = null;
        isOpen = false;
        delete window.NitA11y;
    }

    // -------------------------------------------------------------------- run
    // The button goes up as soon as the HTML is parsed, not at window "load": one
    // slow image or third-party script would otherwise keep it off the page. It is
    // appended at the end of <body>, which React's hydration leaves alone.
    apply();
    if (document.readyState === "loading") {
        on(document, "DOMContentLoaded", function () { apply(); mount(); });
    } else mount();
    if (document.readyState !== "complete") {
        on(window, "load", function () { if (state.fontSize) apply(); }); // re-measure with all CSS in
    }

    window.NitA11y = {
        version: VERSION,
        open: open,
        close: function () { close(false); },
        reset: reset,
        set: setLevel,
        profile: useProfile,
        destroy: destroy,
        getState: function () { return JSON.parse(JSON.stringify(state)); }
    };
})(window, document);
