# Accessibility widget (nit-a11y)

Our own accessibility panel, served from this site and added to any N.I.T site
with one line. Source: `public/widgets/a11y.js` (no build step, no dependencies).
Tests: `tests/a11yWidget.test.ts`. Try it: `/widgets/demo.html`.

## Embed

```html
<script src="https://www.nitg-eg.com/widgets/a11y.js" defer></script>
```

Use `www.`: the bare domain redirects, and a font request redirected to another
origin loses its CORS header, so the dyslexia font would not load.

Put it in `<head>` **without** `defer` when you can: the saved choices are then
applied before the first paint (no flash of the default page). The file is small
and cached, so the cost is low. With `defer` it works the same, a moment later.

| Attribute on the tag | Values | Default |
| --- | --- | --- |
| `data-lang` | `ar`, `en`, `auto` (follows `<html lang>`, and follows it when it changes) | `auto` |
| `data-side` | `start`, `end`, `left`, `right` | `end` (left on RTL pages) |
| `data-bottom`, `data-offset` | px from the bottom / the side — raise it above a chat button | `20`, `20` |
| `data-color` | accent colour of the panel (keep white text readable on it); given alone, the button takes it too, flat | `#1F7361` |
| `data-gradient` | the button's gradient, 2 or more comma-separated colours | the N.I.T logo's: `#0F1922,#1B564F,#2A9D82` |
| `data-credit` | `off` hides the small "by N.I.T" link | on |
| `data-beside` | CSS selector of another floating button to stand next to (same row, same size, on its side facing the middle of the screen); follows it when it loads late, resizes, is dragged, or moves after a click / CSS transition (e.g. a side drawer opening) | — |
| `data-gap` | space between the two buttons, px | `12` |

**Where it runs.** nitg-eg.com serves the file for every site and, since
2026-12-12, shows it too, beside Isharat (`app/[locale]/layout.tsx`, the snippet
below). London Academy (laeuk.com) loads it in place of its theme's six-choice
panel. A site that also has Isharat stands ours beside it:

```html
<script src="https://www.nitg-eg.com/widgets/a11y.js" defer data-beside="#isharat-widget-trigger-button"
        data-side="left" data-offset="96" data-credit="off"></script>
```

`data-offset="96"` is where it waits until Isharat (if it loads late) appears.

Any element with `data-nit-a11y-open` opens the panel, e.g. a footer link
«أدوات الإتاحة». JavaScript API: `NitA11y.open() / open("structure") / close() / reset()
/ set(key, level) / color("textColor"|"headColor"|"bgColor", "#rrggbb" or "") /
profile(name) / getState() / destroy()`.

## The button

The N.I.T mark merged with the accessibility sign: the logo's rounded diamond tile,
and inside it the logo's "i" drawn as the accessibility person (diamond head, legs
ending in the logo's circuit dots), on the logo's navy-to-teal gradient. White on
the gradient keeps 3:1 or more against the button, the minimum for an icon.

## What it offers (the "easy" and "medium" sets of the Isharat comparison)

- **Profiles:** seizure safe, low vision, dyslexia, ADHD (reading mask + no motion),
  motor impaired (keyboard navigation + big cursor) — presets of the options below.
- **Text:** size 90–140 %, bold, readable / dyslexia font (OpenDyslexic, shipped in
  `public/widgets/fonts/`, OFL), letter, word and line spacing (3 levels each; no
  letter spacing on Arabic), text align, highlight links.
- **Colour:** contrast (high / dark), saturation (low / high / greyscale),
  colour-blind correction (red, green, blue), and own colours for text, headings and
  background (8 swatches + any colour from the picker; a background alone gives the
  text black or white, whichever reads better).
- **Motion and media:** stop animations, big cursor (dark / light), hide images,
  mute sounds, stop autoplay video.
- **Reading aids:** reading mask (a clear band around the pointer) or reading ruler;
  text magnifier (the line under the pointer, large, in a bubble); read aloud (click
  or select text; normal / slow; tab to an element and it is read; Esc stops);
  image descriptions (an image's alt on hover — "decorative" for `alt=""`, "no
  description" when alt is missing).
- **Navigation and typing:** keyboard navigation (strong focus ring everywhere; Tab
  at the top of the page shows skip links; Alt/⌥ + M main content, H / Shift+H next /
  previous heading, S page structure, A the panel); page structure (headings by
  level, landmarks, links — choose one to go there); on-screen keyboard (Arabic /
  English with Shift layers, appears on any text field and types into it).
- **Settings:** keep the panel open on outside clicks, reset all.

## How it works, and its limits

- Each choice is a token in `<html data-nit-a11y="…">`; one injected stylesheet
  styles the tokens. It never touches `class` or `style` on `<html>` (React /
  Next own those). Choices are saved per site in `localStorage` (`nit_a11y_v1`).
- The button is added once the HTML is parsed (not at window `load`, which a slow
  image or third-party script can hold back), at the end of `<body>`, which React's
  hydration leaves alone. If a re-render drops the widget or its styles, it puts them back.
- **Text size scales the root font size**, so it works on rem-based sites (our Next.js
  sites, Moodle/Boost). Text set in px does not grow.
- Filters (contrast, saturation, colour-blind) apply to the whole page, the widget
  included; in dark contrast, photos, video and iframes are turned back.
- Mute / stop-autoplay act on `<audio>` / `<video>` in the page, not inside
  iframes (YouTube, VdoCipher).
- Dyslexia font: OpenDyslexic (regular + bold WOFF2, from the font's official repo,
  SIL OFL — licence in `public/widgets/fonts/OFL.txt`), loaded from `fonts/` next to the
  script. `next.config.mjs` sends `Access-Control-Allow-Origin: *` for
  `/widgets/fonts/*`, without which browsers refuse the font on other sites. It has no
  Arabic letters: Arabic text keeps the readable font.
- Read aloud uses the browser's own voices (Web Speech API): free, but Arabic
  quality depends on the device (macOS: Majed; Windows needs an Arabic voice pack).
  Where the browser has no speech, the tile is not shown. It only cancels speech it
  started itself.
- The on-screen keyboard types with `insertText` (so undo and React's `onChange`
  work), falling back to the native value setter + an `input` event; Enter submits
  a one-line field's form. It is for pointer users who cannot use a physical
  keyboard; phones bring their own.
- Keyboard navigation and page structure give a focus target `tabindex="-1"` when it
  is not focusable (e.g. `<main>`, a heading) and remove it again on blur / destroy.
  Shortcuts only work while keyboard navigation is on, so they never clash with the
  site's own.
- Site-level fixes (contrast of the site's own colours, captions, alt text, skip links)
  still belong in each site's code; the widget only adds the user's own adjustments.
