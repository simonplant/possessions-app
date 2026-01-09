#!/bin/bash
set -e

# Run from project root: ./scripts/ralph.sh <iterations>
# Batch mode: runs N sprints, then asks for commit approval once at the end

if [ -z "$1" ]; then
    echo "Usage: $0 <iterations>"
    exit 1
fi

iterations=$1
output_file=$(mktemp)
trap "rm -f $output_file" EXIT
completed_sprints=0

for i in $(seq 1 $iterations); do
    echo ""
    echo "========================================"
    echo "RALPH SPRINT $i of $iterations"
    echo "========================================"
    echo ""

    # Stream output to terminal AND capture to file for signal detection
    # --allowedTools enables git staging (but we handle commit separately for safety)
    claude --permission-mode acceptEdits --allowedTools "Bash(git:*)" -p "@plan/backlog.json @plan/progress.txt
1. Find the highest priority feature to work on and work only on that feature.
This feature should be the one that has the highest priority and impact after considering dependencies.
2. Check that the implementation meets the acceptance criteria defined in the @plan/backlog.json file.
3. Check that the type checks pass via npm run validate, that the unit tests pass via the npm test command. Write unit tests if they do not exist.
4. Update the @plan/backlog.json with the work that was done.
5. Append your progress to the @plan/progress.txt file.
Use this chance to leave a note for the next person or agent working on the codebase.
6. Stage all changes with git add and output a conventional commit message (do NOT run git commit - human will approve).
ONLY WORK ON A SINGLE FEATURE FROM THE BACKLOG AT A TIME.
IMPORTANT: Only output <promise>BACKLOG_EMPTY</promise> if there are NO remaining items with passes=false in the backlog. Otherwise, complete your one feature and stop.
" 2>&1 | tee "$output_file"

    completed_sprints=$((completed_sprints + 1))

    echo ""
    echo "----------------------------------------"
    echo "Sprint $i complete ($completed_sprints total)"
    echo "----------------------------------------"

    # Check if backlog is fully complete (no more items to work on)
    if grep -q "<promise>BACKLOG_EMPTY</promise>" "$output_file"; then
        echo ""
        echo "========================================"
        echo "BACKLOG EMPTY - No more items to implement"
        echo "========================================"
        break
    fi
done

# Show all staged changes and ask for commit approval ONCE at the end
echo ""
echo "========================================"
echo "BATCH COMPLETE - $completed_sprints SPRINTS"
echo "========================================"
echo ""
echo "All staged changes:"
git status --short
echo ""
git diff --cached --stat 2>/dev/null || true
echo ""

read -p "Commit all changes from $completed_sprints sprint(s)? [y/N] " confirm
if [[ $confirm == [yY] || $confirm == [yY][eE][sS] ]]; then
    git commit -m "feat: implement $completed_sprints backlog items from ralph batch

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
    echo ""
    echo "Committed!"
else
    echo ""
    echo "Skipped commit. Changes remain staged."
    echo "Review with: git status, git diff --cached"
fi
