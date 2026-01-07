# Claude Code Guide - Possessions App

**Project**: Personal inventory management with AI-powered features
**Stack**: Next.js 16, PostgreSQL, Redis, Drizzle ORM, Claude API
**Architecture**: Monolith with clear service boundaries
**Development**: Solo developer optimized with automated quality gates

---

## 📊 Current State

### Completed Features
✅ **Core Schema**: properties → locations → containers → items with history tracking
✅ **Moving Workflow**: Project and task management for moves
✅ **API Layer**: 20+ RESTful endpoints with authentication
✅ **UI Pages**: Properties, containers, and moving project management
✅ **Components**: CameraCapture, BatchItemReview

### Tech Stack
- **Framework**: Next.js 16 (App Router) with TypeScript
- **Database**: PostgreSQL 16 with Drizzle ORM
- **Queue**: BullMQ with Redis 7
- **AI**: Anthropic Claude API (Vision and Messages)
- **Styling**: Tailwind CSS 4

---

## 🗄️ Database Schema

### Core Hierarchy
```
User → Property → Location → Item
                         ↓
                   Container → Item
                         ↓
                  ItemHistory (audit log)

MovingProject → MovingTask
```

### Tables
- **properties** - Homes, storage units, offices (unified)
- **locations** - Fixed areas within properties (rooms, zones, shelves)
- **containers** - Movable storage units (boxes, bins, suitcases)
- **items** - Possessions with state tracking
- **item_history** - Immutable event log (append-only)
- **moving_projects** - Moving workflow tracking
- **moving_tasks** - Checklist items for moves

### Item States
`ACTIVE` | `PACKED` | `IN_TRANSIT` | `STORED` | `LOANED` | `UNKNOWN`

---

## 🏗️ Architecture

### Service Layer (`src/services/`)
Services handle all business logic:

- **InventoryService** - Properties, locations, containers, items CRUD
- **HistoryService** - Immutable event logging ("Truth Over Time")
- **MovingService** - Moving projects and tasks
- **VisionService** - Image analysis with Claude Vision API
- **SearchService** - Full-text search across items
- **ChatService** - Natural language queries with Claude

**Access via ServiceFactory**:
```typescript
const factory = ServiceFactory.getInstance();
const service = factory.getInventoryService();
```

### API Routes (`src/app/api/`)
Next.js API routes act as API Gateway:
- Authentication via NextAuth
- Request validation
- Service coordination
- `/api/properties` - Property management
- `/api/containers` - Container operations
- `/api/moves` - Moving workflow
- `/api/items/[id]/history` - Item history timeline

### Queue System (`src/lib/queue/`)
BullMQ handles async operations:
- **visionQueue** - Image analysis jobs
- **itemQueue** - Bulk operations
- **exportQueue** - Report generation

Workers run separately: `npm run workers`

---

## 🎯 What to Build Next

### Phase 3: Cost Tracking & Analytics
**Goal**: Help users understand storage costs and make informed decisions

**Tasks**:
1. Create `CostAnalyticsService`:
   - Calculate monthly costs across all properties
   - Track cost history over time
   - Generate cost reports by property/category
   - Alert on long-term storage (cost threshold)

2. Build API endpoints:
   - `GET /api/analytics/costs` - Cost breakdown and trends
   - `GET /api/analytics/storage-duration` - How long items stored
   - `GET /api/analytics/total-value` - Net worth calculation

3. Create UI pages:
   - `/analytics/costs` - Cost dashboard with charts
   - Property detail page enhancements (show monthly cost)

**Schema**: `monthlyCost` and `costStartDate` already in `properties` table

---

### Phase 4: Video & Offline

**Video Capture**:
- Walk through room recording video
- AI batch detection from video frames
- Extract multiple items from single video
- Create items + containers in batch

**Offline Mode**:
- PWA with service worker
- Sync queue for offline operations
- Local IndexedDB storage
- Background sync when online

---

### Phase 5: Advanced Features
- Enhanced search and filters
- AI-powered insights and recommendations
- PDF/CSV export capabilities
- Integration with moving companies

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

---

## 🔑 Key Patterns

### Creating Items with History
```typescript
await inventoryService.createItemWithHistory({
  itemData: { name, currentPropertyId, state: 'ACTIVE', ... },
  actorId: session.user.id,
  evidencePhotoUrl: 'https://...',
});
```

### Moving Items
```typescript
await inventoryService.moveItem({
  itemId,
  toPropertyId,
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

---

## 📝 Feature Flags

Control feature rollout in `.env.local`:

```bash
NEXT_PUBLIC_ENABLE_HISTORY=true      # Item history tracking
NEXT_PUBLIC_ENABLE_MOVES=true        # Moving workflow
NEXT_PUBLIC_ENABLE_VIDEO=false       # Video capture (Phase 4)
NEXT_PUBLIC_OFFLINE_MODE=false       # PWA offline (Phase 4)
```

---

## 🚫 Important Rules

### Clean Code Policy
⚠️ **This is a NEW prototype** - See `CLEAN_CODE_POLICY.md`

1. **NO backwards compatibility** unless explicitly requested
2. **NO legacy code** - clean, modern solutions only
3. **NO migration scripts** - this is not replacing an old system
4. **ASK FIRST** before adding compatibility layers

**Default**: Build clean, simple, production-ready code.

---

## 📂 Project Structure

```
src/
├── app/
│   ├── (app)/              # Authenticated pages
│   │   ├── properties/     # Properties UI
│   │   ├── containers/     # Containers UI
│   │   └── moves/          # Moving projects UI
│   └── api/                # API routes
│       ├── properties/     # Properties endpoints
│       ├── containers/     # Containers endpoints
│       ├── locations/      # Locations endpoints
│       ├── moves/          # Moving endpoints
│       └── tasks/          # Task endpoints
├── components/             # Reusable UI components
├── db/
│   ├── schema/             # Drizzle schema definitions
│   └── client.ts           # Database client
├── services/               # Business logic layer
│   ├── inventory/          # Core CRUD operations
│   ├── history/            # Event logging
│   ├── moving/             # Moving workflow
│   ├── vision/             # AI image analysis
│   ├── search/             # Search functionality
│   └── chat/               # Natural language queries
└── lib/
    ├── queue/              # BullMQ infrastructure
    ├── service-factory.ts  # Dependency injection
    └── feature-flags.ts    # Feature toggles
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
- Touch-optimized controls
- CameraCapture component for photos
- Progressive enhancement

### Component Library
- Tailwind CSS utility classes
- Lucide React icons
- Next.js Image optimization
- Client components for interactivity

---

## 📞 Need Help?

1. Check this CLAUDE.md file
2. Review CLEAN_CODE_POLICY.md
3. Check schema in `src/db/schema/`
4. Review existing services for patterns

**Remember**: Build clean, simple, production-ready features. Ask before adding complexity!
