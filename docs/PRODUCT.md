# Possessions.app — Product Specification

Possessions.app is a system of record for personal possessions. It captures
items with AI-assisted photo, barcode and voice entry, keeps evidence-backed
**location truth** across homes, rooms, containers and storage units, and turns
that inventory into guided workflows for moving, storage, insurance, lending
and selling. The same data is queryable by AI agents through an MCP server and
a public REST API.

Tagline: **All your stuff, managed — without the chaos.**

## Principles

1. **AI does the tedious work; humans make fast decisions.** Capture,
   categorization, enrichment and suggestions are automated; the user confirms,
   rejects or corrects in seconds. Long forms are a failure.
2. **Data quality is the asset.** Standardized names and categories, deduped
   items, current values and verified locations.
3. **Lifecycle, not point solution.** Acquire → inventory → store → use → lend
   → value → sell/donate/dispose, all on one data foundation with no re-entry.
4. **The app is the physical-world bridge.** Camera, barcode/QR, NFC,
   Bluetooth and offline capture create the data; everything else consumes it.
5. **Value through integration.** Workflows connect to marketplaces, insurers,
   storage and movers; agents multiply access to the data.
6. **Compound value over time.** History, valuations and verification deepen
   with use; retention comes from value, not lock-in.
7. **Trust, privacy, portability.** User owns the data; export (CSV, PDF,
   JSON) is never paywalled; agent access is user-authorized and revocable;
   location data is used for real-time prompts only.
8. **Multi-user by design.** Households, scoped permissions and sharing are in
   the data model, with an audit trail of who did what.
9. **Calm during high-stakes moments.** Checklists, progress indicators and
   verification steps are built into moving, insurance and storage workflows.
10. **Accessible.** Screen-reader support, adequate contrast, large touch
    targets, voice as a first-class input.

## Design rules

- Evidence first, metadata second: a photo with no name is a valid item.
- Capture now, refine later: incomplete items save as `DRAFT`.
- "Unknown" is a valid location.
- Containers are first-class objects with their own identity, QR and NFC tags.
- Mobile-first capture, any-device review.
- App creates and modifies; agents query and request.

## What it is / is not

| Is                                                                                                        | Is not                          |
| --------------------------------------------------------------------------------------------------------- | ------------------------------- |
| A multi-location inventory of what matters (high-value, often-lost, stored, in-transit, documented items) | A spreadsheet with photos       |
| Typical scope: 100–500 items per person                                                                   | A catalog of every object owned |
| Guided workflows on one inventory                                                                         | A one-time moving checklist     |
| Consumer product                                                                                          | An enterprise asset tracker     |
| Exportable, user-owned data                                                                               | Ad-supported or data-harvesting |
| App-first with agent access                                                                               | Agent-first                     |

## Target users

| Segment                | Need                                         | Role        |
| ---------------------- | -------------------------------------------- | ----------- |
| Movers and re-settlers | Box amnesia, lost items, duplicate purchases | Acquisition |
| Storage users          | Knowing what is in the unit and where        | Retention   |
| Life administrators    | Insurance readiness, claims documentation    | High value  |
| Collectors             | Documentation and valuation tracking         | Expansion   |
| AI-forward users       | Querying possessions from their assistant    | Expansion   |

Out of scope: one-time movers, minimalists, checklist-only users, business
inventory.

## Interfaces

| Interface  | Role                                            | Built on                                          |
| ---------- | ----------------------------------------------- | ------------------------------------------------- |
| Mobile app | Capture and hardware bridge                     | Next.js PWA wrapped with Capacitor (iOS, Android) |
| Web app    | Review, manage, reports, settings               | Same Next.js app                                  |
| REST API   | App backend; public `/api/v1` with OpenAPI spec | Session auth; API keys; OAuth 2.0 provider        |
| MCP server | Agent queries and modification requests         | `src/mcp/server.ts`                               |

**Agent boundary.** Agents can search, read items, list contents, and generate
reports. Agent writes are queued as pending actions the user confirms in the
app (`/pending-actions`). Agents cannot capture photos, scan, use Bluetooth or
NFC, print, or delete.

