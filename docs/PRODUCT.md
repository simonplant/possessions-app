# Possessions.app — Product Specification

**Version**: 1.4  
**Status**: Canonical Source of Truth  
**Filename**: `PRODUCT.md`  
**Purpose**: Foundation document for product design, development planning, user stories, and go-to-market

---

## Document Purpose

This is the single source of truth for what Possessions.app is, why it exists, who it serves, and how it creates value. All user stories, sprint planning, feature prioritization, and marketing derive from this document.

**Use this document to:**

- Generate user stories and acceptance criteria
- Prioritize features and create roadmaps
- Brief AI coding agents on product context
- Align team members on vision and scope
- Evaluate feature requests against core principles

**Related documents:**

- `CLAUDE.md` — Technical implementation context for AI coding agents
- `README.md` — Repository introduction

**Supersedes:** PRD, Value Proposition, Market Research, Use Cases (all now archived)

---

# Part 1: Vision

## The Core Truth

People don't struggle because they own too much. They struggle because they lose track of what they own, where it is, and what to do with it next — especially during life transitions.

Spreadsheets, note apps, and "inventory tools" fail because they assume static locations, perfect data entry, and a user willing to maintain a catalog forever. That is not how real life works.

**The deeper truth**: Physical possessions are one of the largest undigitized aspects of personal life. People have digital records of their finances, photos, documents, health data, and social connections — but not their stuff. This gap creates friction, anxiety, and lost value across every life transition.

## The One-Sentence Definition

Possessions.app is the canonical system of record for personal possessions — an app that bridges the physical and digital worlds to create digital twins of belongings, maintains **location truth** across locations and generations, delivers value through life-event workflows, and serves as the data foundation for any system or agent that needs to understand what a person owns.

## Tagline

**All your stuff, managed — without the chaos.**

Alternates:

- Know what you own. Know where it is.
- The system of record for everything you own.

---

## The Winning Moment

### Tactical Win (Feature-Level)

> Someone asks, "Where is my \_\_\_?"  
> They open Possessions.  
> They get a correct answer in seconds — with enough proof to trust it.

### Strategic Win (Product-Level)

> A user has created digital twins of their meaningful possessions.  
> The data is trusted, current, and complete.  
> Workflows guide them through moves, storage, insurance, and life transitions.  
> The system compounds value over years and decades.

### Platform Win (Infrastructure-Level)

> Possessions.app is the single source of truth for personal possessions.  
> Users interact with their stuff through the app AND through any AI agent — Claude, GPT, Siri, Alexa, or whatever comes next.  
> The app bridges the physical world; agents multiply access to the data.  
> We are the canonical possessions infrastructure.

### Generational Win (Long-Term)

> A family's possessions are documented across households, storage units, and generations.  
> When someone passes, their executor has a complete, trusted inventory with provenance, values, and heir assignments.  
> The data survives decades, device changes, and life transitions.  
> Possessions.app is life infrastructure that spans generations.

---

## The Emotional Promise

Possessions.app reduces the background anxiety of modern life.

It replaces:

- "I think it's somewhere…"
- "I'll just buy another one"
- "We'll deal with it later"
- "I have no idea what mom had"

With:

- Clarity
- Confidence
- A quiet sense of control during moments of change
- Peace of mind that spans generations

**Success feels like**: Low maintenance between life events; indispensable during them. Eventually: invisible infrastructure that just works.

---

# Part 2: Product Constitution

These principles define what this product is. Any implementation that violates them is incorrect.

## Principle 1: AI Does the Tedious Work; Humans Make Fast Decisions

Humans are unreliable data entry operators. AI handles the tedious parts:

- **Initial capture**: Vision recognition, automatic categorization, value estimation
- **Data quality**: Standardization, deduplication, enrichment
- **Data currency**: Detecting changes, prompting verification, inferring state from behavior
- **Recommendations**: What to keep, sell, donate, insure, store

Humans stay in the loop for fast decisions: confirm, reject, or correct AI suggestions in seconds.

**Rule**: If a human must type extensive data or navigate complex forms, the product has failed. If a human must make a quick yes/no decision on AI output, that's by design.

## Principle 2: Data Quality is the Moat

Garbage in, garbage out. Comprehensive, accurate, current data is the asset.

- Items have standardized names, categories, and attributes
- Values are estimated and updated based on market data
- Location accuracy is continuously verified
- Duplicates are detected and merged
- Missing data is inferred or prompted

**Rule**: The platform's value is directly proportional to data quality. This is what makes us the trusted system of record.

## Principle 3: Lifecycle Platform, Not Point Solution

Possessions move through a lifecycle. The platform serves the entire journey:

```
Acquire → Inventory → Store → Use → Lend → Value → Sell/Donate/Dispose → Bequeath
```

Every workflow shares the same data foundation. No silos. No re-entry.

**Rule**: If a possession lifecycle event requires leaving the platform, that's a gap to fill.

## Principle 4: The App is the Physical World Bridge

The mobile/web app is not just an interface — it's the critical bridge between physical and digital:

- **Camera**: Capture photos, scan barcodes, read QR codes
- **Bluetooth**: Connect to item trackers (AirTag, Tile), label printers
- **NFC**: Read/write container tags for instant identification
- **GPS**: Contextual prompts when near storage facilities
- **Offline**: Full functionality during moves when connectivity is unreliable

**Rule**: The app creates the data. Everything else consumes it. No app = no data = no platform.

## Principle 5: Value Through Integration

Data alone is inert. Value is created when data connects to action and external systems.

**Workflow Integrations** (user value):

- **Selling**: Generate listings, connect to marketplaces
- **Insurance**: Generate documentation, connect to carriers
- **Storage**: Optimize decisions, connect to providers
- **Moving**: Generate manifests, connect to movers
- **Estate**: Generate inventories, connect to legal/family

**Agent Integrations** (query multiplier):

- Expose possession data to AI agents via MCP or similar protocols
- Enable users to query possessions through their preferred assistant
- Agents read and report; the app captures and modifies

**Rule**: Every major workflow should have an integration path. Agents multiply value; the app creates it.

## Principle 6: Compound Value Over Time

The longer you use it, the more valuable it becomes.

- Inventory grows
- History deepens
- Valuations improve
- Patterns emerge
- Family connections form
- Hardware integrations (trackers, printers) deepen utility
- Agent integrations multiply access points
- Switching cost increases naturally (through value, not lock-in)

**Rule**: Design for decade-long and multi-generational relationships, not one-time transactions.

## Principle 7: Trust, Privacy & Longevity

This is life infrastructure. Users must trust it completely.

