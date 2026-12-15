---
name: writing-user-docs
description: Use when rewriting or creating user documentation (a README, a plugin or package page, a docs-site page, a getting-started guide) so a newcomer quickly grasps what the product does and why they would want it, when fixing a paragraph of such a page, or when a docs rewrite keeps costing review rounds, breaks tests that pin its text, describes an unreleased version, or states claims the code does not back.
---

# Writing user docs

## Overview

A page a newcomer reads must answer three questions within 30 seconds: what is this, why would I want it, how do I
start. A rewrite that chases that answer loses facts, invents claims and breaks what tests and other files pin to the
old text, and each of those costs a review round. This skill prevents them by order: **what is true, what is pinned and
who reads the page are settled before anyone writes**, and every review finding is checked against the old text before
anyone fixes it.

A small team does the work. The main session is the lead; the other roles are subagents of this session, one-shot or
kept between phases.
`briefs.md` in this folder holds the brief for every role and phase; `house-style.md` is the style every role reads.

## Choose the path first

Say which path you take and why in the first reply, before any brief goes out, and name the roles it runs (a user who
asked for fewer roles hears why the developer is among them: it owns what tests and other files pin). Say in the same
reply which way the team runs and why: The team runs inside this session in every place, as subagents, with or
without herdr and with Claude Code's agent teams on or off, so it needs nothing beyond Claude Code.

| The change | Path |
| --- | --- |
| A rewrite of a page, a new page, or a new user-facing feature that needs its own text | **Full path**: phases 0 to 7, every role |
| A paragraph fix: one paragraph or table row changes, no claim about what the product does is added | **Paragraph path**: phase 0 in one line by the lead alone (the target version, the file, the base commit and the publish route), the developer's phase-1 list for the touched section only, the writer, then the developer gate (phase 6) and publish (phase 7) |

On the paragraph path the writer reads `target.md`, `constraints.md` and `house-style.md` only, and its report names
every fact the old paragraph held that the new one drops, with the line of the page where it still stands (a fact that
stands nowhere else stays in the paragraph), and every claim the new paragraph makes that the old one did not. The
lead reads that report before the gate: a new claim moves the work to the full path.

A paragraph fix that turns out to add a claim, move a heading or touch a second section takes the full path from
phase 1; say so when it happens.

## The team and who decides

| Role | Who | Decides and owns |
| --- | --- | --- |
| Lead | The main session | Runs the phases, settles open points (the user only for what is theirs), checks every reviewer finding against the old text before a fix round, commits and publishes on the user's word |
| Product owner | Subagent `po` | WHAT must be understood and what is true: the capability inventory with evidence as `file:line`, the differentiators, the must-keep facts, limits and roadmap, the unproven claims; what belongs in the published page when only one file is published |
| Marketing and communication | Subagent `marketing` | The target reader per page, the problem in the reader's words, the pitch, the value propositions, the 30-second story, the heading outline and the line budget |
| Writer | Subagent `writer` | The text, from both briefs and the developer's constraints; edits only the documentation files in scope |
| Developer | Subagent `developer` | Everything mechanical: the text a test pins, the links and anchors, the rendered page, the baseline and the gate, the publish route |

Two more agents are fresh and one-shot, never given anyone's conclusion: the **cold reader** (phase 4) and the **test
peer reviewer** (phase 6).

A kept role keeps its context between phases: spawn it with the Agent tool, without a `name`, with its first phase's
brief as the prompt and a `description` that starts with its role (`writer: phase 3`). Write the agent ID from its
spawn result into `team.md` in the scratch folder (`<role>: <agent ID>`), and send its later brief with `SendMessage`
to that agent ID after its first report came back. Without a `name` it stays an ordinary subagent with agent teams on
or off; with agent teams off a subagent cannot be named at all. A one-shot subagent per phase works too, since every
phase hands over through files in the scratch folder.

A kept role whose turn fails is replaced by a new spawn that picks up from the scratch folder's files; its agent ID
replaces the old one in `team.md`, and nobody messages the failed one again, since a stopped subagent wakes on a
message. When the page is published, stop every kept role still running with TaskStop, send none of them anything
more, and empty `team.md`.

## The scratch folder and the briefs

At phase 0 the lead names a scratch folder outside the repository: the project's own scratch path when its
instructions name one, else a new folder in the system's temporary directory. Every role's output lands there, under
the file name the phase gives. Copy `house-style.md` from this folder into it at phase 0, and append the project's own
style rules (from its instructions, contributing guide or style guide, each quoted with its source).

Every brief, from `briefs.md`, carries four lines, and the lead never drops one:

1. Reads stay inside the repository and the scratch folder.
2. No tests, scripts or probes, unless the role owns them (only the developer does).
3. The return is at most about 15 short lines, the result first.
4. Anything longer goes into the role's file in the scratch folder, returned by path; when the harness refuses a
   subagent's file write, the subagent writes it with a shell command (a heredoc or redirection).

