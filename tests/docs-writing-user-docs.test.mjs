// Guards the writing-user-docs skill of the docs plugin. Each rule below prevents one kind of round a docs rewrite cost
// before it existed: describing an unreleased branch, breaking text a test pins, truth findings from an unchecked pitch,
// fix rounds on findings the old text already had, and a green suite taken as proof. Each sits in the text read at the
// moment it applies; dropping one in a later edit brings its round back, silently.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const PLUGIN = join(ROOT, 'plugins', 'docs');
const SKILL = join(PLUGIN, 'skills', 'writing-user-docs');
const read = (file) => readFileSync(join(SKILL, file), 'utf8').replace(/\r\n/g, '\n');

/** The section whose heading line starts with `marker` (`## X` or `### X`), up to the next heading of the same or a
 * higher level, as written. */
export function rawSection(text, marker) {
  const level = marker.match(/^#+/)[0];
  const start = text.indexOf(`\n${marker}`);
  assert.notEqual(start, -1, `no section "${marker}"`);
  const rest = text.slice(start + 1 + marker.length);
  const next = rest.search(new RegExp(`\\n#{1,${level.length}} `));
  return next === -1 ? rest : rest.slice(0, next);
}

/** The same section with whitespace runs read as one space (the prose wraps). */
export const section = (text, marker) => rawSection(text, marker).replace(/\s+/g, ' ');

test('section reads up to the next heading of its own level and keeps a deeper one inside', () => {
  const text = '\n## A\none\n### A1\ntwo\n## B\nthree\n';
  assert.equal(section(text, '## A'), ' one ### A1 two');
  assert.equal(section(text, '### A1'), ' two');
  assert.throws(() => section(text, '## C'), /no section/);
});

test('the frontmatter names the skill and says only when to use it', () => {
  const head = read('SKILL.md').split('\n---\n')[0];
  assert.match(head, /^---\nname: writing-user-docs\n/);
  const description = head.match(/^description: (.*)$/m)[1];
  assert.match(description, /^Use when /);
  assert.ok(description.length <= 1024, `the description is ${description.length} characters, over 1024`);
  for (const word of ['README', 'newcomer', 'paragraph', 'pin', 'unreleased']) {
    assert.ok(description.includes(word), `the description lacks the trigger "${word}"`);
  }
});

test('the path is chosen and said first: every phase for a rewrite, the writer and the gate for a paragraph fix', () => {
  const text = section(read('SKILL.md'), '## Choose the path first');
  for (const word of ['Say which path you take and why in the first reply', 'Full path', 'phases 0 to 7',
    'Paragraph path', 'the writer, then the developer gate (phase 6)', 'takes the full path from phase 1',
    'every fact the old paragraph held that the new one drops', 'name the roles it runs',
    'every claim the new paragraph makes that the old one did not', 'a new claim moves the work to the full path',
    'the writer reads `target.md`, `constraints.md` and `house-style.md` only',
    'the base commit and the publish route)']) {
    assert.ok(text.includes(word), `"${word}" is missing from "## Choose the path first"`);
  }
});

test('the five roles and the two fresh agents are named, each with what it decides', () => {
  const text = section(read('SKILL.md'), '## The team and who decides');
  for (const word of ['| Lead |', 'checks every reviewer finding against the old text before a fix round',
    'commits and publishes on the user\'s word', '| Product owner |', 'evidence as `file:line`',
    '| Marketing and communication |', 'the line budget', '| Writer |', 'edits only the documentation files in scope',
    '| Developer |', 'the publish route', '**cold reader**', '**test peer reviewer**']) {
    assert.ok(text.includes(word), `"${word}" is missing from "## The team and who decides"`);
  }
});

test('the phases run 0 to 7, in that order', () => {
  const headings = [...read('SKILL.md').matchAll(/^### Phase (\d):/gm)].map((match) => Number(match[1]));
  assert.deepEqual(headings, [0, 1, 2, 3, 4, 5, 6, 7]);
});

const PHASES = [
  { phase: '### Phase 0', name: 'the target is settled before anyone writes, the released version by default',
    words: ['before anyone writes', 'the released version users have installed', 'never an unreleased branch',
      'The files in scope', 'the base commit', 'How each file reaches its readers', 'The audiences that must stay apart',
      'Ask the user once', 'Do not start phase 1 with an item open',
      'releases what its install route serves', 'whether through a pull request', 'numbered, each with a recommendation',
      'every role that checks a claim against the code reads the code at that ref'] },
  { phase: '### Phase 1', name: 'pinned text is read from the assertions, pointers in are listed, the baseline runs',
    words: ['before the briefs go to the writer', 'read from the test assertions themselves', 'never guessed',
      'every file outside the docs that points into them', 'run before the rewrite', 'hard constraints for the writer',
      'keeps the heading text, keeps the pinned sentence inside its section, or names the test that must change',
      'the project\'s own command for it', 'Render on this machine',
      'The publish route, checked'] },
  { phase: '### Phase 2', name: 'two briefs in parallel, evidence from the code, every [check] settled before the writer',
    words: ['Both briefs go out at once', 'capability inventory', '`file:line` in the code, not in the old page',
      'must-keep facts', 'unproven and must not be stated as fact', 'three pitch candidates and the one chosen',
      'one concrete example', 'heading outline', 'the line budget', '`[check]`',
      'Every `[check]` is settled before the writer starts', 'The pitch and the example story',
      'every claim in the chosen pitch, the value propositions and the 30-second story, marked or not'] },
  { phase: '### Phase 3', name: 'the writer works from both briefs, the constraints, the house style and the budget',
    words: ['`constraints.md`', '`po-brief.md`', '`marketing-brief.md`', '`settled-claims.md`', '`house-style.md`',
      'edits only the files in scope', 'against the budget', 'never a silent drop',
      'The lead reads `writer-report.md` before phase 4', 'each file outside the docs that must change', 'goes back to the writer before any reviewer sees the page'] },
  { phase: '### Phase 4', name: 'truth, message and a cold reader in parallel; findings only with an effect',
    words: ['three reviews, in parallel', 'every claim on the new page checked against the code',
      'every must-keep fact present', 'nothing unproven stated as fact', 'no audience mixing',
      'Marketing, message and length', 'Cold reader', 'no context', 'what is this, why would I want it, how do I start',
      'misled, lose a fact or give up', 'nit and goes on no list',
      'against the section of the outline that should carry that answer'] },
  { phase: '### Phase 5', name: 'the lead traces every finding to the old text first; one round; own findings re-checked',
    words: ['The lead checks every finding against the old text first', 'A finding the rewrite caused goes to the writer',
      'is listed for the user with the old line, and fixed only on their word','all in one round', 're-checks **only its own findings**',
      'there is no second round unasked',
      'reworded or not', 'is split', 'A nit a reviewer sent anyway is dropped here'] },
  { phase: '### Phase 6', name: 'red on a planted break, rendered, linted, anchors, baseline, a peer review of the tests',
    words: ['seen red on a planted break', 'green on the real text', 'rendered and markdown-linted',
      'Every anchor link resolves', 'no failure that `baseline-suite.txt` did not have',
      'A peer review of the test changes alone', 'makes each change `writer-report.md` names outside the docs',
      'counts as touched, even when its own file did not change', 'When no test file changed',
      'goes back to the writer as a mechanical fix', 'it opens no review round', 'Every other pointer in'] },
  { phase: '### Phase 7', name: 'publish on the user\'s word by the named route, then read the page back',
    words: ['only on the user\'s word', 'by the route `target.md` names', 'read the published page back'] },
];

for (const { phase, name, words } of PHASES) {
  test(`SKILL.md ${phase}: ${name}`, () => {
    const text = section(read('SKILL.md'), phase);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from "${phase}"`);
  });
}

test('marketing sets the line budget and judges the Reference part; the product owner decides a single published file', () => {
  const text = section(read('SKILL.md'), '## The line budget');
  for (const word of ['Marketing sets the budget', 'before the first Reference section', 'judges the Reference part',
    'When only one file is published, the product owner decides what belongs in it', 'measured in lines']) {
    assert.ok(text.includes(word), `"${word}" is missing from "## The line budget"`);
  }
});

test('every brief carries the scratch folder and the four brief lines', () => {
  const text = section(read('SKILL.md'), '## The scratch folder and the briefs');
  for (const word of ['outside the repository', 'Copy `house-style.md`', 'append the project\'s own style rules',
    'Reads stay inside the repository', 'unless the role owns them (only the developer does)',
    'at most about 15 short lines, the result first', 'returned by path']) {
    assert.ok(text.includes(word), `"${word}" is missing from "## The scratch folder and the briefs"`);
  }
});

/** Every brief in briefs.md, by its `## ` heading. */
export const BRIEFS = ['0. Product owner', '1. Developer', '2a. Product owner', '2b. Marketing', '2c. Product owner',
  '3. Writer', '4a. Product owner', '4b. Marketing', '4c. Cold reader', '5a. Writer', '5b. Reviewer', '6a. Developer',
  '6b. Test peer reviewer'];
/** The briefs whose role owns the tests and may run them. */
const RUNS_TESTS = ['1. Developer', '6a. Developer'];

/** Each brief line missing from `raw` (one brief's section as written), named for the brief `name`. */
export function briefGaps(name, raw) {
  const text = raw.replace(/\s+/g, ' ');
  const gaps = [];
  if (!/\*\*Reads:\*\* read only (inside `<repo>` and `<scratch>`|the text below)/.test(text)) gaps.push(`${name}: no Reads line`);
  const runs = RUNS_TESTS.includes(name) ? '**Runs:** you own the tests' : '**Runs:** run no tests, scripts or probes';
  if (!text.includes(runs)) gaps.push(`${name}: no "${runs}"`);
  if (!text.includes('**Return:** at most about 15 short lines, the result first')) gaps.push(`${name}: no Return cap`);
  // The Long output line ends at its paragraph's end: a `<scratch>/` path in a later paragraph is not its file.
  const longOutput = raw.split(/\n\s*\n/).map((paragraph) => paragraph.split('**Long output:**')[1]).find(Boolean);
  if (!longOutput || !longOutput.includes('`<scratch>/')) gaps.push(`${name}: no Long output file in <scratch>`);
  return gaps;
}

test('briefGaps catches each missing brief line and a test run allowed to a role that does not own the tests', () => {
  const full = '**Reads:** read only inside `<repo>` and `<scratch>`; x **Runs:** run no tests, scripts or probes. '
    + '**Return:** at most about 15 short lines, the result first. **Long output:** goes in `<scratch>/x.md`';
  assert.deepEqual(briefGaps('3. Writer', full), []);
  assert.equal(briefGaps('3. Writer', full.replace('**Reads:**', '**Read:**')).length, 1);
  assert.equal(briefGaps('3. Writer', full.replace('run no tests', 'run the tests')).length, 1);
  assert.equal(briefGaps('3. Writer', full.replace('15 short lines', '40 lines')).length, 1);
  assert.equal(briefGaps('3. Writer', full.replace('`<scratch>/x.md`', 'your reply')).length, 1);
  assert.equal(briefGaps('3. Writer', `${full.replace('`<scratch>/x.md`', 'your reply')}\n\nThe lead saves \`<scratch>/y.md\`.`)
    .length, 1, 'a scratch path in a later paragraph is not the Long output file');
  assert.equal(briefGaps('1. Developer', full).length, 1, 'the developer brief must say it owns the tests');
});

test('briefs.md holds a brief for every role and phase, each with its four lines', () => {
  const text = read('briefs.md');
  assert.deepEqual(BRIEFS.flatMap((name) => briefGaps(name, rawSection(text, `## ${name}`))), []);
});

test('the briefs carry the rules of their moment', () => {
  const briefs = read('briefs.md');
  const rules = [
    ['## 0. Product owner', ['not the branch', 'base commit', 'How each file reaches its readers',
      'Name the released version\'s ref']],
    ['## 1. Developer', ['read each assertion itself', 'Never infer a pin from a test\'s name', 'Pointers in',
      'before any rewrite', '`<scratch>/baseline-suite.txt`', 'do not install it', 'The publish route, checked',
      '`<scratch>/house-style.md`']],
    ['## 2a. Product owner', ['`file:line` in the code (never a line of the old page)', 'Must-keep facts',
      'Unproven claims', 'Capability inventory', 'Differentiators', 'Limits and roadmap',
      'at the released version\'s ref', 'When only one file is published']],
    ['## 2b. Marketing', ['three candidates, the one chosen', 'one concrete example', 'Line budget', '`[check]`',
      'Target reader per page', 'The problem in the reader\'s words', 'Value propositions', 'Heading outline',
      'judgement of the Reference part']],
    ['## 2c. Product owner', ['Start with the pitch and the story', '`<scratch>/settled-claims.md`', 'marked or not',
      '`true: <file:line>`', '`false: drop it`', '`unproven: drop it`']],
    ['## 3. Writer', ['Edit only `<files>`', '`constraints.md` is binding', 'name the test that must change',
      'within the line budget', 'each file outside the docs that must change',
      'every claim the new paragraph makes that the old one did not', 'On the paragraph path',
      'read only `<scratch>/house-style.md`, `<scratch>/target.md` and `<scratch>/constraints.md`',
      'there is no line budget']],
    ['## 4a. Product owner', ['`<scratch>/house-style.md`', 'at the released version\'s ref',
      'every must-keep fact', 'nothing unproven is stated as fact', 'no section mixes audiences', 'Anything else is a nit']],
    ['## 4b. Marketing', ['`<scratch>/house-style.md`', 'chosen pitch', 'line budget (count the lines)',
      'Reference part worth its length', 'Word choice and taste are nits']],
    ['## 5a. Writer', ['Read `<scratch>/house-style.md` first', 'all in this one round', 'Change nothing else',
      'report the line you changed', 'the gate\'s mechanical fixes']],
    ['## 4c. Cold reader', ['Give it nothing from the team', 'What is this?', 'Why would I want it?',
      'How do I start?']],
    ['## 5b. Reviewer', ['Re-check only these findings of yours', 'Do not review the rest of the page again']],
    ['## 6a. Developer', ['plant a break', 'see it fail, undo the break, and see it pass', 'Anchors',
      'every failure must already be in `baseline-suite.txt`', 'First make each change outside the docs',
      'a mechanical fix for the writer', 'every other pointer in', '`<scratch>/house-style.md`']],
    ['## 6b. Test peer reviewer', ['the diff of the test files alone', 'never the developer\'s conclusion']],
  ];
  for (const [heading, words] of rules) {
    const text = section(briefs, heading);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from briefs.md "${heading}"`);
  }
});

test('the house style holds every rule every role reads, and a place for the project\'s own', () => {
  const style = read('house-style.md').replace(/\s+/g, ' ');
  for (const word of ['Plain English', 'Short sentences', 'Active voice', 'Concrete examples over abstractions',
    'No em-dash', 'No "we"', 'No internal codes', 'design ids, story or bug numbers', 'star (`*`)', 'backslash (`\\`)',
    'sits in a code span', 'A command a reader pastes stays exactly as it is', '## Project rules']) {
    assert.ok(style.includes(word), `"${word}" is missing from house-style.md`);
  }
});

test('the skill keeps its own house style: no em-dash in any of its files', () => {
  for (const file of ['SKILL.md', 'briefs.md', 'house-style.md']) {
    const hits = read(file).split('\n').map((line, index) => [index + 1, line]).filter(([, line]) => line.includes('—'));
    assert.deepEqual(hits, [], `${file} has an em-dash`);
  }
});

test('the release: the plugin is 0.2.0, the marketplace lists it, and the README names, installs and tests it', () => {
  const plugin = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.name, 'docs');
  assert.equal(plugin.version, '0.2.0');
  const market = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.ok(market.plugins.some((entry) => entry.name === 'docs' && entry.source === './plugins/docs'),
    'marketplace.json does not list ./plugins/docs as docs');
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /^\| `docs` \|.*`docs:writing-user-docs`/m, 'the README plugin table has no docs row');
  assert.ok(readme.includes('claude plugin install docs@azurestacknerd-skills'), 'the README does not install docs');
  assert.ok(readme.includes('claude plugin update docs@azurestacknerd-skills'), 'the README does not update docs');
  assert.ok(readme.includes('tests/docs-writing-user-docs.test.mjs'), 'the README Develop command skips this test file');
});

test('the changelog has an entry for this release that names the skill', () => {
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
  const entry = changelog.match(/\n## docs 0\.1\.0\b[^\n]*\n([\s\S]*?)(?=\n## |$)/);
  assert.ok(entry, 'CHANGELOG.md has no "## docs 0.1.0" entry');
  assert.ok(entry[1].includes('`docs:writing-user-docs`'), 'the docs 0.1.0 entry does not name the skill');
});

// AC9 (delivery story #3): the docs team runs inside this session in every place, with or without herdr and with
// Claude Code's agent teams on or off, and says so at the start. With agent teams off a subagent cannot be named, so a
// kept role is reached at the agent ID its spawn returned (the refinement's live u1 and u4).
test('AC9 the docs team runs in panes or inside this session: the first reply says it runs inside this session in every place', () => {
  const phrase = 'The team runs inside this session in every place';
  assert.ok(section(read('SKILL.md'), '## Choose the path first').includes(phrase), `"${phrase}" is missing from SKILL.md "## Choose the path first"`);
});

test('AC9 S33 S34 a kept role starts without a name and gets its later brief at its agent ID', () => {
  const text = section(read('SKILL.md'), '## The team and who decides');
  for (const word of ['without a `name`', 'agent ID']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "## The team and who decides"`);
  }
  assert.ok(!text.includes('A named subagent keeps its context'), 'SKILL.md still keeps a role by naming it, which fails with agent teams off');
});

test('AC9 the docs release 0.2.0 has its CHANGELOG entry', () => {
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(changelog, /\n## docs 0\.2\.0\b/, 'CHANGELOG.md has no "## docs 0.2.0" entry');
});

// Per-site rows after the build (story #3, area 2): each changed part of the docs skill keeps its in-session rule.
const IN_SESSION = [
  { name: 'S30-S32 the overview says the roles are subagents of this session, one-shot or kept', file: 'SKILL.md', marker: '## Overview', words: ['subagents of this session'] },
  { name: 'S34 a kept role\'s agent ID is written to team.md and its later brief goes to that agent ID', file: 'SKILL.md', marker: '## The team and who decides', words: ['into `team.md` in the scratch folder', 'to that agent ID'] },
  { name: 'S36 S37 a failed kept role is replaced under a new agent ID and never messaged again', file: 'SKILL.md', marker: '## The team and who decides', words: ['its agent ID replaces the old one in `team.md`', 'nobody messages the failed one again'] },
  { name: 'S38 S39 at publish every kept role is stopped and team.md emptied', file: 'SKILL.md', marker: '## The team and who decides', words: ['When the page is published, stop every kept role still running with TaskStop', 'empty `team.md`'] },
  { name: 'S34 the briefs send a later brief to the agent ID team.md holds', file: 'briefs.md', marker: '# ', words: ['at the agent ID `team.md` in the scratch folder holds for it'] },
];

for (const { name, file, marker, words } of IN_SESSION) {
  test(`AC9 ${file}: ${name}`, () => {
    const text = marker === '# ' ? read(file).replace(/\s+/g, ' ') : section(read(file), marker);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} ${marker === '# ' ? '' : `"${marker}"`}`);
  });
}

test('F2 the docs team never says it needs nothing beyond Claude Code (it also needs git); it says it needs no herdr', () => {
  const text = section(read('SKILL.md'), '## Choose the path first');
  assert.ok(!text.includes('needs nothing beyond Claude Code'), 'SKILL.md "## Choose the path first" still says the docs team needs nothing beyond Claude Code');
  assert.ok(text.includes('so it needs no herdr'), 'SKILL.md "## Choose the path first" does not say the docs team needs no herdr');
});
