---
name: delivering-a-story
description: Use when refining, designing, building or reviewing a backlog story or bug with the Scrum team (Architect, Developer, TestWriter, Reviewer, Scrum Master, and an optional security role), in herdr panes when this session runs in a herdr terminal or else as subagents inside this session, before writing any brief for them, and whenever the Developer (the builder) hits an acceptance criterion it cannot meet as written. For a spike (a question answered by a written finding, no product code) load it too, and follow only its section "A spike": time-boxed, run by the product owner with one-shot subagents, no refinement, no gates and no panes
---

# Delivering a story

## Overview

A story passes four gates. Each gate leaves an artifact the next one checks, and a gate that does not pass stops the
story: no member of the team works around it. The product owner (the main session; "the orchestrator" in older notes)
writes every brief from `briefs.md` in this folder.

The team works as a Scrum team (Scrum Guide 2020): the product owner decides what and when, the Developers decide how,
and the Scrum Master facilitates. Above the team stands **the stakeholder**: the person this session works for, who
gives the GO and decides every change to an acceptance criterion (AC). The project file may set the stakeholder's name
(`"stakeholder"`); the refinement then accepts that name as a decider beside the word "stakeholder".

The user's own instructions and memory may tune this skill (another model for a role, a stricter rule); what the skill
needs to run is all in this folder and the project file.

## The project file and the backlog adapter

This skill names no project. What differs per repository lives in that repository's `.claude/delivery.md`, which
`project-file-template.md` in this folder describes: the product's end state, which every brief opens with; the backlog,
its adapter and target, and who may write to it; the quick checks, the command that runs named test files and the
whole suite with the line that proves it passed; where refinements, gate files and scratch copies go; the lines every
brief carries; and what makes a story done there.

- **At the start of every story, read the repository's `.claude/delivery.md` whole**, then the adapter it names,
  `backlogs/<adapter>.md` in this folder: how to read a backlog item and its children, its states and which one means
  started and which done, how to comment and change a state, and what this skill's words map to.
- **No project file, no story.** When the repository has no `.claude/delivery.md`, stop before any brief: tell the
  stakeholder, and offer to write one from `project-file-template.md`, filled from the repository (its README, its
  build and test files, its backlog). Every brief and both checkers depend on it.
- **The checkers and templates live in this skill's folder, `${CLAUDE_SKILL_DIR}`, never in the repository.** Run them
  by that path with the repository root as the working folder: `node "${CLAUDE_SKILL_DIR}/check-refinement.mjs"
  <file>` and `node "${CLAUDE_SKILL_DIR}/check-gate.mjs"`. `briefs.md` writes `<skill dir>` for it: write the absolute
  path into every brief that runs a checker or reads a template, since a pane or a role inside this session has no
  other way to find it.
- **Names in this skill and in the project file:** "the source" and "the tests" are the project file's source and
  test paths; "the quick checks", "the tests command", "the row command" and "the whole suite" are its commands; a
  story's scratch copies go under its scratch path.

## The team and who decides

- **Product owner**: the main session. Decides what and when: the order of the backlog, the user story, its value and
  its ACs, and every what-point of a refinement (scope, value, what an AC promises). Writes every brief, asks the
  stakeholder for the GO and for every change to an AC, and reads what the panes send it; the panes message each other
  directly (inside this session, the roles do the same, see "Inside this session"). Decides no how.
- **The Developers**: the Architect, the Developer (who builds; "the builder" in older notes), the TestWriter and the
  Reviewer, with no hierarchy among them. The Developers who will do the work size the story, and they decide how it is
  built, together: a design question met while refining goes to "Notes for gate 2", and at gate 2 the Architect and the
  Developer settle each choice as a How line, never one of them alone. The TestWriter writes and proves the test per
  changed site. The Reviewer stays out of gates 2 and 3 and is only informed of the How lines: its review is the
  independent read.
- **Security (optional)**: a sixth pane (or a sixth role inside this session), only when the security role is on for the story (see "Starting the panes").
  It is consulted on the ACs and sends the Architect the threat model at gate 1; it agrees, beside the Architect and
  the Developer, every gate-2 or gate-3 choice that touches identity, authorisation, data at rest or in transit, or
  secrets, so none of the three settles such a choice alone; and its security review at gate 4 must approve as the
  Reviewer's must. It decides no what and signs no point: a disagreement with the pair goes to the stakeholder as a
  point. It writes no file.
- **Scrum Master**: facilitates and decides no content. It runs `check-refinement.mjs` and `check-gate.mjs`, keeps the
  four gates and the Definition of Done (gate 4's "Passes when", a test seen red and the docs named for every changed
  site), compares the site-to-test table with `git diff`, and reports each gate's status to the product owner (brief 6).
  It watches the panes' messages to each other at every gate, and whenever the product owner asks, and sets a process
  slip straight with that pane directly; inside this session it reads each role's message log instead. It leads the story's retrospective and saves the panes' lessons with the
  endsession skill (step 7).
