# claude-skills

Plugins that make Claude Code work like a team that checks its own work: a Scrum team delivers a backlog story through
four gates, and a docs team rewrites a README so a newcomer can tell within 30 seconds what it is, why they would want
it and how to start. Two more send file lookups to a smaller model (Haiku by default) and hand a session to the next.

## The plugins

| Plugin | What it does for you | How you start it |
| --- | --- | --- |
| `delivery` | A Scrum team (Architect, Developer, TestWriter, Reviewer, Scrum Master, and an optional security role), in herdr panes you can watch side by side or, without herdr, as subagents inside your own session, refines, designs, builds and reviews a backlog story from Azure DevOps or GitHub Issues. A story moves on only when its gate passes, and every change to an acceptance criterion is yours, unless you tell the session to work without you | Ask Claude to deliver a backlog item with the `delivery:delivering-a-story` skill; it also takes a bug, a small fix or a spike |
| `docs` | A team of subagents inside your session (product owner, marketing and communication specialist, writer, developer), with or without herdr, rewrites or creates a README or other user page. What is true and what tests pin is settled before anyone writes; then a truth review, a message review and a cold reader check the page | Ask Claude to rewrite your README with `docs:writing-user-docs`; a one-paragraph fix takes a shorter path |
| `reader` | `read-ask` hands a question (where is X, what calls Y, what does this doc say) to a read-only Claude, Haiku by default, so the files it reads stay out of your session: only its answer comes back, and it is told to keep that to 20 lines. Your own settings file or model through `READER_SETTINGS` / `READER_MODEL` | Claude runs it when it needs an answer, not the file: `read-ask "Where is parseConfig defined, and which files call it?"` |
| `session` | `/session:handoff` writes a handoff memory to NeoCortex, so the next session knows where this one stopped, and checks it with the bundled `Test-Handoff.ps1`; `/session:endsession` saves the lessons that should change later sessions. Both need NeoCortex | Type `/session:handoff` or `/session:endsession` at the end of a session |

No plugin needs a file from anyone's personal setup: what a skill or command needs ships in the plugin or is listed
under Prerequisites. Your own instructions may tune a plugin, never supply what it needs to run.

## Prerequisites

