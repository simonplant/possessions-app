#!/bin/bash
set -e

# Architect Review Script
# Runs periodic architectural reviews of the codebase
#
# Usage: ./aishore/bin/architect.sh [--since <commit>] [--update-docs]

# ============================================================================
# SETUP
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"

# Source shared library
source "$AISHORE_ROOT/lib/common.sh"

# Directories
AGENTS_DIR="$AISHORE_ROOT/agents"
PLAN_DIR="$AISHORE_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"
LOG_FILE="$LOG_DIR/architect-reviews.log"

mkdir -p "$LOG_DIR"

# Options
SINCE_COMMIT=""
UPDATE_DOCS=false

# ============================================================================
# HELPERS
# ============================================================================

get_last_review() {
    if [[ -f "$LOG_FILE" ]]; then
        tail -1 "$LOG_FILE" | cut -d'|' -f2 | tr -d ' '
    else
        echo ""
    fi
}

count_recent_sprints() {
    local since="$1"
    if [[ -n "$since" ]] && [[ -f "$PLAN_DIR/archive/sprints.jsonl" ]]; then
        wc -l < "$PLAN_DIR/archive/sprints.jsonl" 2>/dev/null | tr -d ' '
    else
        echo "unknown"
    fi
}

# ============================================================================
# MAIN FUNCTION
# ============================================================================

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
You may also add technical debt items to aishore/plan/backlog.json."
    else
        update_context="

Do NOT modify any files. This is a read-only review.
Output recommendations but do not apply them."
    fi

    local full_context="$since_context$update_context"

    log_header "ARCHITECT REVIEW"
    echo "Date: $(iso_timestamp)"
    echo "Project: $PROJECT_ROOT"
    if [[ -n "$SINCE_COMMIT" ]]; then
        echo "Scope: Since commit $SINCE_COMMIT"
    fi
    if [[ "$UPDATE_DOCS" == "true" ]]; then
        echo -e "Mode: ${COLOR_YELLOW}UPDATE (will modify docs)${COLOR_NC}"
    else
        echo "Mode: Read-only review"
    fi
    echo ""

    local prompt_file="$AGENTS_DIR/architect.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi

    local full_prompt="$(cat "$prompt_file")

## Additional Context
$full_context

CRITICAL: You MUST end your output with this exact signal on its own line:
<<SIGNAL:ARCHITECT_REVIEW_COMPLETE>>"

    local allowed_tools="Bash(git:*),Read,Glob,Grep"
    if [[ "$UPDATE_DOCS" == "true" ]]; then
        allowed_tools="Bash(git:*),Edit,Write,Read,Glob,Grep"
    fi

    run_claude_agent "architect" "$MODEL_OPUS" "$allowed_tools" \
        "$full_prompt" \
        "@aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/icebox.json @aishore/plan/archive/sprints.jsonl @CLAUDE.md"

    # Log the review
    append_log "$LOG_FILE" \
        "$(iso_timestamp) | $(git_short_hash) | ${AISHORE_LAST_DURATION}s | exit:$AISHORE_LAST_EXIT"

    echo ""
    if check_signal "ARCHITECT_REVIEW_COMPLETE"; then
        log_success "Architect review complete"
    else
        log_warning "Review may be incomplete (signal not detected)"
        show_detected_signals
    fi

    cleanup_agent_output
}

# ============================================================================
# HISTORY
# ============================================================================

show_history() {
    if [[ -f "$LOG_FILE" ]]; then
        echo "Architect Review History:"
        echo ""
        printf "%-26s | %-8s | %-8s | %s\n" "Date" "Commit" "Duration" "Exit"
        printf "%-26s-+-%-8s-+-%-8s-+-%s\n" "--------------------------" "--------" "--------" "------"
        cat "$LOG_FILE"
    else
        echo "No architect reviews recorded yet."
    fi
}

# ============================================================================
# MAIN
# ============================================================================

show_help() {
    cat << 'EOF'
Architect Review Script
Runs periodic architectural reviews of the codebase

Usage: architect.sh [options]

Options:
  --since <commit>  Review changes since specific commit
  --update-docs     Allow architect to update CLAUDE.md and add backlog items
  --history         Show history of architect reviews
  -h, --help        Show this help

Examples:
  ./aishore/bin/architect.sh                 # Read-only review since last review
  ./aishore/bin/architect.sh --update-docs   # Review and update documentation
  ./aishore/bin/architect.sh --since abc123  # Review changes since commit abc123
  ./aishore/bin/architect.sh --history       # Show review history
EOF
}

main() {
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
                show_help
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                echo "Use --help for usage information."
                exit 1
                ;;
        esac
    done

    check_aishore_deps || exit 1
    cd "$PROJECT_ROOT"

    run_architect_review
}

main "$@"
