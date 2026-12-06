# Plan: W6 view links, capture links and captures

Requirements: R16, R17, with R2 (scoping), R3 (uploads are history rows), R4 (undo), R9 (tool shape), R13 (Capture
screen, view-link revocation in Settings), R22 (instructions) and R23 (hashed tokens, no secrets in logs).

## Starting point (facts)

- Tools: `ToolDef` + `defineTool` (`src/mcp/tool.ts`), presets `READ_ONLY`, `CREATES`, `FETCHES`, `DESTRUCTIVE`;
  `TOOLS` in `src/mcp/server.ts` (seventeen). `add_items` entries have no `captureIds`; the domain `addItems`
  rejects unknown keys. `analyze_photo` declares `captureId` and always answers `NOT_FOUND`.
- `attachFile` (`src/domain/files.ts`) checks size (10 MB), declared mime, magic bytes; makes a 320 px webp
  thumbnail; stores `users/{userId}/items/{itemId}/{uuid}` (+ `.thumb.webp`); writes a `file` row; deletes blobs on
  rollback. `item_files.item_id` is NOT NULL.
- History entities (`TABLES` in `src/domain/change.ts`, `CHANGE_ENTITIES` in `src/db/schema/changes.ts`): location,
  area, container, item, file.
- Screens require a session (`screenUserId`, `(app)/layout.tsx`). `src/proxy.ts` `publicRoutes` gates non-API
  pages; API routes do their own auth. `/api/files/[id]` is owner-only via session.
- Hashing: `secret()` (32 random bytes, base64url) and `sha256hex` in `src/services/oauth/authorize.ts`.
- Account deletion lists cascaded tables and collects blob keys (`src/services/account-deletion`).
- `VIEW_LINK_TTL_SECONDS`, `CAPTURE_LINK_TTL_SECONDS` are owner settings (`docs/PLAN.md`); integer env is read ad hoc
  (`MCP_RATE_LIMIT_PER_MINUTE` pattern).

## Design

### Tokens

`vl_` / `cl_` + `secret()`; stored as `sha256hex` only (R23). TTLs from `VIEW_LINK_TTL_SECONDS` (default 86 400) and
`CAPTURE_LINK_TTL_SECONDS` (default 3 600); a value that is not an integer ≥ 60 falls back to the default. Expired
rows are pruned when a link of the same kind is created. Logs carry link ids, never tokens.

### Schema (migration `0004_links`)

- `view_links`: `id` uuid PK, `token_hash` unique, `user_id` → users (cascade), `view` (`place|item|search|activity`),
  `target_id` uuid null, `query` text null, `principal_id`, `client_name`, `expires_at`, `revoked_at` null,
  `created_at`.
- `capture_links`: `id` uuid PK, `token_hash` unique, `user_id` (cascade), `target_kind` (`item|place`),
  `target_id` uuid, `principal_id`, `client_name`, `expires_at`, `created_at`.
- `captures`: `id` uuid PK, `user_id` (cascade), `place_id` uuid (location, area or container), `link_id` →
  capture_links (set null), `storage_key`, `thumbnail_key`, `mime_type`, `size`, `sha256`, `filename` null,
  `processed_at` null, `item_id` null (the item it became), `deleted_at`, `last_change_id`, `created_at`,
  `updated_at`. Entity `capture` joins `TABLES` and `CHANGE_ENTITIES`.

### MCP tools (twenty)

| Tool                  | Scope, annotations | Input                                                                                    | Output                                                                                                              |
| --------------------- | ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `get_view_link`       | read, `READ_ONLY`  | `view` (`place`/`item`/`search`/`activity`); `id` for place and item; `query` for search | `{ url, view, expiresAt }`                                                                                          |
| `create_capture_link` | write, `CREATES`   | exactly one of `itemId`, `placeId`                                                       | `{ url, target: { kind, id, name, path }, expiresAt }`                                                              |
| `list_captures`       | read, `READ_ONLY`  | `placeId`, `since?` (ISO instant), `cursor?`                                             | `{ captures: [{ id, placeId, createdAt, mimeType, size, filename }], nextCursor? }`, unprocessed only, oldest first |
| `add_items`           | unchanged scope    | each entry may carry `captureIds` (1–10)                                                 | unchanged; each capture becomes a photo of that item                                                                |
| `analyze_photo`       | unchanged          | `captureId` now resolves an unprocessed or processed capture of the principal's user     | unchanged                                                                                                           |

