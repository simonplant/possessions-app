# Possessions

Personal inventory: know what you own, where it is, and get it back when you need it.

## Features

- **AI capture**: photo → Claude identifies the item, category and value; confirm or save as draft. Voice entry.
- **Search**: full-text and fuzzy search across the inventory.
- **Locations**: locations → areas → containers → items, with a move history per item.
- **Labels**: QR container labels.
- **Your data**: CSV/JSON export, CSV import, backup and restore, account deletion.
- **MCP server**: query and update the inventory from Claude Desktop ([docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md)).

## Stack

| Layer | Technology                                               |
| ----- | -------------------------------------------------------- |
| App   | Next.js 16 (App Router), React 19, TypeScript 6, Node 26 |
| Data  | PostgreSQL 18, Drizzle ORM                               |
| AI    | Anthropic Claude (vision)                                |
| UI    | Tailwind CSS 4, shadcn/ui                                |

## Setup

Requires Node 26 and Docker.

```bash
npm install
cp .env.example .env.local   # set AUTH_SECRET (openssl rand -base64 32) and ANTHROPIC_API_KEY
npm run docker:up            # Postgres on 127.0.0.1
npm run db:migrate
npm run dev                  # http://localhost:3000
```

| Command                                 | Purpose                         |
| --------------------------------------- | ------------------------------- |
| `npm run db:studio`                     | Database viewer                 |
| `npm test`                              | Jest suite (no services needed) |
| `npm run type-check` / `lint` / `build` | CI checks                       |

## Structure

```
src/app/         pages and API routes
src/services/    business logic
src/db/schema/   Drizzle schema
src/lib/         middleware, storage, utilities
src/mcp/         MCP server
scripts/         DB backup/restore, seed data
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
