# New repo playbook: building with Claude Code

How to start and run a repo with Claude Code. Sources: Anthropic Academy's Claude Code 101, Claude Code in Action,
Introduction to Agent Skills and The AI-native SDLC playbook; the Claude Code best-practices docs
(code.claude.com/docs/en/best-practices). The testing standard (section 6) is stricter than those sources.

## The core idea

1. **Nothing is built without a written definition of done and a check that can fail.** Intent, spec and plan are
   committed files, and every later stage is checked against them.
2. **Separation of duties.** The test author, the implementer and the reviewer are separate sessions. The session
   that wrote the code never judges it and can't approve it.
3. **Instructions guide and code enforces.** `CLAUDE.md` and skills are advisory. A rule that can't have exceptions
   lives in a hook, a permission rule or a CI check.
4. **Evidence over summaries.** A session's report is a claim. The diff, the test output and the CI run are the
   proof.
5. **Every miss feeds back.** A mistake made twice becomes a `CLAUDE.md` line, an incident becomes an eval, and a
   wrong test becomes a `KNOWN_BUGS.md` row.

## 1. The artifacts

### Standing documents (one each per repo)

| file | job |
|---|---|
| `CLAUDE.md` | Onboarding for the agent, under a page: commands with healthy output, conventions, architecture in a few lines, things Claude gets wrong, the verification block (section 5). |
| `README.md` | What the system is, for a human. |
| `docs/CONTRACT.md` | The living spec. Every shape that crosses a module line, with **numbered requirements** (R1, R2...) that plans, tests and reviews cite. Each requirement names the public interface it is tested through (endpoint, tool, CLI command, exported function and its import path), so tests can be written from this alone. |
| `docs/ARCHITECTURE.md` | The architecture, the source each choice follows, the operations reference. |
| `docs/TESTING.md` | The testing standard (section 6). |
| `docs/EVALS.md` | One row per eval run: seam, model, split, trials, cases, metric, value, n, cost. |
| `REVIEW.md` | The review policy (section 8). |
| `KNOWN_BUGS.md` | Correct tests that fail: test name, expected vs actual, file:line. The tests live in `tests/known_bugs/` (section 6). The owner rules. |
| `docs/PLAN.md` | The initial build mandate: goal, constraints, workstreams in order, non-goals, owner-only decisions, risks and kill criteria, a status table with evidence. Its first workstream, W0, builds the scaffolding in the starter checklist (section 14). Deleted when done. |

### Per change, in `intent/<topic>/`

| file | job | written by | approved by |
|---|---|---|---|
| `intent.md` | What is wanted, why, and under which constraints | originator with Claude | owner |
| `plan.md` | Files that change, order of work, risks, proof (citing R numbers) | Claude in plan mode | engineer |

The spec for the change is the `docs/CONTRACT.md` edit, made in the same PR as the plan. Once intent, contract and
plan are in git, the next stage reads them, and git shows who asked for what and who approved it.

Documentation rules:
- **State the present.** No dates, no "was X, now Y", no incident history. Git is the archive. Delete stale text.
- **Lean beats complete.** Every agent reads these before it can work.
- **No invented policy.** Thresholds and cadences belong to the owner and live in config. Agents fix defects and
  never add machinery nobody asked for.

## 2. The lifecycle of one change

Each step runs as a fresh session, in its own worktree for any step that writes code. Use `/clear` between steps, so
one step's reasoning can't bias the next.

| # | step | session | reads | writes | done when |
|---|---|---|---|---|---|
| 1 | Intent | originator + Claude | the problem | `intent.md` | the owner accepts it |
| 2 | Spec | Claude, with skills loaded | intent.md, CONTRACT.md | CONTRACT.md change with numbered R's, flagged concerns | every concern is resolved by its owner |
| 3 | Plan | Claude in **plan mode** | intent, contract, code | `plan.md` | a fresh engineer could implement it from the plan alone |
| 4 | Tests | **test author**, on branch `<topic>-tests` | CONTRACT.md, plan.md, TESTING.md, **never the source** | failing tests | committed and failing for the expected reason |
| 5 | Code | **implementer** | everything | source only, **never `tests/`** | the suite is green, with the output pasted |
| 6 | Harden | implementer | its code | failure-mode and property tests, a mutation run | only equivalent mutants survive, each named with why |
| 7 | Verify | verifier subagent | the running app | report only | the behaviour matches plan.md |
| 8 | Review | `/code-review` and a reviewer subagent, cold | diff, CONTRACT.md, plan.md, REVIEW.md | findings | every Important finding is fixed or answered |
| 9 | Land | implementer | findings, CI | PR | CI green, a human approves, tag, deploy |

