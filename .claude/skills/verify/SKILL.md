---
name: verify
description: Runs every gate on the current change and reports pass or fail with the evidence. Use after editing code and before reporting any task done, committing, or opening a PR.
allowed-tools: Bash(npm run type-check), Bash(npm run lint), Bash(npm test*), Bash(npm run test:*), Bash(scripts/check-tests.sh*), Bash(git diff*), Bash(git status*)
---

Run in order and stop at the first failure:

1. `npm run type-check`: no errors.
2. `npm run lint`: 0 errors.
3. `npm test`: every suite passes.
4. `npm run docker:up && npm run test:e2e`: every acceptance test passes.
5. `scripts/check-tests.sh`: "tests not weakened".
6. `git diff origin/main...HEAD --stat` and read the diff: no change outside the plan, no new hard-coded URL, key
   or `localhost`, no new package the plan does not name.

Report a table: gate, command, result, the last summary line of its output. A failing gate is fixed in the
code, never in the test. If a test looks wrong, add a row to KNOWN_BUGS.md and say so.
