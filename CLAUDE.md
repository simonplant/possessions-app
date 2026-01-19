# Claude Code Guide - Possessions App

**Project**: Personal inventory management with AI-powered features
**Stack**: Next.js 16, PostgreSQL, Redis, Drizzle ORM, Claude API
**Architecture**: Monolith with clear service boundaries
**Development**: Solo developer optimized with automated quality gates

---

## 🎯 Strategic Direction (2026-01-19)

### AI-First UX Transformation

The plumbing is complete. Now transforming the app from a **tool** into an **assistant**.

**Philosophy**: Instead of "here are all the options", the app says "I'll handle this, just confirm"

**Priorities** (in order):
1. **AI-first capture**: Photo → AI fills → Confirm (10 second flow)
2. **Conversational search**: "Where is my passport?" not form filters
3. **Proactive AI alerts**: App tells you what needs attention (not passive dashboards)
4. **Guided workflows**: Step-by-step assistance, not forms
5. **Hide complexity**: Progressive disclosure for new users

**Execution Phases**:
- **Phase 1 - AI Core**: One-tap capture, item templates, smart location memory, conversational search
- **Phase 2 - AI Workflows**: Voice capture, moving assistant, insurance assistant
- **Phase 3 - AI Enrichment**: Receipt scanning, visual search, weekly insights, background enrichment

AI-first items are in `aishore/plan/backlog.json` (items prefixed with `AI-`).

---

## 📊 Current State

### Completed Features

✅ **Core Schema**: buildings → locations → containers → items with history tracking
✅ **Moving Workflow**: Project and task management for moves
✅ **API Layer**: 158 RESTful endpoints with authentication
✅ **UI Pages**: 44 pages covering inventory, analytics, insurance, and workflows
✅ **Components**: 48 custom components including scanning, capture, and workflow UIs
✅ **QR/Barcode/NFC Scanning**: Multiple identification methods for containers and items
✅ **PWA Support**: Service worker, manifest, install prompts, offline mode
✅ **Error Handling**: Centralized logging with error boundaries
✅ **Analytics**: Cost tracking, value analysis, data quality scoring
✅ **Insurance**: Policy management and coverage analysis
✅ **Item Workflows**: Verification, loans, selling, disposal, donations, draft items
✅ **Household Management**: Multi-user households with invitations
✅ **Storage Units**: Dedicated storage unit tracking with zones
✅ **Payments**: Stripe subscription and checkout integration
✅ **API Keys**: User-facing API authentication for integrations
✅ **Native Apps**: iOS/Android via Capacitor
✅ **Biometric Security**: Biometric authentication gates
✅ **Voice Capture**: Hands-free item addition via Web Speech API
✅ **Move Reminders**: Smart prompts as move date approaches with checklists
✅ **Location History**: Item journey tracking showing where items have been
✅ **Multi-select**: Bulk operations with long-press selection
✅ **Data Currency**: Staleness scoring and verification reminders
✅ **Sync Conflicts**: Offline/online conflict detection and resolution

### Tech Stack

- **Framework**: Next.js 16 (App Router) with TypeScript
- **Database**: PostgreSQL 16 with Drizzle ORM
- **Queue**: BullMQ with Redis 7
- **AI**: Anthropic Claude API (Vision and Messages)
- **Styling**: Tailwind CSS 4 + shadcn/ui components
- **Icons**: Lucide React
- **Scanning**: html5-qrcode, NFC Web API
- **Payments**: Stripe
- **Native**: Capacitor (iOS/Android)
- **Offline**: Dexie (IndexedDB)
- **PDF**: jsPDF + jspdf-autotable

---

## 🗄️ Database Schema

### Core Hierarchy

```
User → Building → Location → Item
                         ↓
                   Container → Item
                         ↓
                  ItemHistory (audit log)

MovingProject → MovingTask
InsurancePolicy → PolicyItem
Item → Valuation (history)
```

### Tables (24 schema files)

**Core Inventory:**
- **users** - User accounts, authentication, and subscription info
- **buildings** - Homes, storage units, offices (unified)
- **locations** - Fixed areas within buildings (rooms, zones, shelves)
- **containers** - Movable storage units (boxes, bins, suitcases)
- **items** - Possessions with state tracking
- **item_history** - Immutable event log (append-only)

**Workflows:**
- **moving_projects** - Moving workflow tracking
- **projects** - Capture projects workflow
- **pending_actions** - Action queue/workflow system
- **undo_operations** - Reversible operations (24h window)

**Financial & Insurance:**
- **valuations** - Item value history and depreciation tracking
- **insurance** - Insurance policies and coverage