MCP tools:

| Tool             | Behavior                                                      |
| ---------------- | ------------------------------------------------------------- |
| `search`         | Query by name, category, notes; filter by category and state  |
| `getItem`        | Item detail by ID                                             |
| `listByArea`     | Items in an area                                              |
| `generateReport` | `summary`, `byCategory`, `byLocation`, `byState`, `highValue` |
| `requestAdd`     | Queue an item add for app confirmation                        |
| `requestMove`    | Queue an item move for app confirmation                       |

## Core workflows

### Onboarding

Sign in (email/password, Google, Apple) → create first location → guided first
capture → first search. Biometric unlock on native. Incomplete data never
blocks saving. Life-stage inventory templates (`/inventory-templates`) seed
suggested items.

### Capture

| Mode           | Notes                                                                 |
| -------------- | --------------------------------------------------------------------- |
| Single photo   | Claude Vision suggests name, category, value                          |
| Batch          | Multi-photo capture (`/items/batch`)                                  |
| Voice          | Speech recognition with confirmation dialog                           |
| Barcode        | Product lookup (barcode service, Amazon product lookup)               |
| QR / NFC       | Open a container's contents; QR format `possessions://container/{id}` |
| CSV import     | `/settings/import`                                                    |
| Item templates | Prefilled common items                                                |

AI suggestion handling: high confidence is a one-tap confirm; medium is
editable; low is shown as a guess; manual entry is always one tap away.
Corrections are recorded. Photo-only items are `DRAFT` and listed at `/drafts`.

### Find

Search bar with natural-language queries and chat (`/chat`). Results show
location (location → area → container), photo evidence, last-verified date and
recent history, with one-tap location correction. Browse by location,
container, category, value or state. Bluetooth proximity for linked trackers.

### Moving

Move projects (`/moves`) with tasks and reminders; room-by-room packing plans
(`/packing/[areaId]`); QR label printing (network and Bluetooth printers);
container packing; loading verification; move-day checklist; arrival
verification and unpacking; address-change checklist. Supporting services:
truck rental, moving labor, full-service mover and moving-insurance quotes
(provider data is mocked).

### Storage

Storage units with zones (`/storage-units`), deposit and retrieval through
containers, verification and audit (`/verify`, `/reconcile`), storage finder
(`/storage-finder`, mocked provider data).

### Insurance

Insurance policies, PDF insurance report (`/insurance/report`), coverage-gap
analysis (`/insurance/coverage-gaps`), high-value verification, valuation
history per item, document attachment (receipts, manuals, appraisals), home
insurance quotes (mocked provider data).

### Lending

Loan an item to a person with expected return; item shows as `LOANED`;
return confirmation; outstanding and overdue loans at `/loans`; alerts.

### Selling and disposal

List, unlist, mark sold, donate or dispose (`/selling`); trade-in quotes
(`/trade-in`, mocked provider data); Amazon buy-again for replacements.
Declutter projects exist in the data model.

### Data currency

Staleness scoring and verification prompts (`/verify`,
`/settings/verification`), configurable prompt frequency
(`/settings/notifications`), reconciliation of `UNKNOWN` items, duplicate
detection and merge, condition tracking, data-quality analytics
(`/analytics/*`).

### Multi-user and sharing

Households with invitations, members, activity and permissions. Permission
levels: `view`, `edit`, `admin`. Share scopes: single item, location, or full
inventory; public share links (`/share/[code]`). Sharing settings at
`/settings/sharing`.

### Data safety

Undo for bulk actions; offline sync with conflict resolution UI
(`/settings/conflicts`); local backup/restore (`/settings/backup`); export CSV,
PDF, JSON (`/settings/export`); account deletion.

### Integrations

API tokens (`/settings/api-tokens`), OAuth clients and consents, Siri
Shortcuts (`/settings/siri-shortcuts`), Tile account linking, AirTag detection
over BLE (location via the Find My app), tracker battery alerts, printer and
tracker marketplace recommendations.

## Data model

