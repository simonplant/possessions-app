# Testing — this repo

Rules: `docs/SDLC.md` → Testing standard. This file holds only the stack.

| Need                                                                    | Tool / command                                                                                             |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Behavior tables                                                         | `docs/CONTRACT.md` R numbers; the change's `intent/<topic>/plan*.md`                                       |
| Unit tests (`tests/unit`)                                               | Jest: `npm test`                                                                                           |
| Domain and property tests (`tests/acceptance/domain`, `tests/property`) | Jest + `fast-check` against `possessions_test`: `npm run test:db`                                          |
| Acceptance and golden tests (`tests/acceptance`, `tests/golden`)        | `npm run docker:up && npm run test:e2e`: builds, migrates `possessions_test`, starts `next start` on :3100 |
| Known bugs                                                              | `npm run test:known-bugs`                                                                                  |
| Mutation                                                                | Stryker: `npm run test:mutation -- --mutate <file>`                                                        |
| Test-weakening check                                                    | `scripts/check-tests.sh [base]`                                                                            |

Fakes and guards in `tests/support/`:

- **Claude API**: `fake-anthropic.ts`, a local server at `ANTHROPIC_BASE_URL`. Tests queue replies and read the recorded requests; an unplanned call returns 500.
- **Database**: `test-db.ts` refuses any database whose name does not end in `_test` and rebuilds it from migrations.
- **Clock**: domain code reads `now()` from `src/lib/clock.ts`; `CLOCK_START` pins its start.
- **Storage**: the server writes uploads to a fresh temp dir, never `public/uploads`.
- **Sessions**: `client.ts` signs up and signs in through the real Auth.js routes.

Tests under `src/**/__tests__/` mock the database; they go through the SDLC existing-codebase audit (`TEST_AUDIT.md`) before any rewrite.
