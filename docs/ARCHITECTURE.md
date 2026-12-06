# Architecture

Possessions is an inventory that AI assistants read and write over MCP, with a web app to view and correct it. It is a single Next.js app, which also serves MCP at `/api/mcp`, plus the same MCP server over stdio, backed by PostgreSQL. There is no deployment target; it runs locally.

## Containers

```mermaid
C4Container
    title Possessions - containers

    Person(user, "User", "Web browser")
    System_Ext(mcp, "MCP client", "Claude, ChatGPT, Claude Code etc.")
    System_Ext(cimd, "Client metadata host", "Serves a Client ID Metadata Document")

    System_Boundary(app, "Possessions") {
        Container(web, "Web app", "Next.js 16, React 19", "UI pages and API routes")
        Container(mcpserver, "MCP stdio server", "Node 26, stdio", "src/mcp/stdio.ts")
        ContainerDb(pg, "PostgreSQL 18", "Drizzle ORM", "All application data")
        ContainerDb(files, "File storage", "data/uploads or GCS", "Item photos and documents")
    }

    System_Ext(claude, "Anthropic API", "Vision")
    System_Ext(sentry, "Sentry", "Error reporting")

    Rel(user, web, "HTTPS")
    Rel(mcp, web, "OAuth discovery, DCR, authorize, token; MCP over Streamable HTTP, /api/mcp")
    Rel(user, web, "Signs in and approves the OAuth consent page")
    Rel(web, cimd, "Fetches the client's metadata document (safe-fetch, R20)")
    Rel(mcp, mcpserver, "MCP over stdio")
    Rel(web, pg, "SQL")
    Rel(mcpserver, pg, "SQL")
    Rel(web, files, "Read/write through src/lib/storage")
    Rel(web, claude, "Messages API")
    Rel(web, sentry, "Errors")
```

| Container        | Entry point                                                                                   | Run                                             |
| ---------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Web app          | `src/app/` (App Router), `src/proxy.ts`, `src/instrumentation.ts`                             | `npm run dev` (localhost:3000)                  |
| MCP (HTTP)       | `src/app/api/mcp/route.ts` → `src/mcp/server.ts`                                              | part of the web app                             |
| OAuth server     | `src/app/.well-known/`, `src/app/api/oauth/`, `src/app/oauth/consent/` → `src/services/oauth` | part of the web app                             |
| MCP stdio server | `src/mcp/stdio.ts` → `src/mcp/server.ts`                                                      | `npm run mcp:server` (see `MCP_INTEGRATION.md`) |
| PostgreSQL       | `docker-compose.yml` (`127.0.0.1:5432`)                                                       | `npm run docker:up && npm run db:migrate`       |

## Code layout

| Path                             | Contents                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/app/(app)/`                 | Screens (R13): server components over `src/domain` and services; mutations call the JSON routes        |
| `src/components/`                | `Nav`, `inventory/`, `item/`, `settings/`, `UndoButton`; shadcn/ui in `ui/`                            |
| `src/app/api/`                   | API routes; inventory routes are thin adapters over `src/domain` with the web actor                    |
| `src/domain/`                    | Inventory reads, search and writes; the only code that writes inventory tables                         |
| `src/services/`                  | Vision, export, account deletion, API keys, OAuth (`ServiceFactory`)                                   |
| `src/db/`                        | `client.ts` (postgres-js, `prepare: false`), `schema/`, `migrations/`                                  |
| `src/lib/api/`                   | `withAuth` (session, Origin check), `ApiError`, `DomainError` → HTTP mapping                           |
| `src/lib/screen.ts`              | Screen helpers: session user, `NOT_FOUND` → 404, refused cursor → message                              |
| `src/lib/storage/`               | `local` (default `data/uploads`, outside `public/`) or `gcs`                                           |
| `src/mcp/`                       | MCP server: twenty tools over `src/domain`, auth, scopes, presenter (`MCP_INTEGRATION.md`)             |
| `src/mcp/apps/`                  | MCP Apps (R18): `ui://` place grid and item card documents, tool `_meta`, result thumbnails            |
| `src/services/links/`            | View and capture links: create, resolve, revoke, prune, TTLs, which files a view shows                 |
| `src/app/v/`, `src/app/capture/` | Token pages (R16, R17): no session, no app nav                                                         |
| `src/app/(public)/`              | Docs, support, privacy, terms (R24); `/docs` lists the tools from their definitions                    |
| `src/services/oauth/`            | Authorization server: metadata, DCR and CIMD clients, authorize and consent, tokens, revocation        |
| `src/lib/`                       | `safe-fetch.ts` (R20 URL fetches), `pg-rate-limit.ts` (per-principal limit in `rate_limits`), `csp.ts` |

