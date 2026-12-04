# MCP Integration

`src/mcp/server.ts` is a Model Context Protocol server over stdio. It gives an MCP client (Claude Desktop, Claude Code, others) read access to one user's inventory and lets it propose additions and moves, which the user confirms in the app.

```
MCP client ──stdio──> src/mcp/server.ts ──Drizzle──> PostgreSQL
                                                     items, locations, areas,
                                                     containers, pending_actions
```

The server talks to the database directly; it does not go through the web app, Redis or the Anthropic API.

## Run

```bash
npm run docker:up                  # Postgres on 127.0.0.1:5432
npm run mcp:server                 # tsx --env-file=.env.local src/mcp/server.ts
```

| Variable              | Required | Source                                                                   |
| --------------------- | -------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`        | Yes      | `.env.local`                                                             |
| `POSSESSIONS_USER_ID` | Yes      | `.env.local` or the process environment; the server exits if it is unset |

Variables already in the environment take precedence over `.env.local`, so `POSSESSIONS_USER_ID=<uuid> npm run mcp:server` works.

If `DATABASE_URL` is missing or a placeholder, `src/db/client.ts` substitutes a build-time stand-in and every tool fails or returns nothing.

### Claude Desktop

Config file: `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS), `%APPDATA%\Claude\claude_desktop_config.json` (Windows).

```json
{
  "mcpServers": {
    "possessions": {
      "command": "npm",
      "args": ["run", "--silent", "--prefix", "/path/to/possessions", "mcp:server"],
      "env": { "POSSESSIONS_USER_ID": "<user uuid>" }
    }
  }
}
```

`--prefix` runs the script from the repo root, so `.env.local` and the `@/` path alias resolve. `--silent` keeps npm's banner off stdout, which carries the protocol. Server logs go to stderr.

### Claude Code

```bash
claude mcp add possessions -e POSSESSIONS_USER_ID=<user uuid> -- npm run --silent --prefix /path/to/possessions mcp:server
```

## Tools

Every query is filtered by `POSSESSIONS_USER_ID`. Each tool returns one text content block holding pretty-printed JSON.

### search

Case-insensitive substring match (`ILIKE`) on name, category, notes and description, newest-updated first. All states are included unless `state` is given.

| Parameter  | Type                                                                          | Default              |
| ---------- | ----------------------------------------------------------------------------- | -------------------- |
| `query`    | string, required                                                              |                      |
| `limit`    | number                                                                        | 20, clamped to 1-100 |
| `category` | string, exact match                                                           |                      |
| `state`    | `ACTIVE PACKED IN_TRANSIT STORED LOANED LISTED SOLD DONATED DISPOSED UNKNOWN` |                      |

Returns `{ count, query, items }`. Each item has `id, name, category, state, value, notes, locationId, areaId, containerId, images, createdAt, updatedAt, locationName, areaName, containerName` and `location` (`"Home > Office > Box 3"`).

### getItem

| Parameter | Type           |
| --------- | -------------- |
| `itemId`  | UUID, required |

Returns every column of the item plus `locationName`, `areaName`, `containerName` and `location`. A missing or foreign item returns `Item not found` with `isError: true`.

### listByArea

Lists items ordered by name. The most specific filter wins (container, then area, then location); with no filter it lists all of the user's items.

| Parameter      | Type    | Default                      |
| -------------- | ------- | ---------------------------- |
| `locationId`   | UUID    |                              |
| `areaId`       | UUID    |                              |
| `containerId`  | UUID    |                              |
| `limit`        | number  | 50, clamped to 1-200         |
| `includeEmpty` | boolean | false; accepted but not used |

Returns `{ location, area, container, subAreas, subContainers, itemCount, items }`:

- `location`: `{ id, name, type }` when `locationId` is given
- `area`: `{ id, name, locationId }` when `areaId` is given
- `container`: `{ id, name, isSealed, areaId }` when `containerId` is given
- `subAreas`: areas of the location, when `locationId` is given without `areaId`
- `subContainers`: `{ id, name, isSealed }` in the area, when `areaId` is given without `containerId`
- `items`: `{ id, name, category, state, value, containerId, areaId }`

