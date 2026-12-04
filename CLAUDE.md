# CLAUDE.md

Possessions: personal inventory app. AI photo capture, conversational search, multi-location tracking, moving workflow.

## Stack

Next.js 16 (App Router), React 19, TypeScript 6, Node 26 · PostgreSQL 18 + Drizzle · Redis 8 + BullMQ · Anthropic Claude (vision + chat) · Tailwind 4 + shadcn/ui · Capacitor 9 (iOS/Android), Dexie (offline) · Stripe · Sentry.

No deployment target. CI (`.github/workflows/ci.yml`) runs type-check, lint, tests and build on PRs to `main`.

## Commands

```bash
npm run docker:up && npm run db:push   # Postgres + Redis on 127.0.0.1, schema applied
npm run dev                            # localhost:3000; GET /api/health → database + redis "healthy"
npm run workers                        # BullMQ workers (vision, item, photo queues)
npm run db:studio                      # DB viewer, localhost:4983
npm run type-check && npm run lint && npm test && npm run build
npm run mcp:server                     # MCP server (docs/MCP_INTEGRATION.md)
```

`.env.local` from `.env.example`. Required: `DATABASE_URL`, `REDIS_URL`, `AUTH_SECRET` (≥32 chars), `ANTHROPIC_API_KEY`.

## Layout

| Path                   | Contents                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/app/(app)/`       | UI pages                                                                                               |
| `src/app/api/`         | API routes; `/api/v1/*` is the public API                                                              |
| `src/services/`        | Business logic, one dir per service, via `ServiceFactory.getInstance()` (`src/lib/service-factory.ts`) |
| `src/db/schema/`       | Drizzle schema                                                                                         |
| `src/lib/queue/`       | BullMQ connection, queues, workers; entry `src/workers.ts`                                             |
| `src/lib/ai-models.ts` | Claude model IDs; the only place model strings live                                                    |
| `src/mcp/`             | MCP server                                                                                             |
| `src/lib/test-utils/`  | Test UUIDs, request factories, Claude/session/service mocks                                            |
| `backlog/`             | `backlog.json` features, `bugs.json`, `DEFINITIONS.md`                                                 |

Data hierarchy: User → Location → Area → Container → Item; `item_history` is append-only.
Item states: `DRAFT ACTIVE PACKED IN_TRANSIT STORED LOANED LISTED SOLD DONATED DISPOSED UNKNOWN`.

## Conventions

- **API handlers**: `withAuth(handler)`; `withAuthAndRateLimit(config, handler)` applies rate limiting before auth. `verifyOwnership()` returns 404 for missing or unauthorized; `verifyOwnershipExplicit()` returns 404/403.
- **Responses**: `{ data }`, `{ data, meta }`, `{ success: true }`; errors `{ error, code? }`.
- **Inventory writes**: `inventoryService.createItemWithHistory({ itemData, actorId, evidencePhotoUrl })` and `moveItem({ itemId, toLocationId, toAreaId, actorId, evidencePhotoUrl })` so history is recorded.
- **Errors**: `logError` / `logWarning` / `logCritical` from `@/lib/error-logger`; no bare `console.error`.
- **Feature flags**: `isFeatureEnabled()` from `@/lib/feature-flags`, driven by `NEXT_PUBLIC_ENABLE_HISTORY`, `NEXT_PUBLIC_ENABLE_MOVES`, `NEXT_PUBLIC_ENABLE_VIDEO`, `NEXT_PUBLIC_OFFLINE_MODE`.
- **UI**: shadcn/ui in `src/components/ui/`; theme tokens (`bg-background`, `text-muted-foreground`); Lucide icons.
- **Git**: branches `feat/` `fix/` `chore/`; conventional commit prefixes.
- No backwards-compatibility layers or legacy shims unless asked.

## Testing

Jest, `node` environment, DB mocked; no services needed. `npx jest path/to/file.test.ts` or `-t "name"`. `jest.setup.js` silences console; pass `--silent=false` to debug.

## Gotchas

- `src/db/client.ts` returns a no-op mock when `DATABASE_URL` is unset (build time); queries silently do nothing.
- `next build` needs `SKIP_ENV_VALIDATION=true` without a full env.
- DB client uses `prepare: false` (PgBouncer transaction pooling).
- Claude calls send `thinking: { type: 'between_tools' }` so `max_tokens` covers output only.
- `next dev` regenerates `AGENTS.md`; commit it as-is.
