#!/bin/bash
set -e

# Team Sprint Orchestrator v3.0 - Mixture of Experts (MoE)
# Dynamic routing: Planner identifies item characteristics, PM assigns team
#
# Team Roles:
#   - Tech Lead (Opus): Pre-flight, design review, code review, integration
#   - Data Engineer (Opus): Database/schema/caching guidance
#   - UX Designer (Opus): UI/UX guidance before implementation
#   - Planner (Sonnet): Selects 1 item, analyzes characteristics
#   - PM (Sonnet): Assigns team based on characteristics, tracks progress
#   - Developer (Opus): Implements features
#   - Tester (Opus): Reviews and validates
#
# Dynamic Flow (MoE):
#   Pre-Flight → Planner (identify) → PM (assign) → [Dynamic Team Execution] → Integration → PM Close
#
# Team routing based on item characteristics:
#   - hasSchema/hasCaching → Data Engineer
#   - hasUI → UX Designer
#   - high complexity/L-XL size → Design Review
#   - low complexity/XS-S/backend → Fast path (developer only)
#
# Usage: ./scripts/team.sh <sprints> [--quick] [--skip-preflight]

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
MAGENTA='\033[0;35m'
NC='\033[0m' # No Color

# Model mapping
MODEL_SONNET="claude-sonnet-4-20250514"
MODEL_OPUS="claude-opus-4-5-20251101"

# Mode flags
QUICK_MODE=false
SKIP_PREFLIGHT=false
RUN_GROOMING=false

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
    if [[ ! -f "$PLAN_DIR/backlog-mvp.json" ]]; then
        log_error "Error: $PLAN_DIR/backlog-mvp.json not found."
        exit 1
    fi
}

