# Refinement: #{id} {title}

<!-- Every "## " section below is required, except "Threat model", "Notes for gate 2" and "How"; check-refinement.mjs
fails the file when a required one is missing or empty. A refinement holds what and why; how is decided at gate 2.
The security role: when the product owner's brief gives the story's word on it, write that word as a line of its own
here, at the margin, under the title: "Security role: on" or "Security role: off". It wins over the project file's
"securityRole"; without it the project file decides, and without that the role is off. -->

## User value

As {role}, I want {what}, so that {why}.

When this is done, {who} {can do or gets what}, at {which moment}.

<!-- The first paragraph is the user story, the same sentence that opens the backlog item's description; it may wrap over
lines, and its want is an outcome the user sees, never a means such as a tool, a field or a format version.
check-refinement.mjs fails a "User value" that does not open with "As <role>, I want <what>, so that <why>.".
The second paragraph names the moment the user sees it. -->

## Delivers value alone

yes: {why a user sees the value without another story landing first}
Waits on: none

<!-- "Waits on:" appears once: exactly "none", or the backlog items the value waits on; a yes that waits on anything
fails. A story with no value alone is combined with the ones that make it valuable, and the combination is refined
(the Architect returns NO VALUE ALONE instead of this file). Only when no value
cut exists (the combination is too big and cuts only by layer) write
"no: no value cut exists; {why}" and name what it waits on. -->

## Threat model

Who reaches what: {who reaches which part of the product, and through which entry point}
Data at stake: {which data the story reads, writes or moves, at rest and in transit}
Where secrets sit: {where a key, token or password would sit, or that none is involved}

<!-- Only when the security role is on for the story; delete this section when it is off. The security role sends it
and the Architect writes it, before the GO. check-refinement.mjs then fails the file without this section, or when it
holds neither form: the three labelled lines, each filled, or, for a story that touches none of identity,
authorisation, data protection or secrets, the one line "Touches none: {why, in at least 20 characters}" in their
place, never both. With the role off the section is not read. -->

## Acceptance criteria

| AC | Criterion | Scenarios | Proving test |
| --- | --- | --- | --- |
| AC1 | {an outcome the user can observe, in the user's words} | S1, S2 | {a test file in the project's tests and "the row name"} |

<!-- An AC is an outcome, never a means: no tool, field, file, format version or row id in "Criterion". The means
belong in the scenario rows and the proving test. -->

## Dimensions

| Dimension | Values | Rows |
| --- | --- | --- |
| {the thing that varies: an operation, a moment, a scope, a record format} | {every value it can take, comma separated} | {the scenario ids that cover it} |

<!-- Every story has dimensions: the operation (a save, an update, a promote), the moment, the scope, the format of
data already stored, the readings of one field. Its bugs hide in the cells of their cross-product that nobody wrote a
row for (on one story a way-out rule covered updates and not saves, and a promote had no row at all; three of its four
fix rounds were such cells). Name each dimension and EVERY value it takes, then the rows that cover
it. The checker fails a dimension whose rows cell names no scenario row, notes one that has fewer rows than values,
and prints the size of the cross-product, so a story with
6 x 5 x 3 x 2 cells is a story someone has to decide about before it is built.
Cross only what interacts: when sets of dimensions never meet in one scenario, start each dimension with its set's
letter ("A1. The write", "A2. The scope", "B1. The reader"), and the checker prints one product per set instead of
multiplying independent sets together. Keep each set to about 50 cells.
Then say which rows cover each cell. Below the table, every set of two or more dimensions with at most 50 cells gets
one line per combination of its values, in the table's order and spelled as the table spells them:
"Cell: {a value of the first dimension} x {a value of the next}: S1, S4", or, for a combination that cannot happen or
changes nothing, "Cell: {value} x {value}: n/a: {why}" with a reason of at least 20 characters. Dimensions with no
letter are one set. Run the checker to get the list: it prints every line still missing. Every row a cell names must
exist. A set above 50 cells gets no such list, because code walks it: name the test row that will, on one line,
"Enumerator: {test file} "{row}"" ("Enumerator A: ..." for set A), which the checker demands in the list's place.
With no second value anywhere, write "None: {why}" with a reason of at least 20 characters, as "Conflicts and unclear
points" does: saying there is no cross-product is a decision, not an omission.
When the project file sets "requiredDimensions", each of those dimensions gets its row with every value it lists,
each spelled as the project file spells it (its detail goes in the scenario rows); a value that does not apply goes
below the table as "Left out: {value}: {why}", a dimension the story never touches as "Left out: {dimension}: {why}",
each reason at least 20 characters. Such a row may hold a single value when the others are left out. A "None"
section holds no table, so there only "Left out:" lines answer them. -->