**Multi-user:**
- **households** - Household management for shared inventory
- **auth** - Authentication tables (NextAuth accounts, sessions, tokens)

**Integrations:**
- **api_keys** - User-facing API key management
- **integrations** - Partner/analytics integration settings
- **deep_links** - Deep linking with analytics
- **trackers** - Bluetooth/GPS tracker management
- **product_cache** - Product database cache

**Search & Analytics:**
- **search_index** - Full-text search indexing
- **ai_analytics** - AI-powered analytics data

**ORM:**
- **relations** - Drizzle ORM relation definitions

### Item States

`DRAFT` | `ACTIVE` | `PACKED` | `IN_TRANSIT` | `STORED` | `LOANED` | `LISTED` | `SOLD` | `DONATED` | `DISPOSED` | `UNKNOWN`

- **DRAFT** - Item saved with minimal data, needs completion (photo-only capture)
- **ACTIVE** - Item is accessible in known location
- **PACKED** - Item is inside a closed container
- **IN_TRANSIT** - Item is moving between buildings
- **STORED** - Item is in long-term storage
- **LOANED** - Item is temporarily assigned to a person
- **LISTED** - Item is listed for sale
- **UNKNOWN** - User flagged "I can't find this"
- **SOLD** - Item was sold
- **DONATED** - Item was donated
- **DISPOSED** - Item was discarded/thrown away

---

## 🏗️ Architecture

### Service Layer (`src/services/`)

Services handle all business logic (47 services):

**Core Inventory:**
- **InventoryService** - Buildings, locations, containers, items CRUD
- **HistoryService** - Immutable event logging ("Truth Over Time")
- **MovingService** - Moving projects and tasks
- **PhotoService** - Photo upload and management
- **ProjectsService** - Capture projects workflow
- **RecentItemsService** - Recently accessed items

**AI & Vision:**
- **VisionService** - Image analysis with Claude Vision API
- **ChatService** - Natural language queries with Claude
- **CategorizationService** - AI-powered categorization
- **AiAnalyticsService** - AI-powered analytics

**Search & Data Quality:**
- **SearchService** - Full-text and semantic search
- **SearchIndexService** - Search index management
- **DataCurrencyService** - Data quality and staleness scoring
- **DuplicateDetectionService** - Find duplicate items
- **DuplicateMergeService** - Merge duplicate items
- **ReconciliationService** - Item reconciliation workflow

**Financial:**
- **ValuationService** - Item value history and depreciation
- **InsuranceService** - Policy management and coverage analysis
- **StripeService** - Payment and subscription management

**Multi-user:**
- **HouseholdService** - Household management and sharing
- **AccountDeletionService** - GDPR-compliant account deletion

**Scanning & Identification:**
- **BarcodeService** - Barcode lookup and product identification
- **NfcService** - NFC tag management
- **BluetoothService** - Bluetooth tracker integration
- **ProductLookupService** - Product database lookups
- **DeepLinkService** - Deep link handling and analytics

**Sync & Offline:**
- **SyncService** - Offline/online data synchronization
- **PendingActionService** - Pending action queue management

**Operations:**
- **CorrectionService** - Item correction and undo
- **UndoService** - Reversible operations (24h window)
- **AnalyticsService** - Cost tracking, storage duration, value analytics
- **ExportService** - Data export and reports
- **PdfReportService** - PDF report generation

**Integrations:**
- **ApiKeyService** - API key management
- **IntegrationService** - Third-party integrations
- **StorageUnitService** - Storage unit facility management
- **SeedService** - Database seeding for development

**Access via ServiceFactory**:

```typescript
const factory = ServiceFactory.getInstance();
const service = factory.getInventoryService();
```

### Service Statistics

- **47 services** in `src/services/`
- **Largest**: SyncService, InventoryService, CorrectionService
- Services accessed via ServiceFactory

### Service Dependencies

- All services receive Database instance via constructor
- VisionService and ChatService also require `ANTHROPIC_API_KEY`
- SyncService is a singleton (`getSyncService()`)

### API Routes (`src/app/api/`)

Next.js API routes act as API Gateway with 158 endpoints:

- Authentication via NextAuth
- Request validation via middleware
- Service coordination

**Core Resources:**

- `/api/buildings` - Building CRUD, `/api/buildings/[id]/locations` - Nested locations
- `/api/locations/[id]` - Location management
- `/api/containers` - Container CRUD, batch-create, seal/unseal, move
- `/api/items` - Item CRUD, bulk operations
- `/api/categories` - Category management

**Item Workflows:**

