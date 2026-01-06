# Possessions.app — Gold Master Product Definition

Version: 6.0 (Canonical / Build-Ready)
Target: Solo Founder + AI Coding Agents
Product Class: Personal Asset Management Platform
Core Thesis: Inventory is infrastructure; value is delivered through outcome workflows.

⸻

1. Product Constitution (Non-Negotiable Principles)

These principles override all feature discussions.
Any implementation that violates them is considered incorrect, even if functional.

1.1 No-Friction Capture

If capture feels like work, the system fails.
	•	Users must be able to record reality faster than they can describe it
	•	Photos and video are first-class truth
	•	Metadata is optional, deferred, and correctable later

Rule: Capture now, refine later.

⸻

1.2 Truth Over Time

Items are not static records. They are persistent entities that move through space and time.
	•	Location is a relationship, not a string
	•	State transitions are explicit and logged
	•	History is immutable and auditable

Rule: The system must answer “Where was this last known to be?” with evidence.

⸻

1.3 Evidence First

Photos are reality. Text is interpretation.
	•	Every item must have at least one evidence artifact
	•	All lists and search results prioritize visual proof
	•	Exports must include evidence, not just descriptions

⸻

1.4 Local-First & User Ownership

Users must never feel trapped.
	•	App works offline
	•	Data is exportable on Day 1 (CSV / PDF)
	•	No subscription lock-in required for trust

⸻

2. Problem Definition

The core problem is not clutter.

The problem is the data management overhead of physical ownership.

People own thousands of objects that move between locations over time. Without a system of record, this creates inefficiency, anxiety, and failure during high-stakes events such as:
	•	Moving
	•	Insurance claims
	•	Storage audits
	•	Estate administration

Existing tools treat possessions as static lists. Reality is dynamic.

⸻

Winning Moment (Acceptance Test)

A user asks, “Where is X?”
The system responds in seconds with:
	•	The correct location
	•	The container
	•	A photo as evidence
	•	A timestamp of last verification

If this fails, the product fails.

⸻

3. System Overview

Possessions.app is a local-first Progressive Web App that serves as the system of record for physical assets.

It combines:
	•	AI-assisted capture (vision + language models)
	•	A stateful inventory ledger
	•	Outcome workflows (moving, insurance, storage)

The system favors speed, trust, and correctness over completeness.

⸻

4. Canonical Data Model

4.1 Core Entities
	•	User
	•	Property — High-level domain (e.g., Home, Storage Unit 404)
	•	Location — Fixed area within a Property (e.g., Garage, Closet)
	•	Container — Movable unit (e.g., Box 12, Suitcase)
	•	Item — Discrete possession
	•	ItemHistory — Immutable event log

⸻

4.2 Hierarchy Rules
	•	Properties contain Locations
	•	Locations contain Containers and/or Items
	•	Containers may move between Locations and Properties
	•	Items may exist loose or inside Containers

Flexibility Rule:
A Container may belong directly to a Property without an intermediate Location.

⸻

4.3 Item State Machine

All items must track one of the following states:
	•	ACTIVE — Accessible in known location
	•	PACKED — Inside a closed container
	•	IN_TRANSIT — Moving between properties
	•	STORED — In long-term storage
	•	LOANED — Temporarily assigned to a person
	•	UNKNOWN — User flagged “I can’t find this”

State changes are explicit events, never implicit.

⸻

4.4 History & Provenance

Every state or location change creates an immutable ItemHistory record:
	•	item_id
	•	previous_state
	•	new_state
	•	from_location
	•	to_location
	•	actor
	•	timestamp

History is never edited or deleted.

⸻

5. Functional Requirements (MVP Scope)

5.1 Capture & Ingestion

FR-1.1 Rapid Photo Ingestion
	•	User photographs an item or container
	•	Photo becomes the primary truth artifact
	•	Metadata entry is optional

Fallback Rule:
If AI fails, photo-only mode must still succeed.

⸻

FR-1.2 Video Sweep Capture
	•	User records a continuous video of a room
	•	System extracts keyframes
	•	Vision models identify distinct objects
	•	Draft inventory is generated for confirmation

⸻

