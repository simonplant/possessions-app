#!/bin/bash
set -e

# Product Owner Agent Script
# Ensures we build the right things, in the right order, for the right reasons
#
# Usage: ./aishore/bin/product-owner.sh [--groom|--review|--evolve]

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
LOG_FILE="$LOG_DIR/product-owner.log"

mkdir -p "$LOG_DIR"

# Mode (default: groom)
MODE="groom"

# ============================================================================
# HELPERS
# ============================================================================

count_backlog_items() {
    json_count "$PLAN_DIR/backlog.json" ".items[]"
}

count_sprints() {
    if [[ -f "$PLAN_DIR/archive/sprints.jsonl" ]]; then
        wc -l < "$PLAN_DIR/archive/sprints.jsonl" 2>/dev/null | tr -d ' '
    else
        echo "0"
    fi
}

load_agent_prompt() {
    local prompt_file="$AGENTS_DIR/product-owner.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi
    cat "$prompt_file"
}

log_run() {
    local mode="$1"
    local duration="$2"
    local exit_code="$3"
    append_log "$LOG_FILE" "$(iso_timestamp) | $mode | ${duration}s | exit:$exit_code"
}

# ============================================================================
# MODE: GROOM
# ============================================================================

run_groom() {
    log_header "PRODUCT OWNER: BACKLOG GROOMING" "$COLOR_CYAN"
    echo "Date: $(iso_timestamp)"
    echo "Project: $PROJECT_ROOT"
    echo "Backlog items: $(count_backlog_items)"
    echo ""

    local base_prompt
    base_prompt=$(load_agent_prompt)

    local full_prompt="${base_prompt}

## Mode: Groom

Run in groom mode. Focus on:
1. Checking priority alignment with PRODUCT.md
2. Assessing user value of each backlog item
3. Identifying gaps between backlog and PRODUCT.md use cases
4. Recommending refinements

You MAY modify backlog.json to:
- Update priority fields
- Add/refine acceptance criteria (from user perspective)
- Add groomingNotes fields

You do NOT set readyForSprint - that's Tech Lead's job after you groom.

CRITICAL: You MUST end your output with this exact signal on its own line:
<<SIGNAL:GROOMING_COMPLETE>>"

    run_claude_agent "product-owner" "$MODEL_OPUS" "Edit,Read,Glob,Grep" \
        "$full_prompt" \
        "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/archive/sprints.jsonl @CLAUDE.md"

    log_run "groom" "$AISHORE_LAST_DURATION" "$AISHORE_LAST_EXIT"

    echo ""
    if check_signal "GROOMING_COMPLETE"; then
        log_success "Backlog grooming complete"
    else
        log_warning "Grooming may be incomplete (signal not detected)"
        show_detected_signals
    fi

    cleanup_agent_output
}

# ============================================================================
# MODE: REVIEW
# ============================================================================

run_review() {
    log_header "PRODUCT OWNER: SPRINT REVIEW" "$COLOR_CYAN"
    echo "Date: $(iso_timestamp)"
    echo "Project: $PROJECT_ROOT"
    echo "Completed sprints: $(count_sprints)"
    echo ""

    local base_prompt
    base_prompt=$(load_agent_prompt)

    local full_prompt="${base_prompt}

## Mode: Review

Run in review mode. Focus on:
1. Evaluating user value delivered in recent sprints
2. Checking if implementations match user intent
3. Identifying UX gaps even in technically complete items
4. Capturing learnings and insights

Review the last 5-10 sprints in archive/sprints.jsonl.

Do NOT modify any files. This is a read-only review.

CRITICAL: You MUST end your output with this exact signal on its own line:
<<SIGNAL:REVIEW_COMPLETE>>"

    run_claude_agent "product-owner" "$MODEL_OPUS" "Read,Glob,Grep" \
        "$full_prompt" \
        "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/archive/sprints.jsonl @aishore/plan/archive/done.jsonl @CLAUDE.md"

    log_run "review" "$AISHORE_LAST_DURATION" "$AISHORE_LAST_EXIT"

    echo ""
    if check_signal "REVIEW_COMPLETE"; then
        log_success "Sprint review complete"
    else
        log_warning "Review may be incomplete (signal not detected)"
        show_detected_signals
    fi

    cleanup_agent_output
}

