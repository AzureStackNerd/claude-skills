// Guards the five rules that keep a story from coming back round after round (delivery 0.5.0). Each one sits in the
// brief or step read at the moment it applies, so it reaches every story; dropping one in a later edit is a silent
// return to the rounds it prevents: a gate-1 option without its price, rows written per scenario instead of per
// branch, the riskiest live path checked only after review, two findings of one cause fixed in two rounds, and no
// time per gate to tell whether any of it helps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKILL = join(import.meta.dirname, '..', 'plugins', 'delivery', 'skills', 'delivering-a-story');
const read = (file) => readFileSync(join(SKILL, file), 'utf8').replace(/\r\n/g, '\n');

/**
 * The text of the `## ` section whose heading starts with `heading`, up to the next `## ` heading, with every run of
 * whitespace read as one space: the prose wraps at 120 columns, so a phrase can break across lines.
 */
export function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}`);
  assert.notEqual(start, -1, `no section "## ${heading}"`);
  const next = text.indexOf('\n## ', start + 4);
  return text.slice(start, next === -1 ? undefined : next).replace(/\s+/g, ' ');
}

const RULES = [
  { name: 'an option goes out only with its price, in the report (Architect)', file: 'briefs.md', heading: '1a.', words: ['unpriced', 'the Developer\'s count for it', 'in your report', 'prices every option still unpriced'] },
  { name: 'the Developer prices each option (Developer)', file: 'briefs.md', heading: '1b.', words: ['each option of each open point'] },
  { name: 'an unpriced option reaches the stakeholder only named as such (product owner)', file: 'briefs.md', heading: '3.', words: ['named as unpriced'] },
  { name: 'the pair names new entry points and the candidate text (Developer)', file: 'briefs.md', heading: '2b.', words: ['new entry point', 'candidate text', '<refinement>.candidate.md'] },
  { name: 'the Developer starts on reds or reasoned greens (Developer)', file: 'briefs.md', heading: '4a.', words: ['green with its reason'] },
  { name: 'the Developer alone writes the candidate text (every agent)', file: 'briefs.md', heading: 'Every agent', words: ['"How" section and `<refinement>.candidate.md`'] },
  { name: 'a path with new behaviour runs live after the build (product owner)', file: 'SKILL.md', heading: 'The product owner\'s part', words: ['live yourself after the build, three times, before the review', 'the Developer writes the exact candidate text'] },
  { name: 'the TestWriter reads the How lines before the build (Cost)', file: 'SKILL.md', heading: 'Cost', words: ['the How lines before the build'] },
  { name: 'tests per AC and per branch before the build (TestWriter)', file: 'briefs.md', heading: '4b.', words: ['Before the build', 'one row per branch', 'red on the base', 'entry point the user calls', 'green with one line saying why', 'After the build, read'] },
  { name: 'the Developer starts after those reds (Developer)', file: 'briefs.md', heading: '4a.', words: ['red on the base'] },
  { name: 'findings of one cause are one finding (Reviewer)', file: 'briefs.md', heading: '5.', words: ['one finding', 'every branch'] },
  { name: 'a fix round fixes every branch a rule lists (Developer)', file: 'briefs.md', heading: '4a.', words: ['every branch it lists'] },
  { name: 'each gate report carries its times (Scrum Master)', file: 'briefs.md', heading: '6.', words: ['start and end time', 'the time `main` gives you', 'gate 2 ends on READY and AGREED'] },
  { name: 'a live smoke of the candidate text before the build (product owner)', file: 'SKILL.md', heading: 'The product owner\'s part', words: ['Live smoke', 'before the build', '<refinement>.candidate.md', 'behaviour that already exists', 'each gate\'s start time', 'gate 2\'s end time', 'green with its reason'] },
];

for (const { name, file, heading, words } of RULES) {
  test(`${file} ${heading}: ${name}`, () => {
    const text = section(read(file), heading);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "## ${heading}"`);
  });
}

test('section() reads one section only, not the next, and joins a phrase wrapped across lines', () => {
  const text = '\n## 1a. A\nalpha the\n  Developer\n## 1b. B\nbeta\n';
  assert.ok(section(text, '1a.').includes('alpha'));
  assert.ok(section(text, '1a.').includes('the Developer'));
  assert.ok(!section(text, '1a.').includes('beta'));
});
