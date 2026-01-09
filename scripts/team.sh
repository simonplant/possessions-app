#!/bin/bash
set -e

# Team Sprint Orchestrator
# Simulates a small engineering team: Planner, Developers, Tester, PM
#
# Usage: ./scripts/team.sh <sprints>

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
AGENTS_DIR="$SCRIPT_DIR/agents"
PLAN_DIR="$PROJECT_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"

# Create log directory if it doesn't exist
mkdir -p "$LOG_DIR"

# Global: last agent output file (set by run_agent, read by caller)
LAST_AGENT_OUTPUT=""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Model mapping
MODEL_SONNET="claude-sonnet-4-20250514"
MODEL_OPUS="claude-opus-4-5-20251101"

# Quick mode flag (skip tester, validation-only)
QUICK_MODE=false

log_header() {
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
    echo ""
}

log_subheader() {
    echo ""
    echo -e "${CYAN}--- $1 ---${NC}"
    echo ""
}

log_success() {
    echo -e "${GREEN}$1${NC}"
}

log_warning() {
    echo -e "${YELLOW}$1${NC}"
}

log_error() {
    echo -e "${RED}$1${NC}"
}

# Check dependencies
check_deps() {
    if ! command -v jq &> /dev/null; then
        log_error "Error: jq is required but not installed."
        exit 1
    fi
    if ! command -v claude &> /dev/null; then
        log_error "Error: claude CLI is required but not installed."
        exit 1
    fi
    if [[ ! -f "$PLAN_DIR/backlog-mvp.json" ]]; then
        log_error "Error: $PLAN_DIR/backlog-mvp.json not found."
        exit 1
    fi
}

# Check for interrupted sprint and offer recovery
check_recovery() {
    if [[ -f "$PLAN_DIR/sprint-current.json" ]]; then
        local status
        status=$(jq -r '.status' "$PLAN_DIR/sprint-current.json" 2>/dev/null || echo "unknown")
        if [[ "$status" != "completed" && "$status" != "planning" ]]; then
            local sprint_id
            sprint_id=$(jq -r '.sprintId' "$PLAN_DIR/sprint-current.json")
            log_warning "Found incomplete sprint: $sprint_id (status: $status)"
            read -p "Resume? [y/N] " resume
            if [[ $resume == [yY] ]]; then
                return 0
            else
                mv "$PLAN_DIR/sprint-current.json" "$LOG_DIR/sprint-incomplete-$(date +%Y%m%d-%H%M%S).json"
            fi
        fi
    fi
    return 1
}

# Run validation (type-check, lint, tests)
run_validation() {
    log_subheader "Running validation..."
    if npm run type-check 2>&1 && npm run lint 2>&1 && npm test 2>&1; then
        log_success "Validation PASSED"
        return 0
    else
        log_error "Validation FAILED"
        return 1
    fi
}

# Rollback staged changes for failed item
rollback_item() {
    local item_id="$1"
    log_warning "Rolling back staged changes for $item_id..."
    git reset HEAD 2>/dev/null || true
}

# Run an agent with specified model
# Sets LAST_AGENT_OUTPUT to the output file path
run_agent() {
    local agent_name="$1"
    local model="$2"
    local extra_context="$3"

    # Create output file and store in global
    LAST_AGENT_OUTPUT=$(mktemp)
    local start_time=$(date +%s)

    local prompt_file="$AGENTS_DIR/${agent_name}.md"

    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        return 1
    fi

    local full_prompt="$(cat "$prompt_file")"
    if [[ -n "$extra_context" ]]; then
        full_prompt="$full_prompt

## Additional Context
$extra_context"
    fi

    log_subheader "Running $agent_name agent (model: $model)"

    # Run claude and capture output (streams to terminal AND file)
    claude --model "$model" \
        --permission-mode acceptEdits \
        --allowedTools "Bash(git:*)" \
        -p "@plan/backlog-mvp.json @plan/backlog-meta.json @plan/progress.txt @plan/sprint-current.json @CLAUDE.md
$full_prompt" 2>&1 | tee "$LAST_AGENT_OUTPUT"

    # Log duration
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    echo "$(date -Iseconds) | $agent_name | ${duration}s | $model" >> "$LOG_DIR/agent-runs.log"
}

