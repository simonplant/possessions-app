# Possessions.app

**The system of record for everything you own.**

Know what you have. Know where it is. Get it back when you need it.

---

## The Problem

People don't struggle because they own too much. They struggle because they **lose track** of what they own, where it is, and what to do with it — especially during moves, storage, insurance claims, and life transitions.

Spreadsheets fail. Note apps fail. "Inventory tools" fail. They assume perfect data entry, static locations, and users willing to maintain a catalog forever.

**That's not how real life works.**

## The Solution

Possessions.app is an AI-powered personal inventory that actually works:

- **Snap a photo** → AI fills in the details → Confirm in 10 seconds
- **Ask "Where's my passport?"** → Get an answer with photo proof
- **Moving?** → Guided workflow tracks every box from origin to destination
- **Insurance claim?** → Generate a PDF report with photos and values

Low maintenance between life events. Indispensable during them.

---

## Key Features

### AI-First Capture

Take a photo. That's it. Claude Vision identifies items, suggests categories, estimates values, and fills in details. You just confirm.

- Single item capture (< 10 seconds)
- Batch mode for rapid inventory (25 items in 15 minutes)
- Barcode scanning for instant product lookup
- Voice entry for hands-free addition
- Draft items save incomplete data — refine later or never

### Conversational Search

Stop scrolling through lists. Just ask:

- "Where's my camping gear?"
- "What's in my storage unit?"
- "Show me electronics worth over $500"
- "What haven't I verified in 6 months?"

Natural language queries return answers with photo evidence and confidence scores.

### Location Truth

Multi-location tracking with evidence:

- **Locations**: Homes, storage units, offices, vehicles
- **Areas**: Rooms, zones, shelves within locations
- **Containers**: Boxes, bins, suitcases — first-class objects with QR codes
- **History**: Every move logged with timestamp and photo proof

### Moving Workflow

Purpose-built for the most stressful life event:

- **Planning**: Checklists, supply lists, timeline
- **Packing**: Scan containers, track contents, print QR labels
- **Loading**: Verify items loaded, track high-value boxes
- **Transit**: Real-time container status
- **Unpacking**: Guided verification, missing item detection
- **Essentials Box**: Never lose your meds, chargers, or coffee maker

### Hardware Integration

Connect the physical and digital worlds:

- **QR Codes**: Print labels, scan to see contents instantly
- **NFC Tags**: Tap container to identify (read and write)
- **Bluetooth Trackers**: AirTag/Tile proximity for high-value items
- **Label Printers**: Brother/DYMO Bluetooth printing
- **Offline Mode**: Full functionality during moves when WiFi fails

### Insurance & Documentation

Be prepared before you need it:

- **Insurance Reports**: PDF with photos, values, serial numbers
- **Claim Packets**: Export bundle for loss events
- **Coverage Gap Analysis**: Flag high-value items missing documentation
- **Valuation Tracking**: Monitor depreciation over time

### Multi-User & Sharing

Possessions are rarely individual:

- **Households**: Share inventory with family
- **Permissions**: Viewer, editor, admin roles
- **Permission Scoping**: Share by location, collection, or single item
- **Activity History**: See who changed what

### Data You Control

Your data. Your rules. Forever.

- **Export Anytime**: CSV, PDF, JSON with full schema
- **Local Backup**: Full backup to device with restore
- **Delete Account**: One click, all data gone
- **No Lock-in**: We earn retention through value, not traps

---

## What Makes Us Different

| Capability                  | Possessions.app   | Sortly     | Home Inventory Apps |
| --------------------------- | ----------------- | ---------- | ------------------- |
| **Pricing**                 | One-time purchase | $74+/month | Free (limited)      |
| **AI Recognition**          | Core feature      | No         | No                  |
| **Natural Language Search** | Yes               | Basic      | No                  |
| **Moving Workflow**         | Purpose-built     | Generic    | No                  |
| **NFC/Bluetooth Hardware**  | Yes               | No         | No                  |
| **Offline Mode**            | Full              | Limited    | Varies              |
| **Data Export**             | Always free       | Paid tier  | Varies              |