## Request path

1. `src/proxy.ts` redirects unauthenticated page requests to sign-in (keeping the query in `callbackUrl`) and applies a coarse in-memory rate limit: `/api/oauth/*` per IP (`RATE_LIMIT_OAUTH_LIMIT`, default 60/min), `/api/capture/*` and `/api/v/*` per IP, other API routes per user; not `/api/mcp`, which counts per principal in Postgres. `/.well-known/*`, `/v/*`, `/capture/*`, `/docs`, `/support`, `/privacy` and `/terms` are public; any non-GET to `/v/*` or `/api/v/*` is 405. It sets the consent page's CSP, whose `form-action` names the pending request's redirect origin; `next.config.ts` sends the global CSP everywhere else.
2. Cookie-authenticated route handlers wrap in `withAuth(handler)`: a `POST`, `PUT`, `PATCH` or `DELETE` whose `Origin` is present and not `APP_URL`'s gets 403 `{ error, code: 'FORBIDDEN' }` (R13); no session gets 401. A thrown `DomainError` becomes 400 `INVALID_INPUT`, 404 `NOT_FOUND` or 409 `CONFLICT` with `{ error, code, field? }`. Auth.js, `/api/mcp` and the OAuth protocol endpoints do not use `withAuth`.
3. Handlers return the standard envelope:

```typescript
{ data }                 // resource or list
{ data, meta }           // with metadata; writes put { changeId } here
{ success: true }        // action confirmation
{ error, code? }         // failure
```

## Web routes

Screens (R13), each a server component reading `src/domain` and services with the session's user; a missing,
deleted or foreign ID is 404:

| URL                                                                     | Screen                                                        |
| ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| `/`                                                                     | Inventory: places tree, 60 most recent items, `?q=` search    |
| `/locations/[id]`, `/locations/[id]/areas/[areaId]`, `/containers/[id]` | A place: breadcrumb, child places, its items; `?q=` scoped    |
| `/items/[id]`                                                           | Item: photos, details, documents, history; light edits, undo  |
| `/activity`                                                             | Every change, 50 per page (`?cursor=`); undo                  |
| `/settings`                                                             | OAuth grants, API keys, view links, export, delete account    |
| `/v/[token]`                                                            | View link (R16): place, item, search or activity; read-only   |
| `/capture/[token]`                                                      | Capture screen (R17): camera input, one photo per request     |
| `/docs`, `/support`, `/privacy`, `/terms`                               | Public (R24): no session, no app nav; `SUPPORT_EMAIL` contact |

Token pages and `/api/v/*`, `/api/capture/*` answer every unknown, expired or revoked token with one 404 and send `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`. Logs name link ids, never tokens.

The web app's JSON routes; agents create and move through MCP. Writes return `{ data, meta: { changeId } }`.

