# Fina — Suas Finanças (PWA)

## How to run

Service workers require HTTPS or `localhost` — opening `index.html` directly
via `file://` will NOT register the SW (though the app itself still works).
Serve the folder with any static server, e.g.:

```
cd fina-app
python3 -m http.server 8080
# open http://localhost:8080
```

Then deploy the folder as-is to any static host (Netlify, Vercel, GitHub
Pages, S3, etc.) over HTTPS for full PWA install support on iOS/Android.

## What was fixed

- **Blob-URL service worker → external `sw.js`.** The original SW was
  created at runtime via `new Blob(...)` + `URL.createObjectURL()`. That
  URL is invalidated the moment the tab that created it closes, so once
  installed to the iOS home screen the SW silently stopped persisting
  across app restarts. Replaced with `navigator.serviceWorker.register('./sw.js')`
  pointing at a real file, with a versioned cache name, an `install`
  handler that pre-caches the app shell, an `activate` handler that purges
  old cache versions, and network-first navigation / stale-while-revalidate
  for static assets.
- **Data-URI manifest → external `manifest.json`.** Data-URI manifests are
  unreliable for "Add to Home Screen" installability detection on iOS
  Safari and Chrome. Decoded the original base64 manifest and added
  `icons` (192×192 and 512×512, `any` + `maskable`), referenced via
  `<link rel="manifest" href="./manifest.json">`.
- **Duplicate `apple-mobile-web-app-capable` meta tag** — removed the
  second occurrence.
- **Embedded base64 assets extracted to real files** to shrink the HTML
  from ~2.5 MB to ~360 KB and make them independently cacheable by the
  service worker:
  - `assets/fonts/Montserrat-{Regular,SemiBold,Bold,ExtraBold,Black}.otf`
    (5 weights), referenced via `@font-face` `url()`. The existing
    `font-family: 'Montserrat', sans-serif` fallback stack is kept
    everywhere so the UI still works if a font fails to load.
  - `assets/icons/{icon-192,icon-512,apple-touch-icon}.png`
  - `assets/images/{login-logo,loading-logo,termos-icon}.{png,jpg}`
- **iOS auto-zoom on input focus.** Any text input/select/textarea with
  `font-size < 16px` makes iOS Safari zoom in on focus. Fixed
  `.form-input`/`.form-select` (14px → 16px), `.chat-textarea`
  (13.5px → 16px), and one inline "add value" input (13px → 16px).
- **`alert()` in `doLogin()`** replaced with the app's own `showToast()` —
  native `alert()` looks out of place and can read as "broken" in
  standalone iOS PWA mode. (One `confirm()` remains, on the destructive
  "import backup" action — native confirm dialogs do render correctly in
  standalone mode, so it was left as-is rather than building a custom
  modal for a single low-frequency action.)

## What was already correct (verified, left as-is)

- `localStorage` reads/writes are already wrapped in `try/catch`
  (`saveState`/`loadState`), which is required for iOS Safari private
  browsing where `setItem` throws.
- Viewport height is driven by a JS `--app-height` custom property backed
  by `visualViewport`, not a bare `100vh`/`100dvh` — this was already the
  correct approach and avoids the iOS PWA cold-start "shifted layout" bug
  a naive `100dvh` swap would introduce.
- Safe-area insets (`env(safe-area-inset-*)`) already cover the bottom
  nav, page headers, login screen, and the back button.
- Double-tap-zoom prevention, pinch-zoom prevention, and iOS keyboard
  scroll-into-view handling were already present and working correctly.

## Validation performed

- `node --check` against the concatenated contents of all `<script>`
  blocks in `index.html` — no syntax errors.
- `node --check sw.js` — no syntax errors.
- `manifest.json` validated with `python3 -m json.tool`.