# Check for signals in output file (supports both old and new formats)
check_signal() {
    local signal_name="$1"
    # Check both formats: <<SIGNAL:NAME>> and <signal>NAME</signal> / <promise>NAME</promise>
    grep -qE "(<<SIGNAL:${signal_name}>>|<(signal|promise)>${signal_name}</(signal|promise)>)" "$LAST_AGENT_OUTPUT" 2>/dev/null
}

# Cleanup last agent output
cleanup_output() {
    rm -f "$LAST_AGENT_OUTPUT" 2>/dev/null || true
}

# Get current sprint items
get_sprint_items() {
    if [[ -f "$PLAN_DIR/sprint-current.json" ]]; then
        jq -r '.items[].id' "$PLAN_DIR/sprint-current.json" 2>/dev/null || echo ""
    fi
}

# Main sprint loop
run_sprint() {
    local sprint_num="$1"

    log_header "SPRINT $sprint_num - PLANNING PHASE"

    # Run planner to select items
    run_agent "planner" "$MODEL_SONNET"

    # Check if backlog is empty
    if check_signal "BACKLOG_EMPTY"; then
        log_warning "Backlog is empty - no more items to implement"
        cleanup_output
        return 1
    fi
    cleanup_output

    # Get items from sprint
    local items
    items=$(get_sprint_items)

    if [[ -z "$items" ]]; then
        log_error "No items in sprint - planner may have failed"
        return 1
    fi

    log_header "SPRINT $sprint_num - DEVELOPMENT PHASE"

    # Process each item sequentially
    for item_id in $items; do
        local max_attempts=2
        local attempts=0
        local item_passed=false

        while [[ $attempts -lt $max_attempts ]] && [[ "$item_passed" != "true" ]]; do
            attempts=$((attempts + 1))

            log_subheader "Item: $item_id (Attempt $attempts of $max_attempts)"

            # Run developer
            local dev_context="Your assigned item ID is: $item_id"
            if [[ $attempts -gt 1 ]]; then
                dev_context="$dev_context

IMPORTANT: This is retry attempt $attempts. Check rejectionNotes in sprint-current.json for feedback from the tester."
            fi

            run_agent "developer" "$MODEL_OPUS" "$dev_context"
            cleanup_output

            # VALIDATION CHECKPOINT: Run validation before tester
            if ! run_validation; then
                log_error "Validation failed - auto-reject"
                jq --arg id "$item_id" --arg notes "Auto-rejected: Validation failed" \
                    '.items = [.items[] | if .id == $id then .status = "rejected" | .attempts += 1 | .rejectionNotes = $notes else . end]' \
                    "$PLAN_DIR/sprint-current.json" > "$PLAN_DIR/sprint-current.json.tmp" && \
                    mv "$PLAN_DIR/sprint-current.json.tmp" "$PLAN_DIR/sprint-current.json"
                if [[ $attempts -ge $max_attempts ]]; then
                    rollback_item "$item_id"
                fi
                continue
            fi

            # Quick mode: skip tester if validation passed
            if [[ "$QUICK_MODE" == "true" ]]; then
                log_success "Item $item_id: PASSED (quick mode)"
                item_passed=true
                jq --arg id "$item_id" '.items = [.items[] | if .id == $id then .passes = true | .status = "done" else . end]' \
                    "$PLAN_DIR/backlog-mvp.json" > "$PLAN_DIR/backlog-mvp.json.tmp" && \
                    mv "$PLAN_DIR/backlog-mvp.json.tmp" "$PLAN_DIR/backlog-mvp.json"
                continue
            fi

            # Run tester
            log_subheader "Testing: $item_id"
            local test_context="Review item ID: $item_id"
            run_agent "tester" "$MODEL_OPUS" "$test_context"

            # Check test result
            if check_signal "REVIEW_PASS"; then
                log_success "Item $item_id: PASSED"
                item_passed=true
            elif check_signal "REVIEW_REJECT"; then
                if [[ $attempts -lt $max_attempts ]]; then
                    log_warning "Item $item_id: REJECTED - will retry"
                else
                    log_error "Item $item_id: FAILED after $max_attempts attempts"
                    rollback_item "$item_id"
                fi
            fi

            cleanup_output
        done
    done

    log_header "SPRINT $sprint_num - CLOSING PHASE"

    # Run PM to close sprint
    local pm_context="mode: close"
    run_agent "pm" "$MODEL_SONNET" "$pm_context"
    cleanup_output

    return 0
}

