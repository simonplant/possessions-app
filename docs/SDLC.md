# SDLC for Claude Code

Solo owner (Simon). Speed and correctness over process. Applies to every repo; the repo's `CLAUDE.md` supplies
every `<placeholder>` (commands, paths, stack).

## Principles

1. **Done is written and checkable.** No build starts without a definition of done and a check that can fail.
2. **The writer never judges.** On large changes tests, code and review come from separate contexts. On every
   change Claude never approves or merges its own work; Simon does.
3. **Text guides, code enforces.** `CLAUDE.md` and skills are advisory. A rule with no exceptions lives in a hook,
   permission rule or CI check — and CI repeats every hook rule, since `Edit|Write` hooks miss shell edits.
4. **Evidence, not summaries.** A report is a claim; the diff, test output and CI run are proof. Paste them.
5. **Every miss feeds back.** A mistake made twice → a `CLAUDE.md` line. An incident → an eval. A correct test that
   fails → a `KNOWN_BUGS.md` row.
6. **Docs state the present.** No dates, "was X, now Y" or history — git is the archive. Delete stale text. Lean
   beats complete.
7. **No invented policy.** Thresholds and cadences are Simon's and live in config. Fix defects; add no unrequested
   machinery.

## Size the change first

| size | examples | path |
|---|---|---|
| Trivial | typo, config value, one-liner | fix → gates → paste output |
| Small | one module, behaviour already clear | failing test, committed → fix → gates → diff check + `/code-review` |
| Large | new feature, cross-module, unclear behaviour, data or security risk | full lifecycle below |

A bug fix at any size starts with a test reproducing it, committed failing for the expected reason before any fix.
Passing unedited by the fixer, it proves the fix. Test freezing (hook + CI guard) applies to large changes only.

## Lifecycle (large changes)

Fresh context per step (`/clear` or a new session); a worktree for each step that writes code. Artifacts live in
`intent/<topic>/`; the spec is the `docs/CONTRACT.md` edit, in the same PR as the plan.

| # | step | who | reads | writes | done when |
|---|---|---|---|---|---|
| 1 | Intent | Claude + Simon | the problem | `intent.md` | Simon accepts it |
| 2 | Spec | Claude, skills loaded | intent, CONTRACT | CONTRACT edit with numbered R's; concerns flagged | every concern resolved by Simon |
| 3 | Plan | Claude, **plan mode** | intent, contract, code | `plan.md` | a fresh session could implement from it alone |
| 4 | Tests | **test author** | CONTRACT, plan, Testing standard, `docs/TESTING.md` — **never source** | failing tests | committed, each failing for the expected reason |
| 5 | Code | **implementer** | everything | source only, **never `<test-dir>`** | suite green, output pasted |
| 6 | Harden | implementer | its code | failure-mode and property tests; mutation run | only equivalent mutants survive, each named with why |
| 7 | Verify | `verifier` subagent | running app | report only | behaviour matches plan |
| 8 | Review | `/code-review` + `reviewer` subagent, cold | diff, CONTRACT, plan, REVIEW.md | findings | every Important fixed or answered |
| 9 | Land | implementer | findings, CI | PR | CI green, Simon approves, tag, deploy |

1. **Intent.** Ask Simon an analyst's questions (scope, users, constraints, what success looks like) until concrete.
   Write: problem, outcome, affected users and systems, constraints, open questions. Simon corrects before commit.
2. **Spec.** Turn intent into numbered requirements (R1, R2…) in `docs/CONTRACT.md`. Show how each constraint is met,
   carry forward unanswered questions, list concerns — especially conflicting policies. Resolve concerns first.
3. **Plan.** Files that change, order of work citing R's, risks, the test proving each R. Per module: behaviour
   tables (inputs → expected, edge and failure cases, inferred rows marked), invariants, golden cases, each faked
   boundary and its interface. Answer before commit: what
   could this break, which step is riskiest, which options were rejected and why. The plan is the cheapest place to
   change course. If implementation departs from it, update `plan.md` in the same commit.
4. **Tests** never see source, so they can't mirror it. Commit them on branch `<topic>-tests`.
5. **Code** runs as `FREEZE_TESTS=1 claude` on branch `<topic>-impl`, in auto mode with the Stop hook; a test that
   looks wrong goes to `KNOWN_BUGS.md`. With a solid plan this is usually one pass.