- **The stakeholder**: accountable for every change to an AC and for the GO to build and to release; consulted on
  what. There is no refiner role (refinement is the team's activity) and, outside autonomous mode, no separate deciding
  architect.

RASCI (R responsible, A accountable, S support, C consulted, I informed; "Tester" is the TestWriter; "Sec" is the
security role, only when it is on, and its cells say nothing when it is off):

| Activity | PO (main) | Stakeholder | Architect | Developer | Tester | Reviewer | SM | Sec |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Backlog order: what and when | A/R | C | I | I | I | I | S | - |
| User story, value, ACs | A/R | C | C | C | C | I | S | C |
| Change to an AC | R | A | C | C | C | I | I | C |
| Scenarios, dimensions, estimate | C | I | R | R | S | I | S | C |
| Threat model | I | I | R | C | I | I | S | A/R |
| Open points: what | A/R | C | C | C | C | I | I | C |
| Open points: how (design) | I | - | A/R | R | C | I | I | I |
| A security choice (how) | I | - | A/R | R | C | I | S | R |
| Build | I | - | S | A/R | C | I | I | I |
| Tests per changed site | I | - | C | S | A/R | I | I | I |
| Review against ACs and DoD | I | I | C | C | C | A/R | S | I |
| Security review | I | I | C | C | C | I | S | A/R |
| Process, gates, DoD kept | I | I | I | I | I | I | A/R | I |
| GO to build, release | R | A | I | I | I | I | S | I |

A resolved point in a refinement ends with its decider: `(product owner, <date>)` for a what-point,
`(stakeholder, <date>)` or `(<the project file's stakeholder name>, <date>)` for one whose answer changes, narrows or
drops an AC, and, in autonomous mode only, `(deciding architect, <date>)`. `check-refinement.mjs` fails any other
decider: the one who proposes a point never decides it.

A point that changes, narrows or drops an AC is the stakeholder's explicit word, at any gate, asked as one question
before the work goes on. Their answer is followed by a re-read, at any gate too: the product owner greps every AC,
row and proving-test name for what the answer changed, and records what it found in the point as `Re-read:`
(`briefs.md` section 3). Nobody settles it alone: not the Developer by meeting the AC "differently", not the pair by
rewording a row, and never by a code comment explaining why the AC does not hold somewhere. A test that asserts the
contradicting behaviour is worse than none: it makes the violation look deliberate and reviewed.

**Autonomous mode** is when the stakeholder has told this session, in this conversation, to work without them. Then such a point goes to a fresh architect standing in for the stakeholder, briefed with their recorded
decisions and the guardrails. Its answer opens "On the stakeholder's delegation (<date>)" and ends with the checker's
tag `(deciding architect, <date>)`, and the story's final report lists every such answer for the stakeholder to read
back. A gate the checker fails is never passed this way: an estimate above 8 is split by value or recounted.

## The setup: herdr panes, or this session

The team runs in herdr panes when this session runs in a herdr terminal: the stakeholder can watch each role work in
its own pane, side by side. Without herdr, or outside a herdr terminal, the same team runs inside this session as
Claude Code subagents ("Inside this session" below), with the same roles, gates, briefs and checks. Which way it runs
is decided once, at the story's start ("Which way the team runs"). A message gone astray between roles is set
straight by the Scrum Master or the product owner, not by leaving the team. Switching mid-story from one way to the
other: stop the roles, then start fresh ones that read the story's gate files (refinement, `<refinement>.gate3.md`,
`<refinement>.gate3-tests.md`) instead of rebuilding the state from messages.

**Prerequisites for panes:** herdr and its `hc` command line, Claude Code in each pane, and this session started in a
herdr terminal. Inside this session the team needs nothing beyond Claude Code and Node.js.

- **The panes are the roles:** the product owner is the main session, and `architect`, `developer`, `tester`,
  `reviewer` and `scrummaster` (and `security`, when the security role is on) are panes it starts as its children
  (launch commands below), each launched
  with the repository as its working folder. They are fresh per story: started when the story starts, and closed in
  step 7 once it is done, merged and pushed; only the product owner's session stays across stories.
- **Settle where the work lives before the first pane starts**: a branch in the stakeholder's working copy, or a
  worktree. Ask once when it is unclear. A pane started in the wrong place is replaced later, and loses its context.

### Which way the team runs

Before any role starts, tell the user which way the team runs and why. Run, from the repository folder:

```shell
node "${CLAUDE_SKILL_DIR}/team-mode.mjs"
```

It prints two lines. The first is `panes` or `session`; the second is the reason, from what it found on this machine:
herdr's `hc` command, and whether this session runs in a herdr terminal.

- `panes`: the team runs in herdr panes, as described under "Starting the panes". Tell the user the reason line.
- `session`: the team runs inside this session, as described under "Inside this session". Tell the user the reason line
  and that starting Claude Code in a herdr terminal (after installing herdr, when it was not found) gives each role a
  pane of its own.

The user's word comes first. Asked in the request for the team inside this session, run it there whatever the first
line says, and tell the user it runs there on your word. Asked for panes while the first line says `session`, tell the
user the reason line and that panes cannot run here, and no role starts until the user chooses between the team inside
this session and restarting Claude Code in a herdr terminal.

A spike runs as it always does, with one-shot subagents; it needs no check and nothing is said about herdr.

### Starting the panes

Start the Architect, the Developer and the Scrum Master together at the story's start (the Scrum Master runs gate 1's
checker), and the TestWriter and the Reviewer before their first brief. A small fix with no refinement starts no
Architect: the Developer and the TestWriter for gates 2 and 3, then the Reviewer and the Scrum Master for gate 4, and,
when the security role is on and the fix touches identity, authorisation, data protection or secrets, the security
pane for gates 2 and 4. Run each command from the main session, in the repository folder, so the pane is its child
and `team-wait.mjs` reports on it:

