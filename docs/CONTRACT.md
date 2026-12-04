# Contract

Numbered requirements. Plans, tests and reviews cite them.

## Principal

- **R1** Every MCP request carries a bearer token that resolves to `{userId, principalId, clientName, scopes}`. Accepted: `pos_` API keys and `oat_` OAuth access tokens issued for this resource. Missing, unknown, expired or revoked tokens get HTTP 401 with `WWW-Authenticate` (R11).
- **R2** Every read and write is scoped to the principal's `userId`. Any referenced ID (location, area, container, item, change) that is absent, deleted, or owned by another user returns error code `NOT_FOUND`. No response reveals whether another user's ID exists.
- **R2a** Scope `inventory:read` permits read tools; write tools additionally require `inventory:write`, else error `FORBIDDEN`.

## Writes

- **R3** Every write appends at least one history row carrying `actorType` (`user` | `agent`), `principalId`, `clientName` and a `changeId`. Writes from the web app use `actorType: user`; writes from MCP use `agent`.
- **R4** Every write tool returns a `changeId`. `undo_change(changeId)` restores every row the change touched to its prior state, records the undo as a new change, and returns its `changeId`. Undoing an undone change, or a change whose rows were modified since, returns `CONFLICT` and changes nothing.
- **R5** `delete_item` and deleting a place set `deletedAt`; deleted rows are excluded from every read and are restorable through `undo_change`. A place with live contents cannot be deleted (`CONFLICT`).

## Tools

Every tool (R9) validates input, returns `structuredContent` and a one-line text summary, and declares annotations: read tools `readOnlyHint: true`; `delete_item` and `set_item_state` `destructiveHint: true`.

### Read (R6)

| Tool                | Input                                                            | Returns                                                               |
| ------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| `search_items`      | `query`, optional `category`, `state`, `placeId`, `limit` ≤ 100  | items ranked by relevance, each with `path` ("Home › Garage › Bin 3") |
| `get_item`          | `itemId`                                                         | all item fields, `path`, `photos[]`, `documents[]`                    |
| `list_items`        | optional `placeId`, `category`, `state`, `cursor`, `limit` ≤ 200 | page of items + `nextCursor`                                          |
| `list_places`       | —                                                                | tree: locations › areas › containers, each with `itemCount`           |
| `get_place`         | `placeId`                                                        | the place, its child places, its items                                |
| `get_item_history`  | `itemId`, optional `limit`                                       | history rows newest first, with actor                                 |
| `recent_changes`    | optional `since` (ISO 8601), `limit`                             | changes across the inventory, newest first                            |
| `inventory_summary` | —                                                                | item count, total value, counts by state, category and location       |

`placeId` is the ID of a location, area or container; the server resolves which.

### Write (R7)

| Tool              | Input                                                                                                                        | Effect                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `create_place`    | `kind` (`location`/`area`/`container`), `name`, `parentId` (required for area/container), optional details                   | new place                                                          |
| `update_place`    | `placeId`, fields                                                                                                            | updated place                                                      |
| `add_item`        | `name`, optional `placeId`, `category`, `description`, `quantity`, `value`, `state`                                          | new item (`ACTIVE` unless given)                                   |
| `update_item`     | `itemId`, fields (not location, not state)                                                                                   | updated item                                                       |
| `move_items`      | `itemIds[]` (≤ 100), `toPlaceId`                                                                                             | all items moved in one change; any invalid ID fails the whole call |
| `set_item_state`  | `itemId`, `state` (`LOANED`, `ACTIVE`, `SOLD`, `DONATED`, `DISPOSED`, `UNKNOWN`), optional `note`, `counterparty`, `dueDate` | new state                                                          |
| `delete_item`     | `itemId`                                                                                                                     | soft delete (R5)                                                   |
| `attach_photo`    | `itemId`, `imageUrl` (https) or `imageBase64` + `mimeType`; jpeg/png/webp/heic ≤ 10 MB                                       | photo stored, thumbnail generated, appended to item                |
| `attach_document` | `itemId`, `fileUrl` or `fileBase64` + `mimeType`, `type` (receipt/warranty/manual/other)                                     | document stored                                                    |
| `undo_change`     | `changeId`                                                                                                                   | R4                                                                 |

