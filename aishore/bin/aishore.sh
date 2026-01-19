#!/bin/bash
set -e

# aiShore v0.2 - AI Engineering Team Orchestrator
# Your onshore AI development team: 3 agents, 4 gates, adaptive complexity
# Language-agnostic sprint orchestration that works with any codebase.
#
# Flow:
#   START (Tech Lead) → IMPLEMENT (Developer) → [REVIEW (Tech Lead)] → VALIDATE → CLOSE (Tech Lead)
#
# Adaptive routing based on item size:
#   XS/S  → Skip code review (fast path)
#   M+    → Include code review
#   L/XL  → Include design proposal
#
# Usage: ./aishore/bin/aishore.sh [options]
#   --quick         Skip code review and AC check (validation only)
#   --review        Force code review (even for XS/S)
#   --full          Full ceremony (design + review)
#   --groom         Standalone backlog grooming (no sprint)
#   --batch N       Run N sprints in sequence (default: 5)
#   --auto-commit   Auto-commit after successful sprint
#   --skip-preflight Skip environment check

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

mkdir -p "$LOG_DIR"

# Agent model assignments (override defaults from common.sh if needed)
MODEL_TECH_LEAD="$MODEL_OPUS"
MODEL_DEVELOPER="$MODEL_OPUS"
MODEL_VALIDATOR="$MODEL_SONNET"  # Sonnet sufficient for validation tasks

# Flags
QUICK_MODE=false
FORCE_REVIEW=false
FULL_CEREMONY=false
GROOM_ONLY=false
SKIP_PREFLIGHT=false
BATCH_MODE=false
BATCH_COUNT=5
AUTO_COMMIT=false

# Batch tracking
BATCH_RESULTS=()
BATCH_START_TIME=""

# ============================================================================
# JSON HELPERS
# ============================================================================

atomic_json_update() {
    local file="$1"
    local jq_filter="$2"
    shift 2
    local jq_args=("$@")

    local tmp_file="${file}.tmp.$$"
    local backup_file="${file}.bak"

    if [[ ! -f "$file" ]]; then
        log_warning "atomic_json_update: source file not found: $file"
        return 1
    fi

    if ! cp "$file" "$backup_file" 2>/dev/null; then
        log_warning "atomic_json_update: failed to create backup of $file"
        return 1
    fi

    local jq_output
    if jq_output=$(jq "${jq_args[@]}" "$jq_filter" "$file" 2>&1) && echo "$jq_output" > "$tmp_file"; then
        if jq empty "$tmp_file" 2>/dev/null; then
            mv "$tmp_file" "$file"
            rm -f "$backup_file"
            return 0
        else
            log_warning "atomic_json_update: invalid JSON produced for $file"
        fi
    else
        log_warning "atomic_json_update: jq failed for $file: ${jq_output:0:100}"
    fi

    if [[ -f "$backup_file" ]]; then
        mv "$backup_file" "$file"
    fi
    rm -f "$tmp_file"
    return 1
}

mark_item_complete() {
    local item_id="$1"
    local source_backlog="$2"
    local completed_at="$(iso_timestamp)"

    if [[ -z "$source_backlog" || ! -f "$PLAN_DIR/$source_backlog" ]]; then
        log_warning "Cannot mark complete: source backlog not found: $source_backlog"
        return 1
    fi

    log_agent "completion" "Marking $item_id complete in $source_backlog"

    if atomic_json_update "$PLAN_DIR/$source_backlog" \
        '(.items[] | select(.id == $id)) |= . + {passes: true, status: "done", completedAt: $ts}' \
        --arg id "$item_id" --arg ts "$completed_at"; then
        log_success "Item $item_id marked complete in $source_backlog"
        return 0
    else
        log_warning "Failed to update $source_backlog for $item_id"
        return 1
    fi
}

