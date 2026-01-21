#!/bin/bash
# aishore/lib/common.sh - Shared utilities for aishore scripts (v0.4)
#
# Streamlined library with:
#   - Strict signal detection (single format, clear feedback)
#   - Configurable validation (language-agnostic)
#   - Unified gate runner pattern
#   - Automatic temp file cleanup via trap
#
# Source this file in your script:
#   source "$(dirname "${BASH_SOURCE[0]}")/../lib/common.sh"

# ============================================================================
# COLORS
# ============================================================================
export COLOR_RED='\033[0;31m'
export COLOR_GREEN='\033[0;32m'
export COLOR_YELLOW='\033[1;33m'
export COLOR_BLUE='\033[0;34m'
export COLOR_CYAN='\033[0;36m'
export COLOR_MAGENTA='\033[0;35m'
export COLOR_NC='\033[0m'

# ============================================================================
# LOGGING
# ============================================================================

log_header() {
    local color="${2:-$COLOR_BLUE}"
    echo ""
    echo -e "${color}════════════════════════════════════════${COLOR_NC}"
    echo -e "${color}  $1${COLOR_NC}"
    echo -e "${color}════════════════════════════════════════${COLOR_NC}"
}

log_subheader() {
    echo ""
    echo -e "${COLOR_CYAN}─── $1 ───${COLOR_NC}"
}

log_agent() {
    echo -e "${COLOR_MAGENTA}[$1]${COLOR_NC} $2"
}

log_success() {
    echo -e "${COLOR_GREEN}✓ $1${COLOR_NC}"
}

log_warning() {
    echo -e "${COLOR_YELLOW}⚠ $1${COLOR_NC}"
}

log_error() {
    echo -e "${COLOR_RED}✗ $1${COLOR_NC}"
}

log_info() {
    echo -e "${COLOR_CYAN}$1${COLOR_NC}"
}

# ============================================================================
# CONFIGURATION
# ============================================================================

# Models - update when new versions release
export MODEL_OPUS="${AISHORE_MODEL_OPUS:-claude-opus-4-5-20251101}"
export MODEL_SONNET="${AISHORE_MODEL_SONNET:-claude-sonnet-4-20250514}"

# Timeout for agent execution (default 10 minutes)
export AISHORE_AGENT_TIMEOUT="${AISHORE_AGENT_TIMEOUT:-600}"

# Validation command - CONFIGURE THIS FOR YOUR LANGUAGE
# Examples:
#   Node.js: "npm run type-check && npm run lint && npm run test"
#   Python:  "pytest && mypy . && ruff check ."
#   Go:      "go test ./... && go vet ./..."
#   Rust:    "cargo test && cargo clippy"
export AISHORE_VALIDATE_CMD="${AISHORE_VALIDATE_CMD:-npm run type-check && npm run lint && npm run test}"

# Test timeout (for long-running test suites)
export AISHORE_TEST_TIMEOUT="${AISHORE_TEST_TIMEOUT:-120}"

# ============================================================================
# GLOBAL STATE
# ============================================================================

declare -g AISHORE_LAST_OUTPUT=""
declare -g AISHORE_LAST_EXIT=0
declare -g AISHORE_LAST_DURATION=0
declare -g AISHORE_AGENT_TIMED_OUT=false
declare -g AISHORE_TEMP_FILES=()

# ============================================================================
# TEMP FILE MANAGEMENT (auto-cleanup via trap)
# ============================================================================

_aishore_cleanup() {
    for f in "${AISHORE_TEMP_FILES[@]}"; do
        [[ -f "$f" ]] && rm -f "$f" 2>/dev/null
    done
    AISHORE_TEMP_FILES=()
}

# Register cleanup on exit
trap _aishore_cleanup EXIT

# Create a tracked temp file
create_temp_file() {
    local tmp
    tmp=$(mktemp)
    AISHORE_TEMP_FILES+=("$tmp")
    echo "$tmp"
}

cleanup_agent_output() {
    if [[ -n "$AISHORE_LAST_OUTPUT" && -f "$AISHORE_LAST_OUTPUT" ]]; then
        rm -f "$AISHORE_LAST_OUTPUT" 2>/dev/null || true
    fi
    AISHORE_LAST_OUTPUT=""
}