- `/api/items/[id]/move` - Move item to new location
- `/api/items/[id]/history` - Item history timeline
- `/api/items/[id]/verify` - Verification workflow
- `/api/items/[id]/loan`, `/return` - Loan management
- `/api/items/[id]/list`, `/unlist`, `/sold` - Selling workflow
- `/api/items/[id]/dispose`, `/donate` - Disposal tracking
- `/api/items/needs-verification` - Items needing verification
- `/api/pending-actions` - Pending action queue management

**Moving:**

- `/api/moves` - Moving projects CRUD
- `/api/moves/[id]/tasks` - Task management
- `/api/tasks/[id]/complete` - Task completion

**AI & Vision:**

- `/api/vision/analyze`, `/analyze-sync` - Image analysis
- `/api/chat` - Natural language queries

**Analytics & Insurance:**

- `/api/analytics/costs`, `/storage-duration`, `/total-value`
- `/api/insurance/policies`, `/coverage-gaps`, `/report`
- `/api/data-quality/score`, `/duplicates` - Data quality and duplicate detection
- `/api/valuations/trends`

**Scanning & Identification:**

- `/api/barcode` - Barcode lookup
- `/api/nfc/lookup`, `/link`, `/unlink` - NFC tag management
- `/api/products/lookup`, `/cache` - Product database integration
- `/api/trackers` - Bluetooth/GPS tracker management

**Multi-user & Households:**

- `/api/households` - Household CRUD
- `/api/households/[id]/members`, `/invitations`, `/activity` - Household management
- `/api/invitations/accept` - Accept household invitations

**Payments & Subscriptions:**

- `/api/stripe/checkout`, `/portal`, `/subscription`, `/webhook` - Stripe integration
- `/api/tier/limits` - Subscription tier limits

**Authentication:**

- `/api/auth/signup`, `/forgot-password`, `/reset-password` - Auth flows
- `/api/auth/is-oauth`, `/delete-account` - Account management
- `/api/api-keys` - API key management for integrations

**Storage Units:**

- `/api/storage-units` - Storage unit CRUD
- `/api/storage-units/[id]/zones`, `/deposit`, `/retrieve`, `/dashboard` - Unit operations

**Integrations:**

- `/api/integrations/analytics`, `/partners`, `/preferences` - Third-party integrations
- `/api/deep-links`, `/analytics`, `/templates` - Deep linking system

**Search:**

- `/api/search` - Full-text search
- `/api/search/index`, `/stats` - Search index management

**Public API (v1):**

- `/api/v1/buildings`, `/containers`, `/items`, `/locations` - External API
- `/api/v1/openapi` - OpenAPI specification

**Utilities:**

- `/api/upload` - File uploads with job status
- `/api/export` - Report generation
- `/api/seed` - Database seeding (dev)
- `/api/health` - Health check

### Queue System (`src/lib/queue/`)

BullMQ handles async operations:

- **visionQueue** - Image analysis jobs
- **itemQueue** - Bulk operations
- **exportQueue** - Report generation

Workers run separately: `npm run workers`

---

## 💻 Development Commands

### Setup

```bash
npm install                  # Install dependencies
cp .env.example .env.local  # Configure environment
npm run docker:up           # Start PostgreSQL + Redis
npm run db:push             # Push schema to database
```

### Daily Development

```bash
npm run dev        # Start dev server (http://localhost:3000)
npm run workers    # Start background workers (separate terminal)
npm run db:studio  # Database viewer (http://localhost:4983)
```

### Database

```bash
npm run db:push      # Push schema changes
npm run db:generate  # Generate migrations
npm run db:migrate   # Apply migrations
```

### Quality

```bash
npm run lint         # ESLint
npm run type-check   # TypeScript
npm run format       # Prettier
npm run build        # Production build
```

### Testing

```bash
npm run test         # Fast tests (~2s, no DB required)
npm run test:watch   # Watch mode for development
```

Tests run component and library tests only - no database needed. ~4300 tests in ~4 seconds.

### aiShore Commands

aiShore is a language-agnostic AI sprint orchestrator. Invoke directly via shell:

```bash
# Sprint Execution (1 item per sprint, adaptive complexity)
./aishore/bin/aishore.sh              # Run 1 adaptive sprint
./aishore/bin/aishore.sh --quick      # Fast mode: validation only, no code review
./aishore/bin/aishore.sh --review     # Force code review (even for XS/S items)
./aishore/bin/aishore.sh --full       # Full ceremony: design proposal + code review
./aishore/bin/aishore.sh --groom      # Standalone backlog grooming (no sprint)
./aishore/bin/aishore.sh --batch 5    # Run 5 sprints in sequence
./aishore/bin/aishore.sh --batch 10   # Run 10 sprints in sequence

# Metrics & Analysis
./aishore/bin/metrics.sh              # View sprint metrics (cycle time, velocity)

# Architecture Reviews (periodic)
./aishore/bin/architect.sh            # Read-only architecture review
./aishore/bin/architect.sh --update-docs  # Review and update CLAUDE.md
```

