<!-- /autoplan restore point: "/home/rominou/Projects/github/stuff-finder/.gstack/tmp/autoplan/master-autoplan-restore-20261205-125045.md" -->

# Migrate stuff-finder backend from Appwrite to Convex

## Implementation plan

### Goal

Replace Appwrite (items table + image bucket) with a single Convex deployment, modelled on `/home/rominou/Projects/github/what-now/` (single-tenant, unauthenticated, the deployment URL is the only secret). The Settings page drops its 3 Appwrite ids (`databaseId`, `collectionId`, `bucketId`) for ONE field: the Convex deployment URL. Existing data is backed up in `/home/rominou/Downloads/backup/` (`2026-12-05_stuff-finder_items.json`: 932 items, 936 photo refs; `2026-12_Stuff Finder pictures/`: 931 files, 21 MB) and must be imported into the new deployment.

### Current state (verified)

- `src/utils/database.utils.ts` (295 lines) is the whole Appwrite layer: `getItemsRemotely`, `addItemRemotely`, `updateItemRemotely`, `deleteItemRemotely`, `uploadImage`, `deleteImageRemotely`, `listImages`, `downloadImages`, `downloadItems`, `itemIdToImageUrl` (hardcoded `cloud.appwrite.io/v1/storage/buckets/<bucketId>/files/<id>/view?project=stuff-finder`), `getAppWriteIdFromUrl`.
- Credentials `{bucketId, collectionId, databaseId, wrap}` live in `state.credentials`, persisted to Dexie `meta`; `settings.utils.ts` + `page-settings.tsx` + `page-settings.schemas.ts` render the 3-field form; `state.status === 'settings-required'` redirects to /settings.
- `Item` type uses Appwrite fields `$id`, `$createdAt`, `$updatedAt`; `ItemModel` extends `Models.Row` from `appwrite`. Photos are stored on the item as Appwrite file ids (e.g. `x13-anti-spy-photo-0-webp`, ids are `slugify(filename with _ and . replaced by -).slice(0, 36)`), resolved to URLs by `itemPhotoToImageUrl`.
- Offline-first: Dexie (`db-init.ts`) caches `items`, `itemsTimestamp`, `credentials`, `display`, `theme`; `vite.config.ts` has a workbox runtime cache `appwrite-images` for `cloud.appwrite.io/v1/storage`.
- Other Appwrite touchpoints: `e2e/app.test.ts` (route mocks on `cloud.appwrite.io`), `database.mock.ts`, `database.test.ts` (+ snapshot), `settings.test.ts`, `page-settings.test.ts`, `forms.test.ts`, `state.test.ts`, `item.utils.ts`, `suggestions.utils.ts`, `mock.utils.ts`, `page-item-add-edit.tsx`, `constants.ts`, `README.md`, `package.json` (`appwrite` dep).
- Reference implementation (what-now): `convex/schema.ts`, `convex/tasks.ts` (`health` query returning `schemaVersion`, upsert/list/clear mutations), `convex/http.ts`, `src/db/sync-client.utils.ts` (lazy `import('convex/browser')`, `ConvexHttpClient`, `checkSyncUrl` validating the URL via `health` and a `schemaVersion`), `src/components/sync-setting.tsx`. Backup data analysis: 874/936 photo refs match a backup file by exact slug, 13 more differ only by extension, 49 refs have no exact file (many are 36-char-truncated ids like `my-super-generic-led-light-photo-0-j`, so a prefix match is needed; the remainder must be reported, not silently dropped).

### Target design (after CEO auto-decisions D1-D7)

