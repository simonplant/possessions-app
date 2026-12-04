# Plan: W2 domain core

Requirements: R2, R3, R4, R5, and the write semantics of R7. Every inventory write goes through one module,
`src/domain`, inside one Postgres transaction that records one change. W3 exposes the same functions as MCP tools;
the web routes call them too.

## Starting point (facts)

- No soft delete, no transactions, no change grouping. `item_history` covers items only and has no principal,
  client or change id.
- Undo (`undo_operations`) is logged only by bulk edit, has no conflict detection, and cannot restore hard deletes.
- `InventoryService` methods take no `userId`. Several routes accept unchecked place IDs, `PATCH /api/items/[id]`
  mass-assigns the raw body (including `userId`), and backup restore matches other users' rows by name.
- Items carry `currentLocationId`/`currentAreaId`/`currentContainerId` with nothing keeping them consistent.
  `areas` has no `userId`; `locations.userId` and `containers.userId` have no FK.
- Photos are a `jsonb` URL array on items, stored under `public/uploads` and served without auth.

## Design

### Interface (what tests are written against)

`src/domain/index.ts` exports these and nothing else. Every write runs in one transaction and returns its
`changeId`. Errors throw `DomainError { code, field?, message }` with `code` ∈ `INVALID_INPUT`, `NOT_FOUND`,
`CONFLICT`; nothing is written when one is thrown.

```ts
type Actor = { userId: string; actorType: 'user' | 'agent'; principalId: string; clientName: string };
type PlaceKind = 'location' | 'area' | 'container';
type ItemState = 'ACTIVE' | 'LOANED' | 'SOLD' | 'DONATED' | 'DISPOSED' | 'UNKNOWN';

// writes
createPlace(a: Actor, p: { kind: PlaceKind; name: string; parentId?: string; details?: PlaceDetails }): Promise<{ changeId; place: Place }>
updatePlace(a: Actor, placeId: string, f: { name?; details?; parentId? }): Promise<{ changeId; place: Place }>
deletePlace(a: Actor, placeId: string): Promise<{ changeId }>
addItems(a: Actor, items: NewItem[] /* 1..50 */): Promise<{ changeId; items: Item[] }>
updateItem(a: Actor, itemId: string, f: ItemFields /* not place, not state */): Promise<{ changeId; item: Item }>
moveItems(a: Actor, itemIds: string[] /* 1..100 */, toPlaceId: string): Promise<{ changeId; items: Item[] }>
setItemState(a: Actor, itemId: string, s: { state: ItemState; note?; counterparty?; dueDate? }): Promise<{ changeId; item: Item }>
deleteItem(a: Actor, itemId: string): Promise<{ changeId }>
attachFile(a: Actor, itemId: string, f: { kind: FileKind; bytes: Uint8Array; mimeType: string; filename?: string }): Promise<{ changeId; file: ItemFile }>
undoChange(a: Actor, changeId: string): Promise<{ changeId }>

// reads (userId-scoped, exclude deleted rows)
getItem(userId, itemId): Promise<Item & { path: string; files: ItemFile[] }>
getPlace(userId, placeId): Promise<{ place: Place; children: Place[]; items: Item[] }>
listPlaces(userId): Promise<PlaceTree>
getHistory(userId, q: { itemId?; placeId?; since?; cursor?; limit? }): Promise<{ changes: Change[]; nextCursor? }>
```

```ts
type FileKind = 'photo' | 'receipt' | 'warranty' | 'manual' | 'other';
type PlaceDetails = {
  description?: string;
  address?: string /* location */;
  label?: string; /* container */
};
type Place = { id; kind: PlaceKind; name; parentId: string | null; path: string } & PlaceDetails & {
    createdAt;
    updatedAt;
  };
type PlaceTree = Array<Place & { itemCount: number; children: PlaceTree }>;
type ItemFields = {
  name?;
  description?;
  category?;
  quantity?: number /* int ≥ 1 */;
  value?: number | null /* USD */;
  purchaseDate?: string;
  notes?;
};
type NewItem = ItemFields & { name: string; placeId?: string; state?: ItemState };
type Item = Required<ItemFields> & {
  id;
  state: ItemState;
  stateNote;
  counterparty;
  dueDate;
  placeId: string | null;
  path: string;
  createdAt;
  updatedAt;
};
type ItemFile = {
  id;
  kind: FileKind;
  mimeType;
  size;
  filename;
  url: string /* /api/files/<id> */;
  thumbnailUrl?: string;
  createdAt;
};
```

