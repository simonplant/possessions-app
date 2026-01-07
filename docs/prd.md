# Possessions.app — Gold Master Product Requirements Document

**Version:** 8.0 (Canonical / Build-Ready)  
**Target:** Solo Founder + AI Coding Agents  
**Product Class:** Personal Asset Management Platform  
**Core Thesis:** Possession data is untapped infrastructure. AI makes it capturable and maintainable. Value flows through workflows and integrations.

---

## 1. Product Constitution (Non-Negotiable Principles)

These principles define what this product is. Any implementation that violates them is incorrect.

### 1.1 AI Does the Hard Work

**Humans are unreliable data entry operators. AI is not.**

The platform succeeds only if AI handles:

- **Initial capture:** Vision recognition, automatic categorization, value estimation
- **Data quality:** Standardization, deduplication, enrichment
- **Data currency:** Detecting changes, prompting verification, inferring state from behavior
- **Recommendations:** What to keep, sell, donate, insure, store

**Rule:** If a human must do tedious data work, the product has failed.

### 1.2 Data Quality is the Moat

**Garbage in, garbage out. Comprehensive, accurate, current data is the asset.**

- Items have standardized names, categories, and attributes
- Values are estimated and updated based on market data
- Location accuracy is continuously verified
- Duplicates are detected and merged
- Missing data is inferred or prompted

**Rule:** The platform's value is directly proportional to data quality.

### 1.3 Lifecycle Platform, Not Point Solution

**Possessions move through a lifecycle. The platform serves the entire journey.**

```
Acquire → Inventory → Store → Use → Lend → Value → Sell/Donate/Dispose → (Estate)
```

Every workflow shares the same data foundation. No silos. No re-entry.

**Rule:** If a possession lifecycle event requires leaving the platform, that's a gap to fill.

### 1.4 Value Through Integration

**Data alone is inert. Value is created when data connects to action.**

- Selling: Generate listings, connect to marketplaces
- Insurance: Generate documentation, connect to carriers
- Storage: Optimize decisions, connect to providers
- Moving: Generate manifests, connect to movers
- Estate: Generate inventories, connect to legal/family

**Rule:** Every major workflow should have an integration path.

### 1.5 Compound Value Over Time

**The longer you use it, the more valuable it becomes.**

- Inventory grows
- History deepens
- Valuations improve
- Patterns emerge
- Switching cost increases naturally (through value, not lock-in)

**Rule:** Design for decade-long relationships, not one-time transactions.

---

## 2. Problem Definition

### 2.1 The Core Problem

**Physical possessions are the largest unmanaged data set in most people's lives.**

The average household owns 300,000+ items. The average person can recall maybe 1% of them with any accuracy. This creates:

| Problem                          | Consequence                                                          |
| -------------------------------- | -------------------------------------------------------------------- |
| Don't know what they own         | Duplicate purchases, forgotten assets                                |
| Don't know where things are      | Wasted time, frustration, failed retrieval                           |
| Don't know what things are worth | Underinsured, poor selling decisions, estate disputes                |
| Don't know how to optimize       | Paying for storage of worthless items, missing selling opportunities |
| Can't prove ownership            | Failed insurance claims, estate complications                        |

### 2.2 Why This Problem Persists

**Creating and maintaining an accurate inventory is tedious. Humans don't do tedious.**

| Approach         | Why It Fails                                                       |
| ---------------- | ------------------------------------------------------------------ |
| Manual inventory | Takes 40+ hours for average home; abandoned before completion      |
| Spreadsheets     | Tedious entry, no photos, no maintenance, goes stale               |
| Basic apps       | Photo capture exists, but no AI assistance, no lifecycle workflows |
| Moving apps      | Useful for 2 weeks, then abandoned                                 |
| Insurance apps   | Focused on claims, not daily utility                               |

**The fatal flaw:** All existing approaches require ongoing human effort to maintain. Data quality degrades immediately after initial entry.

### 2.3 The Market Gap

**No single platform provides comprehensive possession management across the lifecycle.**

The market is fragmented:

- Inventory apps (Sortly, Home Inventory) — capture-focused, B2B pricing
- Moving apps (Moving Organizer, MoveAdvisor) — single-use, abandoned post-move
- Label/QR apps — utility only, no data platform
- Insurance documentation — claims-focused, not daily use
- Resale platforms — selling only, no inventory context
- Storage management — facility-focused, not user-focused

