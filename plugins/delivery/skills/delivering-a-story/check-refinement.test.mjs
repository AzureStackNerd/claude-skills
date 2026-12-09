// Tests for check-refinement.mjs. Run them with Node's built-in test runner; the repository README gives the command.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkRefinement } from './check-refinement.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

const AC_HEADER = '| AC | Criterion | Scenarios | Proving test |\n| --- | --- | --- | --- |';
const DIMENSIONS_HEADER = '| Dimension | Values | Rows |\n| --- | --- | --- |';
const STATES_HEADER = '| Id | State, moment or place | Operation | Expected | Today | Carrier |\n| --- | --- | --- | --- | --- | --- |';
const VALUE = 'yes: the loader already reads conditions, so a hand-written condition starts to hold at once.';
const NO_CUT = 'no value cut exists; the combination with #432 is 13 points and its parts are cut by layer only, so this slice goes first.';
const POINT = 'Finding 9 limits place reads to three moments.';
const STORY = 'As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context, so that only the rules that apply here reach me.';
const MOMENT = 'When this is done, a user in a fabrikam repo no longer gets a contoso-only rule in full, at every moment.';

const SECTIONS = {
  'User value': `${STORY}\n\n${MOMENT}`,
  'Delivers value alone': `${VALUE}\nWaits on: none`,
  'Acceptance criteria': [
    AC_HEADER,
    '| AC1 | A conditioned rule loads only where its condition holds | S1, S2, S3, S4 | tests/server.test.ts "every moment honours a condition" |',
    '| AC2 | A broken place area fails no moment | S5 | tests/server.test.ts "a broken place area" |',
  ].join('\n'),
  Dimensions: [DIMENSIONS_HEADER, '| The moment the rule loads at | startup, prompt, edit, subagent | S1, S2, S3, S4 |', '| A broken place area | readable, unreadable | S5 |'].join('\n'),
  'States, moments and places': [
    STATES_HEADER,
    '| S1 | full moment at fabrikam | hook_context | contoso rule absent | changes: the contoso rule arrives in full; dragged: tests/server.test.ts "the full moment loads every rule" passes today | the place record |',
    '| S2 | prompt moment at fabrikam | hook_context | contoso rule absent | as today | the place record |',
    '| S3 | edit moment at fabrikam | hook_context | contoso rule absent | new; dragged: tests/server.test.ts "the edit moment loads every rule" passes today | the place record |',
    '| S4 | subagent moment at fabrikam | hook_context | contoso rule absent | new; no row asserts it (grep "subagent moment": 0 hits) | nothing to carry |',
    '| S5 | an unreadable .app/places.json | hook_context, every moment | rules load, no moment fails | as today | the place record |',
  ].join('\n'),
  'Conflicts and unclear points': `- [x] ${POINT} Answer: read the place per call instead, 1.2 ms measured. Serves: "a condition holds at every moment" Re-read: none reworded (deciding architect, 2026-11-06)`,
  'Not in this story': 'Writing a condition through a tool: slice 7 (#432).',
  Estimate: '**3 points.** Basis: 3 files, 1 contract, 7 rows, about 25 + 150 lines.',
};

/** The combinations of one set's values, in the table's order, each as "a x b". */
const combos = (lists) => lists.reduce((all, list) => all.flatMap((head) => list.map((value) => [...head, value])), [[]]).map((cell) => cell.join(' x '));
/** The value lists of a Dimensions table, per set: a set is the letter before a dimension, or '' without one. */
function setsOf(table) {
  const sets = new Map();
  // The table's first two lines are its header and its separator.
  for (const line of table.split('\n').filter((l) => l.startsWith('|')).slice(2)) {
    const [, dimension = '', values = ''] = line.split('|').map((cell) => cell.trim());
    const list = values.split(/[,;]+/).map((value) => value.trim()).filter(Boolean);
    const set = /^([A-Z])\d*[.)]\s/.exec(dimension)?.[1] ?? '';
    if (list.length > 0) sets.set(set, [...(sets.get(set) ?? []), list]);
  }
  return sets;
}
/** A Dimensions body with a "Cell:" line for every combination of each set of two or more dimensions, up to 50 cells. */
function withCells(body, rows = 'S1') {
  if (/^None\b/i.test(body.trim()) || /^Cell:/m.test(body)) return body;
  const lines = [...setsOf(body).values()].filter((lists) => lists.length > 1).map(combos).filter((cells) => cells.length <= 50).flat();
  return lines.length ? `${body}\n\n${lines.map((cell) => `Cell: ${cell}: ${rows}`).join('\n')}` : body;
}

/** A refinement with these sections in this order; a section given as null is left out; `cells: false` writes no "Cell:" line. */
function refinement(overrides = {}, { cells = true } = {}) {
  const sections = { ...SECTIONS, ...overrides };
  if (cells && typeof sections.Dimensions === 'string') sections.Dimensions = withCells(sections.Dimensions);
  const parts = ['# Refinement: #440 a condition holds at every moment', ''];
  for (const [title, body] of Object.entries(sections)) if (body !== null) parts.push(`## ${title}`, '', body, '');
  return parts.join('\n');
}

const failuresOf = (text) => checkRefinement(text).failures;
const failsWith = (text, pattern) => assert.ok(failuresOf(text).some((f) => pattern.test(f)), `expected a failure matching ${pattern}, got ${JSON.stringify(failuresOf(text))}`);

/** The valid AC table with AC1's and AC2's Scenarios cells replaced. */
const criteria = (ac1, ac2 = 'S5') =>
  SECTIONS['Acceptance criteria'].replace('| S1, S2, S3, S4 |', `| ${ac1} |`).replace('| S5 |', `| ${ac2} |`);
/** The valid states table with one row's text replaced, or rows added. */
const states = (from, to) => SECTIONS['States, moments and places'].replace(from, to);
const point = (line) => ({ 'Conflicts and unclear points': line });
const WHO = '(deciding architect, 2026-11-06)';
/** The failure of a resolved point whose decider is missing or not allowed: it names the product owner's tag. */
const DECIDER = /resolved point without .*"\(product owner, <date>\)"/;

