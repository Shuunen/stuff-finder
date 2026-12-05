# Convex migration, action points

Aggregated from the /autoplan review (CEO, Design, DX, Eng). Status: plan reviewed, owner approval pending.

## ceo-review

- [ ] **T1 (P1, human ~3h / CC ~15min)** convex: Backend schema, functions and convex-test suite
  - Surfaced by: S1/S3
  - Files: convex/schema.ts, convex/items.ts, convex/photos.ts
- [ ] **T2 (P1, human ~4h / CC ~20min)** client: Convex client, mapper, database.utils rewrite, drop appwrite
  - Surfaced by: S1/S5
  - Files: src/utils/database.utils.ts, src/types/item.types.ts
- [ ] **T3 (P1, human ~2h / CC ~10min)** settings: One URL field plus optional wrap, Dexie v2 upgrade
  - Surfaced by: S4/S11
  - Files: src/utils/settings.utils.ts, src/pages/page-settings.tsx, src/db/db-migrate.ts
- [ ] **T4 (P1, human ~3h / CC ~15min)** import: Import script with gates, jsonl writer and parity check
  - Surfaced by: native findings 2-3
  - Files: scripts/import-backup.ts, scripts/import-backup.utils.ts
- [ ] **T5 (P2, human ~1h / CC ~10min)** tooling: Deps pinned, vitest coverage, lint:types, workbox cache
  - Surfaced by: spec review
  - Files: package.json, vite.config.ts
- [ ] **T6 (P2, human ~1h / CC ~10min)** docs: README Convex setup, export, rollback window, limits
  - Surfaced by: E2
  - Files: README.md
- [ ] **T7 (P3, human ~15min / CC ~3min)** docs: Add deferred items to TODOS.md
  - Surfaced by: scope decisions
  - Files: TODOS.md

## design-review

- [ ] **T1 (P1, human ~3h / CC ~15min)** settings: Settings state table, copy, URL normalisation, banner, testids
  - Surfaced by: S1/H1/J1
  - Files: src/pages/page-settings.tsx, src/utils/settings.utils.ts, src/pages/page-settings.schemas.ts
- [ ] **T2 (P1, human ~2h / CC ~10min)** db: Dexie upgrade rewrites credentials only; first list replaces items; URL change empties items
  - Surfaced by: J1/J4
  - Files: src/db/db-migrate.ts, src/db/db-init.ts
- [ ] **T3 (P2, human ~3h / CC ~15min)** items: Retry panel, save spinner and all-or-nothing photo save, onError image fallback, export strips photoUrls
  - Surfaced by: S2-S5/P3
  - Files: src/pages/page-item-add-edit.tsx, src/components/app-item-image.tsx, src/utils/database.utils.ts

## devex-review

- [ ] **T1 (P1, human ~4h / CC ~20min)** import-script: Redact URL, resumable state, existing-id filter, flags, exit codes, error codes
  - Surfaced by: CAP4 redaction, CAP6 recovery/code
  - Files: scripts/import-backup.ts, scripts/import-backup.utils.ts
- [ ] **T2 (P1, human ~1h / CC ~10min)** convex: Throw ConvexError codes ITEM_EXISTS/ITEM_NOT_FOUND and map to Result errors
  - Surfaced by: CAP4 channel
  - Files: convex/items.ts, src/utils/database.utils.ts
- [ ] **T3 (P2, human ~2h / CC ~15min)** docs: README quickstart, security notice, troubleshooting, bump and rollback notes, e2e failure stubs
  - Surfaced by: Documentation, error messages
  - Files: README.md, e2e/app.test.ts

## eng-review

- [ ] **T1 (P1, human ~2h / CC ~10min)** db: Dexie v2 upgrade clears items, keeps wrap, recreate on failure, versionchange handler
  - Surfaced by: H1/H2
  - Files: src/db/db.ts, src/db/db-migrate.ts
- [ ] **T2 (P1, human ~4h / CC ~20min)** convex: Backend functions with ConvexError, photo validation, dedupeItems, removeFiles tolerance, convex-test suite
  - Surfaced by: M1/M7/E5
  - Files: convex/items.ts, convex/photos.ts, convex/schema.ts
- [ ] **T3 (P1, human ~4h / CC ~20min)** client: Convex client with AbortController fetch, mapper, uploadPhoto failure handling, LIST_FAILED
  - Surfaced by: M4/M5/M6
  - Files: src/db/convex-client.utils.ts, src/utils/database.utils.ts
- [ ] **T4 (P2, human ~1h / CC ~10min)** pwa: Verify Convex CORS, crossOrigin images, workbox cache settings in Chrome storage
  - Surfaced by: H3
  - Files: vite.config.ts, src/components/app-item-image.tsx
- [ ] **T5 (P2, human ~3h / CC ~15min)** tests: Add e2e Convex wire-format stubs incl. error, coverage non-vacuous proof, test plan items
  - Surfaced by: M9/L2/L3
  - Files: e2e/app.test.ts, vite.config.ts
