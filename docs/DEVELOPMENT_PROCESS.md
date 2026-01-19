# Development Process Documentation

This document provides a visual overview of the Possessions application development process using aiShore, our AI-powered sprint orchestration system.

## Process Overview

The Possessions app uses **aiShore**, a sprint orchestrator designed for solo development with AI assistance. It implements adaptive complexity based on work item size, with 4 specialized AI agents handling different phases of development.

---

## Team Structure

```mermaid
flowchart TB
    subgraph team["AI Engineering Team"]
        TL["Tech Lead<br/>(Opus)"]
        DEV["Developer<br/>(Opus)"]
        VAL["Validator<br/>(Sonnet)"]
        PO["Product Owner<br/>(Opus)"]
    end

    TL -->|"Selects items<br/>Reviews code<br/>Closes sprints"| sprint((Sprint))
    DEV -->|"Implements features<br/>Follows AC"| sprint
    VAL -->|"Runs validation<br/>Checks AC<br/>Updates backlog"| sprint
    PO -->|"User value<br/>Backlog grooming"| backlog[(Backlog)]
```

### Agent Responsibilities

| Agent | Model | Responsibilities |
|-------|-------|------------------|
| **Tech Lead** | Opus | Pre-flight checks, item selection, code review, sprint close |
| **Developer** | Opus | Feature implementation, design proposals for L/XL items |
| **Validator** | Sonnet | Validation suite, verify acceptance criteria, update backlog |
| **Product Owner** | Opus | User value alignment, backlog grooming, PRODUCT.md evolution |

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
    subgraph backlogs["Active Backlogs (aishore/plan/)"]
        BACKLOG["backlog.json<br/>Work Queue"]
        BUGS["bugs.json<br/>Bug Fixes/Tech Debt"]
        ICEBOX["icebox.json<br/>Future/Deferred"]
    end

    subgraph sprint["Sprint State"]
        CURRENT["sprint.json<br/>Active item + metrics"]
    end

    subgraph archive["Archive (aishore/plan/archive/)"]
        DONE["done.jsonl<br/>Completed items"]
        SPRINTS["sprints.jsonl<br/>Sprint history"]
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
    subgraph commands["aishore/bin/ commands"]
        BASE["aishore.sh"]
        QUICK["--quick"]
        FULL["--full"]
        GROOM["--groom"]
        PO["product-owner.sh"]
    end

    BASE -->|"Adaptive flow<br/>based on size"| SPRINT((Sprint))
    QUICK -->|"Validation only"| SPRINT
    FULL -->|"Design + Review"| SPRINT
    GROOM -->|"Backlog only"| BACKLOG[(Backlog)]
    PO -->|"User value<br/>grooming"| BACKLOG

    style QUICK fill:#c8e6c9
    style FULL fill:#ffcdd2
```

| Command | Description |
|---------|-------------|
| `./aishore/bin/aishore.sh` | Run 1 adaptive sprint |
| `./aishore/bin/aishore.sh --batch 5` | Run 5 sprints in sequence |
| `./aishore/bin/aishore.sh --quick` | Validation only, skip code review |
| `./aishore/bin/aishore.sh --review` | Force code review for XS/S items |
| `./aishore/bin/aishore.sh --full` | Full ceremony (design + review) |
| `./aishore/bin/aishore.sh --groom` | Standalone backlog grooming |
| `./aishore/bin/product-owner.sh --groom` | Product Owner backlog grooming |
| `./aishore/bin/product-owner.sh --review` | Sprint review from user perspective |
| `./aishore/bin/architect.sh` | Architecture review |
| `./aishore/bin/metrics.sh` | Sprint metrics |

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
aishore/
├── bin/                    # Executable scripts
│   ├── aishore.sh          # Sprint orchestrator
│   ├── architect.sh        # Architecture reviews
│   ├── product-owner.sh    # Product Owner agent
│   └── metrics.sh          # Sprint metrics analyzer
├── agents/                 # Agent prompts
│   ├── tech-lead.md        # Tech Lead agent
│   ├── developer.md        # Developer agent
│   ├── validator.md        # Validator agent
│   ├── architect.md        # Architect agent
│   └── product-owner.md    # Product Owner agent
├── plan/                   # Backlog and sprint state
│   ├── backlog.json        # Active work queue
│   ├── bugs.json           # Bug fixes, tech debt
│   ├── icebox.json         # Future/deferred ideas
│   ├── sprint.json         # Active sprint state
│   ├── definitions.md      # DoR, DoD, sizing guide
│   └── archive/            # done.jsonl, sprints.jsonl
└── lib/                    # Shared libraries
```

---

## Notes

- **Solo Developer Optimized**: Designed for solo development with AI assistance
- **Adaptive Ceremony**: Process adjusts based on item complexity
- **Metrics-Driven**: Cycle time and velocity metrics for process improvement
