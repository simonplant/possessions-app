#!/bin/bash
set -e

# groom.sh - Backlog grooming
#
# Runs the tech-lead agent in groom mode to:
# - Review and prepare items in bugs.json (tech lead owns this)
# - Mark features in backlog.json as readyForSprint
#
# Usage: ./groom.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"
PLAN_DIR="$AISHORE_ROOT/plan"
STATUS_DIR="$PLAN_DIR/.status"
AGENTS_DIR="$AISHORE_ROOT/agents"

mkdir -p "$STATUS_DIR"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()      { echo -e "${BLUE}[groom]${NC} $1"; }
success()  { echo -e "${GREEN}✓${NC} $1"; }
error()    { echo -e "${RED}✗${NC} $1"; }

cd "$PROJECT_ROOT"

echo ""
echo -e "${BLUE}════════════════════════════════════════${NC}"
echo -e "${BLUE}  aishore - Backlog Grooming${NC}"
echo -e "${BLUE}════════════════════════════════════════${NC}"
echo ""

# Show current state
ready_backlog=$(jq '[.items[] | select(.readyForSprint == true and .passes != true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
ready_bugs=$(jq '[.items[] | select(.readyForSprint == true and .passes != true)] | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)
total_ready=$((ready_backlog + ready_bugs))

log "Current ready buffer: $total_ready items ($ready_backlog features, $ready_bugs bugs)"
echo ""

# Clear previous result
rm -f "$STATUS_DIR/result.json"

# Build prompt
prompt=$(cat "$AGENTS_DIR/tech-lead.md")
prompt="$prompt

## Mode
groom

## Completion Contract
When you are finished grooming, write to \`aishore/plan/.status/result.json\`:

\`\`\`json
{\"status\": \"pass\", \"summary\": \"Groomed X items, Y now ready for sprint\"}
\`\`\`

Or on failure:
\`\`\`json
{\"status\": \"fail\", \"reason\": \"what went wrong\"}
\`\`\`

This file is how the orchestrator knows you finished."

log "Running tech-lead agent in groom mode..."

# Run agent
setsid env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
    claude --model claude-opus-4-5-20251101 \
    --permission-mode acceptEdits \
    --allowedTools "Bash(git:*),Edit,Write,Read,Glob,Grep" \
    --output-format text \
    -p "@$PLAN_DIR/backlog.json @$PLAN_DIR/bugs.json @CLAUDE.md
$prompt" &

agent_pid=$!

# Wait for completion
timeout=3600
elapsed=0

while [[ $elapsed -lt $timeout ]]; do
    if ! kill -0 "$agent_pid" 2>/dev/null; then
        break
    fi
    if [[ -f "$STATUS_DIR/result.json" ]]; then
        sleep 2
        break
    fi
    sleep 5
    elapsed=$((elapsed + 5))
done

# Kill if still running
if kill -0 "$agent_pid" 2>/dev/null; then
    echo ""
    log "Agent timed out, killing..."
    kill -TERM -"$agent_pid" 2>/dev/null || kill -TERM "$agent_pid" 2>/dev/null
    sleep 2
    kill -KILL -"$agent_pid" 2>/dev/null || true
fi

wait "$agent_pid" 2>/dev/null || true

# Check result
echo ""
if [[ -f "$STATUS_DIR/result.json" ]]; then
    status=$(jq -r '.status // "unknown"' "$STATUS_DIR/result.json" 2>/dev/null)
    if [[ "$status" == "pass" ]]; then
        summary=$(jq -r '.summary // "completed"' "$STATUS_DIR/result.json")
        success "$summary"

        # Show updated state
        echo ""
        ready_backlog=$(jq '[.items[] | select(.readyForSprint == true and .passes != true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
        ready_bugs=$(jq '[.items[] | select(.readyForSprint == true and .passes != true)] | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)
        total_ready=$((ready_backlog + ready_bugs))
        log "Ready buffer now: $total_ready items ($ready_backlog features, $ready_bugs bugs)"
    else
        reason=$(jq -r '.reason // "unknown error"' "$STATUS_DIR/result.json")
        error "$reason"
        exit 1
    fi
else
    error "No result file - agent may have crashed"
    exit 1
fi
