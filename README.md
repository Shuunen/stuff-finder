# Stuff Finder

[![GitHub license](https://img.shields.io/github/license/shuunen/stuff-finder.svg?color=informational)](https://github.com/Shuunen/stuff-finder/blob/master/LICENSE)
[![Website](https://img.shields.io/website/https/stuff-finder.netlify.app.svg)](https://stuff-finder.netlify.app)
[![Visitors](https://hits.sh/github.com/Shuunen/stuff-finder.svg?label=visitors&color=informational)](https://hits.sh/github.com/Shuunen/stuff-finder/)

![logo](docs/banner.svg)

## Demo

[https://stuff-finder.netlify.app](https://stuff-finder.netlify.app)

[![demo](docs/design-3.2.3-home-tablet.jpg)](https://stuff-finder.netlify.app)

### How does it work ?

https://github.com/user-attachments/assets/87b4c99a-6902-4de1-afab-3f4917a79fef

_Add an item, print its sticky label, then find it from any screen or by scanning its sticker. Source of the video in [brag/](brag/README.md)._

## Features

- Search your stuff by text, voice or barcode/QR scan
- Add, edit, print (labels with QR code) and browse items, in list or grid view
- Box page to browse the items of a box drawer by drawer, and recently added/updated items on the home page
- Offline-first PWA : items are cached in IndexedDB (Dexie) and the app works without network
- Backend on [Convex](https://convex.dev) (database and photo storage), fuzzy search with [Fuse.js](https://fusejs.io)
- Metrics page to get an overview of your inventory

## Backend : Convex

> **Security notice** : there is no login. Anyone who knows your deployment URL can read, change and delete your items, and `photos:generateUploadUrl` is public, so anyone with the URL can also fill your storage quota. Keep the URL private. Self-hosted Convex is not supported : the Settings page only accepts `https://<name>.convex.cloud` URLs.

### Quickstart

1. Deploy the backend from this repo : `npx convex deploy` (first time : `npx convex dev` to log in and create the project), then note the deployment URL, like `https://happy-animal-123.convex.cloud`.
2. Optional, to bring items from the old Appwrite backend, run the import (see below).
3. Open the app, go to Settings, paste the deployment URL and save. The WrapAPI key is optional and only enables barcode suggestions.

### Import from an Appwrite backup

The backup is the Appwrite items json, the bucket files json and a folder with the downloaded photos. The script never modifies the backup and never prints the deployment URL, only its name.

```bash
# 1. dry run : writes import-report.json (unresolved photos, invalid items, duplicated references or barcodes)
pnpm run import:backup -- --items backup/items.json --files backup/files.json --pictures backup/pictures --url https://happy-animal-123.convex.cloud
# 2. uploads the photos and writes items.jsonl, refused while the report lists issues, safe to re-run after an interruption
pnpm run import:backup -- --items backup/items.json --files backup/files.json --pictures backup/pictures --url https://happy-animal-123.convex.cloud --apply
# 3. ingest once
npx convex import --prod --table items --append items.jsonl
# 4. dry run again : the parity check compares the backup and the deployment
pnpm run import:backup -- --items backup/items.json --files backup/files.json --pictures backup/pictures --url https://happy-animal-123.convex.cloud
```

`CONVEX_URL` can replace `--url`, `--out <dir>` changes where the files are written (never inside the backup folder). Sample `--help` :

```text
Imports the Appwrite backup into a Convex deployment, dry run by default

Usage: node src/bin/import-backup.ts --items <file> --files <file> --pictures <dir> [--url <url>] [--apply] [--out <dir>]
```

### Troubleshooting

- **"This doesn't look like a Stuff Finder Convex deployment"** : check that the URL ends with `.convex.cloud` (a `.convex.site` URL is fixed automatically) and that the `convex/` folder of this repo is deployed.
- **"This deployment runs an older schema"** : redeploy the `convex/` folder from this repo. **"newer schema"** : update the app.
- **The default image is shown instead of a photo** : the photo file is missing from the deployment storage, the Convex logs show a `photo not found` warning with the item id.
- **The parity check lists items imported more than once** : run `npx convex run --prod items:dedupeByLegacyId`, it keeps the oldest copy and removes the photos no item uses any more.
- **"Could not load items"** : the cached items stay usable, use the Retry button once online or check the URL in Settings.

### Backup

`npx convex export --include-file-storage --path stuff-finder-backup.zip` saves the items and the photos. The "Download items" button in Settings exports the items only, without photo URLs.

### Rollback

Redeploy the previous release, then clear the site data in the browser (the Convex release upgrades the local database, the previous release cannot open it). The Appwrite data is never modified by the migration, but it stays current only until the first item is added or edited in Convex.

### Free tier

Convex's free plan limits storage, bandwidth and function calls; check the current numbers on [convex.dev/pricing](https://www.convex.dev/pricing) and the usage page of the dashboard, photos are the biggest part.

### Updating Convex

Bump `convex` and regenerate `convex/_generated` in the same commit : `pnpm up convex convex-test`, then `npx convex dev --once` and commit `convex/_generated`. When the backend contract changes, bump `schemaVersion` in `convex/helpers.ts` and `expectedSchemaVersion` in `src/db/convex-client.utils.ts` together.

## Development

```bash
pnpm install
pnpm dev      # start the vite dev server
pnpm check    # types, format, lint, build, unit & e2e tests
pnpm convex:dev  # run the Convex backend in dev mode
```

## Build sizes

- 0.1.1 : 4KB html + 9KB css + 320KB js
- 0.1.0 : 3KB html + 9KB css + 435KB js
- 0.2.0 : 8KB html + 20KB css + 305KB js
- 0.4.0 : 12KB html + 22KB css + 320KB js
- 0.5.0 : 12KB html + 22KB css + 330KB js
- 1.0.0 : 6KB html + 27KB css + 360KB js (migration to vite & preact with old code)
- 1.1.0 : 6KB html + 27KB css + 445KB js (added mui + mui icons)
- 1.2.0 : 3KB html + 26KB css + 622KB js (added notistack + preact-router)
- 1.3.0 : 3KB html + 16KB css + 683KB js
- 2.0.0 : 3KB html + 18KB css + 720KB js (more components, better design)
- 2.1.0 : 1KB html + 18KB css + 726KB js
- 2.2.0 : 1KB html + 18KB css + 691KB js (after making everything lazy & optimizing common deps)
- 3.0.0 : 2KB html + 28KB css + 1007KB js (after react migration and various features)
- 3.1.0 : 3KB html + 31KB css + 1020KB js (new design: AppPill, AppWave, AppLocSticker, AppButton)
- 3.2.3 : 3KB html + 32KB css + 1221KB js (offline-first with dexie & pwa)

Tooling benchmarks are tracked in [docs/benchmarks.md](docs/benchmarks.md).

## Thanks

- [101 Soundboards](https://www.101soundboards.com/sounds/1295599-barcode-scan-beep-09) : for the various sounds used in the app
- [Boxy Svg](https://boxy-svg.com) : simple & effective svg editor
- [Knip](https://github.com/webpro/knip) : super tool to find & fix problems
- [Oxc](https://oxc.rs) : a lovely super-fast collection of JavaScript tools written in Rust
- [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) : super fast linter to find & fix problems
- [Oxfmt](https://oxc.rs/docs/guide/usage/formatter.html) : super fast formatter
- [Convex](https://convex.dev) : reactive backend storing the items and their photos
- [Dexie](https://dexie.org) : minimal IndexedDB wrapper for offline-first storage
- [Eye icon](https://www.iconfinder.com/icons/5925640/eye_no_view_icon) by IconPai
- [Favicon.io](https://favicon.io/favicon-generator/?t=SF&ff=Istok+Web&fs=110&fc=%23FFF&b=rounded&bc=%23e04a2b) : handy favicon generator
- [Fuse.js](https://fusejs.io) : lightweight fuzzy search
- [Github](https://github.com) : this great, free and evolving platform
- [MUI](https://mui.com) : a nice material ui lib
- [Netlify](https://netlify.com) : awesome company that offers hosting for OSS
- [Pattern Monster](https://pattern.monster/doodle-21) : Various quality patterns for app bg
- [React](https://reactjs.org) : great library for web and native user interfaces
- [Playwright](https://playwright.dev) : reliable end-to-end testing
- [Repo-checker](https://github.com/Shuunen/repo-checker) : eslint cover /src code and this tool the rest ^^
- [RIOT Optimizer](https://riot-optimizer.com) : Radical Image Optimization Tool, the best software I found to compress images
- [Shields.io](https://shields.io) : for the nice badges on top of this readme
- [Shuutils](https://github.com/Shuunen/shuutils) : collection of pure JS utils
- [Svg Omg](https://jakearchibald.github.io/svgomg/) : the great king of svg file size reduction
- [SvgOmg](https://jakearchibald.github.io/svgomg/) : great tool to reduce svg image size
- [TailwindCss](https://tailwindcss.com) : awesome lib to produce maintainable style
- [Turborepo](https://turborepo.dev) : task runner with caching
- [Valibot](https://valibot.dev) : tiny schema validation
- [V8](https://github.com/demurgos/v8-coverage) : simple & effective cli for code coverage
- [Vite](https://github.com/vitejs/vite) : super fast frontend tooling
- [Vite PWA](https://vite-pwa-org.netlify.app) : offline support and installable app
- [Vitest](https://github.com/vitest-dev/vitest) : super fast vite-native testing framework