```shell
hc run --bg --name architect claude --name Architect --model opus --effort xhigh
hc run --bg --name developer claude --name Developer --model opus --effort medium
hc run --bg --name tester claude --name TestWriter --model opus --effort medium
hc run --bg --name reviewer claude --name Reviewer --model opus --effort high
hc run --bg --name scrummaster claude --name ScrumMaster --model sonnet --effort medium
```

**The security role is off unless one of these turns it on, and the story's word wins:**

1. The story's word: a line `Security role: on` or `Security role: off` in the backlog item's description, put
   there by the product owner when it files or refines the story, or on the stakeholder's word. At the story's start
   the product owner reads that line and writes it into the common brief; the refinement records it. The product
   owner never infers the word from what the story touches: a login story without the line follows 2 and 3.
2. Else the project file: `"securityRole": true` in its json block.
3. Else it is off: a project file without `"securityRole"`, or with `false`, starts no security pane.

Start the security pane only when it is on for this story, together with the Architect, the Developer and the Scrum
Master:

```shell
hc run --bg --name security claude --name Security --model opus --effort high
```

- **These are the defaults.** When the user's own instructions or memory give a different launch command for a role
  (another model, a `--settings` file for a gateway), that command wins; keep the pane name, since the rest of the
  skill addresses panes by it.
- **Set name, model and effort with flags at launch.** `hc send` wraps its text as `<hc from="…">…</hc>`, so a slash
  command sent that way arrives as plain prompt text. The hc name takes only `a-z 0-9 - _`; the visible title comes
  from `claude --name`.
- **Launch only `claude`.** On Windows `hc run` resolves a bare program name on the Windows PATH, not Git Bash's: a bare
  `bash` starts WSL's launcher. A script needs its interpreter's full path.
- **Never pass `--add-dir`**: it stops the pane on the folder-trust dialog. A pane started in the repository still reads
  and edits another folder by absolute path; brief it with absolute paths and `cd <folder> &&` for its commands.
- **`hc` may not be on PATH.** On Windows herdr installs it as `%LOCALAPPDATA%/Programs/herdr-core/hc.exe`; call it by
  that path when the bare name is not found.
- **Read a pane after starting it.** A pane that fails its first task (an API error, a login prompt) is replaced:
  close it with `hc kill <name>` and `hc rm <address>` first, then start the replacement under the same name.
- **Panes message each other directly**, with `hc send <pane> '<text>'` from their own turn (single quotes: backticks
  inside double quotes run as a command; a long message goes in a file, sent by its path). The message arrives as
  `<hc from="tNN name">…</hc>`, so the receiver knows the sender by name and replies to it the same way; a message
  to a pane that is busy arrives mid-turn and is handled in that turn. Each message starts with its sender's name
  (`FROM developer:`), so a reader of the pane's screen sees who wrote it. Measured before this became the default: a
  round trip between two panes took about 25 seconds, with no relay through the product owner.
- **What is the product owner's or the stakeholder's goes to `main`**: a pane ends its turn with a `TO main:` block for
  an AC change, a what-point, a question for the stakeholder, and READY, AGREED, DONE or BLOCKED. The product owner
  waits with `team-wait.mjs` (below), which shows those blocks, and answers there; it does not pass the pair's own
  messages on. Inside this session a role reaches `main` as "Inside this session" says: the `TO main:` block in the
  final report of a run `main` started or resumed, else by SendMessage to `main`. Read a pane before sending it work: a dialog open in it blocks the task.
- **The product owner waits with one call, never its own `hc wait` loop:**
  `node "${CLAUDE_SKILL_DIR}/team-wait.mjs"`, run in the foreground with the Bash tool's `timeout` set to 600000, and
  never with `run_in_background`. It comes back within 480 seconds: at once when a pane ended its turn, wrote a new
  `TO <pane>:` message, blocked, hit an error or exited, or when someone messaged you; otherwise at the bound, saying
  nothing is new. Each return lists every pane you started with its status, its context left and each `TO <pane>:`
  message written since the previous return, once. Answer what it shows, then call it again. `hc wait --children any`
  is not a substitute: it returns at once while any other pane sits idle.

### Inside this session

The roles are Claude Code subagents of this session, with the same roles, gates, briefs and checks as panes. What
changes is below: how a role starts, how a message travels, how you wait, how the Scrum Master sees the messages, and
how a role is replaced, closed and found again after a restart. Elsewhere in this skill and in `briefs.md`, "pane"
means a role inside this session too, except where a step names an `hc` command or `team-wait.mjs`: for those, the
bullets below say what to do instead.

- **Start each role with the Agent tool, without a `name`**, also when agent teams are on: a named subagent becomes an
  agent-team teammate, and a message to a busy teammate waits until its turn ends. The `description` starts with the
  role (`Architect: story <n>`), so Claude Code's task list shows the role. Give it the same model and effort as the
  role's launch line under "Starting the panes" (`model`, `effort`), run it in the background, and pass its brief as the
  prompt. A launch command for a role in the user's own instructions gives its `--model` here; a `--settings` file it
  names cannot be kept. Start the roles at the same moments as the panes, the security role too when it is on.
- **The addresses are in `team.md` in the story's scratch folder**, one line per role: `<role>: <agent ID>`, the agent
  ID from the role's spawn result. Write each line as the role starts, and name the file in every brief. Every role
  re-reads `team.md` before every SendMessage and sends only to an address it lists.
