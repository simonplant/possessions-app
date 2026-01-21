# aiShore - AI Sprint Runner

A simple, reliable AI sprint orchestrator.

## Quick Start

```bash
./aishore/bin/aishore.sh        # Run 1 sprint
./aishore/bin/aishore.sh 5      # Run 5 sprints
./aishore/bin/groom.sh          # Prepare backlog items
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

## Metrics

```bash
./aishore/bin/metrics.sh
```

Shows completed sprints, cycle times, and backlog health.
