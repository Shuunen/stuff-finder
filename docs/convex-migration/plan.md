# Migrate stuff-finder backend from Appwrite to Convex

Status: decisions settled with the owner on 2026-12-06, ready to implement. This file is the single source of truth: it replaces the earlier review log and `action-points.md`.

## Goal

Replace Appwrite (items table + image bucket) with a single Convex deployment, modelled on `/home/rominou/Projects/github/what-now/` (single-tenant, unauthenticated, the deployment URL is the only secret). Motivation: one backend and one URL setting, the same as what-now.

The Settings page drops its 3 Appwrite ids (`databaseId`, `collectionId`, `bucketId`) for one required field, the Convex deployment URL, plus the existing optional WrapAPI key.

Existing data is backed up in `backup/` at the repo root (git-ignored, deleted once the migration succeeds): `2026-12-06_stuff-finder_items.json` (932 items, 936 photo refs, 935 unique), `2026-12-06_stuff-finder_files.json` (941 Appwrite file records: `$id`, `name`, `mimeType`, `sizeOriginal`...) and `pictures/` (940 files, 33 MB, named after the Appwrite file `name` with `/` replaced by `_`). Every photo ref matches a file `$id` exactly, so `files.json` maps each ref to its file. One file (`8437014791198-photo-0-jpg`) returns a 500 from Appwrite and is not downloaded; no item references it. The backup is imported into the new deployment.

## Current state (verified)

- `src/utils/database.utils.ts` (295 lines) is the whole Appwrite layer: `getItemsRemotely`, `addItemRemotely`, `updateItemRemotely`, `deleteItemRemotely`, `uploadImage`, `deleteImageRemotely`, `listImages`, `downloadImages`, `downloadItems`, `itemIdToImageUrl`, `getAppWriteIdFromUrl`.
- Item ids are slugs built client-side from `reference || name` (`database.utils.ts:205`); photo file ids are slugs of the file name cut to 36 chars (`database.utils.ts:91`).
- `$id` is used ~63 times in `src/` (routes `/item/details/:id`, `/item/edit/:id`, `/item/print/:id`, search). Printed labels encode `reference` or `barcode`, not the id, so changing ids does not break physical labels.
- `reference` is required; `barcode` is optional and hidden in the form (read-only in practice) but still shown on the details page, matched by scan/search (case-insensitive, `page-search.const.ts:65`) and checked for duplicates. Uniqueness of both is only checked client-side on add/edit (`checkExisting`, case-sensitive), never enforced.
- `Item` uses Appwrite fields `$id`, `$createdAt`, `$updatedAt`; `ItemModel` extends `Models.Row` from `appwrite`.
- Credentials `{ bucketId, collectionId, databaseId, wrap }` live in `state.credentials`, persisted in Dexie `meta`. `wrap` is the WrapAPI key used by `suggestions.utils.ts:42`, not an Appwrite id.
- Offline-first: Dexie caches `items`, `itemsTimestamp`, `credentials`, `display`, `theme`; `vite.config.ts` has a workbox cache `appwrite-images` for `cloud.appwrite.io/v1/storage`.
- Other Appwrite touchpoints: `e2e/app.test.ts`, `database.mock.ts`, `database.test.ts` (+ snapshot), `settings.test.ts`, `page-settings.test.ts`, `forms.test.ts`, `state.test.ts`, `item.utils.ts`, `suggestions.utils.ts`, `mock.utils.ts`, `page-item-add-edit.tsx`, `page-metrics*`, `constants.ts`, `README.md`, `package.json`.
- Backup analysis: all 936 photo refs (935 unique) are Appwrite file `$id`s present in `files.json`, and each of these files is in `pictures/`. No ref is an external URL. 6 downloaded files are not referenced by any item and are not imported.

## Decisions

