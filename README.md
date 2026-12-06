# Possessions

An inventory your AI assistant reads and writes. Connect Claude, ChatGPT or Claude Code over MCP; tell it what you
own and where it is, ask it where things are. The web app shows the inventory, takes light edits and undoes any
change.

## Connect

The server URL is `<APP_URL>/api/mcp`.

| Client             | Add                                                                          |
| ------------------ | ---------------------------------------------------------------------------- |
| Claude.ai, Desktop | Customize → Connectors → Add custom connector → the URL; sign in and approve |
| ChatGPT            | Settings → Apps → Advanced → developer mode; create a connector with the URL |
| Claude Code        | `claude mcp add --transport http possessions <APP_URL>/api/mcp`, then `/mcp` |
| stdio              | `npm run mcp:server` with `POSSESSIONS_API_KEY` (a key from Settings)        |

Tools, scopes and limits: [docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md), or `/docs` on a running server.

## Self-host

Requires Node 26 and Docker.

```bash
npm install
cp .env.example .env.local   # AUTH_SECRET (openssl rand -base64 32), ANTHROPIC_API_KEY, SUPPORT_EMAIL
npm run docker:up            # Postgres on 127.0.0.1
npm run db:migrate
npm run build && npm start   # http://localhost:3000
```

Remote connectors need a public https origin: set `NEXT_PUBLIC_APP_URL` and `AUTH_URL` to it before `next build`.
`/privacy`, `/terms`, `/support` and `/docs` are public; `SUPPORT_EMAIL` is the contact they show.

## Develop

```bash
npm run dev                  # :3000
npm test                     # unit
npm run test:db              # Postgres suites
npm run test:e2e             # build + real server + MCP clients
npm run type-check && npm run lint
```

Process and conventions: [CLAUDE.md](./CLAUDE.md). Requirements: [docs/CONTRACT.md](./docs/CONTRACT.md).

| Document                                             | Purpose                         |
| ---------------------------------------------------- | ------------------------------- |
| [docs/PRODUCT.md](./docs/PRODUCT.md)                 | What it does                    |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)       | Containers, routes, data model  |
| [docs/MCP_INTEGRATION.md](./docs/MCP_INTEGRATION.md) | MCP tools, auth, apps           |
| [docs/EVALS.md](./docs/EVALS.md)                     | Agent eval results              |
| [docs/listing/](./docs/listing/)                     | Directory listing fields, shots |

## License

MIT. See [LICENSE](./LICENSE).
