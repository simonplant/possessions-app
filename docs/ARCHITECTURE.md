# Architecture

Possessions is a personal inventory app: AI photo capture, conversational search, multi-location tracking and a moving workflow. It is a single Next.js monolith plus a BullMQ worker process, backed by PostgreSQL and Redis. There is no deployment target; it runs locally.

## Containers

```mermaid
C4Container
    title Possessions - containers

    Person(user, "User", "Web browser or Capacitor native app")
    System_Ext(mcp, "MCP client", "Claude Desktop etc.")

    System_Boundary(app, "Possessions") {
        Container(web, "Web app", "Next.js 16, React 19", "UI pages and API routes")
        Container(workers, "Workers", "Node 26, BullMQ", "vision, item and photo queues")
        Container(mcpserver, "MCP server", "Node 26, stdio", "src/mcp/server.ts")
        ContainerDb(pg, "PostgreSQL 18", "Drizzle ORM", "All application data")
        ContainerDb(redis, "Redis 8", "", "BullMQ queues, rate-limit counters")
    }

    System_Ext(claude, "Anthropic API", "Vision and chat")
    System_Ext(stripe, "Stripe", "Subscriptions")
    System_Ext(sentry, "Sentry", "Error reporting")
    System_Ext(gcs, "Google Cloud Storage", "Optional photo storage")

    Rel(user, web, "HTTPS")
    Rel(mcp, mcpserver, "MCP over stdio")
    Rel(web, pg, "SQL")
    Rel(web, redis, "Enqueue jobs, rate limits")
    Rel(workers, redis, "Consume jobs")
    Rel(workers, pg, "SQL")
    Rel(mcpserver, pg, "SQL")
    Rel(web, claude, "Messages API")
    Rel(workers, claude, "Messages API")
    Rel(web, stripe, "API, webhooks")
    Rel(web, sentry, "Errors")
    Rel(web, gcs, "Uploads when STORAGE_PROVIDER=gcs")
    Rel(workers, gcs, "Uploads when STORAGE_PROVIDER=gcs")
```

| Container         | Entry point                                                       | Run                                             |
| ----------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| Web app           | `src/app/` (App Router), `src/proxy.ts`, `src/instrumentation.ts` | `npm run dev` (localhost:3000)                  |
| Workers           | `src/workers.ts` → `src/lib/queue/workers.ts`                     | `npm run workers`                               |
| MCP server        | `src/mcp/server.ts`                                               | `npm run mcp:server` (see `MCP_INTEGRATION.md`) |
| PostgreSQL, Redis | `docker-compose.yml`                                              | `npm run docker:up`                             |

## Stack

| Layer    | Choice                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| Runtime  | Node 26, TypeScript 6.0                                                                                            |
| Web      | Next.js 16.5 App Router, React 19.3, Tailwind CSS 4, shadcn/ui (Radix), Lucide                                     |
| Auth     | NextAuth 5 beta: Credentials, Google and Apple providers, JWT sessions, Drizzle adapter (`src/lib/auth/config.ts`) |
| Data     | PostgreSQL 18, Drizzle ORM + Drizzle Kit; 38 schema files in `src/db/schema/`                                      |
| Queue    | Redis 8, BullMQ, ioredis                                                                                           |
| AI       | `@anthropic-ai/sdk` 1.x; model IDs only in `src/lib/ai-models.ts` (`claude-sonnet-5-5` for vision and chat)        |
| Payments | Stripe (`src/services/stripe`, `/api/stripe`)                                                                      |
| Errors   | Sentry 11 (`sentry.*.config.ts`)                                                                                   |
| Native   | Capacitor 9 (`capacitor.config.ts`, `ios/`, `android/`); Dexie for offline storage (`src/lib/local-db.ts`)         |
| Storage  | `STORAGE_PROVIDER=local` (default, `public/uploads`) or `gcs` (`src/lib/storage/`)                                 |

## Code layout

