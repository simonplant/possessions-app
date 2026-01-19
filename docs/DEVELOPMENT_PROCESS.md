# Development Process Documentation

This document provides a visual overview of the Possessions application development process using aiShore, our AI-powered sprint orchestration system.

## Process Overview

The Possessions app uses **aiShore v0.1**, a simplified sprint orchestrator designed for solo development with AI assistance. It implements adaptive complexity based on work item size, with 3 specialized AI agents handling different phases of development.

---

## Team Structure

```mermaid
flowchart TB
    subgraph team["AI Engineering Team"]
        TL["Tech Lead<br/>(Opus)"]
        DEV["Developer<br/>(Opus)"]
        VAL["Validator<br/>(Opus)"]
    end

    TL -->|"Selects items<br/>Reviews code<br/>Closes sprints"| sprint((Sprint))
    DEV -->|"Implements features<br/>Follows AC"| sprint
    VAL -->|"Runs validation<br/>Checks AC<br/>Updates backlog"| sprint
```

### Agent Responsibilities

| Agent | Model | Responsibilities |
|-------|-------|------------------|
| **Tech Lead** | Opus | Pre-flight checks, item selection, code review, sprint close, retrospectives |
| **Developer** | Opus | Feature implementation following acceptance criteria, design proposals for L/XL items |
| **Validator** | Opus | Run validation suite (type-check, lint, test), verify acceptance criteria, update backlog |

---

## Sprint Flow

The following diagram shows the complete sprint lifecycle with all four gates:

```mermaid
flowchart TD
    subgraph START["START (Tech Lead)"]
        S1[Pre-flight check]
        S2[Select backlog item]
        S3[Estimate size]
        S4{Ready items<br/>available?}
        S5[Quick groom backlog]

        S1 --> S2
        S2 --> S4
        S4 -->|Yes| S3
        S4 -->|No| S5
        S5 --> S2
    end

    subgraph IMPLEMENT["IMPLEMENT (Developer)"]
        I1[Read acceptance criteria]
        I2{Size L/XL?}
        I3[Create design proposal]
        I4[Write implementation]
        I5[Self-test changes]

        I1 --> I2
        I2 -->|Yes| I3
        I3 --> I4
        I2 -->|No| I4
        I4 --> I5
    end

    subgraph REVIEW["CODE REVIEW (Tech Lead)"]
        R1[Review implementation]
        R2[Check patterns & quality]
        R3{Approved?}
        R4[Request changes]

        R1 --> R2
        R2 --> R3
        R3 -->|No| R4
        R4 --> I4
    end

    subgraph VALIDATE["VALIDATE (Validator)"]
        V1[Run type-check]
        V2[Run lint]
        V3[Run tests]
        V4[Check acceptance criteria]
        V5{All pass?}
        V6[Update backlog]
        V7[Report failures]

        V1 --> V2
        V2 --> V3
        V3 --> V4
        V4 --> V5
        V5 -->|Yes| V6
        V5 -->|No| V7
    end

    subgraph CLOSE["CLOSE (Tech Lead)"]
        C1[Integration check]
        C2[Calculate cycle time]
        C3[Update sprints.jsonl]
        C4[Mini retrospective]

        C1 --> C2
        C2 --> C3
        C3 --> C4
    end

    START --> IMPLEMENT
    IMPLEMENT --> REVIEW
    REVIEW -->|Approved| VALIDATE
    VALIDATE --> CLOSE

    style START fill:#e1f5fe
    style IMPLEMENT fill:#fff3e0
    style REVIEW fill:#f3e5f5
    style VALIDATE fill:#e8f5e9
    style CLOSE fill:#fce4ec
```

---

## Adaptive Complexity

aiShore adjusts ceremony based on item size. Smaller items skip unnecessary gates for faster delivery:

```mermaid
flowchart LR
    subgraph XS_S["XS/S Items (Simple)"]
        direction TB
        A1[START] --> A2[IMPLEMENT]
        A2 --> A3[VALIDATE]
        A3 --> A4[CLOSE]
    end

    subgraph M["M Items (Medium)"]
        direction TB
        B1[START] --> B2[IMPLEMENT]
        B2 --> B3[CODE REVIEW]
        B3 --> B4[VALIDATE]
        B4 --> B5[CLOSE]
    end

    subgraph L_XL["L/XL Items (Complex)"]
        direction TB
        C1[START] --> C2[DESIGN]
        C2 --> C3[DESIGN REVIEW]
        C3 --> C4[IMPLEMENT]
        C4 --> C5[CODE REVIEW]
        C5 --> C6[VALIDATE]
        C6 --> C7[CLOSE]
    end

    style XS_S fill:#c8e6c9
    style M fill:#fff9c4
    style L_XL fill:#ffcdd2
```

