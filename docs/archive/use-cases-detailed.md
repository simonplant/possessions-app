# use-cases.md

# Possessions.app — Use Cases

## Clean, implementation-grade use cases for a world-class possessions app

Version: 3.0  
Date: January 2026  
Purpose: A complete, engineering-native use case set with coverage across the Value Proposition and PRD

---

## 0) How to use this document (best practice)

Each use case is written to be directly actionable for development:

- It has an ID, intent, primary actor, triggers, preconditions, main flow, alternates, and acceptance criteria.
- It calls out data impacts (what changes in the data model) and any required capabilities (search, capture, export, etc.).
- “Agent-ready notes” are included where automation can help, but the use case remains product-native (not a speculative AI story).

---

## 1) Use case index (complete coverage)

### A. Onboarding and setup

A1 Create account and secure device  
A2 Create home and core locations  
A3 Create storage unit location  
A4 Configure privacy, backups, and export

### B. Capture and inventory creation (critical)

B1 Capture a single item (photo-first)  
B2 Capture multiple items in a batch (multi-photo)  
B3 Capture a box/container and label it  
B4 Add items to a container during packing  
B5 Capture a receipt/manual/warranty and attach to item  
B6 Import existing inventory (CSV)  
B7 Dedupe and merge duplicate items  
B8 Correct an item (name/category/attributes) with minimal friction

### C. Organize and maintain

C1 Tag/categorize items  
C2 Bulk edit items (tag, location, condition)  
C3 Create collections/projects (Move 2026, Storage Audit)  
C4 Track condition changes (before/after photos)  
C5 Track ownership and provenance (gift, inheritance, purchase)

### D. Find and answer (core value)

D1 Search items (text + filters)  
D2 Ask “Where is X?” and view evidence  
D3 Browse by location/container (what’s in this box/unit?)  
D4 Recover from “unknown location” (reconcile)  
D5 Share a single item record (proof for buyer/insurer)

### E. Location truth and lifecycle events

E1 Move item to a new location  
E2 Move a container and all contents  
E3 Unpack a container into a room (bulk relabel)  
E4 Loan an item to a person and track return  
E5 Mark item lost/stolen and preserve history  
E6 Dispose/donate/sell an item (close lifecycle)

### F. Moving workflow (first acquisition outcome)

F1 Create a moving project  
F2 Generate packing plan by room/category  
F3 Pack by room into containers (guided)  
F4 Print/export box labels and box list  
F5 Unpack by priority after move  
F6 Identify missing items after move

### G. Storage workflow (first retention outcome)

G1 Create storage unit structure (zones/shelves)  
G2 Deposit workflow (what went in, where placed)  
G3 Retrieve workflow (find item, locate container, update status)  
G4 Storage audit (confirm contents still present)  
G5 Seasonal rotation workflow (move groups between home and storage)

### H. Insurance and documentation (high-value outcome)

H1 Generate insurance-ready inventory report (PDF with photos)  
H2 Create claim packet for a loss event (export bundle)  
H3 Coverage gap check (basic: category totals + high value flags)  
H4 Store appraisals and link to items

### I. Estate and life administration (high-trust outcome)

I1 Create “estate export” (curated inventory + notes)  
I2 Share read-only inventory with a trusted person  
I3 Create “handoff instructions” per collection (where keys are, what matters)

### J. Resale, declutter, and replacement (platform expansion)

J1 Create a declutter project (donate/sell/trash decisions)  
J2 Prepare resale listing packet (photos, description, specs)  
J3 Track sold item and retain proof (for taxes/warranty)  
J4 Replacement workflow (rebuy exact/compatible item)

### K. Exports, backups, and portability

K1 Export CSV (full inventory)  
K2 Export PDF report (with photos)  
K3 Backup/restore to device (offline safety)  
K4 Delete account and data (privacy)

### L. Admin, integrity, and safety

L1 Undo/rollback bulk actions  
L2 Conflict resolution (sync)  
L3 Permissions and secure sharing (MVP: file exports; later: links)

---

## 2) Use case templates (engineering-native)

For each use case:

