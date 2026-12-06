# Plan: W5 thin web app

Requirements: R13, with R2 (ownership), R3 (web writes are `actorType: user`), R4 (undo), R15 (canonical URLs stay
live) and R21 (item text is untrusted). The Capture screen and view-link revocation need R16–R17 and ship in W6.

## Starting point (facts)

- Pages: dashboard `/`, `items`, `items/new`, `items/[id]`, `items/[id]/edit`, `locations`, `locations/new`,
  `locations/[id]`, `locations/[id]/areas/[areaId]`, `locations/[id]/areas/setup`, `containers`, `containers/new`,
  `containers/[id]`, `search` (1066 lines), `settings`, `settings/api-tokens`, `settings/export`; auth `signin`,
  `signup`, `forgot-password`, `reset-password`, `error`; `oauth/consent`. Most read the DB directly.
- R15 pins `webUrl` = `/items/:id`, `/locations/:id`, `/locations/:lid/areas/:id`, `/containers/:id`
  (`src/mcp/present.ts:54-58`; `tests/acceptance/mcp/r15-web-url.test.ts` requires 200 for the owner).
- Domain reads: `listPlaces`, `getPlace`, `getItem` (with `files`), `getHistory` (all changes, cursor), `searchItems`,
  `inventorySummary`. Writes take `webActor(userId)`. `undoChange` exists.
- JSON routes ready: `changes` GET, `changes/[id]/undo` POST, `items/[id]` GET/PATCH/DELETE (PATCH accepts seven
  fields), `oauth/grants` GET, `oauth/grants/[id]` DELETE, `api-keys` CRUD, `export`, `export/estimate`,
  `auth/delete-account`, `auth/is-oauth`, `files/[id]` (`?thumbnail=1`).
- Cookie-authenticated `POST/PATCH/DELETE` under `/api` have no Origin check; only `SameSite=Lax` guards them.
- No browser automation is installed; e2e tests fetch HTML and JSON with a signed-in `Session`.

## Design

Server components render every screen from `@/domain` and services with the session's `userId`; no screen reads the
DB directly. Mutations are small client components calling the JSON routes, then `router.refresh()`. One layout, one
nav: **Inventory**, **Activity**, **Settings**, sign-out.

### Screens (R13)

