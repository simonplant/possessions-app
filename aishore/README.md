# aiShore - AI Sprint Runner

A simple, reliable AI sprint orchestrator.

## Quick Start

```bash
./aishore/bin/aishore.sh                   # Run 1 sprint (prompt for commit)
./aishore/bin/aishore.sh 5                 # Run 5 sprints (no commits)
./aishore/bin/aishore.sh --auto-commit 5   # Run 5 sprints with auto-commit
./aishore/bin/groom.sh                     # Prepare backlog items
```

## Command Reference

### Sprint Execution

```bash
./aishore/bin/aishore.sh                   # Run 1 sprint, prompt for commit
./aishore/bin/aishore.sh 5                 # Run 5 sprints, no commits
./aishore/bin/aishore.sh --auto-commit     # Run 1 sprint, auto-commit
./aishore/bin/aishore.sh --auto-commit 5   # Run 5 sprints, auto-commit each
./aishore/bin/aishore.sh -h                # Show help
```

**Options:**
- `--auto-commit` - Automatically commit after each successful sprint
- `-h, --help` - Show help message

### Backlog Grooming

```bash
./aishore/bin/groom.sh          # Tech Lead grooms bugs.json
./aishore/bin/product-owner.sh  # Product Owner grooms backlog.json (default)
```

### Product Direction

```bash
./aishore/bin/product-owner.sh --groom   # Groom backlog features (default)
./aishore/bin/product-owner.sh --review  # Review recent sprint delivery
./aishore/bin/product-owner.sh --evolve  # Evolve PRODUCT.md
./aishore/bin/product-owner.sh --history # Show activity history
```

### Architecture Reviews

```bash
./aishore/bin/architect.sh                # Review since last review
./aishore/bin/architect.sh --update-docs  # Review and allow doc updates
./aishore/bin/architect.sh --since HEAD~5 # Review specific commit range
./aishore/bin/architect.sh --history      # Show review history
```

### Metrics

```bash
./aishore/bin/metrics.sh        # Terminal dashboard
./aishore/bin/metrics.sh --json # Export as JSON
```

## How It Works

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Pick Item  │────▶│  Developer  │────▶│  Validator  │────▶ Done
│  (ready=true)│     │  implement  │     │  validate   │
└─────────────┘     └─────────────┘     └─────────────┘
```

1. **Pick** - Select first item with `readyForSprint: true` from backlog.json or bugs.json
2. **Develop** - Developer agent implements the feature
3. **Validate** - Validator agent runs checks and verifies acceptance criteria
4. **Done** - Item marked complete, archived

## Directory Structure

```
aishore/
├── bin/
│   ├── aishore.sh          # Sprint runner
│   ├── groom.sh            # Backlog preparation
│   ├── architect.sh        # Architecture reviews
│   ├── product-owner.sh    # Product grooming
│   └── metrics.sh          # Sprint metrics
│
├── agents/
│   ├── developer.md        # Implements features
│   ├── validator.md        # Validates implementations
│   ├── tech-lead.md        # Grooms backlog (bugs.json)
│   ├── architect.md        # Architecture reviews
│   └── product-owner.md    # Product direction
│
├── plan/
│   ├── backlog.json        # Features (Product Owner owns)
│   ├── bugs.json           # Tech debt (Tech Lead owns)
│   ├── icebox.json         # Future ideas
│   ├── sprint.json         # Current sprint state
│   ├── .status/            # Agent completion signals
│   │   └── result.json     # Written by agents when done
│   └── archive/
│       ├── done.jsonl      # Completed items
│       └── sprints.jsonl   # Sprint history
│
└── lib/
    └── common.sh           # Shared utilities (for architect.sh, etc.)
```

## Agents

| Agent     | Script      | Purpose                          |
|-----------|-------------|----------------------------------|
| Developer | aishore.sh  | Implements features              |
| Validator | aishore.sh  | Verifies implementations         |
| Tech Lead | groom.sh    | Grooms bugs.json, marks ready    |
| Architect | architect.sh| Architecture reviews             |
| Product Owner | product-owner.sh | Product direction       |

## Completion Contract

Agents signal completion by writing to `plan/.status/result.json`:

```json
{"status": "pass", "summary": "implemented feature X"}
```

or

```json
{"status": "fail", "reason": "tests failing in auth module"}
```

No stdout parsing. No signal detection. Just file-based completion.

## Backlog Format

```json
{
  "items": [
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
  ]
}
```

Items need `readyForSprint: true` to be picked. Use `./groom.sh` to prepare items.

## Requirements

- **Claude CLI** - `claude` command available
- **jq** - JSON processor
- **Bash** - Shell interpreter

## Configuration

Validation commands are in the agent prompts. Default for this project:

```bash
npm run type-check && npm run lint && npm run test
```

For other languages, edit `agents/validator.md`:
- Python: `pytest && mypy . && ruff check .`
- Go: `go test ./... && go vet ./...`
- Rust: `cargo test && cargo clippy`

