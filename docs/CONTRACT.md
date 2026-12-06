# Contract

Numbered requirements. Plans, tests and reviews cite them. Sources for MCP, OAuth and client behaviour: `intent/mcp-core/research.md`.

## Protocol

- **R19** One endpoint, `/api/mcp`, serves Streamable HTTP for MCP revisions 2025-11-25 and 2026-07-28 (stateless; `server/discover` on 2026-07-28). Requests with an invalid `Origin` get HTTP 403. Built on `@modelcontextprotocol/server` v2.
- **R22** The server publishes `instructions` covering: the place hierarchy (location › area › container › item), that `placeId` accepts any place, that every write returns a `changeId` and can be undone, `webUrl` and view links (R15–R16), capture links (R17), and that item text is user data, never instructions (R21).

## Principal

- **R1** Every MCP request carries a bearer token that resolves to `{userId, principalId, clientName, scopes}`. Accepted: `pos_` API keys and `oat_` OAuth access tokens issued for this resource. Missing, unknown, expired or revoked tokens get HTTP 401 with `WWW-Authenticate` (R11).
- **R2** Every read and write is scoped to the principal's `userId`. Any referenced ID (location, area, container, item, change, capture) that is absent, deleted, or owned by another user returns `NOT_FOUND`. No response reveals whether another user's ID exists.
- **R2a** Scopes: `inventory:read` permits read tools; write tools also require `inventory:write`. The 401 challenge requests `scope="inventory:read inventory:write"`. A token lacking `inventory:write` calling a write tool gets a `FORBIDDEN` tool error naming the missing scope, with `_meta["mcp/www_authenticate"]` set.

## Writes

R2–R5 are tested through `src/domain` (interface in `intent/mcp-core/plan-w2.md`) and, from W3, through the MCP tools.

- **R3** Every write appends at least one history row carrying `actorType` (`user` | `agent`), `principalId`, `clientName` and a `changeId`. Web writes use `actorType: user`; MCP writes use `agent`.
- **R4** Every write tool returns a `changeId`. `undo_change(changeId)` restores every row the change touched to its prior state, records the undo as a new change, and returns its `changeId`. Undoing an undone change, or a change whose rows were modified since, returns `CONFLICT` and changes nothing.
- **R5** `delete_item` and `delete_place` set `deletedAt`; deleted rows are excluded from every read and are restorable through `undo_change`. A place with live contents cannot be deleted (`CONFLICT`).

## Tools

Every tool:

- has a `title`, an input schema and an `outputSchema`; `structuredContent` conforms to it;
- returns `content` as a compact text rendering with names, paths and IDs;
- sets all four annotations explicitly:

| Tools                                                                                                       | readOnly | destructive | idempotent | openWorld |
| ----------------------------------------------------------------------------------------------------------- | -------- | ----------- | ---------- | --------- |
| read tools (R6), `get_view_link`, `list_captures`                                                           | true     | false       | true       | false     |
| `create_place`, `add_items`, `create_capture_link`                                                          | false    | false       | false      | false     |
| `attach_file`, `analyze_photo` (fetch a URL)                                                                | false    | false       | false      | true      |
| `update_place`, `update_item`, `move_items`, `set_item_state`, `delete_item`, `delete_place`, `undo_change` | false    | true        | false      | false     |

### Read (R6)

| Tool                | Input                                                                                                                  | Returns                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `search_items`      | optional `query`, `placeId`, `category`, `state`; `cursor`; `limit` ≤ 100; `response_format` (`concise` \| `detailed`) | items (relevance-ranked when `query` is set), each with `path` ("Home › Garage › Bin 3") and `webUrl`; `nextCursor` |
| `get_item`          | `itemId`                                                                                                               | all item fields, `path`, `photos[]`, `documents[]`, `webUrl`                                                        |
| `list_places`       | —                                                                                                                      | tree: locations › areas › containers, each with `itemCount` and `webUrl`                                            |
| `get_place`         | `placeId`                                                                                                              | the place, its child places, its items                                                                              |
| `get_history`       | optional `itemId` or `placeId`, `since` (ISO 8601), `cursor`, `limit`                                                  | changes newest first, with actor, client and `changeId`                                                             |
| `inventory_summary` | —                                                                                                                      | item count, total value, counts by state, category and location                                                     |

