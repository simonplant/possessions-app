#!/bin/bash
# The turn cannot end while type-check or the unit suite is red. One retry, never a loop.
[ "$(jq -r '.stop_hook_active')" = true ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
git diff --quiet HEAD -- src tests 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard src tests)" ] && exit 0
out=$( { npm run -s type-check && npx jest --silent; } 2>&1) || { echo "$out" | tail -40 >&2; exit 2; }
exit 0