- ID / Name
- Intent (what the user wants)
- Primary actor
- Trigger
- Preconditions
- Main flow
- Alternate flows / edge cases
- Data changes
- Acceptance criteria
- Agent-ready notes (optional, bounded)

---

## 3) Use cases (detailed)

### A1 — Create account and secure device

Intent: Start using the app with trust that data is protected.  
Actor: User  
Trigger: First launch  
Preconditions: App installed

Main flow:

1. User chooses sign-in method (email/SSO/device).
2. User enables device security (biometric/passcode prompt if available).
3. App explains privacy defaults and export portability.

Data changes:

- User profile created, encryption keys initialized.

Acceptance criteria:

- User can proceed to create first location within 60 seconds.
- Clear confirmation of backups/export availability.

Agent-ready notes:

- None required.

---

### A2 — Create home and core locations

Intent: Establish a location model that makes “where is it?” reliable.  
Actor: User  
Trigger: After onboarding  
Preconditions: Account exists

Main flow:

1. User creates Home and optional Rooms (or chooses “add later”).
2. User optionally creates high-level zones (Garage, Closet, Office).
3. App confirms that items can live in “Unknown” until later.

Data changes:

- Locations created: home, rooms/zones.

Acceptance criteria:

- User can capture an item immediately even without full room setup.

---

### A3 — Create storage unit location

Intent: Track items across storage and retrieve them reliably.  
Actor: User  
Trigger: User indicates they have a storage unit  
Preconditions: Account exists

Main flow:

1. User creates Storage Unit location (name/address optional).
2. User optionally creates zones (Unit → Shelf/Row/Bin).
3. App enables storage workflows.

Data changes:

- Storage location tree created.

Acceptance criteria:

- User can assign containers/items to the unit and later find them.

---

### A4 — Configure privacy, backups, and export

Intent: Ensure long-term trust and data portability.  
Actor: User  
Trigger: Settings open or prompted after first capture  
Preconditions: Account exists

Main flow:

1. User reviews privacy defaults.
2. User enables backup/sync (if supported).
3. User sees export options and “you can always leave.”

Acceptance criteria:

- Export is accessible without hidden paywalls (policy decision).

---

## Capture and inventory creation

### B1 — Capture a single item (photo-first)

Intent: Add an item fast with minimal typing.  
Actor: User  
Trigger: User taps “Add item”  
Preconditions: At least one location exists

Main flow:

1. User takes a photo (or selects from library).
2. App requests minimal fields: name (or suggested), location, quantity.
3. User saves.
4. Item appears in inventory immediately.

Alternate flows:

- No name provided: item saved as “Unlabeled item” with photo.
- Location unknown: item saved to “Unknown.”

Data changes:

- Item created with photo, location, created_at.

Acceptance criteria:

- Item can be added in under 10 seconds after photo capture.
- Undo available.

Agent-ready notes:

- Suggest name/category from photo; never block save.

---

### B2 — Capture multiple items in a batch (multi-photo)

Intent: Make rapid progress capturing a room/box.  
Actor: User  
Trigger: User selects “Batch capture”  
Preconditions: Location exists

Main flow:

1. User takes multiple photos quickly.
2. App creates draft items from each photo.
3. User reviews a lightweight list (name/location quick edits).
4. User confirms and saves.

Alternate flows:

- User skips review: items saved as drafts needing later review.
- Low confidence: app flags for later review without blocking.

Data changes:

- Multiple items created; some fields may be draft.

Acceptance criteria:

- 25 items can be created in < 15 minutes in realistic use.

Agent-ready notes:

- Dedupe suggestions and category inference are additive, not required.

---

### B3 — Capture a box/container and label it

Intent: Track containers as first-class objects.  
Actor: User  
Trigger: Packing/storage workflow  
Preconditions: Location exists

Main flow:

1. User creates a container (Box 12, Winter Clothes).
2. App generates label (printable/QR optional).
3. Container exists even if contents are incomplete.

Data changes:

- Container created with label metadata.

Acceptance criteria:

- Container can be created in < 15 seconds.
- Container can be located and moved independently.

---

### B4 — Add items to a container during packing