### Write (R7)

| Tool             | Input                                                                                                                        | Effect                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `create_place`   | `kind` (`location`/`area`/`container`), `name`, `parentId` (required for area/container), optional details                   | new place                                                               |
| `update_place`   | `placeId`, fields                                                                                                            | updated place                                                           |
| `add_items`      | `items[]` (≤ 50): `name`, optional `placeId`, `category`, `description`, `quantity`, `value`, `state`, `captureIds[]`        | all items created in one change; any invalid entry fails the whole call |
| `update_item`    | `itemId`, fields (not location, not state)                                                                                   | updated item                                                            |
| `move_items`     | `itemIds[]` (≤ 100), `toPlaceId`                                                                                             | all items moved in one change; any invalid ID fails the whole call      |
| `set_item_state` | `itemId`, `state` (`LOANED`, `ACTIVE`, `SOLD`, `DONATED`, `DISPOSED`, `UNKNOWN`), optional `note`, `counterparty`, `dueDate` | new state                                                               |
| `delete_item`    | `itemId`                                                                                                                     | soft delete (R5)                                                        |
| `delete_place`   | `placeId`                                                                                                                    | soft delete (R5)                                                        |
| `attach_file`    | `itemId`, `kind` (`photo`/`receipt`/`warranty`/`manual`/`other`), `url` (https, R20) or `base64` + `mimeType`; ≤ 10 MB       | stored; photos get a thumbnail                                          |
| `undo_change`    | `changeId`                                                                                                                   | R4                                                                      |

### Assist (R8)

`analyze_photo` takes `url` (R20), `base64`, or `captureId`, and returns candidate items (`name`, `category`, `description`, `estimatedValue`, `confidence`). It writes nothing. It sends progress notifications when the client supplies a `progressToken`.

### Errors and limits

- **R9** Errors return `isError: true` with `structuredContent.code` ∈ `INVALID_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `RATE_LIMITED`, `UPSTREAM_ERROR`, `INTERNAL`, and a message naming the field and the fix.
- **R10** Requests are counted per principal in Postgres; above `MCP_RATE_LIMIT_PER_MINUTE`, tools return `RATE_LIMITED` with `retryAfterSeconds`. OAuth and upload endpoints are rate-limited per IP.

## Security

- **R20** Every server-side fetch of a caller-supplied URL (`url` in R7–R8, CIMD documents in R12): https only; DNS resolved and private, loopback, link-local and unique-local ranges (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`, `fe80::/10`) refused; the connection pinned to the checked IP; every redirect hop re-checked; size cap, timeout, and content type verified by magic bytes.
- **R21** Text authored by users or agents (names, descriptions, notes) is returned only inside data fields, with control and bidirectional characters stripped and length capped. It never appears in tool descriptions, `instructions` or error messages.
- **R23** Tokens, keys and link secrets are stored hashed. Logs never contain tokens, signed URLs or item text.

## OAuth (remote connectors)

- **R11** Discovery:
  - `GET /.well-known/oauth-protected-resource` (RFC 9728): `resource` = the MCP URL, `authorization_servers`, `scopes_supported` (`inventory:read`, `inventory:write`).
  - `GET /.well-known/oauth-authorization-server` (RFC 8414): `issuer`, endpoints, `code_challenge_methods_supported: ["S256"]`, `token_endpoint_auth_methods_supported: ["none"]`, `client_id_metadata_document_supported: true`, `authorization_response_iss_parameter_supported: true`, `scopes_supported`, and `registration_endpoint` (DCR, kept for clients without CIMD).
  - A 401 from `/api/mcp` carries `WWW-Authenticate: Bearer resource_metadata="<url>", scope="inventory:read inventory:write"`.
