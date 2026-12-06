# Known bugs

Correct tests that fail. Each test lives, unedited, in `tests/known_bugs/`; `npm run test:known-bugs` runs them
and CI reports them without blocking. The owner rules on each row.

| Test | Expected | Actual | Code (file:line) | R   |
| ---- | -------- | ------ | ---------------- | --- |
| `tests/known_bugs/origin-forwarded-list.inproc.ts` | `x-forwarded-proto: https, http` + Origin `https://tunnel.example` → 200, renamed | 500, `TypeError: Invalid URL`; item unchanged. The Origin check passes; Auth.js `auth()` builds its URL from the whole `x-forwarded-proto` value. W10: the TLS proxy sends a single value | `src/lib/api/middleware.ts:83` (caught there); Auth.js | R13 |