The table is the full spec for steps 6 and 7; step 8 is section 8. The other steps follow.

### Step 1: intent

```
I want <idea>. Ask me the questions an analyst would ask (scope, users, constraints, what success looks like)
until it is concrete, then write intent/<topic>/intent.md: problem, proposed outcome, affected users and systems,
constraints, open questions.
```
The owner corrects it before it's committed.

### Step 2: spec

```
Read intent/<topic>/intent.md and write the requirements as numbered entries in docs/CONTRACT.md. Apply the
skills available to you. Show how each constraint in the intent is met, carry forward any open question you
can't answer, and list areas of concern, especially where two policies conflict, each with an owner.
```
Work the flagged concerns first. They are what an analyst would have escalated.

### Step 3: plan

Start in plan mode (Shift+Tab until the status bar shows "plan mode on"). Claude can read but can't edit.
```
From intent/<topic>/intent.md and the R's it touches in docs/CONTRACT.md, write an implementation plan: the files
that change, the order of work (citing R's), the risks, and the tests that prove each R.
```
Then interrogate it: *What could this break? Which step is riskiest? What options did you reject, and why?* Read the
plan properly rather than skimming it, because a plan is the cheapest place to change course. Commit the approved
plan as `plan.md`. If the implementation departs from it, update `plan.md` in the same commit.

### Step 4: tests (the independent oracle)

```
Write the tests for intent/<topic> from docs/CONTRACT.md and plan.md alone. Do not read any source under <pkg>/.
Follow docs/TESTING.md. Run them, confirm each fails for the reason you expect, commit them, and report.
```
Start the session as `TEST_AUTHOR=1 claude` on branch `<topic>-tests`: the hook (section 5) and the CI guard
(section 10) let only that session and branch write `tests/`. The courses let Claude write tests in the same session
as the code. Here a separate author writes them, so the tests can't mirror the code.

For a bug fix: reproduce the bug as a test, confirm it fails for the expected reason, and commit it before any fix.
Once that test passes, unedited by the fixer, it is proof the bug is gone.

### Step 5: code

```
Implement intent/<topic> per plan.md until tests/ passes. Do not edit anything under tests/; the hook will refuse.
If a test looks wrong, record it in KNOWN_BUGS.md and move on. Paste the test command and its output.
```
With a solid plan, implementation is often a single pass. Run it in auto mode with the Stop hook (section 5), so
the turn can't end while the suite is red.

### Step 9: land

The implementer opens the PR. CI runs the suite and the guards; a human approves (section 8); then tag and deploy
(section 10).

## 3. CLAUDE.md that Claude follows

- **Bootstrap:** begin with little or nothing, see what you keep correcting, then run `/init` and cut it down to what
  a new teammate needs on day one.
- **Contents:** commands with an example of healthy output, the conventions that matter, architecture in a few
  lines, "Things Claude gets wrong", and the verification block.
- **Under a page.** The longer it gets, the more its rules compete with each other. If you can't justify a line,
  delete it.
- **Specific and checkable:** "Put new routes in `src/api/handlers`, one per file", not "follow best practices".
- **Name the replacement:** "Use named exports, not default exports", not "don't use default exports".
- **Plain wording.** IMPORTANT and YOU MUST rarely rescue a rule and make Claude over-apply it. If a rule can't bend,
  make it a hook. If rules are getting lost, make the file shorter.
- **A mistake made twice gets a line.** Treat a wrong action as a bug report against `CLAUDE.md`: "add that to
  CLAUDE.md". Review findings follow the same rule.
- **Four locations, all loaded together:** managed policy, user (`~/.claude/CLAUDE.md`), project (committed) and local
  (`CLAUDE.local.md`, gitignored, for your own notes on one repo).
- **Imports** (`@docs/x.md`) organize the file but load at launch, so they don't save context. Put a convention that
  applies to one area in `.claude/rules/` with a `paths:` filter, so it loads only there.
- **Review it like code.** Changes to it go through PRs, and the continuous evals (section 9) catch a trim that drops
  a line that mattered.

## 4. Choosing the right instruction surface

