#!/bin/bash
# Don't use set -e - dashboard should show partial data if some stats fail

# aiShore Metrics Dashboard v0.4
# Enhanced analytics: by size, by agent, success rates, trends
#
# Usage: ./aishore/bin/metrics.sh [--json]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AISHORE_ROOT="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$AISHORE_ROOT")"

source "$AISHORE_ROOT/lib/common.sh"

PLAN_DIR="$AISHORE_ROOT/plan"
LOG_DIR="$PLAN_DIR/.logs"
SPRINTS_FILE="$PLAN_DIR/archive/sprints.jsonl"
FAILED_FILE="$PLAN_DIR/archive/failed.jsonl"

JSON_OUTPUT=false
[[ "$1" == "--json" ]] && JSON_OUTPUT=true

require_command "jq" "brew install jq / apt install jq" || exit 1
require_command "bc" "brew install bc / apt install bc" || exit 1

# ============================================================================
# DATA COLLECTION
# ============================================================================

get_sprint_count() {
    [[ -f "$SPRINTS_FILE" ]] && wc -l < "$SPRINTS_FILE" | tr -d ' ' || echo "0"
}

get_failed_count() {
    [[ -f "$FAILED_FILE" ]] && wc -l < "$FAILED_FILE" | tr -d ' ' || echo "0"
}

get_success_rate() {
    local total=$(($(get_sprint_count) + $(get_failed_count)))
    local passed=$(get_sprint_count)
    [[ $total -eq 0 ]] && echo "0" && return
    echo "scale=1; $passed * 100 / $total" | bc
}

# ============================================================================
# JSON OUTPUT MODE
# ============================================================================

