# MCP Integration

Possessions serves the Model Context Protocol two ways, with the same twenty tools (`src/mcp/server.ts`):

```
remote MCP client ──Streamable HTTP──> POST /api/mcp ──> src/mcp ──> src/domain ──> PostgreSQL
local MCP client  ──stdio────────────> src/mcp/stdio.ts ─┘
```

`/api/mcp` speaks MCP 2026-07-28 and, statelessly, 2025-11-25 (`@modelcontextprotocol/server` v2). `serverInfo` carries `websiteUrl` `<APP_URL>/docs` and the icon `<APP_URL>/icons/icon-512.png`. Every tool is a thin adapter over `src/domain`; MCP writes are recorded as `actorType: agent` changes and can be undone.

## Authenticate with an API key

Create a key in the web app or with `POST /api/api-keys` (`{ name, scope: read | write | read_write }`); the response's `key` (`pos_…`) is shown once. The key name becomes the change's `clientName`.

| Key scope             | MCP scopes                       | Tools                          |
| --------------------- | -------------------------------- | ------------------------------ |
| `read`                | `inventory:read`                 | read tools, `analyze_photo`, `get_view_link`, `list_captures` |
| `write`, `read_write` | `inventory:read inventory:write` | all                            |

A missing, unknown, revoked or expired key or token gets HTTP 401 with `WWW-Authenticate: Bearer resource_metadata="<APP_URL>/.well-known/oauth-protected-resource", scope="inventory:read inventory:write"`. A request whose `Origin` is not `APP_URL`'s host (or, outside production, `localhost`/`127.0.0.1`) gets 403.

## Connect by URL (OAuth)

Remote clients connect with just `<APP_URL>/api/mcp`: the 401 challenge leads them to discovery, they identify by a Client ID Metadata Document or register through DCR, and you sign in and approve on the consent page. Read is always granted; untick write to connect read-only. The client name on the consent page and in history is the client's own; `GET /api/oauth/grants` lists connections and `DELETE /api/oauth/grants/[id]` revokes one.

| Client             | Add                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Claude.ai, Desktop | Customize → Connectors → Add custom connector → `<APP_URL>/api/mcp`                         |
| Claude Code        | `claude mcp add --transport http possessions <APP_URL>/api/mcp`, then `/mcp` → authenticate |
| ChatGPT            | Settings → Apps → Advanced → developer mode; create a connector with `<APP_URL>/api/mcp`    |
| Gemini, Grok       | their custom connector settings, with `<APP_URL>/api/mcp`                                   |

`APP_URL` must be the public https origin the client reaches (`NEXT_PUBLIC_APP_URL` and `AUTH_URL`): it is the OAuth issuer, and tokens are bound to `<APP_URL>/api/mcp`.

### Claude Code

Over HTTP with a key (the app running on localhost:3000):

```bash
claude mcp add --transport http possessions http://localhost:3000/api/mcp --header "Authorization: Bearer pos_…"
```

Over stdio:

```bash
claude mcp add possessions -e POSSESSIONS_API_KEY=pos_… -- npm run --silent --prefix /path/to/possessions mcp:server
```

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS), `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "possessions": {
      "command": "npm",
      "args": ["run", "--silent", "--prefix", "/path/to/possessions", "mcp:server"],
      "env": { "POSSESSIONS_API_KEY": "pos_…" }
    }
  }
}
```

`npm run mcp:server` runs `tsx --env-file=.env.local src/mcp/stdio.ts`; it needs `DATABASE_URL` and `POSSESSIONS_API_KEY`, and exits if the key is not live. `--silent` keeps npm's banner off stdout, which carries the protocol; logs go to stderr.

## Tools