### aiShore v0.2 - AI Engineering Team

Language-agnostic sprint orchestrator: 3 agents, 4 gates, adaptive complexity based on item size.

**Team (3 agents):**

| Agent     | Model  | Responsibility                                        |
| --------- | ------ | ----------------------------------------------------- |
| Tech Lead | Opus   | Pre-flight, item selection, code review, sprint close |
| Developer | Opus   | Implements features following acceptance criteria     |
| Validator | Sonnet | Runs validation, checks AC, updates backlog           |

**Flow (4 gates):**

```
┌─────────────────────────────────────────────────────────────────┐
│  START (Tech Lead)                                              │
│  • Pre-flight check (Docker, tests, clean tree)                 │
│  • Select item + estimate size                                  │
│  • Quick-groom if no ready items                                │
└─────────────────────────────────────────────────────────────────┘
                              │
            ┌─────────────────┴─────────────────┐
            │ XS/S                         M/L/XL│
            ▼                                   ▼
┌────────────────────┐          ┌────────────────────────────────┐
│ IMPLEMENT          │          │ IMPLEMENT (+ design for L/XL)  │
│ (Developer)        │          │ (Developer)                    │
└────────────────────┘          └────────────────────────────────┘
            │                                   │
            │                      ┌────────────┘
            │                      ▼
            │              ┌──────────────────┐
            │              │ CODE REVIEW      │
            │              │ (Tech Lead)      │
            │              └──────────────────┘
            │                      │
            ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│  VALIDATE (Validator)                                           │
│  • Run type-check, lint, test                                   │
│  • Check acceptance criteria                                    │
│  • Update backlog on pass                                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  CLOSE (Tech Lead)                                              │
│  • Integration check                                            │
│  • Cycle time metrics                                           │
│  • Append to archive/sprints.jsonl                              │
│  • Mini retrospective                                           │
└─────────────────────────────────────────────────────────────────┘
```

**Adaptive Complexity (by item size):**

| Size | Flow                                                                 | Skip        |
| ---- | -------------------------------------------------------------------- | ----------- |
| XS/S | Start → Implement → Validate → Close                                 | Code review |
| M    | Start → Implement → Code Review → Validate → Close                   | -           |
| L/XL | Start → Design → Review → Implement → Code Review → Validate → Close | -           |

**Options:**

- `--quick`: Skip code review and AC check (validation only)
- `--review`: Force code review (even for XS/S)
- `--full`: Full ceremony (design + review)
- `--groom`: Standalone backlog grooming (no sprint)
- `--batch [N]`: Run N sprints in sequence (default: 5), auto-commit each
- `--auto-commit`: Auto-commit after successful sprint (no prompt)
- `--skip-preflight`: Skip environment check

---

## 📋 Backlog System

The `aishore/plan/` directory contains the prioritized backlog:

| File                    | Purpose                                                |
| ----------------------- | ------------------------------------------------------ |
| `backlog.json`          | **ACTIVE** - Work queue (~65 active items)             |
| `bugs.json`             | Bug fixes, tech debt (~49 active items)                |
| `icebox.json`           | Deferred/future ideas (~17 items)                      |
| `sprint.json`           | Active sprint state with metrics                       |
| `archive/done.jsonl`    | Completed items (append-only)                          |
| `archive/sprints.jsonl` | Sprint history (append-only, queryable)                |
| `definitions.md`        | DoR, DoD, sizing guide, and team standards             |

**Backlog Item Fields:**

- `id`, `title`, `description`, `steps`, `acceptanceCriteria`
- `status`: done/todo/in_progress
- `passes`: boolean (true when completed)
- `readyForSprint`: boolean (true when groomed and ready)
- `groomedAt`: ISO date of last grooming
- `groomingNotes`: Feedback from Product Owner

**Sprint Item Fields (in sprint.json):**

- `size`: T-shirt size estimate (XS/S/M/L/XL)
- `selectedAt`: When item was selected for sprint
- `startedAt`: When implementation began
- `completedAt`: When item passed acceptance
- `cycleTimeMinutes`: Calculated time from start to completion

**Priority Levels:**

- `must` (P0): Required for current phase
- `should` (P1): Important, not blocking
- `could` (P2): Nice to have
- `future` (P3): Long-term consideration

---

## 🔑 Key Patterns

### Creating Items with History

```typescript
await inventoryService.createItemWithHistory({
  itemData: { name, currentBuildingId, state: 'ACTIVE', ... },
  actorId: session.user.id,
  evidencePhotoUrl: 'https://...',
});
```

