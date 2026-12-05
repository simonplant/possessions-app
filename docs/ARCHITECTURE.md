# Architecture

Possessions is a personal inventory app: AI photo capture, search and multi-location tracking. It is a single Next.js app, which also serves MCP at `/api/mcp`, plus the same MCP server over stdio, backed by PostgreSQL. There is no deployment target; it runs locally.

## Containers

```mermaid
C4Container
    title Possessions - containers

    Person(user, "User", "Web browser")
    System_Ext(mcp, "MCP client", "Claude Desktop etc.")

    System_Boundary(app, "Possessions") {
        Container(web, "Web app", "Next.js 16, React 19", "UI pages and API routes")
        Container(mcpserver, "MCP stdio server", "Node 26, stdio", "src/mcp/stdio.ts")
        ContainerDb(pg, "PostgreSQL 18", "Drizzle ORM", "All application data")
        ContainerDb(files, "File storage", "data/uploads or GCS", "Item photos and documents")
    }

    System_Ext(claude, "Anthropic API", "Vision")
    System_Ext(sentry, "Sentry", "Error reporting")

    Rel(user, web, "HTTPS")
    Rel(mcp, web, "MCP over Streamable HTTP, /api/mcp")
    Rel(mcp, mcpserver, "MCP over stdio")
    Rel(web, pg, "SQL")
    Rel(mcpserver, pg, "SQL")
    Rel(web, files, "Read/write through src/lib/storage")
    Rel(web, claude, "Messages API")
    Rel(web, sentry, "Errors")
```

| Container        | Entry point                                                       | Run                                             |
| ---------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| Web app          | `src/app/` (App Router), `src/proxy.ts`, `src/instrumentation.ts` | `npm run dev` (localhost:3000)                  |
| MCP (HTTP)       | `src/app/api/mcp/route.ts` → `src/mcp/server.ts`                  | part of the web app                             |
| MCP stdio server | `src/mcp/stdio.ts` → `src/mcp/server.ts`                          | `npm run mcp:server` (see `MCP_INTEGRATION.md`) |
| PostgreSQL       | `docker-compose.yml` (`127.0.0.1:5432`)                           | `npm run docker:up && npm run db:migrate`       |

## Code layout

| Path               | Contents                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `src/app/(app)/`   | Authenticated UI pages                                                                         |
| `src/app/api/`     | API routes; inventory routes are thin adapters over `src/domain` with the web actor            |
| `src/domain/`      | Inventory reads, search and writes; the only code that writes inventory tables                 |
| `src/services/`    | Vision, categorization, export, account deletion, API keys, OAuth (`ServiceFactory`)           |
| `src/db/`          | `client.ts` (postgres-js, `prepare: false`), `schema/`, `migrations/`                          |
| `src/lib/api/`     | `withAuth`, `withAuthAndRateLimit`, ownership checks, `ApiError`, `DomainError` → HTTP mapping |
| `src/lib/storage/` | `local` (default `data/uploads`, outside `public/`) or `gcs`                                   |
| `src/mcp/`         | MCP server: seventeen tools over `src/domain`, auth, scopes, presenter (`MCP_INTEGRATION.md`)  |
| `src/lib/`         | `safe-fetch.ts` (R20 URL fetches), `pg-rate-limit.ts` (per-principal limit in `rate_limits`)   |

## Request path

1. `src/proxy.ts` redirects unauthenticated page requests to sign-in and applies a coarse in-memory rate limit (not to `/api/mcp`, which counts per principal in Postgres).
2. Route handlers wrap in `withAuth(handler)` or `withAuthAndRateLimit(config, handler)` (`src/lib/rate-limit.ts`, in-memory, single process). A thrown `DomainError` becomes 400 `INVALID_INPUT`, 404 `NOT_FOUND` or 409 `CONFLICT` with `{ error, code, field? }`.
3. Handlers return the standard envelope:

```typescript
{ data }                 // resource or list
{ data, meta }           // with metadata; writes put { changeId } here
{ success: true }        // action confirmation
{ error, code? }         // failure
```

## Web routes

The web app's JSON routes; agents use MCP instead. Writes return `{ data, meta: { changeId } }`.

| Route                                      | Body or query                                                                 | Returns                             |
| ------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------- |
| `POST /api/locations`                      | `{ name, description?, address? }`                                            | 201 `Place`                         |
| `POST /api/locations/[id]/areas`           | `{ name, description? }`                                                      | 201 `Place`                         |
| `POST /api/containers`                     | `{ name, areaId, description?, label? }`                                      | 201 `Place`                         |
| `POST /api/items`                          | `NewItem` (`name`, `placeId?`, `state?`, item fields)                         | 201 `Item`                          |
| `GET` / `PATCH` / `DELETE /api/items/[id]` | `ItemFields` on `PATCH`                                                       | `Item`                              |
| `GET /api/items/[id]/documents`            |                                                                               | `ItemFile[]`                        |
| `POST /api/items/[id]/documents`           | multipart `file`, `kind`                                                      | 201 `ItemFile`; 413 over 10 MB      |
| `GET /api/files/[id]`                      |                                                                               | the bytes, owner only               |
| `POST /api/items/bulk`                     | `{ action: delete\|updateState\|moveToArea\|assignCategory, itemIds, data? }` | `{ deleted\|updated, changeIds }`   |
| `GET /api/changes`                         | `itemId?`, `placeId?`, `since?`, `cursor?`, `limit?`                          | `Change[]`, `meta.nextCursor`       |
| `POST /api/changes/[id]/undo`              |                                                                               | `{ changeId }`                      |
| `POST /api/api-keys`                       | `{ name, scope?: read\|write\|read_write, expiresInDays?: 1–365 }`            | 201 `{ id, key, scope, expiresAt }` |
| `GET /api/api-keys`                        |                                                                               | `{ id, name, scope, isActive }[]`   |
| `DELETE /api/api-keys/[id]`                |                                                                               | `{ deleted: true }` (revokes)       |

Types are `src/domain/types.ts`.

## Data model

User → Location → Area → Container → Item. A container sits in an area. An item sits in one place (location, area or container); `currentLocationId`, `currentAreaId` and `currentContainerId` are derived from it. Item states: `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`, with `stateNote`, `counterparty` and `dueDate`.

Deletes are soft (`deletedAt`). Every write is one row in `changes` (actor, kind, summary) plus one `change_rows` row per touched entity with its before and after image; each touched row's `lastChangeId` points at it. `undoChange` writes the before images back as a new change, refused with `CONFLICT` when a touched row has changed since. `getHistory` reads changes newest first by `seq`.

`item_files` holds photos and documents. Uploads are checked by magic bytes (JPEG, PNG, WebP, PDF; 10 MB), images get a 320px WebP thumbnail via sharp, and bytes are served only by `GET /api/files/[id]` to their owner.

## Error handling

`logError` / `logWarning` / `logCritical` (`src/lib/error-logger.ts`) produce structured entries with user, route, action and metadata. When `NEXT_PUBLIC_SENTRY_DSN` is set, `src/lib/sentry.ts` forwards them to Sentry. Error boundaries: `src/app/(app)/error.tsx`, `src/app/global-error.tsx`.

## CI

`.github/workflows/ci.yml` runs on pull requests to `main`: type-check, lint, tests, build.
