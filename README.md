# Possessions

Personal inventory: know what you own, where it is, and get it back when you need it.

## Features

- **AI capture**: photo → Claude identifies the item, category and value; confirm or save as draft. Barcode lookup and voice entry.
- **Conversational search**: "Where's my camping gear?" answered with photos.
- **Locations**: locations → areas → containers → items, with a move history per item.
- **Moving**: planning, packing, loading, transit and unpacking verification; QR labels.
- **Hardware**: QR codes, NFC read/write, Brother/DYMO Bluetooth label printing.
- **Insurance**: PDF reports, coverage gap detection, valuation history.
- **Households**: shared inventory with scoped viewer/editor/admin permissions.
- **Your data**: CSV/PDF/JSON export, local backup and restore, account deletion.
- **Native**: iOS/Android via Capacitor; PWA.
- **MCP server**: query and update the inventory from Claude Desktop ([docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md)).

## Stack

| Layer  | Technology                                               |
| ------ | -------------------------------------------------------- |
| App    | Next.js 16 (App Router), React 19, TypeScript 6, Node 26 |
| Data   | PostgreSQL 18, Drizzle ORM                               |
| Queue  | BullMQ, Redis 8                                          |
| AI     | Anthropic Claude (vision + chat)                         |
| UI     | Tailwind CSS 4, shadcn/ui                                |
| Native | Capacitor 9                                              |

## Setup

Requires Node 26 and Docker.

```bash
npm install
cp .env.example .env.local   # set AUTH_SECRET (openssl rand -base64 32) and ANTHROPIC_API_KEY
npm run docker:up            # Postgres + Redis on 127.0.0.1
npm run db:push
npm run dev                  # http://localhost:3000
```

| Command                                 | Purpose                         |
| --------------------------------------- | ------------------------------- |
| `npm run workers`                       | Background job workers          |
| `npm run db:studio`                     | Database viewer                 |
| `npm test`                              | Jest suite (no services needed) |
| `npm run type-check` / `lint` / `build` | CI checks                       |

## Structure

```
src/app/         pages and API routes
src/services/    business logic
src/db/schema/   Drizzle schema
src/lib/         middleware, queues, utilities
src/mcp/         MCP server
scripts/         DB backup/restore, seed data, native icons
backlog/         feature and bug backlog
docs/            product, architecture, MCP, website brief
```

## Docs

| Document                                             | Purpose               |
| ---------------------------------------------------- | --------------------- |
| [CLAUDE.md](./CLAUDE.md)                             | Developer reference   |
| [docs/PRODUCT.md](./docs/PRODUCT.md)                 | Product specification |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)       | Architecture          |
| [docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md) | MCP server            |
| [docs/WEBSITE_BRIEF.md](./docs/WEBSITE_BRIEF.md)     | Marketing site brief  |

## License

Proprietary. See [LICENSE](./LICENSE).
