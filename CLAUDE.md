# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Claude Code Guide - Possessions App

**Project**: Personal inventory management with AI-powered features
**Stack**: Next.js 16, PostgreSQL, Redis, Drizzle ORM, Claude API
**Architecture**: Monolith with clear service boundaries

---

## Strategic Direction (2026-01-19)

**Philosophy**: Transform from a tool into an assistant. "I'll handle this, just confirm."

**Priorities**: AI-first capture → Conversational search → Proactive alerts → Guided workflows → Hide complexity

**Phases**:

- **Phase 1**: One-tap capture, item templates, smart location memory, conversational search
- **Phase 2**: Voice capture, moving assistant, insurance assistant
- **Phase 3**: Receipt scanning, visual search, weekly insights, background enrichment

AI items in `backlog/backlog.json` (prefixed `AI-`).

---

## Current State (2026-01-29)

### Completed Features

**Core**: Schema (locations→areas→containers→items), 272 API endpoints, 63 pages, 88 components, history tracking

**AI**: Vision analysis, chat queries, categorization, location suggestions, item templates, insurance gap detection

**Workflows**: Moving projects, verification, loans, selling, disposal, donations, draft items, reconciliation

**Scanning**: QR codes, barcodes, NFC read/write, Bluetooth label printing (Brother/DYMO)

**Multi-user**: Households, invitations, scoped permissions, sharing indicators

**Infrastructure**: PWA, offline sync, local backup/restore, Stripe payments, API keys, GCP deployment

**Native**: iOS/Android via Capacitor, biometric auth, voice capture

### Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript
- **Database**: PostgreSQL 18 + Drizzle ORM
- **Queue**: BullMQ + Redis 8
- **AI**: Anthropic Claude API (Vision + Messages)
- **Styling**: Tailwind CSS 4 + shadcn/ui
- **Native**: Capacitor, Dexie (IndexedDB)

---

## Database Schema

### Core Hierarchy

```
User → Location → Area → Item
                    ↓
              Container → Item
                    ↓
             ItemHistory (audit log)

MovingProject → MovingTask
InsurancePolicy → PolicyItem
Item → Valuation (history)
```

### Key Tables (38 schema files in `src/db/schema/`)

**Core**: users, locations, areas, containers, items, item_history (append-only)

**Workflows**: moving_projects, projects, pending_actions, undo_operations

**Financial**: valuations, insurance

**Multi-user**: households, resource_permissions, auth (NextAuth)

**Integrations**: api_keys, integrations, deep_links, trackers, product_cache

**Search**: search_index, ai_analytics, inventory_templates

### Item States

`DRAFT` | `ACTIVE` | `PACKED` | `IN_TRANSIT` | `STORED` | `LOANED` | `LISTED` | `SOLD` | `DONATED` | `DISPOSED` | `UNKNOWN`

- **DRAFT** - Minimal data, needs completion (photo-only capture)
- **ACTIVE** - Accessible in known location
- **PACKED** - Inside closed container
- **IN_TRANSIT** - Moving between locations
- **STORED** - Long-term storage
- **LOANED** - Temporarily with someone
- **LISTED/SOLD** - For sale / sold
- **DONATED/DISPOSED** - Given away / discarded
- **UNKNOWN** - Can't find this

---

## Architecture

### Service Layer (`src/services/`)

76 services accessed via ServiceFactory:

```typescript
const factory = ServiceFactory.getInstance();
const service = factory.getInventoryService();
```

**Core Inventory**: InventoryService, HistoryService, MovingService, PhotoService, ProjectsService, RecentItemsService, ConditionService, DocumentService

**AI & Vision**: VisionService, ChatService, CategorizationService, AiAnalyticsService, LocationSuggestionService, ItemTemplateService, InventoryTemplateService, CoverageGapService

**Search & Quality**: SearchService, SearchIndexService, DataCurrencyService, DuplicateDetectionService, DuplicateMergeService, ReconciliationService

**Financial**: ValuationService, InsuranceService, StripeService

**Multi-user**: HouseholdService, PermissionService, AccountDeletionService

**Scanning**: BarcodeService, NfcService, BluetoothService, BlePrinterService, ProductLookupService, DeepLinkService

**Sync & Offline**: SyncService (singleton via `getSyncService()`), PendingActionService, BackupService

**Operations**: CorrectionService, UndoService, AnalyticsService, ExportService, PdfReportService, BulkEditService, CsvImportService, ItemShareService

**Workflows**: AlertService, ArrivalVerificationService, LoadingVerificationService, MoveDayChecklistService

