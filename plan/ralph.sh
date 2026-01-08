set -e

if [ -z "$1" ]; then
    echo "Usage: $0 <iterations>"
    exit 1
fi

iterations=$1

for i in $(seq 1 $iterations); do
    echo "Iteration $i"
    echo "--------------------------------"
    result=$(claude --permission-mode acceptEdits -p "@backlog.json @progress.txt \
1. Find the highest priority feature to work on and work only on that feature. \
This feature should be the one that has the highest priority and impact after considering dependencies. \
2. Check that the implementation meets the acceptance criteria defined in the @backlog.json file. \
3. Check that the type checks pass via npm run validate, that the unit tests pass via the npm test command. Write unit tests if they do not exist. \
4. Update the @backlog.json with the work that was done. \
5. Append your progress to the @progress.txt file. \
Use this chance to leave a note for the next person or agent working on the codebase. \
6. Make a github commit of the feature. \
ONLY WORK ON A SINGLE FEATURE FROM THE PRD AT A TIME. \
IF, while implementing the feature you notice that the backlog task is complete, output <promise>COMPLETE</promise> and exit. \
")
    echo "$result"
    echo "--------------------------------"

    if [[ $result == *"<promise>COMPLETE</promise>"* ]]; then
        echo "PRD complete, exiting."
        exit 0
    fi
done