```
User
  └── Household (members, permissions)
Location (home, storage unit, office, vehicle)
  └── Area (room, zone, shelf)
       └── Container (box, bin, bag; QR, NFC, tracker) [optional]
            └── Item
                 └── ItemHistory (append-only)
Project (move | declutter | audit) → items, tasks
```

38 schema files in `src/db/schema/`.

### Item states

| State                         | Meaning                        |
| ----------------------------- | ------------------------------ |
| `DRAFT`                       | Minimal data, needs completion |
| `ACTIVE`                      | In a known location            |
| `PACKED`                      | Inside a closed container      |
| `IN_TRANSIT`                  | Moving between locations       |
| `STORED`                      | Long-term storage              |
| `LOANED`                      | With a person                  |
| `LISTED`                      | Listed for sale                |
| `UNKNOWN`                     | User cannot find it            |
| `SOLD`, `DONATED`, `DISPOSED` | Terminal                       |

Item condition: `new`, `excellent`, `good`, `fair`, `poor`.

History records creation, moves, state changes, verification, valuation,
condition, loans and returns, disposal, and corrections, each with actor,
timestamp and optional evidence photo.

### Category taxonomy

Electronics; Furniture; Clothing & Accessories; Kitchen & Dining; Home &
Garden; Sports & Outdoors; Tools & Hardware; Books & Media; Art &
Collectibles; Toys & Games; Health & Personal Care; Office & School;
Automotive; Pet Supplies; Documents & Records; Seasonal & Holiday; Jewelry &
Watches; Musical Instruments; Other.

## Technical shape

| Layer            | Technology                                    |
| ---------------- | --------------------------------------------- |
| Framework        | Next.js 16 (App Router), TypeScript           |
| Database         | PostgreSQL + Drizzle ORM                      |
| Queue            | BullMQ + Redis (vision, item, export workers) |
| AI               | Anthropic Claude (Vision + Messages)          |
| UI               | Tailwind CSS, shadcn/ui                       |
| Native / offline | Capacitor, Dexie (IndexedDB)                  |
| Payments         | Stripe                                        |

Size: 272 API routes, 63 app pages, 75 services. No production deployment.

## Pricing

Defined in `src/services/stripe` as yearly subscriptions:

| Tier     | Price     | Limits                  | Features                                                              |
| -------- | --------- | ----------------------- | --------------------------------------------------------------------- |
| Free     | $0        | 50 items, 1 property    | Basic search, photo capture                                           |
| Personal | $49.99/yr | 500 items, 3 properties | Advanced search, AI categorization, moving workflow, priority support |
| Premium  | $99.99/yr | Unlimited               | Insurance reports, valuation tracking, family sharing, CSV/PDF export |

Item and property limits are enforced by tier.

## Performance targets

| Metric                            | Target                   |
| --------------------------------- | ------------------------ |
| Photo to saved item               | < 10 s                   |
| Barcode scan to item              | < 3 s                    |
| QR/NFC scan to contents           | < 2 s                    |
| Room inventory                    | < 5 min                  |
| Batch of 25 items                 | < 15 min                 |
| Search (app / API)                | < 1 s / < 2 s            |
| Item located with evidence        | < 30 s                   |
| Storage audit                     | < 10 min                 |
| AI recognition first-try accuracy | > 80%                    |
| Inventory accuracy at 12 months   | > 90%                    |
| Stale flag                        | Not verified in 6 months |

## Not built

- Production deployment.
- Live provider APIs for moving, storage, insurance and trade-in quotes (mock
  data today).
- Family networks: cross-household visibility beyond a single household.
- Estate workflow: heir role and assignment, executor access, estate export,
  handoff instructions, heir claiming.
- Provenance records (gift, inheritance, purchase origin).
- Family and Business pricing tiers.
- MCP tools for loans, stale items, verify/loan/return requests and pending
  action status; insurance/estate/claim report types via MCP.
- Insurance claim packet export.
- Marketplace listing generation and posting.
- GPS proximity prompts near storage units; seasonal rotation prompts.
- Outbound webhooks.
- Two-factor authentication.
- Video room sweep and visual search.
- Affiliate and partner revenue (marketplaces, storage, movers, insurers).
