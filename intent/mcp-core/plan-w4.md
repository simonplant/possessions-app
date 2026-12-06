# Plan: W4 OAuth for remote connectors

Requirements: R11, R12, R1 (`oat_` tokens), with R10 (OAuth endpoints per IP), R13 (the consent screen), R20 (CIMD
fetches) and R23 (hashing, logs). Possessions is its own authorization server: issuer `<APP_URL>`, one protected
resource `<APP_URL>/api/mcp`. The OAuth logic lives in `src/services/oauth`, where Stryker reaches it; routes are
thin adapters.

## Starting point (facts)

- `src/services/oauth/index.ts` (`OAuthService`) and `src/db/schema/oauth.ts` implement a user-managed client model:
  `oauth_clients` (owned by `user_id`, `client_secret_hash`, `app_` IDs), `oauth_authorization_codes`,
  `oauth_access_tokens`, `oauth_refresh_tokens`, `oauth_consents`, `oauth_grants_log`; enums `oauth_scope`,
  `oauth_grant_type`. Routes: `/api/oauth/authorize` (GET returns consent JSON, POST returns the code in a JSON body;
  both behind `withAuth`; no redirect, no page), `/api/oauth/token` (form or JSON; `withRateLimit(RATE_LIMITS.auth)`,
  5/min/IP), `/api/oauth/revoke`, `/api/oauth/clients`, `/api/oauth/clients/[clientId]`, `/api/oauth/consents`.
  No consent UI exists.
- Against R11: no well-known documents, no registration endpoint, no CIMD. `src/proxy.ts` would redirect
  `/.well-known/*` to sign-in (not in `publicRoutes`).
- Against R12: PKCE `plain` is accepted; a challenge is optional for confidential clients and the verifier is
  skipped when none was stored; no `iss`; no `resource` anywhere (no column); redirect URIs match exactly, with no
  loopback rule; consent is remembered and reused (`hasExistingConsent`); refresh does not rotate (the same refresh
  token keeps working; the response carries no `refresh_token`), so there is no reuse detection; code exchange is
  check-then-update (two concurrent exchanges both succeed); code reuse revokes every token of the user + client;
  revoking an access token leaves its refresh token live; every validation writes usage counters.
- Tokens: `oat_`/`ort_` + 32 random bytes base64url, stored as SHA-256 hex (R23 holds). Lifetimes: access 1 h,
  refresh 30 d, code 10 min, all from `Date`, not `src/lib/clock.ts`.
- `/api/mcp` resolves only `pos_` keys (`principalFromApiKey`); every `oat_` gets 401 with the W3 challenge, whose
  `resource_metadata` is `<APP_URL>/.well-known/oauth-protected-resource` (W3 tests pin it).
- `createSafeFetch` follows ≤ 3 redirects, accepts any 2xx, caps at 10 MB, 10 s, and returns `{ bytes, contentType }`
  only. The CIMD draft (-03) requires no redirects, 200 only, about 5 KB, `Accept: application/json`, and caching by
  HTTP headers.
- `src/proxy.ts`: the sign-in redirect keeps only `pathname` in `callbackUrl` (a query string is lost);
  `/api/oauth/*` falls under the `api` limiter keyed by user, else IP. The sign-in page pushes `callbackUrl`
  unvalidated (open redirect).
- `next.config` sends one CSP on every route with `frame-ancestors 'none'`, `form-action 'self'` and
  `X-Frame-Options: DENY`. Chrome applies `form-action` to the redirect that follows a form POST, so a consent form
  posting to a route that 303s to `https://claude.ai/…` is blocked.
- `@modelcontextprotocol/server` 2.4.0 ships `oauthMetadataResponse`, `buildOAuthProtectedResourceMetadata`,
  `getOAuthProtectedResourceMetadataUrl` (path-inserted URL), `verifyBearerToken`/`requireBearerAuth`
  (`expectedResource`, 403 on scope), `checkResourceAllowed`, and the `OAuthMetadata` /
  `OAuthProtectedResourceMetadata` types. `@modelcontextprotocol/client` 2.4.0 ships the client flow (`auth`,
  `OAuthClientProvider` with `clientMetadataUrl`, `registerClient`, `refreshAuthorization`,
  `validateAuthorizationResponseIssuer`); it allows http only for loopback hosts.
