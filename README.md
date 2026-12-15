# claude-skills

AzureStackNerd's Claude Code plugins, as the marketplace `azurestacknerd-skills`. MIT licensed (see `LICENSE`).

| Plugin | What it gives |
| --- | --- |
| `delivery` | The skill `delivery:delivering-a-story`: refine, design, build and review a backlog story with a Scrum team (Architect, Developer, TestWriter, Reviewer, Scrum Master, and an optional security role) as herdr panes, in any repository that has a `.claude/delivery.md` |
| `docs` | The skill `docs:writing-user-docs`: a small team (product owner, marketing and communication specialist, writer, developer) rewrites or creates a README or other user-facing page so a newcomer understands within 30 seconds what the product does and why they want it, while every fact a reader needs stays true and present. A paragraph fix takes a shorter path: the writer and the developer's checks |
| `reader` | The command `read-ask` and its skill: a cheaper, read-only model answers a reconnaissance question (where is X, what calls Y, what does this doc say), so only its short answer enters your context. Haiku by default; your own settings file or model through `READER_SETTINGS` / `READER_MODEL` |
| `session` | The commands `/session:handoff` (write the NeoCortex handoff memory and check it with the bundled `scripts/Test-Handoff.ps1`, which needs PowerShell 7) and `/session:endsession` (persist durable learnings to NeoCortex). They replace the per-pc copies in `~/.claude/commands/`; delete those on each pc once the plugin is installed |

Each plugin works on a fresh Claude Code install: everything a skill or command needs is in the plugin. A user's own
instructions or memory may tune it (another model for a role, a stricter rule), never supply what it needs to run.

## Prerequisites

| Plugin | Needs |
| --- | --- |
| `delivery` | herdr and its `hc` command line for the team's panes; Node.js for the two checkers and `team-wait.mjs`; a `.claude/delivery.md` in each repository that delivers stories |
| `docs` | Subagents (the `Agent` tool) and `git`; the repository's own test, lint and render commands, which its developer role runs |
| `reader` | The `claude` command on PATH and bash (Git Bash on Windows). A settings file of your own should set its model, or the CLI's default model runs |
| `session` | A NeoCortex MCP server, where the handoff and the learnings are stored; PowerShell 7 (`pwsh`) for `Test-Handoff.ps1` |

## Install on a pc