# Validate required files exist and contain valid JSON
validate_inputs() {
    local errors=0

    # Required files
    local required_files=(
        "$PLAN_DIR/backlog-mvp.json"
        "$PLAN_DIR/backlog-meta.json"
        "$PROJECT_ROOT/CLAUDE.md"
    )

    for file in "${required_files[@]}"; do
        if [[ ! -f "$file" ]]; then
            log_error "Required file missing: $file"
            errors=$((errors + 1))
        elif [[ "$file" == *.json ]]; then
            # Validate JSON syntax
            if ! jq empty "$file" 2>/dev/null; then
                log_error "Invalid JSON in: $file"
                errors=$((errors + 1))
            fi
        fi
    done

    # Validate backlog-mvp.json has required structure
    if [[ -f "$PLAN_DIR/backlog-mvp.json" ]]; then
        if ! jq -e '.items | type == "array"' "$PLAN_DIR/backlog-mvp.json" >/dev/null 2>&1; then
            log_error "backlog-mvp.json missing 'items' array"
            errors=$((errors + 1))
        fi
    fi

    # Validate sprint-current.json if it exists
    if [[ -f "$PLAN_DIR/sprint-current.json" ]]; then
        if ! jq empty "$PLAN_DIR/sprint-current.json" 2>/dev/null; then
            log_error "Invalid JSON in sprint-current.json"
            errors=$((errors + 1))
        elif ! jq -e '.sprintId' "$PLAN_DIR/sprint-current.json" >/dev/null 2>&1; then
            log_error "sprint-current.json missing 'sprintId'"
            errors=$((errors + 1))
        fi
    fi

    # Validate agent prompts exist (all agents needed for MoE routing)
    local required_agents=("planner" "developer" "tester" "pm" "tech-lead" "ux-designer" "data-engineer")

    for agent in "${required_agents[@]}"; do
        if [[ ! -f "$AGENTS_DIR/${agent}.md" ]]; then
            log_error "Agent prompt missing: $AGENTS_DIR/${agent}.md"
            errors=$((errors + 1))
        fi
    done

    if [[ $errors -gt 0 ]]; then
        log_error "Input validation failed with $errors error(s)"
        return 1
    fi

    log_success "Input validation passed"
    return 0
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

# Update sprint item status (uses atomic update)
update_sprint_item() {
    local item_id="$1"
    local status="$2"
    local notes="$3"

    if ! atomic_json_update "$PLAN_DIR/sprint-current.json" \
        '.items = [.items[] | if .id == $id then .status = $status | .attempts += 1 | .rejectionNotes = $notes else . end]' \
        --arg id "$item_id" --arg status "$status" --arg notes "$notes"; then
        log_error "Failed to update sprint item status for $item_id"
        return 1
    fi
    return 0
}

# Mark item as passed in backlog (uses atomic update)
mark_item_passed() {
    local item_id="$1"

    if ! atomic_json_update "$PLAN_DIR/backlog-mvp.json" \
        '.items = [.items[] | if .id == $id then .passes = true | .status = "done" else . end]' \
        --arg id "$item_id"; then
        log_error "Failed to mark item $item_id as passed"
        return 1
    fi
    return 0
}

# Record timestamp for item lifecycle tracking
record_item_timestamp() {
    local item_id="$1"
    local field="$2"  # startedAt, completedAt
    local timestamp
    timestamp=$(date -Iseconds)

    if ! atomic_json_update "$PLAN_DIR/sprint-current.json" \
        '.items = [.items[] | if .id == $id then .[$field] = $ts else . end]' \
        --arg id "$item_id" --arg ts "$timestamp" --arg field "$field"; then
        log_warning "Failed to record timestamp for $item_id"
    fi
}

# Calculate and record cycle time when item completes
record_cycle_time() {
    local item_id="$1"
    local started_at completed_at cycle_minutes

    # Get timestamps from sprint-current.json
    started_at=$(jq -r --arg id "$item_id" '.items[] | select(.id == $id) | .startedAt // empty' "$PLAN_DIR/sprint-current.json")
    completed_at=$(jq -r --arg id "$item_id" '.items[] | select(.id == $id) | .completedAt // empty' "$PLAN_DIR/sprint-current.json")

    if [[ -n "$started_at" && -n "$completed_at" ]]; then
        # Calculate minutes between timestamps
        local start_epoch end_epoch
        start_epoch=$(date -d "$started_at" +%s 2>/dev/null || echo "0")
        end_epoch=$(date -d "$completed_at" +%s 2>/dev/null || echo "0")
        if [[ $start_epoch -gt 0 && $end_epoch -gt 0 ]]; then
            cycle_minutes=$(( (end_epoch - start_epoch) / 60 ))
            if atomic_json_update "$PLAN_DIR/sprint-current.json" \
                '.items = [.items[] | if .id == $id then .cycleTimeMinutes = $mins else . end]' \
                --arg id "$item_id" --argjson mins "$cycle_minutes"; then
                log_success "Cycle time for $item_id: ${cycle_minutes} minutes"
            else
                log_warning "Failed to record cycle time for $item_id"
            fi
        fi
    fi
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

    log_agent "$agent_name" "Starting (model: $model)"

    # Run claude and capture output (streams to terminal AND file)
    # Clear CLAUDECODE env vars to avoid nested session conflicts
    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
        claude --model "$model" \
        --permission-mode acceptEdits \
        --allowedTools "Bash(git:*)" \
        --output-format text \
        -p "@plan/backlog-mvp.json @plan/backlog-meta.json @plan/progress.txt @plan/sprint-current.json @CLAUDE.md
$full_prompt" 2>&1 | tee "$LAST_AGENT_OUTPUT"

    # Log duration
    local end_time=$(date +%s)
    local duration=$((end_time - start_time))
    echo "$(date -Iseconds) | $agent_name | ${duration}s | $model" >> "$LOG_DIR/agent-runs.log"

    log_agent "$agent_name" "Completed in ${duration}s"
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

# Atomic JSON file update - prevents corruption on failure
atomic_json_update() {
    local file="$1"
    local jq_filter="$2"
    shift 2
    local jq_args=("$@")

    local tmp_file="${file}.tmp.$$"
    local backup_file="${file}.bak"

    # Create backup
    cp "$file" "$backup_file" 2>/dev/null || true

    # Apply jq filter to temp file
    if jq "${jq_args[@]}" "$jq_filter" "$file" > "$tmp_file" 2>/dev/null; then
        # Validate JSON is valid
        if jq empty "$tmp_file" 2>/dev/null; then
            # Atomic rename
            mv "$tmp_file" "$file"
            rm -f "$backup_file"
            return 0
        else
            log_error "JSON validation failed after jq update"
            rm -f "$tmp_file"
            return 1
        fi
    else
        log_error "jq update failed"
        rm -f "$tmp_file"
        return 1
    fi
}

# Save checkpoint for crash recovery
save_checkpoint() {
    local phase="$1"
    local item_id="$2"
    local attempt="${3:-1}"

    local checkpoint_file="$LOG_DIR/checkpoint.json"
    cat > "$checkpoint_file" <<EOF
{
    "timestamp": "$(date -Iseconds)",
    "phase": "$phase",
    "itemId": "$item_id",
    "attempt": $attempt,
    "sprintId": "$(jq -r '.sprintId // "unknown"' "$PLAN_DIR/sprint-current.json" 2>/dev/null)"
}
EOF
    log_agent "checkpoint" "Saved: $phase for $item_id (attempt $attempt)"
}

# Clear checkpoint on successful completion
clear_checkpoint() {
    rm -f "$LOG_DIR/checkpoint.json" 2>/dev/null || true
}

# Check for and report existing checkpoint
check_checkpoint() {
    local checkpoint_file="$LOG_DIR/checkpoint.json"
    if [[ -f "$checkpoint_file" ]]; then
        local phase item_id attempt
        phase=$(jq -r '.phase' "$checkpoint_file")
        item_id=$(jq -r '.itemId' "$checkpoint_file")
        attempt=$(jq -r '.attempt' "$checkpoint_file")
        log_warning "Found checkpoint: $phase for $item_id (attempt $attempt)"
        log_warning "Previous run may have crashed. Review and clear with: rm $checkpoint_file"
        return 0
    fi
    return 1
}

# Get current sprint items
get_sprint_items() {
    if [[ -f "$PLAN_DIR/sprint-current.json" ]]; then
        jq -r '.items[].id' "$PLAN_DIR/sprint-current.json" 2>/dev/null || echo ""
    fi
}

# Run pre-flight check via Tech Lead
run_preflight() {
    log_header "PRE-FLIGHT CHECK"

    local preflight_context="mode: preflight

Run pre-flight checks to ensure the codebase is ready for a new sprint.

IMPORTANT: You MUST output exactly one of these signals:
- <<SIGNAL:PREFLIGHT_PASS>> if all checks pass
- <<SIGNAL:PREFLIGHT_FAIL>> if any check fails"

    run_agent "tech-lead" "$MODEL_OPUS" "$preflight_context"

    if check_signal "PREFLIGHT_PASS"; then
        log_success "Pre-flight check PASSED"
        cleanup_output
        return 0
    elif check_signal "PREFLIGHT_FAIL"; then
        log_error "Pre-flight check FAILED - sprint cannot start"
        log_warning "Review the issues above and fix before retrying."
        cleanup_output
        return 1
    else
        log_error "SIGNAL MISSING: Tech Lead did not output required signal"
        log_error "Expected: PREFLIGHT_PASS or PREFLIGHT_FAIL"
        cleanup_output
        return 1
    fi
}

# Run PM team assignment
run_pm_assignment() {
    log_header "TEAM ASSIGNMENT"

    local pm_context="mode: assign

Read the item characteristics from sprint-current.json and assign the appropriate team.
Apply routing rules to determine which agents should be involved.

IMPORTANT: You MUST output this signal when assignment is complete:
<<SIGNAL:TEAM_ASSIGNED>>"

    run_agent "pm" "$MODEL_SONNET" "$pm_context"

    if check_signal "TEAM_ASSIGNED"; then
        log_success "Team assigned"
        cleanup_output
        return 0
    else
        log_error "SIGNAL MISSING: PM did not output TEAM_ASSIGNED"
        cleanup_output
        return 1
    fi
}

# Run Data Engineer review
run_data_engineer() {
    local item_id="$1"

    log_subheader "Data Review: $item_id"

    local data_context="Review item ID: $item_id

Provide database and data architecture guidance before implementation begins.

IMPORTANT: You MUST output this signal when complete:
<<SIGNAL:DATA_REVIEW_COMPLETE>>"

    run_agent "data-engineer" "$MODEL_OPUS" "$data_context"

    if check_signal "DATA_REVIEW_COMPLETE"; then
        log_success "Data review complete"
        return 0
    else
        log_warning "SIGNAL MISSING: Data Engineer did not output DATA_REVIEW_COMPLETE"
        log_warning "Data guidance may be incomplete - proceeding with caution"
        return 0  # Advisory phase - warn but proceed
    fi
}

# Run UX review via UX Designer
run_ux_review() {
    local item_id="$1"

    log_subheader "UX Review: $item_id"

    local ux_context="Review item ID: $item_id

Provide UI/UX guidance before implementation begins.

IMPORTANT: You MUST output this signal when complete:
<<SIGNAL:UX_REVIEW_COMPLETE>>"

    run_agent "ux-designer" "$MODEL_OPUS" "$ux_context"

    if check_signal "UX_REVIEW_COMPLETE"; then
        log_success "UX review complete"
        return 0
    else
        log_warning "SIGNAL MISSING: UX Designer did not output UX_REVIEW_COMPLETE"
        log_warning "UX guidance may be incomplete - proceeding with caution"
        return 0  # Advisory phase - warn but proceed
    fi
}

# Run design proposal via Developer
run_design_proposal() {
    local item_id="$1"
    local ux_guidance="$2"

    log_subheader "Design Proposal: $item_id"

    local design_context="mode: design

Your assigned item ID is: $item_id

## UX Designer Guidance
$ux_guidance

Propose your implementation approach following the UX guidance above. DO NOT write any code yet.
Read the item's acceptance criteria and steps, explore the codebase, and output a design proposal.

IMPORTANT: You MUST output this signal when your proposal is complete:
<<SIGNAL:DESIGN_PROPOSED>>"

    run_agent "developer" "$MODEL_OPUS" "$design_context"

    if check_signal "DESIGN_PROPOSED"; then
        log_success "Design proposal submitted"
        # Keep output file for design review
        return 0
    else
        log_error "SIGNAL MISSING: Developer did not output DESIGN_PROPOSED"
        cleanup_output
        return 1
    fi
}

# Run design review via Tech Lead
run_design_review() {
    local item_id="$1"
    local design_output="$2"

    log_subheader "Design Review: $item_id"

    # Include the developer's design proposal in the context
    local design_content=""
    if [[ -f "$design_output" ]]; then
        design_content=$(cat "$design_output")
    fi

    local review_context="mode: design-review

Review the developer's proposed approach for item: $item_id

## Developer's Design Proposal
$design_content

IMPORTANT: You MUST output exactly one of these signals:
- <<SIGNAL:DESIGN_APPROVED>> if the approach is sound
- <<SIGNAL:DESIGN_NEEDS_REVISION>> if minor changes needed
- <<SIGNAL:DESIGN_REJECTED>> if fundamental issues exist"

    run_agent "tech-lead" "$MODEL_OPUS" "$review_context"

    if check_signal "DESIGN_APPROVED"; then
        log_success "Design review: APPROVED"
        cleanup_output
        return 0
    elif check_signal "DESIGN_NEEDS_REVISION"; then
        log_warning "Design review: NEEDS REVISION"
        cleanup_output
        return 1
    elif check_signal "DESIGN_REJECTED"; then
        log_error "Design review: REJECTED (fundamental issues)"
        cleanup_output
        return 2
    else
        log_error "SIGNAL MISSING: Tech Lead did not output required design review signal"
        log_error "Expected: DESIGN_APPROVED, DESIGN_NEEDS_REVISION, or DESIGN_REJECTED"
        cleanup_output
        return 1  # Treat as needs revision - safer than assuming approved
    fi
}

# Run code review via Tech Lead
run_code_review() {
    local item_id="$1"

    log_subheader "Code Review: $item_id"

    local review_context="mode: code-review

Review the code changes for item: $item_id

Use 'git diff --cached' to see the staged changes.

IMPORTANT: You MUST output exactly one of these signals:
- <<SIGNAL:CODE_APPROVED>> if the code is ready to merge
- <<SIGNAL:CODE_NEEDS_WORK>> if changes are required"

    run_agent "tech-lead" "$MODEL_OPUS" "$review_context"

    if check_signal "CODE_APPROVED"; then
        log_success "Code review: APPROVED"
        cleanup_output
        return 0
    elif check_signal "CODE_NEEDS_WORK"; then
        log_warning "Code review: NEEDS WORK"
        cleanup_output
        return 1
    else
        log_error "SIGNAL MISSING: Tech Lead did not output required code review signal"
        log_error "Expected: CODE_APPROVED or CODE_NEEDS_WORK"
        cleanup_output
        return 1  # Treat as needs work - safer than assuming approved
    fi
}

# Run integration check via Tech Lead
run_integration_check() {
    log_header "INTEGRATION CHECK"

    local integration_context="mode: integration

Verify all sprint items integrate correctly and the codebase is healthy.

IMPORTANT: You MUST output exactly one of these signals:
- <<SIGNAL:INTEGRATION_PASS>> if all checks pass
- <<SIGNAL:INTEGRATION_FAIL>> if any integration issues found"

    run_agent "tech-lead" "$MODEL_OPUS" "$integration_context"

    if check_signal "INTEGRATION_PASS"; then
        log_success "Integration check PASSED"
        cleanup_output
        return 0
    elif check_signal "INTEGRATION_FAIL"; then
        log_error "Integration check FAILED"
        cleanup_output
        return 1
    else
        log_error "SIGNAL MISSING: Tech Lead did not output required integration signal"
        log_error "Expected: INTEGRATION_PASS or INTEGRATION_FAIL"
        cleanup_output
        return 1
    fi
}

# Execute dynamically assigned team for an item
# Reads assignedTeam from sprint-current.json and runs appropriate agents
execute_assigned_team() {
    local item_id="$1"
    local attempts="$2"

    # Get assigned team from sprint-current.json
    local assigned_team
    assigned_team=$(jq -r --arg id "$item_id" '.items[] | select(.id == $id) | .assignedTeam // [] | .[]' "$PLAN_DIR/sprint-current.json" 2>/dev/null)

    if [[ -z "$assigned_team" ]]; then
        log_error "No team assigned for item $item_id"
        return 1
    fi

    log_success "Assigned team: $(echo $assigned_team | tr '\n' ' ')"

    local collected_guidance=""
    local design_approved=false

    for agent in $assigned_team; do
        case "$agent" in
            "data-engineer")
                save_checkpoint "data-review" "$item_id" "$attempts"
                run_data_engineer "$item_id"
                if [[ -f "$LAST_AGENT_OUTPUT" ]]; then
                    collected_guidance="$collected_guidance

## Data Engineer Guidance
$(cat "$LAST_AGENT_OUTPUT")"
                fi
                cleanup_output
                ;;
            "ux-designer")
                save_checkpoint "ux-review" "$item_id" "$attempts"
                run_ux_review "$item_id"
                if [[ -f "$LAST_AGENT_OUTPUT" ]]; then
                    collected_guidance="$collected_guidance

## UX Designer Guidance
$(cat "$LAST_AGENT_OUTPUT")"
                fi
                cleanup_output
                ;;
            "design-review")
                # Design review: developer proposes, tech lead reviews
                local max_design_attempts=2
                local design_attempts=0

                while [[ $design_attempts -lt $max_design_attempts ]] && [[ "$design_approved" != "true" ]]; do
                    design_attempts=$((design_attempts + 1))
                    save_checkpoint "design-proposal" "$item_id" "$design_attempts"

                    run_design_proposal "$item_id" "$collected_guidance"
                    local design_output="$LAST_AGENT_OUTPUT"

                    save_checkpoint "design-review" "$item_id" "$design_attempts"
                    run_design_review "$item_id" "$design_output"
                    local review_result=$?

                    rm -f "$design_output" 2>/dev/null || true

                    if [[ $review_result -eq 0 ]]; then
                        design_approved=true
                    elif [[ $review_result -eq 2 ]]; then
                        log_error "Design rejected - fundamental misunderstanding"
                        return 2  # Signal fundamental design failure
                    else
                        if [[ $design_attempts -lt $max_design_attempts ]]; then
                            log_warning "Design needs revision (attempt $design_attempts of $max_design_attempts)"
                        fi
                    fi
                done

                if [[ "$design_approved" != "true" ]]; then
                    log_error "Design not approved after $max_design_attempts attempts"
                    return 2
                fi
                log_success "Design approved - proceeding to implementation"
                ;;
            "developer")
                save_checkpoint "implementation" "$item_id" "$attempts"
                local dev_context="mode: implement