- **Tell the user at the start**, after the reason line: a role is watched in the panel below the prompt, or with
  `/tasks` and Enter on it to open its transcript; typing into its transcript reaches it; x on it in `/tasks` stops it,
  and a role stopped that way doesn't auto-resume. Name each role whose launch command in the user's own instructions
  sets its own settings file: it runs on this session's settings, not its own. Say what is lost against panes: the
  roles side by side, and each role's context left.
- **Wait by ending your turn.** After you start or message roles, name the roles still working and end your turn. Each
  role's report, and each message a role sends you, starts your next turn. Never poll, sleep or run `team-wait.mjs`
  inside this session.
- **Your final report goes to whoever started or resumed this run** (a role whose run ended wakes on the next message
  sent to it, and its next final report goes to the sender). So a role answers the role that resumed it in its final
  report, never also by message, and sends anything for anyone else, `main` included, with SendMessage the moment it
  has it. For a run you started or resumed, its `TO main:` block is in its final report.
- **The Scrum Master sees the messages through each role's log**: every role appends each message it sends another
  role, and each final report that answers another role, to its own file `messages/<role>.md` in the story's scratch
  folder, one line `FROM <role> TO <role>: <text>`; a role writes only its own file. The copy is a file, never a
  message, because any answer from the Scrum Master would be its final report and wake the sender. The Scrum Master
  reads every `messages/*.md` at every gate and whenever `main` asks, sets a slip straight with that role by
  SendMessage, and sends its gate status to `main` with SendMessage.
- **A role whose turn fails** (an API error, "Prompt is too long"): tell the user which role failed and why, TaskStop
  it if its run is still going (a run that has ended answers "No task found" or "not running": nothing is left to
  stop), start its replacement as above with a brief that reads the story's gate files, and rewrite its line in `team.md`. Never
  message the old role again: a role wakes on a message, whether it was stopped or its run had ended.
- **At the close** (step 7), after the retrospective, and **at the time box's end**: TaskStop every role still running,
  send none of them anything more, and empty `team.md`.
- **After a compaction of your own session**: the roles survive it, so start no fresh ones; re-read `team.md` and the
  gate files before you send anything, and send to the addresses in `team.md` as before. (Seen with every role idle
  at the compaction; a role whose run went on across one is not checked.)
- **After a restart of your own session**: a `team.md` left from an earlier session means those roles did not
  survive; tell the user, start fresh roles that read the story's gate files, and rewrite `team.md`.

A story runs in one session, with a handoff only at its end, never between its gates. That holds for the panes and the
roles inside this session, which
live for one story, while the product owner's session stays across stories and writes the handoff; the story's lessons
are saved in the Scrum Master's retrospective before the panes close (step 7).

## The gates

| Gate | Who | Artifact | Passes when |
| --- | --- | --- | --- |
| 1. Refinement: what and why | the Architect writes it and the Developer sizes it; the product owner judges it and answers its what-points; the stakeholder answers a point that changes an AC; when the security role is on, it sends the Architect the threat model and is consulted on the ACs | the refinement file, from `refinement-template.md`, in the project file's refinements path | the Scrum Master runs `node "${CLAUDE_SKILL_DIR}/check-refinement.mjs" <file>` and it prints PASS |
| 2. Design: how | the Architect and the Developer (the pair); the TestWriter consulted | the "How" section of the refinement: one line per choice both agreed; when the security role is on, a choice that touches identity, authorisation, data or secrets is agreed by the security role too and its line ends `(architect, developer and security, <date>)` | the Developer says READY and the Architect AGREED; when the security role is on, it says AGREED too, naming the How lines it signed, and every choice that touches identity, authorisation, data or secrets carries its signature; no How line changes an AC |
| 3. Build | the Developer builds, the TestWriter writes the test per changed site, the Architect stays reachable | code, tests, `<refinement>.gate3.md`, `<refinement>.gate3-tests.md`, and How lines added when the pair changes a choice | no AC is met "differently"; every problem was settled with the Architect, or, when it touches an AC, by the stakeholder |
| 4. Done | the Reviewer, independent; the Scrum Master checks the gate | the AC table and the site-to-test table | every AC is met in both AC tables, every changed hunk has a site row, the code matches every How line, and the Reviewer says APPROVE, and, when the security role is on, its security review says APPROVE too |

The stakeholder gives the GO to build after gate 1, asked by the product owner with the estimate and the user value
from the refinement; a "no value cut exists" is named in that GO question. The estimate is the team's count: the
product owner names no number before the Architect and the Developer have counted it from the code. Offering to build
an item the product owner picked is a GO question too, and carries the estimate. Gates 2 to 4 follow in the same
session.

