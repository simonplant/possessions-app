# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Possessions is a mobile-first web application for personal inventory management with AI-powered features. The app helps users track items across homes and storage units, manage moving logistics, and maintain documentation for insurance and estate planning.

## Architecture

### Monolith with Service Boundaries

The codebase follows a **monolith architecture** with clearly separated services that communicate through well-defined interfaces. This approach allows for:
- Single codebase deployment
- Clear service boundaries for future extraction if needed
- Dependency injection for testability
- Cloud-agnostic patterns

### Service Layer (`src/services/`)

Each service encapsulates specific business logic:

- **InventoryService** (`inventory/`) - CRUD operations for properties, locations, containers, and items with history tracking
- **HistoryService** (`history/`) - Immutable event logging for "Truth Over Time" item tracking
- **MovingService** (`moving/`) - Moving project management with task checklists (Phase 2)
- **VisionService** (`vision/`) - Image analysis using Claude Vision API to extract item information from photos
- **SearchService** (`search/`) - Full-text and filtered search across items with location-based queries
- **ChatService** (`chat/`) - Natural language interface for querying items using Claude API
- **IntegrationService** (`integration/`) - External API integrations (moving services, etc.)
- **OrchestratorService** (`orchestrator/`) - Coordinate multi-step workflows across services

Services are instantiated via **ServiceFactory** (`src/lib/service-factory.ts`) for centralized dependency injection.

### Database Schema (`src/db/schema/`)

Unified hierarchical model:

**Property → Location → Item**
**Property → Location → Container → Item**

Key schema files:
- `users.ts` - User accounts
- `properties.ts` - Unified properties (homes, storage units, offices)
- `locations.ts` - Fixed areas within properties (rooms, zones, shelves)
- `containers.ts` - Movable storage units (boxes, bins, suitcases)
- `items.ts` - Items with flexible attributes
- `item-history.ts` - Immutable event log (append-only audit trail)
- `moving-projects.ts` - Moving workflow with tasks
- `relations.ts` - Drizzle ORM relations between tables

Items track state (ACTIVE, PACKED, IN_TRANSIT, STORED, LOANED, UNKNOWN) with complete history.

### API Routes (`src/app/api/`)

Next.js API routes serve as the **API Gateway**, handling:
- Request validation
- Authentication (when implemented)
- Rate limiting (when implemented)
- Service coordination
- Response formatting

### Queue System (`src/lib/queue/`)

**BullMQ** with Redis handles asynchronous job processing:

- **visionQueue** - Image analysis jobs with Claude Vision API (high latency operations)
- **itemQueue** - Bulk operations on items (updates, deletes, moves)
- **exportQueue** - Report and export generation

Queue infrastructure:
- `connection.ts` - Redis connection for BullMQ
- `queues.ts` - Queue definitions and job type interfaces
- `workers.ts` - Worker implementations that process jobs
- `src/workers.ts` - Worker process entry point

Workers run in a separate process (`npm run workers`) and can scale independently from the web server.

## Development Commands

### Local Development

```bash
# Start PostgreSQL and Redis
npm run docker:up

# Push database schema (first time or after schema changes)
npm run db:push

# Start development server (http://localhost:3000)
npm run dev

# Start background workers (separate terminal)
npm run workers

# View database in Drizzle Studio (http://localhost:4983)
npm run db:studio
```

### Database Operations

```bash
# Generate migrations from schema changes
npm run db:generate

# Apply migrations to database
npm run db:migrate

# Push schema directly to database (development only)
npm run db:push

# Open Drizzle Studio database viewer
npm run db:studio
```

### Docker Commands

```bash
# Start PostgreSQL and Redis containers
npm run docker:up

# Stop all containers
npm run docker:down

# View all logs
npm run docker:logs

# View PostgreSQL logs only
npm run docker:logs:postgres

# View Redis logs only
npm run docker:logs:redis
```

### Code Quality

```bash
# Run ESLint
npm run lint

# Format code with Prettier
npm run format

# Check formatting without changes
npm run format:check

# TypeScript type checking
npm run type-check

# Production build
npm run build
```