| #   | Topic            | Decision                                                                                                                                                                                                                                                         |
| --- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Item id and URLs | Convex `_id` is the internal item id. URLs use the reference plus an optional readable name: `/item/details/:reference/:name?` (edit and print take the reference only), URL-encoded, looked up case-insensitively. Renaming a reference changes the item's URL. |
| D2  | Field names      | Renamed everywhere in the app now: `$id` -> `id` (mapped from `_id`), `$createdAt` -> `createdAt`, `$updatedAt` -> `updatedAt`. No `$` name remains.                                                                                                             |
| D3  | Dates            | `createdAt` / `updatedAt` are explicit ISO-8601 fields (not `_creationTime`), so imported items keep their backup dates. The server sets them on `create` / `update`.                                                                                            |
| D4  | Photos           | Stored on the item as `photos: string[]` of refs (a Convex storage id, or an external URL when it matches `^https?://`). `list` returns `photos: { ref, url }[]`; the app works with these objects only.                                                         |
| D5  | Auth             | No token, like what-now. Anyone with the URL can read, change and delete data and fill storage. Documented in the README.                                                                                                                                        |
| D6  | Cutover          | Hard cut in one PR, no Appwrite code path kept. Rollback = redeploy the previous release; Appwrite data is never modified.                                                                                                                                       |
| D7  | Dexie v2         | The upgrade clears `items` and `itemsTimestamp` and rewrites `credentials` to `{ wrap }`; status becomes `settings-required`.                                                                                                                                    |
| D8  | WrapAPI key      | Kept as an optional second Settings field.                                                                                                                                                                                                                       |
| D9  | Import           | Light script: dry run by default, report, resumable state, parity check. Ingest with `npx convex import --append`; duplicates detected through a `legacyId` field and removed by an internal `dedupeByLegacyId` mutation.                                        |
| D10 | Destructive APIs | No wipe mutation at all (public or internal). Clearing the table, if ever needed, is done from the Convex dashboard. `dedupeByLegacyId` is internal (CLI only).                                                                                                  |
| D11 | Deferred work    | Written to `TODOS.md` (see "Out of scope").                                                                                                                                                                                                                      |
| D12 | Uniqueness       | `reference` (required) and `barcode` (when non-empty) are unique, case-insensitive, enforced by the server. `barcode` stays an optional field.                                                                                                                   |

## Target design

### 1. Convex backend (`convex/`, own `tsconfig.json`, `_generated/` committed like what-now)

`schema.ts`: one table `items`, fields mirroring `itemModelSchema` (minus the `$` fields) plus:

- `createdAt: string`, `updatedAt: string` (ISO-8601)
- `photos: string[]` (refs, see D4)
- `legacyId: v.optional(v.string())`: the Appwrite slug, set only by the import, index `by_legacy_id`
- `referenceKey: string` and `barcodeKey: v.optional(v.string())`: `trim().toLowerCase()` of `reference` / `barcode` (absent when the barcode is empty), set by the server on every write, indexes `by_reference_key` and `by_barcode_key`. The app never sends or reads them.

`items.ts`:

- `health` query: returns `schemaVersion` (starts at 1).
- `list` query: every item, each photo ref resolved to `{ ref, url }` (`ctx.storage.getUrl` for storage ids, the ref itself for external URLs). A malformed or deleted id yields `url: ""` and a `console.warn` with item id and ref, never the deployment URL. About 932 items plus one `getUrl` each, under Convex read limits; re-check past ~3000 items.
- `getByReference` query: one item by `referenceKey` (for URLs), `undefined` when absent.
- `create` mutation: rejects a taken reference or barcode, inserts, sets `createdAt`, `updatedAt` and the keys, returns the new `_id`.
- `update` mutation: throws `ConvexError({ code: "ITEM_NOT_FOUND", id })` on an unknown id; rejects a reference or barcode taken by another item; sets `updatedAt` and the keys; last write wins.
- Uniqueness errors: `ConvexError({ code: "REFERENCE_EXISTS" | "BARCODE_EXISTS", value })`, checked through the key indexes inside the mutation (transactional, so two concurrent writes cannot both pass).
- `dedupeByLegacyId` internal mutation (`npx convex run --prod items:dedupeByLegacyId`): for each `legacyId` present more than once, keeps the oldest document and deletes the others, removing their storage ids only if no remaining item references them; prints what it removed.
- `remove` mutation: deletes the item and the storage ids that no other item references.
- `create` / `update` validate `photos`: each entry matches `^https?://` or is a non-empty id up to 64 chars, at most 20 entries.

`photos.ts`:

- `generateUploadUrl` mutation.
- `removeFiles` mutation: deletes the given storage ids that no item references; skips malformed or already deleted ids without throwing. Reference check scans `items` (O(n), fine at ~1k items, commented in code).

Tests: `convex-test` with what-now's vitest setup, 100% coverage. The implementer proves the gate is not vacuous by breaking one line and seeing it fail.

