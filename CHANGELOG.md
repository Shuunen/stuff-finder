# Changelog

All notable changes to stuff-finder are documented here.

## [4.0.0] - 2026-12-07

### Added

- Store your items and photos in your own Convex deployment by pasting its URL once in Settings, which checks the URL, normalises it and tells you if it is unreachable or runs an older or newer backend
- Import your Appwrite backup into Convex with `pnpm run import:backup`: a dry run that reports problems first, photo uploads that resume after an interruption, and a parity check once the import is done
- Open an item from a readable address made of its reference and name, so a link or bookmark survives a reload
- See a "Loading your items..." message on the first load, and a Retry button with a link to Settings when the items cannot be loaded, while the cached items stay usable
- Get a clear message when another item already uses the same reference or barcode, whatever the letter case

### Changed

- Move the database from Appwrite to Convex, with unique references and barcodes checked on the server and photos kept in Convex storage
- Upgrade the local cache in place and rebuild it by itself if the upgrade fails, closing older open tabs so they never use a stale cache
- Cancel a save and remove the photos already uploaded when one photo fails to upload, so an item never ends up half saved
- Show the item features only once a deployment URL is set

### Removed

- Drop the Appwrite connection and its settings, and the Appwrite migration banner in Settings
- Hide the WrapAPI key field in Settings

## [3.5.0] - 2026-12-04

### Added

- Send a `Content-Security-Policy` header that only runs the scripts of the app, with a nonce stamped on them at build time
- Serve a `robots.txt` that lets crawlers index the site, in place of the misspelled `robot.txt`
- App icons listed in the web app manifest, so the app can be installed
- Open a box page that shows the items of a box drawer by drawer, with a link to the other drawers
- Scan a QR code from the floating dock to jump to an item
- Show the recently added and updated items on the home page
- Count the items with a broken photo on the metrics page, checked on demand
- Show the result count next to the back button on the search page on mobile
- Share one app header, page title and list heading, and one image component for item photos, on every page

### Changed

- Refresh the look of the forms, lists, floating dock, speed dial and item actions menu, with animated menus
- Hide the home action of the speed dial on the home page
- Redesign the metrics page with storage locations as bars sortable by name (default), value or items, ranked top 10 with prices, items to give as a grid, an average value per item and a data health card, the metrics blocks fade in when the page loads, the storage locations sort themselves by name on load and slide when sorted, their bars resize a bit after, the page has no main card and its title sits next to the back and home buttons
- Move the pnpm build allowlist to `allowBuilds`
- Fail fast when the dev or preview port is already taken
- Stop reporting the compressed size of the files at build time
- Render the app in React strict mode to catch unsafe effects while developing
- Move the dev and preview ports to 5110 and 4110 to follow the port scheme
- Align the web manifest colors and the VS Code window colors on the theme color
- Accept letters, numbers, punctuation and symbols in the text fields (like `+`, `%`, `(`, `"`, `’`) in place of a short list of characters
- Reject text fields starting or ending with a space, and blank values
- Explain why a field is invalid (too long, too short, forbidden characters, hint for the price and the reference) in place of printing the regex
- Rename the web app manifest to `manifest.webmanifest`, the standard extension
- Keep a single web app manifest, the PWA plugin no longer generates a second one
- Name the installed app Stuff Finder instead of @shuunen/stuff-finder

### Fixed

- Link the web app manifest from the page so the app can be installed
- Accept brands of one or two characters (`HP`, `3M`), the text fields needed at least three

## [3.4.1] - 2026-11-13

### Changed in 3.4.1

- Add a `VERSION` file
- Drop the redundant `run_install` option from the CI
- Stop the browser from caching the service worker
- Stop ignoring the `.github` folder in git

## [3.4.0] - 2026-11-11

### Added in 3.4.0

- **Form draft** — the add/edit item form is saved in the local storage and restored after a reload (F5), until the item is saved remotely
- Starting a new item on purpose (menu "Add", clone) clears the draft

### Fixed in 3.4.0

- **Search results** — going back to the results after editing or deleting an item now shows its latest version
- **Item creation** — the back button on the print page now leads to the created item instead of a blank add page
- **Photo error** — "Image not fetchable" no longer shows on a fresh add page with an empty photo
- **Search results** — tall thin photos are no longer stretched, they keep their aspect ratio
- **Settings version** — the version mark is now filled, using the `uniqueMark` plugin from shuutils

## [3.3.0] - 2026-11-11

### Added in 3.3.0

- **Pasted photos** — paste an image (Ctrl+V) or URL in the item add/edit page, converted to a resized webp with no CORS issue
- **App version** shown on the settings page

### Fixed in 3.3.0

- **Save button** — shadow no longer cropped and hover no longer scrolls the form
- **Disabled buttons** — now clearly inactive (faded, dashed border, flat)

## [3.2.6] - 2026-10-19

### Changed in 3.2.6