### Size Definitions

| Size | Scope | Examples | Ceremony |
|------|-------|----------|----------|
| **XS** | Single file, < 20 lines | Typo fix, config change | Minimal |
| **S** | 1-2 files, < 50 lines | Bug fix, small feature | Minimal |
| **M** | 2-4 files, < 150 lines | New component, API endpoint | + Code Review |
| **L** | 4-8 files, < 400 lines | New feature, refactor | + Design + Review |
| **XL** | 8+ files, > 400 lines | Major feature, architecture change | Full Ceremony |

---

## Backlog System

```mermaid
flowchart TB
    subgraph backlogs["Active Backlogs (plan/)"]
        BACKLOG["backlog.json<br/>~65 active items<br/>Work Queue"]
        BUGS["bugs.json<br/>~49 items<br/>Bug Fixes/Tech Debt"]
        ICEBOX["icebox.json<br/>~17 items<br/>Future/Deferred"]
    end

    subgraph sprint["Sprint State"]
        CURRENT["sprint.json<br/>Active item + metrics"]
    end

    subgraph archive["Archive (plan/archive/)"]
        DONE["done.jsonl<br/>174 completed items"]
        SPRINTS["sprints.jsonl<br/>Sprint history"]
        DEFS["definitions.md<br/>DoR, DoD, sizing"]
    end

    BACKLOG --> CURRENT
    BUGS --> CURRENT
    ICEBOX --> CURRENT
    CURRENT --> SPRINTS
    CURRENT --> DONE

    style BACKLOG fill:#fff9c4
    style BUGS fill:#ffcdd2
    style ICEBOX fill:#e1f5fe
    style DONE fill:#c8e6c9
```

### Item Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Ungroomed: Created
    Ungroomed --> Ready: Groomed (readyForSprint=true)
    Ready --> InProgress: Selected for sprint
    InProgress --> Done: Passes validation
    InProgress --> Ready: Sprint failed/abandoned
    Done --> [*]

    note right of Ready
        Has acceptance criteria
        Steps defined
        Size estimated
    end note

    note right of InProgress
        In sprint.json
        Tracking cycle time
    end note
```

### Backlog Item Structure

```mermaid
erDiagram
    BACKLOG_ITEM {
        string id PK "L1-001"
        string title "Feature name"
        string description "What and why"
        array steps "Implementation steps"
        array acceptanceCriteria "Testable criteria"
        string status "todo|in_progress|done"
        boolean passes "Validation passed"
        boolean readyForSprint "Groomed and ready"
        datetime groomedAt "Last grooming"
        string groomingNotes "PO feedback"
    }

    SPRINT_ITEM {
        string size "XS|S|M|L|XL"
        datetime selectedAt "Sprint start"
        datetime startedAt "Implementation start"
        datetime completedAt "Validation passed"
        number cycleTimeMinutes "Duration"
    }

    BACKLOG_ITEM ||--o| SPRINT_ITEM : "selected for"
```

---

## Command Reference

### Sprint Commands

```mermaid
flowchart LR
    subgraph commands["npm run aishore commands"]
        BASE["aishore<br/>(default)"]
        QUICK["aishore:quick"]
        REVIEW["aishore:review"]
        FULL["aishore:full"]
        GROOM["aishore:groom"]
    end

    BASE -->|"Adaptive flow<br/>based on size"| SPRINT((Sprint))
    QUICK -->|"Validation only<br/>No review"| SPRINT
    REVIEW -->|"Force review<br/>Even for XS/S"| SPRINT
    FULL -->|"Design + Review<br/>Full ceremony"| SPRINT
    GROOM -->|"No sprint<br/>Backlog only"| BACKLOG[(Backlog)]

    style QUICK fill:#c8e6c9
    style FULL fill:#ffcdd2
