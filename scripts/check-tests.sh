#!/bin/bash
# Fails when a change weakens the tests: deletes a test file or assertion, or adds
# skip/only/todo, a lint or type suppression, or a coverage exclusion.
# Usage: scripts/check-tests.sh [base-ref]   (default origin/main)
set -euo pipefail
base=${1:-origin/main}
range="$(git merge-base "$base" HEAD)"
fail=0

deleted=$(git diff --name-only --diff-filter=D "$range" -- 'tests/' '**/__tests__/**' '*.test.ts' '*.test.tsx' || true)
if [ -n "$deleted" ]; then echo "Deleted test files:"; echo "$deleted"; fail=1; fi

added=$(git diff -U0 "$range" -- src tests '*.ts' '*.tsx' | grep -E '^\+[^+]' || true)
bad=$(echo "$added" | grep -nE '\b(it|test|describe)\.(skip|only|todo)\b|\bx(it|test|describe)\(|eslint-disable|@ts-(ignore|nocheck|expect-error)|istanbul ignore|c8 ignore' || true)
if [ -n "$bad" ]; then echo "Added skips, suppressions or coverage exclusions:"; echo "$bad"; fail=1; fi

removed=$(git diff -U0 "$range" -- tests '**/__tests__/**' | grep -cE '^-\s*expect\(' || true)
added_expect=$(git diff -U0 "$range" -- tests '**/__tests__/**' | grep -cE '^\+\s*expect\(' || true)
if [ "$removed" -gt "$added_expect" ]; then
  echo "Net assertions removed from tests: $removed removed, $added_expect added."; fail=1
fi

[ $fail = 0 ] && echo "tests not weakened (base $base)"
exit $fail
