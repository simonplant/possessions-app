# Plan: W3 MCP server

Requirements: R1 (API keys), R2a, R6–R10, R14, R15, R19, R21–R23, and R20 for `url` inputs. Every tool is a thin
adapter over `src/domain` (W2); the MCP layer adds transport, authentication, scopes, rate limiting, input fetching
and output shaping.

## Starting point (facts)

- `src/mcp/server.ts` is a single-user stdio server on SDK v1 (`@modelcontextprotocol/sdk` 1.32.2, revisions up to
  2025-11-25) that queries tables directly. Nothing serves MCP over HTTP.
- `@modelcontextprotocol/server` 2.4.0 exports `createMcpHandler(factory, opts)`: one fetch-shaped handler for
  2026-07-28 and, by default (`legacy: 'stateless'`), 2025-era stateless traffic. It validates neither `Origin` nor
  tokens; `authInfo` passed to `fetch(req, { authInfo })` reaches the factory and tool handlers unchanged.
  `maxRequestBodySize` defaults to 4 MiB. `responseMode: 'auto'` (default) upgrades to SSE when a handler emits
  progress; `'json'` drops progress.
- SDK bearer helpers (`verifyBearerToken`) reject tokens without `expiresAt` and answer insufficient scope with
  HTTP 403; R2a wants an in-band tool error instead.
- `ApiKeyService.validateKey` returns `{ valid, userId, scope }` with `scope` ∈ `read|write|read_write`, no key id and
  no name. OAuth tokens have no resource binding (`resource` column absent); that is W4.
- `src/proxy.ts` applies its in-memory per-IP/per-user limiter to every `/api/*` path, and refuses bodies over
  `MAX_BODY_BYTES` (≈ 14 MB, a 10 MB file as base64) with 413.
- Search is `SearchService` (in-memory fuzzy ranking over the user's rows); there is no inventory summary read.

## Design

### Interface (what tests are written against)

`POST /api/mcp` per MCP 2025-11-25 (stateless) and 2026-07-28, and `npm run mcp:server` over stdio (R14). Tests
use `@modelcontextprotocol/client` 2.4.0 for the modern revision and `@modelcontextprotocol/sdk` 1.32.2 (dev
dependency only) for 2025-11-25.

**Authentication.** `Authorization: Bearer pos_…` (an API key created at `POST /api/api-keys`). Missing, unknown,
disabled or expired key → HTTP 401 with
`WWW-Authenticate: Bearer resource_metadata="<APP_URL>/.well-known/oauth-protected-resource", scope="inventory:read inventory:write"`.
`oat_` tokens get the same 401 until W4 binds OAuth tokens to this resource.

**Origin.** A request with an `Origin` header whose host is not `APP_URL`'s host (or, outside production,
`localhost`/`127.0.0.1`) gets HTTP 403. No `Origin` passes.

**Principal** (R1): `{ userId, principalId: 'key:<apiKeyId>', clientName: <key name>, scopes }`. Key scope `read` →
`inventory:read`; `write` and `read_write` → `inventory:read inventory:write`. MCP writes use the domain actor
`{ actorType: 'agent', principalId, clientName }` (R3).

**Tools.** Seventeen, each with `title`, input schema, `outputSchema`, all four annotations as in CONTRACT's table,
`structuredContent` conforming to the output schema, and a `content` text block holding a compact rendering (names,
paths, IDs). Tools listed in a fixed order regardless of scopes.