```

| Command | Description | Use Case |
|---------|-------------|----------|
| `npm run aishore` | Adaptive sprint (1 item) | Default development |
| `npm run aishore:quick` | Skip code review, validation only | Quick fixes, confident changes |
| `npm run aishore:review` | Force code review | Important XS/S items |
| `npm run aishore:full` | Full ceremony (design + review) | Complex or risky changes |
| `npm run aishore:groom` | Standalone grooming | Backlog maintenance |

### Supporting Commands

| Command | Description |
|---------|-------------|
| `npm run metrics` | View sprint metrics (cycle time, velocity, backlog health) |
| `npm run architect` | Read-only architecture review |
| `npm run architect:update` | Review and update CLAUDE.md |

---

## Quality Gates

Each sprint passes through validation gates before completion:

```mermaid
flowchart LR
    subgraph gates["Validation Suite"]
        TC["Type Check<br/>(tsc)"]
        LINT["Lint<br/>(eslint)"]
        TEST["Tests<br/>(vitest)"]
        AC["Acceptance<br/>Criteria"]
    end

    CODE[Code Changes] --> TC
    TC -->|Pass| LINT
    LINT -->|Pass| TEST
    TEST -->|Pass| AC
    AC -->|Pass| DONE[Sprint Complete]

    TC -->|Fail| FIX[Fix Required]
    LINT -->|Fail| FIX
    TEST -->|Fail| FIX
    AC -->|Fail| FIX
    FIX --> CODE

    style DONE fill:#c8e6c9
    style FIX fill:#ffcdd2
```

### Definition of Done

An item is considered done when:

1. All acceptance criteria are verified
2. `npm run type-check` passes
3. `npm run lint` passes
4. `npm run test` passes
5. No regressions in existing functionality
6. Backlog updated (`passes: true`, `status: "done"`)
7. Cycle time recorded in `sprint.json`

---

## Metrics & Tracking

### Sprint Metrics

```mermaid
flowchart TB
    subgraph metrics["Key Metrics"]
        CT["Cycle Time<br/>(minutes per item)"]
        VEL["Velocity<br/>(items per session)"]
        BH["Backlog Health<br/>(ready items count)"]
    end

    subgraph sources["Data Sources"]
        SPRINT["sprint.json"]
        PROG["archive/sprints.jsonl"]
        BACK["backlog.json, bugs.json"]
    end

    SPRINT --> CT
    PROG --> VEL
    BACK --> BH
```

### Progress Tracking

The `archive/sprints.jsonl` file maintains a queryable log of completed sprints in JSONL format:

```json
{"date":"2026-01-15","sprintId":"sprint-032","itemId":"DATA-003","status":"complete","size":"M","cycleMinutes":45,"attempts":1}
{"date":"2026-01-16","sprintId":"sprint-033","itemId":"UX-012","status":"complete","size":"S","cycleMinutes":22,"attempts":1}
```

Each line is a complete JSON object, enabling easy querying with `jq`:

```bash
# Average cycle time
jq -s '[.[].cycleMinutes] | add / length' archive/sprints.jsonl

# Items by size
jq -s 'group_by(.size) | map({size: .[0].size, count: length})' archive/sprints.jsonl
```

---

## File Structure

```
plan/
├── backlog.json            # Active work queue (~65 items)
├── bugs.json               # Bug fixes, tech debt (~49 items)
├── icebox.json             # Future/deferred ideas (~17 items)
├── sprint.json             # Active sprint state
├── definitions.md          # DoR, DoD, sizing guide
└── archive/                # Historical data (append-only)
    ├── done.jsonl          # Completed items (174 items, JSONL)
    └── sprints.jsonl       # Sprint history (JSONL)

scripts/
├── aishore.sh              # Sprint orchestrator v0.1
├── architect.sh            # Architecture reviews
├── metrics.sh              # Sprint metrics analyzer
└── agents/                 # Agent prompts
    ├── tech-lead.md        # Tech Lead agent
    ├── developer.md        # Developer agent
    ├── validator.md        # Validator agent
    └── architect.md        # Architect agent
```

---

## Notes

1. **Solo Developer Optimized**: aiShore is designed for solo development with AI assistance, not traditional team workflows.

2. **Adaptive Ceremony**: The system automatically adjusts process overhead based on item complexity, avoiding unnecessary gates for simple changes.

3. **Continuous Improvement**: Each sprint includes a mini-retrospective to capture learnings and improve the process.

4. **Metrics-Driven**: Cycle time and velocity metrics help identify process improvements and estimate future work.

5. **Clean Code Focus**: Following the Clean Code Policy, all implementations prioritize simplicity and production-readiness over theoretical flexibility.
