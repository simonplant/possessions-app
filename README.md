# Possessions.app

![Node](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen)
![TypeScript](https://img.shields.io/badge/typescript-5.x-blue)
![License](https://img.shields.io/badge/license-private-lightgrey)

**All your stuff, managed — without the chaos.**

The canonical system of record for personal possessions — an app that bridges the physical and digital worlds, maintains location truth across spaces and generations, and delivers value through life-event workflows.

---

## The Problem

People don't struggle because they own too much. They struggle because they lose track of what they own, where it is, and what to do with it next — especially during life transitions.

Spreadsheets, note apps, and "inventory tools" fail because they assume static locations, perfect data entry, and users willing to maintain a catalog forever. That's not how real life works.

## The Solution

Possessions.app creates **digital twins** of your belongings with AI-assisted capture that takes seconds, not minutes. It tracks location truth across homes, storage units, and boxes. And it guides you through high-stakes moments — moves, insurance claims, estate planning — with workflows that reduce anxiety and prevent mistakes.

### Core Principles

- **AI does the tedious work** — Photo capture with automatic categorization, no manual data entry
- **Location truth** — Know where everything is, with evidence to prove it
- **Lifecycle platform** — From acquisition through storage, lending, selling, or bequeathing
- **Trust and longevity** — Built for decades, not transactions. Your data is always exportable.

---

## Current Status

**Phase 2: Core Product** — Building the complete inventory management foundation.

| Phase | Focus                                  | Status          |
| ----- | -------------------------------------- | --------------- |
| 1     | Capture Foundation                     | Complete        |
| 2     | Core Product                           | **In Progress** |
| 3     | Workflows (moving, storage, insurance) | Planned         |
| 4     | Early Access                           | Planned         |
| 5+    | Monetization, Native Apps, Platform    | Future          |

See [docs/PRODUCT.md](./docs/PRODUCT.md) for the full product specification and roadmap.

---

## Features

### Implemented

- **Smart Capture** — Photo upload with AI-powered item detection and categorization
- **Draft Items** — Quick photo-only capture for batch processing later
- **Location Hierarchy** — Properties, rooms, containers (boxes, bins), and items
- **Container Management** — QR/Barcode/NFC scanning, seal/unseal workflows, batch packing
- **Search** — Natural language queries ("Where's my winter coat?")
- **Moving Workflow** — Projects, tasks, and checklists for relocations
- **Storage Units** — Dedicated storage facility tracking with zones
- **Analytics** — Cost tracking, storage duration, value analysis, data quality scoring
- **Insurance Documentation** — Policy management and coverage reports
- **Multi-user Households** — Family sharing with invitations and activity tracking
- **Subscriptions** — Stripe-powered subscription tiers
- **API Keys** — User-facing API authentication for integrations
- **Public API (v1)** — RESTful API with OpenAPI specification
- **PWA Support** — Installable, works offline with sync
- **Native Apps** — iOS/Android via Capacitor

### Planned

- Bluetooth tracker integration (AirTag, Tile)
- Label printer support
- Estate planning workflows

---

## Tech Stack

| Layer     | Technology                           |
| --------- | ------------------------------------ |
| Framework | Next.js 16 (App Router), TypeScript  |
| Database  | PostgreSQL 16, Drizzle ORM           |
| Queue     | BullMQ, Redis 7                      |
| AI        | Anthropic Claude API (Vision + Chat) |
| Styling   | Tailwind CSS 4, shadcn/ui            |
| PWA       | Service Worker, Web Manifest         |

---

## Prerequisites

- **Node.js** >= 20.0.0
- **Docker** and Docker Compose (for PostgreSQL and Redis)
- **Anthropic API Key** ([get one here](https://console.anthropic.com/))

---

## Quick Start

```bash
# Clone and install
git clone <repo-url>
cd possessions-app
npm install

# Configure environment
cp .env.example .env.local
# Edit .env.local with your values (see Environment Variables below)

# Start services and database
npm run docker:up
npm run db:push

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to start.

For complete setup instructions, testing guides, and contribution workflows, see **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

---

## Environment Variables

| Variable              | Required | Description                                               |
| --------------------- | -------- | --------------------------------------------------------- |
| `DATABASE_URL`        | Yes      | PostgreSQL connection string                              |
| `REDIS_URL`           | Yes      | Redis connection string                                   |
| `AUTH_SECRET`         | Yes      | NextAuth secret (generate with `openssl rand -base64 32`) |
| `ANTHROPIC_API_KEY`   | Yes      | Claude API key for AI features                            |
| `NEXT_PUBLIC_APP_URL` | No       | App URL (defaults to `http://localhost:3000`)             |

Default values for local development are provided in `.env.example`.

---

## Documentation

| Document                                       | Purpose                                                         |
| ---------------------------------------------- | --------------------------------------------------------------- |
| [CONTRIBUTING.md](./CONTRIBUTING.md)           | Development setup, testing, git workflow, code standards        |
| [CLAUDE.md](./CLAUDE.md)                       | Technical reference for the codebase (services, APIs, patterns) |
| [docs/PRODUCT.md](./docs/PRODUCT.md)           | Product specification, vision, roadmap, user stories            |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture with C4 diagrams                            |
| [plan/definitions.md](./plan/definitions.md)   | Definition of Ready, Definition of Done, team standards         |

---

## Project Structure

```
src/
├── app/           # Next.js pages (37) and API routes (131 endpoints)
├── components/    # React components (16 shadcn/ui + 34 custom)
├── services/      # Business logic layer (37 services)
├── db/            # Database schema (23 tables, Drizzle ORM)
└── lib/           # Utilities, middleware, queues

plan/              # Backlog and sprint management
scripts/           # Automation (aiShore orchestrator, architect)
docs/              # Product and architecture documentation
```

---

## Automated Development (aiShore)

This project uses an AI engineering team for backlog implementation:

```bash
npm run aishore              # Run 1 adaptive sprint
npm run aishore:quick        # Fast mode (validation only)
npm run aishore:full         # Full ceremony (design + review)
npm run architect            # Run architecture review
```

See [CONTRIBUTING.md](./CONTRIBUTING.md#aishore-sprint-orchestrator) for details.

---

## Acknowledgments

Built with:

- [Next.js](https://nextjs.org/) — React framework
- [Drizzle ORM](https://orm.drizzle.team/) — TypeScript ORM
- [shadcn/ui](https://ui.shadcn.com/) — UI components
- [Tailwind CSS](https://tailwindcss.com/) — Styling
- [Anthropic Claude](https://www.anthropic.com/) — AI vision and chat
- [BullMQ](https://bullmq.io/) — Job queues

---

## License

Private project.