- ChatGPT's CIMD (`https://chatgpt.com/oauth/client.json`) declares `token_endpoint_auth_method: private_key_jwt`
  and `token_endpoint_auth_methods_supported: ["none","private_key_jwt"]`; OpenAI documents choosing from the
  intersection with the server's methods. Claude Code's (`https://claude.ai/oauth/claude-code-client-metadata`)
  declares `none` and redirects `http://localhost/callback`, `http://127.0.0.1/callback`.
- Tests: `tests/support/fake-network.ts` (TLS server for `files.example`, `cdn.example`, fake DNS, fixed routes),
  `inproc-mcp.ts` (route handlers dispatched in process), session cookies minted with Auth.js `encode`
  (`r21-nul-input.test.ts`), `dns`/`tls` spies on the default safe-fetch (`r20-attach-url.test.ts`). Stryker runs
  `jest.db.config.mjs` (`tests/acceptance/mcp-inproc`, `tests/property`, `tests/acceptance/domain`).
- `src/services/account-deletion` lists the old OAuth tables.

## Design

### Interface (what tests are written against)

All OAuth JSON responses carry `Cache-Control: no-store`. Discovery, registration, token and revocation answer
CORS with `Access-Control-Allow-Origin: *` (no credentials) and `OPTIONS` 204. Errors are RFC 6749 JSON
`{ error, error_description }`; `error_description` never echoes a token, code or client-supplied text.

**Discovery** (R11). Public (in `publicRoutes`), not rate limited, `GET` only.

- `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource/api/mcp` (RFC 9728
  path insertion, for clients probing without a challenge) return the same document:
  `{ resource: "<APP_URL>/api/mcp", authorization_servers: ["<APP_URL>"], scopes_supported: ["inventory:read","inventory:write"], bearer_methods_supported: ["header"], resource_name: "Possessions" }`.
- `GET /.well-known/oauth-authorization-server`:
  `{ issuer: "<APP_URL>", authorization_endpoint: "<APP_URL>/api/oauth/authorize", token_endpoint: "<APP_URL>/api/oauth/token", registration_endpoint: "<APP_URL>/api/oauth/register", revocation_endpoint: "<APP_URL>/api/oauth/revoke", response_types_supported: ["code"], grant_types_supported: ["authorization_code","refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], revocation_endpoint_auth_methods_supported: ["none"], scopes_supported: ["inventory:read","inventory:write"], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true }`.
  No `offline_access` (refresh tokens are always issued). `/.well-known/openid-configuration` is 404.
- The `/api/mcp` 401 challenge is unchanged from W3.

`<APP_URL>` is `appUrl()` (no trailing slash). The canonical resource is `mcpResource()` = `<APP_URL>/api/mcp`. A
`resource` value matches when it parses as an absolute URL without fragment or query and equals the canonical one
after lowercasing scheme and host, dropping the default port and one trailing slash.

**Clients** (R12). A `client_id` starting `https://` is a CIMD URL; anything else is a DCR client ID looked up in
`oauth_clients`. Every client is public.