| Plugin | Needs |
| --- | --- |
| `delivery` | herdr is optional. With herdr and its `hc` command line (<https://herdr.dev/core/>), and your own Claude Code session started in a herdr terminal, the team runs in panes beside it, up to six, each its own Claude Code session; without them the team runs inside your session as subagents. Node.js for the two checkers, `team-mode.mjs` (which way the team runs) and `team-wait.mjs` (the wait on panes); for the backlog, the `gh` CLI (GitHub Issues) or an Azure DevOps MCP server (Azure DevOps); a `.claude/delivery.md` in each repository that delivers stories, which the skill offers to write when a repository has none (see [Set up a repository for delivery](#set-up-a-repository-for-delivery)) |
| `docs` | Subagents (the `Agent` tool) and `git`; the repository's own test, lint and render commands, which its developer role runs |
| `reader` | The `claude` command on PATH and bash (Git Bash on Windows) |
| `session` | A NeoCortex MCP server, where the handoff and the lessons are stored; without one, both commands say so and stop. NeoCortex is proprietary and installs as a Claude Code plugin from <https://github.com/AzureStackNerd/neocortex-plugin>. PowerShell 7 (`pwsh`) for `Test-Handoff.ps1` |

## Install

Without a GitHub SSH key loaded (no passphrase prompt), set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1`, or installs from
inside a session and plugin updates can fail. Each plugin installs on its own; `details` lists its skills and commands.

```shell
claude plugin marketplace add AzureStackNerd/claude-skills
claude plugin install delivery@azurestacknerd-skills
claude plugin install session@azurestacknerd-skills
claude plugin install reader@azurestacknerd-skills
claude plugin install docs@azurestacknerd-skills
claude plugin details delivery
claude plugin details session
```

## Update

Auto-update is off for this marketplace, `azurestacknerd-skills`, until it is turned on per pc (`/plugin`,
Marketplaces, this marketplace, Enable auto-update). By hand:

```shell
claude plugin marketplace update azurestacknerd-skills
claude plugin update delivery@azurestacknerd-skills
claude plugin update session@azurestacknerd-skills
claude plugin update reader@azurestacknerd-skills
claude plugin update docs@azurestacknerd-skills
```

A pc gets a new copy of a plugin only when its version changes; a restart applies the update. What a release changed
is in `CHANGELOG.md` (from `docs` 0.1.0 on) and, for `delivery`, under [Upgrading delivery](#upgrading-delivery).

## Set up a repository for delivery

Commit a `.claude/delivery.md` in the repository. In a repository without one, the skill stops at the start of a story
and offers to write it. The file holds the product's end state, its backlog (adapter `azure-devops` or `github`, the
target, the hierarchy, who may write), and one fenced `json` block with its commands, paths, brief rules and done rule.
`plugins/delivery/skills/delivering-a-story/project-file-template.md` describes every field and shows a filled example.

The block requires `commands.quick`, `commands.tests`, `commands.row`, `commands.suite`, `paths.source`,
`paths.tests`, `paths.refinements` and `paths.scratch`. The optional fields:

- `"stakeholder": "<name>"`: the refinement checker accepts that name as a decider, beside the word `stakeholder`.
- `"securityRole": true`: the security role joins every story as a sixth pane. Without it the role is off. A backlog
  item's own line, `Security role: on` or `Security role: off`, wins for that story.
- `requiredDimensions`: the dimensions and values every refinement must answer.
- `paths.docs`, `provingTest`, `briefRules` and `done`: see the template.

## Using the plugins

### `delivery`

In a repository with a `.claude/delivery.md`, ask Claude to deliver a GitHub issue with `delivery:delivering-a-story`.
Claude becomes the product owner, tells you which way the team runs and why, and starts it: an architect, a developer
and a scrum master, later a tester and a reviewer. With your session in a herdr terminal (herdr runs programs and
coding agents in terminals that stay alive), each role gets a herdr pane of its own; otherwise the same roles run
inside your session as subagents, and you can ask for that even where panes could run.
Only when the team's refinement of the story (its acceptance criteria and a scenario table) passes a checker does
the product owner ask you for the GO, with the team's estimate and a time box in hours. The developer builds, and the
tester writes a test for every changed site and sees it fail first. The story is not done until the reviewer, who
stayed out of design and build, says APPROVE.

- The skill takes a story, a bug, a small fix or a spike, and the size picks the path: a small fix has no refinement,
  and a spike runs on subagents with no gates and no panes. Stories run one at a time. Every story has a time box in
  hours, and going past it needs your word.
- An estimate is 1, 2, 3, 5 or 8 points; a story above 8 is split.
- A change to an acceptance criterion is your word. In autonomous mode, which you turn on by telling the session to
  work without you, a stand-in architect answers those points and the final report lists each answer for you.
- The scrum master runs the checker, `check-refinement.mjs`, on the architect's refinement, and the architect and the
  developer agree the design line by line.
- `check-refinement.mjs` checks a refinement's structure, not whether its prose is right.
- Pane models by default: Opus for the Architect, Developer, TestWriter, Reviewer and Security panes, Sonnet for the
  Scrum Master. A launch command for a role in your own instructions or memory wins; the pane name stays. On Windows,
  launch only `claude` in a pane: `hc run` resolves a bare program name on the Windows PATH, so a bare `bash` starts
  WSL's launcher. Never pass `--add-dir`: it stops the pane on the folder-trust dialog.
- herdr is optional. Panes give you every role side by side, each with its own launch command (another model, or a
  settings file of its own), and each pane's context left. Inside your session the team needs nothing beyond Claude
  Code and Node.js (for `team-mode.mjs` and the checkers), with agent teams on or off, and runs the same roles, gates and checks; you watch one role at a time (the panel
  below the prompt, or `/tasks`), a role runs on your session's settings rather than a settings file of its own, and
  you no longer see each role's context left.
- The product owner waits on the panes with `team-wait.mjs`, which runs only in the main session's herdr terminal and
  finds `hc` on PATH or at `%LOCALAPPDATA%/Programs/herdr-core/hc.exe`. Inside your session it ends its turn instead,
  and each role's report wakes it.
- With `reader` installed, every brief tells the panes to find things with `read-ask`.
- The retrospective's lessons are saved with an endsession skill when one is installed (`session` has one), else
  written to `<refinement>.retro.md` beside the refinement.

### `docs`

- The full path, for a rewrite or a new page: the version the page describes (the released one by default), the text
  tests pin and the audiences are settled first; the product owner and marketing write briefs; the writer writes; a
  truth review, a message review and a cold reader check the page; one fix round; then the developer's gate: tests
  seen red then green, the page rendered and linted, anchors resolved, no new suite failure.
- The short path, for one paragraph: the developer lists the pinned text of that section, the writer changes the
  paragraph, and the developer's gate checks it.
- It asks before installing a lint or render tool, and renders the page on your machine: sending it to an outside
  renderer needs your yes.
- It commits and publishes only on your word.

### `reader`

- `read-ask "<question>"` searches from the folder it runs in, so it runs from the repository root.
- Its tools are Read, Grep and Glob only, with no MCP tools. It loads none of your settings files, so your hooks and
  plugins do not reach it; it never prompts and keeps no session.
- Without a settings file it runs Haiku on your normal login. With one, set the model in that file or pass `--model`,
  or the CLI's default model runs.
- Settings: `--settings <file>` or `READER_SETTINGS`, `--model <model>` or `READER_MODEL`, and `READER_MAX_TURNS`
  (default 15). A flag wins over its variable.
- A question that starts with `-` goes after `--`: `read-ask -- "-v flag: where is it parsed?"`.
- The 20-line answer is an instruction to the model; nothing cuts the output off.

### `session`

- `/session:handoff` writes a one-line starting point, today's log and the session's own mistakes. Open items go to
  the project's backlog when Claude may write there (named in `.claude/delivery.md`), else into the handoff's
  `## Backlog`.
- The bundled `Test-Handoff.ps1` then checks the handoff's structure; an open backlog item that vanished fails it.
- The handoff's section headings stay in Dutch by design (`## Eigen fouten` is own mistakes, `### Afgerond` is
  completed): the checker and earlier handoffs use them.