## The phases

### Phase 0: the target, before anyone writes

The lead, with the product owner, settles and writes `target.md`:

- **The version the text describes.** Default: the released version users have installed (the latest release, tag or
  published package), never an unreleased branch. A project without tagged releases releases what its install route
  serves (for a plugin marketplace or a `git` install, the default branch). A feature only on another branch is
  described only when the user says the page ships with it. `target.md` names the released version's ref (a tag, a
  commit or a branch), and every role that checks a claim against the code reads the code at that ref
  (`git show <ref>:<path>`), not the working copy.
- **The files in scope**, each by path, and **the base commit** the rewrite starts from, which phase 5 compares with.
- **How each file reaches its readers**: a release script, a manual copy, a docs site, a package registry, or the
  repository's own page; and for a repository, the branch it lands on and whether through a pull request. This is the
  route phase 7 publishes by.
- **The audiences that must stay apart** (for example user, operator, developer), and which part of each page is for
  which.

Ask the user once, with every unclear item in one message, numbered, each with a recommendation, when the repository
does not settle it; act on the answers per number. Do not start phase 1 with an item open.

### Phase 1: the developer's constraints, before the briefs go to the writer

The developer writes `constraints.md` and `baseline-suite.txt`:

- **Pinned text, per section:** every heading and sentence a test asserts, read from the test assertions themselves
  (`file:line` of the assertion, the exact string or pattern), never guessed from test names. A grep for the doc's file
  name across the tests finds the readers.
- **Pointers in:** every file outside the docs that points into them: scripts that print or parse the doc, other
  READMEs and pages that link to a heading, schema or code comments that cite a section.
- **The baseline:** the whole test suite run before the rewrite, its pass and fail lines saved, so phase 6 can tell a
  new failure from an old one. The whole suite is the project's own command for it (its instructions, CI
  configuration or package scripts), named with the result.
- **The commands** phase 6 will use to lint and render the page: the project's own first. When the project has none,
  name the tool and ask the lead before installing anything. Render on this machine: sending the page to an outside
  service to render it publishes it, so that needs the user's yes.
- **The publish route, checked:** the route `target.md` names, read in its script or configuration (what it copies,
  from where, to where), so phase 7 publishes the files the readers actually get.

These are hard constraints for the writer. For each pinned item the writer keeps the heading text, keeps the pinned
sentence inside its section, or names the test that must change and why. A test change is the developer's, and it is
proven at phase 6.

### Phase 2: the product owner and marketing, in parallel

Both briefs go out at once; each role writes its own file.

- **Product owner, `po-brief.md`:** the capability inventory (capability, audience, why it matters, evidence as
  `file:line` in the code, not in the old page); the differentiators; the must-keep facts a reader needs to use each
  feature; limits and roadmap; the claims that are unproven and must not be stated as fact.
- **Marketing, `marketing-brief.md`:** the target reader per page; the problem in the reader's words; three pitch
  candidates and the one chosen, with why; the value propositions; a "how it works in 30 seconds" story with one
  concrete example; the heading outline; the line budget (see below). Every claim marketing is not sure the product
  backs is marked `[check]`.

**Every `[check]` is settled before the writer starts, and so is every claim in the chosen pitch, the value
propositions and the 30-second story, marked or not.** The pitch and the example story are where false claims come
from. The lead sends them to the product owner, who answers each in `settled-claims.md`: true (with its evidence),
false (drop it), or unproven (drop it, or word it as unchecked).

### Phase 3: the writer writes

The writer gets `target.md`, `constraints.md`, `po-brief.md`, `marketing-brief.md`, `settled-claims.md` and the
scratch copy of `house-style.md`, and edits only the files in scope. It writes `writer-report.md`: the line count of
the newcomer part against the budget; each pinned item, kept or the test it names; each must-keep fact and the heading
it now sits under; each file outside the docs that must change (a test, a script, another page), and why; any fact it
could not place (a question to the lead, never a silent drop).

**The lead reads `writer-report.md` before phase 4.** A newcomer part over its budget, a pinned item neither kept nor
given a test, or an unplaced fact goes back to the writer before any reviewer sees the page.

### Phase 4: three reviews, in parallel

- **Product owner, truth (`review-po.md`):** every claim on the new page checked against the code (`file:line`), every
  must-keep fact present, nothing unproven stated as fact, no audience mixing.
- **Marketing, message and length (`review-marketing.md`):** does the opening carry the chosen pitch and story, does
  the newcomer part keep to the budget, is the Reference part worth its length.
- **Cold reader (`cold-read.md`):** a fresh agent with no context and no brief from the team reads only the newcomer
  part (as the line budget bounds it) and answers, in its own words: what is this, why would I want it, how do I
  start. The lead compares the answers with the product owner's inventory and the chosen pitch; a wrong or missing
  answer is a finding, which the lead writes against the section of the outline that should carry that answer.

