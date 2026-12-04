#!/bin/bash
# Only the test author (TEST_AUTHOR=1 claude) may write tests/. CI repeats this check.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in
  "$CLAUDE_PROJECT_DIR"/tests/*)
    [ "${TEST_AUTHOR:-0}" = 1 ] && exit 0
    echo "tests/ is frozen for implementers. If a test is wrong, add a row to KNOWN_BUGS.md and let the owner rule." >&2
    exit 2 ;;
esac
exit 0