1. **Convex backend** (`convex/` dir, own `tsconfig.json`, `_generated/` committed like what-now):
   - `schema.ts`: ONE table `items` (fields mirroring `itemModelSchema`, plus `itemId: string` slug id, `createdAt`, `updatedAt` as ISO strings, `photos: string[]` where each entry is an external URL when it starts with `http`, otherwise a Convex storage id; `list` wraps `ctx.storage.getUrl` so a malformed or deleted id yields `""` and a `console.warn`), index `by_item_id`. No `photos` table, no HTTP router (D2).
   - `items.ts`: `health` (returns `schemaVersion`), `list` (every item, each with a parallel `photoUrls: string[]` resolved with `ctx.storage.getUrl`, external URLs passed through), `create` (rejects an existing `itemId`, as today's `createRow` does), `update` (rejects an unknown `itemId`), `remove` (deletes only storage ids no other item references); the server sets `createdAt` on create and `updatedAt` on every write, and only an internal `importItem` mutation (used by the import script through `npx convex run`-equivalent admin key flow or a dedicated public-but-idempotent `importItem`, decided at implementation with the user) may supply them. No public wipe: `clearAll` is an `internalMutation` reachable only with `npx convex run` (D3).
   - `photos.ts`: `generateUploadUrl` mutation, `removeFiles` mutation (deletes given storage ids that no item references any more).
   - Unit tests with `convex-test` (as in what-now), 100% coverage kept.
2. **Frontend data layer**: new `src/db/convex-client.utils.ts` (lazy `import('convex/browser')`, `ConvexHttpClient`), `checkConvexUrl` (health + `expectedSchemaVersion`), same `Result` contract as today so callers (`item.utils.ts`, `page-item-add-edit.tsx`) change minimally. `database.utils.ts` is rewritten around Convex but keeps its exported function names where possible. `Item` keeps `$id/$createdAt/$updatedAt`: Convex forbids `$`-prefixed field names, so a `docToItem` / `itemToDoc` mapper lives at the boundary (D1). Type shape: `Item.photos` stays `string[]` (storage ids or external URLs) and `Item` gains `photoUrls: string[]` (parallel, resolved by `list`; empty string when `getUrl` returned null, rendered as `defaultImage` and logged with `logger.warn`); `itemPhotoToImageUrl` reads `photoUrls` by index. Cached `photoUrls` are refreshed at each successful fetch. New exports: `checkConvexUrl`, `docToItem`, `itemToDoc`, `uploadPhoto`; removed: `getAppWriteIdFromUrl`, `itemIdToImageUrl`, `listImages`, `downloadImages`, `removeAppWriteFields`, `itemToAppWriteModel`; other names are kept. `schemaVersion` starts at 1 in `convex/items.ts` and `expectedSchemaVersion = 1` in the client, bumped together. An upload whose `upsert` then fails deletes the orphan upload via `removeFiles` and logs with `logger.error`; a failed `removeFiles` is logged with `logger.warn` and never blocks the save. `removeFiles` only deletes ids that no item still references (checked server-side by scanning items, O(n), fine at ~1k items); `remove` uses the same check so a storage file shared by two items (the import reuses a file matched by two refs) is kept, tested with a shared-id case. `list` reads about 932 items plus one `getUrl` each, well under Convex per-function read limits; re-check past ~5000 items. Upload flow: fetch blob, `generateUploadUrl`, POST blob, `upsert` the item with the returned storage id; old storage ids are deleted only after the item update succeeded.
3. **Settings**: `credentials` becomes `{ convexUrl: string }`; one text field "Convex deployment URL", validated by regex then by `checkConvexUrl` with the same unreachable / stale-schema messages as what-now. Remove `bucketId/collectionId/databaseId`; `wrap` is the WrapAPI key used by `suggestions.utils.ts:42` (not an Appwrite id) and is KEPT as an optional second field (D8), so credentials are `{ convexUrl, wrap }`. Dexie `version(2)` has an `.upgrade()` callback that clears the `items` table and deletes the `meta` key `itemsTimestamp` and rewrites `credentials` to `{ wrap }` only, no `convexUrl` (so the user's WrapAPI key survives and the status becomes `settings-required`), keeping `display`/`theme`; stores are unchanged; the upgrade logic lives in `db-migrate.ts` so it is unit-testable (`db.ts` is excluded from coverage), so the status becomes `settings-required` until a URL is entered (D5). "Download items" keeps working (JSON export of `list`). `downloadImages`/`listImages` are dropped (unused by the UI; `npx convex export --include-file-storage` replaces them).
4. **Data import** (D6): `scripts/import-backup.ts` (Node native TypeScript, no new dependency) + a pure, unit-tested matcher `scripts/import-backup.utils.ts`. Input: the backup JSON + the picture folder + `CONVEX_URL`. Per photo ref it resolves a file (exact slug of the filename, then extension drift, then 36-char prefix match; a prefix matching several files is reported as ambiguous and left unresolved, never picked at random; an http(s) photo ref is kept as an external URL; a file matched by two refs is uploaded once and reused), uploads to Convex storage, then upserts the item with `createdAt`/`updatedAt` preserved and `photos` rewritten to storage ids. Idempotent (an item whose `itemId` exists is skipped; `--force` re-upserts its fields and reuses already-uploaded photos, never duplicating uploads; `itemId` is the existing unique slug `$id`, the backup has 0 duplicates, and the `by_item_id` index serves this lookup), `--dry-run` default-on until `--apply` is passed, prints a report of unresolved photo refs and writes it to the `--out` path (default `./import-report.json` in the current directory, never inside the backup folder; `--force` still requires `--apply` to write); never deletes anything. Not shipped in the app bundle.
5. **PWA/offline**: replace the `appwrite-images` workbox cache with one for `*.convex.cloud/api/storage/*` (CacheFirst, same expiration, `cacheableResponse` statuses `[0, 200]` because the images are cross-origin). Dexie caching of items (now including `photoUrls`) is otherwise unchanged. Convex file URLs are bearer URLs valid until the file is deleted.
6. **Cutover** (D4): hard cut in one PR, no Appwrite code path kept; rollback = redeploy the previous release, the Appwrite data is never modified by this work.
7. **Tooling**: add `convex` and `convex-test` (plus its edge-runtime peer if what-now needs one) to `package.json`; add `convex/tsconfig.json` to `lint:types` and a `convex:dev` script; extend vitest `include` to `convex/**/*.test.ts` and `scripts/**/*.test.ts` and coverage `include` to `convex` and `scripts`, excluding `convex/_generated` and the thin `scripts/import-backup.ts` entry point; `_generated/` is copied from the what-now pattern and hand-adjusted, then regenerated by the user's own `convex dev` (the implementer never logs in). Scripts use `.ts` import extensions and no enums (Node 24 type stripping). e2e stubs `**/api/query` and `**/api/mutation` on the Convex URL (health, list, upsert, generateUploadUrl) and the `*/api/storage/*` image route; stubs answer in Convex's wire format (`{"status":"success","value":<Convex JSON encoding>}`).
8. **Cleanup**: remove `appwrite` from `package.json`, Appwrite wording in README/settings, `Models` import in `item.types.ts`, Appwrite mocks in tests/e2e; update README (setup: `npx convex dev` / deploy, paste URL, backup with `npx convex export --include-file-storage`), CHANGELOG/VERSION via the normal release flow (not in this plan).

### Constraints from the repo's CLAUDE.md

camelCase constants, `undefined` not `null`, `invariant` not `!`, no silent failures (`logger.error/warn`), never disable a lint rule without asking, tests use `getByTestId` only, `pnpm check` (100% coverage, e2e) must pass before every commit, UI changes verified in Chrome (settings page hover/disabled states).

### Safety constraints for the implementer

Never run `npx convex deploy`, `convex dev` login, the import script with `--apply`, or anything touching the user's Appwrite project without the user starting it themselves (interactive login + a production data write). Never modify or delete `/home/rominou/Downloads/backup/`.

<!-- autoplan-accepted:ceo -->

- Settings holds one required field, the Convex deployment URL (plus the optional WrapAPI key, D8), validated by a regex and by the `health` query with `schemaVersion`; test: settings unit test + e2e connect flow with stubbed Convex responses.
- Backend is one `items` table plus `_storage`; photos are served through `ctx.storage.getUrl` in `list`; no public wipe mutation exists; test: `convex-test` suite at 100% coverage.
- `Item` keeps its `$id/$createdAt/$updatedAt` shape and a mapper converts at the Convex boundary; test: mapper round-trip unit test.
- `scripts/import-backup.ts` imports the 932 items and resolves photo files (exact, extension drift, 36-char prefix), is idempotent, dry-run by default, reports unresolved refs, never deletes anything; test: unit tests of the matcher against fixtures built from the real filename patterns.
- Hard cut in one PR; `appwrite` dependency and all Appwrite code, mocks and wording are removed; `pnpm check` (100% coverage, e2e) passes before commit; settings page verified in Chrome including hover and disabled states.
- `wrap` stays an optional second settings field (D8); suggestions keep working; Settings is one required field (the URL) plus the optional WrapAPI key.
- Dexie `version(2).upgrade()` clears `items`, deletes `itemsTimestamp` and rewrites `credentials` to `{ wrap }` only (wrap survives, status is `settings-required`) while keeping `display`/`theme`; tested through `db-migrate.ts`.
- `convex` and `convex-test` are added; vitest include and coverage cover `convex/` and `scripts/` (minus `_generated` and the entry point); `convex/tsconfig.json` is in `lint:types`.
- Photos with a null storage URL render `defaultImage` and log `logger.warn`; orphan uploads are cleaned up; `removeFiles` deletes only unreferenced ids.
- The README documents Convex setup and `npx convex export --include-file-storage`; the workbox cache targets `*.convex.cloud/api/storage/*`.
- `create` rejects an existing `itemId` and `update` rejects an unknown one; the server owns `createdAt`/`updatedAt` outside the import path; `remove` and `removeFiles` never delete a storage id still referenced by another item; photo entries starting with `http` are external URLs, other entries are storage ids and a failing `getUrl` yields an empty URL; the import report is written to `--out` (default current directory) never into the backup folder; e2e stubs use Convex's `{status,value}` wire format; the workbox cache accepts opaque (status 0) responses; tests for each.
- Supersedes the earlier `importItem` idea: there is NO public or internal `importItem`; the import script uploads photos with the public `generateUploadUrl`, writes `items.jsonl` (fields incl. `createdAt`/`updatedAt`, `photos` as storage ids) and the user ingests it with `npx convex import --table items --append items.jsonl`; test: matcher + jsonl writer unit tests.
- `--apply` writes the unresolved-photo report BEFORE any upload and refuses to run when unresolved or ambiguous refs exist unless `--accept-unresolved` is passed; after the run it prints a parity check (item count vs backup, photos resolved vs total); the README states that rollback to Appwrite only holds until the first new write in Convex.
- A photo entry is an external URL only when it matches `^https?://`; every other value is a storage id.
- `convex` is pinned to the same version as what-now; the user regenerates `convex/_generated` with their own `convex dev` before merge.
- Motivation (user-stated): one backend and one URL setting, the same as what-now; the README states the Convex free-tier limits to watch (storage, bandwidth, function calls).
- The implementer never deploys, logs in to Convex, runs the import with `--apply`, or touches `/home/rominou/Downloads/backup/` or the Appwrite project without the user.

<!-- /autoplan-accepted:ceo -->

<!-- autoplan-accepted:design -->

- Settings follows the DD1 state table with its exact copy, URL normalisation (trim, trailing slash, `.convex.site` to `.convex.cloud`), 10 s timeout and the accepted URL shape; field order and testids per DD2/DD10; Save disabled until valid and while checking; test: settings unit tests per state + e2e connect flow, and a Chrome check of hover and disabled states.
- The Dexie upgrade rewrites `credentials` to `{ wrap }` and does NOT clear cached items; the first successful `list` replaces them, changing the URL empties them first; the migration banner shows only when the upgrade cleared the credentials; supersedes the CEO wording that the upgrade clears `items`; test: db-migrate unit tests + e2e.
- First load shows `AppLoader`; a failed fetch shows a retry button and a Settings link; item save is non-optimistic, disabled with a spinner while uploading, aborts as a whole on any photo failure with orphan cleanup, keeps the form values, and toasts the error; photos fall back to `defaultImage` on `onError`; "Download items" strips `photoUrls`; the URL is never logged.
- The README states that anyone with the URL can read and change the data and lists the step order deploy, dry run, import, release.

<!-- /autoplan-accepted:design -->

<!-- autoplan-accepted:dx -->

- The import script never prints or writes the Convex URL (deployment name only); test: output and report contain no `https://`.
- `create` and `update` throw `ConvexError` with codes `ITEM_EXISTS` and `ITEM_NOT_FOUND`, mapped to typed `Result` errors in `database.utils.ts`; test: convex-test and mapping unit test.
- Supersedes the import wording in target-design section 4 (upserts, `--force`): the script filters existing `itemId`s out of `items.jsonl` using `list`, keeps a resumable `import-state.json`, has no `--force`, and a post-ingest dry run reports parity and duplicates; test: filter, state and duplicate-check unit tests.
- Import CLI flags `--items --pictures --url --apply --accept-unresolved --out --limit --map --help`, exit codes 0/64/2/3/4, stable error codes with what and fix on stderr; test: arg parser and message unit tests.
- App error table with copy for `ITEM_EXISTS`, `ITEM_NOT_FOUND`, `UPLOAD_FAILED`, `LIST_FAILED`; a failed Dexie upgrade is logged and falls back to an empty cache; e2e failure stubs (500, ConvexError, timeout).
- README: security notice first, copy-paste quickstart, `--help` sample, troubleshooting, bump and rollback notes.

<!-- /autoplan-accepted:dx -->

<!-- autoplan-accepted:eng -->

- The Dexie v2 upgrade clears `items` and `itemsTimestamp` and rewrites `credentials` to `{ wrap }` (supersedes the design bullet that kept cached items); `itemPhotoToImageUrl` tolerates a missing `photoUrls`; a failed upgrade recreates the DB once with `logger.error`; `db.ts` closes the DB on `versionchange`; the README says app rollback needs "clear site data"; test: v1-shaped cache, upgrade throw, versionchange.
- Images are rendered with `crossOrigin="anonymous"` and cached with `[200]` when Convex storage sends CORS headers, else `[0, 200]` with `maxEntries: 200` and 30 days; verified in Chrome DevTools storage before merge.
- Where prose in this plan conflicts, the accepted bullets win; final names are `create`/`update` (no `upsert`, no `importItem`, no `--force`); `--limit n` imports the first n items; `--map file.json` maps photo refs to picture filenames and overrides the matcher; test: arg parser and matcher.
- Internal `dedupeItems` mutation (oldest kept, run via `npx convex run`), printed by the parity check when duplicates exist; `import-state.json` records `ingested`; `--discard` removes uploaded-but-unreferenced files through `removeFiles`; test: dedupe and discard.
- The mapper drops `_id`/`_creationTime`, strips `undefined`, maps `null` to `""`; the 10 s timeout uses a custom `fetch` with `AbortController` given to `ConvexHttpClient`; `create`/`update` validate `photos` entries (`^https?://` or a non-empty id up to 64 chars, at most 20) and `removeFiles` skips malformed ids; test each.
- `LIST_FAILED` keeps cached items visible and logs; `convex/` tests copy what-now's vitest setup and the implementer proves the 100% gate is not vacuous; the app never logs the URL; e2e stubs cover `{status:"error"}` with route `**/api/**`.
- README: JSON export is items only, backup is `npx convex export --include-file-storage`, self-hosted Convex unsupported.

<!-- /autoplan-accepted:eng -->

## Review record

<!-- autoplan-baseline-edits:ceo {"sourceSha256":"12ef863a3e8cfc79f8f45ab2b25fbe10cbc415482eec879743464918854cf43b","replacements":[{"oldText":"Remove `bucketId/collectionId/databaseId/wrap`.","newText":"Remove `bucketId/collectionId/databaseId`; `wrap` is the WrapAPI key used by `suggestions.utils.ts:42` (not an Appwrite id) and is KEPT as an optional second field (D8), so credentials are `{ convexUrl, wrap }`."},{"oldText":"Dexie version 2 clears the cached `items` and `itemsTimestamp` (their photo ids are Appwrite ids) and drops the old credentials shape,","newText":"Dexie `version(2)` has an `.upgrade()` callback that clears the `items` table and deletes the `meta` key `itemsTimestamp` and rewrites `credentials` to `{ wrap }` only, no `convexUrl` (so the user's WrapAPI key survives and the status becomes `settings-required`), keeping `display`/`theme`; stores are unchanged; the upgrade logic lives in `db-migrate.ts` so it is unit-testable (`db.ts` is excluded from coverage),"},{"oldText":"\"Download items\" keeps working.","newText":"\"Download items\" keeps working (JSON export of `list`). `downloadImages`/`listImages` are dropped (unused by the UI; `npx convex export --include-file-storage` replaces them)."},{"oldText":"a `docToItem` / `itemToDoc` mapper lives at the boundary (D1).","newText":"a `docToItem` / `itemToDoc` mapper lives at the boundary (D1). Type shape: `Item.photos` stays `string[]` (storage ids or external URLs) and `Item` gains `photoUrls: string[]` (parallel, resolved by `list`; empty string when `getUrl` returned null, rendered as `defaultImage` and logged with `logger.warn`); `itemPhotoToImageUrl` reads `photoUrls` by index. Cached `photoUrls` are refreshed at each successful fetch. New exports: `checkConvexUrl`, `docToItem`, `itemToDoc`, `uploadPhoto`; removed: `getAppWriteIdFromUrl`, `itemIdToImageUrl`, `listImages`, `downloadImages`, `removeAppWriteFields`, `itemToAppWriteModel`; other names are kept. `schemaVersion` starts at 1 in `convex/items.ts` and `expectedSchemaVersion = 1` in the client, bumped together. An upload whose `upsert` then fails deletes the orphan upload via `removeFiles` and logs with `logger.error`; a failed `removeFiles` is logged with `logger.warn` and never blocks the save. `removeFiles` only deletes ids that no item still references (checked server-side by scanning items, O(n), fine at ~1k items); `remove` uses the same check so a storage file shared by two items (the import reuses a file matched by two refs) is kept, tested with a shared-id case. `list` reads about 932 items plus one `getUrl` each, well under Convex per-function read limits; re-check past ~5000 items."},{"oldText":"then 36-char prefix match),","newText":"then 36-char prefix match; a prefix matching several files is reported as ambiguous and left unresolved, never picked at random; an http(s) photo ref is kept as an external URL; a file matched by two refs is uploaded once and reused),"},{"oldText":"Idempotent (an item whose `itemId` exists is skipped unless `--force`)","newText":"Idempotent (an item whose `itemId` exists is skipped; `--force` re-upserts its fields and reuses already-uploaded photos, never duplicating uploads; `itemId` is the existing unique slug `$id`, the backup has 0 duplicates, and the `by_item_id` index serves this lookup)"},{"oldText":"writes it to a file;","newText":"writes it to the `--out` path (default `./import-report.json` in the current directory, never inside the backup folder; `--force` still requires `--apply` to write);"},{"oldText":"7. **Cleanup**:","newText":"7. **Tooling**: add `convex` and `convex-test` (plus its edge-runtime peer if what-now needs one) to `package.json`; add `convex/tsconfig.json` to `lint:types` and a `convex:dev` script; extend vitest `include` to `convex/**/*.test.ts` and `scripts/**/*.test.ts` and coverage `include` to `convex` and `scripts`, excluding `convex/_generated` and the thin `scripts/import-backup.ts` entry point; `_generated/` is copied from the what-now pattern and hand-adjusted, then regenerated by the user's own `convex dev` (the implementer never logs in). Scripts use `.ts` import extensions and no enums (Node 24 type stripping). e2e stubs `**/api/query` and `**/api/mutation` on the Convex URL (health, list, upsert, generateUploadUrl) and the `*/api/storage/*` image route; stubs answer in Convex's wire format (`{\"status\":\"success\",\"value\":<Convex JSON encoding>}`).\n8. **Cleanup**:"},{"oldText":"`upsert`, `remove` (deletes the item's storage files).","newText":"`create` (rejects an existing `itemId`, as today's `createRow` does), `update` (rejects an unknown `itemId`), `remove` (deletes only storage ids no other item references); the server sets `createdAt` on create and `updatedAt` on every write, and only an internal `importItem` mutation (used by the import script through `npx convex run`-equivalent admin key flow or a dedicated public-but-idempotent `importItem`, decided at implementation with the user) may supply them."},{"oldText":"each entry is a Convex storage id or an external http(s) URL)","newText":"each entry is an external URL when it starts with `http`, otherwise a Convex storage id; `list` wraps `ctx.storage.getUrl` so a malformed or deleted id yields `\"\"` and a `console.warn`)"},{"oldText":"(CacheFirst, same expiration).","newText":"(CacheFirst, same expiration, `cacheableResponse` statuses `[0, 200]` because the images are cross-origin)."}]} -->

### CEO Step 0 (mode: SELECTIVE EXPANSION, auto-decided)

Mode: SELECTIVE EXPANSION; approved decisions: none (auto-decided under /autoplan principles P1-P6).

REALITY: premise-table pass 9 claims verified, unverified=0 src/utils/suggestions.utils.ts:42
REALITY: already-done pass no convex work on origin/master since 2026-11-01 (grep -i convex empty) src/utils/database.utils.ts:1
REALITY: surface-check pass convex ^1.49.0 and ConvexHttpClient lazy import exist in the reference repo, getUrl bearer semantics read in the Convex docs src/constants.ts:51
REALITY: binding-decisions pass user decisions (Convex like what-now, one URL setting) only; no other binding decisions in the branch log CLAUDE.md:1
REALITY: numbers pass 932 items, 936 refs, 874 exact, 13 extension, 49 unresolved are [measured: backup-count.py]; ~1k items scale is [estimated] .gstack/tmp/backup-count.py:1
REALITY: deferred-asks pass no linked issue; deferred list: realtime, token, field rename, pagination TODOS.md:1
REALITY: pr-count pass one PR (hard cut), no ship-policy override package.json:1
REALITY: transaction-semantics n/a Convex mutations are transactional by construction; the import is idempotent per item, not transactional across storage and db convex/schema.ts:1
REALITY: prior-art pass the what-now repo is the adopted pattern (health+schemaVersion, lazy ConvexHttpClient); diverge on photos because stuff-finder needs binary files /home/rominou/Projects/github/what-now/src/db/sync-client.utils.ts:1
REALITY: contract-assumptions pass storage.getUrl semantics rechecked against docs.convex.dev/file-storage/serve-files, no cross-repo flag assumed src/utils/database.utils.ts:1
REALITY: dependency-fallback n/a no predecessor PR; the backup folder is the only external input and is read-only src/utils/database.utils.ts:1
REALITY: obligation-tiers pass must-ship: backend, client swap, settings, Dexie v2, import script; next PR: field rename; deferred: realtime, auth token src/utils/database.utils.ts:1

#### Decision ledger (CEO)

| ID and owner                                                  | Contract and evidence                                                                                                       | Current                                         | Proposed                                             | Status                                                                            | Exact approval and scope                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------ |
| D1 data model (CEO 0A)                                        | Convex rejects `$`-prefixed fields; `Item` is used in ~25 files                                                             | Appwrite `$id/$createdAt/$updatedAt` everywhere | A map at the boundary, B rename now                  | approved A (P3,P5: blast radius 2 files vs ~25)                                   | auto-decision, rename deferred to TODOS.md |
| D2 photo serving (CEO 0D)                                     | docs.convex.dev serve-files: getUrl bearer URL until file deletion; same exposure as today's Appwrite `mode=admin` view URL | HTTP action + photos table + site URL           | A getUrl in `list`, B HTTP action `/photo?key=`      | approved A (P5,P3: removes a table, a router, a `.site` derivation, a key scheme) | auto-decision                              |
| D3 destructive API (CEO 3)                                    | unauthenticated mutations: anyone with the URL can call them (data loss)                                                    | public `clearAll`                               | A internal only (`npx convex run`), B public         | approved A (concrete named harm: data loss)                                       | auto-decision                              |
| D4 cutover (CEO 9)                                            | backup exists, Appwrite data untouched                                                                                      | flag for one release                            | A hard cut, B flag                                   | approved A (P5: no dual code path, rollback = previous release)                   | auto-decision                              |
| D5 stale cache (CEO 9)                                        | Dexie holds Appwrite photo ids that would render broken images                                                              | keep cached items                               | A Dexie v2 clears items                              | approved A (concrete harm: broken images, wrong data)                             | auto-decision                              |
| D6 import (CEO 0B)                                            | 49 of 936 refs have no exact file                                                                                           | script report only                              | A idempotent dry-run-first script + report, B manual | approved A (P1)                                                                   | auto-decision                              |
| D7 auth token                                                 | spend/abuse risk if URL leaks: unbounded `generateUploadUrl`                                                                | none (user wants one URL)                       | A none, B shared secret env var                      | TASTE: A kept to honour "single url", B deferred; surfaced at the Phase 4 gate    | auto-decision                              |
| D8 wrap key (CEO 0B)                                          | `wrap` = WrapAPI key at suggestions.utils.ts:42, not an Appwrite id                                                         | n/a                                             | A keep as optional field, B drop suggestions         | approved A (P1: no silent feature loss; user only asked to remove the 3 ids)      | auto-decision, found by spec review        |
| E1 realtime subscriptions                                     | Convex's selling point but Dexie offline-first already covers freshness                                                     | none                                            | A add, B defer                                       | deferred to TODOS.md (P3, outside blast radius)                                   | auto-decision                              |
| E2 README backup doc (`convex export --include-file-storage`) | DX of owning the data                                                                                                       | none                                            | A add, B skip                                        | approved A (S effort, in blast radius, P1)                                        | auto-decision                              |

Approval readiness: PASS (all rows carry an auto-decision reference; none touches the user's stated direction).

<!-- autoplan-accepted:ceo -->

- Settings holds one required field, the Convex deployment URL (plus the optional WrapAPI key, D8), validated by a regex and by the `health` query with `schemaVersion`; test: settings unit test + e2e connect flow with stubbed Convex responses.
- Backend is one `items` table plus `_storage`; photos are served through `ctx.storage.getUrl` in `list`; no public wipe mutation exists; test: `convex-test` suite at 100% coverage.
- `Item` keeps its `$id/$createdAt/$updatedAt` shape and a mapper converts at the Convex boundary; test: mapper round-trip unit test.
- `scripts/import-backup.ts` imports the 932 items and resolves photo files (exact, extension drift, 36-char prefix), is idempotent, dry-run by default, reports unresolved refs, never deletes anything; test: unit tests of the matcher against fixtures built from the real filename patterns.
- Hard cut in one PR; `appwrite` dependency and all Appwrite code, mocks and wording are removed; `pnpm check` (100% coverage, e2e) passes before commit; settings page verified in Chrome including hover and disabled states.
- `wrap` stays an optional second settings field (D8); suggestions keep working; Settings is one required field (the URL) plus the optional WrapAPI key.
- Dexie `version(2).upgrade()` clears `items`, deletes `itemsTimestamp` and rewrites `credentials` to `{ wrap }` only (wrap survives, status is `settings-required`) while keeping `display`/`theme`; tested through `db-migrate.ts`.
- `convex` and `convex-test` are added; vitest include and coverage cover `convex/` and `scripts/` (minus `_generated` and the entry point); `convex/tsconfig.json` is in `lint:types`.
- Photos with a null storage URL render `defaultImage` and log `logger.warn`; orphan uploads are cleaned up; `removeFiles` deletes only unreferenced ids.
- The README documents Convex setup and `npx convex export --include-file-storage`; the workbox cache targets `*.convex.cloud/api/storage/*`.
- `create` rejects an existing `itemId` and `update` rejects an unknown one; the server owns `createdAt`/`updatedAt` outside the import path; `remove` and `removeFiles` never delete a storage id still referenced by another item; photo entries starting with `http` are external URLs, other entries are storage ids and a failing `getUrl` yields an empty URL; the import report is written to `--out` (default current directory) never into the backup folder; e2e stubs use Convex's `{status,value}` wire format; the workbox cache accepts opaque (status 0) responses; tests for each.
- Supersedes the earlier `importItem` idea: there is NO public or internal `importItem`; the import script uploads photos with the public `generateUploadUrl`, writes `items.jsonl` (fields incl. `createdAt`/`updatedAt`, `photos` as storage ids) and the user ingests it with `npx convex import --table items --append items.jsonl`; test: matcher + jsonl writer unit tests.
- `--apply` writes the unresolved-photo report BEFORE any upload and refuses to run when unresolved or ambiguous refs exist unless `--accept-unresolved` is passed; after the run it prints a parity check (item count vs backup, photos resolved vs total); the README states that rollback to Appwrite only holds until the first new write in Convex.
- A photo entry is an external URL only when it matches `^https?://`; every other value is a storage id.
- `convex` is pinned to the same version as what-now; the user regenerates `convex/_generated` with their own `convex dev` before merge.
- Motivation (user-stated): one backend and one URL setting, the same as what-now; the README states the Convex free-tier limits to watch (storage, bandwidth, function calls).
- The implementer never deploys, logs in to Convex, runs the import with `--apply`, or touches `/home/rominou/Downloads/backup/` or the Appwrite project without the user.

<!-- /autoplan-accepted:ceo -->

#### Spec review loop and 0I (CEO)

Spec review: 2 launches (scores 6.5 then 7), issues found 22, all applied to the plan and verified by reading the amended text (issues verified: 22 of 22; spec not re-verified by a third launch). Document approval auto-decided A (P6).
0I temporal interrogation: HOUR 1 backend schema + `convex-test` suite and hand-copied `_generated` (blocker: the user must run `convex dev` once to link a deployment; human ~1h / CC ~10min). HOUR 2-3 client layer, mapper, Dexie v2 (ambiguity: `importItem` auth path, decide with the user). HOUR 4-5 settings UI + e2e stubs in Convex wire format (surprise: `ConvexHttpClient` uses `/api/query`). HOUR 6+ import dry run on the real backup, then the user's `--apply`, Chrome check of settings hover/disabled states, README.

#### CEO dual voices (native subagent-only; Codex unavailable: MODEL_UNUSABLE gpt-6.2-astra)

```
CEO DUAL VOICES — CONSENSUS TABLE:
  Dimension                           Claude  Codex  Consensus
  1. Premises valid?                   PARTIAL N/A    N/A (outside unavailable)
  2. Right problem to solve?           YES     N/A    N/A
  3. Scope calibration correct?        PARTIAL N/A    N/A
  4. Alternatives sufficiently explored? PARTIAL N/A  N/A
  5. Competitive/market risks covered? YES     N/A    N/A
  6. 6-month trajectory sound?         PARTIAL N/A    N/A
```

Native findings and dispositions: (1 High) public mutations + undecided `importItem` -> D9: no `importItem`, import through `npx convex import`; token stays TASTE D7. (2 High) parity gate/rollback window -> accepted, parity print + README. (3 High) unresolved photos threshold -> accepted, `--accept-unresolved`. (4 Med) `http` discriminator -> accepted, `^https?://`. (5 Med) keep `$` names -> TASTE D1 (surfaced at gate). (6 Med) `_generated` drift -> accepted, pin version. (7 Med) getUrl vs HTTP action -> D2 kept: getUrl URLs are stable until the file is deleted (docs.convex.dev/file-storage/serve-files), staleness only on deletion and refreshed each fetch. (8 Med) motivation -> recorded as user-stated.

#### Review sections 1-11 (implementation-ready depth)

S1 Architecture: browser -> `ConvexHttpClient` (lazy) -> Convex `items` table + `_storage`; Dexie remains the offline cache; images load straight from `*.convex.cloud/api/storage/*` through the service worker. No new service. Data flow paths: happy (list -> mapper -> state.items -> Dexie), nil (no URL in settings -> `settings-required`), empty (0 items -> empty state as today), error (unreachable -> `logger.error`, cached Dexie items stay visible, toast). Rollback: redeploy previous release (minutes); valid until the first Convex write. SPOF: the single Convex deployment; mitigated by Dexie cache and `convex export`.

```
 browser(PWA)--lazy--> ConvexHttpClient --> convex.cloud /api/query|mutation --> items table
     |  Dexie(items,photoUrls,meta) <--- mapper docToItem <---------------------  _storage
     '--- <img src=*.convex.cloud/api/storage/..> (SW CacheFirst) ----------------'
 import script --generateUploadUrl--> _storage ; items.jsonl --npx convex import--> items
```

S2 Error & Rescue: see registry below, 0 critical gaps after D9 and the accepted bullets.
S3 Security: unauthenticated public mutations (create/update/remove/generateUploadUrl/removeFiles) are callable by anyone holding the URL: threat = data loss/storage burn, likelihood Low (private URL, single user), impact Medium (backup exists, `convex export`); public wipe removed (D3), import internal; token = TASTE D7 at the gate. Input validation: Convex validators on every arg, `^https?://` for external photos. Secrets: URL stored only in Dexie.
S4 Data/interaction edge cases: double-click save (create rejects an existing `itemId`, so the second click errors visibly instead of overwriting), navigate-away during upload (orphan cleanup on failure), 0/large lists, stale Dexie after upgrade (D5), two devices editing (last write wins, accepted for single user), async ordering: upload completes after item deleted -> `update` rejects an unknown `itemId` and the orphan is removed; regression test with controlled pause/release in the upload mock.
S5 Code quality: one Convex client module, mapper pure and tested, `database.utils.ts` shrinks; no abstraction beyond what-now. Complexity: `uploadPhotosIfNeeded` branches reduce vs today.
S6 Tests: unit (convex-test: create/update/remove/removeFiles shared id/list getUrl null; mapper round trip; Dexie upgrade; matcher + jsonl writer; settings schema), e2e (settings connect flow, add/edit/delete item with Convex wire-format stubs, photo render). Hostile QA: item with 36-char truncated photo id, duplicate slug create, deleted storage id. Chaos: fail `upsert` after upload -> orphan removed. Flakiness: none time-based.
S7 Performance: list reads ~932 items + ~936 getUrl (~1.9k reads, under Convex limits), one round trip; images CacheFirst; indexes `by_item_id`; O(n) reference scan accepted at ~1k items (comment in code).
S8 Observability: `logger.error/warn` on every catch (repo rule), Convex dashboard logs for functions, import report file + parity print; no alerting needed for a personal app.
S9 Deployment: no server migration; user deploys Convex once; data import via CLI; order: deploy backend -> dry run -> `--apply` -> `convex import` -> verify counts -> release app; rollback: previous release, Appwrite untouched. Feature flag: none (D4).
S10 Trajectory: reversibility 4/5 (Appwrite data untouched; reverting the code is a git revert); debt: `$`-named fields (TODO), O(n) scan; the pattern now matches what-now. 1-year question: obvious because the README documents setup.
S11 Design: UI scope = one settings page. States: FEATURE settings URL | LOADING (checking...) | EMPTY (no URL: redirected here with message about Appwrite being gone) | ERROR (unreachable / stale-schema toast, as what-now) | SUCCESS (saved, reload) | PARTIAL (optional wrap blank). Mobile: single column as today; a11y: label + testid kept. Flow: `settings-required` -> enter URL -> check -> save -> reload -> home. Deep design review runs in Phase 2.

REALITY: premise-table pass 9 claims verified, unverified=0 src/utils/suggestions.utils.ts:42
PLAN_REALITY: phase=ceo rows=12/12 missing=none verdict=complete

#### NOT in scope

Deferred (to TODOS.md via task T7): rename `$id/$createdAt/$updatedAt` (TASTE D1); shared-secret token for mutations (TASTE D7); realtime subscriptions (E1). Rejected: Appwrite dual-path flag (D4); server-side image resizing; CDN/R2 hosting; per-item auth.

#### What already exists

what-now `convex/` + `sync-client.utils.ts` + `sync-setting.tsx` (reused pattern); `itemModelSchema` valibot (reused for validation); Dexie `db-init.ts`/`db-migrate.ts` (extended); `Result`/`logger` utils; workbox runtime cache in `vite.config.ts` (retargeted); `fileTypeToExtension`, `fetchImageBlob` (reused for uploads); `slugify`/`getItemId` (reused).

#### Dream state delta

CURRENT: Appwrite + 3 ids -> THIS PLAN: Convex + 1 URL, Dexie offline cache, photo bearer URLs -> 12-MONTH IDEAL: clean `id/createdAt/updatedAt` model, optional token auth, realtime refresh. Plan moves toward it and leaves the rename and auth as explicit TODOs.

#### Error & Rescue Registry

| Codepath                  | What can go wrong                             | Rescued | Action                                    | User sees            |
| ------------------------- | --------------------------------------------- | ------- | ----------------------------------------- | -------------------- |
| checkConvexUrl            | unreachable / not a deployment / stale schema | Y       | Result.error + logger.error               | toast with reason    |
| getItemsRemotely          | network failure, validation failure           | Y       | logger.error, keep Dexie items            | offline banner/toast |
| create/update             | duplicate id, unknown id, validator reject    | Y       | Result.error + logger.error               | form error toast     |
| uploadPhoto               | fetch fail, unsupported type, upload 4xx      | Y       | fallback external URL else error          | error toast          |
| update after upload fails | orphan blob                                   | Y       | removeFiles + logger.warn                 | save error toast     |
| removeFiles               | shared id / failure                           | Y       | skip referenced, logger.warn              | none (non-blocking)  |
| list getUrl null          | deleted file                                  | Y       | "" + warn, defaultImage                   | placeholder image    |
| Dexie upgrade             | upgrade throws                                | Y       | logger.error, status settings-required    | settings page        |
| import script             | unresolved/ambiguous photo, upload fail       | Y       | report first, gate on --accept-unresolved | CLI report           |

#### Failure Modes Registry

| CODEPATH                                                                     | FAILURE MODE              | RESCUED?               | TEST? | USER SEES?           | LOGGED? |
| ---------------------------------------------------------------------------- | ------------------------- | ---------------------- | ----- | -------------------- | ------- |
| list                                                                         | unreachable               | Y                      | Y     | toast + cached items | Y       |
| create                                                                       | duplicate itemId          | Y                      | Y     | error toast          | Y       |
| remove                                                                       | shared storage id         | Y                      | Y     | nothing wrong        | Y       |
| upload+update                                                                | update fails after upload | Y                      | Y     | error toast          | Y       |
| Dexie v2                                                                     | stale Appwrite items      | Y                      | Y     | settings-required    | Y       |
| import                                                                       | 62 refs unmatched         | Y                      | Y     | CLI report/gate      | Y       |
| mutations                                                                    | URL leaked                | N (accepted, TASTE D7) | N/A   | data loss possible   | N       |
| Critical gaps: 0 (the URL-leak row is an accepted, user-surfaced trade-off). |

## Implementation Tasks

- [ ] **T1 (P1, human: ~3h / CC: ~15min)** — convex — schema, items (create/update/remove/list/health/clearAll internal), photos (generateUploadUrl/removeFiles), convex-test suite. Surfaced by: S1, S3. Files: convex/*. Verify: `pnpm test:unit` coverage 100%.
- [ ] **T2 (P1, human: ~4h / CC: ~20min)** — client — `convex-client.utils.ts`, mapper, rewrite `database.utils.ts`, Item.photoUrls, remove appwrite. Surfaced by: S1, S5. Files: src/db, src/utils, src/types. Verify: unit tests + `pnpm check`.
- [ ] **T3 (P1, human: ~2h / CC: ~10min)** — settings — one URL field + optional wrap, check flow, Dexie v2 upgrade. Surfaced by: S4, S11. Files: src/utils/settings.utils.ts, src/pages/page-settings*, src/db/*. Verify: unit, e2e, Chrome hover/disabled.
- [ ] **T4 (P1, human: ~3h / CC: ~15min)** — import — matcher, jsonl writer, gates, parity print, dry run on the real backup. Surfaced by: native findings 2-3. Files: scripts/*. Verify: unit tests + dry run report.
- [ ] **T5 (P2, human: ~1h / CC: ~10min)** — tooling/PWA — deps pinned, vitest/coverage, lint:types, workbox cache. Files: package.json, vite.config.ts. Verify: `pnpm check`.
- [ ] **T6 (P2, human: ~1h / CC: ~10min)** — README — Convex setup, export, rollback window, free-tier limits, threat model. Files: README.md. Verify: read-through.
- [ ] **T7 (P3, human: ~15min / CC: ~3min)** — TODOS.md — add deferred rename, token auth, realtime. Files: TODOS.md. Verify: file diff.

```
  +====================================================================+
  |            MEGA PLAN REVIEW — COMPLETION SUMMARY (CEO)             |
  | Mode selected        | SELECTIVE EXPANSION                         |
  | Sections 1-11        | all reviewed; 8 native findings, 0 critical |
  | NOT in scope         | written (7 items)                           |
  | Error/rescue registry| 9 rows, 0 CRITICAL GAPS                     |
  | Failure modes        | 7 total, 0 CRITICAL GAPS                    |
  | Scope proposals      | 10 proposed, 8 accepted, 3 deferred (TASTE 2)|
  | CEO plan             | written                                     |
  | Outside voice        | codex unavailable (MODEL_UNUSABLE); native only |
  | Lake Score           | N/A (no scored questions)                   |
  | Unresolved decisions | 0 (taste D1, D7 surfaced at Phase 4)        |
  +====================================================================+
```

### Design phase (UI scope: Settings page, photo fallback, upgrade path; auto-decided)

Outside voice: Codex unavailable (MODEL_UNUSABLE); native subagent completed (INPUT design 2a1e0a1f...), 2 critical, 5 high, ~12 medium. No DESIGN.md exists (gap noted, `/design-consultation` not required for one settings form). Litmus scorecard: N/A for outside voice; the surface is OPERATE (app UI), reuses `AppForm`, `AppLoader`, toasts; no new cards, no hard rejection hit.
Initial design rating 4/10 (backend precise, UI states and copy absent); a 10 specifies state table, copy, upgrade path and failure feedback.

Decision register (design, all auto-decided P5/P1):

- DD1 (S1 critical) Settings states: idle; validating (Save disabled, label "Checking..."); invalid format ("Use your deployment URL, like https://happy-animal-123.convex.cloud"); unreachable ("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder"); stale schema ("This deployment runs an older schema, redeploy the convex/ folder from this repo"); newer server schema (same message with "newer"); offline ("You are offline, connect to save the URL"); success (toast "Connected to Convex", page reloads to home). The URL is trimmed, a trailing slash removed, a `.convex.site` host rewritten to `.convex.cloud`; accepted shape `^https://[a-z0-9-]+\.convex\.cloud$`; local dev URLs are not accepted (YAGNI). `checkConvexUrl` times out after 10 s.
- DD2 (H1) Field order: "Convex deployment URL" (required), then "WrapAPI key (optional, enables barcode suggestions)". testids `settings-convex-url`, `settings-wrap`; Save disabled until the URL is valid.
- DD3 (J1 critical) Upgrade path: the Dexie upgrade only rewrites `credentials` to `{ wrap }`; it does NOT clear `items`. The cached items are replaced atomically by the first successful Convex `list` (existing clear+bulkPut transaction), and saving a different URL empties `state.items` first so another deployment's data is never shown. This supersedes the earlier "upgrade clears items" wording. Settings shows, only when `convexUrl` is empty and the upgrade ran, the banner "Stuff Finder now stores your data in Convex. Paste your deployment URL to continue; your WrapAPI key was kept." The README orders the steps: deploy, dry run, import, release. The PWA update behaviour is unchanged (existing registration).
- DD4 (S2) First load with an empty cache shows the existing `AppLoader` ("Loading your items..."); a failed fetch shows a retry button and a link to Settings, never an empty list that reads as data loss.
- DD5 (S3, S4) Saving an item is not optimistic: Save is disabled with a spinner while uploading; any failed photo aborts the whole save, removes orphan uploads, shows an error toast and keeps the form values; a failed `removeFiles` only logs `logger.warn`.
- DD6 (S5) Item photos fall back to `defaultImage` on `onError` and log `logger.warn`; images never fetched online show the placeholder offline.
- DD7 (P3) "Download items" strips `photoUrls` from the export (bearer URLs must not end up in files).
- DD8 (J4) The stored URL is shown in the field for editing, is never logged, and is not masked.
- DD9 Concurrency is last-write-wins, no conflict indicator (single user); the README states that anyone with the URL can read and change the data.
- DD10 testids (kebab-case): `settings-convex-url`, `settings-wrap`, `settings-banner-migration`, `settings-save`, `items-retry`.

Interaction state table:

| FEATURE          | LOADING                     | EMPTY                    | ERROR                        | SUCCESS          | PARTIAL                                           |
| ---------------- | --------------------------- | ------------------------ | ---------------------------- | ---------------- | ------------------------------------------------- |
| Settings URL     | Checking... (Save disabled) | no URL: migration banner | message per DD1 on the field | toast + reload   | wrap blank is fine                                |
| Items first load | AppLoader                   | "No items yet" as today  | retry + settings link        | list             | cached items shown while refetching               |
| Item save        | spinner, Save disabled      | n/a                      | toast, form kept             | toast + navigate | n/a (all or nothing)                              |
| Photo            | placeholder                 | defaultImage             | onError -> defaultImage      | image            | cached URL offline -> placeholder if never cached |

Journey: open updated PWA (unsettled, banner explains) -> paste URL (hope) -> Checking (brief) -> connected (relief) -> items appear (trust restored).
Pass scores: P1 IA 5->9, P2 States 3->9, P3 Journey 4->8, P4 AI slop 8->9 (reuse of AppForm, no cards added), P5 Design system 6->8 (no DESIGN.md; semantic palette only per CLAUDE.md), P6 Responsive/a11y 5->8 (single column as today, labels stay visible, error text linked with `aria-describedby` by AppForm, touch targets unchanged). P7: 0 unresolved. Overall 4/10 -> 8/10.
NOT in scope (design): masking the URL, a "disconnect" button, a progress bar per photo, mockups (designer binary not needed for one text field). What already exists: `AppForm`, `AppFormFieldText`, `AppLoader`, toast helpers, `app-offline-warning`. TODOS.md: none beyond the CEO list.

<!-- autoplan-accepted:design -->

- Settings follows the DD1 state table with its exact copy, URL normalisation (trim, trailing slash, `.convex.site` to `.convex.cloud`), 10 s timeout and the accepted URL shape; field order and testids per DD2/DD10; Save disabled until valid and while checking; test: settings unit tests per state + e2e connect flow, and a Chrome check of hover and disabled states.
- The Dexie upgrade rewrites `credentials` to `{ wrap }` and does NOT clear cached items; the first successful `list` replaces them, changing the URL empties them first; the migration banner shows only when the upgrade cleared the credentials; supersedes the CEO wording that the upgrade clears `items`; test: db-migrate unit tests + e2e.
- First load shows `AppLoader`; a failed fetch shows a retry button and a Settings link; item save is non-optimistic, disabled with a spinner while uploading, aborts as a whole on any photo failure with orphan cleanup, keeps the form values, and toasts the error; photos fall back to `defaultImage` on `onError`; "Download items" strips `photoUrls`; the URL is never logged.
- The README states that anyone with the URL can read and change the data and lists the step order deploy, dry run, import, release.

<!-- /autoplan-accepted:design -->

### DX phase (developer surfaces: import CLI, Convex functions, README; auto-decided, mode DX POLISH)

Persona: the repo owner, a solo dev who ran what-now's Convex setup months ago; tolerance ~30 min for a one-time migration. Product types: CLI (import script) + API (Convex functions). Outside voice: Codex unavailable (MODEL_UNUSABLE), so N/A; native subagent completed (INPUT dx 26566dba...): 2 CAP4, 6 CAP6, 5 blockers. TTHW target: Competitive tier, under 30 min one time (deploy, dry run, import, paste URL), not the generic 5 min, because this is a one-shot migration of a personal app and not an adoption funnel.
DX consensus table: all rows N/A (voice coverage missing).
Journey: Discover (README) -> Install (`pnpm install`) -> Hello world (paste URL, items appear) -> Real usage -> Debug (README troubleshooting) -> Upgrade (README bump note).

Decisions (auto, P1/P5):

- DX1 (CAP4 redaction) The import script never prints or writes `CONVEX_URL`: output shows only the deployment name (host label before `.convex.cloud`); the report and `import-state.json` contain no URL; test: output and report snapshots contain no `https://`.
- DX2 (CAP4 channel) `create` and `update` rejections throw `ConvexError({ code: "ITEM_EXISTS" | "ITEM_NOT_FOUND", itemId })` (a plain Error is redacted to "Server Error" in production); `database.utils.ts` maps codes to the typed `Result` error; test: convex-test asserts the code, a unit test asserts the mapping.
- DX3 (import contradiction, supersedes target-design section 4 wording about upserts and `--force`) Final design: the script uploads photos with `generateUploadUrl`, queries the public `list` for existing `itemId`s and filters them out of `items.jsonl` (so a re-run never duplicates), writes `items.jsonl`, `import-report.json` and a resumable `import-state.json` (backup filename to storage id, written after each upload, so a retry reuses uploads). The user ingests with `npx convex import --table items --append items.jsonl`. After ingest the user re-runs the script in dry-run mode, whose parity check counts the deployment's items against the backup and reports duplicates by `itemId`. There is no `--force`.
- DX4 (CAP6 CLI contract) Flags: `--items <file>`, `--pictures <dir>`, `--url <url>` or env `CONVEX_URL`, `--apply`, `--accept-unresolved`, `--out <dir>`, `--limit <n>` (trial run), `--map <file.json>` (manual override of ambiguous or unresolved refs: `{ "<photo ref>": "<picture filename>" }`), `--help`. Exit codes: 0 ok, 64 usage, 2 unresolved refs, 3 upload failure, 4 parity mismatch; errors on stderr, each with what, the exact fix command and a stable code (`IMPORT_MISSING_URL`, `IMPORT_UNRESOLVED`, ...). Upload failure prints "partial: N uploaded, re-run the same command, safe to retry". Tests: arg parser and message unit tests.
- DX5 (CAP6 app errors) A small error table with copy: `ITEM_EXISTS` ("This item id already exists, pick another"), `ITEM_NOT_FOUND`, `UPLOAD_FAILED` ("Photo 2 of 3 failed to upload, nothing was saved, try again"), `LIST_FAILED` ("Could not load items, check your connection or Settings"); every toast names what failed and the next action. A Dexie upgrade failure is caught, logged with `logger.error`, and the app falls back to an empty cache (the data lives in Convex).
- DX6 (docs) README: security notice first ("anyone with the URL can read and change the data, `generateUploadUrl` is public so anyone can fill the free tier"), a copy-paste quickstart (deploy, dry run, `--apply`, `npx convex import`, parity re-check, paste URL), `--help` sample, troubleshooting (unreachable, stale schema, photos show the default image, duplicate items), how to bump `convex` and `convex/_generated` together, rollback table. No seed command: the empty state already guides first-time use (YAGNI).
- DX7 e2e adds failure stubs (500, `ConvexError` body, timeout) for the connect flow.
- DX8 server-side `getUrl` failure warns with item id and photo ref, never the URL.
  TASTE (DX-T1): keep the parallel `photos[]`/`photoUrls[]` arrays (smaller diff to `Item`) versus `{ref,url}[]` pairs (cannot drift); the mapper asserts equal length. Rejected for YAGNI: `--match-strategy` flag, `--concurrency` (sequential uploads, 931 files), URL-shape escape hatch for self-hosted Convex, CI check for stale `_generated`.
  DX scorecard (before -> after): Getting started 5 -> 8, API/CLI 6 -> 8, Error messages 4 -> 8, Documentation 6 -> 8, Upgrade path 6 -> 8, Dev environment 7 -> 8, Community n/a (personal repo), DX measurement n/a. TTHW est. ~25 min (target under 30). Overall DX 5/10 -> 8/10.
  DX implementation checklist: README quickstart; error table; exit codes; redaction test; ConvexError codes; resumable state; failure e2e stubs.
  NOT in scope: telemetry, seed command, self-hosted URL shapes. What already exists: what-now's `checkSyncUrl` messages, `Result` contract, `logger`.

<!-- autoplan-accepted:dx -->

- The import script never prints or writes the Convex URL (deployment name only); test: output and report contain no `https://`.
- `create` and `update` throw `ConvexError` with codes `ITEM_EXISTS` and `ITEM_NOT_FOUND`, mapped to typed `Result` errors in `database.utils.ts`; test: convex-test and mapping unit test.
- Supersedes the import wording in target-design section 4 (upserts, `--force`): the script filters existing `itemId`s out of `items.jsonl` using `list`, keeps a resumable `import-state.json`, has no `--force`, and a post-ingest dry run reports parity and duplicates; test: filter, state and duplicate-check unit tests.
- Import CLI flags `--items --pictures --url --apply --accept-unresolved --out --limit --map --help`, exit codes 0/64/2/3/4, stable error codes with what and fix on stderr; test: arg parser and message unit tests.
- App error table with copy for `ITEM_EXISTS`, `ITEM_NOT_FOUND`, `UPLOAD_FAILED`, `LIST_FAILED`; a failed Dexie upgrade is logged and falls back to an empty cache; e2e failure stubs (500, ConvexError, timeout).
- README: security notice first, copy-paste quickstart, `--help` sample, troubleshooting, bump and rollback notes.

<!-- /autoplan-accepted:dx -->

### Eng phase (auto-decided, mode FULL_REVIEW, scope accepted as-is)

Reality rows (receipts):
REALITY: premise-table pass 932/936/931 backup counts re-derived by .gstack/tmp/backup-count.py; convex ^1.49.0 and convex-test ^0.0.71 at package.json:10,39; ConvexHttpClient accepts a custom `fetch` (node_modules/convex/dist/esm-types/browser/http_client.d.ts:62); `npx convex import --table --append|--replace` and `npx convex export --include-file-storage` exist in the installed CLI help; unverified=1 (Convex storage CORS headers, needs a deployment)
REALITY: already-done pass git log origin/master since 2026-12-05 on database.utils.ts and convex shows no hits src/utils/database.utils.ts:1
REALITY: surface-check pass flags above verified against `convex --help`; stuff-finder has no `convex` dir yet src/db/db.ts:15
REALITY: binding-decisions pass user decisions (Convex like what-now, one URL setting) only; no other binding decisions in the branch log CLAUDE.md:1
REALITY: numbers pass 932 items, 936 refs, 874 exact, 13 extension, 49 unresolved are [measured: backup-count.py]; ~1k items scale is [estimated] .gstack/tmp/backup-count.py:1
REALITY: deferred-asks pass no linked issue; deferred list: realtime, token, field rename, pagination TODOS.md:1
REALITY: pr-count pass one PR (hard cut), no ship-policy override package.json:1

Native review (INPUT eng e3392ad7...): 4 high, 9 medium, 7 low. Outside voice: Codex unavailable (MODEL_UNUSABLE), N/A. ENG consensus table: all N/A.
Step 0 scope: 25+ files and 3 new areas (convex/, scripts/, db migrate); complexity gate tripped, structure question auto-decided: Original arrangement kept (smaller arrangement would drop the tested `scripts/` split or merge `convex/photos.ts` into `items.ts`; merge accepted as P5-neutral, so `photos.ts` stays only for upload and removeFiles).

Architecture:
Settings page --checkConvexUrl--> convex-client.utils (lazy ConvexHttpClient, custom fetch w/ AbortController 10 s)
App state <-- database.utils (docToItem/itemToDoc, error code map) --> convex/items.ts {health,list,create,update,remove} + convex/photos.ts {generateUploadUrl,removeFiles}
Dexie cache (items+photoUrls) <-- list ; workbox CacheFirst _.convex.cloud/api/storage/_
scripts/import-backup.ts --> generateUploadUrl, list (existing ids) --> items.jsonl --user--> npx convex import --append
Design-twice: shape A (kept) one flat `items` table + parallel photoUrls; shape B photos as `{ref,url}[]` objects, rejected earlier as TASTE (DX-T1). Red flags: hand-synced list (`schemaVersion` in two places) mitigated by a unit test asserting client expected equals server value; no others.

Decisions (eng, auto, P5/P1):

- E1 (H1) Dexie rollback: a v2 database cannot be opened by the v1 release (VersionError); README says rollback of the app needs "clear site data", and `db.ts` adds a `versionchange` handler closing the DB so an old tab never blocks the upgrade.
- E2 (H2) Supersedes DD3's "does not clear items": the v2 upgrade clears `items` and deletes `itemsTimestamp` AND rewrites credentials to `{ wrap }` (cached Appwrite-shaped items have no `photoUrls` and Appwrite ids, and the app redirects to Settings anyway, so nothing visible is lost); `itemPhotoToImageUrl` tolerates a missing `photoUrls` (falls back to `defaultImage`); changing the URL later empties items; a failed upgrade deletes and recreates the DB once, with `logger.error`.
- E3 (H3) Images: Chrome pads opaque cached responses (~7 MB quota each). Verify Convex storage sends CORS headers (verification dependency, needs the deployment); if yes render `<img crossOrigin="anonymous">` and cache statuses `[200]`; otherwise keep `[0, 200]` with `maxEntries: 200`, `maxAgeSeconds` 30 days; checked in Chrome DevTools storage before merge.
- E4 (H4) Contract reading rule: where prose in the Implementation conflicts, the `autoplan-accepted` bullets win; names are final: `create`/`update` (no `upsert`), no `importItem`, no `--force`; `--limit n` imports the first n items (trial), `--map file.json` maps `{ "<photo ref>": "<picture filename>" }` and wins over the matcher.
- E5 (M1/M2) Duplicates: internal `dedupeItems` mutation (keeps the oldest per `itemId`), run with `npx convex run items:dedupeItems`; the parity check prints that command when duplicates exist; `import-state.json` gets `ingested` after the user confirms; a `--discard` flag removes uploaded-but-unreferenced files via `removeFiles` (which only deletes unreferenced ids).
- E6 (M3) Mutations scan `items` (fine for one user, Convex retries conflicts); `update` is last write wins, documented; no `expectedUpdatedAt`.
- E7 (M4) The mapper drops `_id`/`_creationTime`, strips `undefined` keys, maps `null` from `getUrl` to `""`; round-trip tests include absent optionals.
- E8 (M5) The 10 s timeout uses a custom `fetch` with `AbortController` passed to `ConvexHttpClient` (supported option); a timeout test.
- E9 (M6) `list` failure maps to `LIST_FAILED` and logs; cached items stay visible on failure; pagination deferred to TODO with trigger "past 3000 items".
- E10 (M7) `create`/`update` validate `photos` entries (`^https?://` or a non-empty id up to 64 chars, at most 20 photos); `removeFiles` skips malformed or already deleted ids without throwing; README security notice also says self-hosted Convex is unsupported.
- E11 (M8) README: the JSON "Download items" export is items only; the real backup is `npx convex export --include-file-storage`.
- E12 (M9) Tests of `convex/` run with `convex-test` using what-now's vitest setup copied as is (v8 provider); the implementer proves coverage is not vacuous by breaking one line and seeing the 100% gate fail; `_generated` regeneration is a pre-merge checklist item.
- E13 (L) Test list extended per the test plan (matcher fixtures, uploadPhoto failure steps, e2e `{status:"error"}` stub for ConvexError with route `**/api/**`); new item ids keep today's slug generation, and a collision shows the `ITEM_EXISTS` copy; `createdAt`/`updatedAt` are ISO-8601 strings so `$createdAt` sorts as today; the app never logs the URL (unit test).

Test coverage diagram (plan, all [GAP] until implemented, each assigned):
CODE PATHS USER FLOWS
[+] convex/items.ts health,list,create,update,remove [+] Settings connect
├ [GAP] ITEM_EXISTS / ITEM_NOT_FOUND ├ [GAP] [→E2E] (browser) valid URL
├ [GAP] shared storage id kept on remove ├ [GAP] invalid/unreachable/stale/offline/timeout
└ [GAP] getUrl null -> "" └ [GAP] [→E2E] (browser) upgrade from v1 cache
[+] convex/photos.ts generateUploadUrl,removeFiles [+] Item save
└ [GAP] malformed/deleted ids tolerated ├ [GAP] [→E2E] (browser) save with photos
[+] database.utils.ts mapper + error map + uploadPhoto └ [GAP] photo 2 fails, form kept
└ [GAP] 4 failure steps [+] Errors
[+] db-migrate.ts upgrade ├ [GAP] LIST_FAILED keeps cache
└ [GAP] v1 shaped cache, throw -> recreate └ [GAP] image onError -> defaultImage
[+] scripts import utils + CLI
└ [GAP] matcher, jsonl, state, flags, exit codes, no URL
COVERAGE: 0 of 22 tested (plan stage, all gaps assigned in test plan artifact) | QUALITY: n/a

Performance: `list` O(n) with one getUrl each at ~1k items (estimated, [re-measure before gate]); the client caches in Dexie; no hot path needs a bench beyond a manual `list` timing at the first real deploy; import uploads sequentially (931 files, ~21 MB).
Failure modes registry (path | failure | test | handling | visible):

- list | Convex quota/limit error | yes | LIST_FAILED + cache kept | retry panel (no critical gap)
- upload | POST fails | yes | abort + orphan cleanup | toast (no critical gap)
- import | partial run | yes | state file, safe retry | stderr message
- Dexie upgrade | throws | yes | recreate DB once | logged, empty cache
- two tabs during release | blocked upgrade | yes | versionchange closes DB | none needed
- image 404 after delete | stale cache | yes | onError defaultImage | placeholder
  Critical gaps: 0.
  Worktree parallelization: Lane A convex/ (+ tests) ; Lane B scripts/ ; Lane C src/ frontend (needs A's function names only); merge order A, then C; B independent. Conflict flag: `package.json`/`vite.config.ts` touched by A and B, sequence those edits.
  NOT in scope (eng): pagination, optimistic concurrency token, realtime, field rename, shared-secret token, `--match-strategy`/`--concurrency`, TODOS.md write (the owner's rule forbids edits outside the request, so deferred items are listed here and at the gate).
  What already exists: what-now `convex/` layout, `ConvexHttpClient` lazy import, `Result` contract, `logger`, `AppForm`, `db-migrate.ts` pattern, `convex-test`.
  TODO proposals (not written to TODOS.md): rename `$id/$createdAt/$updatedAt`; shared-secret token; realtime; pagination past 3000 items; `expectedUpdatedAt` conflict check.
  Eng completion: Step 0 scope accepted as-is; reality 7/7 rows, 1 unverified; architecture 4 issues, code quality 3, test 22 gaps assigned, performance 1; failure-mode critical gaps 0; unresolved 0; outside voice unavailable; lake score N/A (auto-decided).

<!-- autoplan-accepted:eng -->

- The Dexie v2 upgrade clears `items` and `itemsTimestamp` and rewrites `credentials` to `{ wrap }` (supersedes the design bullet that kept cached items); `itemPhotoToImageUrl` tolerates a missing `photoUrls`; a failed upgrade recreates the DB once with `logger.error`; `db.ts` closes the DB on `versionchange`; the README says app rollback needs "clear site data"; test: v1-shaped cache, upgrade throw, versionchange.
- Images are rendered with `crossOrigin="anonymous"` and cached with `[200]` when Convex storage sends CORS headers, else `[0, 200]` with `maxEntries: 200` and 30 days; verified in Chrome DevTools storage before merge.
- Where prose in this plan conflicts, the accepted bullets win; final names are `create`/`update` (no `upsert`, no `importItem`, no `--force`); `--limit n` imports the first n items; `--map file.json` maps photo refs to picture filenames and overrides the matcher; test: arg parser and matcher.
- Internal `dedupeItems` mutation (oldest kept, run via `npx convex run`), printed by the parity check when duplicates exist; `import-state.json` records `ingested`; `--discard` removes uploaded-but-unreferenced files through `removeFiles`; test: dedupe and discard.
- The mapper drops `_id`/`_creationTime`, strips `undefined`, maps `null` to `""`; the 10 s timeout uses a custom `fetch` with `AbortController` given to `ConvexHttpClient`; `create`/`update` validate `photos` entries (`^https?://` or a non-empty id up to 64 chars, at most 20) and `removeFiles` skips malformed ids; test each.
- `LIST_FAILED` keeps cached items visible and logs; `convex/` tests copy what-now's vitest setup and the implementer proves the 100% gate is not vacuous; the app never logs the URL; e2e stubs cover `{status:"error"}` with route `**/api/**`.
- README: JSON export is items only, backup is `npx convex export --include-file-storage`, self-hosted Convex unsupported.

<!-- /autoplan-accepted:eng -->