archive_failed_item() {
    local item_id="$1"
    local reason="$2"
    local attempts="$3"
    local source_backlog="$4"

    local archive_file="$PLAN_DIR/archive/failed.jsonl"
    local failed_at="$(iso_timestamp)"

    local item_title
    item_title=$(jq -r '.item.title // .item.description // "Unknown"' "$PLAN_DIR/sprint.json" 2>/dev/null)

    local failed_entry
    failed_entry=$(jq -n \
        --arg id "$item_id" \
        --arg title "$item_title" \
        --arg reason "$reason" \
        --argjson attempts "$attempts" \
        --arg source "$source_backlog" \
        --arg failedAt "$failed_at" \
        '{
            itemId: $id,
            title: $title,
            reason: $reason,
            attempts: $attempts,
            sourceBacklog: $source,
            failedAt: $failedAt
        }')

    echo "$failed_entry" >> "$archive_file"
    log_agent "archive" "Failed item archived: $item_id (reason: $reason)"

    if [[ -n "$source_backlog" && -f "$PLAN_DIR/$source_backlog" ]]; then
        atomic_json_update "$PLAN_DIR/$source_backlog" \
            '(.items[] | select(.id == $id)) |= . + {lastFailedAt: $ts, lastFailureReason: $reason}' \
            --arg id "$item_id" --arg ts "$failed_at" --arg reason "$reason" || true
    fi
}

# ============================================================================
# CHECKPOINT SYSTEM
# ============================================================================

save_checkpoint() {
    local phase="$1"
    local item_id="$2"
    local attempt="${3:-1}"

    cat > "$LOG_DIR/checkpoint.json" <<EOF
{
    "timestamp": "$(iso_timestamp)",
    "phase": "$phase",
    "itemId": "$item_id",
    "attempt": $attempt,
    "sprintId": "$(jq -r '.sprintId // "unknown"' "$PLAN_DIR/sprint.json" 2>/dev/null)"
}
EOF
    log_agent "checkpoint" "Saved: $phase for $item_id (attempt $attempt)"
}

clear_checkpoint() {
    rm -f "$LOG_DIR/checkpoint.json" 2>/dev/null || true
}

reset_sprint_state() {
    cat > "$PLAN_DIR/sprint.json" <<'EOF'
{
  "sprintId": null,
  "startedAt": null,
  "completedAt": null,
  "status": "idle",
  "goal": null,
  "item": null,
  "flow": [],
  "notes": null
}
EOF
}

check_checkpoint() {
    local checkpoint_file="$LOG_DIR/checkpoint.json"
    if [[ -f "$checkpoint_file" ]]; then
        local checkpoint_info
        checkpoint_info=$(jq -r '[.phase, .itemId, .attempt] | @tsv' "$checkpoint_file" 2>/dev/null)
        if [[ -n "$checkpoint_info" ]]; then
            local phase item_id attempt
            IFS=$'\t' read -r phase item_id attempt <<< "$checkpoint_info"
            log_warning "Found checkpoint: $phase for $item_id (attempt $attempt)"
            return 0
        fi
    fi
    return 1
}

# ============================================================================
# AGENT RUNNER
# ============================================================================

get_agent_model() {
    local agent_name="$1"
    case "$agent_name" in
        tech-lead) echo "$MODEL_TECH_LEAD" ;;
        developer) echo "$MODEL_DEVELOPER" ;;
        validator) echo "$MODEL_VALIDATOR" ;;
        *) echo "$MODEL_OPUS" ;;
    esac
}

