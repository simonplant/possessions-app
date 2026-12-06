# Known bugs

Correct tests that fail. Each test lives, unedited, in `tests/known_bugs/`; `npm run test:known-bugs` runs them
and CI reports them without blocking. The owner rules on each row.

| Test | Expected | Actual | Code (file:line) | R   |
| ---- | -------- | ------ | ---------------- | --- |
| `origin-loopback` › PATCH addressed to 127.0.0.1 with Origin `http://localhost:<port>` | 403 FORBIDDEN, unchanged | 200, item renamed: a cross-origin write is accepted | `withAuth` Origin check, `src/lib/api/middleware.ts` (line not read) | R13 |
| `origin-loopback.inproc.ts` (run: `npx jest -c jest.db.config.mjs --testMatch '**/known_bugs/*.inproc.ts'`) › Origin equal to the addressed origin | PATCH addressed to `http://127.0.0.1:3999` with that Origin → 200 | 403 FORBIDDEN; in process `req.url` and `req.nextUrl.origin` read `http://localhost:3999`. LAN and tunnel hosts pass (`web-inproc/origin-self`) | as above | R13 |
