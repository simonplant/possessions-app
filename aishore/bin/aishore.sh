#!/bin/bash
set -e

# aiShore v0.1 - AI Engineering Team Orchestrator
#
# Streamlined orchestration with:
#   - Unified gate pattern (eliminates code duplication)
#   - Optimized context (agents only get what they need)
#   - Configurable validation (truly language-agnostic)
#   - Outcome-based verification (resilient to signal failures)
#
# Flow:
#   START → IMPLEMENT → [REVIEW] → VALIDATE → CLOSE
#
# Usage: ./aishore/bin/aishore.sh [options]

# ============================================================================
# SETUP
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"

source "$AISHORE_ROOT/lib/common.sh"

AGENTS_DIR="$AISHORE_ROOT/agents"
PLAN_DIR="$AISHORE_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"
ARCHIVE_DIR="$PLAN_DIR/archive"
mkdir -p "$LOG_DIR" "$ARCHIVE_DIR"

# ============================================================================
# FLAGS
# ============================================================================

QUICK_MODE=false
FORCE_REVIEW=false
FULL_CEREMONY=false
GROOM_ONLY=false
SKIP_PREFLIGHT=false
BATCH_MODE=false
BATCH_COUNT=5
AUTO_COMMIT=false  # Now separate from batch mode
DRY_RUN=false
RETRY_FAILED=false

# ============================================================================
# CONTEXT DEFINITIONS (Optimized per agent)
# ============================================================================
# Instead of passing ALL files to EVERY agent, we pass only what's needed.

# Tech Lead (start): needs backlogs to select item
CTX_START="@aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/sprint.json @CLAUDE.md"

# Tech Lead (groom): needs all backlogs
CTX_GROOM="@aishore/plan/backlog.json @aishore/plan/bugs.json @aishore/plan/icebox.json @CLAUDE.md"

# Developer: only needs current sprint item + project context
CTX_IMPLEMENT="@aishore/plan/sprint.json @CLAUDE.md"

# Tech Lead (review): needs sprint + recent history for context
CTX_REVIEW="@aishore/plan/sprint.json @CLAUDE.md"

# Validator: only needs sprint item to check AC
CTX_VALIDATE="@aishore/plan/sprint.json @CLAUDE.md"

# Tech Lead (close): needs sprint + archive to record
CTX_CLOSE="@aishore/plan/sprint.json @aishore/plan/archive/sprints.jsonl @CLAUDE.md"

# ============================================================================
# JSON HELPERS
# ============================================================================

atomic_json_update() {
    local file="$1"
    local jq_filter="$2"
    shift 2

    local tmp="${file}.tmp.$$"
    local bak="${file}.bak.$$"

    [[ ! -f "$file" ]] && { log_warning "File not found: $file"; return 1; }

    cp "$file" "$bak" 2>/dev/null || return 1

    if jq "$@" "$jq_filter" "$file" > "$tmp" 2>/dev/null && jq empty "$tmp" 2>/dev/null; then
        mv "$tmp" "$file"
        rm -f "$bak"
        return 0
    fi

    [[ -f "$bak" ]] && mv "$bak" "$file"
    rm -f "$tmp"
    return 1
}

mark_item_complete() {
    local item_id="$1"
    local source_backlog="$2"

    [[ -z "$source_backlog" || ! -f "$PLAN_DIR/$source_backlog" ]] && return 1

    log_agent "completion" "Marking $item_id complete in $source_backlog"
    atomic_json_update "$PLAN_DIR/$source_backlog" \
        '(.items[] | select(.id == $id)) |= . + {passes: true, status: "done", completedAt: $ts}' \
        --arg id "$item_id" --arg ts "$(iso_timestamp)"
}

archive_failed_item() {
    local item_id="$1"
    local reason="$2"
    local attempts="$3"
    local source_backlog="$4"

    local title
    title=$(jq -r '.item.title // .item.description // "Unknown"' "$PLAN_DIR/sprint.json" 2>/dev/null)

    jq -n --arg id "$item_id" --arg title "$title" --arg reason "$reason" \
        --argjson attempts "$attempts" --arg source "$source_backlog" --arg ts "$(iso_timestamp)" \
        '{itemId: $id, title: $title, reason: $reason, attempts: $attempts, sourceBacklog: $source, failedAt: $ts}' \
        >> "$PLAN_DIR/archive/failed.jsonl"

    log_agent "archive" "Failed: $item_id ($reason)"
}

# ============================================================================
# CHECKPOINT SYSTEM
# ============================================================================