# ============================================================================
# SIGNAL DETECTION (Simplified & Strict)
# ============================================================================
# Canonical format: <<SIGNAL:NAME>>
# We're strict by default but provide clear feedback when signals are malformed.

check_signal() {
    local signal_name="$1"
    local output_file="${2:-$AISHORE_LAST_OUTPUT}"

    if [[ ! -s "$output_file" ]]; then
        return 1
    fi

    # Strict pattern: <<SIGNAL:NAME>> with optional whitespace
    local pattern="<<[[:space:]]*SIGNAL[[:space:]]*:[[:space:]]*${signal_name}[[:space:]]*>>"

    # Primary check: exact match
    if grep -qE "$pattern" "$output_file" 2>/dev/null; then
        return 0
    fi

    # Secondary: strip markdown backticks (agents sometimes wrap in code blocks)
    if sed 's/`//g' "$output_file" 2>/dev/null | grep -qE "$pattern"; then
        log_warning "Signal found inside markdown - agents should emit signals outside code blocks"
        return 0
    fi

    return 1
}

# Check for any of multiple signals, returns which one matched
# Usage: check_any_signal "SIG1" "SIG2" "SIG3"
# Sets: AISHORE_MATCHED_SIGNAL
check_any_signal() {
    AISHORE_MATCHED_SIGNAL=""
    for sig in "$@"; do
        if check_signal "$sig"; then
            AISHORE_MATCHED_SIGNAL="$sig"
            return 0
        fi
    done
    return 1
}

# Show what signals exist in output (for debugging)
show_detected_signals() {
    local output_file="${1:-$AISHORE_LAST_OUTPUT}"

    if [[ ! -s "$output_file" ]]; then
        log_warning "No output to analyze"
        return 1
    fi

    echo ""
    echo "Signal analysis:"
    echo "────────────────"

    # Find valid signals
    local signals
    signals=$(grep -oE "<<[[:space:]]*SIGNAL[[:space:]]*:[[:space:]]*[A-Z_]+[[:space:]]*>>" "$output_file" 2>/dev/null | sort -u)

    if [[ -n "$signals" ]]; then
        echo "Found signals:"
        echo "$signals" | while read -r s; do echo "  ✓ $s"; done
    else
        echo "No valid signals found"

        # Look for malformed attempts
        local malformed
        malformed=$(grep -oiE "SIGNAL[[:space:]]*:[[:space:]]*[A-Za-z_]+" "$output_file" 2>/dev/null | head -3)
        if [[ -n "$malformed" ]]; then
            echo ""
            echo "Possible malformed signals:"
            echo "$malformed" | while read -r m; do echo "  ⚠ $m (missing << >> brackets?)"; done
        fi

        echo ""
        echo "Expected format: <<SIGNAL:NAME>>"
    fi

    echo "────────────────"
}

# ============================================================================
# DEPENDENCY CHECKING
# ============================================================================

require_command() {
    local cmd="$1"
    local hint="${2:-}"

    if ! command -v "$cmd" &> /dev/null; then
        log_error "Required: $cmd"
        [[ -n "$hint" ]] && echo "  Install: $hint"
        return 1
    fi
    return 0
}

check_aishore_deps() {
    local missing=0
    require_command "jq" "brew install jq / apt install jq" || ((missing++))
    require_command "claude" "https://docs.anthropic.com/claude-code" || ((missing++))
    require_command "git" "brew install git / apt install git" || ((missing++))

    [[ $missing -gt 0 ]] && return 1
    return 0
}

# ============================================================================
# OUTCOME VERIFICATION (Language-Agnostic)
# ============================================================================

verify_start_outcome() {
    local sprint_file="${1:-$PLAN_DIR/sprint.json}"
    [[ ! -f "$sprint_file" ]] && return 1

    local item_id
    item_id=$(jq -r '.item.id // empty' "$sprint_file" 2>/dev/null)

    if [[ -n "$item_id" && "$item_id" != "null" ]]; then
        log_info "Outcome: item $item_id selected"
        return 0
    fi
    return 1
}