### Moving Items

```typescript
await inventoryService.moveItem({
  itemId,
  toBuildingId,
  toLocationId,
  actorId: session.user.id,
  evidencePhotoUrl: 'https://...',
  notes: 'Moved for renovation',
});
```

### Using Queues

```typescript
import { visionQueue } from '@/lib/queue/queues';

const job = await visionQueue.add('analyze-image', {
  imageUrl: 'https://...',
  userId: '123',
  itemId: '456',
});

// Client polls for results
const status = await job.getState();
const result = job.returnvalue;
```

### API Response Format

All API endpoints use a standardized response envelope:

```typescript
// Success responses - single resource or list
{ data: resource }           // GET /api/items/[id]
{ data: [resources] }        // GET /api/items

// Success with metadata
{ data: results, meta: { count, searchTimeMs } }  // GET /api/search
{ data: results, count: 10 }                       // GET /api/undo

// Action confirmations
{ success: true }                    // DELETE operations
{ success: true, message: '...' }    // With status message

// Error responses
{ error: 'Item not found' }                           // Simple error
{ error: 'Validation failed', code: 'INVALID_INPUT' } // With error code
```

**Consuming API responses:**

```typescript
// Frontend pattern - consistent data access
const response = await fetch('/api/items');
const { data } = await response.json();  // Always use response.data

// With metadata
const { data, meta } = await response.json();
console.log(`Found ${meta.count} results in ${meta.searchTimeMs}ms`);
```

### API Error Responses

```typescript
import { ApiError } from '@/lib/api/middleware';

// Throw structured errors
throw new ApiError(404, 'Item not found');
throw new ApiError(400, 'Invalid request body');

// Errors automatically formatted as JSON:
// { "error": "Item not found" }
```

---

## 📝 Feature Flags

Control feature rollout in `.env.local`:

```bash
NEXT_PUBLIC_ENABLE_HISTORY=true      # Item history tracking (ENABLE_HISTORY_TRACKING)
NEXT_PUBLIC_ENABLE_MOVES=true        # Moving workflow (ENABLE_MOVING_WORKFLOW)
NEXT_PUBLIC_ENABLE_VIDEO=false       # Video capture - Phase 4 (ENABLE_VIDEO_CAPTURE)
NEXT_PUBLIC_OFFLINE_MODE=false       # PWA offline - Phase 4 (OFFLINE_MODE)
```

Usage in code:

```typescript
import { isFeatureEnabled, FEATURES } from '@/lib/feature-flags';

// Check if feature is enabled
if (isFeatureEnabled('ENABLE_HISTORY_TRACKING')) {
  await historyService.logEvent(...);
}
```

---

## 🚫 Important Rules

### Clean Code Policy

⚠️ **This is a NEW prototype** - See `CONTRIBUTING.md#clean-code-policy`

1. **NO backwards compatibility** unless explicitly requested
2. **NO legacy code** - clean, modern solutions only
3. **NO migration scripts** - this is not replacing an old system
4. **ASK FIRST** before adding compatibility layers

**Default**: Build clean, simple, production-ready code.

---

## 📂 Project Structure

