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
npm run mcp:server                        # MCP over stdio, POSSESSIONS_API_KEY; HTTP is /api/mcp (docs/MCP_INTEGRATION.md)
```

`.env.local` from `.env.example`. Required: `DATABASE_URL`, `AUTH_SECRET` (≥32 chars), `ANTHROPIC_API_KEY`.

## Layout

| Path                   | Contents                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/app/(app)/`       | UI pages                                                                                                          |
| `src/app/api/`         | API routes                                                                                                        |
| `src/domain/`          | Inventory reads, search and writes; every write is one change in `changes`, undoable                              |
| `src/services/`        | Vision, categorization, export, accounts, via `ServiceFactory.getInstance()`                                      |
| `src/db/schema/`       | Drizzle schema                                                                                                    |
| `src/lib/ai-models.ts` | Claude model IDs; the only place model strings live                                                               |
| `src/mcp/`             | MCP tools over `@/domain` with an agent actor; served by `/api/mcp` and `src/mcp/stdio.ts`                        |
| `src/services/oauth/`  | OAuth server for remote connectors; routes in `src/app/.well-known`, `src/app/api/oauth`, `src/app/oauth/consent` |
| `src/lib/test-utils/`  | Test UUIDs, request factories, Claude/session/service mocks                                                       |
| `backlog/`             | `backlog.json` features, `bugs.json`, `DEFINITIONS.md`                                                            |

Data hierarchy: User → Location → Area → Container → Item; deletes are soft (`deletedAt`); `changes` + `change_rows` record every write.
Item states: `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`.

## Conventions

- **API handlers**: `withAuth(handler)`; `withAuthAndRateLimit(config, handler)` applies the in-memory rate limiter (`src/lib/rate-limit.ts`) before auth. `verifyOwnership()` returns 404 for missing or unauthorized. `withAuth` maps a thrown `DomainError` to 400/404/409 `{ error, code, field? }`.
- **Responses**: `{ data }`, `{ data, meta }`, `{ success: true }`; errors `{ error, code? }`.
- **Inventory writes**: only through `@/domain` with an actor (`webActor(userId)` in routes); never write inventory tables directly. Domain time comes from `now()` in `src/lib/clock.ts`.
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