save_checkpoint() {
    local phase="$1" item_id="$2" attempt="${3:-1}"
    cat > "$LOG_DIR/checkpoint.json" <<EOF
{"timestamp": "$(iso_timestamp)", "phase": "$phase", "itemId": "$item_id", "attempt": $attempt}
EOF
}

clear_checkpoint() { rm -f "$LOG_DIR/checkpoint.json" 2>/dev/null || true; }

reset_sprint_state() {
    cat > "$PLAN_DIR/sprint.json" <<'EOF'
{"sprintId": null, "startedAt": null, "completedAt": null, "status": "idle", "goal": null, "item": null, "flow": [], "notes": null}
EOF
}

check_checkpoint() {
    [[ -f "$LOG_DIR/checkpoint.json" ]] && {
        local info
        info=$(jq -r '[.phase, .itemId, .attempt] | @tsv' "$LOG_DIR/checkpoint.json" 2>/dev/null)
        [[ -n "$info" ]] && { log_warning "Found checkpoint: $info"; return 0; }
    }
    return 1
}

# ============================================================================
# AGENT RUNNER (with timeout, process group management, and context optimization)
# ============================================================================

# Track agent PIDs for cleanup on script exit
declare -g AISHORE_AGENT_PIDS=()

# Cleanup function for orphaned agents - called on script exit
_cleanup_agents() {
    for pid in "${AISHORE_AGENT_PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            log_warning "Killing orphaned agent process $pid"
            # Kill entire process group (negative PID)
            kill -TERM -"$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
            sleep 1
            kill -KILL -"$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
        fi
    done
    AISHORE_AGENT_PIDS=()
}

# Register cleanup on script exit (append to existing trap)
trap '_cleanup_agents; _aishore_cleanup' EXIT

get_agent_model() {
    case "$1" in
        tech-lead) echo "${AISHORE_MODEL_TECH_LEAD:-$MODEL_OPUS}" ;;
        developer) echo "${AISHORE_MODEL_DEVELOPER:-$MODEL_OPUS}" ;;
        validator) echo "${AISHORE_MODEL_VALIDATOR:-$MODEL_SONNET}" ;;
        *) echo "$MODEL_OPUS" ;;
    esac
}

# Kill an agent and all its children by PID
kill_agent_tree() {
    local pid="$1"
    local signal="${2:-TERM}"

    # First try to kill process group (if process is group leader)
    kill -"$signal" -"$pid" 2>/dev/null && return 0

    # Fallback: kill the process directly
    kill -"$signal" "$pid" 2>/dev/null
}

run_agent() {
    local agent_name="$1"
    local mode="$2"
    local context="$3"
    local extra="$4"

    AISHORE_LAST_OUTPUT=$(create_temp_file)
    AISHORE_AGENT_TIMED_OUT=false
    local start_time=$(date +%s)
    local model=$(get_agent_model "$agent_name")
    local timeout_secs="${AISHORE_AGENT_TIMEOUT:-600}"

    local prompt_file="$AGENTS_DIR/${agent_name}.md"
    [[ ! -f "$prompt_file" ]] && { log_error "Agent not found: $prompt_file"; return 1; }

    local prompt="$(cat "$prompt_file")"
    [[ -n "$mode" ]] && prompt="$prompt

## Mode
$mode"
    [[ -n "$extra" ]] && prompt="$prompt

## Context
$extra"

    log_agent "$agent_name" "Starting (mode: $mode, model: $model, timeout: ${timeout_secs}s)"

    # Run claude in a new session (setsid) so we can kill entire process group on timeout
    # This prevents orphaned child processes
    setsid env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$model" --permission-mode acceptEdits \
        --allowedTools "Bash(git:*),Edit,Write" --output-format text \
        -p "$context
$prompt" > "$AISHORE_LAST_OUTPUT" 2>&1 &

    local agent_pid=$!
    AISHORE_AGENT_PIDS+=("$agent_pid")

    # Monitor with timeout
    local elapsed=0
    local check_interval=5
    while kill -0 "$agent_pid" 2>/dev/null; do
        sleep "$check_interval"
        elapsed=$((elapsed + check_interval))

        if [[ $elapsed -ge $timeout_secs ]]; then
            AISHORE_AGENT_TIMED_OUT=true
            log_warning "Agent $agent_name timed out after ${timeout_secs}s - killing process group"

            # Kill entire process group (setsid makes agent the group leader)
            kill_agent_tree "$agent_pid" TERM
            sleep 2
            # Force kill if still running
            if kill -0 "$agent_pid" 2>/dev/null; then
                kill_agent_tree "$agent_pid" KILL
            fi
            break
        fi
    done

    # Wait for process and get exit code
    wait "$agent_pid" 2>/dev/null
    AISHORE_LAST_EXIT=$?

    # Remove from tracked PIDs
    AISHORE_AGENT_PIDS=("${AISHORE_AGENT_PIDS[@]/$agent_pid}")

    # Display output (was captured to file)
    if [[ -s "$AISHORE_LAST_OUTPUT" ]]; then
        cat "$AISHORE_LAST_OUTPUT"
    fi

    local duration=$(( $(date +%s) - start_time ))
    AISHORE_LAST_DURATION=$duration

    append_log "$LOG_DIR/agent-runs.log" \
        "$(iso_timestamp)|$agent_name|$mode|${duration}s|$model|exit:$AISHORE_LAST_EXIT|timeout:$AISHORE_AGENT_TIMED_OUT"

    log_agent "$agent_name" "Done in ${duration}s (exit: $AISHORE_LAST_EXIT)"
    return "$AISHORE_LAST_EXIT"
}