**The opportunity:** A unified platform where comprehensive possession data powers all lifecycle workflows.

---

## 3. Winning Moment (Success Criteria)

### 3.1 Primary Win: Effortless Comprehensive Capture

**A user's entire household is inventoried accurately in hours, not weeks.**

| Metric                             | Target                                     |
| ---------------------------------- | ------------------------------------------ |
| Time to inventory average room     | < 5 minutes                                |
| Time to inventory average home     | < 4 hours total effort                     |
| AI accuracy on item identification | > 80%                                      |
| User effort per item               | < 5 seconds (confirm/reject AI suggestion) |

**Test:** User completes whole-home inventory without abandoning due to tedium.

### 3.2 Secondary Win: Automatic Currency

**The inventory stays current without ongoing user effort.**

| Mechanism            | Implementation                                |
| -------------------- | --------------------------------------------- |
| Smart prompts        | "You haven't verified the garage in 6 months" |
| Event triggers       | Moving triggers re-verification workflow      |
| Behavioral inference | App opened at storage unit → prompt to scan   |
| Integration signals  | Purchase data suggests new items              |
| Passive updates      | Market values refresh automatically           |

**Test:** Inventory accuracy remains >90% at 12 months without manual maintenance sessions.

### 3.3 Tertiary Win: Realized Value

**Users achieve concrete outcomes through workflows powered by their data.**

| Workflow | Value Delivered                                              |
| -------- | ------------------------------------------------------------ |
| Find     | Located item in < 30 seconds with photo evidence             |
| Sell     | Generated optimal listing, sold above expected value         |
| Insure   | Generated documentation, claim approved                      |
| Store    | Optimized storage vs. disposal, reduced costs                |
| Move     | Complete manifest, nothing lost, efficient unpacking         |
| Downsize | Clear keep/sell/donate recommendations, executed efficiently |

**Test:** Users report measurable value (time saved, money earned/saved, stress avoided).

---

## 4. User Profiles

These profiles represent aspirational states, not pathologies. Users want to be organized and efficient; they just lack the tools and time.

### 4.1 The Efficient Household Manager

**"I want my home to run smoothly without constant mental overhead."**

- **Situation:** Busy professional or parent, owns a home, accumulates possessions naturally
- **Current state:** Generally organized, but can't find things when needed, no inventory, vaguely concerned about insurance coverage
- **Goal:** Know what they own, where it is, and trust that information is accurate
- **Value from platform:**
  - Finds things instantly instead of searching
  - Insurance documentation ready if needed
  - Informed decisions about keeping vs. disposing
- **Pricing tolerance:** $50-100 one-time or $10/month for clear value

### 4.2 The Collector / Enthusiast

**"My collection is valuable and I need to manage it properly."**

- **Situation:** Collects specific category (watches, art, wine, sneakers, vinyl, sports memorabilia, tools, etc.)
- **Current state:** Spreadsheets or specialized apps that don't connect to rest of possessions, concerned about documentation for insurance and eventual sale
- **Goal:** Comprehensive documentation with provenance, valuation tracking, condition monitoring
- **Value from platform:**
  - Professional-grade documentation
  - Market value tracking
  - Insurance-ready records with photos and provenance
  - Optimal selling when ready (right platform, right timing)
- **Pricing tolerance:** $100+ one-time, premium tier for advanced features

### 4.3 The Multi-Property Owner

**"I have assets spread across multiple locations and need a unified view."**

