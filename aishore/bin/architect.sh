#!/bin/bash
set -e

# Architect Review Script
# Runs periodic architectural reviews of the codebase
#
# Usage: ./aishore/bin/architect.sh [--since <commit>] [--update-docs]

# Directory setup - aishore is self-contained
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"
AGENTS_DIR="$AISHORE_ROOT/agents"
PLAN_DIR="$AISHORE_ROOT/plan"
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

# Models - update when new versions release
# Check: https://docs.anthropic.com/en/docs/about-claude/models
# Last reviewed: 2026-01-19
MODEL_OPUS="claude-opus-4-5-20251101"
MODEL_SONNET="claude-sonnet-4-20250514"

# Architect uses Opus for strategic reasoning
MODEL_ARCHITECT="$MODEL_OPUS"

# Options
SINCE_COMMIT=""
UPDATE_DOCS=false

log_header() {
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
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
}

# Get last architect review commit (if tracked)
get_last_review() {
    if [[ -f "$LOG_DIR/architect-reviews.log" ]]; then
        tail -1 "$LOG_DIR/architect-reviews.log" | cut -d'|' -f2 | tr -d ' '
    else
        echo ""
    fi
}

# Count sprints since last review
count_recent_sprints() {
    local since="$1"
    if [[ -n "$since" ]] && [[ -f "$PLAN_DIR/archive/sprints.jsonl" ]]; then
        # Count sprint entries in sprints.jsonl
        wc -l < "$PLAN_DIR/archive/sprints.jsonl" 2>/dev/null || echo "0"
    else
        echo "unknown"
    fi
}

# Run architect review
run_architect_review() {
    local since_context=""

    if [[ -n "$SINCE_COMMIT" ]]; then
        since_context="Review changes since commit: $SINCE_COMMIT

Use this to scope your review:
\`\`\`bash
git log --oneline $SINCE_COMMIT..HEAD
git diff --stat $SINCE_COMMIT..HEAD
\`\`\`"
    else
        local last_review
        last_review=$(get_last_review)
        if [[ -n "$last_review" ]]; then
            since_context="Last architect review was at commit: $last_review

Use this to scope your review:
\`\`\`bash
git log --oneline $last_review..HEAD
git diff --stat $last_review..HEAD
\`\`\`"
        else
            since_context="This is the first architect review. Review the entire codebase structure."
        fi
    fi

    local update_context=""
    if [[ "$UPDATE_DOCS" == "true" ]]; then
        update_context="

You are authorized to update CLAUDE.md with new patterns you discover.
You may also add technical debt items to plan/backlog.json."
    else
        update_context="

Do NOT modify any files. This is a read-only review.
Output recommendations but do not apply them."
    fi

    local full_context="$since_context$update_context"

    log_header "ARCHITECT REVIEW"
    echo "Date: $(date -Iseconds)"
    echo "Project: $PROJECT_ROOT"
    if [[ -n "$SINCE_COMMIT" ]]; then
        echo "Scope: Since commit $SINCE_COMMIT"
    fi
    if [[ "$UPDATE_DOCS" == "true" ]]; then
        echo -e "Mode: ${YELLOW}UPDATE (will modify docs)${NC}"
    else
        echo "Mode: Read-only review"
    fi
    echo ""

    # Create output file
    local output_file
    output_file=$(mktemp)
    local start_time=$(date +%s)

    # Build the prompt
    local prompt_file="$AGENTS_DIR/architect.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi

    local full_prompt="$(cat "$prompt_file")

## Additional Context
$full_context"

    # Determine allowed tools based on mode
    local allowed_tools="Bash(git:*)"
    if [[ "$UPDATE_DOCS" == "true" ]]; then
        allowed_tools="Bash(git:*),Edit,Write"
    fi

    # Run claude
    echo -e "${MAGENTA}[architect]${NC} Starting review..."

    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$MODEL_ARCHITECT" \
        --permission-mode acceptEdits \
        --allowedTools "$allowed_tools" \
        --output-format text \
        -p "@plan/backlog.json @plan/bugs.json @plan/icebox.json @plan/archive/sprints.jsonl @CLAUDE.md
$full_prompt" 2>&1 | tee "$output_file"

    # Log duration
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    # Get current commit hash
    local current_commit
    current_commit=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")

    # Log the review
    echo "$(date -Iseconds) | $current_commit | ${duration}s | architect-review" >> "$LOG_DIR/architect-reviews.log"

    echo ""
    echo -e "${MAGENTA}[architect]${NC} Review completed in ${duration}s"

    # Check for completion signal
    if grep -q "<<SIGNAL:ARCHITECT_REVIEW_COMPLETE>>" "$output_file" 2>/dev/null; then
        log_success "Architect review complete"
    else
        log_warning "Review may be incomplete (no completion signal found)"
    fi

    # Cleanup
    rm -f "$output_file"
}

# Show review history
show_history() {
    if [[ -f "$LOG_DIR/architect-reviews.log" ]]; then
        echo "Architect Review History:"
        echo ""
        column -t -s'|' "$LOG_DIR/architect-reviews.log" 2>/dev/null || cat "$LOG_DIR/architect-reviews.log"
    else
        echo "No architect reviews recorded yet."
    fi
}

# Main entry point
main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --since)
                SINCE_COMMIT="$2"
                shift 2
                ;;
            --update-docs)
                UPDATE_DOCS=true
                shift
                ;;
            --history)
                show_history
                exit 0
                ;;
            -h|--help)
                echo "Usage: $0 [options]"
                echo ""
                echo "Options:"
                echo "  --since <commit>  Review changes since specific commit"
                echo "  --update-docs     Allow architect to update CLAUDE.md and add backlog items"
                echo "  --history         Show history of architect reviews"
                echo ""
                echo "Examples:"
                echo "  $0                    # Read-only review since last review"
                echo "  $0 --update-docs      # Review and update documentation"
                echo "  $0 --since abc123     # Review changes since commit abc123"
                echo "  $0 --history          # Show review history"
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

    run_architect_review
}

main "$@"