```
aishore/                    # AI Sprint Orchestrator (language-agnostic)
├── bin/                    # Executable scripts
│   ├── aishore.sh          # Sprint orchestrator v0.2
│   ├── architect.sh        # Architecture reviews
│   └── metrics.sh          # Sprint metrics analyzer
├── agents/                 # Agent prompts
│   ├── tech-lead.md        # Start, code review, close
│   ├── developer.md        # Feature implementation
│   ├── validator.md        # Validation, AC checking
│   └── architect.md        # Strategic reviews
├── plan/                   # Backlog and sprint state
│   ├── backlog.json        # ACTIVE - Work queue
│   ├── bugs.json           # Bug fixes, tech debt
│   ├── icebox.json         # Deferred/future ideas
│   ├── sprint.json         # Active sprint state
│   ├── definitions.md      # DoR, DoD, team standards
│   └── archive/            # done.jsonl, sprints.jsonl
├── lib/                    # Optional TypeScript libraries
│   ├── ac-compiler/        # AC Compiler (parser, classifier)
│   └── __tests__/          # Tests for lib code
└── README.md               # aiShore documentation

scripts/                    # Project-specific scripts
├── db-backup.sh
├── db-restore.sh
├── generate-icons.ts
├── generate-native-icons.ts
├── reset-password.ts
├── run-migration.ts
├── seed-data.ts
└── setup-test-db.ts

src/
├── app/
│   ├── (app)/              # Authenticated pages (37 pages)
│   │   ├── buildings/      # Buildings UI
│   │   ├── containers/     # Containers UI (including quick-create)
│   │   ├── items/          # Items UI
│   │   ├── search/         # Search page
│   │   ├── settings/       # Settings (general, api-tokens, integrations, subscription)
│   │   ├── moves/          # Moving projects UI
│   │   ├── analytics/      # Cost, value, data quality dashboards
│   │   ├── insurance/      # Policy management and reports
│   │   ├── chat/           # Natural language chat interface
│   │   ├── loans/          # Loaned items tracking
│   │   ├── selling/        # Items for sale
│   │   ├── verify/         # Verification workflow
│   │   ├── pending-actions/ # Pending actions workflow
│   │   ├── reconcile/      # Item reconciliation
│   │   ├── storage-units/  # Storage unit management
│   │   ├── error.tsx       # Page-level error boundary
│   │   └── __tests__/      # Page tests
│   ├── api/                # API routes (158 endpoints)
│   │   ├── buildings/      # Buildings endpoints
│   │   ├── containers/     # Containers (CRUD, batch, seal/unseal)
│   │   ├── locations/      # Locations endpoints
│   │   ├── items/          # Items (CRUD, workflows, bulk)
│   │   ├── moves/          # Moving endpoints
│   │   ├── tasks/          # Task endpoints
│   │   ├── analytics/      # Analytics endpoints
│   │   ├── insurance/      # Insurance endpoints
│   │   ├── vision/         # AI vision endpoints
│   │   ├── chat/           # Chat endpoint
│   │   ├── data-quality/   # Data quality endpoints
│   │   ├── valuations/     # Valuation endpoints
│   │   ├── households/     # Household management
│   │   ├── stripe/         # Payment endpoints
│   │   ├── storage-units/  # Storage unit endpoints
│   │   ├── api-keys/       # API key management
│   │   ├── barcode/        # Barcode lookup
│   │   ├── nfc/            # NFC tag endpoints
│   │   ├── trackers/       # Tracker endpoints
│   │   └── v1/             # Public API (versioned)
│   ├── global-error.tsx    # Global error boundary
│   └── __tests__/          # App-level tests
├── components/
│   ├── ui/                 # shadcn/ui (16 components)
│   ├── Navbar.tsx          # Top navigation bar
│   ├── BottomNav.tsx       # Mobile bottom navigation
│   ├── CameraCapture.tsx   # Photo capture component
│   ├── BatchItemReview.tsx # Batch item review
│   ├── BatchCaptureMode.tsx # Batch capture workflow
│   ├── BatchReviewScreen.tsx # Batch review UI
│   ├── QRScanner.tsx       # QR code scanning
│   ├── QRScanButton.tsx    # QR scan trigger button
│   ├── BarcodeScanner.tsx  # Barcode scanning
│   ├── NfcScanner.tsx      # NFC tag scanning
│   ├── NfcScanButton.tsx   # NFC scan trigger button
│   ├── BiometricGate.tsx   # Biometric auth gate
│   ├── BiometricLockScreen.tsx # Biometric lock UI
│   ├── CategoryPicker.tsx  # Category selection
│   ├── LocationPicker.tsx  # Location selection
│   ├── ContainerCard.tsx   # Container display card
│   ├── ContainerLabel.tsx  # Container label printing
│   ├── ItemCard.tsx        # Item display card
│   ├── SearchFilters.tsx   # Search filter controls
│   ├── ConfidenceIndicator.tsx # AI confidence display
│   ├── SyncStatusIndicator.tsx # Sync status display
│   ├── SyncPromptBanner.tsx # Sync prompt banner
│   ├── OfflineBanner.tsx   # Offline mode banner
│   ├── PendingActionsBadge.tsx # Pending actions count
│   ├── TrackerProximity.tsx # Tracker proximity display
│   ├── UpgradePrompt.tsx   # Subscription upgrade prompt
│   ├── KeyboardShortcutsHelp.tsx # Keyboard shortcuts help
│   ├── SkipLink.tsx        # Accessibility skip link
│   ├── ServiceWorkerRegistration.tsx # PWA registration
│   └── __tests__/          # Component tests
├── hooks/
│   └── usePWAInstall.ts    # PWA install prompt hook
├── db/
│   ├── schema/             # Drizzle schema (23 files)
│   └── client.ts           # Database client
├── services/               # Business logic (47 services)
│   ├── inventory/          # Core CRUD operations
│   ├── history/            # Event logging
│   ├── moving/             # Moving workflow
│   ├── vision/             # AI image analysis
│   ├── search/             # Search functionality
│   ├── search-index/       # Search index management
│   ├── chat/               # Natural language queries
│   ├── analytics/          # Cost and storage analytics
│   ├── ai-analytics/       # AI-powered analytics
│   ├── valuation/          # Value tracking
│   ├── insurance/          # Insurance management
│   ├── data-currency/      # Data quality scoring
│   ├── duplicate-detection/ # Duplicate detection
│   ├── duplicate-merge/    # Duplicate merging
│   ├── reconciliation/     # Item reconciliation
│   ├── sync/               # Offline/online sync
│   ├── photo/              # Photo management
│   ├── projects/           # Capture projects
│   ├── correction/         # Item correction
│   ├── categorization/     # AI categorization
│   ├── recent-items/       # Recent items tracking
│   ├── undo/               # Reversible operations
│   ├── pending-action/     # Pending actions
│   ├── household/          # Household management
│   ├── account-deletion/   # Account deletion
│   ├── stripe/             # Payment processing
│   ├── api-key/            # API key management
│   ├── barcode/            # Barcode lookup
│   ├── nfc/                # NFC management
│   ├── bluetooth/          # Bluetooth trackers
│   ├── product-lookup/     # Product database
│   ├── deep-link/          # Deep linking
│   ├── storage-unit/       # Storage units
│   ├── integration/        # Third-party integrations
│   ├── export/             # Data export
│   ├── pdf-report/         # PDF generation
│   └── seed/               # Database seeding
└── lib/
    ├── queue/              # BullMQ infrastructure
    ├── api/                # API middleware (withAuth, verifyOwnership)
    ├── auth/               # NextAuth configuration
    ├── service-factory.ts  # Dependency injection
    ├── utils.ts            # Utility functions (cn helper)
    ├── feature-flags.ts    # Feature toggles
    ├── error-logger.ts     # Centralized error logging
    ├── capture-performance.ts  # Performance monitoring
    ├── dexie/              # IndexedDB/offline storage
    └── test-utils/         # Testing utilities
```