Intent: Make packing create location truth automatically.  
Actor: User  
Trigger: User is packing  
Preconditions: Container exists

Main flow:

1. User selects a container.
2. User adds items (search existing, quick-add new, batch).
3. Items’ current location becomes “inside container.”
4. App updates box list and contents.

Alternate flows:

- Add unknown item: create draft item within container.
- Duplicate: app suggests merge.

Data changes:

- Item.container_id set; location becomes container.

Acceptance criteria:

- Adding items is faster than typing a list in notes.

Agent-ready notes:

- Suggest likely items based on room context.

---

### B5 — Capture a receipt/manual/warranty and attach to item

Intent: Build credible documentation over time.  
Actor: User  
Trigger: User adds document  
Preconditions: Item exists

Main flow:

1. User scans or uploads document.
2. App attaches to item and records metadata (date/store if known).

Acceptance criteria:

- Document is accessible from item screen and export.

---

### B6 — Import existing inventory (CSV)

Intent: Reduce switching cost from spreadsheets.  
Actor: User  
Trigger: User selects import  
Preconditions: CSV available

Main flow:

1. User uploads CSV.
2. App maps columns to fields.
3. App imports items with “Unknown” where missing.

Acceptance criteria:

- Import completes with a clear error report for failed rows.

---

### B7 — Dedupe and merge duplicate items

Intent: Maintain truth without double-counting.  
Actor: User  
Trigger: App detects duplicates or user initiates merge  
Preconditions: Potential duplicates exist

Main flow:

1. App presents duplicates with evidence (photos/metadata).
2. User merges, choosing surviving fields.
3. History preserved.

Acceptance criteria:

- Merge is reversible.

Agent-ready notes:

- Provide confidence scores and “why these match.”

---

### B8 — Correct an item with minimal friction

Intent: Keep inventory current without tedium.  
Actor: User  
Trigger: User edits item  
Preconditions: Item exists

Main flow:

1. User changes name/category/attributes.
2. App saves instantly.
3. App optionally asks one follow-up only if high value to accuracy.

Acceptance criteria:

- Edit flow is < 3 taps for common corrections.

---

## Find and answer

### D1 — Search items (text + filters)

Intent: Find an item quickly, reliably.  
Actor: User  
Trigger: Search  
Preconditions: Inventory exists

Main flow:

1. User searches by keyword.
2. User filters by location/container/tag/category.
3. User selects item; sees location + evidence.

Acceptance criteria:

- Search results appear fast and are stable (no jitter).

---

### D2 — Ask “Where is X?” and view evidence

Intent: Resolve “where’s my stuff?” instantly.  
Actor: User  
Trigger: Query by text or voice  
Preconditions: Inventory exists

Main flow:

1. User enters query (e.g., “passport”).
2. App returns best match with:
   - current location
   - container (if any)
   - last-seen photo(s)
   - recent history events
3. User can mark “wrong” and correct location.

Acceptance criteria:

- Answer includes evidence, not just a claim.
- Correction is one-step and updates history.

Agent-ready notes:

- Ranking should prefer verified fields; corrections train future suggestions.

---

### D3 — Browse by location/container

Intent: See what’s inside a place/box without searching.  
Actor: User  
Trigger: Tap location/container  
Preconditions: Locations exist

Main flow:

1. User opens a location.
2. App lists containers and items within.
3. User can bulk move or audit.

Acceptance criteria:

- Large lists remain usable (pagination/virtualization).

---

### D4 — Reconcile unknown location items

Intent: Clean up “unknown” after a move or capture sprint.  
Actor: User  
Trigger: “Unknown items” view  
Preconditions: Items exist with unknown location

Main flow:

1. App shows unknown items with photos.
2. User assigns locations in a fast swipe/quick action flow.

Acceptance criteria:

- User can re-home 50 items in a few minutes.

---

### D5 — Share a single item record

Intent: Provide proof to a buyer/insurer quickly.  
Actor: User  
Trigger: Share  
Preconditions: Item exists

Main flow:

1. User selects “Share item.”
2. App generates a PDF or shareable bundle with photos + key fields.

