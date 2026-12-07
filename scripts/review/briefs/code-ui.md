
## What to check: the interface code (components and pages)

You are the senior front-end engineer of the review. Read in full: everything under `src/components/` and `src/pages/`, plus `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`, `tailwind.config.*` (about 6,500 lines). The app is Vite + React + TypeScript + Tailwind, HashRouter, a PWA, with interface text from `src/i18n/` and settings in localStorage (`jlpt.settings.v1`: language, furigana, romaji, theme, speech rate and so on).

Other jobs are covering: the question generators, scoring, SRS, progress, backup and storage (`src/lib/questions.ts`, `checkpoint.ts`, `mock.ts`, `srs.ts`, `src/store/`), and automated browser checks (axe, keyboard walk, screenshots, Lighthouse). Do not repeat those; read the components as code.

Check
- Japanese text is always rendered with `lang="ja"` (so Japanese glyphs are used and not Chinese ones, which matters for 直, 骨, 海, 今 and many others when the page language is zh-Hant), including text in options, tables, inputs, tooltips, search results and titles. Chinese text is in a `lang="zh-Hant"` context and English in `en`; the `<html lang>` follows the chosen language.
- The furigana toggle and the romaji toggle take effect everywhere Japanese is shown (lessons, examples, options, tables, reading passages, listening scripts after answering, search, mistakes, checkpoint and mock review). Find any place that prints raw markup `{漢字|かな}` or ignores the setting.
- Speech: every play button works through one helper; there is a visible fallback when the browser has no Japanese voice or no speech synthesis at all; speech stops when leaving the page; the rate setting is used.
- Accessibility in code: buttons are real `<button>`s and links real links; icon-only buttons have an accessible name from i18n; form fields have labels; the answer feedback is announced (`aria-live` or focus move); focus is managed after route changes and in dialogs; focus styles are visible and not removed; interactive targets are at least 44 × 44 px (look at the Tailwind size and padding classes of buttons, tabs, toggles, chips, option rows); colour is not the only signal of right and wrong; `ruby` markup is used for furigana; headings are in order; the page title changes per route.
- Internationalisation in code: no hard-coded visible text or aria-label in any language; numbers and dates formatted by locale; no string concatenation that breaks Chinese word order.
- Robustness: every route handles an unknown id or level (no blank page, no exception), loading and empty states exist, there is an error boundary, lazy-loaded chunks that fail to load (offline, new deploy) are handled, timers and listeners are cleaned up, state is not lost on a rerender, keys in lists are stable.
- Performance in code: routes and per-level data are lazy-loaded; nothing large is imported eagerly into the entry chunk; long lists are not rendered in full without need; no needless re-renders of the whole session on each key press.
- React and TypeScript quality: wrong hook dependencies, state updates during render, `any` that hides a real bug, dead code, duplicated logic that has already drifted apart.
- Security: `dangerouslySetInnerHTML`, `target="_blank"` without `rel`, building HTML from content strings.

Severity for code: critical = a feature is broken or data is lost; major = a WCAG AA failure, a primary control under 44 px, text that overflows or cannot be translated, a setting that is ignored somewhere, a crash on bad input, an error that is swallowed and loses the user's work; minor = everything else.

Use `item` = the component or page name, and `location` = `file:line`. In `fix`, say exactly what to change (code if short).
