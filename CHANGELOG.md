# Changelog

Changes per plugin, newest first. This file starts with `docs` 0.1.0. For `delivery` up to 0.13.0, see
[Upgrading delivery](README.md#upgrading-delivery) in `README.md`: a note for 0.3.0 and for 0.5.0 to 0.13.0.

## delivery 0.14.1 (2026-12-15)

- Inside the session, a compaction of the product owner's own session no longer reads as the end of the roles: they
  survive it (seen with every role idle at the compaction), so the product owner re-reads `team.md` and the gate
  files and goes on with the same roles. After a restart the roles in a left-over `team.md` are gone and replaced.
- A failed role is stopped with TaskStop only when its run is still going; a role whose run has ended answers "No
  task found" or "not running" and has nothing to stop. Either way nobody messages it again. The close stops every
  role still running.

## delivery 0.14.0 (2026-12-15)

- herdr is optional. At a story's start the product owner runs the new `team-mode.mjs`, which prints `panes` or
  `session` and the reason (herdr's `hc` found, and whether this session runs in a herdr terminal), and tells the user
  which way the team runs and why.
- In a herdr terminal the team runs in panes as before. Otherwise it runs inside the session as subagents started
  without a name, with the same roles, gates and checks: addresses in `team.md` in the story's scratch folder, each
  role's sent messages logged to `messages/<role>.md` for the Scrum Master, the product owner waking on each role's
  report or message, a failed role replaced with a new address, and every role stopped at the close and at the time
  box's end.
- The user may ask for the team inside the session even where panes could run; asked for panes where they cannot
  run, the product owner says why and waits for the user's choice.

## docs 0.2.0 (2026-12-15)

- The docs team says in its first reply that it runs inside the session in every place, with or without herdr.
- A kept role is spawned without a name and reached by the agent ID from its spawn result, kept in `team.md` in the
  scratch folder, so it also works with Claude Code's agent teams off, where a subagent cannot be named. A failed
  kept role is replaced under a new agent ID, and every kept role is stopped when the page is published.

## docs 0.1.0 (2026-12-15)

- New plugin `docs` with the skill `docs:writing-user-docs`. A small team (product owner, marketing and
  communication specialist, writer, developer) rewrites or creates a README or other user-facing page. Its aim: a
  newcomer understands within 30 seconds what the product does and why they want it, while every fact a reader needs
  stays true and present.
- What is true, what tests and other files pin, and who reads the page are settled before anyone writes: the target
  version (the released one by default), the text tests assert, and every claim in the pitch and the example story.
- Three reviews (truth, message and length, and a cold reader with no context), one fix round in which the lead first
  checks each finding against the old text, and a developer gate: tests seen red on a planted break, the page
  rendered and linted, anchors resolved, no suite failure the baseline did not have.
- A paragraph fix takes a shorter path: the developer lists the pinned text of the touched section, the writer
  changes the paragraph, and the developer's gate checks it.
- Install with `claude plugin install docs@azurestacknerd-skills`.