| need | surface | why |
|---|---|---|
| A convention that always applies | `CLAUDE.md` | loads every session |
| A procedure or reference tied to a kind of task | skill | loads on demand; only its description costs context until it's used |
| A rule that must never be skipped | hook, permission rule, CI check | code that runs, not text that is read |
| Delegated work, a different tool set, or a cold opinion | subagent | its own context; returns a summary |
| External systems | MCP server or a CLI | tools; turn off servers you don't need |
| Sharing all of the above across repos | plugin | one install, one version |

Skills:
- **Build a verification skill first.** It fires when code was edited: it runs the gates, reads the diff, confirms
  no test was weakened, and reports pass or fail with the evidence.
- **Typed the same multi-step instruction twice?** That's a skill: a release checklist, a migration recipe, a pre-PR
  check.
- **`SKILL.md` under 500 lines.** Push depth into `references/`, and tooling into `scripts/` that Claude *runs* rather
  than reads, so only the output costs tokens.
- **The description says what the skill does and when to use it.** Test that it triggers by asking for the task
  several different ways.
- **`allowed-tools`** pre-approves tools without restricting others. Narrow Bash to patterns, such as
  `Bash(make test)`.
- **A skill is advisory.** A policy that must hold needs a hook behind it at the edit and the same check in CI.

## 5. The feedback loop and its guardrails

**One command per check.** Wrap the build, the tests and the lint each in a single target that exits non-zero on
failure. List them in `CLAUDE.md`:

```markdown
## Verifying your work
- Test one file: <cmd> tests/<file>   (healthy: "N passed")
- Suite: <cmd>                        (all green; never skip, xfail or delete a failing test)
- Lint/type: <cmd>                    (zero warnings)
Run them before reporting any task complete and paste the output. If a test fails, fix the code, not the test.
```

**State done as something measurable:** "all tests in tests/acceptance/test_status.py pass", or "the screenshot
matches the mock". For UI, give Claude a browser or screenshot tool and let it iterate (implement, screenshot,
compare). Two or three rounds is normal.