# ============================================================================
# GATE FUNCTIONS (Using unified pattern)
# ============================================================================

run_groom() {
    log_header "BACKLOG GROOMING"
    run_agent "tech-lead" "groom" "$CTX_GROOM" ""
    run_gate "groom" "GROOM_COMPLETE" "" ""
    local result=$?
    cleanup_agent_output
    return $result
}

run_start() {
    log_header "GATE 1: START"
    save_checkpoint "start" "sprint"

    local extra=""
    [[ "$SKIP_PREFLIGHT" == "true" ]] && extra="Skip pre-flight check."

    run_agent "tech-lead" "start" "$CTX_START" "$extra"

    # Check explicit failures first
    if check_signal "PREFLIGHT_FAIL"; then
        log_error "Pre-flight failed"
        cleanup_agent_output
        return 1
    fi
    if check_signal "BACKLOG_EMPTY"; then
        log_warning "Backlog empty"
        cleanup_agent_output
        return 1
    fi

    run_gate "start" "START_COMPLETE" "" "verify_start_outcome" "$PLAN_DIR/sprint.json"
    local result=$?
    cleanup_agent_output
    return $result
}

run_implement() {
    local item_id="$1" size="$2" attempts="$3"

    log_header "GATE 2: IMPLEMENT"
    save_checkpoint "implement" "$item_id" "$attempts"

    atomic_json_update "$PLAN_DIR/sprint.json" '.item.startedAt = $ts' --arg ts "$(iso_timestamp)" || true

    local extra="Item: $item_id"
    if [[ "$size" == "L" || "$size" == "XL" || "$FULL_CEREMONY" == "true" ]]; then
        extra="$extra
Design mode: Propose approach before implementing. Output <<SIGNAL:DESIGN_PROPOSED>> then wait."
    fi
    [[ $attempts -gt 1 ]] && extra="$extra
Retry attempt $attempts. Check sprint.json rejectionNotes."

    run_agent "developer" "implement" "$CTX_IMPLEMENT" "$extra"

    # Check for design proposal (special case)
    if check_signal "DESIGN_PROPOSED"; then
        log_success "Design proposal submitted"
        return 2
    fi

    run_gate "implement" "IMPL_COMPLETE" "" "verify_implement_outcome"
    local result=$?
    cleanup_agent_output
    return $result
}

run_code_review() {
    local item_id="$1"

    log_header "GATE 3: CODE REVIEW"
    save_checkpoint "review" "$item_id"

    run_agent "tech-lead" "review" "$CTX_REVIEW" "Item: $item_id
Review staged changes (git diff --cached)."

    # Check rejection first
    if check_signal "CODE_NEEDS_WORK"; then
        log_warning "Code review: needs work"
        cleanup_agent_output
        return 1
    fi

    run_gate "review" "CODE_APPROVED" "" "verify_review_outcome" "$PLAN_DIR/sprint.json"
    local result=$?
    cleanup_agent_output
    return $result
}

