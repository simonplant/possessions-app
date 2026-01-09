# Technical Design Document

## Possessions - Personal Inventory Management App

**Version**: 2.0
**Last Updated**: January 2026
**Target Runtime**: Claude Code development

---

## 1. Architecture Overview

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      CLIENT (Mobile-First Web)                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Next.js    │  │   React UI   │  │  Tailwind    │          │
│  │   App Router │  │   Components │  │  CSS 4       │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ Internal API Routes
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   BACKEND (Next.js Monolith)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │  API Gateway │  │   Service    │  │  Background  │          │
│  │  (API Routes)│  │   Layer      │  │  Workers     │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
       ┌───────────┐   ┌───────────┐   ┌───────────┐
       │ PostgreSQL│   │   Redis   │   │ Claude AI │
       │ Database  │   │  (BullMQ) │   │   API     │
       │ (Drizzle) │   │   Queues  │   │  (Vision) │
       └───────────┘   └───────────┘   └───────────┘
```

### 1.2 Monolith with Service Boundaries

The codebase follows a **monolith architecture** with clearly separated services that communicate through well-defined interfaces. This approach allows for:

- Single codebase deployment
- Clear service boundaries for future extraction if needed
- Dependency injection for testability
- Cloud-agnostic patterns

### 1.3 Technology Stack

| Layer               | Technology              | Rationale                                       |
| ------------------- | ----------------------- | ----------------------------------------------- |
| **Framework**       | Next.js 16 (App Router) | Full-stack, TypeScript-native, great DX         |
| **Styling**         | Tailwind CSS 4          | Rapid UI development, responsive                |
| **Database**        | PostgreSQL 16           | Reliable, JSONB support for flexible attributes |
| **ORM**             | Drizzle ORM             | Type-safe, lightweight, great migrations        |
| **Queue**           | BullMQ + Redis 7        | Robust async job processing                     |
| **AI Vision**       | Anthropic Claude API    | Item recognition from photos                    |
| **AI Chat**         | Anthropic Claude API    | Natural language inventory queries              |
| **Dev Environment** | Docker Compose          | Local PostgreSQL and Redis                      |

### 1.4 Why This Stack?

- **Solo founder optimized**: Single codebase, single deployment
- **Claude Code friendly**: Next.js, TypeScript are well-understood
- **Type-safe throughout**: Drizzle ORM infers types from schema
- **Scalable workers**: BullMQ workers scale independently
- **Cloud-agnostic**: No vendor lock-in for database or queue

---

## 2. Service Layer Architecture

### 2.1 Service Overview

Each service encapsulates specific business logic in `src/services/`:

| Service                 | Path            | Responsibility                                      |
| ----------------------- | --------------- | --------------------------------------------------- |
| **InventoryService**    | `inventory/`    | CRUD for items, homes, rooms, storage units, boxes  |
| **VisionService**       | `vision/`       | Image analysis using Claude Vision API              |
| **SearchService**       | `search/`       | Full-text and filtered search with location queries |
| **ChatService**         | `chat/`         | Natural language interface using Claude API         |
| **IntegrationService**  | `integration/`  | External API integrations (moving services, etc.)   |
| **OrchestratorService** | `orchestrator/` | Coordinate multi-step workflows across services     |

### 2.2 Service Factory Pattern

Services are instantiated via **ServiceFactory** for centralized dependency injection:

```typescript
// src/lib/service-factory.ts
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const items = await inventoryService.getUserItems(userId);
```

### 2.3 API Gateway Layer

Next.js API routes (`src/app/api/`) serve as the **API Gateway**, handling:

- Request validation
- Authentication (when implemented)
- Rate limiting (when implemented)
- Service coordination
- Response formatting

---

## 3. Data Model

### 3.1 Entity Relationship Diagram

The app supports two hierarchical paths for organizing items:

```
                    ┌─────────────┐
                    │    User     │
                    └─────────────┘
                          │
           ┌──────────────┴──────────────┐
           ▼                             ▼
    ┌─────────────┐               ┌─────────────┐
    │    Home     │               │Storage Unit │
    └─────────────┘               └─────────────┘
           │                             │
           ▼                             ▼
    ┌─────────────┐               ┌─────────────┐
    │    Room     │               │     Box     │
    └─────────────┘               └─────────────┘
           │                             │
           └──────────────┬──────────────┘
                          ▼
                   ┌─────────────┐
                   │    Item     │
                   │   (status)  │
                   └─────────────┘