### 2. Frontend data layer

- New `src/db/convex-client.utils.ts`: lazy `import('convex/browser')`, `ConvexHttpClient` with a custom `fetch` using `AbortController` (10 s timeout); `checkConvexUrl` calls `health` and compares with `expectedSchemaVersion = 1`. A unit test asserts client and server versions are equal.
- `Item` type: `id`, `createdAt`, `updatedAt`, `photos: { ref: string, url: string }[]`, plus today's business fields. No dependency on `appwrite` types.
- Mapper `docToItem` / `itemToDoc` at the boundary: `_id` -> `id`, drops `_creationTime` and `legacyId`, strips `undefined` keys, maps `photos` objects to refs on write. Round-trip tests include absent optionals.
- `database.utils.ts` is rewritten around Convex and keeps its `Result` contract and exported function names where possible. Removed: `getAppWriteIdFromUrl`, `itemIdToImageUrl`, `listImages`, `downloadImages`, `removeAppWriteFields`, `itemToAppWriteModel`, client-side item id and photo id slug generation. New: `checkConvexUrl`, `docToItem`, `itemToDoc`, `uploadPhoto`.
- Adding an item: `create` returns the id, the app navigates to `/item/details/<reference>`. Save is disabled while saving; a second click would anyway be rejected with `REFERENCE_EXISTS`.
- Routes take the reference (URL-encoded); the page finds the item in `state.items` case-insensitively and shows the not-found state otherwise. After a reference change on edit, the app navigates to the new URL.
- Details URL: `/item/details/<reference>/<name-slug>`. The name segment is informative only: optional, ignored for the lookup, may be missing or stale. It is `slugify(item.name)` from shuutils, cut to 60 chars. On open, when the segment is missing or differs from the current slug, the app rewrites the URL with `replace` (no new history entry), so shared links stay readable after a rename. Every in-app link to details includes it.
- The `single` route context is removed: `/item/details/:id/:context?` becomes `/item/details/:reference/:name?`. `navigateToSearch` passes `{ stepsBack: 2 }` in the router navigation state instead (the app's `navigate` helper already supports state); `page-item-details.tsx` reads it from `useLocation().state`, defaulting to 1. A shared or reloaded URL therefore always gets a 1-step back.
- `checkExisting` in `page-item-add-edit.tsx` becomes case-insensitive (same rule as the server) to warn before saving; the server stays the authority.
- Photo upload flow: fetch blob, `generateUploadUrl`, POST blob, then `create`/`update` with the new storage id. If the item write fails, the new uploads are removed with `removeFiles` (`logger.error`). Replaced storage ids are removed only after a successful `update`. A failed `removeFiles` logs `logger.warn` and never blocks the save.
- `itemPhotoToImageUrl` (or its replacement) reads `photo.url`; an empty URL renders `defaultImage` and logs `logger.warn`.
- Error codes mapped to typed `Result` errors, with copy:

| Code               | Copy                                                          |
| ------------------ | ------------------------------------------------------------- |
| `ITEM_NOT_FOUND`   | "This item no longer exists, it may have been deleted"        |
| `REFERENCE_EXISTS` | "Another item already uses this reference"                    |
| `BARCODE_EXISTS`   | "Another item already uses this barcode"                      |
| `UPLOAD_FAILED`    | "Photo 2 of 3 failed to upload, nothing was saved, try again" |
| `LIST_FAILED`      | "Could not load items, check your connection or Settings"     |

- `LIST_FAILED` keeps the cached Dexie items visible and logs.
- The app never logs the deployment URL (unit test).

### 3. Settings

- `credentials` becomes `{ convexUrl, wrap }`. Field order and testids: "Convex deployment URL" (`settings-convex-url`, required), "WrapAPI key (optional, enables barcode suggestions)" (`settings-wrap`), Save (`settings-save`), disabled until the URL is valid and while checking.
- URL normalisation: trim, remove a trailing slash, rewrite `.convex.site` to `.convex.cloud`. Accepted shape `^https://[a-z0-9-]+\.convex\.cloud$`; local dev URLs are not accepted.
- States and copy:
  - validating: Save disabled, label "Checking..."
  - invalid format: "Use your deployment URL, like https://happy-animal-123.convex.cloud"
  - unreachable: "This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder"
  - older schema: "This deployment runs an older schema, redeploy the convex/ folder from this repo" (same with "newer" when ahead)
  - offline: "You are offline, connect to save the URL"
  - success: toast "Connected to Convex", reload to home
- No migration banner: Stuff Finder has a single user, the empty URL field is enough. The WrapAPI field is hidden while barcode suggestions are unused; the stored key is kept.
- Saving a different URL empties `state.items` and the Dexie cache first, so another deployment's data is never shown.
- The URL is shown unmasked in the field, never logged.

### 4. Dexie v2

- `version(2).upgrade()` (logic in `db-upgrade.ts` so it is unit-tested; `db.ts` is excluded from coverage): leaves the old `items` table empty (the cache moves to the new `itemsById` table), deletes `itemsTimestamp`, rewrites `credentials` to `{ convexUrl: '', wrap }`, keeps `display` and `theme`.
- A failed upgrade deletes and recreates the DB once, with `logger.error`, and falls back to an empty cache.
- `db.ts` closes the DB on `versionchange` so an old tab never blocks the upgrade.
- A v2 database cannot be opened by the v1 release: the README says an app rollback needs "clear site data".

### 5. Items UI

- First load with an empty cache shows `AppLoader` ("Loading your items..."); a failed fetch shows a retry button (`items-retry`) and a link to Settings, never an empty list that reads as data loss.
- Item save is not optimistic: spinner, Save disabled; any photo failure aborts the whole save, cleans up orphan uploads, keeps the form values and toasts the error.
- Images fall back to `defaultImage` on `onError` with `logger.warn`.
- "Download items" exports `list` as JSON without photo URLs (bearer URLs must not end up in files).

### 6. Data import (`src/bin/import-backup.ts` + pure `src/bin/import-backup.utils.ts`)

Node native TypeScript, no new dependency, not shipped in the bundle. Uses `.ts` import extensions and no enums.

Flags: `--items <file>`, `--files <file>`, `--pictures <dir>`, `--url <url>` or env `CONVEX_URL`, `--apply`, `--out <dir>` (default current directory, never the backup folder), `--help`. Exit code 0 on success, 1 on any error, with a message on stderr saying what failed and how to fix it.

Photo resolution, per ref: look the ref up by `$id` in `files.json`, take its `name`, replace `/` with `_`, and read `pictures/<name>`. A ref missing from `files.json`, or whose file is missing from `pictures/`, is unresolved. An `^https?://` ref is kept as an external URL. A file used by two refs is uploaded once and reused.

Flow:

1. Dry run (default): resolves photos, writes `import-report.json` (unresolved refs and collisions), prints counts. If items already exist in the deployment, prints the parity check (below).
2. `--apply`: refuses to run when an unresolved ref remains (none in the current backup). Also refuses when references or barcodes collide (case-insensitive) inside the backup or with items already in the deployment, because `npx convex import` bypasses the mutations and their checks; the dry-run report lists the collisions so they are fixed in the backup before the run. Writes `referenceKey` / `barcodeKey` itself. Queries `list` and skips backup items whose slug already exists as a `legacyId`. Uploads photos sequentially with `generateUploadUrl`, recording each `filename -> storageId` in `import-state.json` after each upload so a re-run reuses them. Writes `items.jsonl` (`legacyId` = old `$id`, `createdAt` / `updatedAt` from the backup, `updatedAt` falling back to `createdAt` when empty, `photos` as refs).
3. The user ingests: `npx convex import --prod --table items --append items.jsonl`.
4. The user re-runs the dry run: parity check prints backup count vs deployment count, backup items missing from the deployment, and `legacyId`s present more than once. Duplicates (only possible if the same `items.jsonl` was ingested twice) are listed with the exact command to remove them: `npx convex run --prod items:dedupeByLegacyId`.

Never prints or writes the deployment URL (deployment name only); test: output and report contain no `https://`. Never deletes anything.

Tests: photo resolution (found, `/` in name, missing from `files.json`, missing file, external URL, shared file), jsonl writer, existing-`legacyId` filter, reference/barcode collision detection, state file reuse, parity and duplicate detection, arg parser.

### 7. PWA / offline

- Replace the `appwrite-images` workbox cache with one for `*.convex.cloud/api/storage/*` (CacheFirst).
- Check whether Convex storage sends CORS headers (needs a deployment). If yes: `<img crossOrigin="anonymous">` and cacheable statuses `[200]`. If not: `[0, 200]` with `maxEntries: 200` and 30 days (opaque responses take ~7 MB of quota each in Chrome). Verified in Chrome DevTools storage before merge.
- Convex file URLs are bearer URLs valid until the file is deleted; they are refreshed at each successful `list`.

### 8. Tooling

- Add `convex` (pinned to what-now's version) and `convex-test` (plus its peer if what-now needs one); `convex:dev` script; `convex/tsconfig.json` in `lint:types`.
- vitest `include` adds `convex/**/*.test.ts`; coverage adds `convex`, excluding `convex/_generated` and the `src/bin/import-backup.ts` entry point (the import tests live in `src/bin/`).
- `_generated/` is copied from what-now and adjusted by hand, then regenerated by the owner's own `convex dev` before merge (pre-merge checklist item).
- e2e: stubs on `**/api/**` in Convex wire format (`{"status":"success","value":...}` and `{"status":"error",...}`) for health, list, create, update, generateUploadUrl, plus the `*/api/storage/*` image route; failure stubs for 500, `ConvexError` and timeout on the connect flow.

### 9. Cleanup and docs

- Remove `appwrite` from `package.json`, all Appwrite code, mocks, e2e routes and wording.
- README:
  - security notice first: anyone with the URL can read and change the data, and `generateUploadUrl` is public so anyone can fill the free tier; self-hosted Convex unsupported
  - quickstart in order: deploy `convex/`, dry run, `--apply`, `npx convex import --append`, parity re-check, paste URL in Settings, release
  - `--help` sample, troubleshooting (unreachable, stale schema, default image shown, duplicates)
  - backup: `npx convex export --include-file-storage` (the in-app JSON export is items only)
  - rollback: previous release + "clear site data"; Appwrite stays valid only until the first new write in Convex
  - Convex free-tier limits to watch (storage, bandwidth, function calls)
  - how to bump `convex` and `_generated` together
- CHANGELOG / version via the normal release flow (not in this plan).

## Constraints

From the repo's CLAUDE.md: camelCase constants, `undefined` not `null`, `invariant` not `!`, no silent failures (`logger.error` / `logger.warn`), never disable a lint rule without asking, tests use `getByTestId` only, `pnpm check` (100% coverage, e2e) passes before every commit, UI changes verified in Chrome (Settings hover and disabled states).

Safety: the implementer never runs `npx convex deploy`, logs in to Convex, runs the import with `--apply` or `npx convex import`, or touches the Appwrite project without the owner starting it. Never modify or delete `backup/` before the migration is validated.

## Out of scope (added to TODOS.md)

- Shared-secret token for mutations.
- Realtime subscriptions.
- Pagination of `list` past ~3000 items.
- Conflict check on `update` (`expectedUpdatedAt`).

## Tasks

- [x] **T1 (P1) convex**: schema, `items.ts` (health, list, create, update, remove), `photos.ts` (generateUploadUrl, removeFiles), photo validation, reference/barcode uniqueness and keys, `getByReference`, `dedupeByLegacyId`, `ConvexError`, convex-test suite. Files: `convex/*`. Verify: coverage 100%, non-vacuous. Done: `convex` 1.51.1, `convex-test` 0.0.76 with `@edge-runtime/vm`; invalid name, reference or photos throw `ConvexError({ code: "INVALID_ITEM", field, reason })`; `convex/_generated` was produced offline with `convex codegen --system-udfs` and is regenerated by the owner's first `npx convex dev`.
- [x] **T2 (P1) client**: `convex-client.utils.ts` (timeout fetch), `Item` type rename (`id`, `createdAt`, `updatedAt`, `photos: {ref,url}[]`) across `src/`, mapper, `database.utils.ts` rewrite, upload and orphan cleanup, routes by reference with optional name segment and URL rewrite, `single` moved to navigation state, case-insensitive `checkExisting`, error codes and copy, items UI states. Files: `src/db`, `src/utils`, `src/types`, `src/pages`, `src/components`. Verify: unit tests + `pnpm check`. Done: `appwrite` removed; external photo URLs that cannot be downloaded are kept as-is, only a failed upload aborts with "nothing was saved"; path helpers live in `src/utils/item-path.utils.ts`. Pulled forward from T3: settings URL field + optional wrap (minimal, no states/banner yet), Dexie v2 upgrade (`itemsById` table, old `items` table emptied, credentials reset to `{ convexUrl: '', wrap }`). Pulled forward from T5: workbox `convex-images` cache, e2e Convex stubs (abort + delete success, no failure stubs yet).
- [x] **T3 (P1) settings and Dexie**: URL field + optional wrap, normalisation, states and copy, migration banner, Dexie v2 upgrade, `versionchange`. Files: `src/utils/settings.utils.ts`, `src/pages/page-settings*`, `src/db/*`. Verify: unit, e2e, Chrome hover/disabled. Done: dedicated form `src/components/app-settings-form.tsx` (testids `settings-convex-url`, `settings-convex-url-error`, `settings-wrap`, `settings-save`, `settings-error`), logic and copy in `src/utils/settings.utils.ts` (`normalizeConvexUrl`, `saveSettings`); the upgrade logic lives in `src/db/db-upgrade.ts` (`db-migrate.ts` already holds the localStorage migration); the migration banner and its `convexUpgrade` flag were dropped later (single user), and the WrapAPI field hidden; `openDatabase` in `db-init.ts` deletes and recreates the DB once on a failed open; a failed first load with a URL set gives status `failed` (cached items stay usable) instead of `settings-required`. Section 5 items UI: `AppItemsStatus` (in `src/app.tsx`) shows the "Loading your items..." loader on an empty cache and, after a failed load, a bar with `items-retry` and `items-settings`; start and retry share `loadItems` in `src/utils/items-load.utils.ts`.
- [x] **T4 (P1) import**: photo resolution through `files.json`, jsonl writer, `legacyId` filter, reference/barcode collision gate, state file, gates, parity and duplicates, arg parser, dry run on the real backup. Files: `src/bin/*`. Verify: unit tests + dry-run report. Done: in `src/bin/` (not `scripts/`) to use the existing lint override for Node builtins; run with `pnpm run import:backup -- ...` or `node src/bin/import-backup.ts`; report logic in `import-backup.report.ts`; items the backend would refuse (empty name or reference, unknown status, more than 20 photos) also block `--apply`; dates are normalised to ISO `Z`; a schema test inserts the generated documents with convex-test and reads them back through `items:list`. Dry run on the real backup: 932 items, 0 unresolved photos, 0 invalid items, 0 collisions, one photo shared by two items (uploaded once).
- [x] **T5 (P2) tooling and PWA**: deps pinned, vitest/coverage, `lint:types`, workbox cache, CORS check, e2e Convex stubs incl. failures. Files: `package.json`, `vite.config.ts`, `e2e/app.test.ts`. Verify: `pnpm check`, Chrome DevTools storage. Done except the CORS check, which needs a deployment (owner, tracked in `TODOS.md`): workbox `convex-images` keeps the no-CORS setting (`[0, 200]`, 200 entries, 30 days); e2e stubs in Convex wire format for update, create with photo upload (`generateUploadUrl` + storage POST), `REFERENCE_EXISTS` refusal, a storage photo, and the connect flow failures (500, `ConvexError`, 10 s timeout).
- [x] **T6 (P2) docs**: README per section 9. Files: `README.md`. Verify: read-through. Done: README Convex section (security notice, quickstart, import with `--help` sample, troubleshooting, backup, rollback, free tier, updating Convex); CLI flags checked against `convex` 1.51.1 `--help`.
- [x] **T7 (P3) TODOS.md**: add the "Out of scope" items. Files: `TODOS.md`. Verify: diff. Done, plus the CORS check left to the owner.

## Migration runbook (run by the owner)

1. Deploy the backend: `npx convex deploy`, note the deployment URL.
2. Dry run: `node src/bin/import-backup.ts --items backup/2026-12-06_stuff-finder_items.json --files backup/2026-12-06_stuff-finder_files.json --pictures backup/pictures --url ...`. Fix unresolved photos (none expected) and reference/barcode collisions.
3. `--apply`: uploads photos, writes `items.jsonl`. Safe to re-run after an interruption.
4. Ingest once: `npx convex import --prod --table items --append items.jsonl`.
5. Dry run again: parity check. If it lists duplicates, run the command it prints.
6. Release the app; on first open the cache is cleared and Settings asks for the URL (WrapAPI key kept).
7. Check items, photos, one edit and one add in the app.

Rollback: previous release + "clear site data"; Appwrite is never modified, but it stays current only until the first new write in Convex.