**Security**: BiometricService, PerformanceMonitoringService

**Integrations**: ApiKeyService, IntegrationService, StorageUnitService, SeedService

### API Routes (`src/app/api/`)

272 endpoints. Key patterns:

- `/api/{resource}` - CRUD operations
- `/api/{resource}/[id]/{action}` - Resource actions (move, verify, loan, etc.)
- `/api/v1/*` - Public API with OpenAPI spec

**Categories**: locations, areas, containers, items, moves, tasks, analytics, insurance, vision, chat, data-quality, valuations, households, stripe, storage-units, api-keys, barcode, nfc, trackers, search, inventory-templates, backup, restore

### Queue System (`src/lib/queue/`)

BullMQ queues: visionQueue, itemQueue, exportQueue. Workers: `npm run workers`

---

## Development Commands

### Setup

```bash
npm install && cp .env.example .env.local
npm run docker:up && npm run db:push
```

### Daily

```bash
npm run dev        # Dev server (localhost:3000)
npm run workers    # Background workers (separate terminal)
npm run db:studio  # Database viewer (localhost:4983)
```

### Database

```bash
npm run db:push      # Push schema
npm run db:generate  # Generate migrations
npm run db:migrate   # Apply migrations
```

### Quality

```bash
npm run lint && npm run type-check && npm run format && npm run build
```

### Testing

```bash
npm run test                           # ~4800 tests in ~6 seconds (no DB required)
npm run test:watch                     # Watch mode
npx jest path/to/file.test.ts          # Run a single test file
npx jest --testPathPattern="items"     # Run tests matching a pattern
npx jest -t "should create item"       # Run tests matching a name
```

Tests use Jest with `node` test environment. No database required — all tests mock the DB layer.

**Gotcha**: `jest.setup.js` suppresses all console output. Use `--silent=false` if you need to debug with `console.log`.

Test locations: `src/components/__tests__/`, `src/services/__tests__/unit/`, `src/app/**/__tests__/`, `src/lib/__tests__/`, `src/hooks/__tests__/`

**Test utilities** (`src/lib/test-utils/`): Use these instead of writing your own mocks.

- Pre-defined UUIDs: `TEST_USER_ID`, `TEST_ITEM_ID`, `TEST_LOCATION_ID`, etc.
- Request factories: `createMockRequest()`, `createGetRequest()`, `createPostRequest()`, etc.
- AI mocks: `mockClaudeVisionResponse()`, `mockClaudeChatResponse()`, `mockAnthropicSdk()`
- Session mock: `mockSession()` with 24-hour expiration

### Git

**Branches**: `feat/`, `fix/`, `chore/`

**Commits**: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`

**Hooks**: Pre-commit (lint, format, type-check), Pre-push (tests)

### Deployment

```bash
./scripts/gcp-setup.sh           # Initial GCP infrastructure
./scripts/gcp-redis-setup.sh     # Redis, PgBouncer, workers VM setup
./scripts/gcp-domain-setup.sh    # DNS and domain mapping
```

Push to `main` triggers automated deployment via `.github/workflows/deploy.yml`.

**Pipeline**: CI and Docker build run in parallel. Deploy syncs the workers
service file to the GCE VM, tags the image, and restarts the systemd service.

```
Push to main
    ├── CI (lint, type-check, test)
    └── Build Images (app + workers)
         ↓ (both must pass)
    DB Migrate → Deploy (Cloud Run + GCE workers)
```

**Workers build**: esbuild bundles `src/workers.ts` → `dist/workers.js`, runs
with `node` in a multi-stage Docker image with production deps only.

```bash
npm run build:workers    # Local esbuild bundle
```

### aiShore

```bash
.aishore/aishore run [N|ID]         # Run sprints (branch, commit, merge, push per item)
.aishore/aishore groom [--backlog]  # Groom bugs or features
.aishore/aishore review             # Architecture review
.aishore/aishore status             # Backlog overview
```

**Files**: `backlog/backlog.json` (features), `backlog/bugs.json` (tech debt), `backlog/sprint.json` (active)

---

## Key Patterns

### Creating Items

```typescript
await inventoryService.createItemWithHistory({
  itemData: { name, currentLocationId, state: 'ACTIVE', ... },
  actorId: session.user.id,
  evidencePhotoUrl: 'https://...',
});
```

### Moving Items

```typescript
await inventoryService.moveItem({
  itemId,
  toLocationId,
  toAreaId,
  actorId: session.user.id,
  evidencePhotoUrl: 'https://...',
});
```

### API Response Format

```typescript
// Success
{ data: resource }           // Single
{ data: [resources] }        // List
{ data, meta: { count } }    // With metadata
{ success: true }            // Action confirmation