Your assigned item ID is: $item_id"
                if [[ -n "$collected_guidance" ]]; then
                    dev_context="$dev_context

## Team Guidance
$collected_guidance"
                fi
                if [[ $attempts -gt 1 ]]; then
                    dev_context="$dev_context

IMPORTANT: This is retry attempt $attempts. Check rejectionNotes in sprint-current.json for feedback."
                fi

                run_agent "developer" "$MODEL_OPUS" "$dev_context"
                cleanup_output
                ;;
            "code-review")
                save_checkpoint "code-review" "$item_id" "$attempts"
                if ! run_code_review "$item_id"; then
                    log_warning "Code review rejected"
                    return 1
                fi
                ;;
            "tester")
                save_checkpoint "testing" "$item_id" "$attempts"
                log_subheader "Testing: $item_id"
                local test_context="Review item ID: $item_id"
                run_agent "tester" "$MODEL_OPUS" "$test_context"

                if check_signal "REVIEW_PASS"; then
                    log_success "Item $item_id: PASSED"
                    cleanup_output
                    return 0  # Success
                elif check_signal "REVIEW_REJECT"; then
                    log_warning "Tester rejected item"
                    cleanup_output
                    return 1  # Retry
                else
                    log_error "SIGNAL MISSING: Tester did not output required signal"
                    cleanup_output
                    return 1  # Retry
                fi
                ;;
        esac
    done

    # If we got here without tester (fast path), consider it passed
    return 0
}