FR-1.3 Containerization
	•	Users create Containers explicitly
	•	Items added to a container inherit its location
	•	Containers can be moved as a unit

⸻

5.2 Inventory Management

FR-2.1 Location & Container Hierarchy
Support:
Property → Location → Container → Item

But do not force unnecessary structure.

⸻

FR-2.2 State Enforcement
	•	Every item must always have a valid state
	•	State transitions are logged automatically

⸻

5.3 Retrieval & Search

FR-3.1 Global Search
Search across:
	•	Item name
	•	Category
	•	Container name
	•	Location

Supports fuzzy and natural language queries.

⸻

FR-3.2 Provenance Display
Search results must show:
	1.	Evidence photo
	2.	Breadcrumb path
	3.	Last verified movement with timestamp

⸻

5.4 Outcome Workflows

FR-4.1 Insurance Export
One-click PDF/CSV export containing:
	•	Item descriptions
	•	Photos
	•	Location
	•	Estimated replacement value

Must work offline.

⸻

FR-4.2 Moving Manifest
Generate structured inventory including:
	•	Box count
	•	Volume estimates
	•	Value summaries

⸻

FR-4.3 Storage Audit
	•	Calculate stored value vs storage cost
	•	Highlight low-value / high-cost items
	•	Enable disposal or donation lists

⸻

6. Use Cases & System Behaviors

UC-01: Auto-Catalog via Video
	1.	User initiates room scan
	2.	Records 360-degree video
	3.	System extracts objects
	4.	Draft inventory presented
	5.	User approves → items saved

⸻

UC-02: Rapid Box Capture (Lazy Flow)
	1.	User creates Container
	2.	Takes one photo of contents
	3.	Container saved immediately
	4.	AI tagging runs in background

⸻

UC-03: Natural Language Retrieval
	1.	User searches “Passport”
	2.	System returns item
	3.	Displays:
	•	Location
	•	Container
	•	Evidence photo
	•	Last verification timestamp

⸻

UC-04: Insurance Claim Generation
	1.	User filters by location
	2.	Selects “Export for Claim”
	3.	System generates PDF packet
	4.	User downloads and submits

⸻

UC-05: Storage Utilization Audit
	1.	User opens Storage Property
	2.	System analyzes value vs cost
	3.	Highlights inefficiencies
	4.	User selects items for action

⸻

7. UX Rules (Anti-Enterprise)
	1.	Evidence First: Photos dominate lists and search
	2.	Flexible Hierarchy: Do not force rooms or shelves
	3.	Fast Confirmation: Every capture flow < 30 seconds
	4.	Stress-Friendly: Clear success states during moves
	5.	No Warehouse UI: This is a life tool, not logistics software

⸻

8. Business Model
	•	Primary: One-time license (Prosumer ownership)
	•	Secondary: Affiliate revenue triggered by workflows
	•	Movers
	•	Storage providers
	•	Appraisers
	•	Resale platforms

No subscription required for trust.

⸻

9. Roadmap (Solo Founder Track)

Phase	Focus	Deliverables	Success Metric
Phase 1	Capture & Trust	Photo capture, hierarchy, PDF export, offline PWA	50 containers inventoried in <2 hours
Phase 2	Retrieval	AI search, QR labels, moving workflows	>50% users use search
Phase 3	Advanced	Claims automation, executor mode	—
Phase 4	Ecosystem	Marketplace integrations	Affiliate revenue > $5/user


⸻

10. Risks & Mitigations

Risk: Data Entry Fatigue

Mitigation: Photo-first, metadata optional

Risk: Stale Data

Mitigation: Event-based verification (moves, audits)

Risk: Trust & Lock-In Fear

Mitigation: Local-first, exports Day 1

⸻

11. Developer Directives (Binding)
	•	Frontend: React
	•	Backend: Node / Express
	•	Database: PostgreSQL
	•	Offline: PWA Service Workers
	•	Vision: OpenAI Vision or Claude Vision

Schema Rule (Non-Negotiable):
	•	Item must store current_location_id and container_id
	•	ItemHistory must be append-only

UI Rule:
Every item view must show its photo. No exceptions.

⸻