| Path             | Contents                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/(app)/` | 63 authenticated UI pages; auth, share and short-link pages sit outside the group                                                               |
| `src/app/api/`   | 272 route files; `/api/v1/*` is the public API (API-key auth, `src/lib/api/v1-middleware.ts`)                                                   |
| `src/services/`  | 75 service dirs; most obtained via `ServiceFactory.getInstance()` (`src/lib/service-factory.ts`), some through their own `get*Service()` getter |
| `src/db/`        | `client.ts` (postgres-js, `prepare: false`), `schema/`, `migrations/`                                                                           |
| `src/lib/queue/` | `connection.ts`, `queues.ts`, `workers.ts`                                                                                                      |
| `src/lib/api/`   | `withAuth`, `withAuthAndRateLimit`, ownership checks, `ApiError`                                                                                |
| `src/mcp/`       | MCP server                                                                                                                                      |

## Request path

1. `src/proxy.ts` redirects unauthenticated page requests to sign-in and applies a coarse in-memory rate limit (`/api/auth/*` 5/min per IP, other `/api/*` 100/min per user, `/api/health` exempt).
2. Route handlers wrap in `withAuth(handler)` or `withAuthAndRateLimit(config, handler)`; the latter runs the Redis sliding-window limiter (`src/lib/rate-limit.ts`) before auth.
3. Handlers call services through `ServiceFactory` and return the standard envelope:

```typescript
{ data }                 // resource or list
{ data, meta }           // with metadata
{ success: true }        // action confirmation
{ error, code? }         // failure
```

`GET /api/health` reports database and Redis status.

## Data model

User → Location → Area → Container → Item. Items carry `currentLocationId`, `currentAreaId`, `currentContainerId`, a state, JSONB metadata (including `aiExtractedData`) and images. `item_history` is append-only; `InventoryService.createItemWithHistory()` and `moveItem()` write the item and its history entry together.

Item states: `DRAFT ACTIVE PACKED IN_TRANSIT STORED LOANED LISTED SOLD DONATED DISPOSED UNKNOWN`.

Other schema groups: moving projects and tasks, pending actions, undo operations, valuations, insurance and quotes, households and resource permissions, API keys, OAuth, integrations, trackers, deep links, search index, AI analytics, inventory templates.

## Background jobs

Queues are defined in `src/lib/queue/queues.ts`; importing `src/lib/queue/workers.ts` starts all three workers.

| Queue    | Producer                                                                | Worker                                                                  | Concurrency | Attempts |
| -------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------- | -------- |
| `vision` | `/api/items/[id]/analyze`, `/api/vision/analyze`                        | `VisionService.analyzeImage`, then writes `aiExtractedData` to the item | 5           | 3        |
| `item`   | none in `src/`                                                          | `bulk_update`, `bulk_delete`, `move_items` via `InventoryService`       | 3           | 3        |
| `photo`  | `/api/upload` with `async=true`; status at `/api/upload/status/[jobId]` | upload original, generate thumbnail with sharp                          | 3           | 5        |

All queues use exponential backoff and keep the last 100 completed / 500 failed jobs. Failures go to `logError`. `src/workers.ts` also serves `GET /health` on `HEALTH_PORT` (default 8080).

## Flows

### Image analysis

```mermaid
sequenceDiagram
    actor User
    participant API as POST /api/items/[id]/analyze
    participant Q as vision queue
    participant W as vision worker
    participant Claude as Anthropic API
    participant DB as PostgreSQL

    User->>API: Analyze item
    API->>DB: Load item (scoped to user)
    API->>API: Read each image from public/, base64-encode
    API->>Q: One job per image (first image priority 1)
    API-->>User: { message, jobIds }
    W->>Q: Take job
    W->>Claude: Vision request
    Claude-->>W: Structured item data
    W->>DB: Update item.aiExtractedData
```

The route reads image files from `public/`, so it works with the local storage provider.

### Chat

`POST /api/chat` takes `{ message, conversationHistory? }` and calls `ChatService.query()` (`src/services/chat`). The system prompt carries the user's item and location counts; Claude answers through a tool-use loop over `search_items`, `get_item_details`, `list_locations`, `list_areas`, `list_containers`, `get_items_in_location` and `get_inventory_summary`. Calls send `thinking: { type: 'between_tools' }`, so `max_tokens` covers output only. The response is `{ data: { message, toolsUsed, itemLinks, tokenUsage } }`.

### Agent-requested changes

The MCP server writes `ADD_ITEM` / `MOVE_ITEM` rows to `pending_actions` with a 24-hour expiry. The user confirms or rejects them on the `pending-actions` page (`/api/pending-actions/[id]/confirm|reject`); `PendingActionService` executes confirmed actions and records history.

## Error handling

`logError` / `logWarning` / `logCritical` (`src/lib/error-logger.ts`) produce structured entries with user, route, action and metadata. When `NEXT_PUBLIC_SENTRY_DSN` is set, `src/lib/sentry.ts` registers a reporter that forwards them to Sentry. Error boundaries: `src/app/(app)/error.tsx`, `src/app/global-error.tsx`.

## Local runtime and CI

`docker-compose.yml` runs `postgres:18-alpine` and `redis:8-alpine`, both bound to `127.0.0.1` (5432, 6379) with named volumes. Configuration comes from `.env.local` (template `.env.example`); required: `DATABASE_URL`, `REDIS_URL`, `AUTH_SECRET`, `ANTHROPIC_API_KEY`.

```bash
npm run docker:up && npm run db:push
npm run dev
npm run workers
```

When `DATABASE_URL` or `REDIS_URL` is missing or a placeholder, the DB client and Redis connection fall back to inert stand-ins so `next build` succeeds without services.

CI (`.github/workflows/ci.yml`) runs on pull requests to `main`: type-check, lint, `test:ci`, build.
