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

# Product Owner - backlog grooming with user value lens
./aishore/bin/product-owner.sh --groom

# Product Owner - sprint review from user perspective
./aishore/bin/product-owner.sh --review

# Product Owner - evolve PRODUCT.md based on learnings
./aishore/bin/product-owner.sh --evolve

# View sprint metrics
./aishore/bin/metrics.sh
```

## Directory Structure

```
aishore/
├── bin/                      # Executable scripts
│   ├── aishore.sh            # Main sprint orchestrator
│   ├── architect.sh          # Architecture review script
│   ├── product-owner.sh      # Product Owner agent (groom/review/evolve)
│   └── metrics.sh            # Sprint metrics analyzer
│
├── agents/                   # Agent prompt definitions
│   ├── tech-lead.md          # Start, code review, close
│   ├── developer.md          # Feature implementation
│   ├── validator.md          # Validation, AC checking
│   ├── architect.md          # Strategic reviews
│   └── product-owner.md      # User value, backlog grooming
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
├── lib/                      # Shared libraries
│   ├── common.sh             # Bash utilities (signal detection, logging, etc.)
│   ├── ac-compiler/          # Acceptance criteria compiler (TypeScript)
│   └── __tests__/            # Tests for lib code
│
└── README.md
```

## Requirements

- **Claude CLI** - `claude` command must be available
- **jq** - JSON processor for backlog manipulation
- **Bash 4+** - Shell script interpreter

## The Team (4 Agents)

| Agent         | Model  | Responsibility                                        |
|---------------|--------|-------------------------------------------------------|
| Tech Lead     | Opus   | Sprint lifecycle, code review, owns bugs.json         |
| Developer     | Opus   | Implements features following acceptance criteria     |
| Validator     | Sonnet | Runs validation, checks AC, updates backlog           |
| Product Owner | Opus   | User value, owns backlog.json and icebox.json         |

### Backlog Ownership

| Backlog | Owner | Description |
|---------|-------|-------------|
| `backlog.json` | Product Owner | Features - what to build and why |
| `bugs.json` | Tech Lead | Tech debt - technical quality work |
| `icebox.json` | Product Owner | Future ideas - strategic vision |

**Workflow**: Product Owner grooms features (value, priority, AC) → Tech Lead marks `readyForSprint` → Sprint pulls from ready items.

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

## Product Owner Agent

The Product Owner agent ensures the team builds the right things, in the right order, for the right reasons. It draws intelligence from `docs/PRODUCT.md` as its primary source of truth.

### Three Modes

| Mode     | Command                              | Purpose                                    |
|----------|--------------------------------------|--------------------------------------------|
| Groom    | `./aishore/bin/product-owner.sh --groom`  | Align backlog with user value and PRODUCT.md |
| Review   | `./aishore/bin/product-owner.sh --review` | Evaluate sprint value delivery             |
| Evolve   | `./aishore/bin/product-owner.sh --evolve` | Update PRODUCT.md based on learnings       |

### Groom Mode (`--groom`)

Reviews the backlog for:
- Priority alignment with PRODUCT.md principles
- User value clarity (not just "add feature X" but "users can Y")
- Gaps between backlog and PRODUCT.md use cases
- Items that need splitting, refinement, or research

**Modifies**: `backlog.json` (priorities, acceptance criteria, grooming notes)

### Review Mode (`--review`)

Evaluates recent sprints for:
- User problems actually solved
- Progress toward "Winning Moments" defined in PRODUCT.md
- UX gaps even in technically complete items
- Learnings that should inform future work

**Read-only**: No file modifications

### Evolve Mode (`--evolve`)

Updates PRODUCT.md based on:
- Patterns discovered through building
- New user needs identified during implementation
- Assumptions validated or invalidated
- Priorities that shifted based on experience

**Modifies**: `docs/PRODUCT.md`

### Key Questions the PO Always Asks

1. "Which user persona wants this?"
2. "What's the user's job-to-be-done?"
3. "How does this relate to our Winning Moments?"
4. "Which PRODUCT.md principle does this serve?"
5. "Would a user pay for this / tell a friend about this?"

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

## Shared Library (lib/common.sh)

All aishore scripts share common utilities via `lib/common.sh`. Source it in your script:

```bash
AISHORE_ROOT="$(dirname "$(dirname "${BASH_SOURCE[0]}")")"
source "$AISHORE_ROOT/lib/common.sh"
```

### Signal Detection

Robust signal detection with multiple fallback strategies:

```bash
# Check for a specific signal
if check_signal "GROOMING_COMPLETE"; then
    log_success "Done!"
fi

# Check for any of multiple signals
if check_any_signal "PASS" "APPROVED" "COMPLETE"; then
    echo "Matched: $AISHORE_MATCHED_SIGNAL"
fi

# Debug what signals were found
show_detected_signals
```

Supported signal formats:
- `<<SIGNAL:NAME>>` - Primary format (recommended)
- `<< SIGNAL : NAME >>` - With whitespace
- Signals inside markdown code blocks (auto-stripped)
- Case-insensitive matching (with warning)

### Logging

```bash
log_header "Section Title"           # Blue header box
log_subheader "Subsection"           # Cyan subheader
log_agent "agent-name" "message"     # [agent-name] prefixed
log_success "It worked!"             # ✓ Green
log_warning "Be careful"             # ⚠ Yellow
log_error "Failed!"                  # ✗ Red
log_info "FYI"                       # Cyan info
```

### Claude Execution

```bash
# Run claude and capture output for signal detection
run_claude_agent "agent-name" "$MODEL_OPUS" "Edit,Read" \
    "$prompt" "@file1 @file2"

# Check results
echo "Duration: $AISHORE_LAST_DURATION seconds"
echo "Exit code: $AISHORE_LAST_EXIT"

# Cleanup temp file
cleanup_agent_output
```

### Utilities

```bash
# Dependencies
check_aishore_deps          # Check jq, claude, git

# JSON
json_get "file.json" ".field" "default"
json_count "file.json" ".items[]"

# Git
git_short_hash              # Current commit hash
git_is_clean                # Check working tree
git_current_branch          # Current branch name

# Logging
append_log "$LOG_FILE" "message"
iso_timestamp               # 2026-01-19T12:00:00-07:00
```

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
