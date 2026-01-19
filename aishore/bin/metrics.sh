#!/bin/bash
set -e

# Sprint Metrics Analyzer
# Analyzes cycle time, velocity, and agent performance
#
# Usage: ./aishore/bin/metrics.sh

# ============================================================================
# SETUP
# ============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"

# Source shared library
source "$AISHORE_ROOT/lib/common.sh"

# Directories
PLAN_DIR="$AISHORE_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"

# ============================================================================
# MAIN
# ============================================================================

# Check dependencies (just jq for metrics - no claude needed)
require_command "jq" "brew install jq / apt install jq" || exit 1

log_header "SPRINT METRICS REPORT" "$COLOR_CYAN"
echo "Generated: $(iso_timestamp)"
echo "Project: $PROJECT_ROOT"

# Current sprint metrics
log_subheader "CURRENT SPRINT"
if [[ -f "$PLAN_DIR/sprint.json" ]]; then
    sprint_id=$(json_get "$PLAN_DIR/sprint.json" ".sprintId" "none")
    status=$(json_get "$PLAN_DIR/sprint.json" ".status" "unknown")
    goal=$(json_get "$PLAN_DIR/sprint.json" ".goal" "none")

    echo "Sprint: $sprint_id"
    echo "Status: $status"
    echo "Goal: $goal"
    echo ""

    # Current item details
    if jq -e '.item' "$PLAN_DIR/sprint.json" > /dev/null 2>&1; then
        echo "Current Item:"
        jq -r '.item | "  \(.id) | \(.status) | Size: \(.size // "N/A") | Cycle: \(.cycleTimeMinutes // "N/A") min"' \
            "$PLAN_DIR/sprint.json"
    else
        echo "No item in current sprint"
    fi
else
    echo "No active sprint"
fi

# Backlog health
log_subheader "BACKLOG HEALTH"
if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    active=$(json_count "$PLAN_DIR/backlog.json" ".items[]")
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json")
    bugs=$(json_count "$PLAN_DIR/bugs.json" ".items[]")
    done=$(wc -l < "$PLAN_DIR/archive/done.jsonl" 2>/dev/null | tr -d ' ' || echo "0")

    echo "Active items: $active"
    echo "Bugs/debt: $bugs"
    echo "Completed: $done"
    echo -e "Ready for sprint: ${COLOR_GREEN}$ready${COLOR_NC}"

    if [[ $ready -lt 3 ]]; then
        log_warning "Ready buffer low (<3). Consider running grooming."
    fi
fi

# Agent performance
log_subheader "AGENT PERFORMANCE (Last 20 runs)"
if [[ -f "$LOG_DIR/agent-runs.log" && -s "$LOG_DIR/agent-runs.log" ]]; then
    echo "Agent         | Avg Time | Runs"
    echo "--------------|----------|-----"
    tail -100 "$LOG_DIR/agent-runs.log" | \
        awk -F'|' '
        {
            gsub(/^ +| +$/, "", $2)
            gsub(/s$/, "", $3)
            count[$2]++
            time[$2]+=$3
        }
        END {
            for (a in count) {
                if (count[a] > 0) {
                    avg = time[a]/count[a]
                    printf "%-13s | %5ds   | %d\n", a, avg, count[a]
                }
            }
        }' | sort -t'|' -k2 -rn
else
    echo "No agent logs found or file empty"
fi

# Cycle time trends (from sprint history)
log_subheader "CYCLE TIME TRENDS"
SPRINTS_FILE="$PLAN_DIR/archive/sprints.jsonl"
if [[ -f "$SPRINTS_FILE" && -s "$SPRINTS_FILE" ]]; then
    count=$(wc -l < "$SPRINTS_FILE" | tr -d ' ')
    avg=$(jq -s '[.[].cycleMinutes | select(. != null)] | add / length | floor' "$SPRINTS_FILE")
    min=$(jq -s '[.[].cycleMinutes | select(. != null)] | min' "$SPRINTS_FILE")
    max=$(jq -s '[.[].cycleMinutes | select(. != null)] | max' "$SPRINTS_FILE")

    echo "Completed sprints: $count"
    echo "Average cycle time: ${avg} min"
    echo "Min: ${min} min | Max: ${max} min"

    echo ""
    echo "Recent sprints:"
    tail -5 "$SPRINTS_FILE" | jq -r '"\(.date) | \(.itemId) | \(.size) | \(.cycleMinutes) min"'
else
    echo "No sprint history yet"
fi

# Size estimation accuracy
log_subheader "SIZE ESTIMATION"
echo "Current item size:"
if [[ -f "$PLAN_DIR/sprint.json" ]] && jq -e '.item' "$PLAN_DIR/sprint.json" > /dev/null 2>&1; then
    jq -r '.item | "\(.size // "unestimated"): \(.id)"' "$PLAN_DIR/sprint.json"
else
    echo "No item in sprint"
fi

# Summary recommendations
log_subheader "RECOMMENDATIONS"
if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json")

    if [[ $ready -lt 3 ]]; then
        echo "- Run backlog grooming: ./aishore/bin/aishore.sh --groom"
    fi

    if [[ $ready -ge 3 ]]; then
        echo -e "- Ready buffer healthy (${COLOR_GREEN}$ready items${COLOR_NC})"
    fi
fi

echo ""
echo "Run './aishore/bin/aishore.sh' to start next sprint"
