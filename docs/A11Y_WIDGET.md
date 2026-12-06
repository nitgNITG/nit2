# Accessibility widget (nit-a11y)

Our own accessibility panel, served from this site and added to any N.I.T site
with one line. Source: `public/widgets/a11y.js` (no build step, no dependencies).
Tests: `tests/a11yWidget.test.ts`. Try it: `/widgets/demo.html`.

## Embed

```html
<script src="https://nitg-eg.com/widgets/a11y.js" defer></script>
```

Put it in `<head>` **without** `defer` when you can: the saved choices are then
applied before the first paint (no flash of the default page). The file is small
and cached, so the cost is low. With `defer` it works the same, a moment later.

| Attribute on the tag | Values | Default |
| --- | --- | --- |
| `data-lang` | `ar`, `en`, `auto` (follows `<html lang>`, and follows it when it changes) | `auto` |
| `data-side` | `start`, `end`, `left`, `right` | `end` (left on RTL pages) |
| `data-bottom`, `data-offset` | px from the bottom / the side — raise it above a chat button | `20`, `20` |
| `data-color` | accent colour of the button and panel (keep white text readable on it) | `#1F7361` |
| `data-credit` | `off` hides the small "by N.I.T" link | on |

Any element with `data-nit-a11y-open` opens the panel, e.g. a footer link
«أدوات الإتاحة». JavaScript API: `NitA11y.open() / close() / reset() / set(key, level)
/ profile(name) / getState() / destroy()`.

## What it offers (the "easy" set — see the Isharat comparison)

- **Profiles:** seizure safe, low vision, dyslexia (presets of the options below).
- **Text:** size 90–140 %, bold, readable / dyslexia font, letter, word and line
  spacing (3 levels each; no letter spacing on Arabic), text align, highlight links.
- **Colour:** contrast (high / dark), saturation (low / high / greyscale),
  colour-blind correction (red, green, blue).
- **Motion and media:** stop animations, big cursor (dark / light), hide images,
  mute sounds, stop autoplay video.
- **Settings:** keep the panel open on outside clicks, reset all.

## How it works, and its limits

- Each choice is a token in `<html data-nit-a11y="…">`; one injected stylesheet
  styles the tokens. It never touches `class` or `style` on `<html>` (React /
  Next own those). Choices are saved per site in `localStorage` (`nit_a11y_v1`).
- If a framework re-render drops the widget or its styles, it puts them back.
- **Text size scales the root font size**, so it works on rem-based sites (our Next.js
  sites, Moodle/Boost). Text set in px does not grow.
- Filters (contrast, saturation, colour-blind) apply to the whole page, the widget
  included; in dark contrast, photos, video and iframes are turned back.
- Mute / stop-autoplay act on `<audio>` / `<video>` in the page, not inside
  iframes (YouTube, VdoCipher).
- Dyslexia font: OpenDyslexic, loaded from `/widgets/fonts/OpenDyslexic-*.woff2`
  next to the script; until those files are added it falls back to the readable font.
- Site-level fixes (contrast of the site's own colours, captions, alt text, skip links)
  still belong in each site's code; the widget only adds the user's own adjustments.
