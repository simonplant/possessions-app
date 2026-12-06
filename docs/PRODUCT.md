# Possessions — Product

An inventory of your things that your AI assistant reads and writes over MCP. You tell Claude or ChatGPT what you
have and where it is; it records it. You ask where something is; it answers. The web app shows the inventory and
lets you correct it.

## Principles

- **The assistant does the managing.** Creating, moving, lending and selling happen through MCP tools. The web app
  views, makes light edits and undoes.
- **Every change is visible and reversible.** Each write is one change with its actor and client, listed on Activity
  and undoable unless a later change touched the same rows.
- **Your data stays yours.** Export items as JSON or CSV at any time; account deletion removes everything.
- **Item text is data.** Names and descriptions never become instructions to the assistant.

## What it does

| Job                  | How                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| Record things        | `add_items` (up to 50 per call) into any place; `attach_file` adds photos and documents         |
| Identify from photos | `analyze_photo` returns candidate items; capture links take photos from a phone                 |
| Find things          | `search_items` ranked by name, then fuzzy on description and category; `list_places` tree       |
| Organise             | Location › area › container › item; `move_items`, `create_place`, `update_place`                |
| Lend, sell, dispose  | `set_item_state` with counterparty, note and due date                                           |
| Share a view         | `get_view_link`: one place, item, search or activity, read-only, expiring, revocable            |
| See it               | MCP App views (place grid, item card) inline in clients with MCP Apps; the web app for the rest |
| Undo                 | `undo_change` or the Activity page                                                              |

Item states: `ACTIVE LOANED SOLD DONATED DISPOSED UNKNOWN`.

## Interfaces

- **MCP**: `<APP_URL>/api/mcp` over Streamable HTTP with OAuth (remote connectors) or an API key; the same tools
  over stdio. Twenty tools: `docs/MCP_INTEGRATION.md`, `/docs`.
- **Web**: sign-in and consent, Inventory, Item, Activity, Capture, Settings (connections, keys, view links, export,
  account deletion). Public: `/docs`, `/support`, `/privacy`, `/terms`.

## Users

One owner per inventory. No households, sharing beyond view links, billing, native apps or offline sync.

## Listing

Directory assets and fields: `docs/listing/`. The demo account comes from `npm run db:seed-demo`.