```

**Two main paths:**

1. **Home path**: User → Home → Room → Item
2. **Storage path**: User → Storage Unit → Box → Item

### 3.2 Database Schema

Schema files are located in `src/db/schema/`:

| File           | Purpose                              |
| -------------- | ------------------------------------ |
| `users.ts`     | User accounts                        |
| `homes.ts`     | Homes and rooms                      |
| `storage.ts`   | Storage units and boxes              |
| `items.ts`     | Items with flexible attributes       |
| `relations.ts` | Drizzle ORM relations between tables |

#### Item Status Values

Items track status to support moving workflows:

- `in_home` - Item is in a home/room
- `in_storage` - Item is in a storage unit/box
- `packed` - Item has been packed for moving
- `in_transit` - Item is being moved
- Additional statuses as needed

#### Flexible Attributes

Items use JSONB columns for:

- Dimensions (width, height, depth)
- Weight
- AI-extracted data from photos
- Custom user attributes

### 3.3 Database Operations

Always use services for database operations rather than direct database access. Services handle business logic and maintain consistency.

```typescript
// ✅ Correct: Use service layer
const inventoryService = factory.getInventoryService();
const items = await inventoryService.getUserItems(userId);

// ❌ Incorrect: Direct database access in routes
const items = await db.select().from(items).where(...);
```

---

## 4. Queue System

### 4.1 Overview

**BullMQ** with Redis handles asynchronous job processing for high-latency operations.

Queue infrastructure is located in `src/lib/queue/`:

| File            | Purpose                                   |
| --------------- | ----------------------------------------- |
| `connection.ts` | Redis connection for BullMQ               |
| `queues.ts`     | Queue definitions and job type interfaces |
| `workers.ts`    | Worker implementations that process jobs  |

### 4.2 Queue Types

| Queue           | Purpose              | Use Case                               |
| --------------- | -------------------- | -------------------------------------- |
| **visionQueue** | Image analysis jobs  | Claude Vision API calls (high latency) |
| **itemQueue**   | Bulk item operations | Updates, deletes, moves                |
| **exportQueue** | Report generation    | Export and report generation           |

### 4.3 Queue Usage in API Routes

For long-running operations, use queues instead of processing synchronously:

```typescript
import { visionQueue } from '@/lib/queue/queues';

// Add job to queue
const job = await visionQueue.add('analyze-image', {
  imageUrl: 'https://...',
  userId: '123',
  itemId: '456',
});

// Return job ID to client for polling
return { jobId: job.id };
```

Client can poll for job status:

```typescript
const job = await visionQueue.getJob(jobId);
const state = await job.getState(); // 'waiting', 'active', 'completed', 'failed'
const result = job.returnvalue; // Available when completed
```

### 4.4 Worker Process

Workers run in a separate process and can scale independently from the web server:

```bash
# Start workers (in separate terminal)
npm run workers
```

Entry point: `src/workers.ts`

Workers automatically retry failed jobs with exponential backoff.

---

## 5. AI Integration

### 5.1 AI Services

| Service           | API                 | Purpose                                           |
| ----------------- | ------------------- | ------------------------------------------------- |
| **VisionService** | Claude Vision API   | Analyze images to extract item information        |
| **ChatService**   | Claude Messages API | Natural language interface for querying inventory |

Both services require `ANTHROPIC_API_KEY` environment variable.

### 5.2 Vision Processing Flow

```
User uploads photo
        │
        ▼
┌─────────────────┐
│ API receives    │
│ image upload    │
└─────────────────┘
        │
        ▼
┌─────────────────┐
│ Add job to      │
│ visionQueue     │
└─────────────────┘
        │
        ▼
┌─────────────────┐
│ Worker processes│
│ via Claude API  │
└─────────────────┘
        │
        ▼
┌─────────────────┐
│ Extract items,  │
│ store results   │
└─────────────────┘
        │
        ▼