Acceptance criteria:

- Shared output is clean, credible, and timestamped.

---

## Location truth and lifecycle events

### E1 — Move item to a new location

Intent: Keep current location accurate over time.  
Actor: User  
Trigger: Item moved  
Preconditions: Locations exist

Main flow:

1. User selects item → “Move.”
2. User picks new location/container.
3. App records move event.

Acceptance criteria:

- Move requires minimal input and is always reversible.

---

### E2 — Move a container and all contents

Intent: Move boxes without touching every item.  
Actor: User  
Trigger: Container relocated  
Preconditions: Container exists

Main flow:

1. User selects container → “Move container.”
2. App updates container location; item locations remain “inside container.”

Acceptance criteria:

- Contents remain consistent; no orphaned items.

---

### E3 — Unpack a container into a room

Intent: Update many items’ locations quickly.  
Actor: User  
Trigger: Unpacking  
Preconditions: Container exists with contents

Main flow:

1. User opens container → “Unpack.”
2. User selects target room/location.
3. App bulk-updates item current locations and records event.

Acceptance criteria:

- “Undo unpack” exists.

---

### E4 — Loan an item to a person and track return

Intent: Stop losing items to “I lent it to someone.”  
Actor: User  
Trigger: Loan action  
Preconditions: Item exists

Main flow:

1. User selects item → “Loan.”
2. User selects person + optional due date.
3. Item location becomes that person; reminders optional.

Acceptance criteria:

- Overdue view exists; return is one tap.

---

### E5 — Mark item lost/stolen

Intent: Preserve history and enable claim workflow.  
Actor: User  
Trigger: Loss event  
Preconditions: Item exists

Main flow:

1. User marks item lost/stolen.
2. App records event, retains last known location and evidence.

Acceptance criteria:

- Item stays in inventory as “lost,” not deleted.

---

### E6 — Dispose/donate/sell an item

Intent: Keep inventory honest and useful.  
Actor: User  
Trigger: Disposal decision  
Preconditions: Item exists

Main flow:

1. User selects “Dispose” with reason (donate/sell/trash).
2. App archives item, retains history and proof.

Acceptance criteria:

- Item can be restored (within policy) or remains archived.

---

## Moving workflow

### F1 — Create a moving project

Intent: Turn moving into a guided inventory action.  
Actor: User  
Trigger: Upcoming move  
Preconditions: Inventory exists or user is starting from scratch

Main flow:

1. User creates project with dates and origin/destination.
2. App suggests key steps (pack, label, essentials, unknown reconcile).

Acceptance criteria:

- Project provides immediate value even with partial inventory.

---

### F2 — Generate packing plan by room/category

Intent: Reduce overwhelm and improve completion.  
Actor: User  
Trigger: Planning  
Preconditions: Rooms exist (or user uses categories)

Main flow:

1. App creates a checklist by room/category.
2. User adjusts priorities.

Acceptance criteria:

- Plan is editable and can be exported.

---

### F3 — Pack by room into containers (guided)

Intent: Create location truth as a byproduct of packing.  
Actor: User  
Trigger: Packing session  
Preconditions: Containers can be created

Main flow:

1. User selects room → “Start packing.”
2. App guides creating containers and adding items quickly.
3. App produces box list by destination room.

Acceptance criteria:

- Packing flow never forces full item metadata entry.

---

### F4 — Print/export labels and box list

Intent: Make boxes searchable in the real world.  
Actor: User  
Trigger: Ready to label  
Preconditions: Containers exist

Main flow:

1. User exports labels + box list.
2. Labels include box name, destination room, optional QR.

Acceptance criteria:

- Output is usable on standard printers.

---

### F5 — Unpack by priority after move

Intent: Reduce chaos and “where is my stuff?” spikes.  
Actor: User  
Trigger: Post-move  
Preconditions: Containers exist

Main flow:

1. App shows “open-first” boxes and essentials.
2. User marks boxes unpacked and assigns final room locations.

Acceptance criteria:

- User can complete unpack updates faster than doing nothing.

---

### F6 — Identify missing items after move

