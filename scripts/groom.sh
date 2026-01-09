#!/bin/bash
set -e

# Backlog Grooming Script
# Runs a grooming session with Product Owner and optionally Architect
#
# Industry Standard: Backlog refinement ensures items meet Definition of Ready
# before being selected for sprints. Run before sprint planning or weekly.
#
# Usage: ./scripts/groom.sh [--with-architect] [--quick]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
AGENTS_DIR="$SCRIPT_DIR/agents"
PLAN_DIR="$PROJECT_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"

# Create log directory if it doesn't exist
mkdir -p "$LOG_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
MAGENTA='\033[0;35m'
NC='\033[0m' # No Color

# Model mapping
MODEL_SONNET="claude-sonnet-4-20250514"
MODEL_OPUS="claude-opus-4-5-20251101"

# Options
WITH_ARCHITECT=false
QUICK_MODE=false

log_header() {
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
    echo ""
}

log_agent() {
    echo -e "${MAGENTA}[$1]${NC} $2"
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
}

# Get backlog statistics
get_backlog_stats() {
    local total=0
    local ready=0
    local done=0

    for file in "$PLAN_DIR"/backlog-mvp.json "$PLAN_DIR"/backlog-growth.json; do
        if [[ -f "$file" ]]; then
            local file_total
            file_total=$(jq '.items | length' "$file" 2>/dev/null || echo 0)
            total=$((total + file_total))

            local file_ready
            file_ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$file" 2>/dev/null || echo 0)
            ready=$((ready + file_ready))

            local file_done
            file_done=$(jq '[.items[] | select(.passes == true or .status == "done")] | length' "$file" 2>/dev/null || echo 0)
            done=$((done + file_done))
        fi
    done

    echo "Total: $total | Ready: $ready | Done: $done"
}

# Run an agent
run_agent() {
    local agent_name="$1"
    local model="$2"
    local extra_context="$3"

    local output_file
    output_file=$(mktemp)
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

    log_agent "$agent_name" "Starting (model: $model)"

    # Run claude with appropriate file context
    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$model" \
        --permission-mode acceptEdits \
        --allowedTools "Bash(git:*),Edit,Write" \
        --output-format text \
        -p "@docs/PRODUCT.md @plan/backlog-mvp.json @plan/backlog-growth.json @plan/backlog-meta.json @plan/progress.txt @CLAUDE.md
$full_prompt" 2>&1 | tee "$output_file"

    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    echo "$(date -Iseconds) | $agent_name | ${duration}s | $model" >> "$LOG_DIR/agent-runs.log"

    log_agent "$agent_name" "Completed in ${duration}s"

    # Check for completion signal
    if grep -q "<<SIGNAL:GROOMING_COMPLETE>>" "$output_file" 2>/dev/null; then
        log_success "Grooming session complete"
    fi

    rm -f "$output_file"
}

# Run grooming session
run_grooming() {
    log_header "BACKLOG GROOMING SESSION"

    echo "Date: $(date -Iseconds)"
    echo "Project: $PROJECT_ROOT"
    echo ""
    echo "Pre-grooming stats:"
    echo "  $(get_backlog_stats)"
    echo ""

    if [[ "$WITH_ARCHITECT" == "true" ]]; then
        echo "Mode: Full (Product Owner + Architect)"
    else
        echo "Mode: Standard (Product Owner only)"
    fi
    echo ""

    # Phase 1: Product Owner reviews and refines backlog
    log_header "PHASE 1: PRODUCT OWNER REVIEW"

    local po_context="Run a grooming session to prepare the backlog for upcoming sprints.

Focus on:
1. Items in backlog-mvp.json that don't have passes:true
2. Ensure items meet Definition of Ready
3. Update readyForSprint field for items that are ready
4. Add groomingNotes for items that need work

Current phase focus: Check PRODUCT.md Part 14 for current development phase."

    if [[ "$QUICK_MODE" == "true" ]]; then
        po_context="$po_context

QUICK MODE: Focus only on marking items as ready or not ready.
Skip detailed refinement of acceptance criteria.
Just assess and flag."
    fi

    run_agent "product-owner" "$MODEL_OPUS" "$po_context"

    # Phase 2: Architect review (optional)
    if [[ "$WITH_ARCHITECT" == "true" ]]; then
        log_header "PHASE 2: ARCHITECT REVIEW"

        local arch_context="Review the backlog from a technical perspective.

Focus on:
1. Are the implementation approaches still valid given current codebase?
2. Are there technical dependencies not captured?
3. Is there technical debt that needs backlog items?
4. Are any items already implemented but not marked done?

This is part of a grooming session, not a full architect review."

        run_agent "architect" "$MODEL_OPUS" "$arch_context"
    fi

    # Summary
    log_header "GROOMING COMPLETE"

    echo "Post-grooming stats:"
    echo "  $(get_backlog_stats)"
    echo ""

    # Log the grooming session
    local current_commit
    current_commit=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
    echo "$(date -Iseconds) | $current_commit | grooming-session" >> "$LOG_DIR/grooming.log"

    log_success "Backlog is ready for sprint planning"
    echo ""
    echo "Next steps:"
    echo "  1. Review changes: git diff plan/"
    echo "  2. Run sprint: npm run team 1"
}

# Show grooming history
show_history() {
    if [[ -f "$LOG_DIR/grooming.log" ]]; then
        echo "Grooming Session History:"
        echo ""
        cat "$LOG_DIR/grooming.log"
    else
        echo "No grooming sessions recorded yet."
    fi
}

# Main entry point
main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --with-architect)
                WITH_ARCHITECT=true
                shift
                ;;
            --quick)
                QUICK_MODE=true
                shift
                ;;
            --history)
                show_history
                exit 0
                ;;
            -h|--help)
                echo "Usage: $0 [options]"
                echo ""
                echo "Backlog Grooming - Prepares items for sprint selection"
                echo ""
                echo "Options:"
                echo "  --with-architect  Include architect review (technical validation)"
                echo "  --quick           Quick assessment only (no detailed refinement)"
                echo "  --history         Show grooming session history"
                echo ""
                echo "Examples:"
                echo "  $0                    # Standard grooming with Product Owner"
                echo "  $0 --with-architect   # Full grooming with PO + Architect"
                echo "  $0 --quick            # Quick readiness check"
                echo ""
                echo "Best Practice: Run before each sprint or weekly"
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                echo "Use --help for usage information."
                exit 1
                ;;
        esac
    done

    check_deps
    cd "$PROJECT_ROOT"

    run_grooming
}

main "$@"