- `create_capture_link` and `get_view_link` change no inventory, so they return no `changeId` (R4 covers inventory writes).
- References are checked against the principal's `userId` (R2): absent, deleted, foreign → `NOT_FOUND`. A capture
  already processed in `add_items` → `CONFLICT` naming `captureIds`. The same capture twice in one call →
  `INVALID_INPUT`.
- `add_items` with captures, in the same change: the capture's blobs are copied to the item's file keys, a `file`
  row is written per capture, and the capture is updated `processed_at`, `item_id`. Undo removes the files and
  restores the captures to unprocessed.
- `R22` instructions add: view links (read-only, expire, revocable in Settings) and capture links (photos from a
  phone; then `list_captures` → `analyze_photo` → `add_items` with `captureIds`).

### Web

| Path                                             | Auth    | Content                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/v/[token]`                                     | token   | read-only view: place (breadcrumb, child places, items with photos), item (photos, details, documents, history), search (`searchItems(query)` names and paths, no photos), activity (changes, no undo). Banner: read-only, expiry time, owner sign-in link. No forms, no nav.                                              |
| `/api/v/[token]/files/[fileId]` (`?thumbnail=1`) | token   | a file of the link's user whose item is the item view's item or lies under the place view's place; anything else 404                                                                                                                                                                                                       |
| `/capture/[token]`                               | token   | Capture screen: target name and path, file input (`accept="image/*"`, `capture="environment"`, multiple), upload progress, count uploaded, expiry time                                                                                                                                                                     |
| `POST /api/capture/[token]`                      | token   | multipart field `photo` (one or more), each ≤ 10 MB, jpeg/png/webp/heic by magic bytes; item target → `attachFile` per photo; place target → a `capture` row per photo. Actor `{ actorType: 'user', principalId: 'link:<id>', clientName: 'Capture link' }`. One change per request. `{ data: { uploaded: n, changeId } }` |
| Settings → View links                            | session | active links (view, target, created by, expires); revoke one (`DELETE /api/view-links/[id]`), revoke all (`DELETE /api/view-links`)                                                                                                                                                                                        |

- Unknown, expired or revoked token → 404 page / JSON 404, identical for every cause.
- `/v/` and `/capture/` join `publicRoutes`; their responses set `Referrer-Policy: no-referrer`,
  `Cache-Control: no-store`, `X-Robots-Tag: noindex`.
- Token API routes are rate-limited per IP by the proxy limiter; they reject writes with a foreign `Origin`.
- A view link never writes: every non-GET to `/v/` or `/api/v/` → 405.
- History: `getHistory({placeId})` includes changes to captures held on that place; `/activity` shows uploads.
- Account deletion cascades the three tables and deletes capture blobs.

## Files

- `src/db/schema/links.ts` (three tables), `src/db/schema/changes.ts`, `src/db/schema/index.ts`, migration 0004.
- `src/domain/captures.ts` (`addCaptures`, `listCaptures`, capture bytes for analysis), `src/domain/items.ts`
  (`captureIds`), `src/domain/change.ts` (`capture` entity), `src/domain/reads.ts` (place history).
- `src/services/links/index.ts` (create, resolve, revoke, prune; TTL config).
- `src/mcp/tools/links.ts` (three tools), `src/mcp/tools/write.ts`, `src/mcp/tools/assist.ts`, `src/mcp/server.ts`,
  `src/mcp/instructions.ts`.
- `src/app/v/[token]/page.tsx`, `src/app/capture/[token]/page.tsx`, `src/components/capture/CaptureForm.tsx`,
  `src/app/api/v/[token]/files/[fileId]/route.ts`, `src/app/api/capture/[token]/route.ts`,
  `src/app/api/view-links/route.ts`, `src/app/api/view-links/[id]/route.ts`,
  `src/components/settings/ViewLinks.tsx`, `src/app/(app)/settings/page.tsx`.
- `src/proxy.ts`, `src/services/account-deletion/index.ts`, `.env.example`, `docs/ARCHITECTURE.md`,
  `docs/MCP_INTEGRATION.md`.

## Order of work

1. Tests (test author) per the table below; extend `tests/support/mcp.ts` tool lists and annotations; update the
   tool-count assertions to twenty.
2. Schema, migration, `capture` entity.
3. Links service; tools; `add_items` captures; `analyze_photo` captures; instructions.
4. Token pages and routes; Settings section; proxy; account deletion.
5. Gates; mutation over `src/domain/captures.ts`, `src/services/links`, `src/mcp/tools/links.ts`; verifier on the
   running app (phone-width screenshots of the Capture screen); cold review; PR; land.

## Tests that prove each R

| R                   | Test                                                                                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R16 link            | `get_view_link` for each view returns a URL under `<APP_URL>/v/` and `expiresAt` = now + TTL (±5 s); invalid combinations (place without `id`, search without `query`, item `id` of another user) → `INVALID_INPUT` / `NOT_FOUND`.              |
| R16 view            | Anonymous GET of each view's URL → 200 with the target's names and paths; no forms, no undo, no nav. Another user's data never appears. Every non-GET → 405.                                                                                    |
| R16 expiry / revoke | Expired (row edited), revoked one, revoked all → 404, same body as an unknown token. A revoked link never revives.                                                                                                                              |
| R16 files           | Item view's photo and thumbnail → 200; a photo of another item, of another user, or after revocation → 404; search and activity views expose no file URLs.                                                                                      |
| R16 bound           | A token from one user never shows another user's data; changing `view` in the URL is impossible (only the token).                                                                                                                               |
| R17 link            | `create_capture_link` for an item and a place → URL under `/capture/`, `expiresAt` = now + TTL; needs `inventory:write` (`FORBIDDEN` otherwise); foreign or deleted target → `NOT_FOUND`.                                                       |
| R17 upload item     | Multipart upload of two photos to an item link → `get_item` shows two more photos; one history row `actorType: user`, `clientName: Capture link`; undo removes them. Non-image, oversize, empty → 400, nothing written.                         |
| R17 upload place    | Upload to a place link → `list_captures(placeId)` lists them oldest first; `since` filters; another place's captures absent; another user's place → `NOT_FOUND`.                                                                                |
| R17 add_items       | `add_items` with `captureIds` → items with those photos; captures leave `list_captures`; reuse → `CONFLICT`; foreign/unknown → `NOT_FOUND`; duplicate in one call → `INVALID_INPUT`; undo restores captures to the list and removes the photos. |
| R17 analyze         | `analyze_photo({ captureId })` sends the capture's bytes to the (fake) Claude API and returns candidates; a foreign capture → `NOT_FOUND`.                                                                                                      |
| R17 expiry          | Expired capture link → the screen 404s and uploads 404 with nothing written.                                                                                                                                                                    |
| R13                 | Capture screen renders target name, path, a file input with `capture`; Settings lists view links and revokes them (CSRF Origin rule applies).                                                                                                   |
| R22                 | `instructions` mention view links and capture links.                                                                                                                                                                                            |
| R23                 | Tokens are absent from the DB (only hashes) and from server logs; responses carry `no-referrer`, `no-store`.                                                                                                                                    |
| Account             | Deleting the account removes links and captures (rows and blobs).                                                                                                                                                                               |

## Risks

- A leaked link exposes one view until it expires or is revoked; read-only and scoped to one view.
- Capture links are bearer write access to one target; one hour by default and per-IP rate-limited.
- Copying capture blobs on `add_items` doubles storage briefly; captures keep their blobs until account deletion.
- iOS HEIC uploads: accepted by magic bytes; `sharp` thumbnails need libheif, otherwise the upload is refused with a
  clear error.

## Rejected options

- Reusing `item_files` with a nullable `item_id` for captures: every file read would need a null check and R2 joins.
- Signed (stateless) URLs: R16 requires revocation, which needs a row.
- Photos in search and activity views: they would need per-file membership checks against a query.

## Contract changes in this PR

- R16: search and activity views show names and paths only; Settings revokes one link or all.
- R17: `captureIds` per `add_items` entry (1–10); a processed capture is `CONFLICT`; capture uploads are one change
  per request with `clientName` "Capture link".
