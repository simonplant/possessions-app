# Known bugs

Correct tests that fail. Each test lives, unedited, in `tests/known_bugs/`; `npm run test:known-bugs` runs them
and CI reports them without blocking. The owner rules on each row.

| Test | Expected | Actual | Code (file:line) | R   |
| ---- | -------- | ------ | ---------------- | --- |
| `tests/acceptance/web/r2-isolation.test.ts` "R2 /activity shows the intruder's changes and none of the owner's" (test defect, left in place) | none of the owner's summaries on the intruder's `/activity` | 5: both users run `seed()`, so "Created area Garage", "Created area Office", "Created container Bin 3" and "Added 1 item" ×2 are the same text in both histories; the oracle `html.includes(summary)` cannot tell them apart. The page lists only the intruder's changes (`getHistory` filters by `userId`, `src/domain/reads.ts`; the test's own `name: false` passes) | `tests/acceptance/web/r2-isolation.test.ts:89` | R2 |