- **Dependency updates** — patch/minor bumps (react, vite, vitest, turbo, MUI, playwright, oxlint) and majors: `appwrite` 29, `happy-dom` 21, `oxfmt` 0.73
- **Toolchain** — pnpm 12.14.0

## [3.2.5] - 2026-10-04

### Changed in 3.2.5

- **Dependency updates** — patch/minor bumps (vite, vitest, turbo, @types/node) and `vite-plugin-pwa` 2.0.0
- **Toolchain** — pnpm 12.9.1

### Fixed in 3.2.5

- Cleared 20 transitive audit advisories (brace-expansion, fast-uri, browserslist, baseline-browser-mapping)

## [3.2.4] - 2026-10-04

### Added in 3.2.4

- **Showcase video** — the README now has a "How does it work ?" section with a short video showing how to add an item, print its sticky label and find it again from any screen or by scanning its sticker
- **Video source** — the video is fully reproducible from the new `brag/` folder (capture scripts, composition and assets)

### Changed in 3.2.4

- **Lint and format** — the `brag/` folder is ignored by the linter and formatter

## [3.2.3] - 2026-06-20

### Changed in 3.2.3

- **Dependency updates** — updated all packages to latest versions for security and compatibility improvements
- **Print layout** — items now break cleanly across print pages; full-width layout on print removes container padding for better paper usage
- **Speed dial** — dial now closes properly when navigating away and back to the same page (no more ghost-open state)
- **Search error handling** — failed searches now log an error and clear the loading state instead of showing a permanent spinner
- **React hooks cleanup** — replaced several `useEffect`-based state syncs with derived state and `useMemo` for better render performance and fewer cascading updates

### Fixed in 3.2.3

- Card layout padding in item list entries was inconsistent on print
- Speed dial reopened automatically when returning to a previously visited page
- Search loading spinner could get stuck permanently if the search request failed

## [3.2.2] - 2026-06-18

### Added in 3.2.2

- **AppCard component** — new reusable card component with consistent box shadow, border, and hover animation used across item list entries, page cards, and detail views
- **appBoxClasses utility** — shared Tailwind class constants (`base`, `deepShadow`, `hover`) centralizing card/pill styling so changes apply everywhere at once
- **Reload in speed dial** — quick-access reload action added to the floating speed dial for one-tap data refresh

### Changed in 3.2.2

- **Smoother item details** — detail pages scroll to top on open and add bottom padding so content clears the speed dial
- **Search heading** — query display upgraded to `h1` with a decorative tape underlay and subtle rotation for visual emphasis
- **AppPageCard layout** — simplified to a centered column with card and nav always visible on all screen sizes (removed separate mobile/desktop variants)
- **AppPill internals** — now uses `appBoxClasses` for consistent shadow and hover behavior; changed from `span` to `div` to support block content

## [3.2.1] - 2026-06-18

### Added in 3.2.1

- **Page animations** — items, pages, and UI elements now fade and slide in on load with staggered entry for list items (up to 500ms stagger across 10 items)
- **Background patterns** — app background randomly picks from four SVG patterns (geometric, doodle, triangles) on each session for visual variety
- **Tape animation** — decorative tape elements scale in from left on page load
- **Reduced-motion support** — all animations are collapsed to 0.01ms for users who prefer reduced motion

## [3.2.0] - 2026-06-15

### Added in 3.2.0

- **Offline PWA** — app works without a network connection, browsing cached items when offline
- **IndexedDB storage via Dexie** — items, credentials, display, and theme now persist in IndexedDB instead of localStorage
- **Automatic migration** — existing localStorage data is migrated to IndexedDB on first launch of v3.2; localStorage access failures in privacy-mode browsers are handled gracefully
- **Service worker** — workbox precaches all assets; Appwrite images use CacheFirst (30 days); external resources use NetworkFirst with a 200-entry / 1-day cap
- **Offline banner** — displayed when the device has no network connection
- **Schema validation on IndexedDB reads** — credentials, display, and theme are validated with valibot on load, falling back to safe defaults if the stored value is malformed

### Changed

- Dependencies bumped: appwrite 26, MUI 9.1, react-router 7.17, es-toolkit 1.47.1, vitest 4.1.8 and others

## [3.1.0] - 2026-06-14

### Added in 3.1.0

- **AppPill component** — reusable pill-shaped card container with optional hover lift, shadow depth, and background color; replaces ad-hoc card styling across all pages
- **AppWave component** — decorative SVG wave divider for page headers
- **AppButton component** — unified MUI Button wrapper with consistent semantic color palette, aria-label support, and ThemeProvider hoisted to app root for performance
- **AppLocSticker component** — box/drawer location badge with A–Z box color palette, positioned absolutely on item cards
- **box.utils.ts** — `boxToLetter` and `boxToColor` utilities for the A–Z box color system; 100% test coverage

### Changed in 3.1.0