run_agent() {
    local agent_name="$1"
    local mode="$2"
    local extra_context="$3"

    AISHORE_LAST_OUTPUT=$(mktemp)
    local start_time=$(date +%s)
    local agent_model=$(get_agent_model "$agent_name")

    local prompt_file="$AGENTS_DIR/${agent_name}.md"

    if [[ ! -f "$prompt_file" ]]; then
        log_error "Agent prompt not found: $prompt_file"
        return 1
    fi

    local full_prompt="$(cat "$prompt_file")"
    if [[ -n "$mode" ]]; then
        full_prompt="$full_prompt

## Mode
$mode"
    fi
    if [[ -n "$extra_context" ]]; then
        full_prompt="$full_prompt

## Additional Context
$extra_context"
    fi

    log_agent "$agent_name" "Starting (mode: $mode, model: $agent_model)"

    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$agent_model" \
        --permission-mode acceptEdits \
        --allowedTools "Bash(git:*),Edit,Write" \
        --output-format text \
        -p "@aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/icebox.json @aishore/plan/sprint.json @aishore/plan/archive/sprints.jsonl @aishore/plan/archive/done.jsonl @CLAUDE.md
$full_prompt" 2>&1 | tee "$AISHORE_LAST_OUTPUT"

    AISHORE_LAST_EXIT="${PIPESTATUS[0]}"

    local end_time=$(date +%s)
    AISHORE_LAST_DURATION=$((end_time - start_time))

    append_log "$LOG_DIR/agent-runs.log" \
        "$(iso_timestamp) | $agent_name | ${AISHORE_LAST_DURATION}s | $agent_model | exit:$AISHORE_LAST_EXIT"

    if [[ "$AISHORE_LAST_EXIT" -ne 0 ]]; then
        log_warning "Agent $agent_name exited with code $AISHORE_LAST_EXIT"
    fi

    log_agent "$agent_name" "Completed in ${AISHORE_LAST_DURATION}s (exit: $AISHORE_LAST_EXIT)"

    return "$AISHORE_LAST_EXIT"
}

# ============================================================================
# GATE FUNCTIONS
# ============================================================================

