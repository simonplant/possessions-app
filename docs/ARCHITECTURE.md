# Architecture Documentation

This document provides a high-level overview of the Possessions application architecture using the C4 Model and Mermaid.js diagrams.

## System Overview

Possessions is a mobile-first web application for personal inventory management with AI-powered features. It helps users track items across homes and storage units, manage moving logistics, and maintain documentation for insurance and estate planning.

The application follows a **monolith architecture** with clearly separated service boundaries, allowing for single-codebase deployment while maintaining the flexibility to extract services if needed in the future.

---

## C4 Model - Level 2: Container Diagram

The following diagram shows the high-level containers (applications, databases, and external services) and how they interact:

```mermaid
C4Context
    title Container Diagram - Possessions Application

    Person(user, "User", "Personal inventory manager")

    System_Boundary(app, "Possessions Application") {
        Container(webapp, "Next.js Web Application", "Next.js 16, React 19", "Serves web UI and API routes. Handles authentication, routing, and request coordination.")
        Container(workers, "Worker Process", "TypeScript, BullMQ", "Background job processor for AI vision analysis, batch operations, and exports.")
        ContainerDb(postgres, "PostgreSQL Database", "PostgreSQL 16", "Stores users, items, homes, rooms, storage units, boxes, and inventory data.")
        ContainerDb(redis, "Redis", "Redis 7", "Message queue backend for BullMQ workers. Manages job queues for vision processing, item operations, and exports.")
    }

    System_Ext(claude, "Anthropic Claude API", "External AI service for vision analysis and chat functionality.")

    Rel(user, webapp, "Uses", "HTTPS")
    Rel(webapp, postgres, "Reads from and writes to", "SQL")
    Rel(webapp, redis, "Enqueues jobs", "Redis Protocol")
    Rel(workers, redis, "Consumes jobs from", "Redis Protocol")
    Rel(workers, postgres, "Reads from and writes to", "SQL")
    Rel(workers, claude, "Calls", "HTTPS/REST")
    Rel(webapp, claude, "Calls", "HTTPS/REST")
```

### Container Responsibilities

#### Next.js Web Application

- **Purpose**: Serves as both frontend (React) and API Gateway
- **Responsibilities**:
  - Render React components for UI
  - Handle authentication via NextAuth.js
  - Process API requests and route to appropriate services
  - Enqueue background jobs to Redis queues
  - Serve static assets and handle image uploads

#### Worker Process

- **Purpose**: Process background jobs asynchronously
- **Responsibilities**:
  - Process vision analysis jobs (image analysis via Claude)
  - Execute batch item operations (updates, deletes, moves)
  - Generate exports (CSV, PDF, JSON)
  - Update database with processed results

#### PostgreSQL Database

- **Purpose**: Primary data store
- **Stores**:
  - User accounts and authentication data
  - Items with hierarchical location tracking (homes → rooms, storage units → boxes)
  - Item metadata (categories, values, dimensions, images)
  - AI-extracted data from vision analysis
  - Item history and state changes

#### Redis

- **Purpose**: Message queue and job scheduling
- **Used by**:
  - BullMQ for job queues (vision, item operations, exports)
  - Queue persistence and retry logic
  - Job status tracking

#### Anthropic Claude API (External)

- **Purpose**: AI-powered features
- **Used for**:
  - Vision analysis: Extract item information from uploaded images
  - Chat interface: Natural language queries about inventory

---

## Key Sequence Diagram

The following sequence diagram illustrates the core business flow: **AI-Powered Item Analysis from Image Upload**

