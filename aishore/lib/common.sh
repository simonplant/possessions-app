#!/bin/bash
# aishore/lib/common.sh - Shared utilities for aishore scripts
#
# Source this file in your script:
#   source "$(dirname "${BASH_SOURCE[0]}")/../lib/common.sh"
#
# Or with explicit path:
#   AISHORE_ROOT="$(dirname "$(dirname "${BASH_SOURCE[0]}")")"
#   source "$AISHORE_ROOT/lib/common.sh"

# ============================================================================
# COLORS
# ============================================================================
export COLOR_RED='\033[0;31m'
export COLOR_GREEN='\033[0;32m'
export COLOR_YELLOW='\033[1;33m'
export COLOR_BLUE='\033[0;34m'
export COLOR_CYAN='\033[0;36m'
export COLOR_MAGENTA='\033[0;35m'
export COLOR_NC='\033[0m' # No Color

# ============================================================================
# LOGGING
# ============================================================================

# Standard log header
log_header() {
    local color="${2:-$COLOR_BLUE}"
    echo ""
    echo -e "${color}========================================${COLOR_NC}"
    echo -e "${color}$1${COLOR_NC}"
    echo -e "${color}========================================${COLOR_NC}"
    echo ""
}

# Subheader for sections
log_subheader() {
    echo ""
    echo -e "${COLOR_CYAN}--- $1 ---${COLOR_NC}"
    echo ""
}

# Agent-prefixed log
log_agent() {
    local agent_name="$1"
    local message="$2"
    echo -e "${COLOR_MAGENTA}[${agent_name}]${COLOR_NC} ${message}"
}

# Success message with checkmark
log_success() {
    echo -e "${COLOR_GREEN}✓ $1${COLOR_NC}"
}

# Warning message with warning symbol
log_warning() {
    echo -e "${COLOR_YELLOW}⚠ $1${COLOR_NC}"
}

# Error message with X
log_error() {
    echo -e "${COLOR_RED}✗ $1${COLOR_NC}"
}

# Info message (no symbol)
log_info() {
    echo -e "${COLOR_CYAN}$1${COLOR_NC}"
}

# ============================================================================
# SIGNAL DETECTION
# ============================================================================

# Global variable for agent output (set by run_agent or manually)
declare -g AISHORE_LAST_OUTPUT=""

# Set the output file for signal detection
set_output_file() {
    AISHORE_LAST_OUTPUT="$1"
}

# Check for a signal in the last agent output
# Usage: check_signal "SIGNAL_NAME"
# Returns: 0 if found, 1 if not found
#
# Supports multiple signal formats:
#   <<SIGNAL:NAME>>           - Primary format (recommended)
#   << SIGNAL : NAME >>       - With whitespace
#   <<SIGNAL:NAME>> in markdown - Inside code blocks (stripped)
check_signal() {
    local signal_name="$1"
    local output_file="${2:-$AISHORE_LAST_OUTPUT}"

    # Check if file exists and has content
    if [[ ! -s "$output_file" ]]; then
        log_warning "Signal check: Output file empty or missing"
        return 1
    fi

    # Pattern allows whitespace around SIGNAL and the name
    local pattern="<<[[:space:]]*SIGNAL[[:space:]]*:[[:space:]]*${signal_name}[[:space:]]*>>"

    # Method 1: Check raw output (signal outside code blocks)
    if grep -qE "$pattern" "$output_file" 2>/dev/null; then
        return 0
    fi

    # Method 2: Strip markdown formatting and check again
    # Removes: backticks, code fence markers, common markdown
    local clean_output
    clean_output=$(sed -e 's/`//g' \
                       -e 's/```[a-zA-Z]*//g' \
                       -e 's/```//g' \
                       -e 's/\*\*//g' \
                       -e 's/\*//g' \
                       "$output_file" 2>/dev/null)

    if grep -qE "$pattern" <<< "$clean_output" 2>/dev/null; then
        return 0
    fi

    # Method 3: Check for signal on its own line (more lenient)
    # Some agents put extra text on the same line
    if grep -qE "^[[:space:]]*${pattern}[[:space:]]*$" "$output_file" 2>/dev/null; then
        return 0
    fi

    # Method 4: Case-insensitive check as last resort
    if grep -qiE "$pattern" "$output_file" 2>/dev/null; then
        log_warning "Signal found with case mismatch - accepting but agents should use uppercase"
        return 0
    fi

    return 1
}

# Check for any of multiple signals
# Usage: check_any_signal "SIGNAL1" "SIGNAL2" "SIGNAL3"
# Returns: 0 if any found, 1 if none found
# Sets: AISHORE_MATCHED_SIGNAL to the first matched signal name
check_any_signal() {
    local output_file="$AISHORE_LAST_OUTPUT"
    AISHORE_MATCHED_SIGNAL=""

    for signal_name in "$@"; do
        if check_signal "$signal_name" "$output_file"; then
            AISHORE_MATCHED_SIGNAL="$signal_name"
            return 0
        fi
    done
    return 1
}