- **DCR**: `POST /api/oauth/register`, `Content-Type: application/json` (RFC 7591). `redirect_uris` required, 1–10,
  each absolute without fragment, `https:` or `http:` with host `127.0.0.1`/`localhost`; `client_name` optional
  (cleaned with `cleanText`, capped at 100; default: the first redirect URI's host); `token_endpoint_auth_method`
  absent or `none`; `grant_types` ⊆ `authorization_code`, `refresh_token`; `response_types` ⊆ `code`; other fields
  ignored. 201 `{ client_id: "dcr_<22>", client_id_issued_at, client_name, redirect_uris, grant_types: ["authorization_code","refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }`.
  400 `invalid_redirect_uri` or `invalid_client_metadata` (also for a non-JSON body or a secret-based method).
- **CIMD**: the URL must be `https:`, have a path other than `/`, no fragment, no userinfo, no `.`/`..` segments.
  It is fetched through `safeFetch` (R20) with `{ maxRedirects: 0, maxBytes: 5120, timeoutMs: 5000, accept: "application/json" }`;
  anything but 200, a redirect, a refused address, or > 5 KB fails. The body must be a JSON object with `client_id`
  equal to the URL (string comparison), `redirect_uris` as for DCR, no `client_secret` or
  `client_secret_expires_at`, and `grant_types` (when present) containing `authorization_code`. Its methods are
  `token_endpoint_auth_methods_supported` when present, else `[token_endpoint_auth_method]` when present, else
  `["none"]`; they must include `none` (ChatGPT's document passes; a `private_key_jwt`-only document fails).
  `client_name` is cleaned and capped at 100; default: the client ID's host. `logo_uri` is never fetched or shown.
- **CIMD cache**: the validated document is stored in `oauth_clients` (`kind: cimd`) with `metadata_expires_at` =
  now + `Cache-Control: max-age` clamped to 300 s – 86 400 s (300 s when absent; `no-store` → now, so the next
  authorization refetches). An authorization request refetches when `metadata_expires_at` has passed; failures and
  invalid documents are never stored. The token and revocation endpoints never fetch.

**Authorization** `GET /api/oauth/authorize` (no session needed). Query parameters: `response_type`, `client_id`,
`redirect_uri`, `code_challenge`, `code_challenge_method`, `resource`, optional `scope`, `state`; any repeated
parameter is `invalid_request`.

1. Unknown or invalid `client_id` (including any CIMD failure), missing `redirect_uri`, or a `redirect_uri` that
   matches no registered URI → 400 HTML error page naming the problem; never a redirect.
2. Redirect matching: exact string equality, except that a request URI and a registered URI whose host is
   `127.0.0.1` or `localhost` (the same host on both sides) match ignoring the port.
3. Every later failure redirects to `redirect_uri` with `error`, `state` (when sent) and `iss=<APP_URL>`:
   `response_type` ≠ `code` → `unsupported_response_type`; `code_challenge` missing or not 43 base64url characters,
   or `code_challenge_method` ≠ `S256` (missing included) → `invalid_request`; `resource` missing or not canonical
   → `invalid_target`; `scope` (space-separated; absent = both) whose known values are empty → `invalid_scope`
   (unknown values, `offline_access` included, are ignored).
4. Success stores an authorization request (10 min) and answers 302 to `/oauth/consent?request=<handle>` with
   `Set-Cookie: __Host-possessions-oauth=<csrf>; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600`. Handle and
   csrf are 32 random bytes base64url, stored hashed. A newer flow in the same browser replaces the cookie, so only
   the newest pending request in that browser can be approved.

**Consent page** `/oauth/consent?request=<handle>` (R12, R13). Signed out → the proxy redirects to
`/auth/signin?callbackUrl=<path + query>`; the sign-in page accepts only a `callbackUrl` starting with one `/`.
Unknown, expired or consumed request → error page. Otherwise it shows:

- "_client name_ wants to access your inventory", the signed-in email, and the client's provenance: for CIMD
  "identity published by _client_id host_", for DCR "self-registered; Possessions has not verified this name";
- the redirect hostname (`redirect_uri` host, with port for loopback); when that host is `127.0.0.1`/`localhost`, a
  warning that the access goes to a program on the user's own computer and any local program can claim that address;
- scopes: `inventory:read` (always granted), `inventory:write` (checkbox, ticked when requested);
- a form `POST /api/oauth/authorize/decision` (form-urlencoded) with hidden `request` and `csrf` (the cookie's value,
  read server-side), buttons `decision=approve|deny`.

Headers: `Content-Security-Policy` = the app CSP with `form-action 'self' <redirect_uri origin>` (the proxy hashes
`request`, reads the row's `redirect_uri` and sets the header; the global CSP in `next.config` excludes
`/oauth/consent`; an unknown request gets the global CSP), `frame-ancestors 'none'`, `X-Frame-Options: DENY`,
`Cache-Control: no-store`, `Referrer-Policy: no-referrer`.

**Decision** `POST /api/oauth/authorize/decision`. Requires a session (else 401 page). Refused with a 400 HTML page
and nothing issued when: `Origin` is present and not `<APP_URL>`'s origin; the `csrf` field differs from the
`__Host-possessions-oauth` cookie or its hash differs from the request's; the request is unknown, expired or
already consumed. The request is consumed atomically (`update … where consumed_at is null … returning`), so a
replay fails: this is R12's single-use `state`. The cookie is cleared.

- `deny` → 303 `<redirect_uri>?error=access_denied&state=…&iss=<APP_URL>`.
- `approve` → a grant (user = session user; scopes = read, plus write when ticked and requested; resource; client
  name snapshot) and a code (5 min) → 303 `<redirect_uri>?code=oac_<43>&state=…&iss=<APP_URL>`.

**Token** `POST /api/oauth/token`, `application/x-www-form-urlencoded` only (else `invalid_request`); repeated
parameters → `invalid_request`; `client_id` required (unknown → 401 `invalid_client`). No outbound calls, so it
answers within 10 s.

- `grant_type=authorization_code`: `code`, `code_verifier` (43–128 of `[A-Za-z0-9-._~]`), optional `redirect_uri`
  (equal to the authorization's when sent), optional `resource` (canonical when sent, else `invalid_target`). In one
  transaction the code row is locked; unknown, expired, other client, redirect mismatch or
  `BASE64URL(SHA256(verifier)) ≠ challenge` → `invalid_grant`; an already used code → `invalid_grant` and the grant
  is revoked (`code_reuse`).
- `grant_type=refresh_token`: `refresh_token`, optional `scope` (ignored: tokens always carry the grant's scopes),
  optional `resource` as above. The refresh row is locked; unknown, expired, other client, or revoked grant →
  `invalid_grant`; already rotated → `invalid_grant` and the grant is revoked (`refresh_reuse`); otherwise it is
  marked rotated and a new pair is issued.
- Other `grant_type` → `unsupported_grant_type`.
- 200 `{ access_token: "oat_<43>", token_type: "Bearer", expires_in: 3600, refresh_token: "ort_<43>", scope }`.

R12's "`resource` is required" applies to the authorization request, which binds the grant; a token request may
omit it and gets tokens for the bound resource (RFC 8707 §2.2), and one naming any other resource is refused.

**Revocation** `POST /api/oauth/revoke` (RFC 7009), form: `token`, optional `token_type_hint` (ignored), optional
`client_id`. An `oat_` or `ort_` token revokes its whole grant (`revoke_endpoint`): every access and refresh token
of it stops working. `client_id` present and not the grant's client → 400 `invalid_request`, nothing revoked.
Unknown tokens, `pos_` keys and anything else → 200, nothing changed.

**Grants for the web** (R13's Connections, consumed by W5; session required): `GET /api/oauth/grants` →
`{ data: [{ id, clientId, clientName, clientKind, scopes, createdAt }] }` (unrevoked grants that issued tokens);
`DELETE /api/oauth/grants/[id]` → `{ success: true }`, another user's or unknown → 404.

**Lifetimes and formats** (technical decisions): authorization request 10 min; code 5 min, single use; access token
1 h; refresh token 30 days from issue, rotated on every use (a connection idle 30 days re-consents); no absolute
grant lifetime (revocable). Prefixes `oat_` (access), `ort_` (refresh), `oac_` (code), `dcr_` (DCR client ID).
Every secret is 32 random bytes base64url and stored only as SHA-256 hex (R23). Expiries use `now()` from
`src/lib/clock.ts` (the system clock in tests: no suite sets `CLOCK_START`, so row edits are relative to it).

**Principal** (R1). `/api/mcp` resolves `pos_` as in W3 and `oat_` through `principalFromAccessToken`: one query
joins the token hash to its grant; the token must be unexpired, the grant unrevoked, and `grant.resource` equal to
`mcpResource()`. Principal: `{ userId: grant.user_id, principalId: "grant:<grantId>", clientName: grant.client_name, scopes: grant.scopes }`
(keyed on the grant, so the R10 bucket and the history actor survive rotation). Any failure is the W3 401 with
the same challenge; the body says `a valid bearer token is required`. Write scope without read never exists: read
is always granted.

**Rate limits** (R10). `src/proxy.ts` keys `/api/oauth/*` by IP with a new `oauth` config,
`RATE_LIMIT_OAUTH_LIMIT` (default 60) per `RATE_LIMIT_OAUTH_WINDOW` (60 s); over it, 429 with `Retry-After`. The
routes' own `withRateLimit(RATE_LIMITS.auth)` goes. Claude's traffic comes from one `/21`, so this value is the one
to raise when many users connect.

**Logging** (R23). One line per token-endpoint call and per decision: client ID, grant ID, grant type, outcome.
Never codes, tokens, verifiers, csrf or handles.

### Safe fetch (R20)

`SafeFetch` becomes `(url, opts?: { maxBytes?, maxRedirects?, timeoutMs?, accept? }) => Promise<{ bytes, contentType, cacheControl }>`
with defaults equal to the W3 behaviour (10 MB, 3, 10 s, `*/*`), so W3's R20 tests stand. `maxRedirects: 0` makes a
redirect `UPSTREAM_ERROR` ("the server redirected"). CIMD uses the default instance; `OAuthService` takes it as a
constructor dependency, and in-process tests reach the fake network through the same `dns.promises.lookup` /
`tls.connect` spies as `r20-attach-url.test.ts`. `fake-network.ts` gains a per-test route table
(`net.serve(path, { status, headers, body })`) for metadata documents on `files.example`.

### Schema (migration `0003_oauth`)

Drops every old OAuth table and both enums. Times are `timestamptz`; all FKs cascade.

- `oauth_clients (client_id text pk, kind text check (kind in ('dcr','cimd')), name text, redirect_uris text[], metadata_expires_at timestamptz null, created_at, updated_at)`
- `oauth_authorization_requests (handle_hash text pk, client_id → oauth_clients, redirect_uri text, state text null, code_challenge text, scopes text[], resource text, csrf_hash text, expires_at, consumed_at null, created_at)`
- `oauth_grants (id uuid pk, user_id → users, client_id → oauth_clients, client_name text, scopes text[], resource text, created_at, revoked_at null, revoked_reason text null check in ('user','revoke_endpoint','code_reuse','refresh_reuse'))`
- `oauth_codes (code_hash text pk, grant_id → oauth_grants, redirect_uri text, code_challenge text, expires_at, used_at null)`
- `oauth_refresh_tokens (token_hash text pk, grant_id → oauth_grants, expires_at, rotated_at null, created_at)`
- `oauth_access_tokens (token_hash text pk, grant_id → oauth_grants, expires_at, created_at)`

Indexes on every `grant_id` and `oauth_grants.user_id`. One call in a hundred to the token endpoint deletes expired
requests, codes, access tokens and refresh tokens (rotated rows stay until they expire, for reuse detection).

## Files

- `src/services/oauth/`: `index.ts` (`OAuthService({ db, fetch })` facade), `metadata.ts` (both documents, typed with
  the SDK's `OAuthMetadata`/`OAuthProtectedResourceMetadata`), `resource.ts` (`mcpResource`, `matchesResource`),
  `redirect.ts` (redirect URI rules, loopback match), `clients.ts` (DCR, CIMD fetch/validate/cache),
  `authorize.ts` (request validation, pending request, decision), `tokens.ts` (code exchange, refresh rotation,
  revoke, `validateAccessToken`, prune), `pkce.ts`, `errors.ts` (`OAuthError` → status + JSON). The old service is
  replaced; `src/services/__tests__/unit/oauth/index.test.ts` is rewritten in place against the new service
  (`scripts/check-tests.sh` refuses deleted test files).
- `src/db/schema/oauth.ts`, migration `0003_oauth`; `src/services/account-deletion` table list;
  `src/lib/service-factory.ts` (`getOAuthService` builds `OAuthService({ db, fetch: safeFetch })`). The
  account-deletion unit test's "OAuth user" cases are about social sign-in and stay.
- Routes: `src/app/.well-known/oauth-protected-resource/route.ts`,
  `src/app/.well-known/oauth-protected-resource/api/mcp/route.ts`,
  `src/app/.well-known/oauth-authorization-server/route.ts`; `src/app/api/oauth/{register,authorize,authorize/decision,token,revoke,grants,grants/[id]}/route.ts`.
  Deleted: `src/app/api/oauth/clients/**`, `src/app/api/oauth/consents/route.ts`.
- `src/app/oauth/consent/page.tsx` (server component, outside `(app)` so no app chrome).
- `src/mcp/principal.ts` (`principalFromToken` dispatching on prefix, `principalFromAccessToken`);
  `src/app/api/mcp/route.ts` (uses it; 401 body text).
- `src/lib/safe-fetch.ts` (options, `cacheControl`).
- `src/proxy.ts`: `/.well-known` public; `callbackUrl` keeps the query; `/api/oauth/*` per-IP `oauth` limit;
  consent-page headers. `next.config.ts`: global CSP source excludes `/oauth/consent`. `src/lib/rate-limit.ts`:
  `oauth` config. `src/app/auth/signin/page.tsx`: `callbackUrl` limited to same-origin paths.
- `.env.example` (`RATE_LIMIT_OAUTH_LIMIT`), `docs/ARCHITECTURE.md` (OAuth container flow, routes, tables),
  `docs/MCP_INTEGRATION.md` (connect Claude, Claude Code, ChatGPT, Gemini, Grok by URL), `CLAUDE.md` (layout row).

## Order of work

1. Tests (test author, from this plan and CONTRACT): failing.
2. Schema, migration, account-deletion list.
3. `resource.ts`, `redirect.ts`, `pkce.ts`, metadata documents and routes; proxy public paths (R11).
4. Safe-fetch options; DCR and CIMD with cache (R12, R20).
5. Authorize, consent page, decision; proxy `callbackUrl`, consent CSP, sign-in `callbackUrl` check (R12, R13).
6. Token endpoint: exchange, rotation, reuse revocation; revoke endpoint; grants routes (R12).
7. `principalFromAccessToken` and the MCP route (R1).
8. Per-IP OAuth limit (R10); log lines (R23). Delete the legacy routes.
9. Gates; mutation run on `src/services/oauth`, `src/lib/safe-fetch.ts`, `src/mcp/principal.ts`.
10. Client checks through the tunnel (below); results go in PLAN.md's W4 evidence.

## Tests that prove each R

**E2E** (`tests/acceptance/oauth/`, against `next start` + `possessions_test`): the client side is
`@modelcontextprotocol/client` 2.4.0 (`auth()` with a test `OAuthClientProvider`; DCR, since the server cannot reach
a fake metadata host); the browser is the `Session` class (signs in, follows the consent page, parses its form,
posts the decision, reads the 303). Each flow sends its own `x-forwarded-for`, as `Session` does. Expiry is tested
by editing rows.
**In process** (`tests/acceptance/mcp-inproc/oauth-*.test.ts`, under `jest.db.config.mjs`, so Stryker runs them):
routes imported and dispatched as in `inproc-mcp.ts`, session cookies minted with `encode`, the fake network behind
the `dns`/`tls` spies.

| R             | Test                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R11           | E2E: both PRM paths and the AS document equal the Interface's JSON; reachable signed out; CORS header; the 401 challenge's `resource_metadata` fetches the PRM; the SDK's `discoverOAuthServerInfo` accepts the server; `openid-configuration` 404.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| R12 full flow | E2E: 401 → discovery → DCR → authorize (signed out: sign-in keeps the query and returns to consent) → consent → approve → 303 with `code`, `state`, `iss` = issuer → token → `tools/list`, one write whose `get_history` shows `principalId grant:<id>` and `clientName` = registered name → refresh returns a new pair → the old refresh again → `invalid_grant`, then the new access token → 401 and the new refresh → `invalid_grant` → a fresh flow → revoke the access token → its refresh → `invalid_grant`, MCP → 401. In process: the same flow with CIMD for the Claude Code document (loopback, random port) and the ChatGPT document (`private_key_jwt` + `none`), ending in an MCP tool call. |
| R12 PKCE      | `plain`, missing method, missing or malformed challenge → redirect `invalid_request` with `iss`; wrong verifier → `invalid_grant`; RFC 7636 Appendix B vector exchanges successfully (verifier `dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`, challenge `E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM`).                                                                                                                                                                                                                                                                                                                                                                                                   |
| R12 clients   | DCR: missing/`javascript:`/non-loopback `http:` redirect → `invalid_redirect_uri`; `client_secret_basic` → `invalid_client_metadata`; JSON response fields. CIMD (in process): `client_id` mismatch, redirect served (`/to-cdn`), > 5 KB, non-200, non-JSON, missing `redirect_uris`, `client_secret` present, `private_key_jwt` only, private address → error page, no redirect; within max-age a second authorization makes no request; past `metadata_expires_at` (row edit) or `no-store` it refetches; token exchange and refresh succeed with the fake network closed. E2E: `client_id=https://127.0.0.1/c.json` and `http://…` → 400 page.                                                         |
| R12 redirects | Property (`tests/property`): a loopback URI matches its registration on any port and nothing else; any other URI matches only itself. E2E: unregistered or path-changed URI → 400, no `Location`; `localhost` and `127.0.0.1` not interchangeable.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| R12 consent   | E2E: page shows client name, provenance line, redirect host, scopes; loopback warning only for loopback; headers (`frame-ancestors 'none'`, `form-action` naming the redirect origin, `X-Frame-Options`, `no-store`); cookie `__Host-` with Secure, HttpOnly, SameSite=Lax, Path=/. Decision with no csrf, a csrf from another flow, a foreign `Origin`, an expired (row edit) or replayed request → 400, no code, no grant; deny → `access_denied` with `iss`; write unticked → `scope` is `inventory:read` and a write tool → `FORBIDDEN` with `_meta["mcp/www_authenticate"]` (R2a).                                                                                                                   |
| R12 `iss`     | Every redirect the server makes (success and each error code) carries `iss` equal to the AS `issuer`, checked with the SDK's `validateAuthorizationResponseIssuer`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| R12 resource  | Missing or other `resource` at authorize → `invalid_target`; other `resource` at token or refresh → `invalid_target`; trailing slash or uppercase host accepted; `grant.resource` edited to another URL → MCP 401.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| R12 token     | JSON body → `invalid_request`; repeated parameter → `invalid_request`; unknown `grant_type` → `unsupported_grant_type`; unknown `client_id` → 401 `invalid_client`; code reuse → `invalid_grant` and the first exchange's tokens stop working; expired code (row edit) → `invalid_grant`; `Cache-Control: no-store`. In process: two concurrent exchanges of one code, and two concurrent refreshes of one token: exactly one returns tokens, the other is `invalid_grant` as reuse, so the grant ends revoked and the winner's tokens get 401.                                                                                                                                                           |
| R12 revoke    | Revoking either token kills both; unknown token → 200; another client's `client_id` → 400 and the token still works. Grants API: list shows the connection; `DELETE` → MCP 401; another user's grant → 404.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| R1            | A valid `oat_` works on both protocol revisions; expired (row edit), revoked, rotated-out-and-reused, other-resource, or garbage `oat_` → 401 with the exact W3 challenge; `pos_` keys still work.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| R10           | 61 requests to `/api/oauth/register` from one forwarded address → 429 with `Retry-After`; another address unaffected. An OAuth principal is rate-limited per grant across refreshes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| R20           | Unit (fake network): `maxRedirects: 0`, `maxBytes`, `accept` and `cacheControl`; W3's R20 tests unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| R23           | After the full flows, the server log contains no `oat_`, `ort_`, `oac_` value, verifier, csrf or handle; no raw secret appears in any OAuth table (only hashes).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

**Client checks** (playbook section 6: they need vendors and the network, so they are checks, run on the host, with
output in the commit message). Each connects by `<tunnel URL>/api/mcp`, completes consent with a test account, runs
`search_items` and one write, and confirms the write in the web Activity: Claude.ai (CIMD or DCR), Claude Desktop,
Claude Code (`claude mcp add --transport http possessions <url>/api/mcp`, then `/mcp` → authenticate), ChatGPT
(developer mode connector), Gemini, Grok, Muse. Also `npx @modelcontextprotocol/inspector --cli <url>/api/mcp --transport http --method tools/list`.

## Risks

- **Strict reuse detection.** A client that retries a refresh after a timeout (Claude allows 30 s) presents a
  rotated token and loses the grant; the user reconnects. R12 asks for this; the client checks show whether any
  host does it.
- **CSP on the consent page.** The per-page `form-action` is what lets the post-consent redirect leave the origin in
  Chrome; fetch-based tests check the header, only the client checks prove the browser behaviour.
- **ChatGPT CIMD.** It works only if ChatGPT picks `none` from the intersection as documented; DCR is its fallback.
- **Open registration.** DCR is unauthenticated; the per-IP limit, a 16 KB body, 2048-character redirect URIs and
  pruning of DCR clients unused after a day bound it. Claude registers one client per connection.
- **Error redirects to registered URIs.** A malformed request from a self-registered client redirects to that
  client's own registered URI (RFC 6749 §4.1.2.1), so the app's origin can bounce a visitor to an attacker's
  site. The tests require the redirect; R12 decides.
- **Shared egress.** Per-IP limits key on the first `x-forwarded-for` entry, which a client sets unless the hosting
  proxy overwrites it (W7 sets that); Claude's users share one range.
- **One pending flow per browser.** A second authorization in the same browser invalidates the first's csrf.
- **Next `.well-known` routing.** App Router serves dot-folders; the R11 e2e test fails first if it does not.

## Mutation

Stryker over `src/services/oauth`, `src/app/api/oauth`, `src/lib/safe-fetch.ts`, `src/mcp/principal.ts`, run by
`jest.db.config.mjs`: 67.5 overall, 78.1 of covered. Per file: pkce 100, tokens 83.0, authorize 82.6, clients 79.6,
index 79.2, safe-fetch 77.3, resource 76.5, redirect 74.5, principal 73.7, errors 70.6, metadata 0, route handlers 0.

Survivors:

- **Covered outside the run.** Route handlers, `metadata.ts`, DCR metadata validation, refused-decision logging and
  user grant revocation are asserted by the e2e suites (`tests/acceptance/oauth`), which Stryker does not run.
- **Unspecified wording.** Error descriptions, page messages, `OAuthError.message`/`name`, log placeholders `-`.
- **No observable difference.** `Bearer` regex anchors and `[ ]+` (the token is `\S+` and must resolve);
  `.for('update')` (exercised only under concurrency); `PRUNE_ODDS` `<` vs `<=` (random is continuous); `#`/`?`/
  userinfo guards in `resource.ts` and `redirect.ts` shadowed by the exact-match comparison that follows;
  `max-age` anchors and `trim` (any other directive form falls to the 5-minute floor).
- **Unspecified detail.** `escapeHtml` (every page message is fixed text; no client value is rendered);
  `token_endpoint_auth_method` precedence in a CIMD document when both fields are present.

## Rejected options

- **SDK `oauthMetadataResponse` / `buildOAuthProtectedResourceMetadata`.** They serve the PRM only at the
  path-inserted URL (W3's challenge and R11 name the root). The documents are four lines; the SDK types are used.
- **SDK `verifyBearerToken` / `requireBearerAuth`.** One gate already resolves `pos_` and `oat_` to the W3
  principal with the frozen challenge; the helpers answer insufficient scope with HTTP 403, which R2a rejects.
- **JWT access tokens.** Opaque hashed tokens revoke instantly with the grant; one indexed lookup per request.
- **`private_key_jwt`.** R11 advertises `none`; ChatGPT and Claude both run as public clients.
- **Remembered consent.** Every authorization shows consent; reconnects are rare and the client's redirect host is
  shown each time.
- **Following CIMD redirects; showing logos.** The draft forbids the first and requires prefetch and image validation
  for the second.
- **In-memory CIMD cache.** Lost on restart and invisible to row-editing tests.
- **A server action for the decision.** Opaque action IDs; a form route is testable over HTTP.
- **Meta-refresh after consent instead of a per-page CSP.** Non-standard authorization response; the 303 is what
  clients expect.
- **Renaming the Auth.js session cookie to `__Host-`.** W3's in-process suite and `getToken` pin
  `__Secure-authjs.session-token`; R12's `__Host-` rule is met by the cookie the consent flow sets.
- **Keeping `/api/oauth/clients` and `/api/oauth/consents`.** User-owned confidential clients and stored consent
  have no place in R11–R13.

## Contract changes in this PR

None. R11 and R12 are buildable as written; the plan records two readings: `resource` is required on the
authorization request, and the single-use `state` is the single-use authorization request.

## Owner decisions

- **Tunnel for the client checks.** Recommended: Tailscale Funnel. Free on every plan, already installed and logged
  in on devbox, stable hostname `devbox.<tailnet>.ts.net` (the issuer does not change between runs, so connectors
  stay registered); whether SSE passes through Funnel is unverified (the `analyze_photo` progress check shows it). Needs, once, in your tailnet admin: MagicDNS and HTTPS certificates on, and
  approval of the Funnel node attribute (the first `tailscale funnel 3000` prints the approval link). Run:
  `export NEXT_PUBLIC_APP_URL=https://devbox.<tailnet>.ts.net AUTH_URL=https://devbox.<tailnet>.ts.net && npm run build && npx next start -H 127.0.0.1 -p 3000`,
  then `tailscale funnel 3000`; off with `tailscale funnel reset`. It exposes the dev app publicly while on; use a
  dedicated test account. Alternatives: cloudflared quick tunnel (free, no account, but no SSE, 200 in-flight
  requests, new hostname every run); a named Cloudflare Tunnel (free, needs a domain on Cloudflare); ngrok free
  (one static domain, a browser interstitial on the consent page).
- **Your accounts, per client** (no agent can sign in for you):
  - Claude.ai / Desktop: your Claude account → Customize → Connectors → add custom connector by URL; then sign in
    to Possessions on the consent page.
  - Claude Code: your existing login; the browser consent step.
  - ChatGPT: your ChatGPT account with developer mode on (Settings → Apps → Advanced); plan requirement unverified.
  - Gemini: your Google account; research notes US-only, personal accounts, English (unverified).
  - Grok: your Grok account at grok.com/connectors → Custom; OAuth support unverified.
  - Muse: your Meta account; whether consumers can add a connector is unverified.
- `RATE_LIMIT_OAUTH_LIMIT`: 60 per IP per minute until you set it.
