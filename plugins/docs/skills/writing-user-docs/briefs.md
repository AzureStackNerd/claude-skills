# Briefs for writing user docs

The lead fills each brief and sends it as the subagent's prompt, or by `SendMessage` to a kept role that already
reported, at the agent ID `team.md` in the scratch folder holds for it. Replace `<repo>` with the repository's absolute path, `<scratch>` with the scratch folder named at phase 0,
`<skill dir>` with this skill's folder, and `<files>` with the files in scope from `target.md`.

Every brief keeps its four lines **Reads**, **Runs**, **Return** and **Long output** as written; the lead fills them in
and never drops one.

## 0. Product owner: the target

You are the product owner for a rewrite of user documentation in `<repo>`. Before anyone writes, settle what the text
describes.

Propose, in `<scratch>/target.md`:

- The version the text describes: the released version users have installed (the latest release, tag or published
  package, with where you read it), not the branch. Without tagged releases, the version is what the install route
  serves (for a plugin marketplace or a `git` install, the default branch). Name the released version's ref (a tag, a
  commit or a branch), which every claim is checked against, and every feature on the working branch that the
  released version lacks.
- The files in scope, by path: `<files>` as the user named them, plus any page that repeats their content; and the
  base commit the rewrite starts from (`git rev-parse HEAD`).
- How each file reaches its readers: a release script (name it), a manual copy, a docs site, a package registry, or
  the repository's own page; for a repository, the branch it lands on and whether through a pull request.
- The audiences on each page (user, operator, developer, or others) and which sections are for which.
- Every item the repository does not settle, as a question for the user with your recommendation.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: the version, the routes, then the open questions.
**Long output:** goes in `<scratch>/target.md`, returned by path; if the harness refuses your file write, write it
with a shell command (a heredoc or redirection).

## 1. Developer: the constraints and the baseline

You are the developer for a rewrite of `<files>` in `<repo>`. You own the tests, the links, the rendered page and the
publish route. Read `<scratch>/target.md` and `<scratch>/house-style.md` first.

Write `<scratch>/constraints.md`:

- **Pinned text, per section of each file in scope:** every heading and sentence a test asserts. Find the tests that
  read the files (grep the tests for each file's name), then read each assertion itself: give its `file:line`, the
  exact string or pattern, and the section it must stay in. Never infer a pin from a test's name.
- **Pointers in:** every file outside the docs that points into them, each with its `file:line` and what it points at:
  scripts that print, copy or parse the doc, other pages that link to a heading or anchor, schema or code comments
  that cite a section.
- **The commands** you will use at the gate to lint and to render the page: the project's own first. When it has
  none, name the tool you propose and do not install it. Render on this machine only: sending the page to an outside
  service publishes it.
- **The publish route, checked:** read the script or configuration of the route `target.md` names, and write what it
  copies, from where and to where, so the files in scope are the files the readers get.

Then run the whole test suite once, before any rewrite, with the project's own command for it (from its instructions,
CI configuration or package scripts; name which), and save its pass and fail lines to `<scratch>/baseline-suite.txt`.

On the paragraph path: the pinned text and pointers for the section that holds the paragraph only; the suite still
runs once.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** you own the tests: run the whole suite once, as above, and nothing else.
**Return:** at most about 15 short lines, the result first: the count of pinned items and pointers, the suite's pass
and fail counts, the lint and render commands.
**Long output:** goes in `<scratch>/constraints.md` and `<scratch>/baseline-suite.txt`, returned by path; if the
harness refuses your file write, write it with a shell command (a heredoc or redirection).

## 2a. Product owner: what must be understood and what is true

You are the product owner. You decide what a reader must understand and what is true. Read `<scratch>/target.md`,
`<scratch>/house-style.md`, the files in scope and the code they describe, at the released version's ref that
`target.md` names (`git show <ref>:<path>`), not the working copy.

Write `<scratch>/po-brief.md`:

- **Capability inventory:** one row per capability: capability, audience, why it matters to that audience, and the
  evidence as `file:line` in the code (never a line of the old page).
- **Differentiators:** what this product does that the reader's alternatives do not, each with its evidence.
- **Must-keep facts:** per feature, every fact a reader needs to use it (a prerequisite, a command, a setting, a
  limit, an upgrade step).
- **Limits and roadmap:** what it does not do, and what is planned, worded as planned.
- **Unproven claims:** every claim in the old page or the product's description that nothing in the code proves; none
  may be stated as fact.