### Assist (R8)

`analyze_photo` takes `imageUrl` or `imageBase64` and returns candidate items (`name`, `category`, `description`, `estimatedValue`, `confidence`). It writes nothing.

### Errors and limits

- **R9** Errors return `isError: true` with `structuredContent.code` ∈ `INVALID_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `RATE_LIMITED`, `UPSTREAM_ERROR`, `INTERNAL`.
- **R10** Requests are counted per principal in Postgres. Above the configured per-minute limit (`MCP_RATE_LIMIT_PER_MINUTE`), tools return `RATE_LIMITED`.

## OAuth (remote connectors)

- **R11** `GET /.well-known/oauth-protected-resource` (RFC 9728) names the MCP resource URL and the authorization server. `GET /.well-known/oauth-authorization-server` (RFC 8414) lists endpoints, `code_challenge_methods_supported: ["S256"]`, `client_id_metadata_document_supported: true`, and the registration endpoint. A 401 from `/api/mcp` carries `WWW-Authenticate: Bearer resource_metadata="<url>"`.
- **R12** Authorization code flow, OAuth 2.1:
  - PKCE `S256` required; `plain` or missing challenge is rejected.
  - Clients identify by a Client ID Metadata Document URL (https), or register via DCR (RFC 7591) as public clients.
  - `redirect_uri` must exactly match a registered or documented URI.
  - The user approves on a consent page showing the client name and scopes.
  - `resource` (RFC 8707) is required and must equal the MCP resource URL; tokens are only accepted for that resource.
  - Refresh tokens rotate on use; reuse of a rotated refresh token revokes the grant.
  - `POST /api/oauth/revoke` invalidates access and refresh tokens.

## Web app

The web app is a thin read-and-correct layer; agents do the managing.

- **R13** Exactly these screens, for a signed-in user:

| Screen                  | Job                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Sign-in and consent     | Account sign-in; OAuth consent for an agent (R12)                                                                |
| Inventory               | Places tree, photo grid of items, search                                                                         |
| Item                    | Photos, details, documents, history; light edits (name, category, description, value)                            |
| Activity                | Every change with actor and client; undo any change (R4)                                                         |
| Capture                 | Upload photos from a phone to an item or a place (R17)                                                           |
| Connections and account | List and revoke OAuth grants and API keys; create API keys; export JSON and CSV; delete the account and all data |

There are no other creation or workflow screens. Web edits are history rows with `actorType: user` (R3).

## Hybrid: agent ↔ web

- **R15** Every item and place in a tool result carries `webUrl`, its canonical page in the web app (sign-in required).
- **R16** `get_view_link` (`view`: `place` | `item` | `search` | `activity`, plus `id` or `query`) returns a signed URL that opens that one view read-only without sign-in. It expires after `VIEW_LINK_TTL_SECONDS`, is bound to one user and one view, and stops working when the user revokes view links in Connections. Writes are never possible through it.
- **R17** `create_capture_link` (`itemId` or `placeId`) returns a signed URL to the Capture screen bound to that target, expiring after `CAPTURE_LINK_TTL_SECONDS`. Photos uploaded through it attach to the item, or are held as captures on the place. `list_captures` (`placeId`, optional `since`) returns unprocessed captures with image URLs; `add_item` accepts `captureIds[]` to attach them and mark them processed. Uploads are history rows with `actorType: user`.
- **R18** Clients that support MCP Apps receive a UI resource for `get_place`, `search_items` and `get_item` that renders the same place grid and item card as the web app. Clients without support get the R9 result unchanged.

## Local use

- **R14** `npm run mcp:server` serves the same tool set over stdio, authenticated by `POSSESSIONS_API_KEY` resolved as in R1.