## Database Schema Changes

When modifying the database schema:

1. Edit schema files in `src/db/schema/`
2. Run `npm run db:push` for quick iteration (development)
   - OR run `npm run db:generate` then `npm run db:migrate` for migration-based approach
3. Update TypeScript types are automatically inferred by Drizzle ORM

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

- `DATABASE_URL` - PostgreSQL connection string (default: `postgresql://possessions:possessions_dev@localhost:5432/possessions`)
- `REDIS_URL` - Redis connection string (default: `redis://localhost:6379`)
- `ANTHROPIC_API_KEY` - Claude API key for vision and chat features
- `NEXT_PUBLIC_APP_URL` - Application URL (default: `http://localhost:3000`)

## Key Implementation Patterns

### Service Usage in API Routes

```typescript
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const items = await inventoryService.getUserItems(userId);
```

### Database Access

Always use services for database operations rather than direct database access. Services handle business logic and maintain consistency.

### Queue Usage in API Routes

For long-running operations, use queues instead of processing synchronously:

```typescript
import { visionQueue } from '@/lib/queue/queues';

// Add job to queue
const job = await visionQueue.add('analyze-image', {
  imageUrl: 'https://...',
  userId: '123',
  itemId: '456',
});

// Return job ID to client
return { jobId: job.id };

// Client can poll for status
const job = await visionQueue.getJob(jobId);
const state = await job.getState(); // 'waiting', 'active', 'completed', 'failed'
const result = job.returnvalue; // Available when completed
```

### AI Features

- **Vision Service**: Analyzes images to extract item information (uses Claude Vision API)
- **Chat Service**: Provides natural language interface for querying inventory (uses Claude Messages API)

Both services require `ANTHROPIC_API_KEY` environment variable.

### Background Workers

Workers process queued jobs asynchronously. They run in a separate process and can be scaled independently:

```bash
# Start workers (in separate terminal)
npm run workers
```

Workers automatically retry failed jobs with exponential backoff. Monitor worker logs to see job processing in real-time.

## Technology Stack

- **Framework**: Next.js 16 (App Router) with TypeScript
- **Database**: PostgreSQL 16 with Drizzle ORM
- **Queue**: BullMQ with Redis 7
- **AI**: Anthropic Claude API (Vision and Messages)
- **Styling**: Tailwind CSS 4
- **Development**: Docker Compose for local PostgreSQL and Redis

## Project Structure

```
src/
├── app/                 # Next.js app router pages and API routes
│   ├── api/            # API endpoints (API Gateway layer)
│   └── ...             # Pages and layouts
├── db/                 # Database layer
│   ├── schema/         # Drizzle schema definitions
│   ├── migrations/     # Database migrations
│   └── client.ts       # Database client
├── services/           # Business logic services
│   ├── inventory/      # Item/home/storage CRUD
│   ├── vision/         # Image analysis
│   ├── search/         # Search functionality
│   ├── chat/           # Natural language queries
│   ├── integration/    # External APIs
│   └── orchestrator/   # Multi-service workflows
├── lib/                # Shared utilities
│   ├── queue/          # BullMQ queue infrastructure
│   │   ├── connection.ts   # Redis connection
│   │   ├── queues.ts       # Queue definitions
│   │   └── workers.ts      # Worker implementations
│   ├── service-factory.ts  # Dependency injection
│   ├── auth/           # Authentication utilities
│   ├── claude/         # Claude API helpers
│   └── utils/          # General utilities
├── middleware/         # Next.js middleware (auth, rate limiting)
├── types/              # Shared TypeScript types
└── workers.ts          # Worker process entry point
```

## First-Time Setup

1. Install dependencies: `npm install`
2. Copy environment file: `cp .env.example .env.local`
3. Add your Claude API key to `.env.local`
4. Start PostgreSQL and Redis: `npm run docker:up`
5. Initialize database: `npm run db:push`
6. Start development server: `npm run dev`
7. Start background workers (separate terminal): `npm run workers`