// The contract's scenario table: one change to the valid refinement per row, and its verdict.
// PASS means no failure at all; a pattern means some failure matches it. Every probe of the two reviews is a row.
const SCENARIOS = [
  // Contract U: "User value" opens with the user story "As <role>, I want <what>, so that <why>." (stakeholder, 2026-11-06).
  ['U1 a "User value" without the user story fails', { 'User value': MOMENT }, /"User value" must open with the user story/],
  ['U2 a user story without "so that" fails', { 'User value': `As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context.\n\n${MOMENT}` }, /"User value" must open with the user story/],
  ['U3 a user story without "I want" fails', { 'User value': `As a user in a fabrikam repo, a contoso-only rule stays out, so that only the rules that apply here reach me.\n\n${MOMENT}` }, /"User value" must open with the user story/],
  ['U4 a user story below the first line fails: it opens the section', { 'User value': `${MOMENT}\n\n${STORY}` }, /"User value" must open with the user story/],
  ['U5 lower case and no commas read as the user story', { 'User value': `as a memory user i want conditions kept so that a memory loads only where it belongs.\n\n${MOMENT}` }, 'PASS'],
  ['U8 bold around the opening "As" reads as the user story', { 'User value': `**As a memory user**, I want conditions kept, so that a memory loads only where it belongs.\n\n${MOMENT}` }, 'PASS'],
  ['U9 a user story wrapped over two lines reads as one (review 1: the repo wraps at 120)', { 'User value': `As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context,\nso that only the rules that apply here reach me.\n\n${MOMENT}` }, 'PASS'],
  ['U10 a blockquoted user story wrapped over two lines reads as one (review 1)', { 'User value': `> As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context,\n> so that only the rules that apply here reach me.\n\n${MOMENT}` }, 'PASS'],
  ['U11 the placeholder user story fails: fill it in (review 2)', { 'User value': `As <role>, I want <what>, so that <why>.\n\n${MOMENT}` }, /"User value" still holds the placeholder user story/],
  ['U12 a user story that starts mid-sentence fails (review 4)', { 'User value': `Today, as a user in a fabrikam repo I want a contoso-only rule to stay out, so that only the rules that apply here reach me.\n\n${MOMENT}` }, /"User value" must open with the user story/],
  ['U13 "so that" with nothing after it fails (review 4)', { 'User value': `As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context, so that.\n\n${MOMENT}` }, /"User value" must open with the user story/],
  ['U14 "so that" in the next paragraph is no part of the user story', { 'User value': `As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context,\n\nso that only the rules that apply here reach me.\n\n${MOMENT}` }, /"User value" must open with the user story/],
  ['U6 a blockquoted user story reads as the user story', { 'User value': `> ${STORY}\n\n${MOMENT}` }, 'PASS'],
  ['U7 "As" is its own word: "Assuming ..." is no user story', { 'User value': `Assuming a user, I want a contoso-only rule to stay out, so that only the rules that apply here reach me.\n\n${MOMENT}` }, /"User value" must open with the user story/],

  // Contract V: "Delivers value alone" is yes or "no: no value cut exists", plus a "Waits on:" line.
  ['V1 a yes that waits on nothing passes', {}, 'PASS'],
  ['V2 a yes that waits on a backlog item fails: combine (review p3, re-review r2-01)', { 'Delivers value alone': 'yes: a user sees it once #433 lands.\nWaits on: #433' }, /"Delivers value alone": a yes that waits on #433 is a no: combine/],
  ['V3 a yes may name the backlog item whose gap it closes (re-review n3)', { 'Delivers value alone': 'yes: it closes the gap #431 left, so a fabrikam user stops getting the contoso rule.\nWaits on: none' }, 'PASS'],
  ['V4 a yes without a "Waits on:" line fails', { 'Delivers value alone': VALUE }, /"Delivers value alone" needs a "Waits on:" line/],
  ['V5 an empty "Waits on:" fails', { 'Delivers value alone': `${VALUE}\nWaits on:` }, /"Delivers value alone" needs a "Waits on:" line/],
  ['V6 "Waits on: none" reads in any case', { 'Delivers value alone': `${VALUE}\nWaits on: None.` }, 'PASS'],
  ['V16 "Waits on:" is exactly none: "none until #433 lands" waits (redesign review)', { 'Delivers value alone': `${VALUE}\nWaits on: none until #433 lands` }, /a yes that waits on none until #433 lands is a no/],
  ['V17 a second "Waits on:" line fails (redesign review)', { 'Delivers value alone': `${VALUE}\nWaits on: none\nWaits on: #433` }, /"Waits on:" appears 2 times/],
  ['V18 a bold yes with a comma or a dash inside the bold reads as yes (redesign review)', { 'Delivers value alone': `**Yes,** ${VALUE.slice(5)}\nWaits on: none` }, 'PASS'],
  ['V19 a bold yes with an em dash inside the bold reads as yes (redesign review)', { 'Delivers value alone': `**Yes —** ${VALUE.slice(5)}\nWaits on: none` }, 'PASS'],
  ['V7 no value cut, with what it waits on, passes (review f2)', { 'Delivers value alone': `no: ${NO_CUT}\nWaits on: #432` }, 'PASS'],
  ['V8 a dash before "no value cut exists" reads as its separator (re-review n10)', { 'Delivers value alone': `no — ${NO_CUT}\nWaits on: #432` }, 'PASS'],
  ['V9 a bold yes reads as yes (review f3)', { 'Delivers value alone': `**yes**: ${VALUE.slice(5)}\nWaits on: none` }, 'PASS'],
  ['V10 a bold yes with its colon inside the bold reads as yes (re-review n4)', { 'Delivers value alone': `**yes:** ${VALUE.slice(5)}\nWaits on: none` }, 'PASS'],
  ['V11 a no without "no value cut exists" fails: combine', { 'Delivers value alone': 'no: it needs #432 before a user can write a condition.\nWaits on: #432' }, /combine this story with the stories that make it valuable/],
  ['V12 "no value cut exists" without its reason fails', { 'Delivers value alone': 'no: no value cut exists.\nWaits on: #432' }, /"no value cut exists" needs its reason/],
  ['V13 neither yes nor no fails', { 'Delivers value alone': 'probably, once the hooks land.\nWaits on: none' }, /"Delivers value alone" must start with yes or no/],
  ['V14 a yes without its reason fails', { 'Delivers value alone': 'yes\nWaits on: none' }, /"Delivers value alone" needs its reason after yes/],
  ['V15 an empty "Waits on:" never borrows the next line', { 'Delivers value alone': `${VALUE}\nWaits on:\nnone of this needs another story.` }, /"Delivers value alone" needs a "Waits on:" line/],

  // Contract S: Scenarios lists scenario ids; each id is a row under "States, moments and places", each row is listed.
  ['S1 Scenarios written as prose fails: list ids (review p0)', { 'Acceptance criteria': criteria('full, prompt, edit and subagent moments') }, /AC1: "Scenarios" must list scenario ids/],
  ['S2 a quantified Scenarios cell fails: list ids (re-review n1)', { 'Acceptance criteria': criteria('every moment') }, /AC1: "Scenarios" must list scenario ids/],
  ['S3 ids mixed with prose fail (re-review r2-04)', { 'Acceptance criteria': criteria('all four moments: S1, S2, S3, S4') }, /AC1: "Scenarios" must list scenario ids/],
  ['S4 an id with no row fails', { 'Acceptance criteria': criteria('S1, S2, S3, S4, S7') }, /AC1 lists S7, which is no row/],
  ['S5 a row no AC lists fails (review p0: AC2 in no row)', { 'Acceptance criteria': criteria('S1, S2, S3, S4', 'S4') }, /S5 is in no AC's "Scenarios"/],
  ['S6 a row may serve two ACs', { 'Acceptance criteria': criteria('S1, S2, S3, S4', 'S4, S5') }, 'PASS'],
  ['S7 ids may be split by commas, semicolons or spaces', { 'Acceptance criteria': criteria('S1; S2 S3,S4') }, 'PASS'],
  ['S8 a repeated row id fails', { 'States, moments and places': states('| S3 |', '| S2 |') }, /"States, moments and places": S2 appears 2 times/],
  ['S9 a row id that is not S<n> fails', { 'States, moments and places': states('| S3 |', '| X3 |') }, /"States, moments and places": "X3" is no scenario id/],
  ['S10 a row with an empty cell fails (review p5)', { 'States, moments and places': states('| hook_context | contoso rule absent | as today |', '|  |  | as today |') }, /the row "S2 \| prompt moment at fabrikam \| {2}\| {2}\| as today \| the place record" has an empty cell/],
  ['S11 "Not applicable" stands in for no row (review p5)', { 'States, moments and places': 'Not applicable: a docs-only change that no moment or store state reads.' }, /"States, moments and places" has no rows/],
  ['S12 a header-only states table fails', { 'States, moments and places': STATES_HEADER }, /"States, moments and places" has no rows/],
  ['S13 a row text is free: a path, "every" or "all" counts nothing (re-review r2-02, r2-03)', { 'States, moments and places': states('an unreadable .app/places.json', 'a place file with no rules at all, every/any moment') }, 'PASS'],
  ['S14 a states row with fewer cells than the header fails (redesign review)', { 'States, moments and places': states('| S5 | an unreadable .app/places.json | hook_context, every moment | rules load, no moment fails | as today | the place record |', '| S5 | an unreadable .app/places.json |') }, /the row "S5 \| an unreadable .app\/places.json" has 2 cells, not 6/],
  ['S15 a states table without the template header fails (redesign review)', { 'States, moments and places': '| Id | Scenario |\n| --- | --- |\n| S1 | full |\n| S2 | prompt |\n| S3 | edit |\n| S4 | subagent |\n| S5 | broken |' }, /"States, moments and places": the header must be "Id \| State, moment or place \| Operation \| Expected \| Today \| Carrier"/],
  ['S16 an AC whose Scenarios holds no id fails (redesign review)', { 'Acceptance criteria': criteria('S1, S2, S3, S4, S5', ';') }, /AC2 lists no scenario id/],
  ['S17 an escaped pipe stays inside its cell (redesign review)', { 'Acceptance criteria': SECTIONS['Acceptance criteria'].replace('A conditioned rule loads', "`moment` is `'full' \\| 'prompt'` and a conditioned rule loads") }, 'PASS'],
  ['S18 an AC table without the template header fails', { 'Acceptance criteria': SECTIONS['Acceptance criteria'].replace('| AC | Criterion | Scenarios | Proving test |', '| AC | Criterion | Proving test |') }, /"Acceptance criteria": the header must be "AC \| Criterion \| Scenarios \| Proving test"/],

  // Contract P: a resolved point reads "<point> Answer: <answer> Serves: <...> (product owner|stakeholder|deciding architect, YYYY-MM-DD)".
  // The product owner decides a what-point, the stakeholder an AC change, a deciding architect only in autonomous mode; the
  // proposer never decides its own point (skill rewrite AC1, 2026-11-13). V1 and P9 keep the other two passing.
  ['P1 a resolved point without "Answer:" fails, whatever colon it holds (review p2, re-review r2-07)', point(`- [x] Finding 9 says this: place reads at three moments only. Serves: "every moment" ${WHO}`), /resolved point without "Answer: <answer>"/],
  ['P2 "Serves:" never stands in for the answer (re-review n2)', point(`- [x] Does finding 9 limit AC1 to three moments? Serves: own judgement ${WHO}`), /resolved point without "Answer: <answer>"/],
  ['P3 an answer under 10 characters fails', point(`- [x] Is the edit moment in scope? Answer: yes. Serves: own judgement ${WHO}`), /resolved point needs an answer of at least 10 characters/],
  ['P4 a resolved point without its point fails', point(`- [x] Answer: read the place per call instead. Serves: own judgement ${WHO}`), /resolved point without its point/],
  ['P5 a resolved point without "Serves:" fails', point(`- [x] ${POINT} Answer: read the place per call instead ${WHO}`), /resolved point without "Serves: .*" after its answer/],
  ['P6 "Serves:" before "Answer:" fails', point(`- [x] ${POINT} Serves: own judgement. Answer: read the place per call instead ${WHO}`), /resolved point without "Serves: .*" after its answer/],
  ['P7 the builder resolves nothing', point(`- [x] ${POINT} Answer: three moments only. Serves: "every moment" (builder, 2026-11-06)`), DECIDER],
  ['P8 a resolved point without its date fails', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement (deciding architect)`), DECIDER],
  ['P9 the stakeholder may resolve a point', point(`- [x] AC1 narrows to three moments? Answer: yes, the stakeholder said so on 2026-11-06. Serves: their word Re-read: AC1, S3 reworded (stakeholder, 2026-11-06)`), 'PASS'],
  ['P20 a name the project file does not set resolves nothing', point(`- [x] AC1 narrows to three moments? Answer: yes, Dana said so on 2026-11-06. Serves: their word (Dana, 2026-11-06)`), DECIDER],
  ['P10 a numbered resolved point gets the same checks (re-review B)', point(`1. [x] ${POINT} Answer: read the place per call instead ${WHO}`), /resolved point without "Serves: .*" after its answer/],
  ['P11 an empty "Serves:" fails', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: ${WHO}`), /resolved point without "Serves: .*" after its answer/],
  ['P12 the who and date never count as the answer', point(`- [x] ${POINT} Answer: yes ${WHO}`), /resolved point needs an answer of at least 10 characters/],
  ['P13 a blockquoted open point outside Conflicts fails (redesign review)', { 'Acceptance criteria': `${SECTIONS['Acceptance criteria']}\n\n> - [ ] Does AC1 hold at the prompt moment, given finding 9?` }, /"Acceptance criteria": a point belongs under "Conflicts and unclear points"/],
  ['P14 a blockquoted open point under Conflicts is open (redesign review)', point(`${SECTIONS['Conflicts and unclear points']}\n> - [ ] Does AC2 hold when the place file is missing?`), /open point: .*Does AC2 hold/],
  ['P15 a blockquoted resolved point is a resolved point', point(`> ${SECTIONS['Conflicts and unclear points']}`), 'PASS'],
  ['P16 the product owner may resolve a what-point (skill rewrite AC1)', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement (product owner, 2026-11-13)`), 'PASS'],
  ['P17 the product owner tag reads in any case (skill rewrite AC1)', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement (Product Owner, 2026-11-13)`), 'PASS'],
  ['P18 the architect resolves nothing alone: the proposer never decides its own point (skill rewrite AC1)', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement (architect, 2026-11-13)`), DECIDER],
  ['P19 the developer resolves nothing (skill rewrite AC1)', point(`- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement (developer, 2026-11-13)`), DECIDER],
];

for (const [name, overrides, verdict] of SCENARIOS) {
  test(name, () => {
    if (verdict === 'PASS') assert.deepEqual(failuresOf(refinement(overrides)), []);
    else failsWith(refinement(overrides), verdict);
  });
}

test('the same refinement with CRLF line ends passes', () => {
  assert.deepEqual(failuresOf(refinement().replaceAll('\n', '\r\n')), []);
});

test('CRLF line ends inside a multi-line section are no part of an answer', () => {
  const twoPoints =
    `- [x] AC1 conflicts with finding 9. Answer: read the place per call. Serves: own judgement Re-read: none reworded ${WHO}\n` +
    '- [x] Is the edit moment in scope? Answer: yes, every moment. Serves: "at every moment" Re-read: none reworded (stakeholder, 2026-11-06)';
  assert.deepEqual(failuresOf(refinement(point(twoPoints)).replaceAll('\n', '\r\n')), []);
});

for (const title of Object.keys(SECTIONS)) {
  test(`a refinement without "${title}" fails, naming it`, () => {
    failsWith(refinement({ [title]: null }), new RegExp(`"${title}" is missing`));
  });
  test(`a refinement with "${title}" empty, or holding only a comment, fails`, () => {
    failsWith(refinement({ [title]: '<!-- to fill in -->' }), new RegExp(`"${title}" is empty`));
  });
}

test('the template itself fails', () => {
  const failures = failuresOf(readFileSync(join(HERE, 'refinement-template.md'), 'utf8'));
  assert.ok(failures.length >= 5, JSON.stringify(failures));
  assert.ok(failures.some((f) => /open point/.test(f)), JSON.stringify(failures));
});

test('a section that still holds template text fails', () => {
  failsWith(refinement({ 'User value': 'When this is done, {who} can do it.' }), /"User value" still holds template text: \{who\}/);
});

test('braces inside a code span are no template text', () => {
  assert.deepEqual(failuresOf(refinement({ 'User value': `${STORY}\n\nWhen this is done, \`{labels}\` in a record is honoured at every moment.` })), []);
});

