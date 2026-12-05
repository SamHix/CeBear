# Plan: make cebear an installable web app (PWA)

## Step 0 findings (before any change)

### (a) How the site is built and served

- Plain static HTML, CSS and JavaScript. There is no bundler, framework or build step; `package.json` has no runtime dependencies. The scripts in `scripts/` build data files and check them, and the browser checks use the Playwright already installed on the machine.
- Every page has a strict Content-Security-Policy `<meta>`: `default-src 'self'`, and no inline scripts or `style` attributes. Setting `element.style` from JS is allowed. Manifest and service-worker requests fall under `default-src 'self'` and `script-src 'self'`, so both are allowed from the site's own origin.
- Saved data is `localStorage` under the `cebear:v1:` prefix, through `CB.store` in `js/cebear.js`.

### (b) Domain root or subpath

- There is no hosting config: no CNAME, workflow or `_redirects`. The README offers three ways to run the site:
  1. GitHub Pages, at `https://<user>.github.io/<repo>/`, a subpath;
  2. any static host, possibly at a domain root;
  3. the files opened straight from a folder (`file://`).
- Every page links to the rest with relative URLs. Each `<html>` has `data-root` (`""` at the top level, `"../../"` in `games/<id>/`), and `js/cebear.js` builds links as `BASE + path`.
- **Decision:** every URL I add is relative, so the same files work at a root, under any subpath, and from a folder:
  - the manifest sits at the site root, with `start_url` and `scope` set to `./` (relative to the manifest's own address);
  - `id` is `cebear`, which stays the same wherever the site is hosted;
  - the service worker is `sw.js` at the site root, registered from `data-root`, so its scope is the site root.
- `404.html` is the exception. Hosts serve it at any missing address, so relative links can't work from it. It already works out the home link with a small inline script (no CSP on that page). Its manifest and icon links will be set the same way.

### (c) Entry points (no shared head template)

There are 27 HTML files, each with its own `<head>`. The shared part of each page is built at run time by `js/cebear.js` (`CB.shell.init`) and `js/theme-boot.js`, but `<head>` tags have to be in the HTML for iOS to read them. A small script adds the tags to each file in one go, and a test checks that every page has each tag exactly once.

- `index.html`, `about.html`, `credits.html`: `data-root=""`.
- `404.html`: self-contained, with inline CSS and script.
- `games/<id>/index.html` for 22 games: hunch, huddle, meander, honeypot, nibble, feast, ringside, mosaic, ninefold, kindred, hearsay, yearmark, bearings, ballpark, stature, fulcrum, twine, budge, slipkey, scurry, snug, hightail.
- `games/sizewise/index.html`: a redirect page to Stature (no `cebear.js`, no navigation).

### (d) Fixed and sticky elements

| Element | Where | Today |
|---|---|---|
| `.nav` sidebar and icon rail | `css/cebear.css` | sticky, top 0, height 100dvh (with 100vh fallback) |
| `.nav` bottom bar (under 720px) | `css/cebear.css` | fixed to the bottom; already pads `env(safe-area-inset-bottom)` |
| `.main` (under 720px) | `css/cebear.css` | pads the bottom for the bar and inset |
| `.toasts` | `css/cebear.css` | fixed, top 18px |
| `.skip-link` | `css/cebear.css` | fixed; shows at the top on focus |
| `.modal` (`<dialog>`) | `css/cebear.css` | top layer, centered, max-height calc(100% - 24px); `.modal__head` is sticky inside it |
| `.backdrop` | `css/cebear.css` | fixed, full screen, decoration only |
| `.confetti` | `css/cebear.css` | fixed, full screen, decoration only |
| `.sn-float` (Snug drag ghost) | `games/snug/snug.css` | fixed, follows the pointer |
| `.page-game .app` / `.main` | `css/game.css` | height 100dvh (100vh fallback); the page never scrolls |
| `.pause-cover` | `css/game.css` | absolute inside the stage, so covered by the shell's insets |

Every `100vh` in the shared CSS already has a `100dvh` line after it. The exception is `404.html`, which has `min-height: 100vh` only. The `vh` values inside `clamp()` in game CSS only set sizes, not full heights, so they stay.

There is no safe-area padding at the top, left or right yet. The status bar and notch would cover the sidebar, page tops, toasts and dialogs once the status bar is translucent.

### (e) Existing PWA pieces

- No manifest, service worker, apple-touch-icon or PNG icons.
- `assets/favicon.svg`: the bear logo (40×40 viewBox, original).
- Every page except `404.html` already has `viewport-fit=cover`. All have one `theme-color` of `#14102A`.
- Dark theme: background `#120E26`, and `#14102A` behind the logo. Light theme ("Daybreak"): background `#F3F1FB`.
- The site defaults to dark even on a light-mode device, so a theme-color picked by media query alone would be wrong for most players. `js/theme-boot.js`, which already sets the theme before the page draws, will also point `theme-color` at the theme in use. `js/cebear.js` will keep it updated when the theme changes.
- External links: none. Every `href` is relative, and Share copies to the clipboard. Every page except `404.html` and the Sizewise redirect has the sidebar or bottom bar with Home. If a link to another site is ever added, give it `target="_blank" rel="noopener"` and a visible "(opens another site)" so it doesn't take over the installed app; `tests/pwa.test.js` fails on any off-site link until that's handled on purpose.
- Focus mode hides the sidebar on wide screens. Its button stays in the game header, so the way home is one tap away.

## Plan, step by step (one commit each)

1. **Manifest:** `manifest.webmanifest` at the root.
2. **Head tags:** `scripts/pwa-head.js` adds the tags to every HTML file. Running it again changes nothing.
3. **Icons:** `assets/favicon.svg`, the bear logo, is the single source; the script takes off its tile and places the bear on each icon's background. `scripts/build-icons.js` renders the PNGs with the machine's Playwright Chromium, the same way the repo's browser checks run, so no package is added. It then reads each PNG back with Node's `zlib` and checks its size and opacity.
4. **Safe areas and layout:** inset padding on the elements in (d), touch and selection CSS on the game stage only, and `404.html` gets `100dvh`.
5. **Service worker:**
   - `sw.js` is hand-written. Its precache list and version are filled in by `scripts/build-sw.js`, with the version taken from a hash of every file's contents, so any change to a file changes the cache name.
   - A unit test fails if the list or version is out of date.
   - Registration and the update toast go in `js/cebear.js`.
6. **In-app behavior:** in `js/cebear.js` and `css/cebear.css`:
   - standalone detection;
   - the iPhone/iPad Safari hint on the home page;
   - Install app in Settings (Chrome);
   - checks that every page has a way home.
7. **Verify, two audits, final report:** results go in `AUDIT.md` ("Installable app (PWA)"), with install steps in `README.md` and device checks in `TESTING.md`.

## Files to touch

- **New:**
  - `manifest.webmanifest`, `sw.js`;
  - `assets/icons/apple-touch-icon.png`, `assets/icons/icon-192.png`, `assets/icons/icon-512.png`, `assets/icons/icon-maskable-512.png`;
  - `scripts/build-icons.js`, `scripts/png.js` (PNG reader and writer for the icon checks), `scripts/pwa-head.js`, `scripts/build-sw.js`, `scripts/check-pwa.js` (the browser checks, `npm run pwa:check`);
  - `tests/pwa.test.js`;
  - `PWA_PLAN.md`.
- **Changed:**
  - all 27 HTML files (`<head>` tags only);
  - `js/theme-boot.js` (theme-color);
  - `js/cebear.js` (service worker registration, update toast, install button, iOS hint, theme-color sync);
  - `css/cebear.css` (safe areas, the light-theme status bar strip, touch CSS, update bar and hint styles);
  - `404.html` (100dvh, a favicon link, and its computed links);
  - `package.json` (script entries only);
  - `README.md`, `TESTING.md`, `AUDIT.md`.
- **Not changed:** game logic, game data, saved-data keys, and the visual design apart from the safe-area padding.