- `/session:endsession` saves the session's durable lessons as NeoCortex memories.

## Upgrading delivery

Each note tells an existing `delivery` user what to change in their project file, or that nothing changes. Newest
first.

**Upgrading to delivery 0.14.1:** nothing in a repository's project file changes. Inside your session, the roles
now carry on after you compact the session (seen with every role idle at the compaction); a restart still replaces
them. A failed role is stopped only when its run
is still going.

**Upgrading to delivery 0.14.0:** herdr is optional. At a story's start the product owner runs `team-mode.mjs`,
which says whether this session runs in a herdr terminal with `hc` found, and tells you which way the team runs and
why. In a herdr terminal nothing changes. Without herdr, or outside a herdr terminal, the team runs inside your
session as subagents started without a name, with the same roles, gates and checks; their addresses are in `team.md`
in the story's scratch folder, and each role logs the messages it sends to `messages/<role>.md` there for the Scrum
Master. You can ask for the team inside your session even where panes could run. Nothing in a repository's project
file changes. The `docs` team (0.2.0) runs inside your session in every place and now reaches a kept role by its
agent ID, so it also works with agent teams off.

**Upgrading to delivery 0.13.0:** an optional security role joins the team as a sixth pane, `security`, for a story
whose backlog item carries the line `Security role: on`, or in a project whose project file sets
`"securityRole": true` (a `Security role: off` line turns it off for one story). With it on, the refinement holds a
"Threat model" section that `check-refinement.mjs` requires; a security choice at gate 2 carries the role's signature
beside the pair's; and the story is done only when the security review approves beside the Reviewer. With it off, or
in a project that never sets it, nothing changes. An older plugin ignores `"securityRole"` without a word.

**Upgrading to delivery 0.12.0:** the product owner waits on the team's panes with one call,
`node "${CLAUDE_SKILL_DIR}/team-wait.mjs"`, run in the foreground with the Bash tool's `timeout` at 600000, instead of
its own `hc wait` loop. It comes back within 480 seconds, at once on a pane's news or a message to the product owner,
and lists each pane it started with its status, its context left and each new `TO <pane>:` message. It needs Node.js
and `hc` on PATH or at `%LOCALAPPDATA%/Programs/herdr-core/hc.exe`, and it runs only in the product owner's herdr
terminal. Nothing in a repository's project file changes.

**Upgrading to delivery 0.11.0:** gate 1 asks what today's code does with each row, and a refinement written for an
older version fails the checker until it holds what follows. (1) The scenario table has two more columns. `Today`
says what today's code does with each row: `as today`, `changes: <what it gives instead>; <the rows>`,
`new; <the rows>` or `live: <what the main session ran>; today: <what it gave>; <the rows>`, where `<the rows>` is
`dragged: <test file> "<row>" passes today` (or `fails today`) for each existing test row the story turns, or
`no row asserts it (grep "<pattern>": 0 hits)`. `Carrier` names the record or field that carries today what the row
promises to tell or keep; `none today` fails until an open point names the row. The Developer fills both from a run
list written before the first run: each row's own operation on its own state, and the existing test rows a grep
finds for the behaviour an AC changes. A pane at gate 1 or 2 may run exactly that, on a copy under the scratch path:
never the whole suite, never a script no row asks for, never a paid or live call: the main session runs such a row
once at gate 1 and its result goes into the cell. `not run: <why>` marks a line left over, and fails. (2) Under
"Dimensions", every set of two or more dimensions with at most 50 cells has a
`Cell: <value> x <value>: <S ids, or n/a: why>` line per combination, each id a row; the checker prints the missing
ones ready to fill. A set above 50 cells names the test row that walks it, `Enumerator: <test file> "<row>"`.
(3) A point the stakeholder decided ends `Re-read: <the ACs and rows reworded, or none reworded> (stakeholder, <date>)`:
after every answer, at any gate, the product owner greps the user story, every cell of both tables and every cell
line for what the answer changed. A project that kept "no test suites and no probe scripts at gates 1 and 2" in its
`briefRules` removes that line.