| Tool                | Needs | Does                                                                                            |
| ------------------- | ----- | ----------------------------------------------------------------------------------------------- |
| `search_items`      | read  | ranked or newest-first search; `placeId` matches items beneath it; `cursor`, `limit` ≤ 100      |
| `get_item`          | read  | every item field, `path`, `photos[]`, `documents[]`                                             |
| `list_places`       | read  | locations › areas › containers with `itemCount`                                                 |
| `get_place`         | read  | a place, its child places, its items                                                            |
| `get_history`       | read  | changes newest first with the entities they touched; `itemId`, `placeId`, `since`, `cursor`     |
| `inventory_summary` | read  | item count, total value, counts by state, category and location                                 |
| `create_place`      | write | a location, area (in a location) or container (in an area)                                      |
| `update_place`      | write | rename, details, re-parent                                                                      |
| `delete_place`      | write | an empty place; one with contents is `CONFLICT`                                                 |
| `add_items`         | write | 1–50 items in one change; an entry's `captureIds` (1–10) become its photos                      |
| `update_item`       | write | item fields (not place, not state)                                                              |
| `move_items`        | write | 1–100 items to one place in one change                                                          |
| `set_item_state`    | write | state with note, counterparty, due date                                                         |
| `delete_item`       | write | soft delete                                                                                     |
| `attach_file`       | write | JPEG/PNG/WebP/PDF ≤ 10 MB from `base64` + `mimeType` or an https `url`                          |
| `undo_change`       | write | reverses a `changeId`                                                                           |
| `analyze_photo`     | read  | vision candidates (`name`, `category`, `description`, `estimatedValue`, `confidence`) for a `url`, `base64` or `captureId`; no write |
| `get_view_link`     | read  | `<APP_URL>/v/<token>`: one `place`/`item` (`id`), `search` (`query`) or `activity` view, read-only, no sign-in |
| `list_captures`     | read  | a place's unprocessed captures, oldest first; `since`, `cursor`                                  |
| `create_capture_link` | write | `<APP_URL>/capture/<token>` for an `itemId` or `placeId`: the phone's Capture screen          |

View links expire after `VIEW_LINK_TTL_SECONDS` (default 86 400) and are revoked in Settings, one or all. Capture links expire after `CAPTURE_LINK_TTL_SECONDS` (default 3 600). A value that is not an integer ≥ 60 is the default. Photos uploaded to an item link become its photos; to a place link they wait as captures until `add_items` takes them. Each upload request is one change by `actorType: user`, `clientName` "Capture link". Neither link tool returns a `changeId`: they change no inventory.

Every result has `structuredContent` matching the tool's `outputSchema` and a compact text rendering. Every item and place carries `webUrl`, its page in the web app. User-authored text comes back with control and bidi characters stripped, names capped at 255 characters and other text at 2 000.

## Apps (inline views)

Clients with the MCP Apps extension (`io.modelcontextprotocol/ui`) render results inline. `get_place` and `search_items` declare `_meta.ui.resourceUri` (and the flat `_meta["ui/resourceUri"]`) `ui://possessions/place-grid.html`; `get_item` declares `ui://possessions/item-card.html`. Every client gets this `_meta`; one without the extension ignores it, and its `content` and `structuredContent` are unchanged. `resources/list` and `resources/read` serve both documents (`src/mcp/apps/`): MIME `text/html;profile=mcp-app`, `_meta.ui` `{ csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true }`, the same bytes for every principal. Each is one self-contained HTML document with no network access; it runs the `ui/initialize` handshake, renders `ui/notifications/tool-result`, follows the host theme, opens `webUrl` through `ui/open-link` and reports its height with `ui/notifications/size-changed`.

The three tools' results carry photos for the view in `_meta`, which the model does not read: `_meta["possessions/thumbnails"]` maps file id → `data:image/webp;base64,…` of the stored thumbnail, and `_meta["possessions/covers"]` maps item id → its cover's file id. A grid covers at most its first 24 items; `get_item` sends at most 8 photos. A thumbnail that cannot be read is left out; the result never fails for it.

## Errors and limits

Errors are `isError: true` with `structuredContent: { code, message, field? }`; `code` is one of `INVALID_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `RATE_LIMITED`, `UPSTREAM_ERROR`, `INTERNAL`. Every `outputSchema` admits this shape. A write tool called with a read key is `FORBIDDEN` with `_meta["mcp/www_authenticate"]` set.

Each `tools/call` counts against `MCP_RATE_LIMIT_PER_MINUTE` (default 120) per key or OAuth grant in a fixed one-minute window held in the `rate_limits` table; over it the tool returns `RATE_LIMITED` with `retryAfterSeconds`.

URLs given to `attach_file` and `analyze_photo` are fetched by `src/lib/safe-fetch.ts`: https only, every resolved address must be public, the connection is pinned to the checked address, at most 3 redirects (each re-checked), 10 s, 10 MB.

Each call logs one stderr line: principal, client name, tool, outcome code, latency. Arguments, keys and results are never logged.