verify_implement_outcome() {
    # Check for any git changes (staged, unstaged, or new files)
    if [[ -n "$(git diff --cached --name-only 2>/dev/null)" ]]; then
        log_info "Outcome: staged changes detected"
        return 0
    fi
    if [[ -n "$(git diff --name-only 2>/dev/null)" ]]; then
        log_info "Outcome: unstaged changes detected"
        return 0
    fi
    if [[ -n "$(git ls-files --others --exclude-standard 2>/dev/null | head -1)" ]]; then
        log_info "Outcome: new files detected"
        return 0
    fi
    return 1
}

verify_review_outcome() {
    local sprint_file="${1:-$PLAN_DIR/sprint.json}"

    # Check sprint.json for review status
    if [[ -f "$sprint_file" ]]; then
        local status
        status=$(jq -r '.item.reviewStatus // .item.codeReviewPassed // empty' "$sprint_file" 2>/dev/null)
        if [[ "$status" == "approved" || "$status" == "true" ]]; then
            log_info "Outcome: review approved in sprint.json"
            return 0
        fi
    fi

    # Fallback: check output for approval language (no rejection language)
    if [[ -s "$AISHORE_LAST_OUTPUT" ]]; then
        if grep -qiE "(approved|lgtm|looks good)" "$AISHORE_LAST_OUTPUT" 2>/dev/null; then
            if ! grep -qiE "(reject|fail|needs.work|concern)" "$AISHORE_LAST_OUTPUT" 2>/dev/null; then
                log_info "Outcome: approval inferred from output"
                return 0
            fi
        fi
    fi
    return 1
}

# CONFIGURABLE validation - uses AISHORE_VALIDATE_CMD
verify_validate_outcome() {
    log_info "Running: $AISHORE_VALIDATE_CMD"

    if run_with_timeout "$AISHORE_TEST_TIMEOUT" bash -c "$AISHORE_VALIDATE_CMD" > /dev/null 2>&1; then
        log_info "Outcome: validation passed"
        return 0
    fi

    log_warning "Outcome: validation failed"
    return 1
}

verify_close_outcome() {
    local sprint_file="${1:-$PLAN_DIR/sprint.json}"
    local archive_file="${2:-$PLAN_DIR/archive/sprints.jsonl}"

    [[ ! -f "$sprint_file" ]] && return 1

    # Check completedAt or status
    local completed
    completed=$(jq -r '.completedAt // empty' "$sprint_file" 2>/dev/null)
    [[ -n "$completed" ]] && { log_info "Outcome: completedAt set"; return 0; }

    local status
    status=$(jq -r '.status // empty' "$sprint_file" 2>/dev/null)
    [[ "$status" == "completed" || "$status" == "done" ]] && { log_info "Outcome: status=$status"; return 0; }

    # Check if archive was recently updated
    if [[ -f "$archive_file" ]]; then
        local age=$(( $(date +%s) - $(stat -c %Y "$archive_file" 2>/dev/null || echo 0) ))
        [[ $age -lt 300 ]] && { log_info "Outcome: archive recently updated"; return 0; }
    fi

    return 1
}

# ============================================================================
# UNIFIED GATE RUNNER
# ============================================================================
# Eliminates duplication across gates with a single pattern:
#   1. Run agent
#   2. Check failure signals
#   3. Check success signal OR verify outcome
#   4. Handle timeout gracefully

