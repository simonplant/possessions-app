# Plan: W9 docs and listing

Requirement: R24, with R13 (screens), R14 (stdio), R23.

## Starting point (facts)

- README, `docs/PRODUCT.md` and `docs/WEBSITE_BRIEF.md` describe the pre-MCP product (AI capture, labels, insurance,
  sharing, pricing). `docs/ARCHITECTURE.md` and `docs/MCP_INTEGRATION.md` are current through W7.
- Every non-API page needs a session except `/auth/*`, `/oauth/consent`, `/v/*`, `/capture/*` (`src/proxy.ts`
  `publicRoutes`).
- The MCP server identifies as `{ name: 'possessions', title: 'Possessions', version: '1.0.0' }` with no icon.
  `public/icons/` holds PWA icons.
- Directory requirements (research §5): privacy policy URL, terms URL, documentation URL, support contact, icon,
  a demo account with sample data and no 2FA, 3–5 PNG screenshots of the MCP App.

## Design

### Public pages (no session; in `publicRoutes`; no app nav; linked from the sign-in page footer)

| Path       | Content                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/privacy` | What is stored (account, inventory, photos and documents, history with client names, OAuth grants, API keys hashed, link tokens hashed); what is not (conversation content, tool arguments in logs); where it goes (Anthropic for `analyze_photo` images only; Sentry error reports with tokens and query strings removed, when configured); retention (until deleted; account deletion removes rows and blobs); export; contact. |
| `/terms`   | Service as is; the user owns their data; acceptable use; agents act on the user's instruction and every change is undoable; termination by account deletion; contact.                                                                                                                                                                                                                                                             |
| `/support` | Contact (`SUPPORT_EMAIL`), links to `/docs`, export, account deletion.                                                                                                                                                                                                                                                                                                                                                            |
| `/docs`    | Connect: Claude (connector URL `<APP_URL>/api/mcp`), ChatGPT (custom connector), Claude Code (`claude mcp add --transport http`), stdio with an API key; the twenty tools by group with one line each (from the tool definitions, not hand-copied); view and capture links; undo.                                                                                                                                                 |

- Operator identity and contact come from env: `SUPPORT_EMAIL` (required in production for these pages; absent →
  the pages say "Contact the operator of this server"). No personal data in the repo.
- Pages are static server components with `metadata` titles; `/docs` renders tool names, titles and descriptions
  from `TOOLS`.

### MCP server identity

- `serverInfo` adds `websiteUrl: <APP_URL>/docs` and `icons: [{ src: <APP_URL>/icons/icon-512.png, mimeType:
'image/png', sizes: ['512x512'] }]` (2025-11-25 `Implementation`); `icon-512.png` is the name `manifest.json`
  already references, rendered with the other manifest PNGs from `icon.svg`.

### Demo account

- `npm run db:seed-demo` (`scripts/seed-demo.ts`): creates or resets `DEMO_EMAIL` with `DEMO_PASSWORD` (both
  required, from env), credentials sign-in, no 2FA; seeds a home with ~25 items across locations, areas and
  containers, photos for about half (generated images), one loan, one sold item, and a short history. Idempotent:
  rerunning resets the demo user's inventory.
- The demo account is an ordinary user: same scoping (R2).

### Listing assets

- `docs/listing/`: 4 PNG screenshots of the MCP App views (place grid, search grid, item card, item card dark) from
  the demo data, and `docs/listing/README.md` with the directory fields (name, description, URLs, tool list,
  test-account instructions referencing env names, never secrets).

### Docs

- README: what Possessions is (an inventory your assistant reads and writes), connect, self-host, develop.
- `docs/PRODUCT.md`: MCP-first product spec; cut features removed.
- `docs/WEBSITE_BRIEF.md`: marked superseded (owner rewrite pending, PLAN owner decisions).
- CLAUDE.md: `evals/` and `eval:agent` in Layout and Commands.

## Files

- `src/app/(public)/{privacy,terms,support,docs}/page.tsx`, `src/app/(public)/layout.tsx`, `src/app/auth/signin`
  footer, `src/proxy.ts`, `src/mcp/server.ts`, `scripts/seed-demo.ts`, `package.json`, `.env.example`
  (`SUPPORT_EMAIL`, `DEMO_EMAIL`, `DEMO_PASSWORD`), README, `docs/PRODUCT.md`, `docs/WEBSITE_BRIEF.md`,
  `docs/listing/*`, CLAUDE.md.

## Tests that prove R24

| Test                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anonymous GET of `/privacy`, `/terms`, `/support`, `/docs` → 200 with the page title and no app nav; sign-in page links to all four.                                                                                                                                                     |
| `SUPPORT_EMAIL` set → `/support`, `/privacy` and `/terms` show it as a `mailto:` link; unset → the operator sentence, no `mailto:`.                                                                                                                                                      |
| `/docs` lists every tool from `tools/list` by name and title, and the connector URL `<APP_URL>/api/mcp`.                                                                                                                                                                                 |
| `initialize` → `serverInfo.icons[0].src` is `<APP_URL>/icons/…png` and serves 200 `image/png`; `serverInfo.websiteUrl` is `<APP_URL>/docs`.                                                                                                                                              |
| `db:seed-demo` against the test DB: demo user signs in with the password; `inventory_summary` reports ≥ 20 items, ≥ 10 photos, one LOANED, one SOLD; rerun leaves the same counts (idempotent); another user's data untouched; missing `DEMO_PASSWORD` → non-zero exit, nothing written. |

## Risks

- Legal text is a factual description of what the code does, not legal advice; the operator reviews it before a
  public listing.
- Directory submission needs the hosted URL (W10) and the operator's accounts; it is listed in PLAN as pending.

## Rejected options

- Hard-coding an operator email: personal data in a public repo.
- Markdown docs served from GitHub as the documentation URL: the directories expect the server's own domain.