test('a heading inside a fenced code block is no section', () => {
  const text = refinement({ 'User value': null }) + '\n```md\n## User value\n\nWhen this is done, a fake.\n```\n';
  failsWith(text, /"User value" is missing/);
});

test('a duplicated section fails', () => {
  failsWith(`${refinement()}\n## Estimate\n\n**2 points.** Basis: 1 file and a few lines.\n`, /"Estimate" appears 2 times/);
});

test('an acceptance-criteria table without a data row fails', () => {
  failsWith(refinement({ 'Acceptance criteria': AC_HEADER }), /no AC rows/);
});

test('an AC row with an empty cell fails, naming the AC and the column', () => {
  failsWith(refinement({ 'Acceptance criteria': `${AC_HEADER}\n| AC1 | Loads only where it holds | S1 |  |` }), /AC1: "Proving test" is empty/);
});

test('a proving test that names no test file and quoted row fails (review p4)', () => {
  const ac = SECTIONS['Acceptance criteria'];
  failsWith(refinement({ 'Acceptance criteria': ac.replace('tests/server.test.ts "a broken place area"', 'TBD') }), /AC2: "Proving test" names no test file and quoted row: TBD/);
  failsWith(refinement({ 'Acceptance criteria': ac.replace('tests/server.test.ts "a broken place area"', 'tests/server.test.ts') }), /AC2: "Proving test" names no test file and quoted row/);
  failsWith(refinement({ 'Acceptance criteria': ac.replace('tests/server.test.ts "a broken place area"', '"a broken place area"') }), /AC2: "Proving test" names no test file and quoted row/);
});

test('an AC row whose id is not AC<n>, or a repeated id, fails', () => {
  failsWith(refinement({ 'Acceptance criteria': `${AC_HEADER}\n| A1 | x holds | S1 | test z |` }), /"A1" is no AC id/);
  failsWith(refinement({ 'Acceptance criteria': `${AC_HEADER}\n| AC1 | x holds | S1 | test z |\n| AC1 | w holds | S2 | test u |` }), /AC1 appears 2 times/);
});

test('an open point fails, one failure per point', () => {
  const text = refinement(point(`- [ ] AC1 conflicts with finding 9\n- [ ] Is the edit moment in scope?\n- [x] ${POINT} Answer: read the place per call instead. Serves: own judgement ${WHO}`));
  assert.equal(failuresOf(text).filter((f) => /open point/.test(f)).length, 2);
});

test('a point outside "Conflicts and unclear points" fails, open or resolved (review p1, p6)', () => {
  const underAc = `${SECTIONS['Acceptance criteria']}\n\n- [ ] Does AC1 hold at the prompt moment, given finding 9?`;
  failsWith(refinement({ 'Acceptance criteria': underAc }), /"Acceptance criteria": a point belongs under "Conflicts and unclear points": - \[ \] Does AC1 hold/);
  failsWith(refinement({ 'Open questions': '- [ ] AC1 conflicts with finding 9: who decides?' }), /"Open questions": a point belongs under "Conflicts and unclear points"/);
  const resolvedElsewhere = `${SECTIONS['Not in this story']}\n\n- [x] Is slice 7 in? Answer: no, it is #432 on its own. Serves: own judgement ${WHO}`;
  failsWith(refinement({ 'Not in this story': resolvedElsewhere }), /"Not in this story": a point belongs under "Conflicts and unclear points"/);
});

test('a point marked with "+" or a number is a point too (re-review B)', () => {
  const underAc = (marker) => `${SECTIONS['Acceptance criteria']}\n\n${marker} [ ] Does AC1 hold at the prompt moment, given finding 9?`;
  failsWith(refinement({ 'Acceptance criteria': underAc('+') }), /"Acceptance criteria": a point belongs under/);
  failsWith(refinement({ 'Acceptance criteria': underAc('1.') }), /"Acceptance criteria": a point belongs under/);
  const plusOpen = `${SECTIONS['Conflicts and unclear points']}\n+ [ ] Does AC2 hold when the place file is missing?`;
  failsWith(refinement(point(plusOpen)), /open point: .*Does AC2 hold/);
});

test('an open point says the product owner answers it, or the stakeholder for an AC change, never a fresh deciding architect (skill rewrite AC2)', () => {
  const open = failuresOf(refinement(point('- [ ] Is the edit moment in scope?'))).filter((f) => /open point/.test(f));
  assert.equal(open.length, 1, JSON.stringify(open));
  assert.match(open[0], /product owner/i);
  assert.match(open[0], /the stakeholder when/);
  assert.doesNotMatch(open[0], /fresh deciding architect/i);
});

// The stakeholder signs as "stakeholder" or by the name a project file's "stakeholder" sets, so a team that writes its
// stakeholder's name keeps its refinements passing; any other name decides nothing.
const BY_NAME = '- [x] AC1 narrows to three moments? Answer: yes, Dana said so on 2026-11-06. Serves: their word Re-read: AC1 reworded (Dana, 2026-11-06)';

test('a stakeholder named in the options may sign by name, and still as "stakeholder"; the open point names them', () => {
  const named = { stakeholder: 'Dana' };
  assert.deepEqual(checkRefinement(refinement(point(BY_NAME)), named).failures, []);
  assert.deepEqual(checkRefinement(refinement(point(BY_NAME.replace('(Dana,', '(stakeholder,'))), named).failures, []);
  const open = checkRefinement(refinement(point('- [ ] Is the edit moment in scope?')), named).failures.filter((f) => /open point/.test(f));
  assert.match(open[0], /the stakeholder \(Dana\) when/);
  const other = checkRefinement(refinement(point(BY_NAME.replace('(Dana,', '(Robin,'))), named).failures;
  assert.ok(other.some((f) => /"\(Dana, <date>\)"/.test(f)), JSON.stringify(other));
});

test('a stakeholder name is taken literally, never as a pattern', () => {
  const dotted = checkRefinement(refinement(point(BY_NAME.replace('(Dana,', '(J. Doe,'))), { stakeholder: 'J. Doe' }).failures;
  assert.deepEqual(dotted, []);
  const lookalike = checkRefinement(refinement(point(BY_NAME.replace('(Dana,', '(JX Doe,'))), { stakeholder: 'J. Doe' }).failures;
  assert.ok(lookalike.some((f) => /resolved point without/.test(f)), JSON.stringify(lookalike));
});

test('"None" needs a reason of at least 20 characters', () => {
  failsWith(refinement(point('None')), /"None" needs a reason/);
  failsWith(refinement(point('None: fine')), /"None" needs a reason/);
  assert.deepEqual(failuresOf(refinement(point('None: every AC maps to one moment and no plan finding limits it.'))), []);
});

/** The Dimensions section with its row text replaced, so one check is probed at a time. */
const dimensions = (table) => ({ Dimensions: table });

