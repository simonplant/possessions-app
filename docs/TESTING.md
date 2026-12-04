# Testing Standard for Agent-Built Software

This standard applies to any language, framework, or domain. Its goal is tests that would catch a wrong implementation, written in a form a human can review. A suite that passes while the software is wrong is worse than no suite, because it creates false confidence.

## Why agent-written tests fail

When the same agent writes the code and the tests, the tests tend to fail in predictable ways. Every rule below exists to block one of these.

1. **Mirroring.** Tests assert what the code does instead of what it should do. They pass and prove nothing.
2. **Happy-path bias.** Error paths, boundaries, and invalid inputs go untested. Exceptions get swallowed.
3. **Over-mocking.** Mocks encode the implementation's own assumptions. Tests verify that a call happened instead of verifying the outcome.
4. **Blessed regressions.** When behavior changes, tests get edited to match instead of flagging the change.
5. **Gate weakening.** Skipped tests, expected-failure markers, linter and type-checker suppressions, coverage exclusions, loosened tolerances, tautological assertions, catch-all exception handlers.
6. **Green but wrong.** Real defects appear in live output while every test passes.
7. **No independent oracle.** Nothing checks behavior except tests derived from the same source as the code.
8. **No behavioral net.** Refactors break subtle contracts because nothing pins end-to-end behavior.
9. **Hidden nondeterminism.** Wall-clock reads, unseeded randomness, execution-order dependence, and data reads that can see the future relative to the simulated current time.
10. **Volume.** More test code than a human can review, so nobody reviews it.

## Principles

**The specification is the oracle.** Expected behavior comes from requirements, docs, and human-approved tables. It never comes from reading the implementation. Where intent is inferred from code, mark it and get confirmation.

**Test behavior through public interfaces.** Assert returned values, outputs, persisted state, or emitted events. Do not assert private internals or mock call counts, unless the call itself is the behavior (charging a card, sending a message to an external system, publishing an event).

**Mock only true boundaries.** Network, external services, filesystem, clock, randomness. Prefer simple fakes to mocks. Never mock the unit under test or its in-repo collaborators.

**Examples are data.** Express example-based tests as tables (table-driven tests, parameterized cases, or CSV/JSON fixture files) of inputs and expected outputs. A reviewer should be able to read the table without reading test code.

**Failure modes are first-class.** Every public function or endpoint gets tests for invalid input, missing data, boundary values, partial state, and dependency failure. Failures must fail closed: reject, raise, or return an explicit error. Never silently continue with a default.

**Invariants are properties.** Rules that must hold for all inputs become property-based tests using the language's property-testing library. Typical shapes:

- Round-trip: decode(encode(x)) == x
- Idempotence: applying an operation twice equals applying it once
- Conservation: totals before and after a transformation match
- Monotonicity: a value only moves in its permitted direction
- Reconciliation: state rebuilt from an event log equals live state
- Causality: no read of data timestamped after the simulated now

**Deterministic pipelines get golden tests.** Recorded input produces an expected output file, compared exactly. An agent never creates or regenerates a golden file. Propose the cases; a human creates and approves the files.

**Control nondeterminism.** Inject time, seed randomness, and isolate tests from each other. No test may depend on the wall clock, network availability, test ordering, or data that would not exist at the simulated time.

**Small and reviewable.** Prefer tables over code, delete tests that assert nothing, and keep each change reviewable by a human in about 20 minutes.

## Prohibited

- Skip or disable markers, expected-failure markers
- Linter, type-checker, or coverage suppressions in test or production code
- Loosening a tolerance or comparison to make a test pass
- Assertions that cannot fail (assert true, asserting a mock returns what it was told to return)
- Catch-all exception handling in tests or in the code paths they cover
- Editing an existing expectation to match new behavior without explicit human approval

## Workflow for new code

### 1. Specify behavior, then stop

Before writing implementation, write `TEST_PLAN.md` containing, per module or component:

1. The behaviors that matter, as a table of inputs and expected outputs, including edge and failure cases. Mark every row where intent is inferred rather than taken from requirements or docs.
2. Proposed invariants for property tests, one line each.
3. Proposed golden-output cases for any deterministic pipeline.
4. The boundaries that will be faked, and the interface each fake implements.

Stop and wait for human approval. Do not write tests or implementation before the plan is approved.

### 2. Write acceptance tests from the approved plan

Implement the approved tables as tests before or independently of the implementation. Where possible, have a separate agent write these tests from the plan alone, without seeing the implementation. This is the independent oracle.

### 3. Implement

Write code until the acceptance tests pass. Design for testability: inject clock, randomness, and external dependencies through interfaces so they can be faked without patching internals.

### 4. Add property and failure-mode tests

Implement the approved invariants and the full set of failure cases for every public interface.

### 5. Measure with mutation testing

Run the language's mutation-testing tool on each module. Report the score and list surviving mutants. Add tests until the only survivors are equivalent mutants, and explain why each remaining one is equivalent. If no mutation tool is available for the stack, say so.

### 6. Commit per module

Commit one module at a time. The message states tests added, deleted, and rewritten, plus the mutation score.

## When a correct test fails

A test written from an approved expectation that fails on current code means either the code has a bug or the expectation is wrong. The agent does not decide which.

1. Do not edit the test to match the code. Do not edit production code to make it pass unless the task is explicitly to fix it.
2. Record it in `KNOWN_BUGS.md`: test name, expected vs actual, file and line.
3. Move it, unedited, to `tests/known_bugs/`, which the default suite excludes, and report it. A human decides.

## Layout

Use the project's conventional test root with these divisions, or the stack's closest equivalent:

- `acceptance/`: behavior tables approved by a human
- `property/`: invariant tests
- `golden/`: recorded input and approved expected output
- `unit/`: focused tests for individual functions
- `known_bugs/`: correct tests that fail, awaiting a ruling

## When to stop and ask

Stop instead of guessing when:

- Intended behavior is ambiguous or undocumented
- A correct test would require changing production code
- A boundary cannot be faked without refactoring
- A module has no clear public interface
- An approved expectation conflicts with another approved expectation

## Applying this to an existing codebase

Replace step 1 with a read-only audit, written to `TEST_AUDIT.md`, then stop for approval:

1. Inventory every test, classified keep, rewrite, or delete, with the failure mode from the list above that justifies it.
2. Per module: behavior tables, invariants, and golden cases as in step 1, marking inferred rows.
3. Suspected bugs: current behavior that looks wrong, with evidence.
4. Baseline: suite pass/fail counts and mutation score per module.

After approval, rewrite one module at a time following steps 4 through 6, without modifying production code. Finish by updating `TEST_AUDIT.md` with tests added, deleted, and rewritten; mutation scores before and after; the contents of `KNOWN_BUGS.md`; behavior still unpinned; and golden cases awaiting human creation.

## This repo

| Need                                                                    | Tool / command                                                                                             |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Behavior tables                                                         | `docs/CONTRACT.md` R numbers; the change's `intent/<topic>/plan*.md` stands in for `TEST_PLAN.md`          |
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

Tests under `src/**/__tests__/` predate this standard and mock the database; W2 replaces them module by module.
