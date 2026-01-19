#!/bin/bash
set -e

# Product Owner Agent Script
# Ensures we build the right things, in the right order, for the right reasons
#
# Usage: ./aishore/bin/product-owner.sh [--groom|--review|--evolve]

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

# Product Owner uses Opus for strategic reasoning
MODEL_PO="$MODEL_OPUS"

# Mode (default: groom)
MODE="groom"

log_header() {
    echo ""
    echo -e "${CYAN}========================================${NC}"
    echo -e "${CYAN}$1${NC}"
    echo -e "${CYAN}========================================${NC}"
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

# Count recent sprints for review context
count_recent_sprints() {
    if [[ -f "$PLAN_DIR/archive/sprints.jsonl" ]]; then
        wc -l < "$PLAN_DIR/archive/sprints.jsonl" 2>/dev/null || echo "0"
    else
        echo "0"
    fi
}

# Get backlog item count
count_backlog_items() {
    if [[ -f "$PLAN_DIR/backlog.json" ]]; then
        jq '[.items[]] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo "0"
    else
        echo "0"
    fi
}

# Run Product Owner in groom mode
run_groom() {
    log_header "PRODUCT OWNER: BACKLOG GROOMING"
    echo "Date: $(date -Iseconds)"
    echo "Project: $PROJECT_ROOT"
    echo "Backlog items: $(count_backlog_items)"
    echo ""

    local output_file
    output_file=$(mktemp)
    local start_time=$(date +%s)

    local prompt_file="$AGENTS_DIR/product-owner.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi

    local full_prompt="$(cat "$prompt_file")

## Mode: Groom

Run in groom mode. Focus on:
1. Checking priority alignment with PRODUCT.md
2. Assessing user value of each backlog item
3. Identifying gaps between backlog and PRODUCT.md use cases
4. Recommending refinements

You MAY modify backlog.json to:
- Update priority fields
- Add missing acceptance criteria
- Add groomingNotes fields
- Set readyForSprint flags

Output the grooming report and end with <<SIGNAL:GROOMING_COMPLETE>>"

    echo -e "${MAGENTA}[product-owner]${NC} Starting backlog grooming..."

    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$MODEL_PO" \
        --permission-mode acceptEdits \
        --allowedTools "Edit,Read,Glob,Grep" \
        --output-format text \
        -p "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/archive/sprints.jsonl @CLAUDE.md
$full_prompt" 2>&1 | tee "$output_file"

    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    echo "$(date -Iseconds) | groom | ${duration}s" >> "$LOG_DIR/product-owner.log"

    echo ""
    echo -e "${MAGENTA}[product-owner]${NC} Grooming completed in ${duration}s"

    if grep -q "<<SIGNAL:GROOMING_COMPLETE>>" "$output_file" 2>/dev/null; then
        log_success "Backlog grooming complete"
    else
        log_warning "Grooming may be incomplete (no completion signal found)"
    fi

    rm -f "$output_file"
}

# Run Product Owner in review mode
run_review() {
    log_header "PRODUCT OWNER: SPRINT REVIEW"
    echo "Date: $(date -Iseconds)"
    echo "Project: $PROJECT_ROOT"
    echo "Completed sprints: $(count_recent_sprints)"
    echo ""

    local output_file
    output_file=$(mktemp)
    local start_time=$(date +%s)

    local prompt_file="$AGENTS_DIR/product-owner.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi

    local full_prompt="$(cat "$prompt_file")

## Mode: Review

Run in review mode. Focus on:
1. Evaluating user value delivered in recent sprints
2. Checking if implementations match user intent
3. Identifying UX gaps even in technically complete items
4. Capturing learnings and insights

Review the last 5-10 sprints in archive/sprints.jsonl.

Do NOT modify any files. This is a read-only review.
Output the review report and end with <<SIGNAL:REVIEW_COMPLETE>>"

    echo -e "${MAGENTA}[product-owner]${NC} Starting sprint review..."

    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$MODEL_PO" \
        --permission-mode acceptEdits \
        --allowedTools "Read,Glob,Grep" \
        --output-format text \
        -p "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/archive/sprints.jsonl @aishore/plan/archive/done.jsonl @CLAUDE.md
$full_prompt" 2>&1 | tee "$output_file"

    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    echo "$(date -Iseconds) | review | ${duration}s" >> "$LOG_DIR/product-owner.log"

    echo ""
    echo -e "${MAGENTA}[product-owner]${NC} Review completed in ${duration}s"

    if grep -q "<<SIGNAL:REVIEW_COMPLETE>>" "$output_file" 2>/dev/null; then
        log_success "Sprint review complete"
    else
        log_warning "Review may be incomplete (no completion signal found)"
    fi

    rm -f "$output_file"
}

# Run Product Owner in evolve mode
run_evolve() {
    log_header "PRODUCT OWNER: PRODUCT EVOLUTION"
    echo "Date: $(date -Iseconds)"
    echo "Project: $PROJECT_ROOT"
    echo "Completed sprints: $(count_recent_sprints)"
    echo ""

    local output_file
    output_file=$(mktemp)
    local start_time=$(date +%s)

    local prompt_file="$AGENTS_DIR/product-owner.md"
    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        exit 1
    fi

    local full_prompt="$(cat "$prompt_file")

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
Output the evolution report and end with <<SIGNAL:EVOLUTION_COMPLETE>>"

    echo -e "${MAGENTA}[product-owner]${NC} Starting product evolution analysis..."

    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$MODEL_PO" \
        --permission-mode acceptEdits \
        --allowedTools "Edit,Read,Glob,Grep" \
        --output-format text \
        -p "@docs/PRODUCT.md @aishore/plan/backlog.json @aishore/plan/archive/sprints.jsonl @aishore/plan/archive/done.jsonl @CLAUDE.md
$full_prompt" 2>&1 | tee "$output_file"

    local end_time=$(date +%s)
    local duration=$((end_time - start_time))

    echo "$(date -Iseconds) | evolve | ${duration}s" >> "$LOG_DIR/product-owner.log"

    echo ""
    echo -e "${MAGENTA}[product-owner]${NC} Evolution analysis completed in ${duration}s"

    if grep -q "<<SIGNAL:EVOLUTION_COMPLETE>>" "$output_file" 2>/dev/null; then
        log_success "Product evolution complete"
    else
        log_warning "Evolution may be incomplete (no completion signal found)"
    fi

    rm -f "$output_file"
}

# Show PO activity history
show_history() {
    if [[ -f "$LOG_DIR/product-owner.log" ]]; then
        echo "Product Owner Activity History:"
        echo ""
        echo "Date                      | Mode    | Duration"
        echo "--------------------------|---------|----------"
        cat "$LOG_DIR/product-owner.log"
    else
        echo "No Product Owner activity recorded yet."
    fi
}

# Main entry point
main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --groom)
                MODE="groom"
                shift
                ;;
            --review)
                MODE="review"
                shift
                ;;
            --evolve)
                MODE="evolve"
                shift
                ;;
            --history)
                show_history
                exit 0
                ;;
            -h|--help)
                echo "Usage: $0 [options]"
                echo ""
                echo "Modes:"
                echo "  --groom    Groom the backlog for user value alignment (default)"
                echo "  --review   Review recent sprints from user value perspective"
                echo "  --evolve   Evolve PRODUCT.md based on learnings"
                echo ""
                echo "Options:"
                echo "  --history  Show Product Owner activity history"
                echo ""
                echo "The Product Owner agent ensures we build the right things,"
                echo "in the right order, for the right reasons - all traced back"
                echo "to docs/PRODUCT.md."
                echo ""
                echo "Examples:"
                echo "  $0                 # Run backlog grooming (default)"
                echo "  $0 --groom         # Explicitly run grooming"
                echo "  $0 --review        # Review recent sprint value delivery"
                echo "  $0 --evolve        # Update PRODUCT.md with learnings"
                echo "  $0 --history       # Show activity history"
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

    case $MODE in
        groom)
            run_groom
            ;;
        review)
            run_review
            ;;
        evolve)
            run_evolve
            ;;
    esac
}

main "$@"