### generateReport

| Parameter  | Type                                                                    | Default |
| ---------- | ----------------------------------------------------------------------- | ------- |
| `type`     | `summary`, `byCategory`, `byLocation`, `byState`, `highValue`; required |         |
| `minValue` | number, `highValue` only                                                | 100     |

| Type         | Returns                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `summary`    | `{ totalItems, totalValue, totalLocations, itemsByState: [{ state, count }] }`                     |
| `byCategory` | `categories: [{ category, count, totalValue }]`, null category as `Uncategorized`                  |
| `byLocation` | `locations: [{ locationId, locationName, count, totalValue }]`                                     |
| `byState`    | `states: [{ state, count, totalValue }]`                                                           |
| `highValue`  | `{ threshold, count, totalValue, items: [{ id, name, category, value, state }] }`, top 50 by value |

Each response also carries `reportType`. Groups are ordered by count, descending.

### requestAdd

Creates an `ADD_ITEM` pending action.

| Parameter                             | Type                      |
| ------------------------------------- | ------------------------- |
| `name`                                | string, required          |
| `category`, `description`, `notes`    | string                    |
| `locationId`, `areaId`, `containerId` | UUID                      |
| `reason`                              | string, shown to the user |

Returns `{ success, message, pendingActionId, expiresAt, data: { name, category, locationId, areaId, containerId } }`.

### requestMove

Creates a `MOVE_ITEM` pending action, capturing the item's current location as the origin. A missing or foreign item returns `Item not found or not owned by user` with `isError: true`.

| Parameter                   | Type                      |
| --------------------------- | ------------------------- |
| `itemId`                    | UUID, required            |
| `toLocationId`              | UUID, required            |
| `toAreaId`, `toContainerId` | UUID                      |
| `reason`                    | string, shown to the user |

Returns `{ success, message, pendingActionId, expiresAt, data: { itemId, itemName, fromLocationId, toLocationId, toAreaId, toContainerId } }`.

## Pending actions

`requestAdd` and `requestMove` insert a row in `pending_actions` (`src/db/schema/pending-actions.ts`) with `status: PENDING`, the `reason` (or a default) as `agentMessage`, and `expiresAt` 24 hours out. Nothing changes in the inventory until the user acts.

| Status      | Meaning                    |
| ----------- | -------------------------- |
| `PENDING`   | Awaiting the user          |
| `CONFIRMED` | Confirmed and executed     |
| `REJECTED`  | Rejected; nothing executed |
| `EXPIRED`   | Past `expiresAt`           |

The user reviews them on the `pending-actions` page. API:

| Route                                    | Effect                                                              |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `GET /api/pending-actions`               | List; expires overdue actions first                                 |
| `GET /api/pending-actions/count`         | Pending count; expires overdue actions first                        |
| `POST /api/pending-actions/[id]/confirm` | `PendingActionService.confirm()`: executes and records item history |
| `POST /api/pending-actions/[id]/reject`  | Marks rejected                                                      |

Confirming `ADD_ITEM` creates an `ACTIVE` item; confirming `MOVE_ITEM` sets the item's location, area and container (unset destination fields become null).

## Limits and errors

- Rate limit: 100 calls per tool per rolling minute, in process memory. Over the limit the tool returns `Rate limit exceeded for <tool>...` with `isError: true`.
- Invalid arguments (non-UUID IDs, unknown enum values) fail the zod input schema before the handler runs and return `Input validation error: ...` with `isError: true`.
- Handler failures return `{ content: [{ type: "text", text: "Error ...: <message>" }], isError: true }` and are logged through `logError`.

## Security

- Access is scoped to one user ID set by whoever launches the process; there is no per-request authentication. Anyone who can start the server with a given `POSSESSIONS_USER_ID` reads that user's inventory.
- Reads are immediate; writes are only pending actions the user must confirm in the app.
- The server uses the same `DATABASE_URL` credentials as the app.