test('a dimension whose values outnumber its rows is noted, and one with no row at all fails (#455)', () => {
  // #455's own shape: the way-out rule covered updates, and nothing named a save. One row, two operations.
  const { failures, notes } = checkRefinement(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | S1 |`)));
  assert.deepEqual(failures, []);
  assert.match(notes.join('\n'), /"Dimensions": The write has 2 values and 1 row\(s\)/);
  assert.deepEqual(failuresOf(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | S1, S2 |`))), []);
  // A value with NO row at all is the failure the note above warns about, and it is a failure now.
  failsWith(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | none yet |`)), /names no scenario row/);
});

test('a dimension that varies once fails: a dimension with one value is no dimension', () => {
  failsWith(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save | S1 |`)), /names one value \(save\): a dimension that varies once is no dimension/);
  failsWith(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | | S1 |`)), /names no value/);
});

test('a dimension with no scenario row, an empty cell, and the wrong header all fail', () => {
  failsWith(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | none yet |`)), /names no scenario row/);
  failsWith(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | |`)), /has an empty cell/);
  failsWith(refinement(dimensions('| Dim | Values | Rows |\n| --- | --- | --- |\n| The write | save, update | S1 |')), /the header must be/);
});

test('"None" with a reason is a story that says why it has no cross-product', () => {
  failsWith(refinement(dimensions('None')), /"Dimensions": "None" needs a reason/);
  assert.deepEqual(failuresOf(refinement(dimensions('None: the one operation this story adds has a single value.'))), []);
});

test('the size of the cross-product is printed as a note, so a 6 x 5 x 3 story is visible before it is built', () => {
  const text = refinement(dimensions([
    DIMENSIONS_HEADER,
    '| The write | save, update, promote | S1 |',
    '| The scope | user, project | S2 |',
    '| The format | 1.0, 2.0 | S3 |',
  ].join('\n')));
  const { failures, notes } = checkRefinement(text);
  assert.deepEqual(failures, []);
  assert.match(notes.join('\n'), /the cross-product is 12 cells \(The write 3 x The scope 2 x The format 2\)/);
});

test('dimensions named with a set letter get a product per set, never the cross of independent sets', () => {
  const text = refinement(dimensions([
    DIMENSIONS_HEADER,
    '| A1. The write | save, update, promote | S1 |',
    '| A2. The scope | user, project | S2 |',
    '| B1. The format | 1.0, 2.0 | S3 |',
    '| B2. The reader | old, new, none | S4 |',
  ].join('\n')));
  const { failures, notes } = checkRefinement(text);
  assert.deepEqual(failures, []);
  const said = notes.join('\n');
  assert.match(said, /set A is 6 cells \(A1\. The write 3 x A2\. The scope 2\)/);
  assert.match(said, /set B is 6 cells \(B1\. The format 2 x B2\. The reader 3\)/);
  assert.doesNotMatch(said, /36 cells/, 'the independent sets are never multiplied together');
});

test('a dimension without a set letter beside lettered ones is a set of its own, never crossed into theirs', () => {
  const text = refinement(dimensions([
    DIMENSIONS_HEADER,
    '| A1. The write | save, update, promote | S1 |',
    '| A2. The scope | user, project | S2 |',
    '| The format | 1.0, 2.0 | S3 |',
  ].join('\n')));
  const said = checkRefinement(text).notes.join('\n');
  assert.match(said, /set A is 6 cells/);
  assert.match(said, /dimensions with no set letter are 2 cells \(The format 2\)/);
  assert.doesNotMatch(said, /12 cells/);
});

test('a resolved point wrapped over indented lines is read whole: its Answer and Serves on later lines, its decider ending the last, pass', () => {
  const wrapped = [
    `- [x] ${POINT} The options were a cache or a read per call.`,
    '  Answer: read the place per call instead, 1.2 ms measured.',
    '  Serves: "a condition holds at every moment" Re-read: none reworded (deciding architect, 2026-11-06)',
  ].join('\n');
  assert.deepEqual(failuresOf(refinement(point(wrapped))), []);
});

test('a wrapped resolved point still fails on what none of its lines holds, and a wrapped open point is one point', () => {
  const noServes = [`- [x] ${POINT}`, '  Answer: read the place per call instead, 1.2 ms measured.', '  (deciding architect, 2026-11-06)'].join('\n');
  failsWith(refinement(point(noServes)), /resolved point without "Serves:/);
  const open = ['- [ ] Is the edit moment in scope?', '  It touches the edit hook as well.'].join('\n');
  const opened = failuresOf(refinement(point(open))).filter((f) => /open point/.test(f));
  assert.equal(opened.length, 1);
  assert.match(opened[0], /Is the edit moment in scope\? It touches the edit hook as well\./, 'the open point is shown whole, its wrapped line included');
});

test('the command line prints the cross-product note beside PASS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-refinement-dims-'));
  const file = join(dir, 'dims.md');
  writeFileSync(file, refinement());
  const run = spawnSync(process.execPath, [join(HERE, 'check-refinement.mjs'), file], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /note: "Dimensions": the cross-product is 8 cells \(The moment the rule loads at 4 x A broken place area 2\)/);
});

test('the estimate must be 1, 2, 3, 5 or 8 points with its basis', () => {
  failsWith(refinement({ Estimate: '**13 points.** Basis: 9 files, 3 contracts, 57 rows.' }), /above 8: split it by user value/);
  failsWith(refinement({ Estimate: '**4 points.** Basis: 2 files, 1 contract, 4 rows.' }), /4 is no Fibonacci point/);
  failsWith(refinement({ Estimate: '**3 points.**' }), /"Estimate" needs "Basis:"/);
  failsWith(refinement({ Estimate: 'Basis: 3 files, 1 contract, 7 rows.' }), /"Estimate" names no points/);
});

test('"story points" counts as points (review f1)', () => {
  assert.deepEqual(failuresOf(refinement({ Estimate: '**3 story points.** Basis: 3 files, 1 contract, 7 rows, about 25 + 150 lines.' })), []);
});

test('the command line prints PASS and exits 0 for a complete file, FAIL and 1 otherwise', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-refinement-'));
  const good = join(dir, 'good.md');
  const bad = join(dir, 'bad.md');
  writeFileSync(good, refinement());
  writeFileSync(bad, refinement({ Estimate: null }));
  const run = (file) => spawnSync(process.execPath, [join(HERE, 'check-refinement.mjs'), file], { encoding: 'utf8' });
  const pass = run(good);
  assert.equal(pass.status, 0, pass.stdout + pass.stderr);
  assert.match(pass.stdout, /^PASS: /);
  const fail = run(bad);
  assert.equal(fail.status, 1);
  assert.match(fail.stdout, /^FAIL: /);
  assert.match(fail.stdout, /"Estimate" is missing/);
  const missing = run(join(dir, 'nope.md'));
  assert.equal(missing.status, 1);
  assert.match(missing.stdout + missing.stderr, /cannot be read/);
});

// The proving test's file name is the project's: a "provingTest" in .claude/delivery.md of the working folder sets it
// (product owner, 2026-11-15). These rows run the command line in a scratch repository, as the Scrum Master does.

/** The valid refinement with both proving tests named `file`, each with its own quoted row. */
const provedBy = (file) =>
  refinement({
    'Acceptance criteria': SECTIONS['Acceptance criteria']
      .replace('tests/server.test.ts "every moment honours a condition"', `${file} "every moment honours a condition"`)
      .replace('tests/server.test.ts "a broken place area"', `${file} "a broken place area"`),
  });

/** The checker's command line in a scratch repository whose project file is `project` (none when null). */
function inRepository(project, text) {
  const dir = mkdtempSync(join(tmpdir(), 'check-refinement-project-'));
  if (project !== null) {
    mkdirSync(join(dir, '.claude'));
    const body = typeof project === 'string' ? project : `# Project\n\n\`\`\`json\n${JSON.stringify(project, null, 2)}\n\`\`\`\n`;
    writeFileSync(join(dir, '.claude', 'delivery.md'), body);
  }
  // The refinement sits below the root, as refinements do: the project file is the working folder's, not the file's.
  mkdirSync(join(dir, 'docs'));
  const file = join(dir, 'docs', 'refinement.md');
  writeFileSync(file, text);
  return spawnSync(process.execPath, [join(HERE, 'check-refinement.mjs'), file], { cwd: dir, encoding: 'utf8' });
}

const PESTER = '\\.Tests\\.ps1$';
const PYTHON = '(^|/)test_[^/]*\\.py$';

test('without a provingTest, or without a project file, a proving test is judged by the default rule', () => {
  for (const project of [null, { commands: {} }]) {
    const node = inRepository(project, provedBy('tests/server.test.ts'));
    assert.equal(node.status, 0, node.stdout);
    const pester = inRepository(project, provedBy('tests/Report.Tests.ps1'));
    assert.equal(pester.status, 1, pester.stdout);
    assert.match(pester.stdout, /AC2: "Proving test" names no test file and quoted row: tests\/Report\.Tests\.ps1 "a broken place area"\r?\n/);
  }
});

