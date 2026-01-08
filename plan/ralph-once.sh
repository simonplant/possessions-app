set -e

claude --permission-mode acceptEdits -p "@backlog.json @progress.txt \
1. Find the highest priority feature to work on and work only on that feature. \
This feature should be the one that has the highest priority and impact - not the first in the list. \
2. Check that the implementation meets the acceptance criteria in the @backlog.json file. \
3. Check that the type checks pass via npm run validate, that the unit tests pass via the npm test command. Write unit tests if they do not exist. \
4. Update the @backlog.json with the work that was done. \
5. Append your progress to the @progress.txt file. \
6. Make a github commit of the feature. \
ONLY WORK ON A SINGLE FEATURE AT A TIME. \
IF, while implementing the feature you notice that the PRD task is complete, output <promise>COMPLETE</promise> and exit. \
"