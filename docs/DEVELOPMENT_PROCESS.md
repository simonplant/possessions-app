# Development Process Documentation

This document provides an overview of the Possessions application development process using aiShore.

## Process Overview

The Possessions app uses **aiShore**, a simple AI sprint runner for solo development.

---

## Sprint Flow

```mermaid
flowchart LR
    PICK[Pick Item] --> DEV[Developer]
    DEV --> VAL[Validator]
    VAL --> DONE[Done]

    style PICK fill:#e1f5fe
    style DEV fill:#fff3e0
    style VAL fill:#e8f5e9
    style DONE fill:#c8e6c9
```

1. **Pick** - Select first item with `readyForSprint: true`
2. **Developer** - Implements the feature
3. **Validator** - Runs checks, verifies acceptance criteria
4. **Done** - Item marked complete, archived

---

## Agents

| Agent | Purpose |
|-------|---------|
| **Developer** | Implements features following acceptance criteria |
| **Validator** | Runs validation, checks AC, updates sprint status |
| **Tech Lead** | Grooms bugs.json (via groom.sh) |

---

## Completion Contract

Agents signal completion by writing to `aishore/plan/.status/result.json`:

```json
{"status": "pass", "summary": "what was done"}
```

or

```json
{"status": "fail", "reason": "what went wrong"}
```

No stdout parsing. No signal detection. Just file-based completion.

---

## Backlog System

```mermaid
flowchart TB
    subgraph backlogs["Backlogs (aishore/plan/)"]
        BACKLOG["backlog.json<br/>Features"]
        BUGS["bugs.json<br/>Tech Debt"]
    end

    subgraph sprint["Sprint State"]
        CURRENT["sprint.json"]
        STATUS[".status/result.json"]
    end

    subgraph archive["Archive"]
        SPRINTS["sprints.jsonl"]
    end

    BACKLOG --> CURRENT
    BUGS --> CURRENT
    CURRENT --> SPRINTS

    style BACKLOG fill:#fff9c4
    style BUGS fill:#ffcdd2
    style SPRINTS fill:#c8e6c9
```

### Item Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Ungroomed: Created
    Ungroomed --> Ready: readyForSprint=true
    Ready --> InProgress: Selected for sprint
    InProgress --> Done: Passes validation
    InProgress --> Ready: Sprint failed
    Done --> [*]
```

### Backlog Item Structure

```json
{
  "id": "FEAT-001",
  "title": "Add user authentication",
  "description": "Implement OAuth2 login",
  "steps": ["Create auth service", "Add endpoint"],
  "acceptanceCriteria": ["User can log in", "Session persists"],
  "status": "todo",
  "readyForSprint": true,
  "priority": "must"
}
```

Items need `readyForSprint: true` to be picked.

---

## Commands

| Command | Description |
|---------|-------------|
| `./aishore/bin/aishore.sh` | Run 1 sprint |
| `./aishore/bin/aishore.sh 5` | Run 5 sprints |
| `./aishore/bin/groom.sh` | Prepare backlog items |
| `./aishore/bin/metrics.sh` | Sprint metrics |
| `./aishore/bin/architect.sh` | Architecture review |

---

## Quality Gates

```mermaid
flowchart LR
    CODE[Code] --> TC[Type Check]
    TC --> LINT[Lint]
    LINT --> TEST[Tests]
    TEST --> AC[Acceptance Criteria]
    AC --> DONE[Complete]

    style DONE fill:#c8e6c9
```

### Definition of Done

An item is done when:

1. All acceptance criteria verified
2. `npm run type-check` passes
3. `npm run lint` passes
4. `npm run test` passes
5. Backlog updated (`passes: true`)

---

## File Structure

```
aishore/
├── bin/
│   ├── aishore.sh          # Sprint runner
│   ├── groom.sh            # Backlog preparation
│   ├── architect.sh        # Architecture reviews
│   └── metrics.sh          # Sprint metrics
├── agents/
│   ├── developer.md        # Implements features
│   ├── validator.md        # Validates implementations
│   └── tech-lead.md        # Grooms bugs.json
├── plan/
│   ├── backlog.json        # Features
│   ├── bugs.json           # Tech debt
│   ├── sprint.json         # Current sprint
│   ├── .status/            # Agent completion signals
│   └── archive/            # sprints.jsonl
└── lib/
    └── common.sh           # Shared utilities
```

---

## Notes

- **Solo Developer Optimized**: Designed for solo development with AI assistance
- **Simple Flow**: Pick → Develop → Validate → Done
- **File-Based Completion**: Reliable agent signaling via result.json