---

## 🔍 Quick Reference

### Find Things

```bash
# Find schema tables
ls src/db/schema/

# Find services
ls src/services/

# Find API routes
find src/app/api -name "route.ts"

# Find UI pages
find src/app/\(app\) -name "page.tsx"
```

### Common Files

- Schema: `src/db/schema/*.ts`
- Services: `src/services/*/index.ts`
- API: `src/app/api/*/route.ts`
- UI: `src/app/(app)/*/page.tsx`

---

## 🎨 UI Patterns

### Mobile-First Design

- All pages responsive (mobile → tablet → desktop)
- Touch-optimized controls (44px minimum tap targets)
- CameraCapture component for photos
- Progressive enhancement
- Bottom navigation for mobile (BottomNav component)

### Component Library (shadcn/ui)

Located in `src/components/ui/` (16 components):

- **Avatar** - User avatars
- **Badge** - Status indicators and tags
- **Button** - Primary actions with variants (default, outline, ghost, destructive)
- **Card** - Content containers (CardHeader, CardContent, CardTitle)
- **Dialog** - Modal dialogs
- **DropdownMenu** - Navigation and action menus
- **Input** - Form text inputs
- **Kbd** - Keyboard shortcut display
- **Label** - Form field labels
- **Select** - Dropdown selects
- **Sheet** - Slide-out panels
- **Skeleton** - Loading placeholders
- **Sonner** - Toast notifications
- **Tabs** - Tabbed interfaces
- **Textarea** - Multi-line text inputs

### Styling Conventions

- Theme variables: `bg-background`, `text-foreground`, `text-muted-foreground`
- Spacing: `space-y-6` for page sections
- Typography: `tracking-tight` on headings
- Borders: `border` (uses theme color)
- Hover states: `hover:bg-accent/50`
- Accent backgrounds: `bg-primary/10`
- Error states: `text-destructive`

### Icons

- Lucide React icons throughout
- Consistent sizing: `h-4 w-4` (small), `h-5 w-5` (medium), `h-8 w-8` (large)
- Next.js Image optimization for photos

### Component Patterns

**Memoization for list items:**

```typescript
export const ItemCard = React.memo(function ItemCard(props: ItemCardProps) {
  // Component implementation
});
ItemCard.displayName = 'ItemCard';
```

**Loading states with Skeleton:**

```typescript
if (isLoading) {
  return <Skeleton className="h-24 w-full" />;
}
```

**Conventions:**

- Use `React.memo` for frequently-rendered list item components
- Always set `displayName` on memoized components for debugging
- Use Skeleton components for loading placeholders
- Export TypeScript interfaces for component props

---

## 📱 Scanning & Identification

### QR Code Scanning

Containers use QR codes with format: `possessions://container/{containerId}`