- **Situation:** Primary home + vacation home + storage unit + items at family members' homes
- **Current state:** Mental model only, frequently forgets what's where, duplicates purchases
- **Goal:** Single source of truth across all locations
- **Value from platform:**
  - Unified search across all properties
  - Location-specific inventory views
  - Move items between properties with history
  - Storage cost optimization (what's worth storing vs. disposing)
- **Pricing tolerance:** $100+ for multi-property support

### 4.4 The Life Transition Navigator

**"I'm going through a major change and need to get organized."**

- **Situation:** Moving, downsizing, divorce, death in family, retirement
- **Current state:** Overwhelmed by the volume of decisions, no clear picture of what they own
- **Goal:** Clear inventory to make informed decisions quickly
- **Value from platform:**
  - Rapid capture gets inventory done in days not weeks
  - Valuation helps prioritize what to keep/sell/donate
  - Moving manifest ensures nothing is lost
  - Downsizing recommendations based on data
- **Pricing tolerance:** $50-100, willing to pay for reduced stress

### 4.5 The Estate Planner / Executor

**"I need to document assets for legal/family purposes."**

- **Situation:** Planning estate, serving as executor, managing elderly parent's affairs
- **Current state:** No documentation exists, creating inventory from scratch under time pressure
- **Goal:** Legally defensible documentation of assets and their disposition
- **Value from platform:**
  - Comprehensive inventory with photos and values
  - Exportable documentation for legal purposes
  - Shareable views for family members / attorneys
  - Assignment of items to beneficiaries
- **Pricing tolerance:** $100+ for estate features

### 4.6 The Small Business Operator

**"I have business inventory mixed with personal possessions."**

- **Situation:** Home-based business, side hustle with inventory (reseller, crafter, consultant)
- **Current state:** Business and personal items commingled, poor tracking, tax complications
- **Goal:** Separate business inventory view with cost basis and sale tracking
- **Value from platform:**
  - Business vs. personal categorization
  - Cost basis tracking for tax purposes
  - Inventory for resale with listing generation
  - Profit/loss visibility
- **Pricing tolerance:** Business tier pricing, $15-30/month

---

## 5. System Overview

Possessions.app is a **personal asset management platform** that serves as the comprehensive system of record for physical possessions.

### 5.1 Platform Architecture (Conceptual)

```
┌─────────────────────────────────────────────────────────────────┐
│                     WORKFLOW LAYER                              │
│  Moving │ Selling │ Insurance │ Storage │ Estate │ Downsizing  │
├─────────────────────────────────────────────────────────────────┤
│                     INTEGRATION LAYER                           │
│  Marketplaces │ Insurance │ Movers │ Storage │ Valuations      │
├─────────────────────────────────────────────────────────────────┤
│                     INTELLIGENCE LAYER                          │
│  Vision AI │ Valuation │ Recommendations │ Quality Maintenance  │
├─────────────────────────────────────────────────────────────────┤
│                     DATA LAYER                                  │
│  Items │ Locations │ History │ Media │ Values │ Relationships  │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Value Creation Model

1. **Capture:** AI-powered ingestion creates comprehensive inventory with minimal effort
2. **Enrich:** AI standardizes, categorizes, values, and connects items
3. **Maintain:** AI detects staleness and prompts or infers updates
4. **Deliver:** Workflows and integrations turn data into outcomes

---

## 6. Data Model

### 6.1 Core Entities

| Entity          | Description                                                           |
| --------------- | --------------------------------------------------------------------- |
| **User**        | Account holder                                                        |
| **Property**    | Physical location (Home, Storage Unit, Vacation Home, Parent's House) |
| **Location**    | Area within Property (Room, Shelf, Zone)                              |
| **Container**   | Movable unit (Box, Bin, Case, Bag)                                    |
| **Item**        | Individual possession                                                 |
| **ItemHistory** | Immutable event log for Item                                          |
| **Collection**  | User-defined grouping (e.g., "Wine Collection", "Camera Gear")        |
| **Person**      | Non-user entity (borrower, beneficiary, family member)                |
| **Loan**        | Temporary assignment of Item to Person                                |
| **Listing**     | Item offered for sale with platform/price                             |
| **Valuation**   | Point-in-time value estimate with source                              |

### 6.2 Item Attributes (AI-Enriched)

| Attribute       | Source                 | Notes                        |
| --------------- | ---------------------- | ---------------------------- |
| name            | AI + user confirmation | Standardized naming          |
| description     | AI-generated           | Natural language description |
| category        | AI-assigned            | Hierarchical taxonomy        |
| brand           | AI-extracted           | From photo/text              |
| model           | AI-extracted           | From photo/text              |
| condition       | AI-estimated + user    | Excellent/Good/Fair/Poor     |
| estimated_value | AI + market data       | Updated periodically         |
| purchase_price  | User-provided          | Optional                     |
| purchase_date   | User-provided          | Optional                     |
| photos          | User-captured          | Multiple supported           |
| tags            | AI + user              | Flexible metadata            |
| notes           | User-provided          | Free text                    |
| warranty_expiry | User-provided          | Optional                     |
| serial_number   | User-provided          | Optional                     |
| provenance      | User-provided          | For collectibles             |

### 6.3 Item State Machine

| State      | Description                     | Transitions To                          |
| ---------- | ------------------------------- | --------------------------------------- |
| ACTIVE     | In use at known location        | STORED, PACKED, LOANED, LISTED, UNKNOWN |
| STORED     | In long-term storage            | ACTIVE, LISTED, DISPOSED                |
| PACKED     | In container for moving         | IN_TRANSIT, ACTIVE                      |
| IN_TRANSIT | Moving between properties       | ACTIVE, STORED                          |
| LOANED     | Temporarily with another person | ACTIVE, UNKNOWN                         |
| LISTED     | For sale on a platform          | ACTIVE, SOLD                            |
| SOLD       | Transaction completed           | (terminal)                              |
| DONATED    | Given away                      | (terminal)                              |
| DISPOSED   | Discarded                       | (terminal)                              |
| UNKNOWN    | Can't locate                    | (any active state when found)           |

### 6.4 Location Hierarchy

```
Property
├── Location (optional)
│   ├── Container (optional)
│   │   └── Item
│   └── Item (loose)
├── Container (directly in Property)
│   └── Item
└── Item (directly in Property, no location)
```

**Flexibility:** Hierarchy levels are optional. A simple inventory can be flat. Complex scenarios can nest deeply.

### 6.5 History & Provenance

Every state or location change creates an immutable `ItemHistory` record:

```
item_id
event_type (CREATED, MOVED, STATE_CHANGE, VALUED, VERIFIED, EDITED)
previous_state
new_state
from_location_id
to_location_id
actor (user_id or "system")
timestamp
evidence_photo_id (optional)
notes
metadata (JSON for event-specific data)
```

**Rule:** History is append-only. Never edited or deleted.

---

## 7. AI Capabilities (Core Value Engine)

### 7.1 Vision Recognition

| Capability             | Implementation                | Accuracy Target |
| ---------------------- | ----------------------------- | --------------- |
| Item identification    | OpenAI Vision / Claude Vision | >80%            |
| Category assignment    | Classification model          | >90%            |
| Brand/model extraction | OCR + knowledge base          | >70%            |
| Quantity detection     | Vision model                  | >85%            |
| Condition estimation   | Vision model + rules          | >75%            |
| Text extraction        | OCR                           | >95%            |

### 7.2 Data Enrichment

| Capability             | Implementation                                           |
| ---------------------- | -------------------------------------------------------- |
| Standardized naming    | LLM normalization ("TV" → "Television, Samsung 55-inch") |
| Category hierarchy     | Mapping to standard taxonomy                             |
| Value estimation       | Market data lookup + LLM estimation                      |
| Duplicate detection    | Similarity matching on name + photos                     |
| Missing data inference | LLM reasoning from context                               |

### 7.3 Data Currency Maintenance

| Mechanism            | Trigger                          | Action                         |
| -------------------- | -------------------------------- | ------------------------------ |
| Verification prompts | Time since last verification     | "Is this still in the garage?" |
| Event-based updates  | Moving workflow initiated        | Re-verify locations            |
| Behavioral inference | App opened at storage unit (GPS) | Suggest verification           |
| Value refresh        | Market data update               | Recalculate estimated values   |
| Staleness detection  | No activity on item for N months | Flag for review                |

### 7.4 Recommendations Engine

| Recommendation             | Based On                                    |
| -------------------------- | ------------------------------------------- |
| "Consider selling"         | Low usage + positive market + storage cost  |
| "Consider donating"        | Low value + low usage + space constraint    |
| "Verify location"          | Time since verification + importance        |
| "Add to insurance"         | High value + not documented                 |
| "Optimal selling platform" | Category + value + historical success rates |

### 7.5 AI Behavioral Rules

1. AI suggestions are never authoritative — user confirms or overrides
2. Failed AI gracefully degrades to manual mode
3. AI processing is asynchronous where possible
4. Confidence scores are logged for model improvement
5. AI never deletes or overwrites user data without confirmation

---

## 8. Functional Requirements

### 8.1 Capture & Ingestion

#### FR-1.1 Photo Capture with AI Recognition

- User photographs item(s)
- AI returns item suggestions within 5 seconds
- User confirms, edits, or rejects each suggestion
- Photo becomes primary evidence
- Total time per item: <10 seconds average

#### FR-1.2 Video Sweep Capture

- User records video of room/area
- System extracts keyframes
- AI identifies distinct items
- Draft inventory presented for bulk confirmation
- Total time per room: <5 minutes

#### FR-1.3 Container Quick Capture

- User creates container (Box, Bin, etc.)
- Photographs contents (single photo)
- AI extracts items asynchronously
- Container immediately usable
- Notification when AI processing complete

#### FR-1.4 Batch Import

- Select multiple photos from camera roll
- AI processes batch
- Group by detected context/location
- User confirms groupings

#### FR-1.5 Manual Entry (Fallback)

- Always available as fallback
- Autocomplete from knowledge base
- Suggest category and attributes
- Photo optional but encouraged

### 8.2 Search & Retrieval

#### FR-2.1 Global Search

- Search across: item names, descriptions, categories, locations, containers, tags, notes
- Fuzzy matching with typo tolerance
- Natural language support ("my kitchen appliances")
- Results show: photo thumbnail, location breadcrumb, last verified date

#### FR-2.2 Filtered Views

- By property
- By location
- By category
- By state (active, stored, loaned, etc.)
- By value range
- By collection
- By verification status (stale, verified, unknown)

#### FR-2.3 Collection Views

- User-defined groupings
- Cross-location (collection spans multiple properties)
- Aggregate statistics (count, total value)

### 8.3 Inventory Management

#### FR-3.1 CRUD Operations

- Create, read, update, delete for all entities
- Bulk operations (multi-select for move, delete, categorize)
- Undo for destructive actions

#### FR-3.2 Location Management

- Create/edit/delete properties, locations, containers
- Move containers between locations
- Move items between containers
- Merge containers
- Split containers

#### FR-3.3 State Management

- Explicit state transitions with confirmation
- State history preserved
- Validation (can't transition to impossible state)

### 8.4 Lifecycle Workflows

#### FR-4.1 Moving Workflow

1. Create destination property
2. Initiate move
3. Pack items into containers (ACTIVE → PACKED)
4. Mark containers for transit (PACKED → IN_TRANSIT)
5. Generate moving manifest (PDF)
6. Mark containers arrived
7. Unpack and verify (IN_TRANSIT → ACTIVE)
8. Generate completion report

#### FR-4.2 Selling Workflow

1. Select item(s) to sell
2. AI suggests optimal platform based on category/value
3. AI generates listing copy and selects best photo
4. Mark as LISTED with platform and asking price
5. Track status (listed, pending, sold)
6. Mark as SOLD with final price
7. History preserves sale record

#### FR-4.3 Insurance Documentation Workflow

1. Select scope (property, category, value threshold)
2. Generate documentation package:
   - Item list with descriptions
   - Photos
   - Estimated values
   - Location information
3. Export as PDF or CSV
4. Works offline

#### FR-4.4 Storage Optimization Workflow

1. View stored items with values
2. Calculate storage cost per item (total cost / items)
3. Flag items where storage cost exceeds value
4. AI recommends: keep, sell, donate, dispose
5. Execute recommendations through respective workflows

#### FR-4.5 Downsizing Workflow

1. Set target (reduce by X%, fit into Y space)
2. AI ranks items by: value retained, usage frequency, sentiment
3. Categorize into: definitely keep, consider selling, consider donating, dispose
4. Execute decisions through respective workflows
5. Track progress toward goal

#### FR-4.6 Lending Workflow

1. Mark item as LOANED to Person
2. Record expected return date
3. System sends reminders
4. Mark as returned (LOANED → ACTIVE)
5. History preserves lending record

#### FR-4.7 Estate Preparation Workflow

1. Tag items with intended beneficiaries
2. Add notes for specific items
3. Generate estate inventory report
4. Share read-only view with family/attorney
5. Export legal-ready documentation

### 8.5 Valuation Features

#### FR-5.1 Value Estimation

- AI estimates value on capture
- Confidence level displayed
- User can override
- Market data refresh updates estimates

#### FR-5.2 Value Tracking

- Point-in-time valuations stored
- Value history graph
- Total portfolio value by property/category
- Value change alerts

#### FR-5.3 Cost Basis Tracking (Optional)

- Record purchase price and date
- Calculate depreciation
- Track for tax purposes (business inventory)

### 8.6 Collaboration Features

#### FR-6.1 Multi-User Access

- Invite by email or share link
- Permission levels: Owner, Editor, Viewer
- Real-time sync
- Activity log

#### FR-6.2 Sharing

- Share specific property or collection (not whole account)
- Read-only share links for external parties
- Expiring links option

### 8.7 Export & Reporting

#### FR-7.1 Export Formats

- PDF report (formatted for printing/sharing)
- CSV export (for spreadsheet analysis)
- JSON export (for developers/backup)

#### FR-7.2 Report Types

- Full inventory
- By property
- By category
- Insurance documentation
- Moving manifest
- Estate inventory
- Value summary

---

## 9. UX Requirements

### 9.1 Design Philosophy

| Principle              | Implementation                                     |
| ---------------------- | -------------------------------------------------- |
| AI-assisted by default | AI suggestions appear automatically; user confirms |
| Photos are primary     | Every view leads with visual evidence              |
| Progressive complexity | Simple by default, power features discoverable     |
| Mobile-first           | Designed for capture while walking around          |
| Fast feedback          | Every action confirms success immediately          |

### 9.2 Critical Flows

#### Capture Flow (The Make-or-Break Experience)

1. Tap "+" → Camera opens immediately
2. Point at item(s), tap capture
3. AI suggestions appear (<5 sec)
4. Tap to confirm or swipe to dismiss each
5. Tap "Save" → Done
6. Total time: <30 seconds for typical capture

#### Search Flow

1. Tap search (always visible)
2. Type query
3. Results appear as typing
4. Tap result → See item with photo and location
5. Total time: <10 seconds to find anything

### 9.3 UI Requirements

- Search bar always visible on main screens
- Photo thumbnails in all list views
- Large touch targets (minimum 44x44px)
- Clear success/error states
- Offline indicator when disconnected
- Sync status for pending changes

---

## 10. Technical Architecture

### 10.1 Platform

| Component    | Technology                        |
| ------------ | --------------------------------- |
| Client       | React + TypeScript (PWA)          |
| Backend      | Node.js / Express                 |
| Database     | PostgreSQL (Supabase)             |
| File Storage | Supabase Storage / S3             |
| AI Vision    | OpenAI Vision API / Claude Vision |
| Offline      | Service Workers + IndexedDB       |

### 10.2 Performance Targets

| Metric              | Target        |
| ------------------- | ------------- |
| App load (4G)       | <2 seconds    |
| Search results      | <500ms        |
| Photo + AI analysis | <5 seconds    |
| Offline capacity    | 50,000+ items |

### 10.3 Data Integrity Rules

- `ItemHistory` is append-only
- All deletes are soft deletes (recoverable)
- All timestamps in UTC
- Photos stored by reference, not embedded
- Foreign key constraints enforced

### 10.4 Offline Behavior

- Full read access to cached inventory
- Search works offline
- Create/edit queued for sync
- Conflict resolution: last-write-wins (MVP)
- Clear visual indicator of sync status

---

## 11. Business Model

### 11.1 Revenue Tiers

| Tier         | Price           | Features                                                             |
| ------------ | --------------- | -------------------------------------------------------------------- |
| **Free**     | $0              | 100 items, 1 property, basic features                                |
| **Personal** | $49.99 one-time | Unlimited items, 3 properties, all core workflows                    |
| **Premium**  | $99.99 one-time | Unlimited everything, priority AI, advanced reports, estate features |
| **Business** | $19.99/month    | Business inventory features, cost basis, multi-user                  |

### 11.2 Additional Revenue

| Stream                  | Model                                            |
| ----------------------- | ------------------------------------------------ |
| Affiliate: Marketplaces | Commission on sales through integrated platforms |
| Affiliate: Storage      | Lead fee for storage provider referrals          |
| Affiliate: Movers       | Lead fee for moving company referrals            |
| Affiliate: Insurance    | Lead fee for insurance quotes                    |
| Premium AI              | Higher AI usage limits, faster processing        |

### 11.3 Pricing Philosophy

- Free tier is functional, not crippled
- One-time purchase for core value (anti-subscription-fatigue)
- Premium tiers unlock convenience and scale
- Business tier is subscription (operational expense, tax-deductible)

---

## 12. Roadmap

### Phase 1: Capture Foundation (Weeks 1-3)

**Goal:** Validate AI-assisted capture reduces friction to acceptable levels

- Photo capture component
- AI vision integration
- Basic item CRUD
- Location hierarchy (Property → Location → Container → Item)
- Local storage (IndexedDB)

**Success:** <30 seconds per item, >70% AI accuracy

### Phase 2: Core Product (Weeks 4-6)

**Goal:** Complete inventory management product

- User authentication
- Cloud sync (Supabase)
- Global search with fuzzy matching
- Multiple properties
- Container management
- PWA with offline support

**Success:** Founder inventories 100+ items, search works reliably

### Phase 3: Workflows (Weeks 7-9)

**Goal:** Value delivery through workflows

- Moving workflow
- Insurance export (PDF)
- Basic valuation display
- QR code generation
- Verification prompts

**Success:** Complete end-to-end moving workflow

### Phase 4: Early Access (Weeks 10-12)

**Goal:** Validate with real users

- Polish and bug fixes
- Onboarding flow
- Early access release (100 users)
- Feedback collection

**Success:** >30% complete inventory, positive qualitative feedback

### Phase 5: Monetization (Weeks 13-16)

**Goal:** Validate willingness to pay

- Payment integration
- Tier enforcement
- Premium features activation
- Conversion tracking

**Success:** >5% free-to-paid conversion

### Future Phases

- Multi-user collaboration
- Selling workflow with marketplace integration
- Advanced AI (video sweep, visual search)
- Estate planning features
- Business tier
- Mobile apps (native wrappers)

---

## 13. Risks & Mitigations

| Risk                             | Probability | Impact   | Mitigation                                                   |
| -------------------------------- | ----------- | -------- | ------------------------------------------------------------ |
| AI accuracy insufficient         | Medium      | Critical | Graceful fallback to manual; iterate on prompts              |
| Capture still too tedious        | Medium      | Critical | Video sweep, batch import, progressive disclosure            |
| Users don't maintain data        | High        | High     | AI maintenance prompts, behavioral inference, event triggers |
| No clear differentiation         | Medium      | High     | AI + platform positioning, not "another inventory app"       |
| Marketplace integrations complex | High        | Medium   | Start with export/copy, add integrations later               |

---

## 14. Success Metrics

### 90-Day Targets

- 500+ users signed up
- 100+ users with 50+ items
- 25+ paid conversions
- <30 sec average capture time
- > 70% AI accuracy

### 6-Month Targets

- 5,000+ users
- 500+ paid users
- $25K+ revenue
- > 40% 90-day retention for active users
- 2+ workflows in active use

### 12-Month Targets

- 20,000+ users
- 2,000+ paid users
- $100K+ revenue
- Platform integrations live
- Clear path to sustainability

---

## 15. Appendices

### Appendix A: Glossary

| Term         | Definition                                    |
| ------------ | --------------------------------------------- |
| Property     | Physical location containing possessions      |
| Location     | Subdivision within Property                   |
| Container    | Movable storage unit (box, bin, case)         |
| Item         | Individual possession being tracked           |
| Collection   | User-defined grouping of items                |
| Verification | Confirming item is still at recorded location |
| Currency     | How up-to-date the inventory data is          |

### Appendix B: Category Taxonomy (Top Level)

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
- Other

### Appendix C: Competitive Analysis

| Competitor          | Positioning    | Weakness                        | Our Advantage                     |
| ------------------- | -------------- | ------------------------------- | --------------------------------- |
| Sortly              | B2B inventory  | $74+/month, feature overload    | Prosumer pricing, simpler UX      |
| Home Inventory apps | Basic capture  | No AI, no lifecycle workflows   | AI-powered, platform approach     |
| Moving apps         | Moving-focused | Single-use, abandoned post-move | Perpetual value through lifecycle |
| Spreadsheets        | Flexible       | No photos, tedious, no AI       | AI capture, visual-first          |

---

_PRD Version 8.0 | Canonical | Build-Ready_

**The platform captures what you own, keeps it current, and delivers value across every lifecycle event.**