# Main entry point
main() {
    local num_sprints=""

    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --quick)
                QUICK_MODE=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 <sprints> [--quick]"
                echo ""
                echo "Options:"
                echo "  --quick    Skip tester, validation-only mode (faster)"
                echo ""
                echo "Examples:"
                echo "  $0 1           # Run 1 sprint with full team"
                echo "  $0 3 --quick   # Run 3 sprints, skip tester"
                exit 0
                ;;
            *)
                num_sprints="$1"
                shift
                ;;
        esac
    done

    if [[ -z "$num_sprints" ]]; then
        echo "Usage: $0 <sprints> [--quick]"
        exit 1
    fi

    check_deps
    cd "$PROJECT_ROOT"

    log_header "TEAM SPRINT ORCHESTRATOR"
    echo "Sprints: $num_sprints"
    echo "Project: $PROJECT_ROOT"
    if [[ "$QUICK_MODE" == "true" ]]; then
        echo -e "Mode: ${YELLOW}QUICK (skip tester)${NC}"
    else
        echo "Mode: Full team"
    fi
    echo ""
    echo "Team:"
    echo "  - Planner (Sonnet): Curates sprint backlog"
    echo "  - Developer (Opus): Implements features"
    [[ "$QUICK_MODE" != "true" ]] && echo "  - Tester (Opus): Reviews and validates"
    echo "  - PM (Sonnet): Orchestrates and tracks"
    echo "Logs: $LOG_DIR"

    # Check for interrupted sprint
    check_recovery && log_success "Resuming interrupted sprint..."

    local completed_sprints=0
    local backlog_empty=false

    for i in $(seq 1 "$num_sprints"); do
        if ! run_sprint "$i"; then
            backlog_empty=true
            break
        fi
        completed_sprints=$((completed_sprints + 1))
    done

    # Final summary
    log_header "BATCH COMPLETE - $completed_sprints SPRINTS"

    if [[ "$backlog_empty" == "true" ]]; then
        log_warning "Stopped early: backlog is empty"
    fi

    # Show run statistics
    if [[ -f "$LOG_DIR/agent-runs.log" ]]; then
        echo ""
        echo "Recent agent runs:"
        tail -10 "$LOG_DIR/agent-runs.log" | column -t -s'|' 2>/dev/null || tail -10 "$LOG_DIR/agent-runs.log"
    fi

    echo ""
    echo "All staged changes:"
    git status --short
    echo ""
    git diff --cached --stat 2>/dev/null || true
    echo ""

    read -p "Commit all changes from $completed_sprints sprint(s)? [y/N] " confirm
    if [[ $confirm == [yY] || $confirm == [yY][eE][sS] ]]; then
        git commit -m "$(cat <<EOF
feat: implement backlog items from $completed_sprints team sprint(s)

Co-Authored-By: Claude <noreply@anthropic.com>
EOF
)"
        echo ""
        log_success "Committed!"
    else
        echo ""
        log_warning "Skipped commit. Changes remain staged."
        echo "Review with: git status, git diff --cached"
    fi
}

main "$@"