┌─────────────────┐
│ Client polls    │
│ for completion  │
└─────────────────┘
```

### 5.3 Chat Interface

The ChatService provides natural language querying:

```typescript
// Example queries handled by ChatService:
// "Where is my coffee maker?"
// "What's in Box 12?"
// "Show me all items in the garage"
// "What did I pack in the kitchen boxes?"
```

---

## 6. Project Structure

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

---

## 7. Development Setup

### 7.1 Prerequisites

- Node.js >= 18
- npm >= 9
- Docker Desktop (for PostgreSQL and Redis)

### 7.2 Environment Variables

Copy `.env.example` to `.env.local` and configure:

```bash
# Database
DATABASE_URL=postgresql://possessions:possessions_dev@localhost:5432/possessions

# Redis (for BullMQ queues)
REDIS_URL=redis://localhost:6379

# AI Features
ANTHROPIC_API_KEY=your_claude_api_key_here

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 7.3 First-Time Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy environment file
cp .env.example .env.local

# 3. Add your Claude API key to .env.local

# 4. Start PostgreSQL and Redis
npm run docker:up

# 5. Initialize database
npm run db:push

# 6. Start development server
npm run dev

# 7. Start background workers (separate terminal)
npm run workers
```

---

## 8. Development Commands

### 8.1 Local Development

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

### 8.2 Database Operations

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

### 8.3 Docker Commands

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

### 8.4 Code Quality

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

---

## 9. Database Schema Changes

When modifying the database schema:

1. Edit schema files in `src/db/schema/`
2. For development iteration:
   ```bash
   npm run db:push
   ```
3. For migration-based approach:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
4. TypeScript types are automatically inferred by Drizzle ORM (no manual type updates needed)

---

## 10. Key Implementation Patterns

### 10.1 Service Usage in API Routes

```typescript
// src/app/api/items/route.ts
import { ServiceFactory } from '@/lib/service-factory';

export async function GET(request: Request) {
  const factory = ServiceFactory.getInstance();
  const inventoryService = factory.getInventoryService();

  const userId = await getUserId(request); // From auth
  const items = await inventoryService.getUserItems(userId);

  return Response.json({ data: items });
}
```

### 10.2 Queue Job Processing

```typescript
// Adding a vision analysis job
import { visionQueue } from '@/lib/queue/queues';

export async function POST(request: Request) {
  const { imageUrl, itemId } = await request.json();
  const userId = await getUserId(request);

  const job = await visionQueue.add('analyze-image', {
    imageUrl,
    userId,
    itemId,
  });

  return Response.json({
    jobId: job.id,
    status: 'queued',
  });
}
```

### 10.3 Polling for Job Status

```typescript
// Client-side polling
async function pollJobStatus(jobId: string) {
  const response = await fetch(`/api/jobs/${jobId}`);
  const { state, result } = await response.json();

  if (state === 'completed') {
    return result;
  } else if (state === 'failed') {
    throw new Error('Job failed');
  }

  // Continue polling
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return pollJobStatus(jobId);
}
```

---

## 11. Testing Strategy

### 11.1 Test Priorities for MVP

| Priority | Type                  | Coverage        |
| -------- | --------------------- | --------------- |
| P0       | Manual testing        | All user flows  |
| P1       | Service unit tests    | Business logic  |
| P1       | API endpoint tests    | CRUD operations |
| P1       | Search accuracy tests | Query matching  |
| P2       | Queue/worker tests    | Job processing  |
| P3       | E2E tests             | Critical paths  |

### 11.2 Service Testing

Services can be tested in isolation using dependency injection:

```typescript
// Mock database client for testing
const mockDb = createMockDb();
const inventoryService = new InventoryService(mockDb);

// Test service methods
const items = await inventoryService.getUserItems('test-user-id');
expect(items).toHaveLength(5);
```

---

## 12. Security Considerations

### 12.1 Authentication Flow

1. User authenticates (implementation pending)
2. JWT token issued
3. Token included in API requests
4. API routes validate token via middleware
5. User ID extracted for service calls

### 12.2 Data Isolation

All service methods require `userId` parameter to ensure data isolation:

```typescript
// Services always filter by userId
async getUserItems(userId: string): Promise<Item[]> {
  return this.db
    .select()
    .from(items)
    .where(eq(items.userId, userId));
}
```

### 12.3 API Security (Future)

- Rate limiting via Next.js middleware
- Input validation on all endpoints
- CORS configuration for production

---

_Technical Design Document v2.0 | Updated to reflect implemented architecture_