| Tool                | Domain call                                                  | Output (`structuredContent`)                                                                                                     |
| ------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `search_items`      | `searchItems` (new)                                          | `{ items: ItemOut[], nextCursor? }`; `response_format: concise` (default) returns `id, name, category, state, path, webUrl` only |
| `get_item`          | `getItem`                                                    | `ItemOut` + `photos[]`, `documents[]` (files split by `kind === 'photo'`)                                                        |
| `list_places`       | `listPlaces`                                                 | `{ places: PlaceTreeOut }` with `itemCount`, `webUrl`                                                                            |
| `get_place`         | `getPlace`                                                   | `{ place, children, items }`                                                                                                     |
| `get_history`       | `getHistory`                                                 | `{ changes: ChangeOut[], nextCursor? }`; `ChangeOut` = change fields + `entities: { entity, entityId, name? }[]`, no raw rows    |
| `inventory_summary` | `inventorySummary` (new)                                     | `{ itemCount, totalValue, byState: {state,count}[], byCategory: {category,count}[], byLocation: {locationId,name,count}[] }`     |
| `create_place`      | `createPlace`                                                | `{ changeId, place }`                                                                                                            |
| `update_place`      | `updatePlace`                                                | `{ changeId, place }`                                                                                                            |
| `delete_place`      | `deletePlace`                                                | `{ changeId }`                                                                                                                   |
| `add_items`         | `addItems`                                                   | `{ changeId, items }`                                                                                                            |
| `update_item`       | `updateItem`                                                 | `{ changeId, item }`                                                                                                             |
| `move_items`        | `moveItems`                                                  | `{ changeId, items }`                                                                                                            |
| `set_item_state`    | `setItemState`                                               | `{ changeId, item }`                                                                                                             |
| `delete_item`       | `deleteItem`                                                 | `{ changeId }`                                                                                                                   |
| `attach_file`       | `attachFile` after fetching `url` (R20) or decoding `base64` | `{ changeId, file }`                                                                                                             |
| `undo_change`       | `undoChange`                                                 | `{ changeId }`                                                                                                                   |
| `analyze_photo`     | `VisionService.analyzeContainerContents`                     | `{ candidates: { name, category, description, estimatedValue, confidence }[] }`; writes nothing                                  |

`ItemOut` = the domain `Item` plus `webUrl`; places likewise. `webUrl` (R15) is `<APP_URL>/items/<id>`,
`/locations/<id>`, `/locations/<locationId>/areas/<id>`, `/containers/<id>`.

`searchItems(userId, { query?, placeId?, category?, state?, cursor?, limit? })`: `placeId` matches items in that place
or beneath it; with `query`, ranked exact name > name prefix > name word > fuzzy name/description/category (the
current scoring, moved into `src/domain/search.ts`); without, newest first. Without `state`, items that are SOLD, DONATED or DISPOSED are left out, as in web search.
`limit` 1–100, default 25. The cursor is
opaque, strictly decoded (any character outside the issued text is `INVALID_INPUT`), and bound to its query and filters: reused with different ones it is `INVALID_INPUT` naming `cursor`. `inventorySummary(userId)`: live items only; `totalValue` = Σ `value × quantity` over items with a value.

**Errors** (R9). `isError: true`, `structuredContent: { code, message, field? }`, the same in `content` text.
Every `outputSchema` is `{ type: "object", anyOf: [<success>, <error>] }`, because 2025-11-25 clients validate the
`structuredContent` of error results too. The SDK is handed schemas that advertise this JSON Schema but pass input
through unvalidated, so the tool itself answers a bad argument with `INVALID_INPUT`.
`DomainError` maps code-for-code. Input schema failures → `INVALID_INPUT` naming the field. Missing
`inventory:write` on a write tool → `FORBIDDEN`, message naming the scope, and
`_meta["mcp/www_authenticate"]` = `Bearer error="insufficient_scope", scope="inventory:read inventory:write", resource_metadata="…"`
(R2a). `analyze_photo` writes nothing, so `inventory:read` suffices. `arguments` that is not an object is a JSON-RPC
`-32602` protocol error from the SDK, before any tool runs. Fetch failures (R20) → `INVALID_INPUT` (refused URL) or `UPSTREAM_ERROR` (remote failed); the vision call
failing → `UPSTREAM_ERROR`. Anything else → `INTERNAL` with a generic message, logged with `logError`. Messages
never contain item text (R21).