# Show what signals were found in output (for debugging)
show_detected_signals() {
    local output_file="${1:-$AISHORE_LAST_OUTPUT}"

    if [[ ! -s "$output_file" ]]; then
        log_warning "No output file to analyze"
        return 1
    fi

    # Find all signal-like patterns
    local signals
    signals=$(grep -oE "<<[[:space:]]*SIGNAL[[:space:]]*:[[:space:]]*[A-Z_]+[[:space:]]*>>" "$output_file" 2>/dev/null | sort -u)

    if [[ -n "$signals" ]]; then
        echo "Signals detected in output:"
        echo "$signals" | while read -r sig; do
            echo "  - $sig"
        done
        return 0
    fi

    # Check for malformed signals
    local malformed
    malformed=$(grep -oiE "(SIGNAL[[:space:]]*:[[:space:]]*[A-Z_]+|<<[^>]*SIGNAL[^>]*>>)" "$output_file" 2>/dev/null | head -5)

    if [[ -n "$malformed" ]]; then
        log_warning "Possible malformed signals found:"
        echo "$malformed" | while read -r sig; do
            echo "  - $sig"
        done
        return 1
    fi

    log_warning "No signals found in output"

    # Show last few lines for context
    echo ""
    echo "Last 10 lines of output:"
    echo "------------------------"
    tail -10 "$output_file" 2>/dev/null
    echo "------------------------"

    return 1
}

# ============================================================================
# DEPENDENCY CHECKING
# ============================================================================

# Check if a command exists
require_command() {
    local cmd="$1"
    local install_hint="${2:-}"

    if ! command -v "$cmd" &> /dev/null; then
        log_error "Required command not found: $cmd"
        if [[ -n "$install_hint" ]]; then
            echo "  Install with: $install_hint"
        fi
        return 1
    fi
    return 0
}

# Check all standard aishore dependencies
check_aishore_deps() {
    local missing=0

    require_command "jq" "brew install jq / apt install jq" || ((missing++))
    require_command "claude" "See: https://docs.anthropic.com/claude-code" || ((missing++))
    require_command "git" "brew install git / apt install git" || ((missing++))

    if [[ $missing -gt 0 ]]; then
        log_error "Missing $missing required dependencies"
        return 1
    fi
    return 0
}

# ============================================================================
# CLAUDE EXECUTION
# ============================================================================

# Models - update when new versions release
# Check: https://docs.anthropic.com/en/docs/about-claude/models
# Last reviewed: 2026-01-19
export MODEL_OPUS="claude-opus-4-5-20251101"
export MODEL_SONNET="claude-sonnet-4-20250514"

# Run claude and capture output for signal detection
# Usage: run_claude_agent <agent_name> <model> <allowed_tools> <prompt> <context_files>
#
# Sets: AISHORE_LAST_OUTPUT to temp file with output
# Sets: AISHORE_LAST_EXIT to claude exit code
# Sets: AISHORE_LAST_DURATION to execution time in seconds
run_claude_agent() {
    local agent_name="$1"
    local model="$2"
    local allowed_tools="$3"
    local prompt="$4"
    local context_files="$5"

    AISHORE_LAST_OUTPUT=$(mktemp)
    local start_time=$(date +%s)

    log_agent "$agent_name" "Starting (model: $model)"

    # Run claude with environment cleared of Claude Code variables
    # This prevents nested claude invocations from interfering
    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$model" \
        --permission-mode acceptEdits \
        --allowedTools "$allowed_tools" \
        --output-format text \
        -p "${context_files}
${prompt}" 2>&1 | tee "$AISHORE_LAST_OUTPUT"

    # Capture exit code from claude (before tee)
    AISHORE_LAST_EXIT="${PIPESTATUS[0]}"

    local end_time=$(date +%s)
    AISHORE_LAST_DURATION=$((end_time - start_time))

    log_agent "$agent_name" "Completed in ${AISHORE_LAST_DURATION}s (exit: $AISHORE_LAST_EXIT)"

    return "$AISHORE_LAST_EXIT"
}

# Cleanup the last output file
cleanup_agent_output() {
    if [[ -n "$AISHORE_LAST_OUTPUT" ]] && [[ -f "$AISHORE_LAST_OUTPUT" ]]; then
        rm -f "$AISHORE_LAST_OUTPUT" 2>/dev/null || true
    fi
    AISHORE_LAST_OUTPUT=""
}

# ============================================================================
# FILE UTILITIES
# ============================================================================

# Safely append to a log file (creates dir if needed)
append_log() {
    local log_file="$1"
    local message="$2"

    local log_dir
    log_dir=$(dirname "$log_file")
    mkdir -p "$log_dir" 2>/dev/null || true

    echo "$message" >> "$log_file"
}

# Get ISO timestamp
iso_timestamp() {
    date -Iseconds
}

# ============================================================================
# JSON UTILITIES
# ============================================================================

# Safely read a JSON field with default
json_get() {
    local file="$1"
    local path="$2"
    local default="${3:-}"

    if [[ -f "$file" ]]; then
        local value
        value=$(jq -r "$path // empty" "$file" 2>/dev/null)
        if [[ -n "$value" ]]; then
            echo "$value"
            return 0
        fi
    fi
    echo "$default"
}

# Count items in a JSON array
json_count() {
    local file="$1"
    local path="${2:-.}"

    if [[ -f "$file" ]]; then
        jq -r "[$path] | length" "$file" 2>/dev/null || echo "0"
    else
        echo "0"
    fi
}

# ============================================================================
# GIT UTILITIES
# ============================================================================

# Get current short commit hash
git_short_hash() {
    git rev-parse --short HEAD 2>/dev/null || echo "unknown"
}

# Check if working tree is clean
git_is_clean() {
    [[ -z "$(git status --porcelain 2>/dev/null)" ]]
}

# Get current branch name
git_current_branch() {
    git branch --show-current 2>/dev/null || echo "unknown"
}
