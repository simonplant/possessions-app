# Directory listing

Fields for the Claude Connectors Directory and the ChatGPT app directory. `<APP_URL>` is the hosted origin.

| Field             | Value                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name              | Possessions                                                                                                                                                                                                                                    |
| Tagline           | Your inventory, managed by your assistant                                                                                                                                                                                                      |
| Description       | Keep track of what you own and where it is. Your assistant adds items, files photos and receipts, moves things between places, records loans and sales, and answers "where is it?". Every change is listed with who made it and can be undone. |
| Server URL        | `<APP_URL>/api/mcp` (Streamable HTTP, OAuth 2.1 with PKCE; CIMD and DCR)                                                                                                                                                                       |
| Documentation URL | `<APP_URL>/docs`                                                                                                                                                                                                                               |
| Privacy policy    | `<APP_URL>/privacy`                                                                                                                                                                                                                            |
| Terms             | `<APP_URL>/terms`                                                                                                                                                                                                                              |
| Support           | `<APP_URL>/support`; the email is the server's `SUPPORT_EMAIL`                                                                                                                                                                                 |
| Icon              | `<APP_URL>/icons/icon-512.png` (512×512 PNG, also in `serverInfo.icons`)                                                                                                                                                                       |
| Category          | Productivity                                                                                                                                                                                                                                   |
| Scopes            | `inventory:read`; `inventory:write` (optional at consent)                                                                                                                                                                                      |

## Tools

Every tool has a title and all four annotations. Read-only: `search_items`, `get_item`, `list_places`, `get_place`,
`get_history`, `inventory_summary`, `get_view_link`, `list_captures`. Write: `create_place`, `update_place`,
`delete_place`, `add_items`, `update_item`, `move_items`, `set_item_state`, `delete_item`, `attach_file`,
`undo_change`, `create_capture_link`. Open world: `attach_file` and `analyze_photo` (fetch an https URL).
Descriptions: `<APP_URL>/docs`.

## Test account

Credentials sign-in, no 2FA. On the host, with `DEMO_EMAIL` and `DEMO_PASSWORD` set:

```bash
npm run db:seed-demo
```

It deletes any existing account with that email (its keys and connections included) and seeds a home and a storage
unit with 25 items, 16 photos on 14 of them, one loan and one sale. Give reviewers `DEMO_EMAIL` and `DEMO_PASSWORD`
through the submission form; never commit them. Reseeding disconnects connected reviewers.

## Screenshots

MCP App views fed with real tool results for the demo account, 700 px wide:

| File                 | View                                       |
| -------------------- | ------------------------------------------ |
| `place-grid.png`     | `get_place` on Home › Garage               |
| `search-grid.png`    | `search_items` for "electronics"           |
| `item-card.png`      | `get_item` on Cordless drill, three photos |
| `item-card-dark.png` | the same in the host's dark theme          |