```mermaid
sequenceDiagram
    actor User
    participant WebApp as Next.js Web App
    participant Auth as NextAuth
    participant API as API Route<br/>(/api/items/[id]/analyze)
    participant Queue as Redis Queue<br/>(BullMQ)
    participant Worker as Vision Worker
    participant VisionSvc as Vision Service
    participant Claude as Claude API
    participant DB as PostgreSQL

    User->>WebApp: Upload image for item
    WebApp->>DB: Save image to item record
    User->>WebApp: Click "Analyze with AI"
    WebApp->>Auth: Validate session
    Auth-->>WebApp: Session valid

    WebApp->>API: POST /api/items/[id]/analyze
    API->>DB: Fetch item and images
    DB-->>API: Item data with image paths

    API->>API: Read image files, convert to base64
    API->>Queue: Enqueue vision analysis jobs
    Queue-->>API: Job IDs

    API-->>WebApp: Return job IDs
    WebApp-->>User: "Analysis queued"

    Note over Worker,Claude: Background Processing

    Worker->>Queue: Poll for jobs
    Queue-->>Worker: Vision job available
    Worker->>VisionSvc: Analyze image
    VisionSvc->>Claude: POST /v1/messages<br/>(Vision API call)
    Claude-->>VisionSvc: Extracted item data (JSON)
    VisionSvc-->>Worker: Structured item metadata

    Worker->>DB: Update item with AI-extracted data
    DB-->>Worker: Update confirmed

    Worker->>Queue: Mark job complete

    Note over User,DB: User can now see enriched item data
```

### Alternative Flow: Chat Interface

```mermaid
sequenceDiagram
    actor User
    participant WebApp as Next.js Web App
    participant Auth as NextAuth
    participant API as API Route<br/>(/api/chat)
    participant ChatSvc as Chat Service
    participant DB as PostgreSQL
    participant Claude as Claude API

    User->>WebApp: Ask "Where is my laptop?"
    WebApp->>Auth: Validate session
    Auth-->>WebApp: Session valid

    WebApp->>API: POST /api/chat<br/>(message + history)
    API->>DB: Fetch user's inventory
    DB-->>API: All items with locations

    API->>ChatSvc: Process chat message<br/>(with inventory context)
    ChatSvc->>ChatSvc: Build system prompt<br/>(include inventory data)
    ChatSvc->>Claude: POST /v1/messages<br/>(with inventory context)
    Claude-->>ChatSvc: Natural language response
    ChatSvc-->>API: Formatted response

    API-->>WebApp: Chat response
    WebApp-->>User: Display answer
```

---

## Tech Stack Summary

### Frontend

- **Framework**: Next.js 16.1.1 (App Router)
- **UI Library**: React 19.2.3
- **Component Library**: shadcn/ui (Radix UI primitives)
- **Styling**: Tailwind CSS 4 with CSS variables for theming
- **Icons**: Lucide React
- **Language**: TypeScript 5

### Backend

- **Runtime**: Node.js 20+
- **Framework**: Next.js API Routes (monolithic)
- **Authentication**: NextAuth.js 5.0.0-beta.30 (Credentials provider)
- **Password Hashing**: bcryptjs

### Data Layer

- **Database**: PostgreSQL 16 (via Docker)
- **ORM**: Drizzle ORM 0.45.1
- **Migrations**: Drizzle Kit 0.31.8

### Infrastructure

- **Container Orchestration**: Docker Compose
- **Message Queue**: Redis 7 (via Docker) with BullMQ 5.66.4
- **File Storage**: Local filesystem (`public/uploads/`)

### External Services

- **AI/ML**: Anthropic Claude API (Claude 3.5 Sonnet)
  - Vision API for image analysis
  - Chat API for natural language interface
- **Queue Management**: BullMQ (Redis-backed)

### Development Tools

- **Package Manager**: npm
- **Linting**: ESLint 9 with Next.js config
- **Formatting**: Prettier 3.7.4
- **Type Checking**: TypeScript compiler

---

## Architecture Patterns

### Service Layer Architecture

The application uses a **Service Factory pattern** for dependency injection:

- Services are defined in `src/services/` (17 services including Inventory, Vision, Chat, Search, History, Sync, Undo, etc.)
- ServiceFactory (`src/lib/service-factory.ts`) provides centralized instantiation
- Services receive dependencies (database, API keys) via constructor injection
- Enables testability and future service extraction