# Main sprint loop
run_sprint() {
    local sprint_num="$1"

    # PRE-FLIGHT CHECK (unless skipped)
    save_checkpoint "preflight" "sprint-$sprint_num"
    if [[ "$SKIP_PREFLIGHT" != "true" ]]; then
        if ! run_preflight; then
            log_error "Sprint $sprint_num cannot start - pre-flight failed"
            return 1
        fi
    else
        log_warning "Skipping pre-flight check (--skip-preflight)"
    fi

    log_header "SPRINT $sprint_num - PLANNING PHASE"
    save_checkpoint "planning" "sprint-$sprint_num"

    # Check ready buffer - auto-trigger grooming if too low
    local ready_count
    ready_count=$(jq '[.items[] | select(.readyForSprint == true and .passes != true)] | length' "$PLAN_DIR/backlog-mvp.json" 2>/dev/null || echo "0")
    if [[ $ready_count -lt 3 ]]; then
        log_warning "Ready buffer low ($ready_count items). Consider running: npm run team:groom"
    else
        log_success "Ready buffer healthy ($ready_count items)"
    fi

    # Run planner to select items and identify characteristics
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

    # PM assigns team based on characteristics (MoE routing)
    save_checkpoint "team-assignment" "sprint-$sprint_num"
    if ! run_pm_assignment; then
        log_error "Team assignment failed"
        return 1
    fi

    log_header "SPRINT $sprint_num - DEVELOPMENT PHASE"
    save_checkpoint "development" "sprint-$sprint_num"

    # Process each item with dynamically assigned team
    for item_id in $items; do
        local max_attempts=2
        local attempts=0
        local item_passed=false

        # Record start timestamp
        record_item_timestamp "$item_id" "startedAt"

        while [[ $attempts -lt $max_attempts ]] && [[ "$item_passed" != "true" ]]; do
            attempts=$((attempts + 1))
            save_checkpoint "item-start" "$item_id" "$attempts"

            log_subheader "Item: $item_id (Attempt $attempts of $max_attempts)"

            # Execute dynamically assigned team
            execute_assigned_team "$item_id" "$attempts"
            local exec_result=$?

            if [[ $exec_result -eq 0 ]]; then
                # Success - run validation
                save_checkpoint "validation" "$item_id" "$attempts"
                if run_validation; then
                    log_success "Item $item_id: PASSED"
                    item_passed=true
                    record_item_timestamp "$item_id" "completedAt"
                    record_cycle_time "$item_id"
                    mark_item_passed "$item_id"
                else
                    log_error "Validation failed - auto-reject"
                    update_sprint_item "$item_id" "rejected" "Auto-rejected: Validation failed"
                    if [[ $attempts -ge $max_attempts ]]; then
                        rollback_item "$item_id"
                    fi
                fi
            elif [[ $exec_result -eq 2 ]]; then
                # Design phase failed fundamentally
                update_sprint_item "$item_id" "rejected" "Design phase failed"
                if [[ $attempts -ge $max_attempts ]]; then
                    rollback_item "$item_id"
                fi
            else
                # Retry-able failure (code review, tester rejection, etc)
                update_sprint_item "$item_id" "rejected" "Team execution failed - see feedback"
                if [[ $attempts -ge $max_attempts ]]; then
                    log_error "Item $item_id: FAILED after $max_attempts attempts"
                    rollback_item "$item_id"
                else
                    log_warning "Item $item_id: REJECTED - will retry"
                fi
            fi
        done
    done

    # INTEGRATION CHECK (unless quick mode)
    if [[ "$QUICK_MODE" != "true" ]]; then
        save_checkpoint "integration" "sprint-$sprint_num"
        if ! run_integration_check; then
            log_error "Integration check failed - sprint may have issues"
            # Don't fail the sprint, but warn
        fi
    fi

    log_header "SPRINT $sprint_num - CLOSING PHASE"
    save_checkpoint "closing" "sprint-$sprint_num"

    # Run PM to close sprint
    local pm_context="mode: close"
    run_agent "pm" "$MODEL_SONNET" "$pm_context"
    cleanup_output

    # Clear checkpoint on successful completion
    clear_checkpoint
    log_success "Sprint $sprint_num completed successfully"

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
            --skip-preflight)
                SKIP_PREFLIGHT=true
                shift
                ;;
            --groom)
                RUN_GROOMING=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 <sprints> [--quick] [--skip-preflight] [--groom]"
                echo ""
                echo "MoE (Mixture of Experts) Sprint Orchestrator v3.0"
                echo "Dynamic team routing based on item characteristics"
                echo ""
                echo "Options:"
                echo "  --groom          Run backlog grooming before sprint planning"
                echo "  --quick          Skip tester and code review (validation-only)"
                echo "  --skip-preflight Skip pre-flight environment check"
                echo ""
                echo "Team Routing (automatic based on item characteristics):"
                echo "  hasSchema/hasCaching  → Data Engineer"
                echo "  hasUI                 → UX Designer"
                echo "  high complexity/L-XL  → Design Review"
                echo "  low complexity/XS-S   → Fast path (developer only)"
                echo ""
                echo "Examples:"
                echo "  $0 1              # Run 1 sprint with dynamic team assignment"
                echo "  $0 1 --groom      # Groom backlog, then run sprint"
                echo "  $0 3 --quick      # Run 3 sprints, validation-only mode"
                echo "  $0 1 --skip-preflight  # Skip pre-flight check"
                exit 0
                ;;
            *)
                num_sprints="$1"
                shift
                ;;
        esac
    done

    if [[ -z "$num_sprints" ]]; then
        echo "Usage: $0 <sprints> [--quick] [--skip-preflight]"
        exit 1
    fi

    check_deps
    cd "$PROJECT_ROOT"

    # Validate inputs before proceeding
    if ! validate_inputs; then
        log_error "Cannot proceed with invalid inputs"
        exit 1
    fi

    # Check for crashed run (checkpoint exists)
    if check_checkpoint; then
        log_warning "A previous run may have crashed."
        read -p "Clear checkpoint and start fresh? [y/N] " clear_ckpt
        if [[ $clear_ckpt == [yY] ]]; then
            clear_checkpoint
            log_success "Checkpoint cleared"
        else
            log_warning "Checkpoint preserved - you may want to investigate before proceeding"
        fi
    fi

    log_header "TEAM SPRINT ORCHESTRATOR v3.0 (MoE)"
    echo "Sprints: $num_sprints"
    echo "Project: $PROJECT_ROOT"
    if [[ "$QUICK_MODE" == "true" ]]; then
        echo -e "Mode: ${YELLOW}QUICK (skip tester + code review)${NC}"
    else
        echo -e "Mode: ${CYAN}DYNAMIC (team assigned based on item characteristics)${NC}"
    fi
    if [[ "$SKIP_PREFLIGHT" == "true" ]]; then
        echo -e "Pre-flight: ${YELLOW}SKIPPED${NC}"
    fi
    if [[ "$RUN_GROOMING" == "true" ]]; then
        echo -e "Grooming: ${CYAN}ENABLED${NC}"
    fi
    echo ""
    echo "Available Team (assigned dynamically per item):"
    echo "  - Tech Lead (Opus): Pre-flight, design review, code review, integration"
    echo "  - Data Engineer (Opus): Database/schema/caching guidance"
    echo "  - UX Designer (Opus): UI/UX guidance before implementation"
    echo "  - Planner (Sonnet): Selects 1 item, analyzes characteristics"
    echo "  - PM (Sonnet): Assigns team, orchestrates, tracks"
    echo "  - Developer (Opus): Implements features"
    echo "  - Tester (Opus): Reviews and validates"
    echo ""
    echo "Routing Rules:"
    echo "  hasSchema/hasCaching → Data Engineer"
    echo "  hasUI → UX Designer"
    echo "  high complexity/L-XL → Design Review"
    echo "  low complexity/XS-S backend → Fast path"
    echo ""
    echo "Flow:"
    echo "  Pre-Flight → Planner (identify) → PM (assign) → [Dynamic Team] → Integration → PM Close"
    echo ""
    echo "Logs: $LOG_DIR"

    # Check for interrupted sprint
    check_recovery && log_success "Resuming interrupted sprint..."

    # Run grooming if requested
    if [[ "$RUN_GROOMING" == "true" ]]; then
        log_header "BACKLOG GROOMING"
        log_warning "Running grooming session before sprint planning..."
        "$SCRIPT_DIR/groom.sh" --quick
        echo ""
    fi

    local completed_sprints=0
    local backlog_empty=false

    for i in $(seq 1 "$num_sprints"); do
        if ! run_sprint "$i"; then
            # Check if it was a preflight failure vs backlog empty
            if [[ -f "$LAST_AGENT_OUTPUT" ]] && check_signal "BACKLOG_EMPTY"; then
                backlog_empty=true
            fi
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
        tail -20 "$LOG_DIR/agent-runs.log" | column -t -s'|' 2>/dev/null || tail -20 "$LOG_DIR/agent-runs.log"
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