# ============================================================================
# MODE: EVOLVE
# ============================================================================

run_evolve() {
    log_header "PRODUCT OWNER: PRODUCT EVOLUTION" "$COLOR_CYAN"
    echo "Date: $(iso_timestamp)"
    echo "Project: $PROJECT_ROOT"
    echo "Completed sprints: $(count_sprints)"
    echo ""

    local base_prompt
    base_prompt=$(load_agent_prompt)

    local full_prompt="${base_prompt}

## Mode: Evolve

Run in evolve mode. Focus on:
1. Analyzing sprint history to identify patterns
2. Finding gaps between what we've built and PRODUCT.md
3. Discovering new user needs from implementation experience
4. Proposing updates to PRODUCT.md

You MAY modify docs/PRODUCT.md to:
- Add new use cases discovered through building
- Refine user personas based on learnings
- Update priorities based on implementation experience
- Add new principles that emerged

Review all completed sprints and the done archive.

CRITICAL: You MUST end your output with this exact signal on its own line:
<<SIGNAL:EVOLUTION_COMPLETE>>"

    run_claude_agent "product-owner" "$MODEL_OPUS" "Edit,Read,Glob,Grep" \
        "$full_prompt" \
        "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/archive/sprints.jsonl @aishore/plan/archive/done.jsonl @CLAUDE.md"

    log_run "evolve" "$AISHORE_LAST_DURATION" "$AISHORE_LAST_EXIT"

    echo ""
    if check_signal "EVOLUTION_COMPLETE"; then
        log_success "Product evolution complete"
    else
        log_warning "Evolution may be incomplete (signal not detected)"
        show_detected_signals
    fi

    cleanup_agent_output
}

# ============================================================================
# HISTORY
# ============================================================================

show_history() {
    if [[ -f "$LOG_FILE" ]]; then
        echo "Product Owner Activity History:"
        echo ""
        printf "%-26s | %-7s | %-8s | %s\n" "Date" "Mode" "Duration" "Exit"
        printf "%-26s-+-%-7s-+-%-8s-+-%s\n" "--------------------------" "-------" "--------" "------"
        cat "$LOG_FILE"
    else
        echo "No Product Owner activity recorded yet."
    fi
}

# ============================================================================
# MAIN
# ============================================================================

show_help() {
    cat << 'EOF'
Usage: product-owner.sh [options]

Product Owner: owns backlog.json (features) and icebox.json (roadmap).
Sets priority, user value, and acceptance criteria.

Workflow: PO grooms features → Tech Lead marks readyForSprint → Sprint runs

Modes:
  --groom    Groom features for user value alignment (default)
  --review   Review recent sprints from user perspective
  --evolve   Evolve PRODUCT.md based on learnings

Options:
  --history  Show activity history
  -h, --help Show this help

Examples:
  ./aishore/bin/product-owner.sh --groom      # Groom features (value, priority, AC)
  ./aishore/bin/product-owner.sh --review     # Review sprint value delivery
  ./aishore/bin/product-owner.sh --evolve     # Update PRODUCT.md with learnings

Related:
  ./aishore/bin/groom.sh                      # Tech Lead: groom bugs, mark ready
EOF
}

main() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --groom)   MODE="groom"; shift ;;
            --review)  MODE="review"; shift ;;
            --evolve)  MODE="evolve"; shift ;;
            --history) show_history; exit 0 ;;
            -h|--help) show_help; exit 0 ;;
            *)
                log_error "Unknown option: $1"
                echo "Use --help for usage information."
                exit 1
                ;;
        esac
    done

    # Check dependencies
    check_aishore_deps || exit 1

    # Change to project root
    cd "$PROJECT_ROOT"

    # Run selected mode
    case $MODE in
        groom)  run_groom ;;
        review) run_review ;;
        evolve) run_evolve ;;
    esac
}

main "$@"