- When only one file is published: what belongs in it at all.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: the counts of capabilities, must-keep facts and unproven
claims, then anything you could not settle.
**Long output:** goes in `<scratch>/po-brief.md`, returned by path; if the harness refuses your file write, write it
with a shell command (a heredoc or redirection).

## 2b. Marketing and communication: who reads it and what they hear first

You are the marketing and communication specialist. You decide how a newcomer meets the product. Read
`<scratch>/target.md`, `<scratch>/house-style.md`, the files in scope and the product's own description.

Write `<scratch>/marketing-brief.md`:

- **Target reader per page:** who arrives, from where, knowing what.
- **The problem in the reader's words:** the sentence they would type into a search box.
- **The pitch:** three candidates, the one chosen, and why.
- **Value propositions:** at most five, each one sentence.
- **How it works in 30 seconds:** a short story with one concrete example (a real command, input or result).
- **Heading outline** for each page, with the audience of each section.
- **Line budget:** the line count for the newcomer part (everything before the first Reference section), and your
  judgement of the Reference part: what a user needs there and what belongs in another file.

Mark every claim you are not sure the product backs with `[check]`, in place. The product owner settles each before
the writer starts.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: the chosen pitch, the budget, the number of `[check]`
marks.
**Long output:** goes in `<scratch>/marketing-brief.md`, returned by path; if the harness refuses your file write,
write it with a shell command (a heredoc or redirection).

## 2c. Product owner: settle marketing's claims

Settle every claim in the chosen pitch, the value propositions and the 30-second story of
`<scratch>/marketing-brief.md`, marked or not, and every other line marked `[check]`. Start with the pitch and the
story: false claims come from there. Check against the code at the released version's ref in `<scratch>/target.md`.
For each claim, write one line in `<scratch>/settled-claims.md`: the claim, then `true: <file:line>`,
`false: drop it`, or `unproven: drop it` (or the wording that states it as unchecked).

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: the counts of true, false and unproven.
**Long output:** goes in `<scratch>/settled-claims.md`, returned by path; if the harness refuses your file write,
write it with a shell command (a heredoc or redirection).

## 3. Writer: the text

You are the writer. Rewrite `<files>` in `<repo>` so a newcomer understands within 30 seconds what the product does
and why they want it, while every must-keep fact stays true and present. Edit only `<files>`.

Read, in this order: `<scratch>/house-style.md`, `<scratch>/target.md`, `<scratch>/constraints.md`,
`<scratch>/po-brief.md`, `<scratch>/marketing-brief.md`, `<scratch>/settled-claims.md`.

- `constraints.md` is binding. For each pinned item: keep the heading text, keep the pinned sentence inside its
  section, or name the test that must change and why. A pointer in keeps working: keep the heading it points at, or
  name the file that must change.
- Use the chosen pitch, the story and the outline from marketing; use a claim only as `settled-claims.md` settles it.
- Keep the newcomer part within the line budget.

Write `<scratch>/writer-report.md`: the newcomer part's line count against the budget; each pinned item, kept or the
test it names; each must-keep fact and the heading it sits under; each file outside the docs that must change (a
test, a script, another page) and why; each fact you could not place, as a question.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: the line count against the budget, the tests you named,
the facts you could not place.
**Long output:** goes in `<scratch>/writer-report.md`, returned by path; if the harness refuses your file write, write
it with a shell command (a heredoc or redirection).

On the paragraph path, the same brief with the paragraph named in place of the whole file; read only
`<scratch>/house-style.md`, `<scratch>/target.md` and `<scratch>/constraints.md` (the developer's list for its
section), and there is no line budget. The report then also names every fact the old paragraph held that the new one
drops, with the line of the page where it still stands (a fact that stands nowhere else stays in the paragraph), and
every claim the new paragraph makes that the old one did not.

## 4a. Product owner: truth review

Review the new `<files>` in `<repo>` for truth, after reading `<scratch>/house-style.md`. Check every claim against
the code at the released version's ref in `<scratch>/target.md` (`file:line`), check that every must-keep fact in
`<scratch>/po-brief.md` is present, that nothing unproven is stated as fact, and that no section mixes audiences.

A finding names the line, quotes it, and says how a reader would be misled or lose a fact. Anything else is a nit:
leave it out.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: approved, or the number of findings.
**Long output:** the findings go in `<scratch>/review-po.md`, returned by path; if the harness refuses your file
write, write it with a shell command (a heredoc or redirection).

## 4b. Marketing: message and length review