run_gate() {
    local gate_name="$1"
    local success_signal="$2"
    local fail_signals="$3"        # Comma-separated, e.g., "FAIL1,FAIL2"
    local outcome_checker="$4"     # Function name to verify outcome
    shift 4
    # Remaining args passed to outcome_checker

    # Check failure signals first
    if [[ -n "$fail_signals" ]]; then
        IFS=',' read -ra fail_arr <<< "$fail_signals"
        for fsig in "${fail_arr[@]}"; do
            if check_signal "$fsig"; then
                log_warning "Gate $gate_name: $fsig detected"
                return 1
            fi
        done
    fi

    # Check success: signal OR outcome
    if check_signal "$success_signal"; then
        log_success "Gate $gate_name: $success_signal"
        return 0
    fi

    # Fallback to outcome verification
    if [[ -n "$outcome_checker" ]] && $outcome_checker "$@"; then
        log_success "Gate $gate_name: outcome verified"
        return 0
    fi

    # Handle timeout - maybe work was done
    if [[ "$AISHORE_AGENT_TIMED_OUT" == "true" ]]; then
        log_warning "Gate $gate_name: agent timed out, checking outcome..."
        if [[ -n "$outcome_checker" ]] && $outcome_checker "$@"; then
            log_success "Gate $gate_name: completed despite timeout"
            return 0
        fi
    fi

    log_error "Gate $gate_name: failed (no signal, no outcome)"
    show_detected_signals
    return 1
}

# ============================================================================
# TIMEOUT WRAPPER
# ============================================================================

run_with_timeout() {
    local timeout_secs="$1"
    shift

    if command -v timeout &> /dev/null; then
        timeout --signal=TERM --kill-after=30 "$timeout_secs" "$@"
        return $?
    fi

    # Fallback without timeout
    log_warning "timeout command not available"
    "$@"
}

# ============================================================================
# FILE & JSON UTILITIES
# ============================================================================

append_log() {
    local file="$1"
    local msg="$2"
    mkdir -p "$(dirname "$file")" 2>/dev/null || true
    echo "$msg" >> "$file"
}

iso_timestamp() {
    date -Iseconds
}

json_get() {
    local file="$1"
    local path="$2"
    local default="${3:-}"

    if [[ -f "$file" ]]; then
        local val
        val=$(jq -r "$path // empty" "$file" 2>/dev/null)
        [[ -n "$val" ]] && { echo "$val"; return 0; }
    fi
    echo "$default"
}

json_count() {
    local file="$1"
    local path="${2:-.}"
    [[ -f "$file" ]] && jq -r "[$path] | length" "$file" 2>/dev/null || echo "0"
}

# ============================================================================
# GIT UTILITIES
# ============================================================================

git_short_hash() {
    git rev-parse --short HEAD 2>/dev/null || echo "unknown"
}

git_is_clean() {
    [[ -z "$(git status --porcelain 2>/dev/null)" ]]
}

git_current_branch() {
    git branch --show-current 2>/dev/null || echo "unknown"
}

git_has_staged_changes() {
    [[ -n "$(git diff --cached --name-only 2>/dev/null)" ]]
}

git_staged_files() {
    git diff --cached --name-only 2>/dev/null
}

# ============================================================================
# LOG ROTATION
# ============================================================================

rotate_log() {
    local log_file="$1"
    local max_lines="${2:-1000}"

    if [[ -f "$log_file" ]]; then
        local current_lines
        current_lines=$(wc -l < "$log_file" 2>/dev/null | tr -d ' ')
        if [[ $current_lines -gt $max_lines ]]; then
            local keep_lines=$((max_lines * 80 / 100))  # Keep 80% after rotation
            tail -n "$keep_lines" "$log_file" > "${log_file}.tmp" && mv "${log_file}.tmp" "$log_file"
            log_info "Rotated $log_file: $current_lines -> $keep_lines lines"
        fi
    fi
}

# ============================================================================
# JSON VALIDATION
# ============================================================================

validate_json_file() {
    local file="$1"
    local description="${2:-JSON file}"

    if [[ ! -f "$file" ]]; then
        log_warning "$description not found: $file"
        return 1
    fi

    if ! jq empty "$file" 2>/dev/null; then
        log_error "$description is invalid JSON: $file"
        return 1
    fi

    return 0
}

validate_plan_files() {
    local plan_dir="$1"
    local errors=0

    validate_json_file "$plan_dir/backlog.json" "Backlog" || ((errors++))
    validate_json_file "$plan_dir/bugs.json" "Bugs" || ((errors++))

    # Optional files - warn but don't fail
    [[ -f "$plan_dir/icebox.json" ]] && { validate_json_file "$plan_dir/icebox.json" "Icebox" || true; }
    [[ -f "$plan_dir/sprint.json" ]] && { validate_json_file "$plan_dir/sprint.json" "Sprint" || true; }

    [[ $errors -gt 0 ]] && return 1
    return 0
}