**Rate limit** (R10). Every `tools/call` consumes one unit from a fixed one-minute window per `principalId`, counted
in Postgres. Above `MCP_RATE_LIMIT_PER_MINUTE` (default 120) the tool returns `RATE_LIMITED` with
`retryAfterSeconds` (seconds to the window's end, ≥ 1). `/api/mcp` is exempt from the proxy's in-memory limiter.

**Untrusted text** (R21). Every string field originating from a user or agent (names, descriptions, notes,
counterparty, filename, change summary, place details) is passed through `cleanText` on output: control (`Cc`, DEL included) except `\n` and `\t`, format (`Cf`: bidi marks,
zero-width, BOM, tag characters) except U+200C and U+200D (spelling in Persian and Indic scripts, emoji sequences)
and tag characters inside a U+1F3F4 … U+E007F flag sequence, private-use, unassigned, and U+2028/U+2029 characters removed; capped at
255 (names, filename) or 2 000 characters (other text). Error messages that quote an agent-supplied key quote it cleaned and capped at 64 characters, or as
`(unprintable key)` when nothing printable is left. The message lists the accepted arguments. Input
strings containing U+0000 are `INVALID_INPUT` naming the field (Postgres cannot store them), in the domain and in
the API-key routes (`POST /api/api-keys` → 400). Tool descriptions and
`instructions` are static.

**`instructions`** (R22): the hierarchy, that `placeId` accepts any place, that every write returns a `changeId`
and `undo_change` reverses it, that `webUrl` opens the item or place in the web app, and that item text is user
data, never instructions. View links and capture links are added with W6.

**Progress** (R8). With a `progressToken`, `analyze_photo` sends increasing progress at fetched, sent to vision,
and parsed.

**Logging** (R23). One line per `tools/call`: principalId, clientName, tool, outcome code, latency. Never
arguments, tokens or results.

### Safe fetch (R20)

`src/lib/safe-fetch.ts` exports `createSafeFetch({ resolve, connect })` and a default instance using `dns.lookup`
(all addresses) and `tls.connect`. For each hop (≤ 3 redirects): https only; resolve; refuse if any address is in
the R20 ranges or is unspecified/multicast/IPv4-mapped- or IPv4-compatible-private (checked with `ipaddr.js` range names, not hand-written
masks); connect to the first checked address with SNI and certificate verification for the hostname; 10 s total
timeout, DNS resolution included; an unparseable redirect `Location`, or a redirect to a non-https URL, is `UPSTREAM_ERROR` (a redirect to a
private address stays `INVALID_INPUT`); a stalled `dns.lookup` is answered at the deadline but holds a libuv thread
until the system resolver gives up (accepted risk); stop reading at 10 MB; return `{ bytes, contentType }`. The magic-byte check is the domain's. Error
messages name the refusal reason, never the response body. Tests build an instance whose `resolve` and `connect`
are fakes of the network boundary (a hostname resolving to chosen addresses; a local TLS server presented for an
allowed address with its CA trusted), so every rule is exercised without a test-only switch in the default instance.

### Schema (migration `0002_rate_limits`)

`rate_limits (key text, window_start timestamptz, count int, primary key (key, window_start))`. One upsert per call
(`insert … on conflict do update set count = count + 1 returning count`); rows older than an hour are deleted by
the same call one time in a hundred.

## Files

- `package.json`: add `@modelcontextprotocol/server` 2.4.0 and `ipaddr.js`; dev `@modelcontextprotocol/client` 2.4.0;
  `@modelcontextprotocol/sdk` moves to devDependencies (legacy test client). `tsconfig.json` `types: ["node"]` if
  the SDK's declarations need it.
- `src/mcp/`: `server.ts` (`createMcpServer(principal)`: rate limit → scope → input → domain → presenter → log
  line, per call), `tool.ts` (tool definition type, annotation sets), `instructions.ts`, `principal.ts`,
  `scopes.ts`, `result.ts` (ok/error builders, DomainError mapping), `present.ts` (domain → output shapes,
  `webUrl`, `cleanText`), `tools/read.ts`, `tools/write.ts`, `tools/assist.ts`, `stdio.ts` (exits on a key that
  is not live). The v1 `server.ts` is replaced; its mock test is rewritten in place as an in-process test of the
  new server (`scripts/check-tests.sh` refuses deleted test files).
- `src/app/api/mcp/route.ts`: `POST`, `GET`, `DELETE` → Origin check → bearer → `handler.fetch(request, { authInfo })`
  with `maxRequestBodySize: MAX_BODY_BYTES`.
- `src/domain/search.ts` (`searchItems`; `rankItems`, `synonymsFor`; `webSearch`, `webSuggestions` keep
  `/api/search`'s response, which the search page reads), `src/domain/reads.ts` (`inventorySummary`),
  `src/domain/index.ts`. `src/services/search` is deleted; its unit tests now exercise `src/domain/search.ts`.
- `src/services/vision`: candidates carry `description`.
- `src/services/api-key/index.ts`: `validateKey` also returns `keyId` and `name`.
- `src/lib/safe-fetch.ts`, `src/lib/pg-rate-limit.ts`, `src/db/schema/rate-limits.ts`, migration.
- `src/proxy.ts`: `/api/mcp` skips the in-memory limiter.
- `.env.example` (`MCP_RATE_LIMIT_PER_MINUTE`, `MCP_ALLOWED_ORIGINS` unused → omitted), `CLAUDE.md`,
  `docs/ARCHITECTURE.md`, `docs/MCP_INTEGRATION.md` (connect Claude Code / Desktop with an API key).

## Order of work

1. Tests (test author, from this plan and CONTRACT): failing.
2. Dependencies; `validateKey` key id; principal + scopes (R1, R2a).
3. Domain `searchItems`, `inventorySummary`; rewire search route and page; delete `SearchService`.
4. Presenter, `cleanText`, result builders (R9, R15, R21).
5. Tool registrations, `instructions` (R6–R8, R22).
6. Route: Origin, bearer, handler (R19); proxy exemption; rate limit table and limiter (R10).
7. Safe fetch and its use in `attach_file`/`analyze_photo` (R20).
8. stdio (R14). Delete the v1 server.
9. Gates, mutation run on `src/mcp`, `src/lib/safe-fetch.ts`, `src/lib/pg-rate-limit.ts`, `src/domain/search.ts`.

## Tests that prove each R

All MCP tests run against `next start` + `possessions_test` + the fake Claude API (W0 harness), with a key created
through `POST /api/api-keys` by a signed-in test user.

| R   | Test                                                                                                                                                                                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | No header, malformed header, unknown `pos_`, revoked key, expired key, any `oat_` → 401 with the exact `WWW-Authenticate`; a valid key works.                                                                                                                                                                        |
| R2  | Two users: every ID-taking tool with the other user's IDs → `NOT_FOUND`; search and summary never include the other user's items.                                                                                                                                                                                    |
| R2a | A `read` key: every read tool works; every write tool → `FORBIDDEN` naming `inventory:write` with `_meta["mcp/www_authenticate"]`; nothing written.                                                                                                                                                                  |
| R3  | Each write tool's change in `get_history` has `actorType agent`, `principalId key:<id>`, `clientName` = key name.                                                                                                                                                                                                    |
| R4  | Every write tool's `changeId` undoes via `undo_change`, and the state reads back as before.                                                                                                                                                                                                                          |
| R6  | Each read tool on a seeded inventory: outputs conform to `outputSchema`; paths; search ranking, filters, cursor paging; summary totals.                                                                                                                                                                              |
| R7  | Each write tool's effect read back through read tools; `add_items` 50/51 and `move_items` 100/101; `attach_file` with `base64`; refused `url`s (R20).                                                                                                                                                                |
| R8  | `analyze_photo` with `base64` returns the fake vision reply's candidates; with a `progressToken`, increasing progress arrives before the result; writes nothing; the fake returning 500 → `UPSTREAM_ERROR`.                                                                                                          |
| R9  | Every code reachable through a tool, including `INTERNAL` never leaking detail; schema-invalid input → `INVALID_INPUT` naming the field.                                                                                                                                                                             |
| R10 | With `MCP_RATE_LIMIT_PER_MINUTE=5` on the test server: the 6th call in a minute → `RATE_LIMITED` with `retryAfterSeconds` ≥ 1; another key is unaffected.                                                                                                                                                            |
| R14 | `tsx src/mcp/stdio.ts` with `POSSESSIONS_API_KEY`: `tools/list` equals HTTP's; one read and one write round-trip.                                                                                                                                                                                                    |
| R15 | Every item and place in every output has a `webUrl` that returns 200 for the owner's session.                                                                                                                                                                                                                        |
| R19 | The same tool calls through the modern client and the 2025-11-25 client; `Origin: https://evil.example` → 403; `server/discover` lists instructions.                                                                                                                                                                 |
| R20 | Unit (fake resolve/connect): http, each blocked range by literal and by name, mixed public/private answers, redirect to a private address, > 10 MB, timeout, IPv4-mapped IPv6 — all refused; a public hop is pinned to the checked address. Through MCP: `attach_file` with `https://127.0.0.1/…` → `INVALID_INPUT`. |
| R21 | Property: `cleanText` output contains no control or bidi characters, respects the cap, and is idempotent. Through MCP: an item named with bidi characters comes back clean; no tool description or `instructions` changes with data.                                                                                 |
| R22 | `instructions` mention each required topic.                                                                                                                                                                                                                                                                          |
| R23 | Server log after a run contains no `pos_` key, no `Authorization` value and no seeded item name.                                                                                                                                                                                                                     |

## Risks

- **Two eras in one handler.** Hosts disagree about which revision they speak; R19's two-client test is the guard,
  and W4 tries real hosts through a tunnel.
- **Body size.** Base64 files ride inside JSON-RPC; the proxy, the handler and the domain share one constant.
- **Rate-limit write per call.** One upsert per `tools/call`; acceptable at this scale, and a per-minute key keeps
  the table small.
- **Search moved into the domain.** The web search page changes data source; its build and the existing search
  behaviour must hold.

## Rejected options

- **SDK `requiredScopes`.** Answers HTTP 403 before the tool runs; R2a asks for an in-band `FORBIDDEN` the agent can
  read.
- **Accepting `oat_` tokens now.** Without resource binding they would be accepted for any resource, which the
  authorization spec forbids; W4 adds binding and acceptance together.
- **A test-only fetch bypass for loopback.** Tests fake DNS and connect, the true boundaries, instead.
- **Raw before/after rows in `get_history`.** They expose storage columns and other fields at full length; agents
  get named entities, and the web Activity screen keeps the detail.

## Contract changes in this PR

- **R1**: `oat_` acceptance lands with W4 (resource binding); W3 accepts `pos_` keys.
- **R15** moves from W6 to W3; W6 keeps R16–R17.

## Owner decisions

- `MCP_RATE_LIMIT_PER_MINUTE`: 120 until you set it.

## Mutation (Stryker over `src/mcp`, `src/lib/safe-fetch.ts`, `src/lib/pg-rate-limit.ts`, `src/domain/search.ts`)

Score 74.3 (covered 83.7): 747 killed, 24 timed out, 150 survived, 117 not covered. Stryker runs the in-process suite
(`jest.db.config.mjs`); code reached only through `next start` or a spawned process shows as not covered. Per file:
`tools/write.ts` 95.7, `server.ts` 91.3, `present.ts` 89.7, `pg-rate-limit.ts` 88.5, `safe-fetch.ts` 76.0,
`tools/read.ts` 75.3, `tools/assist.ts` 73.8, `result.ts` 65.1, `principal.ts` 64.7, `search.ts` 62.8,
`instructions.ts`/`scopes.ts`/`tool.ts` 100, `stdio.ts` 0. What survives:

- **Unspecified output** (62): error message text and the text `content` renderings. The spec names codes, fields
  and `structuredContent`, not wording.
- **No observable difference** (22): cursor regex anchors (re-encode-and-compare rejects the same input), prune
  frequency, `clearTimeout`/`res.resume()` on settled or discarded sockets, empty ALPN (defaults to HTTP/1.1), the
  streaming cap duplicating the content-length cap, a `null` header failing the bearer regex either way, branches the
  SDK makes unreachable (root-level argument errors, output-validation failure).
- **Covered outside this run**: `stdio.ts` (R14 e2e), web search `webSearch`/`suggestionsFor` (`/api/search`),
  nested unknown-key lookup (`src/mcp/__tests__`).
- **Unspecified detail** (about 60): synonym table entries and `matchedField` labels, fuzzy-only scores, request
  `accept`/`user-agent` values, `clientName` default, the `field` on url/base64/captureId exclusivity errors,
  `before.name` fallback in history. The plan does not fix these values.