### API Gateway Pattern

Next.js API routes (`src/app/api/`) act as the API Gateway:

- Request validation
- Authentication middleware
- Service coordination
- Response formatting
- Job enqueueing for background processing

### API Response Standard

All API endpoints use a standardized response envelope for consistency:

```typescript
// Success - data payload
{ data: resource }              // Single resource
{ data: [resources] }           // Collection
{ data: results, meta: {...} }  // With pagination/timing metadata

// Success - action confirmation
{ success: true }
{ success: true, message: '...' }

// Error responses
{ error: 'Message' }
{ error: 'Message', code: 'ERROR_CODE' }
```

This pattern enables:
- Consistent frontend data access via `response.data`
- Unified error handling across all endpoints
- Optional metadata without polluting the main payload

### Queue-Based Background Processing

Asynchronous operations use BullMQ:

- **Vision Queue**: Image analysis jobs (5 concurrent workers)
- **Item Queue**: Batch operations (3 concurrent workers)
- **Export Queue**: Report generation (2 concurrent workers)
- Jobs are persisted in Redis with retry logic and failure handling

### Centralized Error Logging

All errors use the centralized logger (`src/lib/error-logger.ts`):

- **Structured logging** with severity levels (warning, error, critical)
- **Context-rich** - includes userId, route, userAction, and metadata
- **Environment-aware** - automatically tags client vs server errors
- **Production-ready** - designed for integration with error services (Sentry, DataDog)

Error boundaries at page and global levels capture React errors and route them through the same logging infrastructure.

### Data Model

Hierarchical organization:

**Primary Path**: User → Property → Location → Container → Item

- **Property**: Homes, storage units, offices (unified model)
- **Location**: Fixed areas within properties (rooms, zones, shelves)
- **Container**: Movable storage units (boxes, bins, suitcases)
- **Item**: Individual possessions with state tracking

Items support:

- Flexible metadata (JSONB for dimensions, weight, AI data)
- Multiple images per item
- Location tracking across properties
- State machine for item lifecycle (ACTIVE, PACKED, IN_TRANSIT, etc.)

---

## Deployment Assumptions

- **Containerization**: Docker Compose for local development
- **Production**: Assumed to deploy Next.js app as container or serverless function
- **Database**: PostgreSQL can be containerized or managed service (e.g., AWS RDS, Supabase)
- **Redis**: Can be containerized or managed service (e.g., AWS ElastiCache, Redis Cloud)
- **File Storage**: Currently local filesystem; assumed migration to object storage (S3, Cloudflare R2) in production
- **Workers**: Separate process/container; can scale horizontally based on queue depth

---

## Notes and Assumptions

1. **Authentication**: NextAuth.js uses JWT sessions (stateless). Session data is stored in JWT tokens, not in the database.

2. **Image Storage**: Currently stores images in `public/uploads/`. Assumption: In production, images should be stored in object storage (S3, Cloudflare R2, etc.) with CDN distribution.

3. **Worker Scaling**: Workers can be scaled independently. Multiple worker processes can consume from the same Redis queues.

4. **API Rate Limiting**: Not explicitly implemented in codebase scan. Assumption: Rate limiting should be added for production (via middleware or API gateway).

5. **Error Handling**: Centralized error logging via `src/lib/error-logger.ts` with severity levels and structured context. Workers have retry logic configured in BullMQ. Error boundaries capture React errors.

6. **Monitoring**: Centralized error logger is production-ready for integration with monitoring services (Sentry, DataDog). Queue monitoring available via BullMQ Dashboard.

---

## Future Considerations

- **Microservices Extraction**: Services are designed with clear boundaries to allow future extraction if needed
- **Caching Layer**: Consider adding Redis caching layer for frequently accessed items
- **CDN**: Image delivery via CDN for better performance
- **Search**: Current search is database-based; consider Elasticsearch for advanced search capabilities
- **Real-time Updates**: Consider WebSockets or Server-Sent Events for real-time job status updates