run_design_review() {
    local item_id="$1"
    local design_file="$2"

    log_subheader "Design Review"

    local design_content=""
    [[ -f "$design_file" ]] && design_content=$(cat "$design_file")

    run_agent "tech-lead" "design-review" "$CTX_REVIEW" "Item: $item_id

## Developer's Proposal
$design_content"

    # Check explicit decisions
    if check_signal "DESIGN_REJECTED"; then
        log_error "Design rejected"
        cleanup_agent_output
        return 2
    fi
    if check_signal "DESIGN_NEEDS_REVISION"; then
        log_warning "Design needs revision"
        cleanup_agent_output
        return 1
    fi
    if check_signal "DESIGN_APPROVED"; then
        log_success "Design approved"
        cleanup_agent_output
        return 0
    fi

    # Fallback: infer from output
    if [[ -s "$AISHORE_LAST_OUTPUT" ]]; then
        if grep -qiE "(approved|lgtm|proceed)" "$AISHORE_LAST_OUTPUT" 2>/dev/null; then
            if ! grep -qiE "(reject|revision|concern)" "$AISHORE_LAST_OUTPUT" 2>/dev/null; then
                log_success "Design approved (inferred)"
                cleanup_agent_output
                return 0
            fi
        fi
    fi

    log_warning "Design review unclear - treating as needs revision"
    cleanup_agent_output
    return 1
}

run_validate() {
    local item_id="$1"

    log_header "GATE 4: VALIDATE"
    save_checkpoint "validate" "$item_id"

    run_agent "validator" "validate" "$CTX_VALIDATE" "Item: $item_id"

    # Check rejection first
    if check_signal "VALIDATION_REJECT"; then
        log_warning "Validation rejected"
        cleanup_agent_output
        return 1
    fi

    # Check pass via signal or outcome
    if check_signal "VALIDATION_PASS"; then
        log_success "Validation passed (signal)"
    elif verify_validate_outcome; then
        log_success "Validation passed (outcome)"
    else
        log_error "Validation failed"
        show_detected_signals
        cleanup_agent_output
        return 1
    fi

    # Mark item complete
    local source_backlog
    source_backlog=$(jq -r '.item.sourceBacklog // empty' "$PLAN_DIR/sprint.json" 2>/dev/null)
    [[ -n "$source_backlog" ]] && mark_item_complete "$item_id" "$source_backlog"

    cleanup_agent_output
    return 0
}

run_close() {
    log_header "GATE 5: CLOSE"
    save_checkpoint "close" "sprint"

    run_agent "tech-lead" "close" "$CTX_CLOSE" ""

    # Check signal or outcome
    if check_signal "SPRINT_CLOSED" || verify_close_outcome "$PLAN_DIR/sprint.json" "$PLAN_DIR/archive/sprints.jsonl"; then
        log_success "Sprint closed"
        clear_checkpoint
        cleanup_agent_output
        return 0
    fi

    # Fallback: if validation passed, sprint is effectively done
    local passed
    passed=$(jq -r '.item.passes // false' "$PLAN_DIR/sprint.json" 2>/dev/null)
    if [[ "$passed" == "true" ]]; then
        log_warning "Close signal missing but item passed - marking closed"
        atomic_json_update "$PLAN_DIR/sprint.json" \
            '.completedAt = $ts | .status = "completed"' --arg ts "$(iso_timestamp)" || true
        clear_checkpoint
        cleanup_agent_output
        return 0
    fi

    log_error "Close failed"
    cleanup_agent_output
    return 1
}

# ============================================================================
# FLOW DETERMINATION
# ============================================================================

determine_flow() {
    local size="$1"
    if [[ "$FULL_CEREMONY" == "true" ]]; then echo "full"
    elif [[ "$QUICK_MODE" == "true" ]]; then echo "quick"
    elif [[ "$FORCE_REVIEW" == "true" ]]; then echo "review"
    elif [[ "$size" == "L" || "$size" == "XL" ]]; then echo "full"
    elif [[ "$size" == "M" ]]; then echo "review"
    else echo "fast"
    fi
}

# ============================================================================
# SPRINT EXECUTION
# ============================================================================

check_ready_buffer() {
    local ready_features=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
    local ready_bugs=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)
    local total=$((ready_features + ready_bugs))

    if [[ $total -lt 2 ]]; then
        log_warning "Ready buffer low ($total items) - triggering Product Owner grooming"

        # Check if product-owner.sh exists
        if [[ -x "$SCRIPT_DIR/product-owner.sh" ]]; then
            log_info "Running Product Owner groom pass..."
            "$SCRIPT_DIR/product-owner.sh" --groom || log_warning "PO grooming had issues"
        fi

        # Then run Tech Lead grooming
        log_info "Running Tech Lead groom pass..."
        run_groom || log_warning "TL grooming had issues"
    fi
}