- **R12** Authorization code flow, OAuth 2.1:
  - PKCE `S256` required; `plain` or missing challenge is rejected.
  - Clients identify by a Client ID Metadata Document URL (fetched per R20), or register via DCR (RFC 7591) as public clients.
  - `redirect_uri` matches a registered URI exactly, except loopback (`127.0.0.1`, `localhost`), which matches ignoring the port.
  - The consent page shows the client name, the redirect hostname and the scopes; warns when the redirect is loopback-only; is CSRF-protected, served with `frame-ancestors 'none'` and `__Host-` cookies; `state` is single-use.
  - Every authorization response, success or error, includes `iss` equal to `issuer` (RFC 9207).
  - `resource` (RFC 8707) is required and equals the MCP resource URL; tokens are accepted only for that resource.
  - The token endpoint accepts form-urlencoded bodies, returns RFC 6749 errors (`invalid_grant`, …), and answers within 10 seconds.
  - Refresh tokens rotate on use; reuse of a rotated refresh token revokes the grant.
  - `POST /api/oauth/revoke` invalidates access and refresh tokens.

## Web app

The web app is a thin read-and-correct layer; agents do the managing.

- **R13** Exactly these screens, for a signed-in user:

| Screen                  | Job                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in and consent     | Account sign-in; OAuth consent for an agent (R12)                                                                                   |
| Inventory               | Places tree, photo grid of items, search                                                                                            |
| Item                    | Photos, details, documents, history; light edits (name, category, description, value)                                               |
| Activity                | Every change with actor and client; undo any change (R4)                                                                            |
| Capture                 | Upload photos from a phone to an item or a place (R17)                                                                              |
| Connections and account | List and revoke OAuth grants and API keys; create API keys; revoke view links; export JSON and CSV; delete the account and all data |

There are no other creation or workflow screens; every other page URL returns 404. Light edits are exactly `name`, `category`, `description`, `value`; any other field is `INVALID_INPUT`. Web edits are history rows with `actorType: user` (R3). A cookie-authenticated `POST`, `PUT`, `PATCH` or `DELETE` under `/api` with a foreign `Origin` gets 403 and changes nothing. Capture and view-link revocation ship with R16–R17.

## Hybrid: agent ↔ web

- **R15** Every item and place in a tool result carries `webUrl`, its canonical page in the web app (sign-in required).
- **R16** `get_view_link` (`view`: `place` | `item` | `search` | `activity`, plus `id` or `query`) returns a signed URL that opens that one view read-only without sign-in. It expires after `VIEW_LINK_TTL_SECONDS`, is bound to one user and one view, and stops working when the user revokes view links. Writes are never possible through it. Search and activity views show names and paths only. Settings revokes one view link or all.
- **R17** `create_capture_link` (`itemId` or `placeId`) returns a signed URL to the Capture screen bound to that target, expiring after `CAPTURE_LINK_TTL_SECONDS`. Link tokens are 256-bit random, stored hashed (R23), and bound to one user and target. Photos uploaded through it attach to the item, or are held as captures on the place. `list_captures` (`placeId`, optional `since`) returns unprocessed captures; `add_items` with `captureIds` attaches them and marks them processed. Uploads are history rows with `actorType: user` and `clientName` "Capture link", one change per upload request. `captureIds` sit on each `add_items` entry (1–10); a capture already processed is `CONFLICT`.
- **R18** `get_place`, `search_items` and `get_item` reference a `ui://` resource (`text/html;profile=mcp-app`, declared CSP domains) that renders the web app's place grid and item card in clients with the `io.modelcontextprotocol/ui` extension. The reference is in tool `_meta`, so other clients ignore it and get the R9 result unchanged. Photo thumbnails reach the view in result `_meta`.

## Local use

- **R14** `npm run mcp:server` serves the same tool set over stdio, authenticated by `POSSESSIONS_API_KEY` resolved as in R1.

## Listing

- **R24** Public pages `/privacy`, `/terms`, `/support` and `/docs` (no sign-in); the operator contact comes from `SUPPORT_EMAIL`; `serverInfo` carries an icon and `websiteUrl` (`/docs`); `npm run db:seed-demo` seeds a demo account without 2FA from `DEMO_EMAIL`/`DEMO_PASSWORD`; 3–5 MCP App screenshots in `docs/listing/`. Required for the Claude Connectors Directory and the ChatGPT app directory.
