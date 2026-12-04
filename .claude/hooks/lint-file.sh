#!/bin/bash
# Lint the file just edited; errors go back to Claude to fix.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in
  *.ts|*.tsx|*.js|*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$f" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
out=$(npx eslint --no-warn-ignored "$f" 2>&1) || { echo "$out" | tail -30 >&2; exit 2; }
exit 0