**Upgrading to delivery 0.10.0:** a project file may set `requiredDimensions`, the dimensions and values every
refinement must answer (the states of a stored record, say); `check-refinement.mjs` fails a refinement that neither
lists each value in that dimension's row nor leaves it out on a `Left out: <value>: <reason>` line. Without the field
nothing changes.

**Upgrading to delivery 0.9.0:** on a bug, the Architect first greps the docs for the design decision behind the
behaviour and writes it as an open point in the refinement: is its reason still true, and does it cover the bug's
case? The product owner answers that point before the GO, quoting the decision.

**Upgrading to delivery 0.8.0:** the Reviewer greps the docs, the source and every shipped skill or prompt text for
each sentence that states a behaviour the change alters; a sentence the change made untrue, or fixed in one place and
left in its twin, is a finding, and so is a new part the user sees that no doc describes. Its report ends with the
greps it ran and their hit counts.

**Upgrading to delivery 0.7.0:** panes message each other directly with `hc send <pane>` instead of through the
product owner; what is the product owner's or the stakeholder's still goes to `main` as a `TO main:` block. The Scrum
Master reads every pane at each gate and sets a process slip straight with that pane directly.

**Upgrading to delivery 0.6.0:** a spike (a question answered by a written finding) no longer goes through the gates:
the product owner runs it time-boxed with one-shot subagents. Every story's GO names a time box in hours. Briefs are
slim by default: one common brief per story and a short role brief per pane. The Developer checks each How line
against its own diff before DONE. Mutation runs are counted from the sites instead of capped at 15. In "Dimensions",
a letter before a dimension (`A1.`, `B1.`) names its independent set, and the checker prints one product per set; a
refinement without letters reads as before. A resolved point may wrap over indented lines.

**Upgrading to delivery 0.5.0:** the skill itself now carries five rules a project may have kept in its
`briefRules`: an open point's options go out only priced, the TestWriter's cases per AC and rows per branch are red on
the base before the Developer's first edit, the riskiest live path runs right after gate 2, findings of one cause are
one finding, and each gate report carries its start and end time. Remove such lines from `briefRules`, or every brief
carries them twice.

**Upgrading to delivery 0.3.0:** a refinement whose points end in `(<a person's name>, <date>)` fails gate 1 until the
repository's project file sets `"stakeholder": "<that name>"`; `(stakeholder, <date>)` always passes.

## Develop

Scripts use Node's standard library only. From the repository root:

```shell
node --test --test-concurrency=4 plugins/delivery/skills/delivering-a-story/check-refinement.test.mjs plugins/delivery/skills/delivering-a-story/check-gate.test.mjs plugins/delivery/skills/delivering-a-story/team-wait.test.mjs tests/no-project-specifics.test.mjs tests/delivery-speed-rules.test.mjs tests/delivery-slim-rules.test.mjs tests/delivery-direct-messages.test.mjs tests/delivery-review-sentences.test.mjs tests/delivery-decision-lookup.test.mjs tests/delivery-gate1-today.test.mjs tests/delivery-security-role.test.mjs tests/session-plugin.test.mjs tests/reader.test.mjs tests/docs-writing-user-docs.test.mjs
claude plugin validate .
pwsh -NoProfile -Command "Invoke-Pester -Path plugins/session/scripts/Test-Handoff.Tests.ps1"
```

The Pester tests of `Test-Handoff.ps1` pass on Pester 5.7.1. On one Mac, Pester 6.0.1 failed every test, a trivial
`1 + 1 | Should -Be 2` included, so the cause is that install, not these tests (not checked on Windows); there,
`Import-Module Pester -RequiredVersion 5.7.1` first.

`tests/no-project-specifics.test.mjs` fails when a skill file names a project, its folders or tools; when any plugin
file cites a memory id or names a person, a personal folder or a private rule set; and when `SKILL.md` lacks the
launch command of any of the six panes (the five and the optional `security`).

A release raises `version` in `plugins/<plugin>/.claude-plugin/plugin.json`: a pc gets a plugin's new copy only when
that number changes.

## License

MIT, see `LICENSE`.