- **Full UI redesign** — all pages and components rebuilt with the new design system (pill cards, tape accents, wave headers, location stickers)
- **AppItemListEntry** — redesigned card and list views using AppPill, AppLocSticker; removed unused `onSelect`/`showPrice` dead props
- **AppItemList** — removed dead selection machinery (`onSelect`, selection state, `showPrice`); simplified to display-only
- **AppItemDetails** — redesigned detail view with improved layout, tape accent, and AppPill containers
- **AppQuickSearch** — redesigned floating search dock with AppPill; added focus-visible ring on input; added aria-label on voice search button
- **PageHome** — redesigned hero with wave, tape, pill-based search; fixed stale `itemCount` read (now reactive via watchState)
- **AppForm** — Save button always rendered with `outlined` variant (visible when disabled)
- **AppTape** — migrated from template literal to `cn()` for proper Tailwind class merging
- **page-metrics.tsx** — migrated `gray-*` Tailwind palette classes to semantic tokens (`text-black`, `text-grey`, `border-black/20`); removed dead `onSelection`/`showPrice` props
- **MUI ThemeProvider** — hoisted from every AppButton instance to app root (`app.tsx`), eliminating 50+ redundant context trees per page

### Fixed in 3.1.0

- **Accessibility** — removed `outline: none` on search inputs without replacement; added `focus-visible:ring` indicators
- **HTML validity** — AppPill changed from `<span>` to `<div>` to allow block-level children without browser auto-correction

## [3.0.0] - 2026-05-27

### Added in 3.0.0

- **Metrics page** — new `/metrics` route with item counts, total value, items by status (to give, not printed, without location, without photo, without price), box analysis, and top-value items list; updates reactively when items change
- **unique-mark Vite plugin** — injects build stamp (version + commit hash + date) into HTML, JS, and CSS output bundles for easier deployment tracking
- **Turbo** task orchestration for parallel builds, type-checks, and tests
- **OxLint + Oxfmt** replacing Biome and ESLint for linting and formatting
- **Navigation utility** (`navigation.utils.ts`) for programmatic routing outside React components, with a warning when called before router initialisation
- **Logger utility** (`logger.utils.ts`) wrapping shuutils logger for consistent log levels across the app

### Changed in 3.0.0

- **Framework**: migrated from Preact to React 18 with full TypeScript strict mode
- **Appwrite SDK**: migrated from `Databases` API to new `TablesDB` API (`createRow` / `updateRow` / `deleteRow` / `deleteRow`)
- **Storage prefix**: renamed from `@shuunen/stuff-finder_` to `stuff-finder_` — a migration runs automatically on first load to preserve existing credentials and cached data
- **React Router**: added `AppRoutes` component with lazy-loaded pages and `setNavigate` wired via `useEffect` for programmatic navigation
- **Photo upload ordering**: old bucket photo is now deleted only _after_ the new upload succeeds, preventing data loss on failed uploads
- **Node.js**: upgraded to v24

### Fixed in 3.0.0

- Items with no price (`price = -1`) were incorrectly blocked from saving after price field was mistakenly marked required
- `loadingItemIds.includes()` O(n) scan per render replaced with `Set.has()` O(1)
- Metrics page showed stale data — now subscribes to `state.items` via `watchState` so counts update immediately when items are added or removed

### Removed in 3.0.0

- Dependency Cruiser config (`.dependency-cruiser.cjs`)
- `budget.json`, `knip.json`, `postcss.config.js`, `biome.json`, `eslint.config.js`
- `.npmrc`, `.nvmrc` (Node version now managed by project toolchain)
- `vitest.config.ts` (config moved inline into `vite.config.ts`)
- `shims.d.ts`, `objects.utils.ts` (functionality absorbed into shuutils)

---

## [2.2.0] - 2024-12-15

### Added in 2.2.0

- Close notifications by clicking on them
- Real sound files replacing oscillator-based audio
- Quick search available from all pages (not just the home page)

### Changed in 2.2.0

- Scan page now shows loading and error states for the video stream
- Back button includes an icon

### Fixed in 2.2.0

- Asset links updated to use absolute paths in `index.html`

---

## [2.1.0] - 2024-09-29

### Added in 2.1.0

- Speech feature restored
- Beethoven tune easter egg
- Kitchen sink page for component showcase
- Barcode component auto-resizes to fit available space

### Changed in 2.1.0

- Material UI upgraded to v6
- TypeScript upgraded to 5.6

---

## [2.0.0] - 2024-06-12

### Added in 2.0.0

- Card display mode for item list

### Changed in 2.0.0

- Search page redesigned — simpler layout, centered results
- Brand display simplified across the app
- Clipboard handling made more robust (no more accidental loops)

### Fixed in 2.0.0

- `checkDataInClipboard` loop resolved
- Input focus redirects properly when outside a field

---

## [1.3.0] - 2024-02-16

### Added in 1.3.0

- Result pattern for error handling throughout the app

### Changed in 1.3.0

- Migrated to AppWrite backend
- Parsers rewritten with Valibot for stricter runtime validation
- Logger modernised using latest shuutils features

---

## [1.2.0] — prior

See git log for earlier history.