test('a Pester provingTest accepts a .Tests.ps1 proving test, in backticks too, and turns down a .test.ts one by its pattern', () => {
  const project = { provingTest: PESTER };
  for (const file of ['tests/Report.Tests.ps1', '`tests/Report.Tests.ps1`']) {
    const run = inRepository(project, provedBy(file));
    assert.equal(run.status, 0, run.stdout);
  }
  const node = inRepository(project, provedBy('tests/server.test.ts'));
  assert.equal(node.status, 1);
  assert.match(node.stdout, /AC2: "Proving test" names no test file and quoted row: tests\/server\.test\.ts "a broken place area" \(the project file's provingTest is \/\\\.Tests\\\.ps1\$\/\)/);
});

test('a Python provingTest accepts test_*.py and turns down a file that only ends in .py', () => {
  const project = { provingTest: PYTHON };
  const python = inRepository(project, provedBy('tests/test_report.py'));
  assert.equal(python.status, 0, python.stdout);
  const plain = inRepository(project, provedBy('tests/report.py'));
  assert.equal(plain.status, 1);
  assert.match(plain.stdout, /AC1: "Proving test" names no test file and quoted row: tests\/report\.py/);
});

test('a provingTest that is no regular expression fails with one clear line', () => {
  const run = inRepository({ provingTest: 'tests/(' }, provedBy('tests/server.test.ts'));
  assert.equal(run.status, 1);
  assert.equal(run.stdout.trimEnd().split('\n').length, 1, run.stdout);
  assert.match(run.stdout, /^FAIL: .*delivery\.md: "provingTest" is no regular expression \(/);
  const number = inRepository({ provingTest: 42 }, provedBy('tests/server.test.ts'));
  assert.equal(number.status, 1);
  assert.equal(number.stdout.trimEnd().split('\n').length, 1, number.stdout);
  assert.match(number.stdout, /^FAIL: .*delivery\.md: "provingTest" must be a regular expression in a string/);
});

test('a project file whose json block cannot be read fails with one line that names it', () => {
  const run = inRepository('# Project\n\n```json\n{ "provingTest": \n```\n', provedBy('tests/server.test.ts'));
  assert.equal(run.status, 1);
  assert.equal(run.stdout.trimEnd().split('\n').length, 1, run.stdout);
  assert.match(run.stdout, /^FAIL: .*delivery\.md: its json block is not valid JSON/);
});

test('the project file\'s "stakeholder" lets the command line accept that name, and only in its own repository', () => {
  const byName = refinement(point(BY_NAME));
  const named = inRepository({ stakeholder: 'Dana' }, byName);
  assert.equal(named.status, 0, named.stdout);
  for (const project of [null, { commands: {} }]) {
    const run = inRepository(project, byName);
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stdout, /"\(stakeholder, <date>\)"/);
  }
  const both = inRepository({ stakeholder: 'Dana', provingTest: PESTER }, refinement({
    'Acceptance criteria': provedBy('tests/Report.Tests.ps1').match(/## Acceptance criteria\n\n([\s\S]*?)\n\n## /)[1],
    'Conflicts and unclear points': BY_NAME,
  }));
  assert.equal(both.status, 0, both.stdout);
});

test('a "stakeholder" that names a team role fails, so no role can sign an AC change', () => {
  for (const value of ['Architect', 'developer', 'Builder', 'TestWriter', 'test writer', 'Reviewer', 'Scrum Master', 'product owner',
    'Deciding Architect', 'The Architect', 'Architects', 'Developers', 'Dana the Reviewer', 'Test-Writer', 'Scrum-Master',
    'Security', 'security role', 'Security-Role', 'Security roles']) {
    const run = inRepository({ stakeholder: value }, refinement());
    assert.equal(run.status, 1, `${value}: ${run.stdout}`);
    assert.match(run.stdout, /^FAIL: .*delivery\.md: "stakeholder" names a team role/);
  }
  const person = inRepository({ stakeholder: 'Archie' }, refinement());
  assert.equal(person.status, 0, person.stdout);
});

test('a "stakeholder" that is no name fails with one clear line', () => {
  for (const value of [42, '', '   ', '(Dana)', 'Dana|Robin', '1Dana']) {
    const run = inRepository({ stakeholder: value }, refinement());
    assert.equal(run.status, 1, `${JSON.stringify(value)}: ${run.stdout}`);
    assert.equal(run.stdout.trimEnd().split('\n').length, 1, run.stdout);
    assert.match(run.stdout, /^FAIL: .*delivery\.md: "stakeholder" must be a name/);
  }
});
// A project's required dimensions: the values a team forgets story after story (a record that cannot be read, another
// session writing at once) are named once in the project file's "requiredDimensions", and every refinement lists
// each in its dimension's row or leaves it out with a reason (delivery 0.10.0).

const STORED = { name: 'Stored state', values: ['absent', 'unreadable', 'mid-rename'] };
const REQUIRED = { requiredDimensions: [STORED] };
/** The valid Dimensions table with one more row. */
const dimensionsWith = (row, after = '') => ({ Dimensions: `${SECTIONS.Dimensions}\n${row}${after ? `\n\n${after}` : ''}` });
const requiredFailures = (overrides) => checkRefinement(refinement(overrides), REQUIRED).failures;
const requiredFailsWith = (overrides, pattern) => {
  const failures = requiredFailures(overrides);
  assert.ok(failures.some((f) => pattern.test(f)), `expected a failure matching ${pattern}, got ${JSON.stringify(failures)}`);
};

test('a required dimension whose row lists every required value passes, its name and values read without case, a set letter or extra spaces', () => {
  assert.deepEqual(requiredFailures(dimensionsWith('| Stored state | absent, unreadable, mid-rename | S5 |')), []);
  assert.deepEqual(requiredFailures(dimensionsWith('| stored  STATE | Absent; UNREADABLE, mid-rename, older format | S5 |')), []);
  const lettered = {
    Dimensions: [DIMENSIONS_HEADER, '| A1. The moment the rule loads at | startup, prompt, edit, subagent | S1, S2, S3, S4 |', '| B1. Stored state | absent, unreadable, mid-rename | S5 |'].join('\n'),
  };
  assert.deepEqual(requiredFailures(lettered), []);
});

test('a required dimension whose row lacks a value fails, naming each missing value', () => {
  requiredFailsWith(dimensionsWith('| Stored state | absent, mid-rename | S5 |'), /"Stored state" lacks unreadable, which the project file requires/);
  const two = requiredFailures(dimensionsWith('| Stored state | absent, older format | S5 |'));
  assert.ok(two.some((f) => /lacks unreadable, mid-rename,/.test(f)), JSON.stringify(two));
});

test('a refinement without the required dimension\'s row fails, naming the dimension and its values', () => {
  requiredFailsWith({}, /the project file requires the dimension "Stored state" \(absent, unreadable, mid-rename\): add its row, or write "Left out: Stored state: /);
});

test('a value left out with a reason passes; a reason under 20 characters fails', () => {
  const reason = 'Left out: mid-rename: the story never renames or moves a record';
  assert.deepEqual(requiredFailures(dimensionsWith('| Stored state | absent, unreadable | S5 |', reason)), []);
  assert.deepEqual(requiredFailures(dimensionsWith('| Stored state | absent, unreadable | S5 |', `- ${reason}`)), []);
  requiredFailsWith(dimensionsWith('| Stored state | absent, unreadable | S5 |', 'Left out: mid-rename: no rename'), /"Left out: mid-rename" needs a reason of at least 20 characters/);
});

test('the whole dimension left out with a reason passes without its row; a "None" section is held to the rule too', () => {
  const whole = 'Left out: Stored state: the story changes only skill text and reads no stored record';
  assert.deepEqual(requiredFailures({ Dimensions: `${SECTIONS.Dimensions}\n\n${whole}` }), []);
  const none = 'None: the story changes one sentence and every reader sees it alike.';
  requiredFailsWith({ Dimensions: none }, /"Stored state" lacks absent, unreadable, mid-rename, which the project file requires: a "None" section answers it only on "Left out:" lines/);
  assert.deepEqual(requiredFailures({ Dimensions: `${none}\n\n${whole}` }), []);
  // A "None" section holds no table, so a row in it answers nothing (review finding 3): the message says so.
  requiredFailsWith({ Dimensions: `${none}\n\n${DIMENSIONS_HEADER}\n| Stored state | absent, unreadable, mid-rename | S5 |` }, /a "None" section answers it only on "Left out:" lines/);
});

test('a required dimension\'s row may hold one value when the others are left out; any other one-value row still fails', () => {
  const others = 'Left out: absent: the story only reads records that exist\nLeft out: mid-rename: the story never renames or moves a record';
  const single = dimensionsWith('| Stored state | unreadable | S5 |', others);
  assert.deepEqual(requiredFailures(single), []);
  assert.deepEqual(requiredFailures(dimensionsWith('| B1. Stored state | unreadable | S5 |', others)), []);
  const plainSingle = { Dimensions: single.Dimensions.replace('| A broken place area | readable, unreadable | S5 |', '| A broken place area | unreadable | S5 |') };
  requiredFailsWith(plainSingle, /A broken place area names one value \(unreadable\)/);
});

test('a value is matched whole, spelled as the project file lists it: backticks read, detail or a substring does not count', () => {
  assert.deepEqual(requiredFailures(dimensionsWith('| Stored state | `absent`, **unreadable**, mid-rename | S5 |')), []);
  requiredFailsWith(dimensionsWith('| Stored state | absent, unreadable (corrupt JSON), mid-rename | S5 |'), /"Stored state" lacks unreadable, which the project file requires: list each in its row, spelled as the project file lists it/);
  const record = { requiredDimensions: [{ name: 'Record', values: ['readable', 'unreadable'] }] };
  const substring = checkRefinement(refinement(dimensionsWith('| Record | unreadable, partly readable | S5 |')), record).failures;
  assert.ok(substring.some((f) => /"Record" lacks readable,/.test(f)), JSON.stringify(substring));
});

test('without "requiredDimensions" a refinement without such a row passes as before', () => {
  assert.deepEqual(checkRefinement(refinement()).failures, []);
});

test('the command line holds a refinement to the project file\'s "requiredDimensions"', () => {
  const project = { requiredDimensions: [STORED] };
  const without = inRepository(project, refinement());
  assert.equal(without.status, 1, without.stdout);
  assert.match(without.stdout, /the project file requires the dimension "Stored state"/);
  const withRow = inRepository(project, refinement(dimensionsWith('| Stored state | absent, unreadable, mid-rename | S5 |')));
  assert.equal(withRow.status, 0, withRow.stdout);
});

test('a "requiredDimensions" of the wrong shape fails with one clear line', () => {
  const cases = [
    [{}, /must be a list of/],
    [[], /must be a list of/],
    [['Stored state'], /entry 1 is no object/],
    [[{ values: ['a', 'b'] }], /entry 1 has no "name"/],
    [[{ name: 'Stored state', values: ['absent'] }], /entry 1 \("Stored state"\) needs at least two values/],
    [[{ name: 'Stored state', values: ['absent', 3] }], /needs at least two values, each a text/],
    [[{ name: 'Stored state', values: ['absent', '  '] }], /needs at least two values, each a text/],
    [[STORED, { name: 'Scope', values: ['project', 'user, shared'] }], /entry 2 \("Scope"\) has a value with a comma or semicolon \("user, shared"\)/],
    [[{ name: 'Stored state', values: ['absent', 'v2:legacy'] }], /entry 1 \("Stored state"\) has a colon in "v2:legacy"/],
    [[{ name: 'Stored: state', values: ['absent', 'unreadable'] }], /has a colon in "Stored: state"/],
    [[STORED, { name: 'Scope', values: ['Absent', 'user'] }], /"Absent" occurs twice, so a "Left out: Absent" line could not say which it means/],
    [[STORED, { name: 'stored state', values: ['project', 'user'] }], /"stored state" occurs twice/],
  ];
  for (const [value, pattern] of cases) {
    const run = inRepository({ requiredDimensions: value }, refinement());
    assert.equal(run.status, 1, `${JSON.stringify(value)}: ${run.stdout}`);
    assert.equal(run.stdout.trimEnd().split('\n').length, 1, run.stdout);
    assert.match(run.stdout, /^FAIL: .*delivery\.md: "requiredDimensions" /);
    assert.match(run.stdout, pattern, `${JSON.stringify(value)}: ${run.stdout}`);
  }
});

// Gate 1 of delivery 0.11.0. Three things a refinement now declares, each traced to changes that came back after a GO:
// what today's code does per scenario row (the "Today" cell, from the Developer's run list), which rows cover each
// combination of a set's values (the "Cell:" lines), and what the re-read after a stakeholder's answer found ("Re-read:").

/** The valid states table with S2's "Today" cell replaced. */
const todayOf = (cell) => ({ 'States, moments and places': states('contoso rule absent | as today |', `contoso rule absent | ${cell} |`) });

test('a "Today" cell reads in each of its four forms, in backticks too', () => {
  const forms = [
    'as today',
    'As today.',
    'changes: the contoso rule arrives in full; dragged: tests/server.test.ts "the prompt moment" passes today',
    '`changes: refused with "not possible yet"; no row asserts it (grep "not possible yet": 0 hits)`',
    'new; dragged: tests/server.test.ts "the prompt moment loads every rule" fails today',
    'new; dragged: tests/server.test.ts "the prompt moment", tests/hooks.test.ts "a prompt hook" pass today',
    'new; no row asserts it (grep "contoso-only": 0 hits)',
    'live: main runs the prompt moment in a real session; today: the contoso rule arrives in full; dragged: tests/server.test.ts "the prompt moment" passes today',
  ];
  for (const cell of forms) assert.deepEqual(failuresOf(refinement(todayOf(cell))), [], cell);
});

test('an empty "Today" cell fails, naming its row and the forms it takes', () => {
  failsWith(refinement(todayOf('')), /S2: "Today" is empty: .*as today/);
});

test('a "Today" cell in no known form fails: a row that was not run cannot hide behind other words', () => {
  const wrong = ['not runnable', 'differs: the rule arrives', 'changes:', 'changes: the rule arrives in full', 'new', 'new; dragged: tests/server.test.ts "a row"', 'new; dragged: tests/server.test.ts', 'new; no row asserts it', 'new; no row asserts it (grep "contoso-only": 3 hits)', 'unchanged'];
  for (const cell of wrong) failsWith(refinement(todayOf(cell)), /S2: "Today" must be "as today", "changes: /);
});

test('"not run: box" fails with its own line: the row waits for its run before the GO', () => {
  const failures = failuresOf(refinement(todayOf('not run: box')));
  assert.ok(failures.some((f) => /S2: "Today" is "not run: box": .*before the GO/.test(f)), JSON.stringify(failures));
  assert.ok(!failures.some((f) => /"Today" must be/.test(f)), 'not run: box is no malformed cell');
});

test('a states table without the "Today" column fails by its header', () => {
  const old = ['| Id | State, moment or place | Operation | Expected |', '| --- | --- | --- | --- |', '| S1 | full | hook_context | absent |', '| S2 | prompt | hook_context | absent |', '| S3 | edit | hook_context | absent |', '| S4 | subagent | hook_context | absent |', '| S5 | broken | hook_context | loads |'].join('\n');
  failsWith(refinement({ 'States, moments and places': old }), /the header must be "Id \| State, moment or place \| Operation \| Expected \| Today \| Carrier"/);
});

/** The valid Dimensions section with its "Cell:" lines, one of them replaced or dropped (to = null). */
const cellsWith = (from, to) => ({ Dimensions: withCells(SECTIONS.Dimensions).split('\n').flatMap((line) => (line === from ? (to === null ? [] : [to]) : [line])).join('\n') });
const EDIT_CELL = 'Cell: edit x unreadable: S1';

test('a set of two or more dimensions holds a "Cell:" line per combination; a missing one fails, printed ready to fill', () => {
  assert.ok(withCells(SECTIONS.Dimensions).includes(EDIT_CELL), 'the fixture holds the cell this test drops');
  failsWith(refinement(cellsWith(EDIT_CELL, null)), /"Dimensions": the set with no letter lacks 1 of its 8 cell lines: [\s\S]*\n +Cell: edit x unreadable: <S ids, or n\/a: why>/);
  failsWith(refinement({}, { cells: false }), /the set with no letter lacks 8 of its 8 cell lines/);
});

test('a cell names scenario rows, or "n/a" with a reason of at least 20 characters', () => {
  assert.deepEqual(failuresOf(refinement(cellsWith(EDIT_CELL, 'Cell: edit x unreadable: S3, S5'))), []);
  assert.deepEqual(failuresOf(refinement(cellsWith(EDIT_CELL, '- Cell: `Edit` x UNREADABLE: n/a: an edit never reads the place area in this story'))), []);
  failsWith(refinement(cellsWith(EDIT_CELL, 'Cell: edit x unreadable: n/a: never')), /"Cell: edit x unreadable": "n\/a" needs a reason of at least 20 characters/);
  failsWith(refinement(cellsWith(EDIT_CELL, 'Cell: edit x unreadable: later')), /"Cell: edit x unreadable: later" names no scenario row \(S1, S2, ...\) and no "n\/a: <why>"/);
});

test('a "Cell:" line that names no combination of one set fails: values in the table\'s order, spelled as the table spells them', () => {
  failsWith(refinement(cellsWith(EDIT_CELL, 'Cell: unreadable x edit: S1')), /"Cell: unreadable x edit" names no combination of one set's values/);
  failsWith(refinement(cellsWith(EDIT_CELL, 'Cell: edit x broken: S1')), /"Cell: edit x broken" names no combination of one set's values/);
});

test('a set above 50 cells and a set of one dimension need no "Cell:" line; each lettered set is held on its own', () => {
  const large = [DIMENSIONS_HEADER, '| The write | save, update, promote, move, delete, import | S1 |', '| The scope | user, project, folder, repo, none | S2 |', '| The format | 1.0, 2.0, 2.1 | S3 |'].join('\n');
  assert.ok(!failuresOf(refinement(dimensions(large), { cells: false })).some((f) => /cell lines/.test(f)), 'above 50 cells no hand list is asked for');
  assert.deepEqual(failuresOf(refinement(dimensions(`${DIMENSIONS_HEADER}\n| The write | save, update | S1, S2 |`), { cells: false })), []);
  const lettered = [DIMENSIONS_HEADER, '| A1. The write | save, update, promote | S1 |', '| A2. The scope | user, project | S2 |', '| B1. The format | 1.0, 2.0 | S3 |'].join('\n');
  const failures = failuresOf(refinement(dimensions(lettered), { cells: false }));
  assert.ok(failures.some((f) => /"Dimensions": set A lacks 6 of its 6 cell lines/.test(f)), JSON.stringify(failures));
  assert.ok(!failures.some((f) => /set B/.test(f)), 'a set of one dimension has no combination to list');
  assert.deepEqual(failuresOf(refinement(dimensions(lettered))), []);
});

test('the command line prints each missing "Cell:" line under its failure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-refinement-cells-'));
  const file = join(dir, 'cells.md');
  writeFileSync(file, refinement({}, { cells: false }));
  const run = spawnSync(process.execPath, [join(HERE, 'check-refinement.mjs'), file], { encoding: 'utf8' });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^ +Cell: startup x readable: <S ids, or n\/a: why>$/m);
});

test('a point the stakeholder decided says what the re-read found; the product owner\'s own answer needs none', () => {
  const answer = '- [x] AC1 narrows to three moments? Answer: yes, three moments only. Serves: their word';
  for (const who of ['(stakeholder, 2026-11-06)', '(deciding architect, 2026-11-06)']) {
    failsWith(refinement(point(`${answer} ${who}`)), /decided without "Re-read: /);
    failsWith(refinement(point(`${answer} Re-read: ${who}`)), /decided without "Re-read: /);
    assert.deepEqual(failuresOf(refinement(point(`${answer} Re-read: AC1, S3 reworded ${who}`))), [], who);
  }
  const named = checkRefinement(refinement(point(`${answer} (Dana, 2026-11-06)`)), { stakeholder: 'Dana' }).failures;
  assert.ok(named.some((f) => /decided without "Re-read: /.test(f)), JSON.stringify(named));
  assert.deepEqual(failuresOf(refinement(point(`${answer} (product owner, 2026-11-13)`))), []);
});

// The fix round of 0.11.0 (review of 55d4ddb): each field of a point is read on its own, a cell's ids are rows, a set
// above 50 cells names its enumerator, a changed row names the rows it drags, and every row names its carrier.

test('"Re-read:" is a field of its own: it never fills an empty "Serves:" and never counts as the answer', () => {
  const who = '(stakeholder, 2026-11-06)';
  failsWith(refinement(point(`- [x] AC1 narrows to three moments? Answer: yes, three moments only. Serves: Re-read: AC1 reworded ${who}`)), /resolved point without "Serves: /);
  failsWith(refinement(point(`- [x] AC1 narrows to three moments? Answer: ok Re-read: none reworded Serves: their word ${who}`)), /resolved point needs an answer of at least 10 characters/);
  failsWith(refinement(point(`- [x] AC1 narrows to three moments? Answer: yes, three moments only. Re-read: Serves: their word ${who}`)), /decided without "Re-read: /);
  assert.deepEqual(failuresOf(refinement(point(`- [x] AC1 narrows to three moments? Answer: yes, three moments only. Re-read: none reworded Serves: their word ${who}`))), []);
});

test('a "Cell:" line names rows that exist, as an AC\'s "Scenarios" does', () => {
  failsWith(refinement(cellsWith(EDIT_CELL, 'Cell: edit x unreadable: S3, S99')), /"Dimensions": "Cell: edit x unreadable" names S99, which is no row/);
});

const LARGE = [DIMENSIONS_HEADER, '| The write | save, update, promote, move, delete, import | S1 |', '| The scope | user, project, folder, repo, none | S2 |', '| The format | 1.0, 2.0, 2.1 | S3 |'].join('\n');
const LARGE_LETTERED = [DIMENSIONS_HEADER, '| A1. The write | save, update, promote, move, delete, import | S1 |', '| A2. The scope | user, project, folder, repo, none | S2 |', '| A3. The format | 1.0, 2.0, 2.1 | S3 |'].join('\n');

test('a set above 50 cells names the enumerator that walks it: a test file and a quoted row', () => {
  failsWith(refinement(dimensions(LARGE), { cells: false }), /"Dimensions": the set with no letter is 90 cells, above 50: .*Enumerator: <test file> "<row>"$/);
  assert.deepEqual(failuresOf(refinement(dimensions(`${LARGE}\n\nEnumerator: tests/cells.test.ts "every write x scope x format cell"`), { cells: false })), []);
  failsWith(refinement(dimensions(`${LARGE}\n\nEnumerator: a script we will write`), { cells: false }), /"Enumerator: a script we will write" names no test file and quoted row/);
  failsWith(refinement(dimensions(LARGE_LETTERED), { cells: false }), /set A is 90 cells, above 50: .*Enumerator A: <test file> "<row>"$/);
  failsWith(refinement(dimensions(`${LARGE_LETTERED}\n\nEnumerator: tests/cells.test.ts "every cell"`), { cells: false }), /set A is 90 cells, above 50/);
  assert.deepEqual(failuresOf(refinement(dimensions(`${LARGE_LETTERED}\n\n- Enumerator A: tests/cells.test.ts "every cell of set A"`), { cells: false })), []);
});

test('the enumerator\'s file is held to the project file\'s provingTest, as a proving test is', () => {
  const pester = { provingTest: /\.Tests\.ps1$/ };
  const ac = { 'Acceptance criteria': SECTIONS['Acceptance criteria'].replaceAll('tests/server.test.ts', 'tests/Server.Tests.ps1') };
  const body = (file) => ({ ...ac, ...dimensions(`${LARGE}\n\nEnumerator: ${file} "every cell"`) });
  assert.deepEqual(checkRefinement(refinement(body('tests/Cells.Tests.ps1'), { cells: false }), pester).failures, []);
  const wrong = checkRefinement(refinement(body('tests/cells.test.ts'), { cells: false }), pester).failures;
  assert.ok(wrong.some((f) => /"Enumerator: tests\/cells\.test\.ts "every cell"" names no test file and quoted row/.test(f)), JSON.stringify(wrong));
});

test('a row the story changes names the existing rows that assert the old behaviour, or the grep that found none', () => {
  failsWith(refinement(todayOf('changes: the contoso rule arrives in full')), /S2: "Today" must be "as today", "changes: /);
  failsWith(refinement(todayOf('changes: the contoso rule arrives in full; dragged: tests/server.test.ts "the prompt moment"')), /S2: "Today" must be/);
  failsWith(refinement(todayOf('new; dragged: tests/server.test.ts "the prompt moment"')), /S2: "Today" must be/);
  assert.deepEqual(failuresOf(refinement(todayOf('changes: the contoso rule arrives in full; dragged: tests/server.test.ts "the prompt moment" fails today'))), []);
});

test("a live row holds what the main session saw on the code as it is today and the rows it drags; without a result it fails", () => {
  const ran = 'live: main runs the prompt moment in a real session';
  const rows = 'dragged: tests/server.test.ts "the prompt moment" passes today';
  const noResult = /S2: "Today" is a live row with no result: .*before the GO/;
  for (const cell of [ran, 'live:', `${ran}; ${rows}`, `${ran}; today:; ${rows}`, 'live: claude -p runs the update skill on a scratch store']) failsWith(refinement(todayOf(cell)), noResult);
  failsWith(refinement(todayOf(`${ran}; today: the contoso rule arrives in full`)), /S2: "Today" must be "as today", "changes: /);
  failsWith(refinement(todayOf(`${ran}; today: the contoso rule arrives in full; dragged: tests/server.test.ts "the prompt moment"`)), /S2: "Today" must be/);
  failsWith(refinement(todayOf(`${ran}; ${rows}; today: the contoso rule arrives in full`)), /S2: "Today" must be/);
  assert.deepEqual(failuresOf(refinement(todayOf(`${ran}; today: the contoso rule arrives in full; ${rows}`))), []);
  assert.deepEqual(failuresOf(refinement(todayOf(`${ran}; today: the contoso rule arrives in full; no row asserts it (grep "prompt moment": 0 hits)`))), []);
});

test('"not run" fails with any reason after it', () => {
  for (const cell of ['not run: timeout', 'not run: the entry point did not start', 'Not run']) {
    const failures = failuresOf(refinement(todayOf(cell)));
    assert.ok(failures.some((f) => /S2: "Today" is "not run.*before the GO/i.test(f)), `${cell}: ${JSON.stringify(failures)}`);
  }
});

/** The valid states table with S2's "Carrier" cell replaced. */
const carrierOf = (cell) => ({ 'States, moments and places': states('contoso rule absent | as today | the place record |', `contoso rule absent | as today | ${cell} |`) });

test('every row names its carrier; "none today" needs a point under Conflicts that names the row', () => {
  failsWith(refinement(carrierOf('')), /the row "S2 \| .* \| as today \| " has an empty cell/);
  failsWith(refinement(carrierOf('none today')), /S2: "Carrier" is "none today", and no point under "Conflicts and unclear points" names S2/);
  failsWith(refinement({ ...carrierOf('None today.'), ...point(`- [x] S21 needs a mark kept across a restart. Answer: keep it in the session record. Serves: own judgement (product owner, 2026-11-13)`) }), /no point under "Conflicts and unclear points" names S2/);
  assert.deepEqual(failuresOf(refinement({ ...carrierOf('none today'), ...point(`- [x] S2 needs a mark kept across a restart, and nothing carries it today. Answer: keep it in the session record. Serves: own judgement (product owner, 2026-11-13)`) })), []);
  assert.deepEqual(failuresOf(refinement(carrierOf('nothing to carry'))), []);
});

// The optional security role (story #2, delivery 0.13.0): the setting in force is the refinement's own line
// "Security role: on|off" (any case, outside code, once), else the project file's boolean "securityRole", else off.
// With it on, the refinement holds "## Threat model" in one of two forms: the three labelled lines, each filled, or one
// "Touches none: <reason>" line with a reason of at least 20 characters. With it off the section is not read at all.
const THREAT_FULL = [
  'Who reaches what: a signed-in user reaches only the rules of their own repository.',
  'Data at stake: the rule text, which may name a customer.',
  'Where secrets sit: nowhere: the store holds no token, key or password.',
].join('\n');
const touchesNone = (length) => `Touches none: ${'r'.repeat(length)}`;
const TOUCHES_NONE = 'Touches none: the story rewords a help page and reads no user data.';
const THREAT = /"?Threat model"?/;
const STORY_LINE = /Security role/;

/** The valid refinement with a story line under its title and a "## Threat model" section after "Delivers value alone"; null leaves either out. */
function secured({ line = null, threat = null } = {}) {
  let text = refinement();
  if (line !== null) text = text.replace(/^(# Refinement: [^\n]*\n)/, `$1\n${line}\n`);
  if (threat !== null) text = text.replace('\n## Acceptance criteria\n', `\n## Threat model\n\n${threat}\n\n## Acceptance criteria\n`);
  return text;
}
const securityFailures = (shape, securityRole) => checkRefinement(secured(shape), securityRole === undefined ? {} : { securityRole }).failures;

// Set G: the setting the check reads crossed with what the refinement says of threats (S4 to S8, S10, S35).
const KEYS = { 'key true': true, 'key false': false, 'key absent': undefined };
const LINES = { 'no story line': null, 'story line on': 'Security role: on', 'story line off': 'Security role: off' };
const THREATS = { 'a threat model': THREAT_FULL, 'a touches-none line': TOUCHES_NONE, 'no threat model': null };
for (const [keyName, key] of Object.entries(KEYS)) {
  for (const [lineName, line] of Object.entries(LINES)) {
    for (const [threatName, threat] of Object.entries(THREATS)) {
      const on = line === 'Security role: on' || (line === null && key === true);
      const fails = on && threat === null;
      test(`security role: ${keyName} x ${lineName} x ${threatName} ${fails ? 'fails naming "Threat model"' : 'passes'}`, () => {
        const failures = securityFailures({ line, threat }, key);
        if (fails) assert.ok(failures.some((f) => THREAT.test(f)), `expected a failure naming "Threat model", got ${JSON.stringify(failures)}`);
        else assert.deepEqual(failures, []);
      });
    }
  }
}

test('security role: the story line reads on and off in any case (ON is on, Off is off)', () => {
  assert.ok(securityFailures({ line: 'Security role: ON' }).some((f) => THREAT.test(f)), 'ON is on: a missing threat model fails');
  assert.deepEqual(securityFailures({ line: 'Security role: Off' }, true), [], 'Off is off: the story\'s word wins over the key');
});

test('security role: a story line with another value fails, naming the line', () => {
  for (const line of ['Security role: yes', 'Security role: true', 'Security role: ']) {
    const failures = securityFailures({ line, threat: THREAT_FULL });
    assert.ok(failures.some((f) => STORY_LINE.test(f)), `${JSON.stringify(line)}: expected a failure naming the story line, got ${JSON.stringify(failures)}`);
  }
});

test('security role: two story lines fail, even identical ones', () => {
  for (const pair of [['on', 'on'], ['on', 'off'], ['off', 'off']]) {
    const failures = securityFailures({ line: `Security role: ${pair[0]}\n\nSecurity role: ${pair[1]}`, threat: THREAT_FULL });
    assert.ok(failures.some((f) => STORY_LINE.test(f)), `${pair.join(' and ')}: expected a failure naming the story line, got ${JSON.stringify(failures)}`);
  }
});

test('security role: a story line inside a code fence is not read', () => {
  assert.deepEqual(securityFailures({ line: '```text\nSecurity role: on\n```' }), [], 'the fenced line is no setting: off, so no threat model is asked');
  assert.deepEqual(securityFailures({ line: '```text\nSecurity role: off\n```' }, true).filter((f) => THREAT.test(f)).length, 1, 'a fenced off does not turn the key off');
});

test('security role: a touches-none reason of 19 characters fails, one of 20 passes', () => {
  assert.ok(securityFailures({ line: 'Security role: on', threat: touchesNone(19) }).some((f) => THREAT.test(f)), '19 characters fail');
  assert.deepEqual(securityFailures({ line: 'Security role: on', threat: touchesNone(20) }), [], '20 characters pass');
});

test('security role: with it on, a threat model of neither form fails naming "Threat model"', () => {
  const cases = {
    'an empty section': '',
    'an empty labelled line': THREAT_FULL.replace('Data at stake: the rule text, which may name a customer.', 'Data at stake:'),
    'a labelled line left out': THREAT_FULL.split('\n').slice(0, 2).join('\n'),
    'both forms together': `${THREAT_FULL}\n${TOUCHES_NONE}`,
    'prose only': 'We looked at security and found nothing worth writing down here.',
  };
  for (const [name, threat] of Object.entries(cases)) {
    const failures = securityFailures({ threat }, true);
    assert.ok(failures.some((f) => THREAT.test(f)), `${name}: expected a failure naming "Threat model", got ${JSON.stringify(failures)}`);
  }
});

test('security role: with it off, a malformed threat model is not read (S35)', () => {
  for (const threat of ['', `${THREAT_FULL}\n${TOUCHES_NONE}`, touchesNone(3), 'Data at stake:']) {
    assert.deepEqual(securityFailures({ threat }), [], `absent: ${JSON.stringify(threat)}`);
    assert.deepEqual(securityFailures({ threat }, false), [], `key false: ${JSON.stringify(threat)}`);
    assert.deepEqual(securityFailures({ line: 'Security role: off', threat }, true), [], `story off: ${JSON.stringify(threat)}`);
  }
});

test('security role: the security role never signs a resolved point (S11)', () => {
  for (const who of ['(security, 2026-12-09)', '(security role, 2026-12-09)', '(Security, 2026-12-09)']) {
    failsWith(secured({ line: 'Security role: on', threat: THREAT_FULL }).replace(WHO, who), DECIDER);
  }
});

test('the command line reads the project file\'s "securityRole": true asks for the threat model, false and absent do not', () => {
  const asked = inRepository({ securityRole: true }, refinement());
  assert.equal(asked.status, 1, asked.stdout);
  assert.match(asked.stdout, THREAT);
  const given = inRepository({ securityRole: true }, secured({ threat: THREAT_FULL }));
  assert.equal(given.status, 0, given.stdout);
  for (const project of [null, {}, { securityRole: false }]) {
    const run = inRepository(project, refinement());
    assert.equal(run.status, 0, `${JSON.stringify(project)}: ${run.stdout}`);
  }
  const storyOn = inRepository({}, secured({ line: 'Security role: on' }));
  assert.equal(storyOn.status, 1, storyOn.stdout);
  assert.match(storyOn.stdout, THREAT);
  const storyOff = inRepository({ securityRole: true }, secured({ line: 'Security role: off' }));
  assert.equal(storyOff.status, 0, storyOff.stdout);
});

test('a "securityRole" that is no boolean fails with one clear line', () => {
  for (const value of ['yes', 'true', 1, 0, null, [], {}]) {
    const run = inRepository({ securityRole: value }, refinement());
    assert.equal(run.status, 1, `${JSON.stringify(value)}: ${run.stdout}`);
    assert.equal(run.stdout.trimEnd().split('\n').length, 1, run.stdout);
    assert.match(run.stdout, /^FAIL: .*delivery\.md: "securityRole" must be true or false/);
  }
});

test('security role: with it on, an empty threat model fails as empty, and one still holding the template text fails', () => {
  assert.ok(securityFailures({ threat: '' }, true).some((f) => /"Threat model" is empty/.test(f)), 'an empty section is named empty');
  const template = 'Who reaches what: {who reaches which part of the product}\nData at stake: {which data}\nWhere secrets sit: {where a key would sit}';
  assert.ok(securityFailures({ threat: template }, true).some((f) => /"Threat model" still holds template text/.test(f)), 'template text fails');
});

test('security role: with it on, two "Threat model" sections fail', () => {
  const twice = secured({ threat: THREAT_FULL }).replace('\n## Acceptance criteria\n', `\n## Threat model\n\n${THREAT_FULL}\n\n## Acceptance criteria\n`);
  const failures = checkRefinement(twice, { securityRole: true }).failures;
  assert.ok(failures.some((f) => /"Threat model" appears 2 times/.test(f)), JSON.stringify(failures));
});

test('security role: the threat model\'s lines may be list items', () => {
  const listed = THREAT_FULL.split('\n').map((l) => `- ${l}`).join('\n');
  assert.deepEqual(securityFailures({ threat: listed }, true), [], 'three labelled list items pass');
  assert.deepEqual(securityFailures({ threat: `- ${TOUCHES_NONE}` }, true), [], 'a touches-none list item passes');
});

test('security role: the story line\'s label reads in any case too', () => {
  assert.ok(securityFailures({ line: 'security role: on' }).some((f) => THREAT.test(f)), 'a lower-case label is the story\'s word: on asks for the threat model');
  assert.deepEqual(securityFailures({ line: 'SECURITY ROLE: off' }, true), [], 'an upper-case label is the story\'s word: off wins over the key');
});

// Fix round 1, F1: a line that is nearly the story's word (a list item, indented, bold) is never read silently as no
// word. Either it fails naming the line, or it counts as the same word; the rows accept both, never silence.
const NEAR_MISSES = {
  'a dash list item': (v) => `- Security role: ${v}`,
  'a star list item': (v) => `* Security role: ${v}`,
  'an indented line': (v) => `  Security role: ${v}`,
  'a bold label': (v) => `**Security role:** ${v}`,
  'a bold line': (v) => `**Security role: ${v}**`,
  'a code span': (v) => `\`Security role: ${v}\``,
  'a blockquote': (v) => `> Security role: ${v}`,
  'a numbered list item': (v) => `1. Security role: ${v}`,
  'an italic label': (v) => `_Security role:_ ${v}`,
  'a lower-case list item': (v) => `- security role: ${v}`,
  'a space before the colon': (v) => `Security role : ${v}`,
};
for (const [name, form] of Object.entries(NEAR_MISSES)) {
  test(`security role: a near-miss story line, ${name}, is never read as no line (F1)`, () => {
    // on, no key, no threat model: silence would pass it as off; it must fail on the line or ask for the threat model.
    const on = securityFailures({ line: form('on') });
    assert.ok(on.length > 0, `${JSON.stringify(form('on'))} with no key and no threat model passed: the line was read as no line`);
    // off, key on, no threat model: silence would let the key ask for the threat model; it must fail on the line or count as off.
    const off = securityFailures({ line: form('off') }, true);
    assert.ok(off.length === 0 || off.some((f) => STORY_LINE.test(f)), `${JSON.stringify(form('off'))} with the key on: ${JSON.stringify(off)}: the line was read as no line`);
  });
}

test('security role: a near-miss line fails naming the form that counts, and decides nothing (F1)', () => {
  const failures = securityFailures({ line: '- Security role: on' });
  assert.ok(failures.some((f) => STORY_LINE.test(f) && /Security role: on/.test(f)), `expected a failure naming the accepted form, got ${JSON.stringify(failures)}`);
  assert.ok(!failures.some((f) => THREAT.test(f)), `a near-miss "on" turned the role on: ${JSON.stringify(failures)}`);
});

test('security role: a mention of the role inside a sentence is no story line (F1)', () => {
  assert.deepEqual(securityFailures({ line: 'The stakeholder asked whether Security role: on would fit this story.' }), []);
  assert.deepEqual(securityFailures({ line: 'Note that the Security role: off line goes in the backlog item.' }, true).filter((f) => STORY_LINE.test(f)), []);
});