## States, moments and places

<!-- One row per scenario, with its own id: every id an AC lists under "Scenarios" is a row here, and every row is
listed by at least one AC. The checker counts ids, never words, so whether the rows cover every moment, place and
stored state the backlog item names is the product owner's judgement before the GO. Work on stored data writes the
stored-state x write-operation table with every cell answered (an unanswered cell is a finding, in a fix round too);
work on when or where something happens writes every moment and place it affects.
"Today" and "Carrier" are the Developer's cells, copied as it sends them (briefs.md, 1b).
"Today" is what today's code does with the row, from a run the row itself names. The checker fails an empty cell and
any wording but these:
"as today" (today's code already gives the Expected);
"changes: {what the code gives today instead}; {the rows}" (the line seen, quoted, then the rows the story drags);
"new; {the rows}" (nothing to run yet);
"live: {what the main session ran}; today: {what it gave}; {the rows}" (the run is paid or live, so the main session
made it, once, at gate 1; without "today: ..." the cell fails).
{the rows} is "dragged: {test file} "{row}" passes today" (or "fails today"), one for each existing test row that
asserts the behaviour the story turns, or "no row asserts it (grep "{pattern}": 0 hits)".
A line of the run list that did not finish reads "not run: {why}", which fails until it is run.
"Carrier" is the record or field that carries today what the row's Expected shows the user or keeps across a later
moment: its name, "nothing to carry", or "none today". A row that reads "none today" fails until a point under
"Conflicts and unclear points" names its id. The cell states a fact about today's code; it chooses no design. -->

| Id | State, moment or place | Operation | Expected | Today | Carrier |
| --- | --- | --- | --- | --- | --- |
| S1 | {one scenario} | {the operation} | {the observable result} | {what today's code does with this row} | {what carries it today} |
| S2 | {the next scenario} | {the operation} | {the observable result} | {what today's code does with this row} | {what carries it today} |

## Conflicts and unclear points

<!-- One item per point, and every point sits here: a checkbox anywhere else fails. "- [ ]" is open and fails the
checker. A point is a what-question: scope, value, or what an AC promises; a design question goes to "Notes for gate
2" instead. The Architect proposes and never resolves its own point, nor does any other Developer. The product owner
resolves a what-point, tagged "(product owner, {YYYY-MM-DD})"; the stakeholder resolves a point whose answer changes,
narrows or drops an AC, tagged "(stakeholder, {YYYY-MM-DD})" or with the name the project file's "stakeholder" sets. In
autonomous mode a fresh architect stands in for the stakeholder on such a point, tagged
"(deciding architect, {YYYY-MM-DD})". All on one line:
"- [x] {point} Answer: {answer} Serves: {the decision or guardrail it reflects, quoted, or own judgement}
(product owner, {YYYY-MM-DD})".
A point the stakeholder decided, or an architect standing in for them, also says what the product owner's re-read of
every AC, row and proving-test name found, before the decider: "Re-read: AC3, S7 reworded (stakeholder, {YYYY-MM-DD})"
or "Re-read: none reworded (stakeholder, {YYYY-MM-DD})".
With no points: "None: {why none}", the reason at least 20 characters. -->

- [ ] {an AC that conflicts with another, with a plan finding, or with the code; or an AC that is unclear}

## Not in this story

{what a reader might expect here and is left out, with where it goes}, or "Nothing: {reason}"

## Estimate

**{1, 2, 3, 5 or 8} points.** Basis: {files touched}, {contracts changed}, {test rows}, {expected lines src + test}.

## Notes for gate 2

<!-- Design questions met while refining, for the Architect and the Developer to settle at gate 2; a design question
is no open point. Leave the section out when there are none. -->

## How

<!-- Written at gate 2 by the Developer, one line per choice the Architect and the Developer settled:
"- <choice>: <why> (architect and developer, YYYY-MM-DD)". When the security role is on, a choice that touches
identity, authorisation, data at rest or in transit, or secrets is settled by the security role too, and its line
ends "(architect, developer and security, YYYY-MM-DD)". Empty until then. -->