`placeId` is any location, area or container ID; the domain resolves which. `path` is "Location › Area ›
Container". `Change` = `{ changeId, kind, summary, actorType, principalId, clientName, createdAt, undoneBy?,
undoes?, rows: { entity, entityId, before, after }[] }`.

### Input limits

Every violation is `INVALID_INPUT` with `field` naming the input (nested as `details.address`, `items.3.name`),
and nothing is written.

- Unknown keys, a non-object input, or an invalid `Actor` (`actorType` not `user|agent`) are rejected.
- `name`, `counterparty`, `filename`: 1–255 characters (`filename` may be absent). `category`: ≤ 100. Other text
  (`description`, `notes`, `note`, `details.*`): ≤ 10 000. `null` clears an optional text field.
- `purchaseDate`, `dueDate`: a real calendar date `YYYY-MM-DD` (`2027-02-30` is rejected).
- `updateItem` / `updatePlace` with nothing to change are rejected.
- `attachFile` accepts `image/jpeg`, `image/png`, `image/webp` and `application/pdf` (HEIC is refused: sharp cannot decode iPhone HEVC and browsers cannot show it; iOS converts to JPEG when the picker does not list it); the bytes'
  magic number must match `mimeType`; `kind: photo` requires an image. Photos get a `thumbnailUrl`, PDFs none.
- `getHistory`: `limit` an integer 1–100 (default 50); `since` an ISO timestamp; `cursor` exactly as returned in
  `nextCursor`.
- Any ID that is not a well-formed UUID is `NOT_FOUND`, never a database error.
- `deletePlace` is `CONFLICT` while anything live is under the place: items, areas or containers, empty or not.

### Error fields

- A non-object top-level argument names itself: `place` (createPlace), `fields` (updatePlace, updateItem), `state`
  (setItemState), `file` (attachFile), `query` (getHistory; omitted means `{}`), `items` / `items.N` (addItems),
  `itemIds` (moveItems), `actor`.
- `NOT_FOUND` names the ID input (`itemId`, `placeId`, `parentId`, `toPlaceId`, `changeId`, `items.N.placeId`).
  `CONFLICT` names `changeId` on undo and `placeId` on `deletePlace`.
- `attachFile`: a `mimeType` outside the accepted list, or one the bytes do not match, names `mimeType`; bytes of no
  accepted type (unrecognised, GIF, HEIC), empty, or over 10 MB name `bytes`; a non-image photo names `kind`.
- When several inputs are invalid, which one is reported is unspecified.
- Every `Change` has a non-empty `summary`. An image that decodes with warnings is accepted.

### Web routes over the domain

- `POST /api/items/[id]/documents` (multipart `file`, `kind`): 201 `{data: ItemFile, meta: {changeId}}`. A body over
  10 MB is refused with 413 before it is read, and nothing is written.
- `GET /api/files/[id]`: the bytes, with the stored type and `nosniff`, only to the file's owner; anyone else, or a
  deleted file, gets 404.
- `GET /api/export?scope=location&locationId=<malformed>` and `/api/export/estimate`: 404.
- `POST /api/items/bulk` with repeated IDs acts once per distinct item.
- `GET /api/changes`, `POST /api/changes/[id]/undo`: another user's or a malformed change ID is 404.
- A restored item takes its location and area from its container as the container stands at undo time.

### Schema (migration `0001_domain_core`)

- **`changes`**: `id` uuid, `userId` FK cascade, `kind` (function name), `summary`, `actorType`, `principalId`,
  `clientName`, `undoesChangeId`, `undoneByChangeId`, `createdAt`. Index `(userId, createdAt desc)`.
- **`change_rows`**: `changeId` FK, `entity` (`location|area|container|item|file`), `entityId`, `before` jsonb
  (null when the row was created), `after` jsonb. Index `(entity, entityId)`. These are the history rows of R3.
- **Every inventory table** (`locations`, `areas`, `containers`, `items`, `item_files`): `userId` FK → users
  cascade (added to `areas`), `deletedAt`, `lastChangeId` (the change that last wrote the row).
- **Items** keep the three place columns. The domain derives them: an item in a container takes the container's
  area and location; an item in an area takes its location. Moving a container rewrites its items' derived columns
  in the same change.
- **`item_files`** replaces `documents` and `items.images`: `kind` (`photo|receipt|warranty|manual|other`),
  `storageKey`, `thumbnailKey`, `mimeType`, `size`, `sha256`, `filename`.
- **Item columns** are trimmed to the `Item` type above; moving, listing, condition, staleness and NFC columns go.
- **State** is a check constraint on the six R7 states. No production data exists, so retired states need no
  mapping.
- **Dropped**: `item_history`, `undo_operations`, `documents`, `search_index`. Web search keeps using
  `SearchService`, which reads `items` directly, now filtered by `userId` and `deletedAt`; W3 replaces it.

### Changes and undo (R3, R4)

- `withChange(actor, kind, summary, fn)` opens the transaction, inserts the `changes` row, and gives `fn` a writer
  whose `insert/update/softDelete` lock the row (`FOR UPDATE`), set `lastChangeId`, set `updatedAt` from
  `now()` (`src/lib/clock.ts`), and append a `change_rows` row with `before` and `after`.
- `undoChange`:
  - loads the change for `actor.userId` (`NOT_FOUND` otherwise);
  - returns `CONFLICT` when the change is already undone, when any touched row's `lastChangeId` is not this change (it was written since), or when a restored row would reference a place or item that is deleted now (for example:
    move items out of a bin, delete the bin, undo the move);
  - otherwise restores each row to `before`, including its `lastChangeId`, so undoing several changes in
    reverse order succeeds; a row created by the change is soft-deleted;
  - records the undo as a new change with `undoesChangeId`, and sets `undoneByChangeId` on the original.
- An undo change can itself be undone (redo). _(Inferred: R4 does not say.)_

### Ownership (R2)

- Every query filters `userId = actor.userId` and `deletedAt is null`.
- `resolvePlace` and `loadItems` return `NOT_FOUND` for an ID that is absent, deleted or another user's. Batch
  functions check every ID before writing anything.
- `verifyOwnershipExplicit` and the area route's own check return 403 and so reveal that the ID exists; both
  become 404.

### Soft delete (R5)

- `deleteItem` and `deletePlace` set `deletedAt`.
- `deletePlace` returns `CONFLICT` while the place has live children or items.
- Account deletion is the only hard delete.

### Files

- Storage moves out of `public/`: the local provider writes under `LOCAL_STORAGE_PATH` (default `data/uploads`,
  gitignored), keyed `users/<userId>/items/<itemId>/<fileId>`.
- `GET /api/files/[id]` streams a file to its owner's session; W6 adds signed links.
- `attachFile` checks the type by magic bytes (JPEG, PNG, WebP, PDF), caps size at 10 MB, and makes a sharp
  thumbnail for photos. A thumbnail failure is an error, never a silent copy.
- `VisionService` takes bytes plus the detected media type; the hard-coded `image/jpeg` goes.
- The server-side URL fetch in `analyze-sync` is removed. URL input returns in W3 behind the R20 fetcher.

### Callers

- **Web actor**: `{ actorType: 'user', principalId: 'web', clientName: 'Possessions web' }`.
- **Rewired to `src/domain`**: items CRUD, move, the loan/return/sold/donate/dispose routes and `ItemActions` (via `setItemState`), bulk move/state/delete,
  containers, areas, locations, documents upload, categories bulk assign.
- **Undo routes**: `/api/undo*` is replaced by `POST /api/changes/[id]/undo` and `GET /api/changes`.
- **Deleted**: services and routes outside R13, each of which writes around the domain. Their UI entry points go
  too.
  - CSV import
  - backup and restore, which leaks across users
  - duplicate detection and merge, which rewrites history
  - item correction, whose undo lives in memory
  - drafts and complete-draft (`DRAFT` is gone)
  - `list` / `unlist` routes and their `ItemActions` buttons (`LISTED` is gone)
  - document OCR
  - `/api/search/index` and `SearchIndexService`, which no write path calls; W3 replaces search
  - `HistoryService`, `UndoService`, `BulkEditService`, and the `InventoryService` write methods
- **MCP server**: `src/mcp/server.ts` reads go through the domain reads, which fixes the `listByArea` leak.
  W3 rebuilds the server.

## Order of work

1. **Test harness** (test author):
   - `jest.db.config.mjs` runs `tests/acceptance/domain/` and `tests/property/` in process against
     `possessions_test`: `globalSetup` resets the database (no server), and a `setupFiles` entry sets `DATABASE_URL`
     to the guarded test URL before `src/db/client` loads. `maxWorkers: 1`. Script `npm run test:db`;
     `npm run test:e2e` runs it before the server suite. `npm test` keeps `tests/unit` only.
   - `tests/support/users.ts`: `createTestUser()` inserts a user and returns `{ userId, agent: Actor, web: Actor }`.
   - `stryker.config.json` adds `src/domain/**` to `mutate`, uses `jest.db.config.mjs`, `concurrency: 1` (one test
     database).
2. **Tests** (test author, branch `w2-domain-tests`, from this plan and CONTRACT.md only) in
   `tests/acceptance/domain/`. They fail first because `src/domain` does not exist.
3. **Schema and migration** `0001`; `DomainError`; `withChange`.
4. **Writes and undo.**
5. **Reads.**
6. **Files and vision fix.**
7. **Rewire routes, delete superseded code, fix 403 → 404.**
8. Mutation run on `src/domain`; the gates; the reviewer agent; PR. It deletes the legacy tests of removed services,
   so it needs the owner's `tests-change-approved` label.

## Tests that prove each R

| R   | Proof (`tests/acceptance/domain/` unless noted)                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R2  | Table over every domain function × {absent ID, deleted ID, other user's ID}: `NOT_FOUND`, no rows changed, same error for all three. Batch with one foreign ID: nothing written.                                                                             |
| R3  | Every write function yields exactly one `changes` row with the actor's `actorType`, `principalId`, `clientName`, and ≥ 1 `change_rows` row per entity touched.                                                                                               |
| R4  | Each write then `undoChange`: every read equals its pre-write value. Undo twice: `CONFLICT`. Write, edit the same row, undo the first: `CONFLICT`, nothing changed. Move items, delete the source place, undo the move: `CONFLICT`. Undo is itself a change. |
| R5  | Deleted item and place are absent from `getItem`, `getPlace`, `listPlaces` and `getHistory` parents' item lists; undo restores them. Place with live contents: `CONFLICT`.                                                                                   |
| R7  | `addItems` / `moveItems` atomicity: one invalid entry, nothing written. Limits 50 / 100: `INVALID_INPUT`. Moving a container carries its items' derived location. `attachFile` rejects a mismatched magic number and > 10 MB.                                |
| —   | `tests/property/`: for any sequence of writes, undoing them in reverse restores the initial state; item counts per place sum to the total before and after `moveItems`.                                                                                      |
| —   | `tests/acceptance/harness.test.ts` keeps passing (vision route through the fake Claude API).                                                                                                                                                                 |

## As built (differences from the design above)

- `changes` has a `seq` identity column; history orders and pages by `(userId, seq desc)`, since several changes
  can share a `createdAt`. `withChange` inserts the `changes` row after `fn` runs, in the same transaction.
- A container's parent is its area (`containers.area_id`, required); items keep the three derived columns.
- Also deleted, as writes around the domain: `/api/upload` (photos attach through `POST /api/items/[id]/documents`
  with `kind=photo`), container seal/unseal and batch-create, `/api/items/[id]/history` and `location-history`
  (history is `GET /api/changes?itemId=`), and `DELETE` on documents (no file-delete function in the interface).
- Export CSV columns follow the new item shape (state note, counterparty, due date, place path).
- HEIC is not an accepted type (see Input limits); no file picker lists it.

### Mutation (Stryker, `src/domain`)

Score 88.6: 753 killed, 9 timed out, 87 survived, 11 not covered. What survives:

- **Unspecified output** (about 45): error message text, thumbnail size, fit and quality, the orphaned-upload log
  line. The spec names codes and fields, not wording or thumbnail dimensions.
- **No observable difference** (about 15): the restore loop skipping `id`/`userId` (identical in the snapshot), an
  empty ID list or empty row list short-circuiting, ID lower-casing (Postgres `uuid` compares case-insensitively),
  the date regex (the calendar check rejects the same inputs), trimming before the 255 check.
- **Deadlock retry** (about 15): `withChange` retrying on `40P01`/`40001`, its attempt cap and backoff. Killing these
  needs a forced deadlock; the concurrency property test exercises the path without asserting a retry happened.
- **Unspecified edge** (2): a whitespace-only optional text clears to null; the spec covers `null` only.

## Risks

- **Riskiest step: route rewiring (step 7).** The old UI pages call these routes, and the pages tied to deleted
  features break until W5 replaces them. W2 removes their navigation entries, and `npm run build` must stay
  green.
- **Snapshot undo vs schema evolution.** `before`/`after` are whole-row JSON. A later column change must handle
  old snapshots, so restore writes only columns that still exist.
- **Lock order.** Batch writes lock rows in ID order to avoid deadlocks.

## Rejected options

- **Event-sourced log with inverse operations.** It needs a hand-written inverse per operation, and the existing
  undo shows that drifting.
- **One `placeId` column on items.** Reads would need a recursive join per item. The derived columns stay, kept
  consistent by the domain.
- **Keeping `item_history` beside `changes`.** Two sources of truth for history.

## Contract changes in this PR

- **R7**: add `delete_place` (`placeId`; R5), which R5 implies but no tool provided.
- **R2–R5**: tested through `src/domain` (interface above), and from W3 also through the MCP tools.