// Error
{ error: 'Item not found' }
{ error: 'Validation failed', code: 'INVALID_INPUT' }
```

### API Middleware

```typescript
import { withAuth, verifyOwnership } from '@/lib/api/middleware';

export const GET = withAuth(async (req, session) => {
  const item = await verifyOwnership(session.user.id, 'item', itemId);
});
```

**Middleware composition**: `withAuthAndRateLimit(config, handler)` applies rate limiting **before** auth to prevent auth bypass.

**Two ownership strategies**:

- `verifyOwnership()` — returns 404 for both missing and unauthorized (security by obscurity, use by default)
- `verifyOwnershipExplicit()` — returns 404 for missing, 403 for unauthorized

---

## Feature Flags

```bash
NEXT_PUBLIC_ENABLE_HISTORY=true   # History tracking
NEXT_PUBLIC_ENABLE_MOVES=true     # Moving workflow
NEXT_PUBLIC_ENABLE_VIDEO=false    # Video capture (Phase 4)
NEXT_PUBLIC_OFFLINE_MODE=false    # PWA offline (Phase 4)
```

```typescript
import { isFeatureEnabled } from '@/lib/feature-flags';
if (isFeatureEnabled('ENABLE_HISTORY_TRACKING')) { ... }
```

---

## UI Patterns

### Styling

- Theme: `bg-background`, `text-foreground`, `text-muted-foreground`
- Spacing: `space-y-6` for sections
- Icons: Lucide React (`h-4 w-4` small, `h-5 w-5` medium, `h-8 w-8` large)
- shadcn/ui components in `src/components/ui/`

### Component Patterns

```typescript
// Memoize list items
export const ItemCard = React.memo(function ItemCard(props) { ... });
ItemCard.displayName = 'ItemCard';

// Loading states
if (isLoading) return <Skeleton className="h-24 w-full" />;
```

### Scanning

- QR: `possessions://container/{containerId}` format
- Barcode: Product lookup via `/api/barcode`
- NFC: Link/unlink via `/api/nfc/link`, `/unlink`

---

## Error Handling

**Use centralized logging** - never bare `console.error()`.

```typescript
import { logError, logWarning, logCritical } from '@/lib/error-logger';

logError(error, {
  userId: session.user.id,
  route: '/api/items',
  userAction: 'createItem',
  metadata: { itemId },
});
```

| Level      | Use For                          |
| ---------- | -------------------------------- |
| `warning`  | Expected failures, degraded func |
| `error`    | Single operation failures        |
| `critical` | System-wide issues               |

Error boundaries: `src/app/(app)/error.tsx`, `src/app/global-error.tsx`

---

## Gotchas

- **Build-time DB mock**: `src/db/client.ts` returns a no-op mock when `DATABASE_URL` is missing (during `next build`). Code that imports DB at module level won't fail at build time but won't execute queries either.
- **`SKIP_ENV_VALIDATION=true`**: Required for CI builds — without it, `next build` fails due to missing env vars.
- **AI model IDs**: Centralized in `src/lib/ai-models.ts`. Don't hardcode model strings elsewhere.
- **PgBouncer**: DB client uses `prepare: false` for compatibility with transaction pooling mode.

---

## Important Rules

### Clean Code Policy

1. **NO backwards compatibility** unless explicitly requested
2. **NO legacy code** - clean, modern solutions only
3. **NO migration scripts** - not replacing an old system
4. **ASK FIRST** before adding compatibility layers

**Default**: Build clean, simple, production-ready code.

---

## Quick Reference

```bash
ls src/db/schema/              # Schema tables
ls src/services/               # Services
find src/app/api -name "route.ts"     # API routes
find src/app/\(app\) -name "page.tsx" # UI pages
```

**Common paths**:

- Schema: `src/db/schema/*.ts`
- Services: `src/services/*/index.ts`
- API: `src/app/api/*/route.ts`
- UI: `src/app/(app)/*/page.tsx`

---

**Remember**: Build clean, simple, production-ready features. Ask before adding complexity!

## Sprint Orchestration (aishore)

AI sprint runner. Backlog lives in `backlog/`, tool lives in `.aishore/`. Run `.aishore/aishore help` for full usage.

After modifying `.aishore/` files, run `.aishore/aishore checksums` before committing.
