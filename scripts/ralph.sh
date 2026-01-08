#!/bin/bash
set -e

# Run from project root: ./scripts/ralph.sh <iterations>

if [ -z "$1" ]; then
    echo "Usage: $0 <iterations>"
    exit 1
fi

iterations=$1
output_file=$(mktemp)
trap "rm -f $output_file" EXIT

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
ONLY WORK ON A SINGLE FEATURE FROM THE PRD AT A TIME.
IF, while implementing the feature you notice that the backlog task is complete, output <promise>COMPLETE</promise> and exit.
" 2>&1 | tee "$output_file"

    echo ""
    echo "----------------------------------------"
    echo "Sprint $i complete"
    echo "----------------------------------------"

    # Check for completion signal
    if grep -q "<promise>COMPLETE</promise>" "$output_file"; then
        echo ""
        echo "========================================"
        echo "BACKLOG COMPLETE - Exiting Ralph loop"
        echo "========================================"
        exit 0
    fi

    # Show staged changes and ask for commit approval
    echo ""
    echo "========================================"
    echo "COMMIT APPROVAL REQUIRED"
    echo "========================================"
    echo ""
    echo "Staged changes:"
    git status --short
    echo ""

    read -p "Commit these changes? [y/N] " confirm
    if [[ $confirm == [yY] || $confirm == [yY][eE][sS] ]]; then
        # Extract commit message from output or use default
        commit_msg=$(grep -A1 "commit message" "$output_file" | tail -1 | sed 's/^[`]*//' | sed 's/[`]*$//' || echo "feat: implement backlog item from ralph sprint $i")
        if [ -z "$commit_msg" ] || [ "$commit_msg" == "commit message" ]; then
            commit_msg="feat: implement backlog item from ralph sprint $i"
        fi

        git commit -m "$commit_msg

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
        echo "Committed!"
    else
        echo "Skipped commit. Changes remain staged."
    fi
done

echo ""
echo "========================================"
echo "Completed $iterations sprints"
echo "========================================"
