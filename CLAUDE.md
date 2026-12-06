# CLAUDE.md

Possessions: hosted multi-user inventory that AI assistants read and write over MCP; the web app views and corrects.
Next.js App Router · Postgres/Drizzle · Claude vision. Requirements R1… in `docs/CONTRACT.md`; mandate and status in
`docs/PLAN.md`. No deployment target.

## Process

`docs/SDLC.md` governs: size the change first; large changes run its lifecycle, artifacts in `intent/<topic>/`.

- Only a `TEST_AUTHOR=1 claude` session writes `tests/` (hook). CI rejects `tests/` changes unless the branch ends
  `-tests` or the PR has label `tests-change-approved`. Claude lands its own PRs: after verifier and cold review, label
  if `tests/` changed (`gh api -X POST repos/simonplant/possessions-app/issues/<n>/labels -f 'labels[]=tests-change-approved'`;
  gh 2.46 `pr edit` fails), wait for CI green, `gh pr merge <n> --admin --merge`.
- A correct failing test: move it unedited to `tests/known_bugs/`, add a `KNOWN_BUGS.md` row, report it.
- Work in this one checkout; no worktree folders. Delete merged branches.
- Branches `feat/` `fix/` `chore/`; conventional commits. Before a PR: `verifier`, then `/code-review` + `reviewer`.

## Commands

```bash
npm run docker:up && npm run db:migrate   # Postgres on 127.0.0.1 (container possessions-db)
npm run dev                               # :3000; GET /api/health → database "healthy"
npm run db:generate                       # schema change → src/db/migrations; review the SQL
npm run test:mutation -- --mutate <glob>  # Stryker; only equivalent mutants survive
npm run mcp:server                        # stdio MCP, POSSESSIONS_API_KEY; HTTP is /api/mcp
npm run eval:agent -- --model <id> --trials 3   # after build: Claude drives /api/mcp on possessions_test; results evals/results/
npm run db:seed-demo                      # DEMO_EMAIL/DEMO_PASSWORD: deletes and reseeds the demo account
```

`.env.local` from `.env.example`: `DATABASE_URL`, `AUTH_SECRET` (≥32 chars), `ANTHROPIC_API_KEY`.
`NEXT_PUBLIC_APP_URL` is the OAuth issuer and MCP resource origin; behind a tunnel set it and `AUTH_URL` to the public
origin before `next build`.

## Layout

| Path             | Contents                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `src/domain/`    | Inventory reads, search, writes; every write is one undoable change                            |
| `src/mcp/`       | MCP tools over `@/domain` with an agent actor; `/api/mcp`, `stdio.ts`, principal               |
| `src/services/`  | OAuth server, API keys, vision, export, account deletion                                       |
| `src/app/`       | `(app)/` pages, `(public)/` docs and policies, `api/` routes, `.well-known/` + `oauth/consent` |
| `src/db/schema/` | Drizzle schema                                                                                 |
| `evals/`         | Agent evals (real tasks, state-graded); results in `docs/EVALS.md`                             |
| `deploy/`        | Production stack: compose (Postgres, migrate, app, Caddy TLS); `deploy/README.md`              |
| `tests/`         | `acceptance` (e2e + `*-inproc`), `property`, `golden`, `known_bugs`; fakes `support/`          |

User → Location → Area → Container → Item. Soft deletes (`deletedAt`). Item states `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`.

## Conventions

- Inventory writes only through `@/domain` with an actor (`webActor(userId)` in routes); time from `now()` (`src/lib/clock.ts`).
- Routes: `withAuth` (`src/lib/api/middleware.ts`: session, foreign `Origin` on writes → 403); missing or foreign →
  404; thrown `DomainError` → 400/404/409 `{ error, code, field? }`. Success `{ data }` / `{ data, meta }`.
- Screens: server components over `@/domain` via `src/lib/screen.ts` (`found()` → 404); mutations are client
  components calling the JSON routes, then `router.refresh()`.
- Errors via `logError` / `logWarning` / `logCritical` (`@/lib/error-logger`), never `console.error`. Never log a secret (R23).
- Services via `ServiceFactory.getInstance()`. Claude model IDs only in `src/lib/ai-models.ts`. UI: shadcn/ui, Lucide.
- No compatibility shims unless asked.

## Gotchas

- Next.js here postdates training: read `node_modules/next/dist/docs/` first. `next dev` rewrites `AGENTS.md`; commit it.
- Stryker runs `jest.db.config.mjs` only: code reached solely by e2e shows NoCoverage. In-process suites load routes via
  `jest.requireActual('<literal path>')`, so route paths are fixed. Full rerun: delete `reports/mutation/stryker-incremental.json`.
- `test:e2e` builds first; `test:e2e:run` and `test:known-bugs` reuse the existing `.next`.
- Invalid `DATABASE_URL` → a dummy build URL and failing queries; `next build` without full env needs `SKIP_ENV_VALIDATION=true`.
- `psql` in the container: `-U "$(docker exec possessions-db printenv POSTGRES_USER)"`, not `postgres`.
- Claude calls send `thinking: { type: 'between_tools' }`, so `max_tokens` covers output only.

## Verifying your work

- One file: `npx jest <file>` (healthy: "Tests: N passed"); in-process/db: `npx jest -c jest.db.config.mjs <path>`
- Unit: `npm test`; db + property: `npm run test:db`; real path: `npm run test:e2e` (all pass; never skip or delete)
- `npm run type-check && npm run lint` (0 errors); `scripts/check-tests.sh` ("tests not weakened")

Run before reporting done and paste the output, or use the `verify` skill. The Stop hook blocks a red type-check or unit suite.