A finding names the line, quotes it, and says how a reader would be misled, lose a fact or give up. Anything else is a
nit and goes on no list: no word choice, no taste, no "could be clearer".

### Phase 5: one fix round

1. **The lead checks every finding against the old text first**, in `findings-check.md`: is the problem in the old
   page too (`git show <base>:<file>` or the diff)? A finding the rewrite caused goes to the writer. A finding that
   was already in the old text, reworded or not, is listed for the user with the old line, and fixed only on their
   word. A finding partly old and partly new is split: what the rewrite changed (a dropped hedge, a lost fact) goes to
   the writer. A nit a reviewer sent anyway is dropped here and goes on no list.
2. The writer fixes the findings it got, all in one round, and reports each fix by line.
3. Each reviewer re-checks **only its own findings**, never the whole page again. The cold reader is a fresh agent
   again, given the fixed newcomer part.

A finding that still fails its re-check goes to the user with both texts; there is no second round unasked.

### Phase 6: the developer gate

The developer first makes each change `writer-report.md` names outside the docs (a test, a script, another page that
points in), no wider than the new text needs. Then it writes `gate.md`, and the page is not offered to the user until
every line passes. A check that fails on the page's own text (a broken anchor, a star outside a code span, a lint
error) goes back to the writer as a mechanical fix with the line named, and the gate runs again; it opens no review
round.

- **Each test the change wrote or touched** is seen red on a planted break (the pinned sentence removed or moved out of
  its section in the working copy) and green on the real text, the break then undone. A test that pins text the
  rewrite moved or reworded counts as touched, even when its own file did not change.
- **The page is rendered and markdown-linted** with the phase-1 commands. Read the rendered text: a star, underscore or
  backslash outside a code span vanishes or turns italic there.
- **Every anchor link resolves**: each `#anchor` in the files in scope, and in every pointer-in from phase 1, matches a
  heading of the new text. **Every other pointer in** (a script that parses a heading, a comment that cites a section)
  still finds what it points at.
- **The suite shows no failure that `baseline-suite.txt` did not have.**
- **A peer review of the test changes alone**, by a fresh one-shot agent given only the diff of the test files and
  `constraints.md`. When no test file changed, `gate.md` says so and there is nothing to review.

### Phase 7: publish on the user's word

Commit and publish only on the user's word, by the route `target.md` names. Then read the published page back from
where readers get it (the registry page, the docs site, the repository's rendered page, or the copy the release
script made) and compare it with the committed text.

## The line budget

Marketing sets the budget at phase 2 for the newcomer part, everything before the first Reference section, and judges
the Reference part too: what it holds that a user needs, and what belongs in another file. Its outline marks where the
newcomer part ends, so a page without a Reference heading has that boundary too. When only one file is published, the
product owner decides what belongs in it at all; marketing then decides where on the page it sits. A newcomer part
over its budget goes back to the writer at phase 3, and is a marketing finding at phase 4 if it still is; either way
it is measured in lines, never a taste call.

## Quick reference

| Phase | Who | Writes to the scratch folder | Done when |
| --- | --- | --- | --- |
| 0 Target | Lead and product owner | `target.md` | Version, files, route and audiences all named |
| 1 Constraints | Developer | `constraints.md`, `baseline-suite.txt` | Every pinned item read from its assertion; suite run once |
| 2 Briefs | Product owner and marketing | `po-brief.md`, `marketing-brief.md`, `settled-claims.md` | No `[check]` left open |
| 3 Write | Writer | `writer-report.md` | Budget, pinned items and must-keep facts accounted for |
| 4 Review | Product owner, marketing, cold reader | `review-po.md`, `review-marketing.md`, `cold-read.md` | Findings only where a reader is misled, loses a fact or gives up |
| 5 Fix | Lead, then writer, then each reviewer | `findings-check.md` | Each finding traced to old or new text; own findings re-checked |
| 6 Gate | Developer and a test peer reviewer | `gate.md` | Red then green, rendered, linted, anchors, no new suite failure |
| 7 Publish | Lead, on the user's word | | The published page read back |

## Common mistakes

| Mistake | What it costs | The phase that prevents it |
| --- | --- | --- |
| Describing the branch instead of the released version | Users read about features they do not have | 0 |
| Learning about pinned text from a red test after the rewrite | A rewrite round to put headings and sentences back | 1 |
| Checking the product owner's facts against the old page instead of the code | Old falsehoods survive, new ones look sourced | 2 |
| Letting the writer use the pitch or the example before the product owner settled them | The truth findings of the review | 2 |
| Fixing a finding without checking whether the old text had it | A fix round spent on what the rewrite did not cause | 5 |
| Calling the page done on a green suite | A test that cannot fail, a broken anchor, a page that renders wrong | 6 |