run_sprint() {
    check_ready_buffer
    run_start || return 1

    local item_id size
    read -r item_id size <<< "$(jq -r '[.item.id, .item.size] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)"

    [[ -z "$item_id" || "$item_id" == "null" ]] && { log_error "No item selected"; return 1; }

    local flow=$(determine_flow "$size")
    log_success "Item: $item_id | Size: $size | Flow: $flow"

    local max_attempts=2 attempts=0 passed=false

    while [[ $attempts -lt $max_attempts && "$passed" != "true" ]]; do
        ((attempts++))
        log_subheader "Attempt $attempts/$max_attempts"

        run_implement "$item_id" "$size" "$attempts"
        local impl_result=$?

        # Handle design mode
        if [[ $impl_result -eq 2 ]]; then
            local design_file="$AISHORE_LAST_OUTPUT"
            if ! run_design_review "$item_id" "$design_file"; then
                rm -f "$design_file" 2>/dev/null
                continue
            fi
            rm -f "$design_file" 2>/dev/null

            # Re-run implementation after design approval
            run_agent "developer" "implement" "$CTX_IMPLEMENT" "Item: $item_id
Design approved. Proceed with implementation."
            if ! check_signal "IMPL_COMPLETE" && ! verify_implement_outcome; then
                cleanup_agent_output
                continue
            fi
            cleanup_agent_output
        elif [[ $impl_result -ne 0 ]]; then
            continue
        fi

        # Code review (if required by flow)
        if [[ "$flow" == "full" || "$flow" == "review" ]]; then
            if ! run_code_review "$item_id"; then
                atomic_json_update "$PLAN_DIR/sprint.json" \
                    '.item.rejectionNotes = "Code review failed" | .item.attempts = $a' \
                    --argjson a "$attempts" || true
                continue
            fi
        fi

        # Validation
        if run_validate "$item_id"; then
            passed=true
        else
            atomic_json_update "$PLAN_DIR/sprint.json" '.item.attempts = $a' --argjson a "$attempts" || true
        fi
    done

    if [[ "$passed" != "true" ]]; then
        log_error "Item failed after $max_attempts attempts"
        local reason source_backlog
        reason=$(jq -r '.item.rejectionNotes // "Max attempts"' "$PLAN_DIR/sprint.json" 2>/dev/null)
        source_backlog=$(jq -r '.item.sourceBacklog // empty' "$PLAN_DIR/sprint.json" 2>/dev/null)
        archive_failed_item "$item_id" "$reason" "$attempts" "$source_backlog"
        atomic_json_update "$PLAN_DIR/sprint.json" '.item.status = "failed" | .item.failedAt = $ts' --arg ts "$(iso_timestamp)" || true
        git reset HEAD 2>/dev/null || true
        return 1
    fi

    run_close
}

# ============================================================================
# BATCH MODE
# ============================================================================

BATCH_RESULTS=()
BATCH_START_TIME=""

record_batch_result() { BATCH_RESULTS+=("$1:$2:$3"); }

show_batch_summary() {
    local total=$(( $(date +%s) - BATCH_START_TIME ))
    local pass=0 fail=0

    log_header "BATCH SUMMARY"
    for r in "${BATCH_RESULTS[@]}"; do
        IFS=':' read -r id status dur <<< "$r"
        if [[ "$status" == "pass" ]]; then
            echo -e "  ${COLOR_GREEN}✓${COLOR_NC} $id (${dur}s)"
            ((pass++))
        else
            echo -e "  ${COLOR_RED}✗${COLOR_NC} $id (${dur}s)"
            ((fail++))
        fi
    done
    echo ""
    echo "Passed: $pass | Failed: $fail | Total: $((total/60))m $((total%60))s"
}

auto_commit() {
    local item_id="$1" desc="$2"
    [[ -z "$(git diff --cached --name-only)" ]] && { log_warning "Nothing to commit"; return 0; }
    git commit -m "feat: $item_id - $desc

Co-Authored-By: Claude <noreply@anthropic.com>"
    log_success "Committed: $item_id"
}

# ============================================================================
# HELP
# ============================================================================