- Data portability and exportability always available (CSV, PDF, JSON with schema)
- Clear privacy posture (user owns their data; we don't sell it)
- "You can always leave" messaging at onboarding
- Built to survive years, moves, device changes, and life transitions
- No lock-in tactics; value creates retention
- Agent access is user-authorized and revocable
- Location data used for real-time prompts only; not stored server-side

**Rule**: The user should never feel punished for using the product longer. Trust enables platform adoption.

## Principle 8: Multi-User by Design

Possessions are rarely individual. Households, families, and extended networks require coordination.

**Scope of sharing**:

- Single user (personal)
- Household (family of 4 moving together)
- Extended family (grandparents' estate, inheritance coordination)
- Multi-generational (possessions that span decades and pass between generations)

Architecture supports multi-user from day one:

- Data model accommodates multiple actors and households
- History tracks who did what
- Permissions model designed (view, edit, admin, heir)
- Sharing works across households (not just within)

**Rule**: From a single person's apartment to a multi-generational family estate — the platform scales.

## Principle 9: Guided Calm During High-Stakes Moments

Moving day, insurance claims, estate handoffs, and family coordination are anxiety-producing. The product actively reduces stress through:

- Comprehensive checklists that prevent forgotten steps
- Progress indicators that show what's done vs. remaining
- Verification workflows that build confidence
- Priority guidance ("Unpack First," "Essentials Box")
- Clear handoff processes for executors and heirs

**Rule**: High-stakes workflows include anxiety-relief mechanisms by default, not as afterthoughts.

## Principle 10: Platform Thinking

We are not just building an app. We are building infrastructure.

- **App layer**: The physical world bridge (camera, Bluetooth, NFC, GPS, offline)
- **Data layer**: The canonical source of truth for personal possessions
- **API layer**: Queryable by authorized agents and systems
- **Ecosystem layer**: Integrations that create value for users and partners

**Rule**: Build the app first — it's the foundation. But architect every feature asking: "How would an external system use this data?"

## Principle 11: Accessible to All

The product should be usable by people with diverse abilities.

- Screen reader compatibility for visually impaired users
- Sufficient color contrast and text sizing options
- Voice input as first-class entry method (not afterthought)
- Motor-accessible touch targets (no tiny buttons during stressful moves)
- Cognitive load minimization (simple flows, clear language)

**Rule**: Accessibility is not a feature — it's a quality bar. Every workflow must be completable by users with common disabilities.

---

# Part 3: Product Definition

## What It Is

The canonical system of record for personal possessions, designed for change, movement, and real life.

Built on four compounding layers:

| Layer                     | Description                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Physical World Bridge** | App connects to cameras, Bluetooth trackers, NFC tags, printers — digitizing the physical                     |
| **Digital Twins**         | Every meaningful physical possession has a digital representation: photos, metadata, location, history, value |
| **Location Truth**        | A multi-location, evidence-backed understanding of where things are, where they've been, and who has them     |
| **Outcome Workflows**     | Guided processes that turn inventory into completed actions during moments that matter                        |

## What It Is Not

- Not a spreadsheet with photos
- Not a one-time moving checklist
- Not a minimalist hobby tool
- Not an enterprise asset tracker pretending to be consumer-friendly
- Not a "free with ads" data harvesting operation
- Not a walled garden that traps user data
- Not an agent-first product (agents enhance; the app is foundational)

## Scope Reality

We don't inventory everything a household owns. We inventory what matters:

- High-value items (electronics, jewelry, furniture, vehicles)
- Frequently lost items (chargers, tools, documents)
- Items in storage (boxes, seasonal goods)
- Items in transit (during moves)
- Items with documentation needs (warranties, insurance, estate)
- Items with sentimental or provenance value

**A successful inventory is 100-500 items** representing the user's "findability pain points" and high-value possessions, not a comprehensive catalog of every object.

**A successful family inventory** may span 1,000-5,000 items across multiple households, storage units, and generations.

## Value Proposition Pillars

| Pillar                           | Description                                                                 | Core Capabilities                                                        |
| -------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Frictionless Capture**         | Add items fast with minimal friction; incomplete data never blocks progress | Photo capture, batch mode, voice entry, AI recognition, barcode scanning |
| **Findability & Location Truth** | Reliable answers to "where is X?" with confidence levels                    | Search, browse, location hierarchy, Bluetooth tracking, QR/NFC tags      |
| **Lifecycle Actions**            | Support major life events and possession transitions                        | Moving, storage, insurance, estate, resale, lending workflows            |
| **Trust, Privacy & Longevity**   | Data you control forever; survives device changes and life changes          | Export, backup, privacy controls, portability, deletion                  |
| **Agent Accessibility**          | Query possessions through any AI assistant                                  | MCP server, API access (read-primary, app confirms writes)               |

## Design Philosophy

- **Evidence first, metadata second** — A photo with no name is better than no entry at all
- **Capture now, refine later** — Incomplete data is saved; perfection is not required
- **"Unknown" is a valid location** — Items saved even without complete data; reduces entry friction
- **Containers are first-class objects** — Boxes, bins, bags have identity independent of contents
- **Mobile-first capture, any-device access** — Photos happen on phones; review happens anywhere
- **Low maintenance, high availability** — Minimal upkeep between life events; ready when needed
- **App creates, agents query** — Physical world operations require the app; agents multiply data access

---

# Part 4: Target Users

## Primary: Movers & Re-Settlers (First Acquisition Outcome)

People navigating moves, downsizing, renovations, or storage.

| Attribute      | Detail                                                            |
| -------------- | ----------------------------------------------------------------- |
| Pain           | Chaos, lost items, duplicate purchases, box amnesia               |
| Win            | Immediate clarity and post-move confidence                        |
| Frequency      | Moved 3+ times in past 5 years                                    |
| Pricing        | $50-100 one-time                                                  |
| Strategic Role | **First acquisition outcome** — high-intent moment captures users |

## Primary: Storage Users (First Retention Outcome)

People with items distributed across homes, units, or seasons.

| Attribute      | Detail                                                                    |
| -------------- | ------------------------------------------------------------------------- |
| Pain           | "Stuff disappears into storage"                                           |
| Win            | Retrieval-ready truth about what's stored and where                       |
| Context        | 33% of Americans rent storage; 68% can't remember contents after 3 months |
| Pricing        | $50-100 one-time                                                          |
| Strategic Role | **First retention outcome** — ongoing utility beyond move                 |

## High-LTV: Life Administrators

People responsible for documentation when stakes are high.

| Attribute | Detail                                                        |
| --------- | ------------------------------------------------------------- |
| Use cases | Insurance readiness, claims, estate planning, executor duties |
| Win       | Authoritative proof without scrambling                        |
| Pricing   | $100+ one-time, premium tier                                  |

## High-LTV: Multi-Generational Families

Extended families coordinating possessions across households and generations.

| Attribute | Detail                                                                              |
| --------- | ----------------------------------------------------------------------------------- |
| Use cases | Estate planning, inheritance coordination, shared family assets, downsizing parents |
| Pain      | No unified view; important items lost in transitions; disputes over who has what    |
| Win       | Single source of truth across the family; smooth generational transitions           |
| Pricing   | Premium/Family tier                                                                 |

## Organic: Organized Optimizers

People who value order but reject busywork.

| Attribute | Detail                                                     |
| --------- | ---------------------------------------------------------- |
| Pain      | Wants control without turning life into a maintenance task |
| Win       | Order emerges naturally through use                        |
| Pricing   | $50-100 one-time                                           |

## Expansion: Collectors & Enthusiasts

People with specific collections (watches, wine, vinyl, tools, art).

| Attribute | Detail                                                           |
| --------- | ---------------------------------------------------------------- |
| Pain      | Spreadsheets don't connect to rest of life; insurance concerns   |
| Win       | Professional-grade documentation, valuation tracking, provenance |
| Pricing   | $100+ one-time, premium tier                                     |

## Expansion: AI-Forward Users

Early adopters who want their AI assistant to know about their possessions.

| Attribute | Detail                                              |
| --------- | --------------------------------------------------- |
| Pain      | AI can't help with physical world questions         |
| Win       | "Hey Claude, what's in my storage unit?" just works |
| Pricing   | Premium tier (includes API/agent access)            |

## Exclusions

- Single-move users who won't need the tool again
- Minimalists with few possessions
- Users seeking only moving checklists (not inventory)
- Those unwilling to invest any setup effort
- Enterprise/business inventory needs (separate product, future)

---

# Part 5: Core Workflows

These workflows are value realizations built on the same underlying inventory truth.

## 5.1 First-Run Experience (Critical Path)

**Goal**: User experiences "aha moment" within 3 minutes

| Step                   | Target        | Outcome                         |
| ---------------------- | ------------- | ------------------------------- |
| Download/open          | < 30 seconds  | App ready                       |
| Account creation       | < 60 seconds  | Email/SSO/device auth complete  |
| First location created | < 90 seconds  | "Home" or similar exists        |
| First photo capture    | < 120 seconds | AI suggests item details        |
| First item saved       | < 150 seconds | Item appears in inventory       |
| First search           | < 180 seconds | User finds what they just added |

**Onboarding Flow:**

1. Welcome screen → Sign-in method selection (email/SSO/device)
2. Enable device security (biometric/passcode prompt)
3. Privacy explanation + "you can always leave" messaging
4. Create first location (Home) or skip ("add later")
5. Guided first capture with AI assistance
6. Success state → "Add more" or "Explore"

**Anxiety-Relief**:

- No account required to try capture (demo mode)
- Incomplete data never blocks save
- Value demonstrated before commitment
- Export always visible in settings

## 5.2 Capture Workflow

**Trigger**: User wants to add items to inventory

| Mode              | Use Case                 | Target               | Hardware   |
| ----------------- | ------------------------ | -------------------- | ---------- |
| Single item photo | One item at a time       | < 10 seconds         | Camera     |
| Batch mode        | Rapid-fire capture       | 25 items in < 15 min | Camera     |
| Room sweep        | Inventory a space        | < 5 min per room     | Camera     |
| Voice entry       | Hands-free addition      | Natural language     | Microphone |
| Barcode scan      | Product lookup           | Instant details      | Camera     |
| QR/NFC scan       | Container identification | Instant contents     | Camera/NFC |
| Import            | Existing lists           | Bulk creation        | —          |

**AI Behavior**:

- High confidence (>80%): Show suggestion as default, one-tap confirm
- Medium confidence (50-80%): Show suggestion as editable, easy correct
- Low confidence (<50%): Show as "guess" (visually distinct), prompt user input
- Failure: Manual entry always one tap away; AI learns from corrections

**Draft Items**: Items can be saved incomplete (photo only, no name). They appear as "Unlabeled item" and are searchable by photo. Refinement happens later or never.

**Philosophy**: Evidence first. A photo with "Unknown item" in "Unknown location" is saved and searchable.

## 5.3 Find Workflow

**Trigger**: User asks "Where is my \_\_\_?" (via app or agent)

| Query Type       | Example                         | Response                       |
| ---------------- | ------------------------------- | ------------------------------ |
| Direct lookup    | "Where's my passport?"          | Location with photo evidence   |
| Fuzzy match      | "That blue sweater mom gave me" | Item match with confidence     |
| Category browse  | "Show me all power tools"       | Filtered list                  |
| Location browse  | "What's in the storage unit?"   | Contents list                  |
| Conditional      | "Electronics worth over $500"   | Value-filtered list            |
| Tracker-assisted | "Find my moving box #7"         | Bluetooth proximity + location |

**Target**: Answer with photo evidence in < 30 seconds.

**Response includes**:

- Current location (room/container)
- Photo evidence
- Last verified date
- Recent history events
- "Wrong? Update location" one-tap correction

**Interface**:

- App: Search bar primary, natural language works, results show photos
- Agent: Structured query returns, can speak or display results

## 5.4 Moving Workflow

**Trigger**: User is planning or executing a move

| Phase     | Capabilities                                                | Hardware Used  |
| --------- | ----------------------------------------------------------- | -------------- |
| Planning  | Set move date, origin, destination, generate supply list    | —              |
| Labeling  | Print QR labels, write NFC tags                             | Printer, NFC   |
| Packing   | Scan container, add items, track progress                   | Camera, QR/NFC |
| Loading   | Verify containers loaded, attach trackers to priority boxes | Bluetooth      |
| Transit   | Track high-value containers                                 | Bluetooth/GPS  |
| Unloading | Scan containers as they arrive                              | QR/NFC         |
| Unpacking | Scan container, verify contents, assign to rooms            | Camera, QR/NFC |
| Settling  | Verification prompts, missing item detection                | —              |

**Anxiety-Relief Elements**:

- "Essentials Box" checklist (meds, chargers, toiletries, pet supplies)
- Progress indicators (X of Y boxes packed)
- "Unpack First" priority tags
- Room-by-room packing plan
- Missing item detection post-move (F6)
- Bluetooth tracking for high-value boxes

## 5.5 Storage Workflow

**Trigger**: User has items in storage unit(s) or seasonal rotation

| Phase       | Capabilities                                               | Hardware Used  |
| ----------- | ---------------------------------------------------------- | -------------- |
| Structure   | Create unit with optional zones (shelves, rows)            | —              |
| Deposit     | Scan container, photo contents, assign location            | Camera, QR/NFC |
| Maintenance | Periodic verification prompts, audit mode                  | —              |
| Retrieve    | Find item, locate container, navigate to it, update status | Bluetooth      |
| Audit       | "Last verified" walkthrough mode                           | Camera, QR/NFC |
| Optimize    | "Items in storage >2 years — still need them?"             | —              |

**Storage Audit Target**: < 10 minutes for typical unit

**Retention Hooks**:

- Verification prompts every 6 months
- GPS prompt when near storage unit (optional)
- Seasonal rotation reminders
- Bluetooth-assisted "find the right box"

## 5.6 Insurance Documentation Workflow

**Trigger**: User needs insurance-ready records or is filing a claim

| Capability         | Description                                                               |
| ------------------ | ------------------------------------------------------------------------- |
| Insurance report   | PDF with photos, values, serial numbers, receipts (H1)                    |
| Claim packet       | Export bundle for loss event with CSV, photos, PDF summary, receipts (H2) |
| Coverage gap check | Flag high-value items missing documentation (H3)                          |
| Appraisal storage  | Link professional valuations to items (H4)                                |

## 5.7 Estate & Inheritance Workflow

**Trigger**: User is preparing documentation for heirs, or is an executor/heir

| Capability           | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| Estate export        | Curated inventory + notes for executor (I1)                               |
| Heir assignment      | Designate beneficiaries for specific items                                |
| Handoff instructions | "What exists and what to do with it" per collection (I3)                  |
| Provenance notes     | Document origin, history, sentimental value (C5)                          |
| Executor access      | Time-limited or permanent access for estate administrator                 |
| Heir claiming        | Designated heirs can claim assigned items to their own inventory          |
| Multi-household view | See possessions across family members' inventories (with permission) (I2) |

**Generational Value**: When properly maintained, the inventory survives the original owner and provides continuity for heirs.

## 5.8 Resale & Declutter Workflow

**Trigger**: User wants to sell, donate, or dispose of items

| Capability           | Description                                                            |
| -------------------- | ---------------------------------------------------------------------- |
| Declutter project    | Systematic keep/sell/donate/trash decisions (J1)                       |
| Listing packet       | Auto-generate marketplace listing with photos, description, specs (J2) |
| Sold tracking        | Archive with sale details, retain proof for taxes/warranty (J3)        |
| Donation tracking    | Archive with receipt generation                                        |
| Replacement workflow | Rebuy exact/compatible item using stored specs (J4)                    |

## 5.9 Lending Workflow

**Trigger**: User loans item to someone

| Capability                   | Description                                    |
| ---------------------------- | ---------------------------------------------- |
| Loan tracking                | "Lent drill to Mike" with expected return (E4) |
| Item location becomes person | "Currently with: Mike"                         |
| Return confirmation          | Mark returned, update location                 |
| Overdue alerts               | "Drill lent to Mike is 2 weeks overdue"        |
| Overdue view                 | List all outstanding loans                     |

## 5.10 Data Currency Workflow

**Trigger**: System detects stale data or user requests verification

| Mechanism          | Implementation                                  |
| ------------------ | ----------------------------------------------- |
| Smart prompts      | "You haven't verified the garage in 6 months"   |
| Event triggers     | Move detected → verification workflow           |
| Location triggers  | App detects you're at storage → prompt to audit |
| Search-as-verify   | Finding item offers "Confirm still here?"       |
| Passive refresh    | Market values update automatically              |
| Condition tracking | Periodic before/after photo prompts (C4)        |

**Target**: >90% inventory accuracy at 12 months without dedicated maintenance sessions.

---

# Part 6: Interface Architecture

## The Three Interfaces

Possessions.app serves users through three distinct interfaces with different capabilities:

```
PHYSICAL WORLD
     │
     ├── Camera (photos, barcodes, QR)
     ├── Bluetooth (AirTags, Tile, printers)
     ├── NFC (container tags)
     ├── GPS (storage proximity)
     ├── Offline storage
     │
     ▼
┌─────────────────────────┐
│      MOBILE APP         │  ← THE BRIDGE (Primary)
│    (PWA → Native)       │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│    WEB DASHBOARD        │  ← REVIEW & MANAGE
│   (Complex workflows)   │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│    POSSESSIONS API      │  ← DATA + LOGIC
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│     MCP / AGENTS        │  ← QUERY MULTIPLIER
│  (Claude, GPT, etc.)    │
└─────────────────────────┘
```

## Interface Capabilities Matrix

| Capability          | Mobile App | Web Dashboard | Agent/MCP       |
| ------------------- | ---------- | ------------- | --------------- |
| **Capture**         |
| Photo capture       | ✓ Primary  | ✗             | ✗               |
| Barcode scanning    | ✓          | ✗             | ✗               |
| QR code scanning    | ✓          | ✗             | ✗               |
| NFC read/write      | ✓ (Native) | ✗             | ✗               |
| Voice entry         | ✓          | ✗             | ✓ (text to app) |
| **Hardware**        |
| Bluetooth trackers  | ✓ (Native) | ✗             | ✗               |
| Label printing      | ✓          | ✓             | ✗               |
| GPS/proximity       | ✓          | ✗             | ✗               |
| Offline mode        | ✓          | Limited       | ✗               |
| **Query**           |
| Search              | ✓          | ✓             | ✓               |
| Browse by location  | ✓          | ✓             | ✓               |
| Natural language    | ✓          | ✓             | ✓ Primary       |
| **Manage**          |
| Add item            | ✓ Primary  | ✓ Manual      | ⚠️ App confirms |
| Move item           | ✓          | ✓             | ⚠️ App confirms |
| Edit details        | ✓          | ✓             | ⚠️ App confirms |
| Delete item         | ✓          | ✓             | ✗               |
| **Workflows**       |
| Moving workflow     | ✓          | ✓             | Read status     |
| Verification        | ✓ Primary  | ✓             | ✗               |
| Report generation   | ✓          | ✓ Primary     | ✓ Trigger       |
| **Admin**           |
| User settings       | ✓          | ✓ Primary     | ✗               |
| Sharing/permissions | ✓          | ✓ Primary     | ✗               |
| Export data         | ✓          | ✓ Primary     | ✓               |

## Agent Interface Boundaries

**Agents CAN**:

- Answer "where is X?" questions
- List contents by location, category, value
- Generate reports (insurance, estate, inventory)
- Provide recommendations ("items to insure," "declutter candidates")
- Trigger workflows (with user confirmation in app)
- Read full inventory data (with authorization)

**Agents CANNOT**:

- Capture photos
- Scan barcodes, QR codes, or NFC tags
- Connect to Bluetooth devices
- Access GPS/location
- Print labels
- Operate offline
- Delete items
- Modify data without app confirmation (security boundary)

**Design Principle**: Agents are powerful query interfaces. The app remains the source of truth and the physical world bridge.

---

# Part 7: Conversational AI & Agent Interface

## Purpose

Natural language is a powerful interface for querying and managing inventory — whether through our app or through any AI agent the user prefers.

## Query Examples (App or Agent)

| Intent    | Example                             | Response                              |
| --------- | ----------------------------------- | ------------------------------------- |
| Find      | "Where's my passport?"              | Location + photo + last verified date |
| List      | "What's in my storage unit?"        | Contents with photos                  |
| Value     | "What's my most valuable stuff?"    | Sorted by estimated value             |
| Category  | "Show me all my tools"              | Filtered list                         |
| Insurance | "Generate an insurance report"      | Creates PDF, returns link             |
| Status    | "What haven't I verified recently?" | Stale items list                      |
| Loaned    | "What have I lent out?"             | Outstanding loans list                |

## Modification Requests (Agent → App Confirmation)

| Intent | Example                            | Flow                                          |
| ------ | ---------------------------------- | --------------------------------------------- |
| Add    | "Add my new laptop to home office" | Agent sends to app → User confirms with photo |
| Move   | "I moved the drill to the garage"  | Agent sends to app → User confirms            |
| Loan   | "I lent my drill to Mike"          | Agent sends to app → User confirms            |

**Security Boundary**: Agents can request modifications, but the app confirms them. This prevents accidental or malicious data changes.

## Agent Interoperability Implementation

| Phase    | Interface  | Capability                            |
| -------- | ---------- | ------------------------------------- |
| Phase 6  | REST API   | Personal tokens for automation        |
| Phase 7  | MCP Server | Claude integration                    |
| Phase 8+ | OAuth      | Third-party agents (GPT, Siri, Alexa) |

## MCP Server Schema (Draft)

```typescript
// Query operations (read-only, immediate)
possessions.search({ query: string, filters?: object }) → Item[]
possessions.getItem({ id: string }) → Item
possessions.listByLocation({ propertyId?: string, locationId?: string }) → Item[]
possessions.getStats() → { totalItems, totalValue, staleCount, loansOutstanding, ... }
possessions.getLoans() → Loan[]

// Report operations (read-only, may be slow)
possessions.generateReport({ type: 'insurance' | 'estate' | 'storage' | 'claim' }) → ReportUrl

// Modification requests (queued for app confirmation)
possessions.requestAdd({ description: string, location?: string }) → PendingAction
possessions.requestMove({ itemId: string, toLocation: string }) → PendingAction
possessions.requestVerify({ itemId: string }) → PendingAction
possessions.requestLoan({ itemId: string, to: string, returnDate?: date }) → PendingAction

// Status (check pending actions)
possessions.getPendingActions() → PendingAction[]
```

## Proactive Prompts (App-Initiated)

| Trigger                     | Prompt                                       | Frequency             |
| --------------------------- | -------------------------------------------- | --------------------- |
| 6 months since verification | "Anything changed in [location]?"            | Max 1/week            |
| Move date approaching       | "Your move is in 2 weeks — inventory ready?" | Once                  |
| Near storage (GPS)          | "Want to review storage contents?"           | Max 1/visit           |
| Stale high-value items      | "When did you last see [item]?"              | Quarterly             |
| Overdue loan                | "[Item] lent to [person] is overdue"         | Weekly until resolved |
| Seasonal transition         | "Time to rotate summer/winter items?"        | 2x/year               |

**Philosophy**: Low maintenance presence, not notification spam. User controls prompt frequency.

---

# Part 8: Security & Permissions Model

## Authentication

| Method           | Support  | Notes                                             |
| ---------------- | -------- | ------------------------------------------------- |
| Email + password | MVP      | Standard flow with email verification             |
| Social SSO       | MVP      | Google, Apple Sign-In                             |
| Device-only      | MVP      | For privacy-conscious users; data stays on device |
| Biometric        | MVP      | Face ID, Touch ID, fingerprint for app access     |
| 2FA              | Post-MVP | TOTP for high-security users                      |

## Authorization Levels

| Level      | Capabilities                                                                        | Use Case                    |
| ---------- | ----------------------------------------------------------------------------------- | --------------------------- |
| **Owner**  | Full control: create, edit, delete, share, export, delete account                   | Primary user                |
| **Admin**  | Create, edit, delete items; manage locations; cannot delete account or change owner | Spouse, partner             |
| **Editor** | Create, edit items; cannot delete or manage permissions                             | Family member               |
| **Viewer** | Read-only access to shared scope                                                    | Executor, heir, housesitter |
| **Heir**   | Viewer + can claim assigned items to own inventory                                  | Designated beneficiary      |

## Sharing Scopes

| Scope              | What's Shared                   | Use Case                |
| ------------------ | ------------------------------- | ----------------------- |
| **Full inventory** | Everything                      | Spouse, partner         |
| **Location**       | Single property or storage unit | Housesitter             |
| **Collection**     | Tagged group of items           | Estate planning         |
| **Single item**    | One item record                 | Proof for buyer/insurer |

## Agent Authorization

| Token Type         | Scope                    | Revocability         |
| ------------------ | ------------------------ | -------------------- |
| Personal API token | Full read, request-write | User revokes anytime |
| Agent OAuth token  | Scoped by user grant     | User revokes anytime |
| Session token      | Current session only     | Expires on logout    |

**Principle**: User explicitly authorizes each agent. No implicit access. All agent access logged in history.

## Data Retention

| Data Type        | Retention                       | User Control                             |
| ---------------- | ------------------------------- | ---------------------------------------- |
| Active inventory | Indefinite                      | User deletes items                       |
| Archived items   | Indefinite (until user deletes) | User permanently deletes                 |
| History events   | Indefinite                      | Included in export; deleted with account |
| Photos           | Indefinite                      | User deletes; included in export         |
| Location data    | Real-time only                  | Never stored server-side                 |
| Agent query logs | 90 days                         | User can clear                           |

## Data Export & Deletion

| Action         | Availability | Notes                                              |
| -------------- | ------------ | -------------------------------------------------- |
| Export CSV     | Always       | All items, locations, containers                   |
| Export PDF     | Always       | With photos, formatted                             |
| Export JSON    | Always       | Full data with schema for migration                |
| Delete account | Always       | Clear confirmation, irreversible, all data deleted |

**Principle**: "You can always leave" — export is never paywalled or hidden.

---

# Part 9: Data Model

## Hierarchy

```
User
  └── Household (shared inventory context)
       └── Property (Home, Storage Unit, Office, Vehicle)
            └── Location (Room, Zone, Shelf)
                 └── Container (Box, Bin, Bag) [optional]
                      └── Item
                           └── ItemHistory (append-only audit log)

User
  └── FamilyNetwork (cross-household visibility with permissions)
```

## Item States

| State      | Description                        | Common Transitions                |
| ---------- | ---------------------------------- | --------------------------------- |
| DRAFT      | Incomplete data, needs review      | → ACTIVE                          |
| ACTIVE     | In use at known location           | → PACKED, STORED, LOANED, UNKNOWN |
| PACKED     | In container for move              | → IN_TRANSIT, ACTIVE              |
| IN_TRANSIT | Being moved                        | → ACTIVE, STORED                  |
| STORED     | In long-term storage               | → ACTIVE                          |
| LOANED     | Lent to someone                    | → ACTIVE                          |
| UNKNOWN    | Location uncertain                 | → Any                             |
| ARCHIVED   | Disposed (sold/donated/discarded)  | Terminal (can restore)            |
| BEQUEATHED | Assigned to heir, pending transfer | → ACTIVE (in heir's inventory)    |

## History Events (Append-Only)

| Event             | Trigger                           | Data Captured                                                |
| ----------------- | --------------------------------- | ------------------------------------------------------------ |
| CREATED           | Item added                        | Initial data, evidence, actor, source (photo/barcode/import) |
| MOVED             | Location changed                  | From/to, evidence, actor, notes                              |
| STATE_CHANGED     | Status updated                    | Old/new state, actor, reason                                 |
| VERIFIED          | Location confirmed                | Timestamp, actor, evidence                                   |
| VALUE_UPDATED     | Valuation changed                 | Old/new value, source                                        |
| CONDITION_UPDATED | Condition changed                 | Old/new, before/after photos                                 |
| LOANED            | Lent to person                    | Borrower, expected return                                    |
| RETURNED          | Loan returned                     | Return date, condition                                       |
| DISPOSED          | Final disposition                 | Type (sold/donated/etc), details, price if sold              |
| HEIR_ASSIGNED     | Designated for inheritance        | Heir, notes                                                  |
| TRANSFERRED       | Moved to another user's inventory | From/to user, reason                                         |
| TRACKER_LINKED    | Bluetooth tracker associated      | Tracker ID, type                                             |
| PROVENANCE_SET    | Origin documented                 | Source (gift/inheritance/purchase), from whom, date          |

## Core Entities

| Entity        | Purpose                     | Key Fields                                                                       |
| ------------- | --------------------------- | -------------------------------------------------------------------------------- |
| User          | Individual account          | email, preferences, subscription                                                 |
| Household     | Shared inventory context    | name, members[], permissions                                                     |
| FamilyNetwork | Cross-household connections | households[], permissions                                                        |
| Property      | Physical location           | name, type, address, householdId                                                 |
| Location      | Subdivision                 | name, propertyId, parentId                                                       |
| Container     | Movable storage             | name, locationId, qrCode, nfcId, trackerId, state                                |
| Item          | Possession (digital twin)   | name, category, state, location, value, photos[], provenance, barcode, condition |
| ItemHistory   | Audit log                   | itemId, event, actor, timestamp, evidence, metadata                              |
| Tracker       | Bluetooth device            | id, type (airtag/tile), linkedContainerId or linkedItemId                        |
| Loan          | Active loan                 | itemId, borrower, lentDate, dueDate, returned                                    |
| Collection    | User-defined grouping       | name, itemIds[], purpose                                                         |
| Project       | Workflow context            | type (move/declutter/audit), status, items[], tasks[]                            |

---

# Part 10: Technical Architecture

## Stack

| Layer     | Technology                 | Rationale                         |
| --------- | -------------------------- | --------------------------------- |
| Framework | Next.js 16 (App Router)    | Full-stack React, SSR, API routes |
| Language  | TypeScript                 | Type safety                       |
| Database  | PostgreSQL 16              | Relational + JSONB flexibility    |
| ORM       | Drizzle                    | Type-safe queries                 |
| Queue     | BullMQ + Redis             | Async job processing              |
| AI        | Claude API (Vision + Chat) | Recognition, NLP                  |
| Styling   | Tailwind CSS               | Utility-first                     |

## Service Architecture

| Service             | Responsibility                                    |
| ------------------- | ------------------------------------------------- |
| InventoryService    | CRUD for properties, locations, containers, items |
| HistoryService      | Append-only event logging                         |
| MovingService       | Moving projects and tasks                         |
| VisionService       | Image analysis via Claude Vision                  |
| BarcodeService      | Product lookup from UPC/EAN codes                 |
| ChatService         | Natural language queries (internal)               |
| SearchService       | Full-text and semantic search                     |
| DataCurrencyService | Staleness scoring, verification prompts           |
| ValuationService    | Value estimation and tracking                     |
| SharingService      | Household and family permissions                  |
| AgentService        | External agent query handling (MCP/API)           |
| TrackerService      | Bluetooth device management                       |
| LoanService         | Lending tracking and reminders                    |
| ExportService       | CSV, PDF, JSON generation                         |

## API & Agent Layer

| Interface      | Purpose                                 | Auth                  |
| -------------- | --------------------------------------- | --------------------- |
| REST API       | Internal app, web client                | Session/JWT           |
| REST API       | Personal automation                     | API tokens (Premium)  |
| MCP Server     | Claude and compatible agents            | User-authorized token |
| OAuth Provider | Third-party integrations                | OAuth 2.0             |
| Webhooks       | Event notifications to external systems | Signed payloads       |

## Platform Evolution Path

| Phase | App Platform                  | Capabilities                                                           |
| ----- | ----------------------------- | ---------------------------------------------------------------------- |
| 1-5   | PWA                           | Camera, QR/barcode, GPS, basic offline, network printing               |
| 6-7   | Native wrapper (Capacitor/RN) | + Full Bluetooth, NFC read/write, background location, AirTag/Tile SDK |
| 8+    | Native + MCP                  | + Agent queries, third-party integrations                              |

## PWA vs Native Capabilities

| Capability          | PWA                    | Native                |
| ------------------- | ---------------------- | --------------------- |
| Camera/photos       | ✓ Good                 | ✓ Better              |
| Barcode scanning    | ✓ Works                | ✓ Faster              |
| QR codes            | ✓ Works                | ✓ Better              |
| GPS/Location        | ✓ Good                 | ✓ Better (background) |
| Network printing    | ✓ Works                | ✓ Works               |
| Basic offline       | ✓ Service worker       | ✓ Better              |
| Web Bluetooth       | ⚠️ Limited             | ✓ Full                |
| NFC read            | ⚠️ Chrome Android only | ✓ Full                |
| NFC write           | ✗ No                   | ✓ Yes                 |
| Bluetooth printers  | ⚠️ Very limited        | ✓ Yes                 |
| AirTag/Tile SDK     | ✗ No                   | ✓ Yes                 |
| Background location | ✗ No                   | ✓ Yes                 |

**Strategy**: PWA validates PMF with ~80% of capabilities. Native unlocks the hardware differentiators.

## Offline Behavior

| Capability          | Offline Support                       |
| ------------------- | ------------------------------------- |
| Read inventory      | Full (cached)                         |
| Search              | Full (local index)                    |
| Add/edit items      | Queued for sync                       |
| Photo capture       | Stored locally, uploaded on reconnect |
| QR/barcode scanning | Works offline                         |
| Agent queries       | Requires connectivity                 |

**Conflict Resolution**: MVP uses last-write-wins with notification. Production will implement merge UI for conflicts. This is acknowledged technical debt.

---

# Part 11: Performance Targets

## Capture

| Metric                          | Target       |
| ------------------------------- | ------------ |
| Item added (photo to saved)     | < 10 seconds |
| User decision per AI suggestion | < 5 seconds  |
| Room inventory                  | < 5 minutes  |
| Batch 25 items                  | < 15 minutes |
| Container created               | < 15 seconds |
| Barcode scan to item            | < 3 seconds  |
| QR/NFC scan to contents         | < 2 seconds  |

## AI

| Metric                     | Target                            |
| -------------------------- | --------------------------------- |
| Recognition accuracy       | > 80% first-try                   |
| Acceptable suggestion rate | > 70% (user accepts without edit) |
| Barcode lookup success     | > 90% (common products)           |

## Query

| Metric                       | Target       |
| ---------------------------- | ------------ |
| Search results (app)         | < 1 second   |
| Search results (agent/API)   | < 2 seconds  |
| Item located with evidence   | < 30 seconds |
| Storage audit (typical unit) | < 10 minutes |
| Bluetooth tracker locate     | < 30 seconds |

## Data Currency

| Metric                            | Target                           |
| --------------------------------- | -------------------------------- |
| Inventory accuracy at 12 months   | > 90%                            |
| Verification prompt response rate | > 50%                            |
| Stale item detection              | Flag if not verified in 6 months |

---

# Part 12: Pricing Strategy

## Philosophy

- Free tier demonstrates value; paid unlocks scale
- One-time purchase for core value (anti-subscription-fatigue)
- User should never feel punished for using the product longer
- Hardware features (Bluetooth, NFC) are premium value
- API/Agent access is premium value
- Family plans enable multi-generational use

## Tiers

| Tier         | Price            | Limits                        | Features                                                            |
| ------------ | ---------------- | ----------------------------- | ------------------------------------------------------------------- |
| **Free**     | $0               | 50 items, 1 property          | Core capture, search, basic export                                  |
| **Personal** | $49.99 one-time  | Unlimited items, 3 properties | All workflows, PDF reports, QR codes                                |
| **Premium**  | $99.99 one-time  | Unlimited everything          | Priority AI, Bluetooth tracking, NFC, API access, agent integration |
| **Family**   | $149.99 one-time | 5 users, unlimited properties | Multi-household, family network, heir management                    |
| **Business** | $19.99/month     | Teams                         | Multi-user, cost basis, business reports (Future)                   |

**Note**: Business tier not in MVP scope. Defined for architecture planning only.

## Revenue Streams (Post-Scale)

| Stream                  | Model                                    |
| ----------------------- | ---------------------------------------- |
| Affiliate: Marketplaces | Commission on facilitated sales          |
| Affiliate: Storage      | Lead fee for provider referrals          |
| Affiliate: Moving       | Lead fee for mover referrals             |
| Affiliate: Insurance    | Lead fee for quotes                      |
| API Access              | Usage-based for high-volume integrations |

---

# Part 13: Growth Strategy

## Acquisition Flywheel

**Moving serves as acquisition**: High-intent moment captures users with immediate value during stressful event.

**Storage provides retention**: Ongoing utility beyond move (33% of Americans rent storage; creates recurring engagement).

**Hardware creates stickiness**: Once you've labeled boxes with QR codes and linked Bluetooth trackers, switching cost is real.

**Families create network effects**: One user invites household → household connects to extended family → network grows.

**Agent integration multiplies access**: Once users can query possessions through Claude, every AI interaction reinforces the platform.

## Retention Mechanics

| Mechanism              | Frequency         | Purpose                            |
| ---------------------- | ----------------- | ---------------------------------- |
| Verification prompts   | Every 6 months    | Keep data current, re-engage user  |
| Value updates          | Quarterly         | "Your inventory is worth $X"       |
| Warranty reminders     | As needed         | Practical value                    |
| Seasonal prompts       | 2x/year           | "Time to rotate winter/summer?"    |
| Declutter nudges       | Annual            | "Items unused for 2+ years"        |
| Loan reminders         | Weekly if overdue | Practical value                    |
| Tracker battery alerts | As needed         | Maintain hardware utility          |
| Agent usage            | Ongoing           | Every agent query reinforces value |

## B2B2C Partnerships (Post-Traction)

| Partner               | Value Exchange                                            |
| --------------------- | --------------------------------------------------------- |
| Moving companies      | They differentiate; we get distribution                   |
| Storage facilities    | They add tenant value; we get retention                   |
| Insurance carriers    | They reduce claim friction; we get premium positioning    |
| Real estate agents    | They give closing gifts; we get qualified leads           |
| AI platforms          | They get possession data access; we get distribution      |
| Hardware (Tile, etc.) | They get software integration; we get tracking capability |

## Platform Strategy

| Phase        | Focus                                            |
| ------------ | ------------------------------------------------ |
| 1. PWA       | Build core product, validate PMF                 |
| 2. Native    | Unlock hardware differentiation (Bluetooth, NFC) |
| 3. API/MCP   | Enable agent queries, personal automation        |
| 4. Ecosystem | Third-party integrations, marketplace            |

---

# Part 14: Development Roadmap

## Implementation Ordering (Solo-Founder Friendly)

Build order that maximizes real utility early:

1. Core inventory + location truth + search (A1-A3, B1, D1, E1)
2. Batch + containers + pack/unpack primitives (B2-B4, E2-E3)
3. Moving acquisition workflow (F1-F4)
4. Storage retention workflow (G1-G3)
5. Exports + insurance report (K1-K2, H1)
6. Undo + sync integrity hardening (L1-L2)
7. Claim/estate high-value outputs (H2, I1)
8. Platform expansion (J1-J4)

## Phase 1: Capture Foundation (Weeks 1-3)

**Goal**: Validate AI-assisted capture reduces friction to acceptable levels

- Photo capture component (mobile-optimized)
- Claude Vision integration
- Basic item CRUD
- Location hierarchy (Property → Location → Container → Item)
- Local storage (IndexedDB)
- QR code scanning (basic)

**Success**: < 30 seconds per item, > 70% AI accuracy

## Phase 2: Core Product (Weeks 4-6)

**Goal**: Complete inventory management product

- User authentication
- Cloud sync (PostgreSQL)
- Search with fuzzy matching
- Natural language search ("Where's my X?")
- Multiple properties
- Container management
- Barcode scanning + product lookup
- PWA with offline support

**Success**: Founder inventories 100+ items, search works reliably

## Phase 3: Workflows (Weeks 7-9)

**Goal**: Value delivery through guided workflows

- Moving workflow with checklists
- Storage workflow basics
- Insurance export (PDF)
- QR code generation + printing (network)
- Verification prompts
- Data currency scoring
- Loan tracking

**Success**: Complete end-to-end moving workflow with anxiety-relief checklists

## Phase 4: Early Access (Weeks 10-12)

**Goal**: Validate with real users

- Onboarding flow optimization
- First-run experience polish
- Undo/rollback for bulk actions
- Bug fixes and performance
- Early access release (100 users)
- Feedback collection

**Success**: > 30% complete meaningful inventory (50+ items), positive feedback

## Phase 5: Monetization (Weeks 13-16)

**Goal**: Validate willingness to pay

- Payment integration
- Tier enforcement
- Premium features activation
- Conversion tracking

**Success**: > 5% free-to-paid conversion

## Phase 6: Native Foundation (Weeks 17-22)

**Goal**: Unlock hardware capabilities

- Native wrapper (Capacitor or React Native)
- Full Bluetooth support
- NFC read/write
- Bluetooth label printer support
- Background location (storage proximity)
- App store deployment (iOS + Android)

**Success**: Bluetooth tracker linking works, NFC container tags work

## Phase 7: Platform Foundation (Weeks 23-28)

**Goal**: Enable external access

- REST API with documentation
- Personal API tokens (Premium tier)
- MCP server for Claude integration
- Agent query handling
- Multi-user collaboration (households)

**Success**: Users can query possessions via Claude; households can share

## Future Phases

| Phase | Features                                   | Dependency            |
| ----- | ------------------------------------------ | --------------------- |
| 8     | Family networks, cross-household sharing   | Multi-user foundation |
| 9     | AirTag/Tile SDK integration                | Native foundation     |
| 10    | Third-party agent OAuth (GPT, Siri, Alexa) | Platform traction     |
| 11    | Selling workflow, marketplace export       | User demand           |
| 12    | Estate features, heir management           | Family foundation     |
| 13    | Advanced AI (video sweep, visual search)   | Performance data      |

---

# Part 15: Success Metrics

## 90-Day Targets (PWA)

| Metric               | Target               |
| -------------------- | -------------------- |
| Users signed up      | 500+                 |
| Users with 50+ items | 100+                 |
| Paid conversions     | 25+                  |
| Average capture time | < 30 seconds         |
| AI accuracy          | > 70%                |
| First-run completion | > 60% add first item |

## 6-Month Targets (PWA + Early Native)

| Metric              | Target             |
| ------------------- | ------------------ |
| Total users         | 5,000+             |
| Paid users          | 500+               |
| Revenue             | $25K+              |
| 30-day retention    | > 40%              |
| Workflows completed | 2+ per active user |
| QR labels created   | 1,000+             |

## 12-Month Targets (Native + API)

| Metric                                  | Target       |
| --------------------------------------- | ------------ |
| Total users                             | 20,000+      |
| Paid users                              | 2,000+       |
| Revenue                                 | $100K+       |
| Data currency (user inventory accuracy) | > 85%        |
| NPS                                     | > 40         |
| Bluetooth trackers linked               | 500+         |
| API/Agent queries                       | 1,000+/month |

## Platform Targets (18-24 Months)

| Metric                   | Target      |
| ------------------------ | ----------- |
| Households with 2+ users | 20% of paid |
| Family networks created  | 100+        |
| Monthly agent queries    | 10,000+     |
| Third-party integrations | 3+          |

---

# Part 16: Risk Assessment

## Technical Risks

| Risk                              | Likelihood | Impact | Mitigation                                       |
| --------------------------------- | ---------- | ------ | ------------------------------------------------ |
| AI accuracy < 80%                 | Medium     | High   | Graceful fallback to manual; iterate prompts     |
| PWA hardware limitations blocking | Medium     | Medium | Plan for native from Phase 6                     |
| Offline sync conflicts            | Medium     | Medium | Last-write-wins MVP; merge UI later              |
| Bluetooth/NFC complexity          | Medium     | Medium | Start with common devices; expand support        |
| Claude API dependency             | Low        | High   | Abstract vision service; multi-provider possible |

## Market Risks

| Risk                                    | Likelihood | Impact    | Mitigation                                     |
| --------------------------------------- | ---------- | --------- | ---------------------------------------------- |
| Sortly prosumer tier                    | Medium     | High      | Speed to market; hardware + AI differentiation |
| Apple/Google native feature             | Low        | Very High | Hardware integration depth; agent platform     |
| AI assistants build possession tracking | Medium     | High      | First-mover; become the standard data source   |
| Economic downturn                       | Medium     | Medium    | Storage/insurance value persists               |

## Execution Risks

| Risk                           | Likelihood | Impact | Mitigation                             |
| ------------------------------ | ---------- | ------ | -------------------------------------- |
| Feature creep                  | High       | High   | This document; ruthless prioritization |
| Native development complexity  | Medium     | Medium | Use Capacitor for code sharing         |
| Solo founder bandwidth         | High       | Medium | AI-assisted development; focused scope |
| Hardware support fragmentation | Medium     | Medium | Start with mainstream devices only     |

---

# Part 17: Glossary

| Term                          | Definition                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| **Digital Twin**              | Digital representation of a physical possession with photos, metadata, location, history          |
| **Physical World Bridge**     | The app's role in connecting physical objects to digital records via camera, Bluetooth, NFC, etc. |
| **Location Truth**            | Reliable, evidence-backed understanding of where items are — the core value proposition           |
| **Property**                  | Physical location containing possessions (home, storage unit, office, vehicle)                    |
| **Location**                  | Subdivision within property (room, zone, shelf)                                                   |
| **Container**                 | Movable storage unit (box, bin, case, suitcase) — a first-class object                            |
| **Item**                      | Individual possession being tracked                                                               |
| **Household**                 | Group of users sharing an inventory context                                                       |
| **Family Network**            | Connected households with cross-visibility permissions                                            |
| **Verification**              | Confirming item is still at recorded location                                                     |
| **Data Currency**             | How up-to-date the inventory data is                                                              |
| **Evidence**                  | Photo or other proof of item state/location                                                       |
| **Actor**                     | User who performed an action (for audit trail)                                                    |
| **Disposition**               | Final handling of item (sold, donated, discarded, bequeathed)                                     |
| **Provenance**                | Origin and history of an item (gift, inheritance, purchase)                                       |
| **Tracker**                   | Bluetooth device (AirTag, Tile) linked to container or item                                       |
| **MCP**                       | Model Context Protocol — standard for AI agent tool integration                                   |
| **System of Record**          | Authoritative source of truth for a data domain                                                   |
| **First Acquisition Outcome** | Moving — the high-intent moment that captures users                                               |
| **First Retention Outcome**   | Storage — the ongoing utility that keeps users engaged                                            |

---

# Appendices

## Appendix A: Category Taxonomy

- Electronics
- Furniture
- Clothing & Accessories
- Kitchen & Dining
- Home & Garden
- Sports & Outdoors
- Tools & Hardware
- Books & Media
- Art & Collectibles
- Toys & Games
- Health & Personal Care
- Office & School
- Automotive
- Pet Supplies
- Documents & Records
- Seasonal & Holiday
- Jewelry & Watches
- Musical Instruments
- Other

## Appendix B: Competitive Feature Matrix

| Feature                     | Possessions.app  | Sortly     | Encircle | Everspruce | Home Contents |
| --------------------------- | ---------------- | ---------- | -------- | ---------- | ------------- |
| **Pricing**                 | $50-100 one-time | $74+/month | Free     | $45/year   | $5 one-time   |
| **AI Item Recognition**     | ✓ Core           | ✗          | ✗        | ✗          | ✗             |
| **Photo Capture**           | ✓                | ✓          | ✓        | ✓          | ✓             |
| **Multi-Location**          | ✓ Core           | Limited    | ✗        | ✓          | Limited       |
| **Multi-User Sync**         | ✓                | Paid       | ✗        | ✗          | ✗             |
| **QR Codes**                | ✓                | ✓          | ✗        | ✓          | ✗             |
| **NFC Support**             | ✓ (Native)       | ✗          | ✗        | ✗          | ✗             |
| **Bluetooth Trackers**      | ✓ (Native)       | ✗          | ✗        | ✗          | ✗             |
| **Natural Language Search** | ✓                | Basic      | ✗        | ✗          | ✗             |
| **Voice Entry**             | ✓                | ✗          | ✗        | ✗          | ✗             |
| **Moving Workflow**         | ✓ Purpose-built  | Generic    | ✗        | ✗          | ✗             |
| **Storage Workflow**        | ✓                | ✗          | ✗        | ✗          | ✗             |
| **Insurance Reports**       | ✓ Auto-gen       | Manual     | ✓        | ✓          | ✓             |
| **Agent/API Access**        | ✓ (Premium)      | ✗          | ✗        | ✗          | ✗             |
| **Offline Mode**            | ✓                | Limited    | ✓        | ✓          | ✓             |
| **Data Export**             | ✓ Always         | Paid       | ✓        | ✓          | ✓             |
| **Loan Tracking**           | ✓                | ✗          | ✗        | ✗          | ✗             |
| **Estate Planning**         | ✓                | ✗          | ✗        | ✗          | ✗             |

## Appendix C: Market Context

| Metric                           | Value                              |
| -------------------------------- | ---------------------------------- |
| Personal inventory market (2024) | $1.2-2.2B                          |
| Projected (2033)                 | $3.5-4.8B                          |
| CAGR                             | 7.8-16.2%                          |
| Americans moving annually        | 26M (11%)                          |
| Americans renting storage        | 33%                                |
| Storage recall failure           | 68% can't remember contents        |
| Subscription fatigue             | 57% canceled subscriptions in 2024 |
| US households                    | 130M+                              |
| AI assistant users               | 100M+ and growing                  |
| AirTag sales (2024)              | 100M+ cumulative                   |
| Average American lifetime moves  | 11.7                               |

## Appendix D: Hardware Integration Roadmap

| Hardware          | Phase      | Capability                      |
| ----------------- | ---------- | ------------------------------- |
| Camera            | PWA (1)    | Photo capture, barcode, QR      |
| QR codes          | PWA (1)    | Generate, scan, print (network) |
| GPS               | PWA (3)    | Location prompts                |
| Network printer   | PWA (3)    | Label printing                  |
| NFC read          | Native (6) | Container identification        |
| NFC write         | Native (6) | Container tag creation          |
| Bluetooth printer | Native (6) | Portable label printing         |
| Generic Bluetooth | Native (6) | Tracker proximity               |
| AirTag SDK        | Native (9) | Apple ecosystem tracking        |
| Tile SDK          | Native (9) | Cross-platform tracking         |

## Appendix E: Export & API Formats

| Format | Purpose                               | Contents                          |
| ------ | ------------------------------------- | --------------------------------- |
| CSV    | Spreadsheet import, data portability  | All fields, flat structure        |
| PDF    | Human-readable, insurance, sharing    | Photos, key fields, formatted     |
| JSON   | Full backup, migration, API responses | Complete data with schema         |
| MCP    | Agent queries                         | Structured responses per protocol |

## Appendix F: User Research Insights

**Moving Stress Statistics:**

- Moving rated as most stressful life event by 57% of survey respondents — higher than having a child, starting a new job, or divorce
- 31% of storage users cite moving as their reason for renting

**Storage Behavior:**

- 27% of storage users visit their units weekly
- 46% visit monthly
- 68% can't remember what's in storage after 3 months

**Subscription Fatigue:**

- 57% of consumers canceled at least one subscription in 2024 due to "subscription overload" (Deloitte)
- One-time purchase models are growing 6%

**Common Search Patterns Post-Move:**

- Immediate (72 hours): Chargers, medications, toiletries, coffee maker, kids' comfort items
- Settling (1-4 weeks): Kitchen tools, seasonal clothing, hobby equipment
- Long-term (3+ months): Holiday decorations, archived documents, rarely-used appliances

## Appendix G: Use Case Catalog

### A. Onboarding and Setup

| ID  | Use Case                               | Priority |
| --- | -------------------------------------- | -------- |
| A1  | Create account and secure device       | MVP      |
| A2  | Create home and core locations         | MVP      |
| A3  | Create storage unit location           | MVP      |
| A4  | Configure privacy, backups, and export | MVP      |

### B. Capture and Inventory Creation (Critical)

| ID  | Use Case                                           | Priority |
| --- | -------------------------------------------------- | -------- |
| B1  | Capture a single item (photo-first)                | MVP      |
| B2  | Capture multiple items in batch (multi-photo)      | MVP      |
| B3  | Capture a box/container and label it               | MVP      |
| B4  | Add items to a container during packing            | MVP      |
| B5  | Capture receipt/manual/warranty and attach to item | Phase 2  |
| B6  | Import existing inventory (CSV)                    | Phase 2  |
| B7  | Dedupe and merge duplicate items                   | Phase 2  |
| B8  | Correct an item with minimal friction              | MVP      |

### C. Organize and Maintain

| ID  | Use Case                                      | Priority |
| --- | --------------------------------------------- | -------- |
| C1  | Tag/categorize items                          | MVP      |
| C2  | Bulk edit items (tag, location, condition)    | Phase 2  |
| C3  | Create collections/projects                   | Phase 3  |
| C4  | Track condition changes (before/after photos) | Phase 3  |
| C5  | Track ownership and provenance                | Phase 3  |

### D. Find and Answer (Core Value)

| ID  | Use Case                                    | Priority |
| --- | ------------------------------------------- | -------- |
| D1  | Search items (text + filters)               | MVP      |
| D2  | Ask "Where is X?" and view evidence         | MVP      |
| D3  | Browse by location/container                | MVP      |
| D4  | Recover from "unknown location" (reconcile) | Phase 2  |
| D5  | Share a single item record                  | Phase 2  |

### E. Location Truth and Lifecycle Events

| ID  | Use Case                                      | Priority |
| --- | --------------------------------------------- | -------- |
| E1  | Move item to a new location                   | MVP      |
| E2  | Move a container and all contents             | MVP      |
| E3  | Unpack a container into a room (bulk relabel) | Phase 2  |
| E4  | Loan an item to a person and track return     | Phase 3  |
| E5  | Mark item lost/stolen and preserve history    | Phase 3  |
| E6  | Dispose/donate/sell an item (close lifecycle) | Phase 3  |

### F. Moving Workflow (First Acquisition Outcome)

| ID  | Use Case                               | Priority |
| --- | -------------------------------------- | -------- |
| F1  | Create a moving project                | Phase 3  |
| F2  | Generate packing plan by room/category | Phase 3  |
| F3  | Pack by room into containers (guided)  | Phase 3  |
| F4  | Print/export box labels and box list   | Phase 3  |
| F5  | Unpack by priority after move          | Phase 3  |
| F6  | Identify missing items after move      | Phase 3  |

### G. Storage Workflow (First Retention Outcome)

| ID  | Use Case                                       | Priority |
| --- | ---------------------------------------------- | -------- |
| G1  | Create storage unit structure (zones/shelves)  | Phase 4  |
| G2  | Deposit workflow (what went in, where placed)  | Phase 4  |
| G3  | Retrieve workflow (find item, update status)   | Phase 4  |
| G4  | Storage audit (confirm contents still present) | Phase 4  |
| G5  | Seasonal rotation workflow                     | Phase 4  |

### H. Insurance and Documentation (High-Value Outcome)

| ID  | Use Case                                        | Priority |
| --- | ----------------------------------------------- | -------- |
| H1  | Generate insurance-ready inventory report (PDF) | Phase 5  |
| H2  | Create claim packet for a loss event            | Phase 7  |
| H3  | Coverage gap check                              | Phase 7  |
| H4  | Store appraisals and link to items              | Phase 7  |

### I. Estate and Life Administration (High-Trust Outcome)

| ID  | Use Case                                      | Priority |
| --- | --------------------------------------------- | -------- |
| I1  | Create estate export                          | Phase 7  |
| I2  | Share read-only inventory with trusted person | Phase 7  |
| I3  | Create handoff instructions per collection    | Phase 7  |

### J. Resale, Declutter, and Replacement (Platform Expansion)

| ID  | Use Case                                | Priority |
| --- | --------------------------------------- | -------- |
| J1  | Create a declutter project              | Phase 8  |
| J2  | Prepare resale listing packet           | Phase 8  |
| J3  | Track sold item and retain proof        | Phase 8  |
| J4  | Replacement workflow (rebuy exact item) | Phase 8  |

### K. Exports, Backups, and Portability

| ID  | Use Case                        | Priority |
| --- | ------------------------------- | -------- |
| K1  | Export CSV (full inventory)     | Phase 5  |
| K2  | Export PDF report (with photos) | Phase 5  |
| K3  | Backup/restore to device        | Phase 6  |
| K4  | Delete account and data         | MVP      |

### L. Admin, Integrity, and Safety

| ID  | Use Case                       | Priority |
| --- | ------------------------------ | -------- |
| L1  | Undo/rollback bulk actions     | Phase 4  |
| L2  | Conflict resolution (sync)     | Phase 6  |
| L3  | Permissions and secure sharing | Phase 7  |

## Appendix H: Agent Integration Schema (Full)

```typescript
// ============================================
// Possessions MCP Server - Full API Definition
// ============================================

// === QUERY OPERATIONS (Read-only, immediate) ===

// Search items across inventory
possessions.search({
  query: string,           // Natural language or keywords
  filters?: {
    category?: string,
    location?: string,
    container?: string,
    minValue?: number,
    maxValue?: number,
    state?: ItemState,
    staleAfter?: date,     // Items not verified since
  },
  limit?: number,          // Default 20
}) → Item[]

// Get specific item by ID
possessions.getItem({ id: string }) → Item

// List items by location
possessions.listByLocation({
  propertyId?: string,
  locationId?: string,
  containerId?: string,
  includeContents?: boolean,  // Recurse into containers
}) → Item[]

// Get inventory statistics
possessions.getStats() → {
  totalItems: number,
  totalValue: number,
  itemsByCategory: Record<string, number>,
  itemsByLocation: Record<string, number>,
  staleCount: number,
  loansOutstanding: number,
  lastUpdated: date,
}

// Get outstanding loans
possessions.getLoans() → Loan[]

// Get items needing verification
possessions.getStaleItems({
  olderThan?: number  // Days, default 180
}) → Item[]

// === REPORT OPERATIONS (Read-only, may be slow) ===

// Generate formatted report
possessions.generateReport({
  type: 'insurance' | 'estate' | 'storage' | 'claim' | 'inventory',
  scope?: {
    locationId?: string,
    collectionId?: string,
    category?: string,
  },
  format?: 'pdf' | 'csv' | 'json',
}) → ReportUrl

// === MODIFICATION REQUESTS (Queued for app confirmation) ===

// Request to add new item
possessions.requestAdd({
  description: string,
  location?: string,
  category?: string,
  estimatedValue?: number,
}) → PendingAction

// Request to move item
possessions.requestMove({
  itemId: string,
  toLocation: string,
  toContainer?: string,
}) → PendingAction

// Request to verify item location
possessions.requestVerify({
  itemId: string,
}) → PendingAction

// Request to record loan
possessions.requestLoan({
  itemId: string,
  to: string,           // Borrower name
  returnDate?: date,
}) → PendingAction

// Request to mark item returned
possessions.requestReturn({
  loanId: string,
}) → PendingAction

// === STATUS OPERATIONS ===

// Check pending actions awaiting user confirmation
possessions.getPendingActions() → PendingAction[]

// Get action status
possessions.getActionStatus({ actionId: string }) → PendingAction

// === TYPES ===

interface Item {
  id: string;
  name: string;
  category: string;
  state: ItemState;
  location: Location;
  container?: Container;
  value?: number;
  photos: string[];      // URLs
  lastVerified: date;
  provenance?: Provenance;
  condition?: string;
}

type ItemState = 'DRAFT' | 'ACTIVE' | 'PACKED' | 'IN_TRANSIT' |
                 'STORED' | 'LOANED' | 'UNKNOWN' | 'ARCHIVED' | 'BEQUEATHED';

interface PendingAction {
  id: string;
  type: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'expired';
  createdAt: date;
  expiresAt: date;
  details: object;
}
```

---

## Document Changelog

| Version | Date         | Changes                                                                                                                                                                                                                                                                                                                                          |
| ------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.0     | January 2026 | Initial synthesis                                                                                                                                                                                                                                                                                                                                |
| 1.1     | January 2026 | Critic revision: resolved contradictions, added anxiety-relief principle                                                                                                                                                                                                                                                                         |
| 1.2     | January 2026 | Vision elevation: system of record, digital twins, agent platform                                                                                                                                                                                                                                                                                |
| 1.3     | January 2026 | Architecture correction: app as physical world bridge, agents as query layer                                                                                                                                                                                                                                                                     |
| 1.4     | January 2026 | Comprehensive update: renamed to PRODUCT.md, added Use Case Catalog (Appendix G), Security & Permissions (Part 8), Competitive Feature Matrix (Appendix B), User Research Insights (Appendix F), Accessibility (Principle 11), expanded onboarding flow, loan tracking, provenance, condition tracking, implementation ordering, full MCP schema |

---

_This document is the canonical source of truth for Possessions.app product development._

_We are building the system of record for personal possessions — an app that bridges physical and digital, creating infrastructure that spans devices, decades, and generations._

**Superseded documents** (archive, do not use for development):

- PRD v8
- value-prop.md
- market-research.md
- use-cases.md
- use-cases-chatgpt.md