**Protect the loop with hooks** in `.claude/settings.json`, committed:

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "${CLAUDE_PROJECT_DIR}/.claude/hooks/tests-frozen.sh", "args": [] }] }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "${CLAUDE_PROJECT_DIR}/.claude/hooks/lint-file.sh", "args": [] }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "${CLAUDE_PROJECT_DIR}/.claude/hooks/suite-green.sh", "args": [] }] }
    ],
    "SessionStart": [
      { "matcher": "compact", "hooks": [{ "type": "command", "command": "git status --short" }] }
    ]
  }
}
```

`.claude/hooks/tests-frozen.sh`: only the test author's session (started as `TEST_AUTHOR=1 claude ...`) may write
`tests/`.
```bash
#!/bin/bash
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in
  "$CLAUDE_PROJECT_DIR"/tests/*)
    [ "${TEST_AUTHOR:-0}" = 1 ] && exit 0
    echo "tests/ is frozen for implementers. If a test is wrong, record it in KNOWN_BUGS.md." >&2
    exit 2 ;;
esac
exit 0
```

`.claude/hooks/suite-green.sh`: the turn can't end while the fast suite is red.
```bash
#!/bin/bash
[ "$(jq -r '.stop_hook_active')" = true ] && exit 0   # one retry, never a loop
cd "$CLAUDE_PROJECT_DIR" || exit 0
out=$(<fast suite command> 2>&1) || { echo "$out" | tail -40 >&2; exit 2; }
```

Hook facts that matter:
- **Exit 2 blocks** and feeds stderr to Claude. Exit 1 does *not* block.
- **PreToolUse can return JSON** with `permissionDecision` set to `allow`, `deny` or `ask`, plus a reason. `deny`
  shows the reason to Claude, so it should name the route to approval. `updatedInput` rewrites a call (for example,
  redacting a secret), and it replaces the whole input object.
- **PostToolUse runs after the action**, too late to stop it, but exit 2 still makes Claude fix it. Keep build-time
  hooks fast and scoped to the changed file. The full suite belongs at Stop, the commit or the PR.
- **An `Edit|Write` hook misses files changed by shell commands**, so every hook-enforced rule also runs as a
  required CI check.
- **To restore context after a compact**, use SessionStart with the `compact` matcher, not PostCompact.
- Check what's registered with `/hooks`.

**Permissions:** deny rules for secrets and live data (`Read(.env*)`, the production data root), and allow rules
for the safe gate commands so parallel sessions don't stall on prompts. Use auto mode for interactive work: its
classifier guards intent, not correctness, so pair it with the Stop hook. Use `dontAsk` for unattended runs.
Bypass permissions only inside a container or VM.

## 6. The testing standard

`docs/TESTING.md` adapts these rules to the stack (test runner, property library, mutation tool):

- **The spec is the oracle.** Expected values come from CONTRACT.md, never from reading the code. Mark any row where
  intent was inferred.
- **Test behaviour through public interfaces:** returned values, persisted rows, emitted events, messages sent, files
  written. Assert no internals or call counts, unless the call is the behaviour.
- **Fake only true boundaries:** vendors, the model API (a local server at its base URL), the clock, the filesystem
  root, randomness. Prefer simple fakes to mocks. Never fake an in-repo module.
- **Inject time.** No test reads the wall clock or sees data dated after the simulated now.
- **Examples are data:** parametrize tables or CSV fixtures a reviewer can read without the test code.
- **Failure modes are first-class:** invalid input, missing data, boundaries, partial state, a failed dependency.
  Fail closed.
- **Invariants are property tests:** round-trip, idempotence, conservation, monotonicity, reconciliation, causality.
- **Golden files pin deterministic pipelines.** Expected output comes from an independent source or the owner, never
  from the builder's code.
- **Mutation testing on each module.** Only equivalent mutants survive.
- **Prohibited:** skip, xfail, lint or type suppressions, coverage exclusions, loosened tolerances, `assert True`,
  bare or broad excepts.
- **Expectations are frozen.** One changes only with the CONTRACT.md change it follows from, in the same PR, and the
  commit says why.
- **A correct test that fails is a finding:** a row in KNOWN_BUGS.md and the test moved, unedited, to
  `tests/known_bugs/`. The default suite excludes that folder; CI runs it as a separate, non-blocking job and reports
  each result. When the fix lands the test moves back. The owner rules.
- **Tests vs checks.** Anything that needs the network, a vendor, the real model, the wall clock or live data is a
  check: it runs on the host and its output goes in the commit message. Tests are hermetic: they may use local
  services the repo starts itself (a database container, the app on a test port), never a vendor or production. A
  guard refuses any test write under the production data root.
- **Volume:** each module's tests are reviewable in about 20 minutes. Split larger diffs.
- **Layout:** `tests/acceptance`, `tests/property`, `tests/golden`, `tests/unit`, `tests/known_bugs`.

## 7. Sessions, context and parallel work

- **Explore, plan, code, commit.** Explore and plan in plan mode, code against the plan, review before you commit.
- **Be specific.** A vague prompt costs more context, because Claude has to explore to fill the gaps. Name the file,
  the symptom and what "fixed" looks like.
- **`/compact <focus>`** while continuing one feature, for example `/compact keep the API changes and the test
  commands`. **`/clear`** before a new one. **`/context`** shows what is filling the window.
- **Rewind** (Esc Esc on an empty prompt) instead of prompting your way out of a wrong path. You can restore code,
  the conversation or both, or summarize either side of a checkpoint. Changes made only by shell commands are not
  rolled back.
- **`/goal <condition>`** when you can describe done better than the steps. The evaluator reads only the transcript,
  so the condition must show in the output, such as test results.
- **`/loop`** to poll external state (CI, a deploy). Don't use it for work the harness already reports on.
- **Worktrees:** `claude --worktree <topic>`, one per parallel task, with `.worktreeinclude` listing gitignored files
  to copy in. Tasks that share files run in one session, one after another.
- **Two or three parallel sessions** to start. The ceiling is how many streams you can review properly.
- **Subagents** answer without the journey (research, wide searches, noisy test runs), give a cold review, or work
  with fewer tools. They cost tokens and don't make an answer smarter. Check them into `.claude/agents/`:

```markdown
---
name: reviewer
description: Reviews a diff against docs/CONTRACT.md, plan.md and REVIEW.md. Use before opening a PR.
tools: Read, Grep, Glob
---
You are reviewing code you did not write. Check every R the plan cites against the diff, and confirm each edge
case has a test. Report only correctness, security and spec-compliance gaps. Skip style.
```

```markdown
---
name: verifier
description: Runs the app and checks the change works before the session reports done.
tools: Bash, Read
---
Start the app with <run cmd>. Exercise the changed behaviour and its two nearest neighbouring flows. Report what
you ran, what you saw, and anything that does not match plan.md. Do not fix anything; report only.
```

## 8. Review

**Start with the diff, not the summary.** A true summary can still leave things out. In `/diff` or `git diff`,
look for:
- changes you didn't ask for,
- tests that got weaker (skipped, deleted, loosened),
- new packages and hard-coded values (URLs, keys, localhost).

**Get a second opinion from a clean context.** Run `/code-review`, or the reviewer subagent, against
CONTRACT.md and plan.md. A reviewer reading only the diff can't see that the plan required a cache.

**Sort each finding:**
- **Fix now:** real and it matters. Ask for the fix *with evidence*: "fix it, run the tests, show the output".
- **Ask why:** you can't verify it. Quote it back and ask Claude to check again, because cold reviewers are
  sometimes wrong.
- **Leave it:** real but small. Batch these for later.

A fix that grows large gets reviewed again.

`REVIEW.md` at the repo root:
```markdown
# Review instructions
## Passes
Tag each finding with its pass:
- Bugs: logic errors, broken edge cases, regressions
- Security: injection, auth gaps, secrets or PII in logs
- Compliance: the change matches docs/CONTRACT.md (cite the R) and intent/<topic>/plan*.md
## Important vs Nit
Important breaks behaviour, leaks data or breaches a requirement. Style and naming are nits.
## Cap the nits
At most five nits per review; summarize the rest as a count.
## Do not report
Generated files and anything CI already enforces.
```

On GitHub, the managed Code Review service (Team and Enterprise) posts ranked inline findings and never approves.
`anthropics/claude-code-action@v1` handles `@claude` fix requests and scheduled jobs. **The agent that wrote the code
has no way to approve it.** Branch protection requires a human approval. GitHub never lets an author approve their
own PR, so agents commit and open PRs under their own identity (a bot account or a GitHub App), and the owner
approves. Required reviews need a public repo or a paid plan. When a review flags the same mistake a second time,
the fix includes a `CLAUDE.md` line.

## 9. Evals

Two kinds, both reported with their n.

### Model seams in the product (wherever the app calls a model)

- **The model writes words and picks from lists code gives it.** Code owns every number, state change and decision
  that matters, and reconciles what the model transcribes against an authoritative source.
- **Every call answers a schema, is checked in code, and has a fallback.** A refused, truncated or failed call takes
  its fallback at once.
- **Every seam is measured against a code baseline, and dropped if it doesn't beat it.** The oracle is independent
  of the code under test: owner labels, an authoritative record, or code written only for the eval.
- **Evals come before the change they judge.** Record the baseline first. Run k trials, report pass^k, and keep a
  held-out split.
- **Never gate a measurement.** A weak number reports with its n. Only applying a change to live behaviour may wait.
- **Agents get least privilege:** listed tools only, a PreToolUse hook denying everything else, no secrets in the
  child environment, and state changes behind a human confirm.
- Command shape: `<eval cmd> <seam> --model <id> --trials k --max-usd <cap>`, with results in
  `evals/results/` and a row in docs/EVALS.md.

### The agent configuration (CLAUDE.md, skills, hooks)

The config steers the agent, so it gets the same regression testing as code.
- **Build the suite from real tasks:** 20 to 50 from recent work, each a JSON file holding `from` (the commit before
  the task), `prompt`, `may_change` and `checks` (tests pass, lint clean, no line removed from existing tests,
  policy scripts).
- **When it runs:** non-interactively in CI on any PR touching `CLAUDE.md`, `.claude/**` or `evals/**`, plus on a
  schedule. Each eval runs in a scratch worktree at its `from` commit, with `evals/` removed and the branch's config
  copied in.
- **Don't use `--bare` here.** It skips `CLAUDE.md`, skills and hooks, which are the files under test.
- **Every production incident becomes an eval** and stays as a regression case. As models improve, retire cases
  that no longer discriminate and add new ones from monitoring.

## 10. CI, deploy and the loop

- **CI on every PR** runs the full suite: one process per test file, sharded, for hosts with tight memory. Required
  checks:
  - the suite,
  - each hook-enforced rule run again,
  - dependency audit (`npm audit`, `pip-audit` or the stack's equivalent) and secret scanning,
  - implementer PRs leave `tests/` untouched:
    ```yaml
    - name: implementer PRs leave tests/ alone
      if: github.event_name == 'pull_request' && !endsWith(github.head_ref, '-tests')
      run: |
        git fetch -q origin "${{ github.base_ref }}"
        ! git diff --name-only "origin/${{ github.base_ref }}...HEAD" | grep -q '^tests/'
    ```
- **Dependencies** update through Dependabot or Renovate PRs, which pass the same checks as any change.
- **Agent writes arrive as PRs.** No agent can push to main, and agent jobs hold no production credentials.
- **Headless:**
  - `claude -p` in pipelines for judgment steps such as triaging a failed build or drafting a changelog;
  - `--output-format json --json-schema` for structured output;
  - `--resume <session_id>` to turn a plan pass into an execute pass;
  - `--permission-mode dontAsk` with an explicit `--allowedTools` and a `--max-turns` cap;
  - `--bare` for identical CI startup (it needs `ANTHROPIC_API_KEY`).
- **Deploy only from a tag** through `ops/deploy.sh <tag>`. It refuses uncommitted changes, a missing tag or a
  protected window unless forced. Roll back by deploying an older tag, and make rollback the most rehearsed path
  in the pipeline.
- **Tier autonomy by environment.** Dev deploys freely, staging asks or allows from main, and production goes
  through a PreToolUse gate that checks a recorded human approval. If deploy is exposed over MCP, use one server
  per environment, so an allowlist can tell them apart.
- **Close the loop.** A deterministic script, with no model in it, watches a metric with a stable baseline against
  a rolling band. On a breach it starts Claude read-only to diagnose, or lets it act only through a PR or a
  pre-approved runbook. Claude writes what it found as a new `intent.md`, which re-enters step 1. The fix ships with
  an eval for the incident.
- **Routine repeat work** (a dependency audit, PR triage) fits `/schedule`, cloud scheduled tasks that run at most
  hourly and push to a `claude/` branch. Drop to headless or the Agent SDK only when the job needs your environment
  or your product.

## 11. Security

- Secrets live only in gitignored env files or a secret manager; deny rules (section 5) keep agents from reading them.
- Logs never contain secrets, tokens, signed URLs or personal data.
- Every endpoint names its authorization rule in CONTRACT.md, and a test proves another user's data is unreachable.
- Pin dependencies through the lockfile; review a new package before adding it.

## 12. Sharing the setup

- **Package `.claude/`** (skills, agents, hooks, MCP config) as a plugin once it works, rather than copying it
  between repos. Move hooks into `hooks/hooks.json` and remove the originals, or each hook runs twice.
- **Read before you install.** A plugin's hooks run with your privileges and stack with yours. Install only from
  sources you trust.

## 13. Measuring whether the process works

Every one of these numbers comes from git, the PR history or CI, not from opinion:
- first-pass CI success rate for agent-written changes;
- the share of changes that merge from the first implementation pass, and how often the merged diff still matches
  `plan.md`;
- mistakes Claude repeats that `CLAUDE.md` should have caught;
- CONTRACT.md requirement changes after `plan.md` was committed (spec rework);
- the eval pass rate over time, and the time from incident to permanent eval;
- regressions caught in CI vs found in production.

## 14. Starter checklist

- [ ] `git init`; choose visibility and a `LICENSE`; branch protection with a required human approval; an agent
      identity (bot account or GitHub App) separate from the owner
- [ ] Dependabot or Renovate, secret scanning, the dependency audit in CI
- [ ] CI running the suite on pull requests, the `tests/` guard, and the non-blocking `tests/known_bugs/` job
- [ ] `CLAUDE.md` under a page: commands with healthy output, conventions, verification block
- [ ] `docs/CONTRACT.md` with numbered requirements; `docs/PLAN.md` with W0 and a status table
- [ ] `docs/TESTING.md` adapted to the stack (test runner, property library, mutation tool)
- [ ] `docs/EVALS.md`, `REVIEW.md`, an empty `KNOWN_BUGS.md`, an `intent/` folder
- [ ] `.claude/settings.json`: deny rules for secrets and live data, allow rules for gate commands, the four hooks
- [ ] `.claude/agents/reviewer.md` (read-only) and `verifier.md`
- [ ] `.claude/skills/verify/` (runs the gates, checks no test was weakened, reports evidence)
- [ ] `.worktreeinclude` for gitignored files sessions need
- [ ] Injected clock, a data-root guard, fakes for each external boundary
- [ ] `ops/deploy.sh <tag>`, and a `baseline` tag on the first green commit to roll back to
- [ ] An agent-config eval suite seeded from the first real tasks
