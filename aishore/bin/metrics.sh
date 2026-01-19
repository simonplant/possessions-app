#!/bin/bash
set -e

# Sprint Metrics Analyzer
# Analyzes cycle time, velocity, and agent performance
#
# Usage: ./aishore/bin/metrics.sh

# Directory setup - aishore is self-contained
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"
PLAN_DIR="$AISHORE_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"

# Colors
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

header() {
    echo ""
    echo -e "${CYAN}=== $1 ===${NC}"
    echo ""
}

# Check dependencies
if ! command -v jq &> /dev/null; then
    echo "Error: jq is required but not installed."
    exit 1
fi

header "SPRINT METRICS REPORT"
echo "Generated: $(date)"
echo "Project: $PROJECT_ROOT"

# Current sprint metrics
header "CURRENT SPRINT"
if [[ -f "$PLAN_DIR/sprint.json" ]]; then
    sprint_id=$(jq -r '.sprintId' "$PLAN_DIR/sprint.json")
    status=$(jq -r '.status' "$PLAN_DIR/sprint.json")
    goal=$(jq -r '.goal' "$PLAN_DIR/sprint.json")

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
header "BACKLOG HEALTH"
if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    active=$(jq '[.items[]] | length' "$PLAN_DIR/backlog.json")
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json")
    bugs=$(jq '[.items[]] | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo "0")
    done=$(wc -l < "$PLAN_DIR/archive/done.jsonl" 2>/dev/null || echo "0")

    echo "Active items: $active"
    echo "Bugs/debt: $bugs"
    echo "Completed: $done"
    echo -e "Ready for sprint: ${GREEN}$ready${NC}"

    if [[ $ready -lt 3 ]]; then
        echo -e "${YELLOW}WARNING: Ready buffer low (<3). Consider running grooming.${NC}"
    fi
fi

# Agent performance
header "AGENT PERFORMANCE (Last 20 runs)"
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
header "CYCLE TIME TRENDS"
SPRINTS_FILE="$PLAN_DIR/archive/sprints.jsonl"
if [[ -f "$SPRINTS_FILE" && -s "$SPRINTS_FILE" ]]; then
    count=$(wc -l < "$SPRINTS_FILE")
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

# Size estimation accuracy (future enhancement)
header "SIZE ESTIMATION"
echo "Current item size:"
if [[ -f "$PLAN_DIR/sprint.json" ]] && jq -e '.item' "$PLAN_DIR/sprint.json" > /dev/null 2>&1; then
    jq -r '.item | "\(.size // "unestimated"): \(.id)"' "$PLAN_DIR/sprint.json"
else
    echo "No item in sprint"
fi

# Summary recommendations
header "RECOMMENDATIONS"
if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json")

    if [[ $ready -lt 3 ]]; then
        echo "- Run backlog grooming: npm run aishore:groom"
    fi

    if [[ $ready -ge 3 ]]; then
        echo -e "- Ready buffer healthy (${GREEN}$ready items${NC})"
    fi
fi

echo ""
echo "Run 'npm run aishore' to start next sprint"
