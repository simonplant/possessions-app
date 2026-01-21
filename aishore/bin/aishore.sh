#!/bin/bash
set -e

# aishore.sh - Simplified sprint runner
#
# Usage: ./aishore.sh [count]
#   count: number of sprints to run (default: 1)
#
# Example: ./aishore.sh 5   # runs 5 sprints

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"
PLAN_DIR="$AISHORE_ROOT/plan"
STATUS_DIR="$PLAN_DIR/.status"
AGENTS_DIR="$AISHORE_ROOT/agents"

# Ensure status directory exists
mkdir -p "$STATUS_DIR"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()      { echo -e "${BLUE}[aishore]${NC} $1"; }
success()  { echo -e "${GREEN}✓${NC} $1"; }
warn()     { echo -e "${YELLOW}⚠${NC} $1"; }
error()    { echo -e "${RED}✗${NC} $1"; }

# ============================================================================
# ITEM SELECTION
# ============================================================================

pick_item() {
    # Find highest priority ready item from backlog.json or bugs.json
    # Priority order: must (0) > should (1) > could (2) > future (3)
    local item_json

    # Try backlog.json first
    item_json=$(jq -r '
        [.items[] |
        select(.readyForSprint == true and (.passes == false or .passes == null) and (.status == "todo" or .status == null)) |
        . + {_priorityOrder: (if .priority == "must" then 0 elif .priority == "should" then 1 elif .priority == "could" then 2 else 3 end)}] |
        sort_by(._priorityOrder) |
        first |
        if . then {id, title, description, steps, acceptanceCriteria, priority} else empty end
    ' "$PLAN_DIR/backlog.json" 2>/dev/null)

    if [[ -n "$item_json" && "$item_json" != "null" ]]; then
        ITEM_SOURCE="backlog.json"
        echo "$item_json"
        return 0
    fi

    # Try bugs.json
    item_json=$(jq -r '
        [.items[] |
        select(.readyForSprint == true and (.passes == false or .passes == null) and (.status == "todo" or .status == null)) |
        . + {_priorityOrder: (if .priority == "must" then 0 elif .priority == "should" then 1 elif .priority == "could" then 2 else 3 end)}] |
        sort_by(._priorityOrder) |
        first |
        if . then {id, title, description, steps, acceptanceCriteria, priority} else empty end
    ' "$PLAN_DIR/bugs.json" 2>/dev/null)

    if [[ -n "$item_json" && "$item_json" != "null" ]]; then
        ITEM_SOURCE="bugs.json"
        echo "$item_json"
        return 0
    fi

    return 1
}

# ============================================================================
# SPRINT STATE
# ============================================================================

create_sprint() {
    local item_json="$1"
    local item_id=$(echo "$item_json" | jq -r '.id')
    local title=$(echo "$item_json" | jq -r '.title // .description')
    local sprint_num=$(date +%s)

    cat > "$PLAN_DIR/sprint.json" <<EOF
{
  "sprintId": "sprint-$sprint_num",
  "startedAt": "$(date -Iseconds)",
  "status": "in_progress",
  "item": {
    "id": "$item_id",
    "title": $(echo "$title" | jq -R .),
    "sourceBacklog": "$ITEM_SOURCE",
    "steps": $(echo "$item_json" | jq '.steps // []'),
    "acceptanceCriteria": $(echo "$item_json" | jq '.acceptanceCriteria // []'),
    "startedAt": "$(date -Iseconds)"
  }
}
EOF

    ITEM_ID="$item_id"
    log "Sprint created: $item_id - $title"
}

mark_complete() {
    local item_id="$1"
    local source="$2"
    local now=$(date -Iseconds)

    # Update source backlog
    local tmp=$(mktemp)
    jq --arg id "$item_id" --arg ts "$now" '
        (.items[] | select(.id == $id)) |= . + {passes: true, status: "done", completedAt: $ts}
    ' "$PLAN_DIR/$source" > "$tmp" && mv "$tmp" "$PLAN_DIR/$source"

    # Update sprint.json
    tmp=$(mktemp)
    jq --arg ts "$now" '.status = "completed" | .completedAt = $ts | .item.completedAt = $ts' \
        "$PLAN_DIR/sprint.json" > "$tmp" && mv "$tmp" "$PLAN_DIR/sprint.json"

    # Append to archive
    local sprint_id=$(jq -r '.sprintId' "$PLAN_DIR/sprint.json")
    echo "{\"date\":\"$(date +%Y-%m-%d)\",\"sprintId\":\"$sprint_id\",\"itemId\":\"$item_id\",\"status\":\"complete\"}" \
        >> "$PLAN_DIR/archive/sprints.jsonl"
}

reset_sprint() {
    cat > "$PLAN_DIR/sprint.json" <<'EOF'
{"sprintId": null, "status": "idle", "item": null}
EOF
}

# ============================================================================
# AGENT EXECUTION
# ============================================================================

run_agent() {
    local agent_name="$1"
    local mode="$2"

    local prompt_file="$AGENTS_DIR/${agent_name}.md"
    [[ ! -f "$prompt_file" ]] && { error "Agent not found: $agent_name"; return 1; }

    # Clear previous result
    rm -f "$STATUS_DIR/result.json"

    # Build prompt with mode
    local prompt=$(cat "$prompt_file")
    prompt="$prompt

## Mode
$mode

## Completion Contract
When you are finished, you MUST write to \`aishore/plan/.status/result.json\`:

On success:
\`\`\`json
{\"status\": \"pass\", \"summary\": \"brief description of what was done\"}
\`\`\`

On failure:
\`\`\`json
{\"status\": \"fail\", \"reason\": \"what went wrong\"}
\`\`\`

This file is how the orchestrator knows you finished. Write it as your final action."

    log "Running $agent_name ($mode)..."

    # Run agent in its own process group
    local start_time=$(date +%s)

    setsid env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model claude-opus-4-5-20251101 \
        --permission-mode acceptEdits \
        --allowedTools "Bash(git:*),Edit,Write,Read,Glob,Grep" \
        --output-format text \
        -p "@$PLAN_DIR/sprint.json @CLAUDE.md
$prompt" &

    local agent_pid=$!

    # Wait for completion (check result.json every 5s, timeout after 10min)
    local timeout=3600
    local elapsed=0

    while [[ $elapsed -lt $timeout ]]; do
        # Check if agent exited
        if ! kill -0 "$agent_pid" 2>/dev/null; then
            break
        fi

        # Check for result file
        if [[ -f "$STATUS_DIR/result.json" ]]; then
            # Give agent a moment to finish writing
            sleep 2
            break
        fi

        sleep 5
        elapsed=$((elapsed + 5))
    done

    # Kill if still running
    if kill -0 "$agent_pid" 2>/dev/null; then
        warn "Agent timed out, killing..."
        kill -TERM -"$agent_pid" 2>/dev/null || kill -TERM "$agent_pid" 2>/dev/null
        sleep 2
        kill -KILL -"$agent_pid" 2>/dev/null || true
    fi

    wait "$agent_pid" 2>/dev/null || true

    local duration=$(($(date +%s) - start_time))
    log "$agent_name finished in ${duration}s"
}

check_result() {
    if [[ ! -f "$STATUS_DIR/result.json" ]]; then
        error "No result file - agent may have crashed"
        return 1
    fi

    local status=$(jq -r '.status // "unknown"' "$STATUS_DIR/result.json" 2>/dev/null)

    if [[ "$status" == "pass" ]]; then
        local summary=$(jq -r '.summary // "completed"' "$STATUS_DIR/result.json")
        success "$summary"
        return 0
    else
        local reason=$(jq -r '.reason // "unknown error"' "$STATUS_DIR/result.json")
        error "$reason"
        return 1
    fi
}

# ============================================================================
# MAIN
# ============================================================================

main() {
    local count=${1:-1}

    cd "$PROJECT_ROOT"

    echo ""
    echo -e "${BLUE}════════════════════════════════════════${NC}"
    echo -e "${BLUE}  aishore - Sprint Runner${NC}"
    echo -e "${BLUE}════════════════════════════════════════${NC}"
    echo "Project: $PROJECT_ROOT"
    echo "Sprints: $count"
    echo ""

    local passed=0
    local failed=0

    for ((i=1; i<=count; i++)); do
        if [[ $count -gt 1 ]]; then
            echo ""
            log "━━━ Sprint $i/$count ━━━"
        fi

        # Pick item
        local item_json
        if ! item_json=$(pick_item); then
            warn "No ready items in backlog"
            break
        fi

        # Create sprint
        create_sprint "$item_json"

        # Run developer
        run_agent "developer" "implement"
        if ! check_result; then
            error "Implementation failed"
            ((failed++))
            git reset HEAD 2>/dev/null || true
            reset_sprint
            continue
        fi

        # Run validator
        run_agent "validator" "validate"
        if ! check_result; then
            error "Validation failed"
            ((failed++))
            git reset HEAD 2>/dev/null || true
            reset_sprint
            continue
        fi

        # Success - mark complete
        mark_complete "$ITEM_ID" "$ITEM_SOURCE"
        success "Sprint complete: $ITEM_ID"
        ((passed++))

        # Prompt for commit (unless running batch silently)
        if [[ $count -eq 1 ]]; then
            echo ""
            git status --short
            echo ""
            read -p "Commit? [y/N] " c
            if [[ $c == [yY] ]]; then
                git commit -m "feat: $ITEM_ID

Co-Authored-By: Claude <noreply@anthropic.com>"
            fi
        fi
    done

    # Summary
    echo ""
    echo -e "${BLUE}════════════════════════════════════════${NC}"
    echo "Results: $passed passed, $failed failed"
    echo -e "${BLUE}════════════════════════════════════════${NC}"
}

# Handle --help
if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    cat <<'EOF'
aishore - Simplified sprint runner

Usage: ./aishore.sh [count]

Arguments:
  count    Number of sprints to run (default: 1)

Examples:
  ./aishore.sh        # Run 1 sprint
  ./aishore.sh 5      # Run 5 sprints

The script will:
  1. Pick the first ready item from backlog.json or bugs.json
  2. Run the developer agent to implement
  3. Run the validator agent to verify
  4. Mark complete on success

Use ./groom.sh to prepare items for sprints.
EOF
    exit 0
fi

main "$@"