Review the new `<files>` in `<repo>` against `<scratch>/marketing-brief.md`, after reading
`<scratch>/house-style.md`: does the opening carry the chosen pitch
and the 30-second story, does the newcomer part keep to its line budget (count the lines), and is the Reference part
worth its length.

A finding names the line, quotes it, and says how a newcomer would be misled or give up. Word choice and taste are
nits: leave them out.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: approved, or the number of findings, and the measured
line count against the budget.
**Long output:** the findings go in `<scratch>/review-marketing.md`, returned by path; if the harness refuses your
file write, write it with a shell command (a heredoc or redirection).

## 4c. Cold reader

A fresh one-shot agent. Give it nothing from the team: no brief, no pitch, no inventory. Paste the newcomer part of the
page (everything before the point where marketing's outline ends it) below the questions.

You have never seen this product. Read only the text below. Answer in your own words, two or three sentences each:

1. What is this?
2. Why would I want it?
3. How do I start?

Then name the first line where you would have stopped reading, if any, and why.

**Reads:** read only the text below; open, list or search no file.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: your three answers.
**Long output:** none; if you need more room, write it to `<scratch>/cold-read.md` with a shell command and return
the path.

The lead saves the answers to `<scratch>/cold-read.md` and compares them with the inventory and the chosen pitch. A
wrong or missing answer becomes a finding against the section of the outline that should carry it.

## 5a. Writer: the fix round

Read `<scratch>/house-style.md` first; every line you write keeps it. Fix these findings in `<files>`, all in this one
round: `<the findings the rewrite caused, from findings-check.md, or the gate's mechanical fixes>`. Change nothing
else. For each finding, report the line you changed.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: one line per finding with the line you changed.
**Long output:** goes in `<scratch>/writer-fixes.md`, returned by path; if the harness refuses your file write, write
it with a shell command (a heredoc or redirection).

## 5b. Reviewer: re-check your own findings

Re-check only these findings of yours against the fixed `<files>`: `<the reviewer's own findings>`. Do not review the
rest of the page again. For each: fixed, or still failing with the line quoted.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: one line per finding.
**Long output:** goes in `<scratch>/recheck-<role>.md`, returned by path; if the harness refuses your file write,
write it with a shell command (a heredoc or redirection).

## 6a. Developer: the gate

First make each change outside the docs that `<scratch>/writer-report.md` names (a test, a script, another page
that points in), no wider than the new text needs. Then prove the rewritten `<files>` in `<repo>` against
`<scratch>/constraints.md`, `<scratch>/baseline-suite.txt` and `<scratch>/house-style.md`. Write one line per check
to `<scratch>/gate.md`, each with the command and its result. A check that fails on the page's own text goes back to
the lead as a mechanical fix for the writer, with the line named; you run the gate again after it.

- **Red, then green:** for each test the change wrote or touched, plant a break in the working copy (remove the
  pinned sentence, or move it out of its section), run that test and see it fail, undo the break, and see it pass. A
  test that pins text the rewrite moved or reworded counts as touched, even when its own file did not change.
- **Rendered and linted:** run the lint and render commands from `constraints.md`. Read the rendered text for a star,
  underscore or backslash that vanished or turned text italic.
- **Anchors and pointers:** every `#anchor` link in `<files>`, and in every pointer in from `constraints.md`, matches a
  heading of the new text; every other pointer in (a script that parses a heading, a comment that cites a section)
  still finds what it points at.
- **Suite:** run the whole suite; every failure must already be in `baseline-suite.txt`.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** you own the tests: run what this brief names, and undo every planted break before you return.
**Return:** at most about 15 short lines, the result first: pass, or each failing check.
**Long output:** goes in `<scratch>/gate.md`, returned by path; if the harness refuses your file write, write it with
a shell command (a heredoc or redirection).

## 6b. Test peer reviewer

A fresh one-shot agent, only when a test file changed. Give it the diff of the test files alone and
`<scratch>/constraints.md`, never the developer's conclusion.

Review this change to the tests. For each changed assertion: does it still fail when the text it guards is wrong, does
it assert what `constraints.md` says the text must keep, and does it pass on the new text for the right reason? A
finding names `file:line` and the wrong result it allows; anything else is a nit, leave it out.

**Reads:** read only inside `<repo>` and `<scratch>`; list or search nothing outside them.
**Runs:** run no tests, scripts or probes.
**Return:** at most about 15 short lines, the result first: approved, or the findings.
**Long output:** goes in `<scratch>/test-review.md`, returned by path; if the harness refuses your file write, write
it with a shell command (a heredoc or redirection).