show_help() {
    cat << 'EOF'
aiShore v0.1 - AI Engineering Team Orchestrator

Usage: aishore.sh [options]

Options:
  --quick          Skip code review
  --review         Force code review (even for XS/S)
  --full           Full ceremony (design + review)
  --groom          Backlog grooming only
  --skip-preflight Skip environment check
  --timeout N      Agent timeout in seconds (default: 600)
  --batch [N]      Run N sprints (default: 5)
  --auto-commit    Auto-commit after sprint (can combine with --batch)
  --dry-run        Show what would run without executing agents
  --retry-failed   Resurrect a failed item back to backlog
  -h, --help       Show help

Flow by size:
  XS/S  → Start → Implement → Validate → Close
  M     → Start → Implement → Review → Validate → Close
  L/XL  → Start → Design → Review → Implement → Review → Validate → Close

Environment:
  AISHORE_VALIDATE_CMD     Validation command (default: npm run type-check && npm run lint && npm run test)
  AISHORE_AGENT_TIMEOUT    Agent timeout in seconds (default: 600)
  AISHORE_MODEL_TECH_LEAD  Model for Tech Lead (default: opus)
  AISHORE_MODEL_DEVELOPER  Model for Developer (default: opus)
  AISHORE_MODEL_VALIDATOR  Model for Validator (default: sonnet)

Examples:
  ./aishore.sh                      # Single adaptive sprint
  ./aishore.sh --batch 10           # 10 sprints (prompts for commits)
  ./aishore.sh --batch 5 --auto-commit  # 5 sprints with auto-commit
  ./aishore.sh --groom              # Groom backlog only

  # Python project
  AISHORE_VALIDATE_CMD="pytest && mypy ." ./aishore.sh
EOF
}

# ============================================================================
# DRY RUN
# ============================================================================

run_dry_run() {
    log_subheader "DRY RUN - No agents will execute"

    echo ""
    echo "Configuration:"
    echo "  Timeout: ${AISHORE_AGENT_TIMEOUT}s"
    echo "  Validation: $AISHORE_VALIDATE_CMD"
    echo "  Models: Tech Lead=$MODEL_OPUS, Developer=$MODEL_OPUS, Validator=$MODEL_SONNET"
    echo ""

    # Check ready items
    local ready_count=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
    local bugs_ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)
    local total_ready=$((ready_count + bugs_ready))

    echo "Ready buffer: $total_ready items ($ready_count features, $bugs_ready bugs)"

    if [[ $total_ready -eq 0 ]]; then
        echo -e "${COLOR_YELLOW}⚠ No items ready for sprint - would trigger grooming${COLOR_NC}"
    else
        # Show what would be selected
        echo ""
        echo "Next item candidates (top 3 ready):"
        jq -r '.items[] | select(.readyForSprint == true) | "  - \(.id): \(.title // .description | .[0:60])"' "$PLAN_DIR/backlog.json" 2>/dev/null | head -3
        jq -r '.items[] | select(.readyForSprint == true) | "  - \(.id): \(.title // .description | .[0:60])"' "$PLAN_DIR/bugs.json" 2>/dev/null | head -3
    fi

    echo ""
    echo "Flow would be:"
    if [[ "$QUICK_MODE" == "true" ]]; then
        echo "  START → IMPLEMENT → VALIDATE → CLOSE (quick mode)"
    elif [[ "$FULL_CEREMONY" == "true" ]]; then
        echo "  START → DESIGN → REVIEW → IMPLEMENT → REVIEW → VALIDATE → CLOSE (full ceremony)"
    else
        echo "  START → IMPLEMENT → [REVIEW if M+] → VALIDATE → CLOSE (adaptive)"
    fi

    echo ""
    echo "Git status:"
    if git_is_clean; then
        echo -e "  ${COLOR_GREEN}✓ Working tree clean${COLOR_NC}"
    else
        echo -e "  ${COLOR_YELLOW}⚠ Uncommitted changes present${COLOR_NC}"
    fi

    echo ""
    log_success "Dry run complete - use without --dry-run to execute"
}

# ============================================================================
# RETRY FAILED
# ============================================================================