# ============================================================================
# CLAUDE AGENT RUNNER
# ============================================================================
# Unified wrapper for running Claude CLI agents with timeout, logging, and
# state management. Used by architect.sh, product-owner.sh, and can be used
# by aishore.sh gates.
#
# Uses process groups (setsid) to ensure all child processes are killed on
# timeout, preventing orphaned claude processes.

# Track agent PIDs for cleanup on script exit (shared state)
declare -g AISHORE_COMMON_AGENT_PIDS=()

# Kill an agent and all its children by PID
_kill_agent_tree() {
    local pid="$1"
    local signal="${2:-TERM}"

    # First try to kill process group (if process is group leader from setsid)
    kill -"$signal" -"$pid" 2>/dev/null && return 0

    # Fallback: kill the process directly
    kill -"$signal" "$pid" 2>/dev/null
}

# Cleanup function for orphaned agents - register this with trap in your script
cleanup_orphaned_agents() {
    for pid in "${AISHORE_COMMON_AGENT_PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            log_warning "Killing orphaned agent process $pid"
            _kill_agent_tree "$pid" TERM
            sleep 1
            _kill_agent_tree "$pid" KILL
        fi
    done
    AISHORE_COMMON_AGENT_PIDS=()
}

run_claude_agent() {
    local agent_name="$1"
    local model="$2"
    local allowed_tools="$3"
    local prompt="$4"
    local context_files="$5"
    local timeout_secs="${6:-$AISHORE_AGENT_TIMEOUT}"

    # Reset state
    AISHORE_LAST_OUTPUT=""
    AISHORE_LAST_EXIT=0
    AISHORE_LAST_DURATION=0
    AISHORE_AGENT_TIMED_OUT=false

    # Create output file
    local output_file
    output_file=$(create_temp_file)
    AISHORE_LAST_OUTPUT="$output_file"

    # Build claude command
    local cmd="claude --model $model --allowedTools '$allowed_tools' --print"

    # Add context files if provided (quote to handle paths with spaces)
    if [[ -n "$context_files" ]]; then
        for ctx in $context_files; do
            cmd="$cmd \"$ctx\""
        done
    fi

    log_agent "$agent_name" "Starting (model: $model, timeout: ${timeout_secs}s)"

    local start_time
    start_time=$(date +%s)

    # Run in a new session (setsid) so we can kill entire process group on timeout
    # This prevents orphaned child processes
    setsid bash -c "$cmd" <<< "$prompt" > "$output_file" 2>&1 &

    local agent_pid=$!
    AISHORE_COMMON_AGENT_PIDS+=("$agent_pid")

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
            _kill_agent_tree "$agent_pid" TERM
            sleep 2
            # Force kill if still running
            if kill -0 "$agent_pid" 2>/dev/null; then
                _kill_agent_tree "$agent_pid" KILL
            fi
            break
        fi
    done

    # Wait for process and get exit code
    wait "$agent_pid" 2>/dev/null
    AISHORE_LAST_EXIT=$?

    # Remove from tracked PIDs
    AISHORE_COMMON_AGENT_PIDS=("${AISHORE_COMMON_AGENT_PIDS[@]/$agent_pid}")

    local end_time
    end_time=$(date +%s)
    AISHORE_LAST_DURATION=$((end_time - start_time))

    log_agent "$agent_name" "Completed in ${AISHORE_LAST_DURATION}s (exit: $AISHORE_LAST_EXIT)"

    # Log to agent-runs.log for metrics
    local log_dir="${PLAN_DIR:-.}/.logs"
    mkdir -p "$log_dir" 2>/dev/null || true
    append_log "$log_dir/agent-runs.log" \
        "$(iso_timestamp)|$agent_name|run|${AISHORE_LAST_DURATION}s|$model|exit:$AISHORE_LAST_EXIT|timeout:$AISHORE_AGENT_TIMED_OUT"

    # Rotate log if needed
    rotate_log "$log_dir/agent-runs.log" 1000

    return $AISHORE_LAST_EXIT
}