run_groom() {
    log_header "BACKLOG GROOMING"

    run_agent "tech-lead" "groom" ""

    if check_signal "GROOM_COMPLETE"; then
        log_success "Grooming complete"
        cleanup_agent_output
        return 0
    else
        log_error "Grooming did not complete successfully"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_start() {
    log_header "GATE 1: START"
    save_checkpoint "start" "sprint"

    local preflight_flag=""
    if [[ "$SKIP_PREFLIGHT" == "true" ]]; then
        preflight_flag="Skip pre-flight: Environment check is skipped."
    fi

    run_agent "tech-lead" "start" "$preflight_flag"

    if check_signal "START_COMPLETE"; then
        log_success "Sprint started"
        cleanup_agent_output
        return 0
    elif check_signal "PREFLIGHT_FAIL"; then
        log_error "Pre-flight failed"
        cleanup_agent_output
        return 1
    elif check_signal "BACKLOG_EMPTY"; then
        log_warning "Backlog empty - nothing to do"
        cleanup_agent_output
        return 1
    else
        log_error "SIGNAL MISSING: Expected START_COMPLETE, PREFLIGHT_FAIL, or BACKLOG_EMPTY"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_implement() {
    local item_id="$1"
    local size="$2"
    local attempts="$3"

    log_header "GATE 2: IMPLEMENT"
    save_checkpoint "implement" "$item_id" "$attempts"

    atomic_json_update "$PLAN_DIR/sprint.json" \
        '.item.startedAt = $ts' --arg ts "$(iso_timestamp)" || true

    local extra=""
    if [[ "$size" == "L" || "$size" == "XL" || "$FULL_CEREMONY" == "true" ]]; then
        extra="Design mode: This is a large item. Propose your approach before implementing.
Output <<SIGNAL:DESIGN_PROPOSED>> after your design proposal, then wait for approval."
    fi

    if [[ $attempts -gt 1 ]]; then
        extra="$extra

IMPORTANT: This is retry attempt $attempts. Check rejectionNotes in sprint.json for feedback."
    fi

    run_agent "developer" "implement" "Item ID: $item_id
$extra"

    if check_signal "IMPL_COMPLETE"; then
        log_success "Implementation complete"
        cleanup_agent_output
        return 0
    elif check_signal "DESIGN_PROPOSED"; then
        log_success "Design proposal submitted"
        return 2  # Special code for design mode
    else
        log_error "SIGNAL MISSING: Expected IMPL_COMPLETE or DESIGN_PROPOSED"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_code_review() {
    local item_id="$1"

    log_header "GATE 3: CODE REVIEW"
    save_checkpoint "review" "$item_id"

    run_agent "tech-lead" "review" "Item ID: $item_id
Review the staged changes (git diff --cached)."

    if check_signal "CODE_APPROVED"; then
        log_success "Code review: APPROVED"
        cleanup_agent_output
        return 0
    elif check_signal "CODE_NEEDS_WORK"; then
        log_warning "Code review: NEEDS WORK"
        cleanup_agent_output
        return 1
    else
        log_error "SIGNAL MISSING: Expected CODE_APPROVED or CODE_NEEDS_WORK"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_design_review() {
    local item_id="$1"
    local design_output="$2"

    log_subheader "Design Review: $item_id"

    local design_content=""
    if [[ -f "$design_output" ]]; then
        design_content=$(cat "$design_output")
    fi

    run_agent "tech-lead" "design-review" "Item ID: $item_id

## Developer's Design Proposal
$design_content"

    if check_signal "DESIGN_APPROVED"; then
        log_success "Design review: APPROVED"
        cleanup_agent_output
        return 0
    elif check_signal "DESIGN_NEEDS_REVISION"; then
        log_warning "Design review: NEEDS REVISION"
        cleanup_agent_output
        return 1
    elif check_signal "DESIGN_REJECTED"; then
        log_error "Design review: REJECTED"
        cleanup_agent_output
        return 2
    else
        log_error "SIGNAL MISSING: Expected design review signal"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_validate() {
    local item_id="$1"

    log_header "GATE 4: VALIDATE"
    save_checkpoint "validate" "$item_id"

    run_agent "validator" "validate" "Item ID: $item_id"

    if check_signal "VALIDATION_PASS"; then
        log_success "Validation: PASSED"

        local source_backlog
        source_backlog=$(jq -r '.item.sourceBacklog // empty' "$PLAN_DIR/sprint.json" 2>/dev/null)
        if [[ -n "$source_backlog" ]]; then
            mark_item_complete "$item_id" "$source_backlog"
        fi

        cleanup_agent_output
        return 0
    elif check_signal "VALIDATION_REJECT"; then
        log_warning "Validation: REJECTED"

        local rejection_reason
        rejection_reason=$(grep -oE "Rejection reason:.*" "$AISHORE_LAST_OUTPUT" 2>/dev/null | head -1 || echo "Validation failed")

        cleanup_agent_output
        return 1
    else
        log_error "SIGNAL MISSING: Expected VALIDATION_PASS or VALIDATION_REJECT"
        log_warning "Agents must output <<SIGNAL:VALIDATION_PASS>> or <<SIGNAL:VALIDATION_REJECT>>"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi
}

run_close() {
    log_header "GATE 5: CLOSE"
    save_checkpoint "close" "sprint"

    run_agent "tech-lead" "close" ""

    if check_signal "SPRINT_CLOSED"; then
        log_success "Sprint closed"
        clear_checkpoint
        cleanup_agent_output
        return 0
    else
        log_warning "Sprint close signal missing, but proceeding"
        clear_checkpoint
        cleanup_agent_output
        return 0
    fi
}

# ============================================================================
# MAIN FLOW
# ============================================================================

determine_flow() {
    local size="$1"

    if [[ "$FULL_CEREMONY" == "true" ]]; then
        echo "full"
    elif [[ "$QUICK_MODE" == "true" ]]; then
        echo "quick"
    elif [[ "$FORCE_REVIEW" == "true" ]]; then
        echo "review"
    elif [[ "$size" == "L" || "$size" == "XL" ]]; then
        echo "full"
    elif [[ "$size" == "M" ]]; then
        echo "review"
    else
        echo "fast"
    fi
}

run_sprint() {
    if ! run_start; then
        return 1
    fi

    local item_info item_id size
    item_info=$(jq -r '[.item.id, .item.size] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)
    IFS=$'\t' read -r item_id size <<< "$item_info"

    if [[ -z "$item_id" || "$item_id" == "null" ]]; then
        log_error "No item in sprint"
        return 1
    fi

    local flow=$(determine_flow "$size")
    log_success "Item: $item_id | Size: $size | Flow: $flow"

    local max_attempts=2
    local attempts=0
    local item_passed=false

    while [[ $attempts -lt $max_attempts ]] && [[ "$item_passed" != "true" ]]; do
        attempts=$((attempts + 1))
        log_subheader "Attempt $attempts of $max_attempts"

        run_implement "$item_id" "$size" "$attempts"
        local impl_result=$?

        if [[ $impl_result -eq 2 ]]; then
            local design_output="$AISHORE_LAST_OUTPUT"
            if ! run_design_review "$item_id" "$design_output"; then
                rm -f "$design_output" 2>/dev/null
                continue
            fi
            rm -f "$design_output" 2>/dev/null

            run_agent "developer" "implement" "Item ID: $item_id
Design approved. Proceed with implementation."
            if ! check_signal "IMPL_COMPLETE"; then
                cleanup_agent_output
                continue
            fi
            cleanup_agent_output
        elif [[ $impl_result -ne 0 ]]; then
            continue
        fi

        if [[ "$flow" == "full" || "$flow" == "review" ]]; then
            if ! run_code_review "$item_id"; then
                atomic_json_update "$PLAN_DIR/sprint.json" \
                    '.item.rejectionNotes = "Code review failed" | .item.attempts = $a' \
                    --argjson a "$attempts" || true
                continue
            fi
        fi

        if run_validate "$item_id"; then
            item_passed=true
        else
            atomic_json_update "$PLAN_DIR/sprint.json" \
                '.item.attempts = $a' --argjson a "$attempts" || true
        fi
    done

    if [[ "$item_passed" != "true" ]]; then
        log_error "Item failed after $max_attempts attempts"

        local rejection_notes source_backlog
        rejection_notes=$(jq -r '.item.rejectionNotes // "Max attempts exceeded"' "$PLAN_DIR/sprint.json" 2>/dev/null)
        source_backlog=$(jq -r '.item.sourceBacklog // empty' "$PLAN_DIR/sprint.json" 2>/dev/null)

        archive_failed_item "$item_id" "$rejection_notes" "$attempts" "$source_backlog"

        atomic_json_update "$PLAN_DIR/sprint.json" \
            '.item.status = "failed" | .item.failedAt = $ts' \
            --arg ts "$(iso_timestamp)" || true

        git reset HEAD 2>/dev/null || true

        log_warning "Item $item_id archived to failed.jsonl - review and re-queue if needed"
        return 1
    fi

    run_close
    return 0
}

# ============================================================================
# BATCH MODE
# ============================================================================

record_batch_result() {
    local item_id="$1"
    local status="$2"
    local duration="$3"
    BATCH_RESULTS+=("$item_id:$status:$duration")
}

show_batch_summary() {
    local total_time=$(($(date +%s) - BATCH_START_TIME))
    local passed=0
    local failed=0
    local skipped=0

    log_header "BATCH SUMMARY"

    echo "Results:"
    for result in "${BATCH_RESULTS[@]}"; do
        local item_id status duration
        IFS=':' read -r item_id status duration <<< "$result"
        case "$status" in
            pass)
                echo -e "  ${COLOR_GREEN}✓${COLOR_NC} $item_id (${duration}s)"
                passed=$((passed + 1))
                ;;
            fail)
                echo -e "  ${COLOR_RED}✗${COLOR_NC} $item_id (${duration}s)"
                failed=$((failed + 1))
                ;;
            skip)
                echo -e "  ${COLOR_YELLOW}○${COLOR_NC} $item_id (skipped)"
                skipped=$((skipped + 1))
                ;;
        esac
    done

    echo ""
    echo "Statistics:"
    echo "  Total sprints: ${#BATCH_RESULTS[@]}"
    echo "  Passed: $passed"
    echo "  Failed: $failed"
    echo "  Skipped: $skipped"
    echo "  Total time: $((total_time / 60))m $((total_time % 60))s"

    if [[ $passed -gt 0 ]]; then
        echo ""
        log_success "Batch complete: $passed items shipped!"
    fi
}

auto_commit_sprint() {
    local item_id="$1"
    local desc="$2"

    if [[ -z "$(git diff --cached --name-only)" ]]; then
        log_warning "No staged changes to commit"
        return 0
    fi

    git commit -m "$(cat <<EOF
feat: implement $item_id - $desc

Co-Authored-By: Claude <noreply@anthropic.com>
EOF
)"
    log_success "Committed: $item_id"
}

# ============================================================================
# MAIN
# ============================================================================

show_help() {
    cat << 'EOF'
aiShore v0.2 - AI Engineering Team Orchestrator
Your onshore AI development team: 3 agents, 4 gates, adaptive complexity

Usage: aishore.sh [options]

Options:
  --quick          Skip code review (validation still runs)
  --review         Force code review (even for XS/S items)
  --full           Full ceremony (design + code review)
  --groom          Standalone backlog grooming (no sprint)
  --skip-preflight Skip environment pre-flight check
  --batch [N]      Run N sprints in sequence (default: 5), auto-commit each
  --auto-commit    Auto-commit after successful sprint (no prompt)
  -h, --help       Show this help

Flow by size (default):
  XS/S  → Start → Implement → Validate → Close (fast)
  M     → Start → Implement → Code Review → Validate → Close
  L/XL  → Start → Design → Review → Implement → Code Review → Validate → Close

Examples:
  ./aishore/bin/aishore.sh              # Run adaptive sprint
  ./aishore/bin/aishore.sh --groom      # Groom backlog only
  ./aishore/bin/aishore.sh --quick      # Fast validation only
  ./aishore/bin/aishore.sh --full       # Full ceremony for any size
  ./aishore/bin/aishore.sh --batch      # Run 5 sprints, auto-commit each
  ./aishore/bin/aishore.sh --batch 10   # Run 10 sprints, auto-commit each
EOF
}

main() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --quick)        QUICK_MODE=true; shift ;;
            --review)       FORCE_REVIEW=true; shift ;;
            --full)         FULL_CEREMONY=true; shift ;;
            --groom)        GROOM_ONLY=true; shift ;;
            --skip-preflight) SKIP_PREFLIGHT=true; shift ;;
            --batch)
                BATCH_MODE=true
                AUTO_COMMIT=true
                if [[ -n "$2" && "$2" =~ ^[0-9]+$ ]]; then
                    BATCH_COUNT="$2"
                    shift
                fi
                shift
                ;;
            --auto-commit)  AUTO_COMMIT=true; shift ;;
            -h|--help)      show_help; exit 0 ;;
            *)
                log_error "Unknown option: $1"
                show_help
                exit 1
                ;;
        esac
    done

    # Check dependencies
    check_aishore_deps || exit 1

    # Additional check for backlog file
    if [[ ! -f "$PLAN_DIR/backlog.json" ]]; then
        log_error "Error: $PLAN_DIR/backlog.json not found."
        exit 1
    fi

    cd "$PROJECT_ROOT"

    # Check for crashed run - auto-clear in batch mode
    if check_checkpoint; then
        if [[ "$BATCH_MODE" == "true" ]]; then
            clear_checkpoint
            log_success "Checkpoint auto-cleared (batch mode)"
        else
            read -p "Clear checkpoint and start fresh? [y/N] " clear_ckpt
            if [[ $clear_ckpt == [yY] ]]; then
                clear_checkpoint
                log_success "Checkpoint cleared"
            fi
        fi
    fi

    log_header "aiShore v0.2 - AI Engineering Team"
    echo "Project: $PROJECT_ROOT"
    echo ""

    # Handle groom-only mode
    if [[ "$GROOM_ONLY" == "true" ]]; then
        echo -e "Mode: ${COLOR_MAGENTA}GROOM (backlog grooming only)${COLOR_NC}"
        echo ""
        if run_groom; then
            log_success "Backlog grooming complete"
            exit 0
        else
            log_error "Grooming failed"
            exit 1
        fi
    fi

    echo "Team: Tech Lead, Developer, Validator"
    echo "Flow: Start → Implement → [Review] → Validate → Close"
    echo ""

    # Show mode
    if [[ "$BATCH_MODE" == "true" ]]; then
        echo -e "Mode: ${COLOR_MAGENTA}BATCH ($BATCH_COUNT sprints, auto-commit)${COLOR_NC}"
    elif [[ "$QUICK_MODE" == "true" ]]; then
        echo -e "Mode: ${COLOR_YELLOW}QUICK (validation only)${COLOR_NC}"
    elif [[ "$FULL_CEREMONY" == "true" ]]; then
        echo -e "Mode: ${COLOR_CYAN}FULL (design + review)${COLOR_NC}"
    elif [[ "$FORCE_REVIEW" == "true" ]]; then
        echo -e "Mode: ${COLOR_CYAN}REVIEW (forced code review)${COLOR_NC}"
    else
        echo -e "Mode: ${COLOR_GREEN}ADAPTIVE (based on item size)${COLOR_NC}"
    fi
    echo ""

    # === BATCH MODE ===
    if [[ "$BATCH_MODE" == "true" ]]; then
        BATCH_START_TIME=$(date +%s)
        local sprint_num=0
        local consecutive_failures=0
        local max_consecutive_failures=3

        while [[ $sprint_num -lt $BATCH_COUNT ]]; do
            sprint_num=$((sprint_num + 1))
            log_header "BATCH SPRINT $sprint_num of $BATCH_COUNT"

            local sprint_start=$(date +%s)
            local item_id=""
            local item_desc=""

            if run_sprint; then
                local sprint_end=$(date +%s)
                local sprint_duration=$((sprint_end - sprint_start))

                local item_info
                item_info=$(jq -r '[.item.id, (.item.description // .item.id)] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)
                IFS=$'\t' read -r item_id item_desc <<< "$item_info"
                [[ -z "$item_id" ]] && item_id="unknown"

                auto_commit_sprint "$item_id" "$item_desc"

                record_batch_result "$item_id" "pass" "$sprint_duration"
                consecutive_failures=0

                log_success "Sprint $sprint_num complete: $item_id"
            else
                local sprint_end=$(date +%s)
                local sprint_duration=$((sprint_end - sprint_start))

                item_id=$(jq -r '.item.id' "$PLAN_DIR/sprint.json" 2>/dev/null || echo "unknown")

                git reset HEAD 2>/dev/null || true

                record_batch_result "$item_id" "fail" "$sprint_duration"
                consecutive_failures=$((consecutive_failures + 1))

                log_error "Sprint $sprint_num failed: $item_id"

                if [[ "$item_id" == "unknown" || "$item_id" == "null" ]]; then
                    log_warning "Backlog appears empty, stopping batch"
                    break
                fi

                if [[ $consecutive_failures -ge $max_consecutive_failures ]]; then
                    log_error "Too many consecutive failures ($max_consecutive_failures), stopping batch"
                    break
                fi
            fi

            clear_checkpoint
            reset_sprint_state
        done

        show_batch_summary
        exit 0
    fi

    # === SINGLE SPRINT MODE ===
    if run_sprint; then
        log_header "SPRINT COMPLETE"

        local item_id item_desc item_info
        item_info=$(jq -r '[.item.id, (.item.description // .item.id)] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)
        IFS=$'\t' read -r item_id item_desc <<< "$item_info"
        [[ -z "$item_id" ]] && item_id="item"

        echo ""
        echo "Staged changes:"
        git status --short
        echo ""
        git diff --cached --stat 2>/dev/null || true
        echo ""

        if [[ "$AUTO_COMMIT" == "true" ]]; then
            auto_commit_sprint "$item_id" "$item_desc"
        else
            read -p "Commit? [y/N] " confirm
            if [[ $confirm == [yY] ]]; then
                auto_commit_sprint "$item_id" "$item_desc"
            else
                log_warning "Changes remain staged. Review with: git diff --cached"
            fi
        fi
    else
        log_error "Sprint failed"
        exit 1
    fi
}

main "$@"
