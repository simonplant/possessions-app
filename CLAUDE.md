# CLAUDE.md

Possessions: personal inventory, MCP-first. AI photo capture, search, multi-location tracking. Next.js App Router + Postgres/Drizzle + Claude vision. No deployment target.

## Process

Follow `docs/SDLC.md`: size the change first; large changes run its lifecycle with artifacts in `intent/<topic>/` and requirements (R1…) in `docs/CONTRACT.md`. Current build mandate and status: `docs/PLAN.md`. Bootstrap section only when setting up a repo.

- `tests/` is writable only in a `TEST_AUTHOR=1 claude` session (hook). CI rejects `tests/` changes unless the branch ends `-tests` or the PR has label `tests-change-approved`.
- Branches `feat/` `fix/` `chore/` (test branches `<topic>-tests`); conventional commits. Never merge your own PR.
- Testing standard: `docs/SDLC.md`; stack: `docs/TESTING.md`. A correct test that fails is a finding: edit neither test nor code (unless that fix is the task); move it unedited to `tests/known_bugs/`, add a `KNOWN_BUGS.md` row, report it. Simon rules.

## Commands

```bash
npm run docker:up && npm run db:migrate   # Postgres on 127.0.0.1
npm run dev                               # localhost:3000; GET /api/health → database "healthy"
npm run db:generate                       # migration from schema change → src/db/migrations
npm run test:mutation -- --mutate <file>  # Stryker per module; only equivalent mutants survive
npm run mcp:server                        # MCP over stdio, POSSESSIONS_API_KEY; HTTP is /api/mcp
```

`.env.local` from `.env.example`: `DATABASE_URL`, `AUTH_SECRET` (≥32 chars), `ANTHROPIC_API_KEY`.

## Layout

| Path                   | Contents                                                                         |
| ---------------------- | -------------------------------------------------------------------------------- |
| `src/domain/`          | Inventory reads, search, writes; every write is one undoable change in `changes` |
| `src/mcp/`             | MCP tools over `@/domain` with an agent actor; `/api/mcp` and `stdio.ts`         |
| `src/services/`        | Vision, categorization, export, accounts, API keys, OAuth server                 |
| `src/app/`             | `(app)/` pages, `api/` routes, `.well-known` + `oauth/consent` for connectors    |
| `src/db/schema/`       | Drizzle schema                                                                   |
| `src/lib/ai-models.ts` | Only place Claude model IDs live                                                 |
| `tests/`               | `acceptance` `property` `golden` `known_bugs`; fakes in `support/`               |

User → Location → Area → Container → Item. Soft deletes (`deletedAt`). Item states `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`.

## Conventions

- Inventory writes only through `@/domain` with an actor (`webActor(userId)` in routes); time from `now()` in `src/lib/clock.ts`.
- Routes: `withAuth(handler)` or `withAuthAndRateLimit(config, handler)`; `verifyOwnership()` → 404 for missing or foreign; thrown `DomainError` → 400/404/409 `{ error, code, field? }`.
- Responses `{ data }`, `{ data, meta }`, `{ success: true }`; errors `{ error, code? }`.
- Errors via `logError` / `logWarning` / `logCritical` (`@/lib/error-logger`), never `console.error`.
- Services via `ServiceFactory.getInstance()`. UI: shadcn/ui, theme tokens, Lucide.
- No compatibility shims unless asked.

## Gotchas

- Next.js here postdates training data: read `node_modules/next/dist/docs/` before Next-specific code. `next dev` rewrites `AGENTS.md`; commit it as-is.
- Invalid/missing `DATABASE_URL` → `db` points at a dummy build URL; queries fail. `next build` needs `SKIP_ENV_VALIDATION=true` without full env.
- DB client uses `prepare: false` (PgBouncer).
- Claude calls send `thinking: { type: 'between_tools' }`, so `max_tokens` covers output only.

## Verifying your work

- One file: `npx jest path/to/file.test.ts` (healthy: "Tests: N passed")
- Unit: `npm test` (all pass; never skip, `.only` or delete a test)
- Real path: `npm run docker:up && npm run test:e2e` (`test:db`, build, then `tests/acceptance` against `next start` + `possessions_test` + fake Claude API)
- `npm run type-check && npm run lint` (0 errors); `scripts/check-tests.sh` ("tests not weakened")

Run before reporting done and paste the output, or use the `verify` skill. Stop hook blocks a red type-check/unit suite. Before a PR: `verifier` then `/code-review` + `reviewer` subagent.
