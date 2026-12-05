# Known bugs

Correct tests that fail. Each test lives, unedited, in `tests/known_bugs/`; `npm run test:known-bugs` runs them
and CI reports them without blocking. The owner rules on each row.

| Test | Expected | Actual | Code (file:line) | R   |
| ---- | -------- | ------ | ---------------- | --- |
| `tests/acceptance/mcp/r9-errors.test.ts:100`, the five rows without `field` (lines 73, 88, 89, 95, 96) | Each asserts its error code | Test is wrong: a 4-element row under a 5-parameter `test.each` callback makes jest pass `done` as `field`, so the test waits for `done()` and times out at 30 s. The server returns INVALID_INPUT, NOT_FOUND, NOT_FOUND, NOT_FOUND, CONFLICT as expected | `tests/acceptance/mcp/r9-errors.test.ts:100` | R9 |