Intent: Spot gaps early while it’s still recoverable.  
Actor: User  
Trigger: Post-move review  
Preconditions: Inventory exists

Main flow:

1. App shows items with unknown location or last-seen at origin.
2. User reconciles or flags as missing.

Acceptance criteria:

- Generates a concise “missing list” export.

---

## Storage workflow

### G1 — Create storage structure

Intent: Make storage retrieval precise.  
Actor: User  
Trigger: Storage onboarding  
Preconditions: Storage unit exists

Main flow:

1. User optionally defines zones/shelves.
2. App supports “good enough” structure (Unit only) and refinement later.

Acceptance criteria:

- Retrieval works even without detailed zones.

---

### G2 — Deposit workflow

Intent: Record what went in, where it is, and why.  
Actor: User  
Trigger: Storing items  
Preconditions: Storage unit exists

Main flow:

1. User creates container(s).
2. Adds items to container(s).
3. Assigns containers to storage unit (and zone if used).

Acceptance criteria:

- Deposit produces a clean inventory delta and export.

---

### G3 — Retrieve workflow

Intent: Find and update reality when removing items.  
Actor: User  
Trigger: Retrieval  
Preconditions: Storage inventory exists

Main flow:

1. User searches item → sees container + zone.
2. User marks retrieved and sets new location (home/room).
3. App updates container contents.

Acceptance criteria:

- Retrieval updates are one quick flow, not multiple screens.

---

### G4 — Storage audit

Intent: Keep storage truth current with minimal effort.  
Actor: User  
Trigger: Monthly/quarterly audit  
Preconditions: Storage unit exists

Main flow:

1. App lists containers with last verified date.
2. User confirms present or flags changes.

Acceptance criteria:

- Audit can be completed in < 10 minutes for typical units.

---

### G5 — Seasonal rotation

Intent: Move groups between home and storage predictably.  
Actor: User  
Trigger: Season change  
Preconditions: Items tagged/collected

Main flow:

1. User selects “Winter gear” collection.
2. App guides moving items/containers between locations.

Acceptance criteria:

- Bulk operations are safe and undoable.

---

## Insurance and documentation

### H1 — Generate insurance-ready inventory report

Intent: Have credible documentation before a loss occurs.  
Actor: User  
Trigger: Insurance prep  
Preconditions: Inventory exists

Main flow:

1. User selects scope (all items, by location, by collection).
2. App exports PDF with photos and key fields.

Acceptance criteria:

- Report is presentable and structured.

---

### H2 — Create claim packet for a loss event

Intent: Compress claim prep time dramatically.  
Actor: User  
Trigger: Loss event (fire/theft/flood)  
Preconditions: Items exist with evidence

Main flow:

1. User creates a loss event and selects affected location(s).
2. App generates an export bundle:
   - item list (CSV)
   - photos
   - PDF summary
   - receipts/appraisals (if present)

Acceptance criteria:

- Packet is complete enough to start a claim immediately.

Agent-ready notes:

- Assist with packet assembly and narrative summary, but source data must be visible.

---

### H3 — Coverage gap check (basic)

Intent: Highlight high-value concentrations and missing documentation.  
Actor: User  
Trigger: Insurance review  
Preconditions: Inventory exists

Main flow:

1. App aggregates by category/location.
2. Flags items marked high value without receipts/photos.

Acceptance criteria:

- No false precision; this is guidance, not appraisal.

---

### H4 — Store appraisals and link to items

Intent: Preserve valuation proof.  
Actor: User  
Trigger: Upload appraisal  
Preconditions: Item exists

Acceptance criteria:

- Appraisal shows in exports.

---

## Estate and life administration

### I1 — Create estate export

Intent: Reduce burden for executor/family.  
Actor: User  
Trigger: Estate planning  
Preconditions: Inventory exists

Main flow:

1. User selects curated scope (key assets, storage, sentimental items).
2. App generates export with notes and locations.

Acceptance criteria:

- Output is understandable by a non-user.

---

### I2 — Share read-only inventory with a trusted person

Intent: Controlled visibility without giving full control.  
Actor: User  
Trigger: Sharing  
Preconditions: Inventory exists

