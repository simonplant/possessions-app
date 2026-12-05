# Review instructions

## Passes

Tag each finding with its pass:

- **Bugs**: logic errors, broken edge cases, regressions.
- **Security**: cross-user access (R2), auth and scope gaps (R1, R2a, R11–R12), SSRF (R20), untrusted text reaching
  instructions (R21), secrets or personal data in logs (R23), injection.
- **Compliance**: the change matches `docs/CONTRACT.md` (cite the R) and `intent/<topic>/plan*.md`.

## Important vs Nit

Important breaks behaviour, leaks data across users, or breaches a requirement. Style and naming are nits.

## Cap the nits

At most five nits per review; summarize the rest as a count.

## Do not report

Generated files (`src/db/migrations/`, `AGENTS.md`) and anything CI already enforces (types, lint, format).