- **QRScanner** (`src/components/QRScanner.tsx`) - Camera-based QR scanner using html5-qrcode
- **QRScanButton** (`src/components/QRScanButton.tsx`) - Button to trigger scanner modal

```typescript
import { QRScanButton } from '@/components/QRScanButton';
<QRScanButton onScan={(containerId) => router.push(`/containers/${containerId}`)} />
```

### Barcode Scanning

Items can be identified via product barcodes (UPC, EAN, etc.):

- **BarcodeScanner** (`src/components/BarcodeScanner.tsx`) - Barcode scanning component
- Product lookup via `/api/barcode` endpoint

### NFC Tag Scanning

Containers and items can be linked to NFC tags:

- **NfcScanner** (`src/components/NfcScanner.tsx`) - NFC tag reader
- **NfcScanButton** (`src/components/NfcScanButton.tsx`) - NFC scan trigger
- Tag management via `/api/nfc/link`, `/unlink` endpoints

---

## 🌐 PWA Support

### Files

- `public/manifest.json` - PWA manifest configuration
- `public/sw.js` - Service worker with caching strategies
- `src/components/ServiceWorkerRegistration.tsx` - SW registration component
- `src/hooks/usePWAInstall.ts` - Install prompt management hook

### Caching Strategies

- **Cache-first**: Static assets (icons, images)
- **Network-first**: API calls, dynamic content

### Install Prompt

```typescript
import { usePWAInstall } from '@/hooks/usePWAInstall';

function InstallButton() {
  const { canInstall, promptInstall } = usePWAInstall();
  if (!canInstall) return null;
  return <Button onClick={promptInstall}>Install App</Button>;
}
```

---

## 🚨 Error Handling

### Error Logger (`src/lib/error-logger.ts`)

**All errors must use centralized logging** — never use bare `console.error()`.

```typescript
import { logError, logWarning, logCritical } from '@/lib/error-logger';

// In API routes - always include route and userAction
logError(error, {
  userId: session.user.id,
  route: '/api/items',
  userAction: 'createItem',
});

// In services - include component context
logError(error, {
  componentName: 'InventoryService',
  userAction: 'moveItem',
  metadata: { itemId, fromLocation, toLocation },
});

// Warnings for non-critical issues
logWarning('Cache miss, falling back to database', {
  route: '/api/search',
  metadata: { query },
});

// Critical for system-level failures
logCritical(error, {
  route: '/api/items',
  userAction: 'bulkImport',
  metadata: { affectedRecords: 150 },
});
```

### When to Use Each Level

| Level      | Use For                                          | Examples                                    |
| ---------- | ------------------------------------------------ | ------------------------------------------- |
| `warning`  | Expected failures, degraded functionality        | Network timeout, cache miss, rate limit hit |
| `error`    | Unexpected failures that affect single operation | Invalid input, missing resource, auth fail  |
| `critical` | System-wide issues requiring immediate attention | Database down, out of memory, data corruption |

### Context Fields

Always provide relevant context:

- `userId` - From session when available
- `route` - API route path (e.g., `/api/items/[id]`)
- `userAction` - What operation was attempted (e.g., `createItem`, `moveItem`)
- `componentName` - Service or component name
- `metadata` - Additional debugging data (IDs, counts, etc.)

### Component-Specific Logger

For services with many operations, create a bound logger:

```typescript
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'VisionService' });

// Later in the service
logger.error(error, { userAction: 'analyzeImage', metadata: { imageSize } });
logger.warning('Slow API response', { metadata: { responseTimeMs: 5000 } });
```

### Error Boundaries

- `src/app/(app)/error.tsx` - Page-level boundary
- `src/app/global-error.tsx` - Global boundary

Both integrate with error-logger for structured logging.

---

## ⚡ API Middleware

Located in `src/lib/api/middleware.ts`:

```typescript
import { withAuth, verifyOwnership, withErrorHandling } from '@/lib/api/middleware';

// Protect route with authentication
export const GET = withAuth(async (req, session) => {
  // session is guaranteed to exist
});

// Verify resource ownership (returns 404 if not owned - prevents enumeration)
const item = await verifyOwnership(session.user.id, 'item', itemId);

// Verify with explicit 403 (for admin scenarios)
const item = await verifyOwnershipExplicit(session.user.id, 'item', itemId);

// Wrap handler with error handling
export const POST = withErrorHandling(async (req) => {
  // Errors automatically logged and formatted
});
```

---

## 📞 Need Help?

1. Check this CLAUDE.md file
2. Review CLEAN_CODE_POLICY.md
3. Check schema in `src/db/schema/`
4. Review existing services for patterns

**Remember**: Build clean, simple, production-ready features. Ask before adding complexity!
