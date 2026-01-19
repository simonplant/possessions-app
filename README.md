# Possessions.app

Personal inventory management with AI-powered capture and life-event workflows.

## Tech Stack

| Layer     | Technology                           |
| --------- | ------------------------------------ |
| Framework | Next.js 16 (App Router), TypeScript  |
| Database  | PostgreSQL 16, Drizzle ORM           |
| Queue     | BullMQ, Redis 7                      |
| AI        | Anthropic Claude API (Vision + Chat) |
| Styling   | Tailwind CSS 4, shadcn/ui            |
| Native    | Capacitor (iOS/Android), PWA         |

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run docker:up
npm run db:push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable            | Required | Description                                               |
| ------------------- | -------- | --------------------------------------------------------- |
| `DATABASE_URL`      | Yes      | PostgreSQL connection string                              |
| `REDIS_URL`         | Yes      | Redis connection string                                   |
| `AUTH_SECRET`       | Yes      | NextAuth secret (generate with `openssl rand -base64 32`) |
| `ANTHROPIC_API_KEY` | Yes      | Claude API key for AI features                            |

## Project Structure

```
src/
├── app/           # Next.js pages (44) and API routes (158 endpoints)
├── components/    # React components (16 shadcn/ui + 48 custom)
├── services/      # Business logic layer (47 services)
├── db/            # Database schema (24 tables)
└── lib/           # Utilities, middleware, queues

aishore/           # AI sprint orchestrator
├── bin/           # aishore.sh, architect.sh, metrics.sh
├── agents/        # Agent prompts
└── plan/          # Backlog and sprint state

docs/              # Architecture and product documentation
```

## Documentation

| Document                                           | Purpose                                           |
| -------------------------------------------------- | ------------------------------------------------- |
| [CLAUDE.md](./CLAUDE.md)                           | Technical reference (services, APIs, patterns)    |
| [CONTRIBUTING.md](./CONTRIBUTING.md)               | Development setup, testing, code standards        |
| [docs/PRODUCT.md](./docs/PRODUCT.md)               | Product specification and roadmap                 |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)     | System architecture with C4 diagrams              |
| [aishore/plan/definitions.md](./aishore/plan/definitions.md) | DoR, DoD, sizing guide                  |

## aiShore Commands

```bash
./aishore/bin/aishore.sh              # Run 1 adaptive sprint
./aishore/bin/aishore.sh --batch 5    # Run 5 sprints in sequence
./aishore/bin/aishore.sh --quick      # Fast mode (validation only)
./aishore/bin/aishore.sh --full       # Full ceremony (design + review)
./aishore/bin/aishore.sh --groom      # Standalone backlog grooming
./aishore/bin/architect.sh            # Architecture review
./aishore/bin/metrics.sh              # Sprint metrics
```

## License

Private project.
