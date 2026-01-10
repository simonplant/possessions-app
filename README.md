# Possessions.app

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

| Phase | Focus | Status |
|-------|-------|--------|
| 1 | Capture Foundation | Complete |
| 2 | Core Product | **In Progress** |
| 3 | Workflows (moving, storage, insurance) | Planned |
| 4 | Early Access | Planned |
| 5+ | Monetization, Native Apps, Platform | Future |

See [docs/PRODUCT.md](./docs/PRODUCT.md) for the full product specification and roadmap.

---

## Features

### Implemented

- **Smart Capture** — Photo upload with AI-powered item detection and categorization
- **Location Hierarchy** — Properties, rooms, containers (boxes, bins), and items
- **Container Management** — QR code scanning, seal/unseal workflows, batch packing
- **Search** — Natural language queries ("Where's my winter coat?")
- **Moving Workflow** — Projects, tasks, and checklists for relocations
- **Analytics** — Cost tracking, storage duration, value analysis
- **Insurance Documentation** — Policy management and coverage reports
- **PWA Support** — Installable, works offline

### Planned

- Bluetooth tracker integration (AirTag, Tile)
- NFC container tags
- Label printer support
- Estate planning workflows
- Multi-user households and family sharing
- API and AI agent integrations (MCP)

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router), TypeScript |
| Database | PostgreSQL 16, Drizzle ORM |
| Queue | BullMQ, Redis 7 |
| AI | Anthropic Claude API (Vision + Chat) |
| Styling | Tailwind CSS 4, shadcn/ui |
| PWA | Service Worker, Web Manifest |

---

## Quick Start

```bash
# Clone and install
git clone <repo-url>
cd possessions-app
npm install

# Configure environment
cp .env.example .env.local
# Add your ANTHROPIC_API_KEY

# Start services and database
npm run docker:up
npm run db:push

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to start.

For complete setup instructions, testing guides, and contribution workflows, see **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

---

## Documentation

| Document | Purpose |
|----------|---------|
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Development setup, testing, git workflow, CI/CD |
| [CLAUDE.md](./CLAUDE.md) | Technical reference for the codebase (services, APIs, patterns) |
| [docs/PRODUCT.md](./docs/PRODUCT.md) | Product specification, vision, roadmap, user stories |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture with C4 diagrams |
| [plan/definitions.md](./plan/definitions.md) | Definition of Ready, Definition of Done, team standards |
| [CLEAN_CODE_POLICY.md](./CLEAN_CODE_POLICY.md) | Code quality standards |

---

## Project Structure

```
src/
├── app/           # Next.js pages and API routes (55 endpoints)
├── components/    # React components (shadcn/ui + custom)
├── services/      # Business logic layer (12 services)
├── db/            # Database schema (Drizzle ORM)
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

## License

Private project.