Without a GitHub SSH key loaded (no passphrase prompt), set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1`, or installs from
inside a session and plugin updates can fail.

```shell
claude plugin marketplace add AzureStackNerd/claude-skills
claude plugin install delivery@azurestacknerd-skills
claude plugin install session@azurestacknerd-skills
claude plugin install reader@azurestacknerd-skills
claude plugin install docs@azurestacknerd-skills
claude plugin details delivery
claude plugin details session
```

The `details` commands list each plugin's skills and commands under its component inventory.

## Update

Auto-update is off for this marketplace until it is turned on per pc (`/plugin`, Marketplaces, this marketplace,
Enable auto-update). By hand:

```shell
claude plugin marketplace update azurestacknerd-skills
claude plugin update delivery@azurestacknerd-skills
claude plugin update session@azurestacknerd-skills
claude plugin update reader@azurestacknerd-skills
claude plugin update docs@azurestacknerd-skills
```

A pc gets a new copy of a plugin only when `version` in its `plugins/<plugin>/.claude-plugin/plugin.json` changes, so
raise it with every release; a restart applies the update.

## How a repository opts in

Commit a `.claude/delivery.md` in the repository: its end state, its backlog (adapter `azure-devops` or `github`, the
target, the hierarchy, who may write), and one fenced `json` block with its commands, paths, brief rules and done rule,
and optionally the stakeholder's name (`"stakeholder"`), which the refinement checker then accepts as a decider.

**Upgrading to delivery 0.3.0:** a refinement whose points end in `(<a person's name>, <date>)` fails gate 1 until the
repository's project file sets `"stakeholder": "<that name>"`; `(stakeholder, <date>)` always passes.
**Upgrading to delivery 0.5.0:** the skill itself now carries five rules a project may have kept in its
`briefRules`: an open point's options go out only priced, the TestWriter's cases per AC and rows per branch are red on
the base before the Developer's first edit, the riskiest live path runs right after gate 2, findings of one cause are
one finding, and each gate report carries its start and end time. Remove such lines from `briefRules`, or every brief
carries them twice.
**Upgrading to delivery 0.6.0:** a spike (a question answered by a written finding) no longer goes through the gates:
the product owner runs it time-boxed with one-shot subagents. Every story's GO names a time box in hours. Briefs are
slim by default: one common brief per story and a short role brief per pane. The Developer checks each How line
against its own diff before DONE. Mutation runs are counted from the sites instead of capped at 15. In "Dimensions",
a letter before a dimension (`A1.`, `B1.`) names its independent set, and the checker prints one product per set; a
refinement without letters reads as before. A resolved point may wrap over indented lines.
**Upgrading to delivery 0.7.0:** panes message each other directly with `hc send <pane>` instead of through the
product owner; what is the product owner's or the stakeholder's still goes to `main` as a `TO main:` block. The Scrum
Master reads every pane at each gate and sets a process slip straight with that pane directly.
**Upgrading to delivery 0.8.0:** the Reviewer greps the docs, the source and every shipped skill or prompt text for
each sentence that states a behaviour the change alters; a sentence the change made untrue, or fixed in one place and
left in its twin, is a finding, and so is a new part the user sees that no doc describes. Its report ends with the greps it ran and their hit counts.
**Upgrading to delivery 0.9.0:** on a bug, the Architect first greps the docs for the design decision behind the
behaviour and writes it as an open point in the refinement: is its reason still true, and does it cover the bug's
case? The product owner answers that point before the GO, quoting the decision.
**Upgrading to delivery 0.10.0:** a project file may set `requiredDimensions`, the dimensions and values every
refinement must answer (the states of a stored record, say); `check-refinement.mjs` fails a refinement that neither
lists each value in that dimension's row nor leaves it out on a `Left out: <value>: <reason>` line. Without the field
nothing changes.
**Upgrading to delivery 0.11.0:** gate 1 now finds what used to come back after the GO, and a refinement written for
an older version fails the checker until it holds what follows. (1) The scenario table has two more columns. `Today`
says what today's code does with each row: `as today`, `changes: <what it gives instead>; <the rows>`,
`new; <the rows>` or `live: <what the main session ran>; today: <what it gave>; <the rows>`, where `<the rows>` is
`dragged: <test file> "<row>" passes today` (or `fails today`) for each existing test row the story turns, or
`no row asserts it (grep "<pattern>": 0 hits)`. `Carrier` names the record or field that carries today what the row
promises to tell or keep; `none today` fails until an open point names the row. The Developer fills both from a run
list written before the first run: each row's own operation on its own state, and the existing test rows a grep
finds for the behaviour an AC changes. A pane at gate 1 or 2 may run exactly that, on a copy under the scratch path:
never the whole suite, never a script no row asks for, never a paid or live call: the main session runs such a row
once at gate 1 and its result goes into the cell. `not run: <why>` marks a line left
over, and fails. (2) Under "Dimensions", every set of two or more dimensions with at most 50 cells has a
`Cell: <value> x <value>: <S ids, or n/a: why>` line per combination, each id a row; the checker prints the missing
ones ready to fill. A set above 50 cells names the test row that walks it, `Enumerator: <test file> "<row>"`.
(3) A point the stakeholder decided ends `Re-read: <the ACs and rows reworded, or none reworded> (stakeholder, <date>)`:
after every answer, at any gate, the product owner greps the user story, every cell of both tables and every cell
line for what the answer changed. A project that kept "no test suites and no probe scripts at gates 1 and 2" in its
`briefRules` removes that line.
**Upgrading to delivery 0.12.0:** the product owner waits on the team's panes with one call,
`node "${CLAUDE_SKILL_DIR}/team-wait.mjs"`, run in the foreground with the Bash tool's `timeout` at 600000, instead of
its own `hc wait` loop. It comes back within 480 seconds, at once on a pane's news or a message to the product owner,
and lists each pane it started with its status, its context left and each new `TO <pane>:` message. It needs Node.js
and `hc` on PATH or at `%LOCALAPPDATA%/Programs/herdr-core/hc.exe`, and it runs only in the product owner's herdr
terminal. Nothing in a repository's project file changes.
**Upgrading to delivery 0.13.0:** an optional security role joins the team as a sixth pane, `security`, for a story
whose backlog item carries the line `Security role: on`, or in a project whose project file sets
`"securityRole": true` (a `Security role: off` line turns it off for one story). With it on, the refinement holds a
"Threat model" section that `check-refinement.mjs` requires; a security choice at gate 2 carries the role's signature
beside the pair's; and the story is done only when the security review approves beside the Reviewer. With it off, or
in a project that never sets it, nothing changes. An older plugin ignores `"securityRole"` without a word.
`plugins/delivery/skills/delivering-a-story/project-file-template.md` describes every field and shows a filled example.
In a repository without one, the skill stops at the start of a story and offers to write it.

## Develop

Scripts use Node's standard library only. From the repository root:

```shell
node --test --test-concurrency=4 plugins/delivery/skills/delivering-a-story/check-refinement.test.mjs plugins/delivery/skills/delivering-a-story/check-gate.test.mjs plugins/delivery/skills/delivering-a-story/team-wait.test.mjs tests/no-project-specifics.test.mjs tests/delivery-speed-rules.test.mjs tests/delivery-slim-rules.test.mjs tests/delivery-direct-messages.test.mjs tests/delivery-review-sentences.test.mjs tests/delivery-decision-lookup.test.mjs tests/delivery-gate1-today.test.mjs tests/session-plugin.test.mjs tests/reader.test.mjs tests/docs-writing-user-docs.test.mjs
claude plugin validate .
pwsh -NoProfile -Command "Invoke-Pester -Path plugins/session/scripts/Test-Handoff.Tests.ps1"
```

The Pester tests of `Test-Handoff.ps1` pass on Pester 5.7.1. On one Mac, Pester 6.0.1 failed every test, a trivial
`1 + 1 | Should -Be 2` included, so the cause is that install, not these tests (not checked on Windows); there,
`Import-Module Pester -RequiredVersion 5.7.1` first.

`tests/no-project-specifics.test.mjs` fails when a skill file names a project, its folders or tools; when any plugin
file cites a memory id or names a person, a personal folder or a private rule set; and when `SKILL.md` lacks the
launch command of any of the six panes (the five and the optional `security`).
