#!/bin/bash
# Ralph Sprint Runner - Thin wrapper around team.sh
#
# DEPRECATED: This script now just calls team.sh --quick
# For full team mode, use: ./scripts/team.sh <sprints>
# For quick mode (equivalent to old ralph.sh): ./scripts/team.sh <sprints> --quick

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "NOTE: ralph.sh is now a wrapper for team.sh --quick"
echo "      For full team mode with tester, use: ./scripts/team.sh <sprints>"
echo ""

exec "$SCRIPT_DIR/team.sh" "$@" --quick