| Route                                            | Body or query                                                                | Returns                                                         |
| ------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `GET` / `PATCH` / `DELETE /api/items/[id]`       | `PATCH`: exactly `name`, `category`, `description`, `value`                  | `Item`                                                          |
| `GET /api/files/[id]`                            | `thumbnail=1?`                                                               | the bytes, owner only                                           |
| `GET /api/changes`                               | `itemId?`, `placeId?`, `since?`, `cursor?`, `limit?`                         | `Change[]`, `meta.nextCursor`                                   |
| `POST /api/changes/[id]/undo`                    |                                                                              | `{ changeId }`                                                  |
| `GET /api/export`, `GET /api/export/estimate`    | `format=json\|csv`, `scope?`, `locationId?`, `category?`, dates              | the file; its size estimate                                     |
| `POST /api/api-keys`                             | `{ name, scope?: read\|write\|read_write, expiresInDays?: 1–365 }`           | 201 `{ id, key, scope, expiresAt }`                             |
| `GET /api/api-keys`                              |                                                                              | `{ id, name, scope, isActive }[]`                               |
| `DELETE /api/api-keys/[id]`                      |                                                                              | `{ deleted: true }` (revokes)                                   |
| `GET /api/oauth/grants`                          |                                                                              | `{ id, clientId, clientName, clientKind, scopes, createdAt }[]` |
| `DELETE /api/oauth/grants/[id]`                  |                                                                              | `{ success: true }` (revokes)                                   |
| `DELETE /api/view-links`, `/api/view-links/[id]` |                                                                              | `{ data: { revoked } }`; all, or one (404 if not the user's)    |
| `GET /api/v/[token]/files/[fileId]`              | `thumbnail=1?`; no session                                                   | the bytes of a file the view shows                              |
| `POST /api/capture/[token]`                      | multipart `photo` fields, at most 10, each ≤ 10 MB JPEG/PNG/WebP; no session | 201 `{ data: { uploaded, changeId } }`                          |
| `POST /api/auth/delete-account`                  | `{ confirmation: 'DELETE', password? }` (no password if OAuth-only)          | deletes the account and all data; expires the session cookie    |

Types are `src/domain/types.ts`.

## OAuth

Possessions is its own authorization server: issuer `APP_URL`, one protected resource `APP_URL/api/mcp`. Every client is public and uses PKCE S256.

| Route                                                 | Does                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /.well-known/oauth-protected-resource[/api/mcp]` | RFC 9728 document                                                                                            |
| `GET /.well-known/oauth-authorization-server`         | RFC 8414 document                                                                                            |
| `POST /api/oauth/register`                            | RFC 7591 DCR; `dcr_` client IDs                                                                              |
| `GET /api/oauth/authorize`                            | validates, stores a pending request, 302 to `/oauth/consent` with the `__Host-possessions-oauth` csrf cookie |
| `/oauth/consent`                                      | client name and provenance, redirect host, scopes, loopback warning                                          |
| `POST /api/oauth/authorize/decision`                  | consumes the request once; 303 to the redirect URI with `code` or `error`, `state`, `iss`                    |
| `POST /api/oauth/token`                               | code exchange and refresh rotation; reuse of either revokes the grant                                        |
| `POST /api/oauth/revoke`                              | either token revokes its whole grant                                                                         |

A `client_id` starting `https://` is a Client ID Metadata Document URL, fetched through `safe-fetch` (no redirects, 5 KB, 5 s) and cached in `oauth_clients` for its clamped `max-age`. `/api/mcp` resolves an `oat_` token through `principalFromToken` to the principal `grant:<id>`.

Tables: `oauth_clients`, `oauth_authorization_requests`, `oauth_grants`, `oauth_codes`, `oauth_access_tokens`, `oauth_refresh_tokens`. Codes, tokens, handles and csrf values are stored only as SHA-256 hex. Lifetimes: request 10 min, code 5 min, access token 1 h, refresh token 30 days, rotated on every use.

## Data model

User → Location → Area → Container → Item. A container sits in an area. An item sits in one place (location, area or container); `currentLocationId`, `currentAreaId` and `currentContainerId` are derived from it. Item states: `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`, with `stateNote`, `counterparty` and `dueDate`.

Deletes are soft (`deletedAt`). Every write is one row in `changes` (actor, kind, summary) plus one `change_rows` row per touched entity with its before and after image; each touched row's `lastChangeId` points at it. `undoChange` writes the before images back as a new change, refused with `CONFLICT` when a touched row has changed since. `getHistory` reads changes newest first by `seq`.

`item_files` holds photos and documents. Uploads are checked by magic bytes (JPEG, PNG, WebP, PDF; 10 MB), images get a 320px WebP thumbnail via sharp, and bytes are served by `GET /api/files/[id]` to their owner, or by `GET /api/v/[token]/files/[fileId]` for a file the view link shows.

`view_links` and `capture_links` store token hashes; expired rows of a kind are pruned when a link of that kind is created. `captures` are history entities like `item_files`: photos on a place's capture link, ordered by `(createdAt, id)`. `add_items` copies a capture's blobs to a new `file` row and stamps it `processedAt`, `itemId` in the same change; undo restores it. `getHistory({ placeId })` includes changes to the place's captures.

## Error handling

`logError` / `logWarning` / `logCritical` (`src/lib/error-logger.ts`) produce structured entries with user, route, action and metadata. When `NEXT_PUBLIC_SENTRY_DSN` is set, `src/lib/sentry.ts` forwards them to Sentry. Error boundaries: `src/app/(app)/error.tsx`, `src/app/global-error.tsx`.

## CI

`.github/workflows/ci.yml` runs on pull requests to `main`: type-check, lint, tests, build.
