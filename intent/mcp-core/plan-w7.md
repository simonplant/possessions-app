# Plan: W7 MCP Apps (place grid, item card)

Requirement: R18, with R9 (tool shape), R19 (endpoint), R23.

## Starting point (facts)

- MCP Apps 2026-01-26, extension `io.modelcontextprotocol/ui`: tool `_meta.ui.resourceUri` (legacy flat key
  `ui/resourceUri`), resource MIME `text/html;profile=mcp-app`, resource `_meta.ui.csp` (`connectDomains`,
  `resourceDomains`) and `prefersBorder`. The view talks to the host over `postMessage` JSON-RPC: `ui/initialize` →
  result with `hostContext` (theme), then `ui/notifications/initialized`; the host sends
  `ui/notifications/tool-input` and `ui/notifications/tool-result` (a full `CallToolResult`, `_meta` included); the
  view may send `ui/open-link` and `ui/notifications/size-changed`.
- `/api/mcp` is stateless: a fresh `McpServer` per request. On 2025-11-25 a `tools/list` request never carries the
  client's `initialize` capabilities, so the server cannot know whether the client supports the extension. On
  2026-07-28 capabilities ride on each request (`_meta["io.modelcontextprotocol/clientCapabilities"]`).
- `get_place` → `{ place, children, items }`, `search_items` → `{ items, nextCursor? }`, `get_item` → item detail
  with `photos[]` (`url`, `thumbnailUrl` under `/api/files/*`, session-only). The view runs in a host sandbox
  without the app's session cookie.
- `coverPhotos(userId, itemIds)` exists in `@/domain`; storage reads blobs by key.

## Design

### Tool and resource metadata

- `get_place`, `search_items`, `get_item` declare `_meta: { ui: { resourceUri }, 'ui/resourceUri': resourceUri }`
  for every client: a client without the extension ignores `_meta`, and its `content` and `structuredContent` stay
  exactly the R9 result. Gating on the capability is impossible on 2025-11-25 stateless requests; R18 is reworded
  to match.
  - `get_place`, `search_items` → `ui://possessions/place-grid.html`
  - `get_item` → `ui://possessions/item-card.html`
- The server advertises `resources` and lists both resources (`resources/list`, `resources/read`), MIME
  `text/html;profile=mcp-app`, `_meta.ui`: `{ csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true }`.
  No external origins: everything the view shows arrives in the tool result.
- Resources are static: the HTML holds no user data and is identical for every principal (hosts may cache it).

### Photos for the view

- The three tools' results carry `_meta["possessions/thumbnails"]`: `{ [fileId]: "data:image/webp;base64,…" }` and
  `_meta["possessions/covers"]`: `{ [itemId]: fileId }`.
  - `get_place`, `search_items`: the cover thumbnail of at most the first 24 items.
  - `get_item`: thumbnails of at most 8 photos.
  - Missing or unreadable blobs are skipped; the result never fails because of a thumbnail.
- `_meta` is not shown to the model (it is outside `content` and `structuredContent`). R23: no URLs with secrets.

### Views (self-contained HTML, no dependencies)

- One template module `src/mcp/apps/` builds both documents: inline CSS (light and dark from `hostContext.theme`
  and `prefers-color-scheme`), inline script implementing the handshake above. No network access, no `eval`, all
  text inserted with `textContent`.
- Place grid: breadcrumb (`place.path`), child places as chips, items as cards (cover thumbnail or a placeholder,
  name, category, state badge when not ACTIVE). Search results render the same grid with the result count.
- Item card: photo strip, name, path, category, state, value, description, documents count.
- Every card and the item title open the web app (`webUrl`) through `ui/open-link`.
- After render the view reports its height with `ui/notifications/size-changed`.
- Before a result arrives: a skeleton; an error result (`isError`): its message.

## Files

- `src/mcp/apps/index.ts` (resource URIs, MIME, `_meta`, registration, thumbnails), `src/mcp/apps/views.ts`
  (HTML builder), `src/mcp/server.ts` (register resources, tool `_meta`, result `_meta`), `src/mcp/tool.ts`
  (`ui` on `ToolDef`, `meta` on run results), `src/mcp/tools/read.ts`, `src/mcp/result.ts`.
- `docs/ARCHITECTURE.md`, `docs/MCP_INTEGRATION.md`, `docs/CONTRACT.md` (R18 wording).

## Order of work

1. Tests (test author): extend `tests/support/mcp.ts` for resources; update anything pinning `initialize` /
   `server/discover` capabilities.
2. Implementation.
3. Gates; mutation over `src/mcp/apps/**`; verifier: load each resource in headless Chrome inside a minimal host
   page (an iframe plus the host side of the handshake), feed a real `get_place` / `get_item` result from the dev
   server, screenshot light and dark at 400 px and 700 px wide; cold review; PR; land.
4. Real Claude and ChatGPT rendering joins the pending tunnel checks for Simon.

## Tests that prove R18

| Test                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools/list`: the three tools carry `_meta.ui.resourceUri` and `_meta['ui/resourceUri']` naming the right resource; no other tool has `_meta.ui`. Same on 2025-11-25 and 2026-07-28.                                                                                                            |
| `initialize` / `server/discover` advertise `resources`. `resources/list` returns exactly the two `ui://` resources with MIME `text/html;profile=mcp-app`.                                                                                                                                       |
| `resources/read` of each returns one HTML document: `_meta.ui.csp` with empty domain lists, `prefersBorder: true`; no `http(s)://` URL, no `<script src`, no `<link`; identical bytes for two different users; contains the handshake method names. An unknown `ui://` URI → error.             |
| A client without the extension (and one declaring it) gets byte-identical `content` and `structuredContent` for each of the three tools (R9 unchanged).                                                                                                                                         |
| `get_item` with two photos → `_meta['possessions/thumbnails']` has both file ids as `data:image/webp;base64,` URIs that decode to the stored thumbnails; `get_place` with 30 photographed items → 24 covers; an item without photos → no entry; a deleted blob → result still OK, entry absent. |
| Thumbnails never cross users (R2): another user's item never appears; `_meta` holds only files of returned items.                                                                                                                                                                               |
| Read-only key can call all three (scope unchanged); `resources/read` needs only a valid token.                                                                                                                                                                                                  |
| Unauthenticated `resources/list` / `resources/read` → 401 like every MCP request.                                                                                                                                                                                                               |

## Risks

- Hosts differ in sandbox and CSP handling; no external origins keeps the view working under the strictest CSP.
- Data-URI thumbnails add ~10–25 KB per item to the three results (≤ ~600 KB for a full place); the cap bounds it.
- Clients that render `_meta.ui` but run an older Apps revision: the view tolerates a missing `hostContext`.

## Rejected options

- Capability gating: impossible on stateless 2025-11-25 requests; inconsistent across revisions.
- Thumbnail URLs signed per request or view links minted inside read tools: a read tool would write rows or need a
  new public file route; data URIs need neither.
- `@modelcontextprotocol/ext-apps` bundled into the view: a dependency and a bundler step for a handshake of a few
  messages.

## Contract change in this PR

- R18: the three tools reference their `ui://` resource for every client; clients without the extension ignore it
  and get the R9 result unchanged. Thumbnails reach the view in result `_meta`.
