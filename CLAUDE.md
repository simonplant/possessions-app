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
- **Styling**: Tailwind CSS 4 + shadcn/ui components
- **Icons**: Lucide React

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
- **ChatService** - Natural language queries with Claude
- **AnalyticsService** - Cost tracking, storage duration, value analytics
- **ValuationService** - Item value history and depreciation
- **InsuranceService** - Policy management and coverage analysis
- **DataCurrencyService** - Data quality and staleness scoring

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
│   │   ├── items/          # Items UI
│   │   ├── search/         # Search page
│   │   ├── settings/       # Settings page
│   │   └── moves/          # Moving projects UI
│   └── api/                # API routes
│       ├── properties/     # Properties endpoints
│       ├── containers/     # Containers endpoints
│       ├── locations/      # Locations endpoints
│       ├── items/          # Items endpoints
│       ├── moves/          # Moving endpoints
│       └── tasks/          # Task endpoints
├── components/
│   ├── ui/                 # shadcn/ui components (Button, Card, etc.)
│   ├── Navbar.tsx          # Top navigation bar
│   ├── BottomNav.tsx       # Mobile bottom navigation
│   ├── CameraCapture.tsx   # Photo capture component
│   └── ...                 # Other reusable components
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
    ├── utils.ts            # Utility functions (cn helper)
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
- Touch-optimized controls (44px minimum tap targets)
- CameraCapture component for photos
- Progressive enhancement
- Bottom navigation for mobile (BottomNav component)

### Component Library (shadcn/ui)
Located in `src/components/ui/`:
- **Button** - Primary actions with variants (default, outline, ghost, destructive)
- **Card** - Content containers (CardHeader, CardContent, CardTitle)
- **Badge** - Status indicators and tags
- **Input** - Form text inputs
- **Label** - Form field labels
- **Dialog** - Modal dialogs
- **DropdownMenu** - Navigation and action menus
- **Select** - Dropdown selects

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

---

## 📞 Need Help?

1. Check this CLAUDE.md file
2. Review CLEAN_CODE_POLICY.md
3. Check schema in `src/db/schema/`
4. Review existing services for patterns

**Remember**: Build clean, simple, production-ready features. Ask before adding complexity!
