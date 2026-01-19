# aiShore - AI Engineering Team Orchestrator

A language-agnostic AI sprint orchestration system that can be dropped into any codebase.

## Overview

aiShore provides an "onshore AI development team" that autonomously implements backlog items through structured sprints. It uses Claude CLI to orchestrate 3 AI agents through a 4-gate workflow.

## Quick Start

```bash
# Run a single sprint
./aishore/bin/aishore.sh

# Run 10 sprints in sequence
./aishore/bin/aishore.sh --batch 10

# Quick mode (validation only, no code review)
./aishore/bin/aishore.sh --quick

# Force code review even for small items
./aishore/bin/aishore.sh --review

# Full ceremony (design + review)
./aishore/bin/aishore.sh --full

# Standalone backlog grooming
./aishore/bin/aishore.sh --groom

# Architecture review
./aishore/bin/architect.sh

# View sprint metrics
./aishore/bin/metrics.sh
```

## Directory Structure

```
aishore/
├── bin/                      # Executable scripts
│   ├── aishore.sh            # Main sprint orchestrator
│   ├── architect.sh          # Architecture review script
│   └── metrics.sh            # Sprint metrics analyzer
│
├── agents/                   # Agent prompt definitions
│   ├── tech-lead.md          # Start, code review, close
│   ├── developer.md          # Feature implementation
│   ├── validator.md          # Validation, AC checking
│   └── architect.md          # Strategic reviews
│
├── plan/                     # Backlog & sprint state
│   ├── backlog.json          # Active work queue
│   ├── sprint.json           # Current sprint state
│   ├── bugs.json             # Bug fixes, tech debt
│   ├── icebox.json           # Deferred/future ideas
│   ├── definitions.md        # DoR, DoD, sizing guide
│   ├── archive/              # done.jsonl, sprints.jsonl
│   └── .logs/                # Agent run logs
│
├── lib/                      # Optional: TypeScript libraries
│   ├── ac-compiler/          # Acceptance criteria compiler
│   └── __tests__/            # Tests for lib code
│
└── README.md
```

## Requirements

- **Claude CLI** - `claude` command must be available
- **jq** - JSON processor for backlog manipulation
- **Bash 4+** - Shell script interpreter

## The Team (3 Agents)

| Agent     | Model  | Responsibility                                        |
|-----------|--------|-------------------------------------------------------|
| Tech Lead | Opus   | Pre-flight, item selection, code review, sprint close |
| Developer | Opus   | Implements features following acceptance criteria     |
| Validator | Sonnet | Runs validation, checks AC, updates backlog           |

## The Flow (4 Gates)

```
┌─────────────────────────────────────────────────────────────────┐
│  START (Tech Lead)                                              │
│  • Pre-flight check (clean working tree)                        │
│  • Select item + estimate size                                  │
│  • Quick-groom if no ready items                                │
└─────────────────────────────────────────────────────────────────┘
                              │
            ┌─────────────────┴─────────────────┐
            │ XS/S                         M/L/XL│
            ▼                                   ▼
┌────────────────────┐          ┌────────────────────────────────┐
│ IMPLEMENT          │          │ IMPLEMENT (+ design for L/XL)  │
│ (Developer)        │          │ (Developer)                    │
└────────────────────┘          └────────────────────────────────┘
            │                                   │
            │                      ┌────────────┘
            │                      ▼
            │              ┌──────────────────┐
            │              │ CODE REVIEW      │
            │              │ (Tech Lead)      │
            │              └──────────────────┘
            │                      │
            ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│  VALIDATE (Validator)                                           │
│  • Run project-specific validation commands                     │
│  • Check acceptance criteria                                    │
│  • Update backlog on pass                                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  CLOSE (Tech Lead)                                              │
│  • Integration check                                            │
│  • Cycle time metrics                                           │
│  • Append to archive/sprints.jsonl                              │
│  • Mini retrospective                                           │
└─────────────────────────────────────────────────────────────────┘
```

## Adaptive Complexity

Sprint flow adapts based on item size:

| Size | Flow                                                    | Skip        |
|------|---------------------------------------------------------|-------------|
| XS/S | Start → Implement → Validate → Close                    | Code review |
| M    | Start → Implement → Code Review → Validate → Close      | -           |
| L/XL | Start → Design → Review → Implement → Review → Validate | -           |

## Backlog Format

Items in `backlog.json`:

```json
{
  "items": [
    {
      "id": "FEAT-001",
      "title": "Add user authentication",
      "description": "Implement OAuth2 login flow",
      "steps": ["Create auth service", "Add login endpoint", "..."],
      "acceptanceCriteria": [
        "User can log in with Google",
        "Session persists across page refresh",
        "Logout clears all tokens"
      ],
      "status": "todo",
      "readyForSprint": true,
      "priority": "must"
    }
  ]
}
```

## Language Agnostic

aiShore works with any programming language. The validation step runs whatever commands your project needs:

- **TypeScript/Node.js**: `npm run type-check && npm run lint && npm run test`
- **Python**: `pytest && mypy . && ruff check .`
- **Go**: `go test ./... && go vet ./...`
- **Rust**: `cargo test && cargo clippy`

Configure your validation commands in the Validator agent prompt (`agents/validator.md`).

## Customization

### Adding New Agents

Create a new prompt file in `agents/`:

```markdown
# agents/security-reviewer.md

You are a Security Reviewer agent...
```

### Modifying Validation

Edit `agents/validator.md` to customize validation commands for your project.

### Signal Format

Agents communicate via signals in their output:

```
<<SIGNAL:READY_FOR_IMPLEMENTATION>>
<<SIGNAL:VALIDATION_PASSED>>
<<SIGNAL:SPRINT_COMPLETE>>
```

## Metrics

View sprint performance with:

```bash
./aishore/bin/metrics.sh
```

Output includes:
- Completed sprints count
- Average cycle time
- Velocity by size
- Agent performance stats
- Backlog health

## Optional: AC Compiler (TypeScript)

The `lib/ac-compiler/` directory contains a TypeScript library for parsing and classifying acceptance criteria. This is optional and only useful for TypeScript projects that want automated AC validation.

```typescript
import { compileAC } from './aishore/lib/ac-compiler';

const result = compileAC({
  itemId: 'FEAT-001',
  title: 'Add authentication',
  acceptanceCriteria: [
    'API returns 200 on success',
    'Response time < 500ms',
  ]
});

console.log(result.stats);
// { total: 2, automatable: 2, manual: 0, ... }
```

## License

MIT