## Instruction surfaces

| need | surface |
|---|---|
| Convention that always applies | `CLAUDE.md` (loads every session) |
| Convention for one area | `.claude/rules/*.md` with `paths:` (loads only there) |
| Procedure or reference for a kind of task | skill (only its description costs context until used) |
| Rule that can't be skipped | hook, permission rule, CI check |
| Delegated or noisy work, restricted tools, a cold opinion | subagent (own context, returns a summary) |
| External system | MCP server or CLI (disable unused servers) |
| Same setup across repos | plugin |

**`CLAUDE.md`:** under a page — length makes rules compete. Contents: commands with healthy output, conventions that
matter, architecture in a few lines, "Things Claude gets wrong", the verification block. Bootstrap with `/init`, cut
to day-one essentials, grow from repeated corrections. Rules are specific and checkable ("new routes in
`src/api/handlers`, one per file") and name the replacement ("use named exports"). Plain wording: IMPORTANT/MUST
causes over-application — a rule that can't bend becomes a hook; lost rules mean the file is too long. Every line
justifies itself or goes. Managed, user (`~/.claude/CLAUDE.md`), project and `CLAUDE.local.md` (gitignored, personal
notes for one repo) all load together. `@imports` load at launch and save no context. Edits go through PRs.

**Skills:** build the verify skill first. An instruction typed twice becomes a skill (release, migration, pre-PR).
`SKILL.md` under 500 lines; depth in `references/`, tooling in `scripts/` that Claude runs, not reads. The
description says what and when; test triggering by phrasing the task several ways. `allowed-tools` pre-approves
without restricting — narrow Bash to patterns like `Bash(make test)`. A skill-stated policy needs a hook and a CI
check behind it.

## Feedback loop

One command per check (build, test, lint), each exiting non-zero on failure. Every `CLAUDE.md` carries:

```markdown
## Verifying your work
- Test one file: <cmd> <test-dir>/<file>   (healthy: "N passed")
- Suite: <cmd>                             (all green; never skip, xfail or delete a failing test)
- Lint/type: <cmd>                         (zero warnings)
Run before reporting any task complete and paste the output. A failing test means fix the code, not the test.
```

Done is measurable: "all tests in `<test-dir>/acceptance/test_status.py` pass", "screenshot matches the mock". For UI,
use a browser or screenshot tool and iterate (implement → screenshot → compare); two or three rounds is normal.

## Testing standard

Goal: tests that catch a wrong implementation, in a form Simon can review. The rules block the ways agent-written
tests fail: mirroring the code, happy-path bias, over-mocking, blessed regressions, gate weakening, green-but-wrong,
no independent oracle, no end-to-end net, hidden nondeterminism, unreviewable volume. The repo's `docs/TESTING.md`
holds only its stack: commands per layer, property library, mutation tool, each boundary's fake and guard.

- **Spec is the oracle.** Expected values come from CONTRACT and the plan's tables, never from reading code. Mark rows
  where intent was inferred and get Simon's confirmation.
- **Behaviour through public interfaces:** return values, persisted rows, emitted events, messages, files. No
  internals or call counts unless the call is the behaviour (charging a card, sending a message).
- **Fake only true boundaries:** vendors, the model API (local server at its base URL), clock, filesystem root,
  randomness. Simple fakes over mocks. Never fake the unit under test or an in-repo module. Design for it: inject
  clock, randomness and external dependencies through interfaces, never by patching internals.
- **Deterministic:** inject time, seed randomness, isolate tests. No test depends on the wall clock, network, test
  order, or data dated after simulated now.
- **Examples are data:** parametrized tables or CSV/JSON fixtures readable without the test code.
- **Failure modes are first-class:** every public function or endpoint is tested for invalid input, missing data,
  boundaries, partial state, failed dependency. Fail closed (reject, raise, explicit error), never a silent default.
- **Invariants are property tests:** round-trip, idempotence, conservation, monotonicity, reconciliation, causality.
- **Golden files pin deterministic pipelines,** compared exactly; expected output from an independent source or
  Simon, never written or regenerated from the builder's code.
- **Mutation testing per module:** report the score and survivors; only equivalent mutants survive, each named with
  why. No tool for the stack → say so.
- **Prohibited:** skip/disable and xfail markers; lint, type or coverage suppressions in test or production code;
  loosened tolerances; assertions that can't fail (`assert True`, a mock returning what it was told); catch-all
  excepts in tests or the code they cover.
- **Expectations are frozen.** One changes only with the CONTRACT change it follows from, same PR, commit says why.
- **A correct failing test is a finding** — code bug or wrong expectation; Claude doesn't decide which. Edit neither
  test nor code to pass it (unless the task is that fix). Move it unedited to `<test-dir>/known_bugs/` (excluded from
  the default suite), add a `KNOWN_BUGS.md` row (name, expected vs actual, file:line), report it; Simon rules.
- **Tests vs checks.** Network, real model, wall clock or live data make it a check: runs on the host, output goes in
  the commit message. Tests are hermetic; a guard refuses test writes under the production data root.
- **Small:** each module's tests reviewable in ~20 minutes; tables over code; delete tests that assert nothing.
  Commit per module; the message states tests added, deleted and rewritten, plus the mutation score.
- **Layout:** `<test-dir>/{acceptance,property,golden,unit,known_bugs}`.
- **Stop and ask** when behaviour is ambiguous or undocumented, a correct test needs a production change, a boundary
  can't be faked without refactoring, a module has no clear public interface, or two expectations conflict.

**Existing codebase:** first a read-only audit in `TEST_AUDIT.md` — every test classed keep/rewrite/delete with the
failure mode above that justifies it; per module the lifecycle step-3 tables, inferred rows marked; suspected bugs with
evidence; baseline pass/fail counts and mutation score per module. Stop for Simon's approval. Then rewrite one
module at a time (failure-mode and property tests, mutation, commit) without touching production code. Close the
audit with tests added/deleted/rewritten, mutation before/after, `KNOWN_BUGS.md`, behaviour still unpinned, and
golden cases awaiting Simon.

## Sessions and context

- **Explore → plan → code → commit.** Explore and plan in plan mode; code against the plan; review before commit.
- **Be specific:** name the file, the symptom, what "fixed" looks like. Vagueness costs context in exploration.
- `/compact <focus>` within a feature; `/clear` before a new one; `/context` shows what fills the window.
- **Rewind** (Esc Esc) instead of prompting out of a wrong path: restore code, conversation or both, or summarize
  from a checkpoint. Files changed only by shell commands are not rolled back.
- `/goal <condition>` when done is clearer than the steps; its evaluator reads only the transcript, so the condition
  must appear in output (test results).
- `/loop` polls external state (CI, deploy), never harness-reported work.
- **Parallel:** `claude --worktree <topic>`, one per task; `.worktreeinclude` lists gitignored files to copy. Tasks
  sharing files run sequentially in one session. Two or three streams — the ceiling is Simon's review capacity.
- **Subagents** for answers without the journey (research, wide search, noisy test runs), cold review, or fewer tools.
  They cost tokens and add no intelligence.

## Review

1. **Diff first, not the summary.** Look for unrequested changes; weakened tests (skipped, deleted, loosened); new
   packages; hard-coded URLs, keys, localhost.
2. **Cold second opinion:** `/code-review` or the `reviewer` subagent, against CONTRACT and plan — a diff-only reviewer
   can't see that the plan required a cache.
3. **Sort findings:** *fix now* (real, matters — fix, run tests, show output); *ask why* (unverifiable — quote it back
   and re-check; cold reviewers err); *leave* (real, small — batch for later). A fix that grows large is reviewed
   again. A repeat finding's fix includes a `CLAUDE.md` line.

## Evals (repos whose product calls a model)

- The model writes words and picks from lists code provides. Code owns every number, state change and decision that
  matters, and reconciles model transcription against an authoritative source.
- Every call answers a schema, is validated in code, and has a fallback taken immediately on refusal, truncation or
  failure.
- Every seam is measured against a code baseline and dropped if it doesn't beat it. The oracle is independent: Simon's
  labels, an authoritative record, or eval-only code.
- Eval before the change it judges: baseline first, k trials, report pass^k, keep a held-out split.
- Never gate a measurement; a weak number reports with its n. Only applying a change to live behaviour waits.
- Agents get least privilege: listed tools, a PreToolUse hook denying the rest, no secrets in the child env, state
  changes behind a human confirm.
- Shape: `<eval-cmd> <seam> --model <id> --trials k --max-usd <cap>`; results in `evals/results/`, one row in
  `docs/EVALS.md` (seam, model, split, trials, cases, metric, value, n, cost).

**Agent-config evals** (CLAUDE.md, skills, hooks steer the agent, so they get regression tests): 20–50 real recent
tasks as JSON — `from` (commit before the task), `prompt`, `may_change`, `checks` (tests pass, lint clean, no
existing test line removed, policy scripts). Run headless in CI on PRs touching `CLAUDE.md`, `.claude/**`,
`evals/**`, plus on a schedule; each in a scratch worktree at `from` with `evals/` removed and the branch's config
copied in. Not `--bare` — it skips the files under test. Every production incident becomes a permanent case; retire
cases that no longer discriminate and add new ones from monitoring.

## CI, deploy, automation

- **CI on every PR:** full suite (one process per test file, sharded, where memory is tight); every hook rule re-run;
  the `<test-dir>` guard. Agent writes arrive as PRs; no agent pushes to main or holds production credentials.
- **Headless:** `claude -p` for judgment steps (triage a failed build, draft a changelog); `--output-format json
  --json-schema <schema>` for structure; `--resume <id>` turns a plan pass into an execute pass;
  `--permission-mode dontAsk` with explicit `--allowedTools` and `--max-turns`; `--bare` for reproducible CI startup
  (skips CLAUDE.md, skills, hooks, MCP; needs `ANTHROPIC_API_KEY` or `apiKeyHelper`, never OAuth).
  `anthropics/claude-code-action@v1` handles `@claude` requests, and scheduled jobs via a `schedule:` trigger.
- **Deploy only from a tag** via `<deploy-cmd> <tag>`: refuses uncommitted changes, a missing tag, or a protected
  window unless forced. Rollback = deploy an older tag; it is the most rehearsed path. Production deploys pass a
  PreToolUse gate checking a recorded approval from Simon.
- **Close the loop:** a deterministic script (no model) watches a stable metric against a rolling band. On breach it
  starts Claude read-only to diagnose, acting only via PR or a pre-approved runbook. Findings become a new
  `intent.md`; the fix ships with an eval for the incident.
- **Routine repeat work** (dependency audit, PR triage): `/schedule` (cloud, at most hourly, pushes to `claude/`
  branches). Headless or Agent SDK only when the job needs the local environment.
- **Permissions:** deny secrets and live data (`Read(.env*)` matches any depth; absolute paths take `//`); allow the gate commands so
  parallel sessions don't stall. Auto mode for interactive work — its classifier guards intent, not correctness, so
  pair it with the Stop hook. `dontAsk` for unattended runs. Bypass only inside a container or VM.

## Repo bootstrap

When asked to set a repo up, create what's missing. Files:

| file | content |
|---|---|
| `CLAUDE.md` | per Instruction surfaces, plus a pointer to this file |
| `README.md` | what the system is, for a human |
| `docs/CONTRACT.md` | living spec: every shape crossing a module line, numbered R's that plans, tests and reviews cite; tests are written from it alone |
| `docs/ARCHITECTURE.md` | architecture, the source each choice follows, operations reference |
| `docs/TESTING.md` | the stack only: commands per test layer, property library, mutation tool, each boundary's fake and guard |
| `docs/EVALS.md` | eval log (model-calling repos) |
| `REVIEW.md` | review policy (below) |
| `KNOWN_BUGS.md` | correct tests that fail |
| `docs/PLAN.md` | initial build mandate: goal, constraints, ordered workstreams from WS0, non-goals, Simon-only decisions, risks and kill criteria, status table with evidence; deleted when done |
| `intent/` | per-change folders |
| `.worktreeinclude` | gitignored files sessions need |

Also: git with a private remote and a protected main; CI (suite + test guard); injected clock, data-root guard, a
fake per external boundary; `<deploy-cmd>` and a `baseline` tag; an agent-config eval suite seeded from the first
real tasks. Once `.claude/` works, package it as a plugin rather than copying — move hooks into `hooks/hooks.json`
and delete the originals, or each runs twice. Install plugins only from trusted sources and read them first: their
hooks run with Simon's privileges and stack with the repo's.

`.claude/settings.json` (commit it; inspect with `/hooks`):

```json
{
  "permissions": {
    "deny": ["Read(.env*)", "Read(//<abs-prod-data-root>/**)"],
    "allow": ["Bash(<test-cmd> *)", "Bash(<lint-cmd> *)"]
  },
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/tests-frozen.sh" }] }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/lint-file.sh" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/suite-green.sh" }] }
    ],
    "SessionStart": [
      { "matcher": "compact", "hooks": [{ "type": "command", "command": "git status --short" }] }
    ]
  }
}
```

`.claude/hooks/tests-frozen.sh` — a `FREEZE_TESTS=1` (implementer) session can't write tests:
```bash
#!/bin/bash
[ "${FREEZE_TESTS:-0}" = 1 ] || exit 0
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in
  "$CLAUDE_PROJECT_DIR"/<test-dir>/*)
    echo "<test-dir>/ is frozen for implementers. If a test is wrong, record it in KNOWN_BUGS.md." >&2
    exit 2 ;;
esac
exit 0
```

`.claude/hooks/suite-green.sh` — the turn can't end red:
```bash
#!/bin/bash
[ "$(jq -r '.stop_hook_active')" = true ] && exit 0   # one retry, never a loop
cd "$CLAUDE_PROJECT_DIR" || exit 0
out=$(<fast-suite> 2>&1) || { echo "$out" | tail -40 >&2; exit 2; }
```

`lint-file.sh` lints only the changed file (from `.tool_input.file_path`) and stays fast; the full suite belongs at
Stop, commit or PR.

Hook facts:
- Exit 2 blocks and feeds stderr to Claude; exit 1 does not block.
- PreToolUse may return JSON `permissionDecision`: `allow` | `deny` | `ask`, plus a reason. A `deny` reason names the
  route to approval. `updatedInput` rewrites the call (e.g. redact a secret) and replaces the whole input object.
- PostToolUse runs after the action — too late to stop it, but exit 2 makes Claude fix it.
- Re-inject context after compaction with SessionStart matcher `compact` (PostCompact output reaches only the user).

CI guard — implementer PRs (branches ending `-impl`) leave tests alone:
```yaml
- name: implementer PRs leave <test-dir>/ alone
  if: github.event_name == 'pull_request' && endsWith(github.head_ref, '-impl')
  run: |
    git fetch -q origin "${{ github.base_ref }}"
    ! git diff --name-only "origin/${{ github.base_ref }}...HEAD" | grep -q '^<test-dir>/'
```

`.claude/agents/reviewer.md`:
```markdown
---
name: reviewer
description: Reviews a diff against docs/CONTRACT.md, plan.md and REVIEW.md. Use before opening a PR.
tools: Read, Grep, Glob
---
You are reviewing code you did not write. Check every R the plan cites against the diff and confirm each edge case
has a test. Report only correctness, security and spec-compliance gaps. Skip style.
```

`.claude/agents/verifier.md`:
```markdown
---
name: verifier
description: Runs the app and checks the change works before the session reports done.
tools: Bash, Read
---
Start the app with <run-cmd>. Exercise the changed behaviour and its two nearest neighbouring flows. Report what you
ran, what you saw, and anything that does not match plan.md. Report only; fix nothing.
```

`.claude/skills/verify/SKILL.md`: fires after code edits; runs the gates, reads the diff, confirms no test was
weakened, reports pass/fail with evidence.

`REVIEW.md`:
```markdown
# Review instructions
## Passes
Tag each finding: Bugs (logic, edge cases, regressions) · Security (injection, auth gaps, secrets or PII in logs) ·
Compliance (matches docs/CONTRACT.md — cite the R — and intent/<topic>/plan.md).
## Important vs Nit
Important breaks behaviour, leaks data or breaches a requirement. Style and naming are nits.
## Cap
At most five nits; summarize the rest as a count.
## Skip
Generated files and anything CI enforces.
```
