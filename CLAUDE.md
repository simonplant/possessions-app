# CLAUDE.md

Possessions: personal inventory app. AI photo capture, search, multi-location tracking.

## Stack

Next.js 16 (App Router), React 19, TypeScript 6, Node 26 · PostgreSQL 18 + Drizzle · Anthropic Claude (vision) · Tailwind 4 + shadcn/ui · Sentry.

No deployment target. CI (`.github/workflows/ci.yml`) runs type-check, lint, tests and build on PRs to `main`.

## Commands

```bash
npm run docker:up && npm run db:migrate   # Postgres on 127.0.0.1, migrations in src/db/migrations applied
npm run dev                               # localhost:3000; GET /api/health → database "healthy"
npm run db:studio                         # DB viewer, localhost:4983
npm run type-check && npm run lint && npm test && npm run build
npm run mcp:server                        # MCP server (docs/MCP_INTEGRATION.md)
```

`.env.local` from `.env.example`. Required: `DATABASE_URL`, `AUTH_SECRET` (≥32 chars), `ANTHROPIC_API_KEY`.

## Layout

| Path                   | Contents                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/app/(app)/`       | UI pages                                                                                               |
| `src/app/api/`         | API routes                                                                                             |
| `src/services/`        | Business logic, one dir per service, via `ServiceFactory.getInstance()` (`src/lib/service-factory.ts`) |
| `src/db/schema/`       | Drizzle schema                                                                                         |
| `src/lib/ai-models.ts` | Claude model IDs; the only place model strings live                                                    |
| `src/mcp/`             | MCP server                                                                                             |
| `src/lib/test-utils/`  | Test UUIDs, request factories, Claude/session/service mocks                                            |
| `backlog/`             | `backlog.json` features, `bugs.json`, `DEFINITIONS.md`                                                 |

Data hierarchy: User → Location → Area → Container → Item; `item_history` is append-only.
Item states: `DRAFT ACTIVE PACKED IN_TRANSIT STORED LOANED LISTED SOLD DONATED DISPOSED UNKNOWN`.

## Conventions

- **API handlers**: `withAuth(handler)`; `withAuthAndRateLimit(config, handler)` applies the in-memory rate limiter (`src/lib/rate-limit.ts`) before auth. `verifyOwnership()` returns 404 for missing or unauthorized; `verifyOwnershipExplicit()` returns 404/403.
- **Responses**: `{ data }`, `{ data, meta }`, `{ success: true }`; errors `{ error, code? }`.
- **Inventory writes**: `inventoryService.createItemWithHistory({ itemData, actorId, evidencePhotoUrl })` and `moveItem({ itemId, toLocationId, toAreaId, actorId, evidencePhotoUrl })` so history is recorded.
- **Errors**: `logError` / `logWarning` / `logCritical` from `@/lib/error-logger`; no bare `console.error`.
- **UI**: shadcn/ui in `src/components/ui/`; theme tokens (`bg-background`, `text-muted-foreground`); Lucide icons.
- **Git**: branches `feat/` `fix/` `chore/`; conventional commit prefixes.
- No backwards-compatibility layers or legacy shims unless asked.

## Verifying your work

- One file: `npx jest path/to/file.test.ts` (healthy: "Tests: N passed")
- Unit suite: `npm test` (all pass; never skip, `.only` or delete a failing test)
- Real path: `npm run docker:up && npm run test:e2e` (builds, then runs `tests/acceptance` against `next start` + `possessions_test` + the fake Claude API)
- Types and lint: `npm run type-check && npm run lint` (0 errors)
- `scripts/check-tests.sh` ("tests not weakened")

Run them before reporting a task done and paste the output, or use the `verify` skill. If a test fails, fix the code, not the test; a test you believe is wrong goes in KNOWN_BUGS.md. Only a session started as `TEST_AUTHOR=1 claude` may write `tests/`. Standard: `docs/TESTING.md`. Process: `docs/NEW-REPO-PLAYBOOK.md`.

## Gotchas

- `src/db/client.ts` returns a no-op mock when `DATABASE_URL` is unset (build time); queries silently do nothing.
- `next build` needs `SKIP_ENV_VALIDATION=true` without a full env.
- DB client uses `prepare: false` (PgBouncer transaction pooling).
- Claude calls send `thinking: { type: 'between_tools' }` so `max_tokens` covers output only.
- `next dev` regenerates `AGENTS.md`; commit it as-is.