**Every story has a time box.** The GO question names a limit in hours beside the estimate (the stakeholder's pick,
the product owner's recommendation beside it), and the common brief gives each gate a target time inside it. The
Scrum Master's gate reports give the time used against the box. At half the box the product owner tells the
stakeholder in one line where the story stands; at the box every pane stops and the product owner reports what is done
and what is not. Going on needs the stakeholder's word. Story points are no time box.

Every story's description holds its user story, `As <role>, I want <what>, so that <why>.` The
product owner writes it into the backlog item's description when it files or refines the story, and the refinement's
"User value" opens with the same sentence. The checker requires a user story there but cannot see the backlog item:
that both hold the same one is the product owner's check before the GO.

The user story's want and every AC's criterion, in the backlog item and in the refinement, state an outcome the user
can observe, in the user's words: stories are about value and outcome. A means is neither: a tool, a
field, a file, a format version ("the format rises to 2.0" is a consequence of a breaking change, not an outcome) or a
row id stays out of the story and out of an AC's "Criterion"; it belongs in that AC's "Scenarios" and "Proving test",
the scenario rows and the backlog item's notes for the Architect.

A refinement holds no how: no function, no schema or library choice, no design option. A design question that comes
up while refining is not an open point there; it goes to gate 2 as a note for the pair. The proving test a refinement
names is where the scenario will be proven, and the pair may move it. One fact about the code does belong to gate
1: for every row, the Developer names the record or field that carries it today, what its Expected shows the user
or keeps across a later moment, and the row's "Carrier" cell holds it, so the GO and gate 2 can see it. A row that
needs a carrier the code lacks reads `none today`, and the checker fails it until an open point names the row, with
its options priced. The cell is free text otherwise: the checker cannot tell a right carrier from a wrong one, so it
holds only that the cell is there. Which carrier to build stays the pair's.

**Each row says what the code does today.** A refinement is written from reading, and reading is where it goes
wrong: traced on one product, 15 of the 62 changes that came back after a GO were a row or an AC that today's code
contradicted, and each was found after the GO, at gate 2 by reading or at gate 3 by running. So at gate 1 the
Developer runs what the scenario rows name, and nothing else: each row's operation on its state where the entry
point exists, and, for every row whose behaviour the story changes or adds, the existing test rows that assert what
its AC changes, found by grep. It lists those runs before the first one, and each row's "Today" cell holds the
result: `as today`, `changes: <what the code gives instead>` or `new`, the last two followed by the rows the story
drags (`dragged: <test file> "<row>" passes today`) or by the grep that found none. The TestWriter starts from those
rows before the build. The checker fails an empty cell, any other wording and `not run: <why>`, so a row nobody ran
is visible before the GO.

Three bounds keep these runs from growing into experiments. The list is written before the first run, one run per
line, so its size is known when gate 1 starts; the story's time box does not exist yet, since the GO sets it. A run
writes only under the scratch path, on a copy, never to the stakeholder's own data or settings. And a run that
would be paid or live (a model call, a session of the assistant, a billed or shared service) is no pane's: the Developer lists it with the rows it drags, and the main session runs each such line once on
today's code at gate 1, before the GO, inside the same bound. Its cell reads
`live: <what the main session ran>; today: <what it gave>; <the rows>`, and the checker fails a live cell with no
result, so a live row says what today's code does like every other row. The live smoke after gate 2 is another
run: it tries the new text on the riskiest path. The whole suite is never part of gate 1: it runs at gate 3.

**Name the dimensions before the rows, and read the cell count.** A story's bugs live in the cells of a cross-product
that no row covers, and nothing else in this process finds them: on one story a rule's way out covered updates and no
row named a save or a promote, and three of its four fix rounds were such cells, each found by a reviewer or by an
enumerator written afterwards that found 63 broken refusals in 762. So "Dimensions" names every thing that varies --
the operation, the moment, the scope, the format of data already stored, the readings of one field -- with every
value it takes and the rows covering it. The values a team forgets come back story after story (a record that
cannot be read, another session writing at once), so a project names them once in its project file's
`requiredDimensions`, and the checker fails a refinement that neither lists nor leaves out (with a reason) each of
them. The checker fails a dimension whose rows cell names no scenario row,
notes one that has fewer rows than values, and prints the product's size:

- **up to about 50 cells**: write the rows, and let the product be the reviewer's map;
- **beyond that**: do not write 34 hand rows and hope. Build the enumerator (the cross-product table driven by code,
  as that story's third fix round did) as part of the story, and count it in the estimate. A product of thousands
  under dozens of rows is a story that will return from review with cells missing, whatever the code looks like.

Another story's own table read 2304 cells (4 moments x 2 scopes x 3 writes x 6 file places x 4 record states x 4
pattern kinds) against 34 rows, which is why it did not land.

**Only what interacts is crossed.** Dimensions whose values meet in one scenario form a set; sets that never meet are
independent. Name each dimension with its set's letter (`A1. The write`, `A2. The scope`, `B1. The reader`), and the
checker prints the product per set, never the cross of independent sets: crossing three small independent sets once
read 247 million cells, a number that says nothing about the rows a story needs. Keep each set to about 50 cells;
the limits above hold per set.

**Every cell of a set names its rows.** The table lists values; it never says which row covers which combination,
and that is where rows go missing: of those 62 changes, 17 were a cell no row named, and in 7 of them both values
already stood in the table. So below the table, every set of two or more dimensions with at most 50 cells holds
one line per combination, `Cell: <value> x <value>: S3, S7`, or `n/a` with its reason in place of the rows. The
checker fails a missing line and prints it ready to fill, and fails a line that names a row which does not exist.
A set above 50 cells gets no hand list, and does not escape: it names the test row that walks every cell of it,
`Enumerator: <test file> "<row>"` (`Enumerator A:` for set A), which the checker demands and holds to the same file
rule as a proving test. That is the enumerator the story builds, written down where the GO, the estimate and the
Reviewer can see it. That two sets never meet is a claim about the code: the Developer checks it while sizing, and
sets that one function reads together are one set.

## Size decides the runs

Stories run one at a time, each finished before the next starts; its size sets the runs:

| Size | Gate 1 | Gates 2 and 3 | After the build |
| --- | --- | --- | --- |
| Small fix or debt item, no AC of its own | no refinement; the stop rule still holds; the security role's word, when given, sits in the common brief | the Developer and the TestWriter, and the security role when it is on and the fix touches identity, authorisation, data protection or secrets | one review, and a security review when that role took part; a re-review only for a defect with an effect |
| Bug of 1 to 3 points | one short run that edits no file of the repository (the Developer's run list runs on a copy under the scratch path, where a save or an update may write): the Architect looks up the design decision behind the behaviour and puts it to the product owner as an open point (brief 1a), then writes the cause as the user sees it and a row per scenario, the Developer sizes it; the product owner answers an open what-point, the stakeholder one that changes an AC, each as one line with its strongest case against; when the security role is on, the bug's refinement holds its line and threat model like a story's | the pair and the TestWriter, and the security role when it is on | one review (and the security review when that role is on), one fix round, a re-review of the fix only |
| Story, any size | the refinement by the Architect with the Developer sizing it (briefs 1a and 1b), then the product owner's own step (`briefs.md` section 3) | the pair and the TestWriter | as above |
| Spike: a question answered by a written finding, no product code | none: the backlog item's ACs are its brief | no gates and no panes (see "A spike" below) | one independent reviewer, one fix round, a re-review of the fixes only |

**A spike** never goes through refinement or the gates. Its GO names a time box in hours (the stakeholder's pick).
The product owner runs it with one-shot subagents for the parallel, context-heavy parts (reading docs, paging records,
counting logs), each briefed with a capped return and reads confined to the repository. Every count is made by script,
each script checked on a small input whose right answer is known, or, for a count over real data, against a positive
control; scratch scripts get no mutation proofs. One independent reviewer checks every number and quote against its
source, and whether the finding answers the decision it exists for; it is never given the product owner's conclusion
as a premise. At half the box the product owner says where it stands; at the box the work stops and the finding is
written from what exists, naming what it could not settle.

Gate 1 is at most two runs of the Architect and the Developer, never more (four runs in a row, each about 12 minutes
and each re-reading the same code, once put refinement at about 6 hours for a 26-point feature): the refinement, and
one round for the gaps the product owner's judgement finds. The product owner's step is no agent run, and no
separate review of the refinement follows it. The Developer's run list is part of the first run, not a run of its
own. The pair still checks each scenario row against the code at gate 2, starting from the rows' "Today" cells, so
the estimate of the GO can still move there.

## The product owner's part

0. **Read the project file and its adapter** (above). Without `.claude/delivery.md`, stop and offer to write one.
   Then write the story's **common brief** and one short **role brief** per pane (`briefs.md`, "The brief files"),
   naming in the Architect's brief every what-point you already know of, so gate 1 prices it in its one run. Read the
   backlog item's `Security role: on` or `Security role: off` line, before any pane starts: the word, else the project
   file's `"securityRole"`, else off, decides whether the security pane starts ("Starting the panes"). Write it into
   the common brief; the Architect copies it into the refinement as told. Never infer it from what the story touches.
1. **Refine.** Brief the Architect with brief 1a and the Developer with brief 1b, the security pane, when the role is
   on, with the gate-1 part of brief 7, and have the Scrum Master run the
   checker on what comes back (brief 6). A structural FAIL goes back to the Architect with the checker's output, never
   to the stakeholder. NO VALUE ALONE is no structural FAIL: propose the smallest combination of stories that delivers
   value to the stakeholder, with its estimate, and refine the combination. Cut a story by what the user gets (a
   vertical slice through source, tools and docs), never by layer (pure code first, wiring later): a cut by
   technical capability is a cut by layer.
2. **Judge and answer: your own step** (`briefs.md` section 3; no agent brief). Judge the refinement against the
   backlog item and send its gaps back to the Architect in one message; answer each what-point and record it as
   `(product owner, <date>)`; take each point that changes an AC to the stakeholder, one question each, or in
   autonomous mode to the architect standing in for them, and record the stakeholder's answer as
   `(stakeholder, <date>)` (or their name from the project file) and the stand-in's as `(deciding architect, <date>)`.
   The proposer never decides its own point. When the Scrum Master reports PASS, ask the stakeholder for the GO.
3. **Freeze the refinement, then start gate 2.** Gate 2 opens only when every writer of the refinement has finished:
   the Architect's turn has ended, your answers are recorded, and the file's mtime has not moved for a full minute.
   Starting while a writer is still busy hands the pair a brief that is already stale (on one story the pair started
   at 11:47, the decider rewrote two rows at 11:49, and both worked from the old text). Shut down every earlier agent
   of this story that does not carry on (see `briefs.md`, "Every agent, whichever gate").
4. **Design.** After the GO, give the Architect brief 2a and the Developer brief 2b: the same two as at gate 1 when
   they still run, else fresh ones that read the refinement; when the security role is on, give the security pane the
   gate-2 part of brief 7. Give the Developer and the TestWriter the test files that
   import each module the change may touch (grep the tests for its importers). Each opens by telling `main` it is
   ready; send it work only after that line. The pair designs without you, messaging each other directly; a point that would
   change an AC comes to you and goes to the stakeholder, one question each, and their answer goes back to both
   once you have re-read every AC, row and proving-test name against it (`briefs.md` section 3).
   Gate 2 ends when the Developer reports READY and the Architect AGREED.
   **Live smoke before the build.** When an AC depends on what Claude does with a skill's or a tool's text over
   behaviour that already exists, the Developer writes the exact candidate text of that path, as the pair settled it,
   to `<refinement>.candidate.md` at gate 2, and you run the riskiest path with that text yourself, three times, right
   after gate 2 and before the TestWriter's rows and the build, and read every answer. A miss goes back to the pair at
   gate 2, not to a review round: on one story the live check after the review found that Claude skipped a step every
   time, after six hours of build, proofs and review that no code review could have caught. Where the path needs
   behaviour the build has yet to write, there is no smoke before the build: run that path live yourself after the
   build, three times, before the review, and a miss goes back to the pair as a fix before the review starts. Tell the
   Scrum Master each gate's start time when its first brief goes out, and gate 2's end time, which no check of its own
   marks (brief 6).
5. **Build, and run the whole suite the first time the touched files go green**, not at the end. Give the Developer
   brief 4a and the TestWriter brief 4b; the TestWriter goes first, and the Developer's first edit waits for its cases
   per AC and rows per branch, each red on the base or green with its reason (brief 4b, "Before the build"). The
   Architect stays: the Developer takes every problem to it, the pair
   records a changed choice as a How line, and only a problem that changes an AC comes to you as BLOCKED. The Developer
   keeps `<refinement>.gate3.md` and the TestWriter `<refinement>.gate3-tests.md` beside the refinement, appended after
   each area, so a replacement reads the file instead of rebuilding the state from a message (one story lost half an
   hour to exactly that). The Scrum Master runs `node "${CLAUDE_SKILL_DIR}/check-gate.mjs" --suite` from the
   repository root in a quiet tree (brief 6). Without `--suite` the same script runs only the project file's quick
   checks, in about a second when they are a type check and cheap scans, so it is cheap enough to run after every
   area. The test files outside the touched ones catch what no seven-file run can; on one story a release test went
   red on a pinned built line the change had altered. Repeat it at the gate.
6. **Before the review**, the Scrum Master compares the site-to-test table with the hunks of `git diff`: a hunk without
   a row goes back to the Developer and the TestWriter, never left for the reviewer to find. It runs the whole suite
   once more, at the gate, in a detached worktree of the commit.
7. **Review.** Brief an independent Reviewer with brief 5, never the architect of the pair: the refinement's AC table
   and its How lines, never the Developer's trade-offs as constraints. When the security role is on, brief the security
   pane with the gate-4 part of brief 7 beside it: its review approves or asks for changes as the Reviewer's does, and
   it is among the panes that send their lessons. The Scrum Master compares both AC tables line
   by line before you report. A fix round goes to the same pair and TestWriter. After the last review, close the
   panes, once the story is done (by the project file's done rule, when it has one), merged and pushed, after a
   retrospective: ask each pane for its lessons in two or three lines (corrections it got, mistakes it made, what it
   would do differently), each sent by the pane to `scrummaster` directly; tell `scrummaster` which panes will send lessons, so it saves them, with the endsession skill, only once all have arrived, and reports
   what it saved (brief 6); lessons kept in your own context can be lost to compaction. Only then close each pane with
   `hc kill <name>` and `hc rm <address>`. Inside this session, the lessons go to the Scrum Master's address in
   `team.md`, and the close is the one under "Inside this session": TaskStop every role still running and empty `team.md`.

## Cost: what a story reads and where it goes

A story is eight to ten agent turns, and the same few files are read in every one. Counted on 2026-11-11, in
characters, which is what the ratios turn on: one story's refinement was 46.3k, `SKILL.md` 14.5k, `briefs.md` 12.8k,
and a design document it named 133.6k. Eight agents reading the whole refinement is 370k characters on that one file
— and each of them also reads this skill's two files.

- **Brief a slice, not the document.** Tell each agent which ACs, rows and design sections its work touches, and let
  it read those; the whole refinement is for gate 1 and the gate-2 pair, never for a fix round. A fix-round brief
  names the findings and the rows they touch, and says "read only those rows".
- **One reader per question.** The gate-2 pair, the Reviewer and the product owner each read the refinement once for
  their own gate; the TestWriter reads the ACs, the scenario rows and the How lines before the build and only the rows
  its sites serve after it, and the Scrum Master reads only the How lines' signers, when the security role is on, and
  otherwise not at all, since its checks are scripts and a diff. A second agent that re-reads the refinement to check the first — a line check
  beside a review, say — is usually the cheaper one to drop: the pair already checks its own lines, and the Reviewer
  is the independent read.
- **The gate files replace the message, not the file.** `gate3.md` and `gate3-tests.md` are read by a replacement
  Developer or TestWriter, and by the Scrum Master when it compares the site table with the diff; neither then needs
  the build's message history.
- **A short report is a cheaper report.** Fifteen lines, verdict first, is in every brief because a 60-line report is
  re-read by the product owner and often quoted back to the Developer; it is also what `hc read`
  returns and what the receiving pane reads (inside this session, what the receiving role reads).
- **Do not re-read what you just wrote.** After an edit the file's state is known; read it only when a teammate has
  written to it since (check the mtime) or when a finding argues about its text.

## Red flags: the story stops here

| What you see | What it means |
| --- | --- |
| A code comment explains why an AC does not hold at some moment, place or case | An unmet AC decided by the Developer: BLOCKED |
| With the security role on, a How line on identity, authorisation, data or secrets carries only the pair's signature | A security choice settled without the role: the security pane reads it and signs it, or the disagreement goes to the stakeholder |
| With the security role on, the story is called done while the security review says CHANGES or has said nothing | A security finding passed over: the story is not done until both the Reviewer and the security role approve |
| The security role signs a point, or ticks one under another's tag | The role deciding a what: it is consulted, and the product owner or the stakeholder decides, as for the Architect |
| "A plan finding (or a performance, or a constraint) justifies leaving AC n out" | A conflict between two requirements is a what-point: the product owner decides it, recorded in the refinement; if the answer narrows the AC, the stakeholder does |
| The Architect marks its own open point `- [x]`, or a resolved point ends with a Developer's role | Nobody decided it: the product owner answers it, or the stakeholder when it changes an AC; the checker fails any other decider |
| The product owner settles a design question, or answers a message meant for the pair | What and how mixed: a design question goes to the pair, who settle it between them |
| A pane changes, narrows or drops an AC in a message to another pane | The Scrum Master sets it straight with that pane directly; the point goes to `main` with its options, for the stakeholder |
| The Scrum Master edits a file, picks a fix or answers a point | Facilitation turned into content: it reports the gate status and whose each failure is, nothing more |
| The Developer edits a test file, the TestWriter mutates a file in the working tree, or the Developer edits a file under mutation without the TestWriter's answer | Two writers on one file: the Developer's runs go red on a mutant, a restore wipes an edit, or a mutation proves an old version |
| A site-to-test row counts as proved though its site was edited after it went red | A stale proof: the row is unproved until the TestWriter mutates the site again; its "Proved on" hash shows it |
| A refinement names a function, a schema or library choice, or a design option | How in the refinement: move it to the notes for gate 2, where the pair decides it |
| The Architect and the Developer agree on something no How line records | The Reviewer cannot check it: write the line, or it was not agreed |
| The pair changes, narrows or drops an AC between them | Only the stakeholder changes an AC: stop, and bring it to the product owner |
| A review brief lists the Developer's limitation as a constraint to respect | The Reviewer can no longer find it: brief the AC, not the limitation |
| "The story delivers value once story Y lands", yet `Waits on: none` | `Delivers value alone` is no: combine the stories before the GO |
| The refinement says "None" under conflicts without a reason | The checker fails it; an empty list is a claim and needs its reason |
| A second fix round on the same check | Stop patching: write the contract and a scenario table first |
| A gate-1 or gate-2 pane runs the whole suite, a test file no grep named, or a script that tries an idea | A run no scenario row names: stop it; the idea goes to "Notes for gate 2" |
| A gate-1 or gate-2 pane makes a paid or live call, or a run writes outside the scratch path | A run that is the main session's, or that touched the stakeholder's own data: stop it; the Developer lists the row as `live`, and the main session runs it once at gate 1 and records what it gave |
| A row's "Today" cell says "new" or "no row asserts it" for a row nobody grepped for, or was filled in by the Architect | A run that was never made: the Developer runs the row or names the grep, and the Architect copies the cell as sent |
| A row's "Carrier" cell reads `none today` and no open point names the row | A promise nothing carries: the checker fails it; price the options before the GO |
| Every cell of a set reads `n/a`, or two sets are called independent though one function reads both | The cross-product was not thought through: place each cell on a row, and cross the sets that meet |
| The stakeholder's answer is recorded and the work goes on without `Re-read:` | Another AC or row may still promise what the answer gave up: grep every cell of both tables, the cell lines and the user story first |
| The user story's want or an AC's "Criterion" names a tool, a field, a file, a format version or a row id | A means, not an outcome: rewrite it as what the user sees, and move the means to the scenario rows |
| A test's own comment says what it does not assert ("the save asks" where the row requires the question's words) | The expectation was narrowed to the code: fix the code to the row, then widen the assertion |
| A teammate reports a defect in a file another teammate wrote minutes ago, without its mtime | It may be reading a snapshot: quote the line from disk before acting on it |
| The story lifts or rewords a refusal, and the estimate's basis names no test row that expects it | The rows come in the same pass as the code and are counted before it; grep the refusal's text first |
| A story starts in a repository without `.claude/delivery.md` | Every brief and both checkers lack their commands and paths: stop, and offer to write the project file first |

The checker counts declared fields (the user story's `As`, `I want` and `so that`, `Waits on:`, scenario ids,
`Answer:`, `Serves:`, the decider at a resolved point's end, each row's "Today" and "Carrier" cells, each set's
`Cell:` lines or its `Enumerator:` line, and the `Re-read:` of a point the stakeholder decided) and reads no prose;
it does not read the "How" section. It cannot see whether a run was made or a grep was run, only that the cell
says which, and it cannot tell a right carrier from a wrong one.
Four things stay a judgement: whether `Waits on: none` is true; whether the scenario rows cover every moment, place and
stored state the backlog item names (an AC that says "every moment" with one row passes the checker); whether the
refinement's user story is the backlog item's; and whether the user story's want and each AC's criterion are outcomes
the user can observe. The product owner judges all four against the backlog item in its own step (`briefs.md` section
3), before the GO question, which carries the user value line.
