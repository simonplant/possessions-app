# Known bugs

Correct tests that fail. Each test lives, unedited, in `tests/known_bugs/`; `npm run test:known-bugs` runs them
and CI reports them without blocking. The owner rules on each row.

| Test | Expected | Actual | Code (file:line) | R   |
| ---- | -------- | ------ | ---------------- | --- |
| `origin-loopback-inproc` › Origin equal to the addressed origin | PATCH addressed to `http://127.0.0.1:3999` with that Origin → 200 | 403 FORBIDDEN: NextURL rewrites `127.0.0.1` to `localhost`, so `nextUrl.origin` never equals a loopback Origin; LAN and tunnel hosts pass | `src/lib/api/middleware.ts:62` (from the stack) | R13 |