---

## Tech Stack

| Layer     | Technology                           |
| --------- | ------------------------------------ |
| Framework | Next.js 16 (App Router), TypeScript  |
| Database  | PostgreSQL 18, Drizzle ORM           |
| Queue     | BullMQ, Redis 8                      |
| AI        | Anthropic Claude API (Vision + Chat) |
| Styling   | Tailwind CSS 4, shadcn/ui            |
| Native    | Capacitor (iOS/Android), PWA         |

**Scale**: 76 services, 272 API endpoints, 88 components, 63 pages, ~4800 tests

---

## Quick Start

```bash
# Clone and install
git clone https://github.com/simonplant/possessions-app.git
cd possessions-app
npm install

# Configure environment
cp .env.example .env.local
# Add your ANTHROPIC_API_KEY and database credentials

# Start infrastructure
npm run docker:up

# Initialize database
npm run db:push

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Required Environment Variables

| Variable            | Description                                 |
| ------------------- | ------------------------------------------- |
| `DATABASE_URL`      | PostgreSQL connection string                |
| `REDIS_URL`         | Redis connection string                     |
| `AUTH_SECRET`       | NextAuth secret (`openssl rand -base64 32`) |
| `ANTHROPIC_API_KEY` | Claude API key for AI features              |

---

## Documentation

| Document                                       | Purpose                            |
| ---------------------------------------------- | ---------------------------------- |
| [CLAUDE.md](./CLAUDE.md)                       | Technical reference for developers |
| [docs/PRODUCT.md](./docs/PRODUCT.md)           | Product specification and roadmap  |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture (C4 diagrams)  |
| [DEPLOYMENT.md](./DEPLOYMENT.md)               | Production deployment guide        |

---

## Development

```bash
npm run dev          # Start dev server
npm run workers      # Start background workers (separate terminal)
npm run db:studio    # Database viewer
npm run test         # Run tests (~4800 in ~6s)
npm run type-check   # TypeScript validation
npm run lint         # ESLint
npm run build        # Production build
```

### aiShore (AI Sprint Runner)

Automated development with AI agents. Run `.aishore/aishore help` for usage.

---

## Project Structure

```
src/
├── app/           # Next.js pages (63) and API routes (272)
├── components/    # React components (16 shadcn/ui + 88 custom)
├── services/      # Business logic (76 services)
├── db/            # Database schema (38 tables)
└── lib/           # Utilities, middleware, queues

.gcp/              # GCP configuration (Redis, workers service, Cloud Run)
scripts/           # Infrastructure setup scripts (GCP, Redis, DNS)
backlog/           # Sprint backlog, bugs, and definitions
docs/              # Product and architecture documentation
```

---

## Roadmap

### Completed

- Core inventory with AI capture
- Multi-location hierarchy
- Moving workflow with QR/NFC
- Conversational search
- Insurance documentation
- Household sharing with permissions
- Bluetooth label printing
- Local backup/restore
- Native apps (iOS/Android)
- Inventory templates (life stage cohorts)
- AI insurance gap detection
- Enhanced moving workflow integrations
- Accessibility improvements (WCAG)

### In Progress

- AirTag/Tile SDK integration
- Estate planning features
- Marketplace listing export
- Advanced AI (video sweep, visual search)

See [docs/PRODUCT.md](./docs/PRODUCT.md) for the full roadmap.

---

## Contributing

This is currently a solo project with AI-assisted development. See [CLAUDE.md](./CLAUDE.md) for development patterns and conventions.

---

## License

Proprietary. All rights reserved. See [LICENSE](./LICENSE).

---

<p align="center">
  <strong>All your stuff, managed — without the chaos.</strong>
</p>
