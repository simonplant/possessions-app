#!/bin/bash
# Ralph Single Sprint - Thin wrapper around team.sh
#
# DEPRECATED: This script now just calls team.sh 1 --quick
# For full team mode, use: ./scripts/team.sh 1
# For quick mode: ./scripts/team.sh 1 --quick

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "NOTE: ralph-once.sh is now a wrapper for team.sh 1 --quick"
echo "      For full team mode with tester, use: ./scripts/team.sh 1"
echo ""

exec "$SCRIPT_DIR/team.sh" 1 --quick