run_retry_failed() {
    local failed_file="$PLAN_DIR/archive/failed.jsonl"

    if [[ ! -f "$failed_file" || ! -s "$failed_file" ]]; then
        log_warning "No failed items to retry"
        return 1
    fi

    log_subheader "FAILED ITEMS"

    # Parse all entries using jq -s (handles both pretty-printed and single-line JSONL)
    local items_json
    items_json=$(jq -s '.' "$failed_file" 2>/dev/null)
    local count=$(echo "$items_json" | jq 'length')

    if [[ $count -eq 0 ]]; then
        log_warning "No failed items found"
        return 1
    fi

    # List failed items with numbers
    local i=0
    while [[ $i -lt $count ]]; do
        local item_id=$(echo "$items_json" | jq -r ".[$i].itemId")
        local title=$(echo "$items_json" | jq -r ".[$i].title // .[$i].itemId")
        local reason=$(echo "$items_json" | jq -r ".[$i].reason // \"unknown\"")
        local failed_at=$(echo "$items_json" | jq -r ".[$i].failedAt | split(\"T\")[0]")
        echo "  $((i+1))) [$failed_at] $item_id: ${title:0:50} ($reason)"
        ((i++)) || true  # Prevent set -e exit when i=0
    done

    echo ""
    read -p "Enter number to retry (or 'q' to quit): " choice

    [[ "$choice" == "q" || -z "$choice" ]] && { echo "Cancelled."; return 0; }

    if ! [[ "$choice" =~ ^[0-9]+$ ]] || [[ $choice -lt 1 || $choice -gt $count ]]; then
        log_error "Invalid choice"
        return 1
    fi

    # Get the selected item (0-indexed)
    local idx=$((choice - 1))
    local item_id=$(echo "$items_json" | jq -r ".[$idx].itemId")
    local source_backlog=$(echo "$items_json" | jq -r ".[$idx].sourceBacklog // \"backlog.json\"")

    # Determine target backlog
    [[ -z "$source_backlog" || "$source_backlog" == "null" ]] && source_backlog="backlog.json"
    local target_file="$PLAN_DIR/$source_backlog"

    if [[ ! -f "$target_file" ]]; then
        log_error "Target backlog not found: $target_file"
        return 1
    fi

    log_info "Restoring $item_id to $source_backlog..."

    # Check if item already exists in backlog
    local exists=$(jq --arg id "$item_id" '.items[] | select(.id == $id) | .id' "$target_file" 2>/dev/null)
    if [[ -n "$exists" ]]; then
        # Mark as ready for sprint again
        atomic_json_update "$target_file" \
            '(.items[] | select(.id == $id)) |= . + {readyForSprint: true, status: "todo", retryNote: "Retried from failed.jsonl"}' \
            --arg id "$item_id"
        log_success "Item $item_id re-enabled in $source_backlog"
    else
        log_warning "Item $item_id not found in $source_backlog - may have been removed"
        echo "Would you like to add it back from the failed record? (limited info)"
        read -p "[y/N] " confirm
        if [[ "$confirm" == [yY] ]]; then
            local title=$(echo "$items_json" | jq -r ".[$idx].title // .[$idx].itemId")
            atomic_json_update "$target_file" \
                '.items += [{id: $id, title: $title, status: "todo", readyForSprint: true, retryNote: "Restored from failed.jsonl"}]' \
                --arg id "$item_id" --arg title "$title"
            log_success "Item $item_id added to $source_backlog"
        fi
    fi

    # Remove from failed.jsonl (handles both pretty-printed and single-line JSONL)
    local tmp="${failed_file}.tmp.$$"
    if jq -s --arg id "$item_id" '[.[] | select(.itemId != $id)] | .[]' "$failed_file" > "$tmp" 2>/dev/null; then
        mv "$tmp" "$failed_file"
        log_success "Item $item_id removed from failed.jsonl"
    else
        rm -f "$tmp" 2>/dev/null
        log_warning "Could not update failed.jsonl (item may still be listed)"
    fi

    echo ""
    echo "Item restored. Run a sprint to retry: ./aishore/bin/aishore.sh"
}

# ============================================================================
# MAIN
# ============================================================================

main() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --quick) QUICK_MODE=true; shift ;;
            --review) FORCE_REVIEW=true; shift ;;
            --full) FULL_CEREMONY=true; shift ;;
            --groom) GROOM_ONLY=true; shift ;;
            --skip-preflight) SKIP_PREFLIGHT=true; shift ;;
            --timeout)
                [[ -n "$2" && "$2" =~ ^[0-9]+$ ]] || { log_error "--timeout requires number"; exit 1; }
                AISHORE_AGENT_TIMEOUT="$2"; shift 2 ;;
            --batch)
                BATCH_MODE=true
                [[ -n "$2" && "$2" =~ ^[0-9]+$ ]] && { BATCH_COUNT="$2"; shift; }
                shift ;;
            --auto-commit) AUTO_COMMIT=true; shift ;;
            --dry-run) DRY_RUN=true; shift ;;
            --retry-failed) RETRY_FAILED=true; shift ;;
            -h|--help) show_help; exit 0 ;;
            *) log_error "Unknown: $1"; show_help; exit 1 ;;
        esac
    done

    check_aishore_deps || exit 1
    [[ ! -f "$PLAN_DIR/backlog.json" ]] && { log_error "backlog.json not found"; exit 1; }

    # Validate JSON files before proceeding
    if ! validate_plan_files "$PLAN_DIR"; then
        log_error "Fix JSON errors before running sprint"
        exit 1
    fi

    cd "$PROJECT_ROOT"

    # Handle checkpoint
    if check_checkpoint; then
        if [[ "$BATCH_MODE" == "true" ]]; then
            clear_checkpoint
        else
            read -p "Clear checkpoint? [y/N] " c
            [[ $c == [yY] ]] && clear_checkpoint
        fi
    fi

    log_header "aiShore v0.1"
    echo "Project: $PROJECT_ROOT"
    echo "Validation: $AISHORE_VALIDATE_CMD"
    echo ""

    # Groom mode
    if [[ "$GROOM_ONLY" == "true" ]]; then
        run_groom && log_success "Grooming complete" || { log_error "Grooming failed"; exit 1; }
        exit 0
    fi

    # Retry failed mode
    if [[ "$RETRY_FAILED" == "true" ]]; then
        run_retry_failed
        exit 0
    fi

    # Show mode
    if [[ "$DRY_RUN" == "true" ]]; then
        echo -e "Mode: ${COLOR_YELLOW}DRY RUN${COLOR_NC}"
    elif [[ "$BATCH_MODE" == "true" ]]; then
        echo "Mode: BATCH ($BATCH_COUNT sprints, auto-commit: $AUTO_COMMIT)"
    elif [[ "$QUICK_MODE" == "true" ]]; then
        echo "Mode: QUICK"
    elif [[ "$FULL_CEREMONY" == "true" ]]; then
        echo "Mode: FULL"
    else
        echo "Mode: ADAPTIVE"
    fi
    echo ""

    # Dry run: show what would happen and exit
    if [[ "$DRY_RUN" == "true" ]]; then
        run_dry_run
        exit 0
    fi

    # Batch mode
    if [[ "$BATCH_MODE" == "true" ]]; then
        BATCH_START_TIME=$(date +%s)
        local num=0 consecutive_fails=0

        while [[ $num -lt $BATCH_COUNT ]]; do
            ((num++))
            log_header "BATCH $num/$BATCH_COUNT"
            local start=$(date +%s) item_id="" desc=""

            if run_sprint; then
                local dur=$(( $(date +%s) - start ))
                read -r item_id desc <<< "$(jq -r '[.item.id, .item.description // .item.id] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)"
                [[ -z "$item_id" ]] && item_id="unknown"

                if [[ "$AUTO_COMMIT" == "true" ]]; then
                    auto_commit "$item_id" "$desc"
                else
                    echo ""; git status --short; echo ""
                    read -p "Commit $item_id? [y/N] " c
                    [[ $c == [yY] ]] && auto_commit "$item_id" "$desc"
                fi

                record_batch_result "$item_id" "pass" "$dur"
                consecutive_fails=0
            else
                local dur=$(( $(date +%s) - start ))
                item_id=$(jq -r '.item.id // "unknown"' "$PLAN_DIR/sprint.json" 2>/dev/null)
                git reset HEAD 2>/dev/null || true
                record_batch_result "$item_id" "fail" "$dur"
                ((consecutive_fails++))

                [[ "$item_id" == "unknown" || "$item_id" == "null" ]] && { log_warning "Backlog empty"; break; }
                [[ $consecutive_fails -ge 3 ]] && { log_error "3 consecutive failures"; break; }
            fi

            clear_checkpoint
            reset_sprint_state
        done

        show_batch_summary
        exit 0
    fi

    # Single sprint mode
    if run_sprint; then
        log_header "SPRINT COMPLETE"
        local item_id desc
        read -r item_id desc <<< "$(jq -r '[.item.id, .item.description // .item.id] | @tsv' "$PLAN_DIR/sprint.json" 2>/dev/null)"
        [[ -z "$item_id" ]] && item_id="item"

        echo ""; git status --short; git diff --cached --stat 2>/dev/null; echo ""

        if [[ "$AUTO_COMMIT" == "true" ]]; then
            auto_commit "$item_id" "$desc"
        else
            read -p "Commit? [y/N] " c
            [[ $c == [yY] ]] && auto_commit "$item_id" "$desc"
        fi
    else
        log_error "Sprint failed"
        exit 1
    fi
}

main "$@"