| Screen               | URL                                                                                            | Content                                                                                                                                                        | Actions                                                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in              | `/auth/signin`, `/auth/signup`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/error` | unchanged                                                                                                                                                      | unchanged                                                                                                                                      |
| Consent              | `/oauth/consent`                                                                               | unchanged (W4)                                                                                                                                                 | unchanged                                                                                                                                      |
| Inventory            | `/`                                                                                            | places tree (`listPlaces`, item counts, links to place URLs); photo grid of the 60 most recent items; search box (GET `?q=`)                                   | —                                                                                                                                              |
| Inventory at a place | `/locations/:id`, `/locations/:lid/areas/:id`, `/containers/:id`                               | breadcrumb path, child places, photo grid of the place's items (`getPlace`); search scoped with `?q=`                                                          | —                                                                                                                                              |
| Search results       | `/?q=…` and place URLs with `?q=`                                                              | `searchItems` results as the photo grid with path; `Next` link from `nextCursor` (`?cursor=`)                                                                  | —                                                                                                                                              |
| Item                 | `/items/:id`                                                                                   | photos (thumbnails → full), name, category, description, value, quantity, state, path, documents (links to `/api/files/:id`), history (`getHistory({itemId})`) | edit name, category, description, value; undo per history row                                                                                  |
| Activity             | `/activity`                                                                                    | every change, newest first, 50 per page (`?cursor=`): time, summary, actor (`You` for `user`, else `clientName`), undone state                                 | undo any change not already undone                                                                                                             |
| Settings             | `/settings`                                                                                    | OAuth grants (client name, scopes, created, last used); API keys (name, prefix, scopes, created, last used, expiry); export; delete account                    | revoke grant; create key (secret shown once), revoke key; download JSON / CSV; delete account (typed `DELETE` plus password unless OAuth-only) |

Grid tile: thumbnail (`/api/files/:id?thumbnail=1`) or a category glyph, name, path. Text is rendered by React (no
`dangerouslySetInnerHTML`), so R21 holds. Empty states point to connecting an assistant (Settings).

Foreign IDs and deleted IDs on `/items/:id` and place URLs render `notFound()` (404), never another user's data (R2).
Anonymous requests to any screen redirect to `/auth/signin?callbackUrl=<path+query>` (existing proxy).

### Route changes

- `PATCH /api/items/:id` accepts exactly `name`, `category`, `description`, `value` (R13); any other key → 400
  `INVALID_INPUT` naming it.
- Every cookie-authenticated `POST|PUT|PATCH|DELETE` under `/api` with an `Origin` other than the app origin → 403
  `{ error, code: 'FORBIDDEN' }` and no change, in `withAuth`. Exempt: Auth.js (`/api/auth/[...nextauth]`), `/api/mcp`
  and the bearer/public OAuth protocol endpoints (`authorize`, `register`, `token`, `revoke`). `/api/oauth/grants/*`
  and `/api/auth/delete-account` are checked.
- `POST /api/auth/delete-account` with `{ confirmation: 'DELETE', password }` (password omitted for OAuth-only
  accounts) deletes the account and all data and ends the session.
- Screens render user text through `cleanText` (R21: bidi and control characters stripped, as MCP does), then React.
- Deleted (only deleted pages used them): `POST /api/items`, `items/bulk`, `items/:id/{move,loan,return,sold,donate,dispose}`,
  `containers`, `containers/:id`, `containers/:id/move`, `POST /api/locations`, `locations/:id`,
  `locations/:id/areas`, `areas/:id`, `vision/analyze-sync`, `categories`, `search`, `items/:id/documents` (Capture
  in W6 brings uploads back). `GET /api/locations` stays only if a kept caller needs it; otherwise deleted. Agents
  create and move through MCP.

### Deleted pages and code

Pages `items` (list), `items/new`, `items/[id]/edit`, `locations` (list), `locations/new`,
`locations/[id]/areas/setup`, `containers` (list), `containers/new`, `search`, `settings/api-tokens`,
`settings/export` → 404. Components used only by them (quick add/capture, voice, QR, labels, bulk, pickers, filters,
dashboard insights, BottomNav*, unused cards), their hooks and `lib` helpers, `UndoToastContext`,
`KeyboardShortcutsProvider` if unused, and their `src/**/__tests__`. `lib/api/state-route.ts`,
`lib/api/place-routes.ts`. `webSearch`/`webSuggestions` if nothing else calls them.

## Files

- `src/app/(app)/layout.tsx`, `src/components/Nav.tsx` (new, replaces `Navbar`, `BottomNav*`).
- `src/app/(app)/page.tsx` (Inventory), `src/components/inventory/{PlaceTree,ItemGrid,SearchBox,Pager}.tsx`.
- `src/app/(app)/locations/[id]/page.tsx`, `locations/[id]/areas/[areaId]/page.tsx`, `containers/[id]/page.tsx`
  (one shared `PlaceScreen` server component).
- `src/app/(app)/items/[id]/page.tsx`, `src/components/item/{ItemEditForm,History}.tsx`.
- `src/app/(app)/activity/page.tsx`, `src/components/UndoButton.tsx`.
- `src/app/(app)/settings/page.tsx`, `src/components/settings/{Grants,ApiKeys,Export,DeleteAccount}.tsx`.
- `src/app/api/items/[id]/route.ts`, `src/lib/api/middleware.ts` (Origin check), `src/app/api/auth/delete-account/route.ts`.
- Deletions above; `docs/ARCHITECTURE.md` web routes table.

## Order of work

1. Tests (test author) per the table below; delete or rewrite tests of deleted routes (`w2-routes` rows for items
   POST, bulk, locations POST; `harness` vision row; `r21-nul-input` items POST import). Committed failing.
2. Origin check and PATCH field set.
3. Layout and nav; Inventory and place screens; Item; Activity; Settings.
4. Delete pages, routes, components, helpers, legacy unit tests. `npm run build` lists exactly the kept routes.
5. Gates; mutation over `src/lib/api/middleware.ts` and any new non-UI module; verifier on the running app; cold
   review; PR.

## Tests that prove each R

All e2e against `next start`, data created through MCP (agent) and the web routes (user), two users.

| R                      | Test                                                                                                                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R13 screens            | Signed-in GET of `/`, a place URL of each kind, `/items/:id`, `/activity`, `/settings` → 200 and the HTML contains the expected names, paths, counts, thumbnails URLs, grant client name, key prefix. Anonymous → redirect to sign-in with `callbackUrl` keeping the query.       |
| R13 nav                | Every screen's nav links are exactly Inventory `/`, Activity `/activity`, Settings `/settings` and sign-out.                                                                                                                                                                      |
| R13 only these screens | Each deleted page URL → 404 for a signed-in user; each deleted API route → 404/405.                                                                                                                                                                                               |
| R13 search             | `/?q=` finds an item by name, category and description with its path; scoped search on a place URL excludes items elsewhere; `?cursor=` pages; a tampered cursor → error page, not 500.                                                                                           |
| R13 item edit / R3     | `PATCH` name, category, description, value → 200; history row `actorType: user`, `clientName` web; any other key (`state`, `placeId`, `quantity`, `notes`) → 400 naming it; NUL → 400; edit then item page shows new values.                                                      |
| R13 activity / R4      | Agent change and web change both listed with actor; undo via `POST /api/changes/:id/undo` restores state; the activity page shows the change undone and the undo row; undoing twice → 409; 50-per-page cursor.                                                                    |
| R13 settings           | Grants listed for the user only; revoke → that `oat_` gets 401 on `/api/mcp`. Key create returns the secret once; listed afterwards without it; revoke → 401. Export JSON and CSV contain the user's items only. Delete account → session ends, items gone, keys and grants dead. |
| R2                     | Second user's item and place IDs, and deleted ones, on every screen URL → 404; their changes absent from `/activity`; undo of their change → 404.                                                                                                                                 |
| R15                    | Existing `r15-web-url` stays green.                                                                                                                                                                                                                                               |
| R21                    | An item named `<script>alert(1)</script>` with RLO text renders escaped on grid, item and activity.                                                                                                                                                                               |
| CSRF                   | `PATCH /api/items/:id`, `POST /api/changes/:id/undo`, `DELETE /api/api-keys/:id`, `DELETE /api/oauth/grants/:id`, `POST /api/auth/delete-account` with a foreign `Origin` → 403 and no change; same-origin → success.                                                             |

## Risks

- Removing routes breaks a caller not found by search: the build and the full e2e suite catch imports; the route
  list in the build output is checked.
- Client components calling JSON routes: progressive enhancement is lost without JS; acceptable for a signed-in app.
- `getHistory` across a large inventory: cursor paging, 50 rows per page.

## As built

- `/api/[...path]` answers unknown API paths with a JSON 404; without it Next treats a deleted multipart route as
  a Server Action (409).
- `coverPhotos(userId, itemIds)` in `@/domain` batches grid thumbnails; `src/lib/screen.ts` holds the screens'
  session, 404 and cursor helpers; `placePath`/`itemPath` in `src/mcp/present.ts` serve both R15 and the screens.
- The Origin check accepts the configured app origin or the origin the client addressed (scheme + `Host`).
- A deleted account ends every session: the Auth.js `jwt` callback drops a token whose user row is gone.
- Item history includes changes to the item's files. API keys record their last use; a grant's last use is its
  newest access token.
- The item page edits from the whole description (domain limit 10 000), not the 2 000-character MCP presentation.
- `src/proxy.ts` uses the shared limiter in `src/lib/rate-limit.ts`.
- A PATCH that re-sends current values still writes a change, and a later undo of an earlier change then reports a
  conflict; the edit form sends only changed fields.

## Mutation

- `src/domain/reads.ts` 89.1 (95.2 covered), run by `jest.db.config.mjs`. Survivors: error wording; `coverPhotos`
  only reached by e2e grids; `getPlace` name sort (pre-W5); `EXISTS` select list (equivalent).
- `src/lib/api/middleware.ts` 65.5 against `tests/acceptance/web-inproc` with coverage analysis off (the default
  per-test run credits none of it). Every Origin-check decision is killed. Survivors: error-body wording and the
  status objects of helpers asserted only in e2e; `forbidden` message text; log metadata; `.trim()` after the
  forwarded-proto split (`Headers` already trims the whole value).
- `src/lib/screen.ts` 0: session, 404 and cursor glue reached only by e2e screen tests.

## Rejected options

- Server Actions: their action IDs make fetch-based e2e tests brittle; JSON routes are already tested.
- Keeping the old list pages as redirects: R13 says exactly these screens; R15 URLs are kept as screens.
- Building Capture now: it depends on capture-link tokens (R17, W6).

## Contract changes in this PR

- R13: web light edits are exactly name, category, description, value; state-changing cookie requests with a
  foreign `Origin` get 403; Capture and view-link revocation arrive with R16–R17.