if [[ "$JSON_OUTPUT" == "true" ]]; then
    sprints=$(get_sprint_count)
    failed=$(get_failed_count)
    rate=$(get_success_rate)
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
    backlog=$(jq '.items | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
    bugs=$(jq '.items | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)

    # Metrics by size
    by_size=$(jq -s '
        group_by(.size) |
        map({
            size: .[0].size,
            count: length,
            avgCycleMin: ([.[].cycleMinutes | select(. != null)] | if length > 0 then add / length | floor else 0 end)
        })
    ' "$SPRINTS_FILE" 2>/dev/null || echo "[]")

    jq -n \
        --argjson sprints "$sprints" \
        --argjson failed "$failed" \
        --arg rate "$rate" \
        --argjson ready "$ready" \
        --argjson backlog "$backlog" \
        --argjson bugs "$bugs" \
        --argjson bySize "$by_size" \
        '{
            timestamp: now | todate,
            sprints: { completed: $sprints, failed: $failed, successRate: ($rate + "%") },
            backlog: { total: $backlog, ready: $ready, bugs: $bugs },
            bySize: $bySize
        }'
    exit 0
fi

# ============================================================================
# TERMINAL OUTPUT MODE
# ============================================================================

log_header "aiShore Metrics Dashboard" "$COLOR_CYAN"
echo "Generated: $(iso_timestamp)"
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# OVERALL HEALTH
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "OVERALL HEALTH"

sprints=$(get_sprint_count)
failed=$(get_failed_count)
total=$((sprints + failed))
rate=$(get_success_rate)

echo "Sprints completed: $sprints"
echo "Sprints failed:    $failed"
if [[ $total -gt 0 ]]; then
    if (( $(echo "$rate >= 80" | bc -l) )); then
        echo -e "Success rate:      ${COLOR_GREEN}${rate}%${COLOR_NC}"
    elif (( $(echo "$rate >= 60" | bc -l) )); then
        echo -e "Success rate:      ${COLOR_YELLOW}${rate}%${COLOR_NC}"
    else
        echo -e "Success rate:      ${COLOR_RED}${rate}%${COLOR_NC}"
    fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# CYCLE TIME BY SIZE
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "CYCLE TIME BY SIZE"

if [[ -f "$SPRINTS_FILE" && -s "$SPRINTS_FILE" ]]; then
    echo "Size | Count | Avg Time | Min  | Max"
    echo "-----|-------|----------|------|-----"

    jq -rs '
        group_by(.size) |
        sort_by(.[0].size) |
        .[] |
        {
            size: .[0].size,
            count: length,
            times: [.[].cycleMinutes | select(. != null)]
        } |
        select(.times | length > 0) |
        "\(.size // "?")    | \(.count | tostring | .[0:5])   | \(.times | add / length | floor)m      | \(.times | min)m   | \(.times | max)m"
    ' "$SPRINTS_FILE" 2>/dev/null || echo "No data"

    echo ""
    echo "Target cycle times:"
    echo "  XS: <30m | S: <60m | M: <120m | L: <240m | XL: <480m"
else
    echo "No sprint history"
fi

# ─────────────────────────────────────────────────────────────────────────────
# AGENT PERFORMANCE
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "AGENT PERFORMANCE"

if [[ -f "$LOG_DIR/agent-runs.log" && -s "$LOG_DIR/agent-runs.log" ]]; then
    echo "Agent        | Runs | Avg Time | Timeouts"
    echo "-------------|------|----------|----------"

    # Parse the new log format: timestamp|agent|mode|duration|model|exit:N|timeout:bool
    tail -200 "$LOG_DIR/agent-runs.log" | \
        awk -F'|' '
        {
            agent = $2
            gsub(/^ +| +$/, "", agent)

            # Extract duration (remove "s" suffix)
            dur = $4
            gsub(/s$/, "", dur)
            gsub(/^ +| +$/, "", dur)

            # Check for timeout
            timeout = ($7 ~ /true/) ? 1 : 0

            count[agent]++
            time[agent] += dur
            timeouts[agent] += timeout
        }
        END {
            for (a in count) {
                if (count[a] > 0) {
                    avg = time[a] / count[a]
                    printf "%-12s | %4d | %5ds   | %d\n", a, count[a], avg, timeouts[a]
                }
            }
        }' | sort -t'|' -k2 -rn

    # Timeout warning
    timeout_count=$(grep -c "timeout:true" "$LOG_DIR/agent-runs.log" 2>/dev/null || echo "0")
    timeout_count=${timeout_count//[^0-9]/}  # Strip non-numeric chars
    timeout_count=${timeout_count:-0}
    if [[ $timeout_count -gt 0 ]]; then
        echo ""
        log_warning "Total timeouts: $timeout_count (consider increasing --timeout)"
    fi
else
    echo "No agent logs"
fi

# ─────────────────────────────────────────────────────────────────────────────
# BACKLOG STATUS
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "BACKLOG STATUS"

if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    backlog=$(jq '.items | length' "$PLAN_DIR/backlog.json")
    ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json")
    bugs=$(jq '.items | length' "$PLAN_DIR/bugs.json" 2>/dev/null || echo 0)
    icebox=$(jq '.items | length' "$PLAN_DIR/icebox.json" 2>/dev/null || echo 0)

    echo "Features:    $backlog"
    echo "Bugs/debt:   $bugs"
    echo "Icebox:      $icebox"
    echo ""

    if [[ $ready -ge 5 ]]; then
        echo -e "Ready buffer: ${COLOR_GREEN}$ready items${COLOR_NC} (healthy)"
    elif [[ $ready -ge 3 ]]; then
        echo -e "Ready buffer: ${COLOR_YELLOW}$ready items${COLOR_NC} (ok)"
    else
        echo -e "Ready buffer: ${COLOR_RED}$ready items${COLOR_NC} (low - run --groom)"
    fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# RECENT ACTIVITY
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "RECENT SPRINTS (Last 10)"

if [[ -f "$SPRINTS_FILE" && -s "$SPRINTS_FILE" ]]; then
    echo "Date       | Item         | Size | Time  | Status"
    echo "-----------|--------------|------|-------|-------"

    tail -10 "$SPRINTS_FILE" | jq -r '
        "\(.date | split("T")[0]) | \(.itemId | .[0:12]) | \(.size // "?")    | \(.cycleMinutes // 0)m   | ✓"
    ' 2>/dev/null

    # Show recent failures too
    if [[ -f "$FAILED_FILE" && -s "$FAILED_FILE" ]]; then
        recent_fails=$(tail -3 "$FAILED_FILE" | jq -r '
            "\(.failedAt | split("T")[0]) | \(.itemId | .[0:12]) | ?    | -     | ✗ \(.reason | .[0:20])"
        ' 2>/dev/null)
        if [[ -n "$recent_fails" ]]; then
            echo ""
            echo "Recent failures:"
            echo "$recent_fails"
        fi
    fi
else
    echo "No sprint history"
fi

# ─────────────────────────────────────────────────────────────────────────────
# VELOCITY TREND
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "VELOCITY TREND"

if [[ -f "$SPRINTS_FILE" && $(wc -l < "$SPRINTS_FILE" 2>/dev/null || echo 0) -ge 5 ]]; then
    # Calculate sprints per day over last 7 days
    week_ago=$(date -d '7 days ago' +%Y-%m-%d 2>/dev/null || date -v-7d +%Y-%m-%d 2>/dev/null || date +%Y-%m-%d)
    recent=$(jq -s --arg since "$week_ago" '[.[] | select(.date >= $since)] | length' "$SPRINTS_FILE" 2>/dev/null || echo 0)
    recent=${recent:-0}

    if [[ $recent -gt 0 ]]; then
        velocity=$(echo "scale=1; $recent / 7" | bc 2>/dev/null || echo "0")
        echo "Last 7 days: $recent sprints (${velocity}/day)"

        # Show daily breakdown
        echo ""
        echo "Daily breakdown:"
        jq -rs --arg since "$week_ago" '
            [.[] | select(.date >= $since)] |
            group_by(.date | split("T")[0]) |
            .[] |
            "\(.[0].date | split("T")[0]): \(length) sprints"
        ' "$SPRINTS_FILE" 2>/dev/null | tail -7 || echo "  (no data)"
    else
        echo "No sprints in last 7 days"
    fi
else
    echo "Need 5+ sprints for velocity trend"
fi

# ─────────────────────────────────────────────────────────────────────────────
# RECOMMENDATIONS
# ─────────────────────────────────────────────────────────────────────────────

log_subheader "RECOMMENDATIONS"

recommendations=()

# Check ready buffer
ready=$(jq '[.items[] | select(.readyForSprint == true)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
[[ $ready -lt 3 ]] && recommendations+=("Run grooming: ./aishore/bin/groom.sh")

# Check for high failure rate
if [[ $total -gt 5 ]]; then
    if (( $(echo "$rate < 60" | bc -l) )); then
        recommendations+=("Low success rate - review failed.jsonl for patterns")
    fi
fi

# Check for timeouts
timeout_count=$(grep -c "timeout:true" "$LOG_DIR/agent-runs.log" 2>/dev/null || echo "0")
timeout_count=${timeout_count//[^0-9]/}
timeout_count=${timeout_count:-0}
[[ $timeout_count -gt 3 ]] && recommendations+=("Frequent timeouts - consider --timeout 900")

# Check for stale items (skip if jq fails - fromdateiso8601 may not work on all systems)
if [[ -f "$PLAN_DIR/backlog.json" ]]; then
    stale=$(jq '[.items[] | select(.groomedAt != null)] | length' "$PLAN_DIR/backlog.json" 2>/dev/null || echo 0)
    stale=${stale:-0}
    # Note: More sophisticated stale check could be added with date comparison
fi

if [[ ${#recommendations[@]} -eq 0 ]]; then
    echo -e "${COLOR_GREEN}All metrics healthy!${COLOR_NC}"
else
    for rec in "${recommendations[@]}"; do
        echo "- $rec"
    done
fi

echo ""
echo "Commands:"
echo "  ./aishore/bin/aishore.sh        # Run sprint"
echo "  ./aishore/bin/aishore.sh 5      # Run 5 sprints"
echo "  ./aishore/bin/groom.sh          # Backlog grooming"
echo "  ./aishore/bin/metrics.sh --json # Export as JSON"