Main flow:

1. User shares a curated export (MVP) or read-only link (later).

Acceptance criteria:

- Access is revocable in link-based future version.

---

### I3 — Create handoff instructions per collection

Intent: “What exists and what to do with it.”  
Actor: User  
Trigger: Planning  
Preconditions: Collections exist

Acceptance criteria:

- Notes are included in export.

---

## Resale, declutter, replacement

### J1 — Create a declutter project

Intent: Make decluttering structured and track outcomes.  
Actor: User  
Trigger: Declutter motivation  
Preconditions: Inventory exists

Main flow:

1. User selects scope.
2. Marks items donate/sell/trash/keep.
3. App produces action lists.

Acceptance criteria:

- Decisions are easy to apply in bulk.

---

### J2 — Prepare resale listing packet

Intent: Turn an item record into a ready listing.  
Actor: User  
Trigger: Selling  
Preconditions: Item exists with photos

Main flow:

1. App generates a listing-ready description + specs + photo set.
2. User exports for marketplace posting.

Acceptance criteria:

- Output is editable and not spammy.

---

### J3 — Track sold item and retain proof

Intent: Preserve proof for returns/taxes/warranty.  
Actor: User  
Trigger: Sale complete  
Preconditions: Item exists

Acceptance criteria:

- Item becomes archived with sale metadata.

---

### J4 — Replacement workflow

Intent: Rebuy exactly or find compatible replacement.  
Actor: User  
Trigger: Item breaks/lost  
Preconditions: Item exists

Acceptance criteria:

- Replacement includes key specs stored on item.

---

## Exports and portability

### K1 — Export CSV

Intent: Full portability.  
Actor: User  
Trigger: Export  
Preconditions: Inventory exists

Acceptance criteria:

- CSV includes items, current locations, container relationships, and key fields.

---

### K2 — Export PDF report with photos

Intent: Human-readable documentation.  
Acceptance criteria:

- Photo thumbnails and location included.

---

### K3 — Backup/restore

Intent: Survive device changes or offline periods.  
Acceptance criteria:

- Restore produces consistent location truth.

---

### K4 — Delete account and data

Intent: Privacy and trust.  
Acceptance criteria:

- Clear confirmation and irreversible policy messaging.

---

## Admin and integrity

### L1 — Undo/rollback bulk actions

Intent: Prevent catastrophic mistakes.  
Acceptance criteria:

- Undo for bulk move, unpack, merge, delete/archive.

---

### L2 — Sync conflict resolution

Intent: Preserve truth across devices.  
Acceptance criteria:

- Conflicts never silently overwrite verified data.

---

### L3 — Permissions and secure sharing

Intent: Share safely.  
MVP:

- File export only (PDF/CSV).  
  Later:
- Revocable read-only links, curated scopes, audit logs.

---

## 4) Coverage matrix (Value Prop + PRD)

Value Prop Pillar: Frictionless capture

- Covered by: B1-B8, A2-A3, C2

Value Prop Pillar: Findability and truth

- Covered by: D1-D4, E1-E3, G3

Value Prop Pillar: Lifecycle actions

- Moving: F1-F6
- Storage: G1-G5
- Insurance: H1-H4
- Estate: I1-I3
- Resale/Declutter: J1-J3
- Replacement: J4
- Portability: K1-K4

Value Prop Pillar: Trust, privacy, longevity

- Covered by: A1, A4, K3-K4, L1-L3, PRD non-functional requirements

---

## 5) Implementation ordering (solo-founder friendly)

Build order that maximizes real utility early:

1. A1-A3, B1, D1, E1 (core inventory + location truth + search)
2. B2-B4, E2-E3 (batch + containers + pack/unpack primitives)
3. F1-F4 (moving acquisition workflow)
4. G1-G3 (storage retention workflow)
5. K1-K2 (exports) + H1 (insurance report)
6. L1-L2 (undo + sync integrity hardening)
7. H2, I1 (claim/estate high-value outputs)
8. J1-J4 (platform expansion)

This ordering aligns directly to the PRD MVP definition and the value proposition pillars.
