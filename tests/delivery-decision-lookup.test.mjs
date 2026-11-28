// Guards the bug rule of delivery 0.9.0: before the Architect writes a bug's cause, it looks up the design decision
// behind the behaviour in the docs and puts it to the product owner as an open point, so the decision is re-read
// before the fix is designed. On one bug the decision covered only one of two paths that store the same text, and
// whether its reason extends to the other was the bug's real question. Dropping the rule from brief 1a, or the bug
// row's pointer to it, lets a fix be designed on a decision nobody re-read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKILL = join(import.meta.dirname, '..', 'plugins', 'delivery', 'skills', 'delivering-a-story');
const read = (file) => readFileSync(join(SKILL, file), 'utf8').replace(/\r\n/g, '\n');

/** The `## ` section whose heading starts with `heading`, whitespace runs read as one space (the prose wraps). */
function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}`);
  assert.notEqual(start, -1, `no section "## ${heading}"`);
  const next = text.indexOf('\n## ', start + 4);
  return text.slice(start, next === -1 ? undefined : next).replace(/\s+/g, ' ');
}

const WORDS = [
  'A bug: look up the decision behind the behaviour before you write its cause',
  "Grep the project file's docs paths",
  'every tracked `*.md` when it names none',
  'one open point under "Conflicts and unclear points"',
  'quotes the decision (`file:line`)',
  'no decision was found and which greps you ran',
  'still holds and covers the bug\'s case',
  'The product owner answers it before the GO',
  'the stakeholder when the answer changes an AC',
  'the answer\'s "Serves:" quotes the decision',
];

test('brief 1a: on a bug the Architect looks up the decision behind the behaviour and puts it as an open point', () => {
  const text = section(read('briefs.md'), '1a.');
  for (const word of WORDS) assert.ok(text.includes(word), `"${word}" is missing from briefs.md "## 1a."`);
});

test('the bug row of "Size decides the runs" sends its read-only run through the lookup', () => {
  const row = read('SKILL.md').split('\n').find((line) => line.startsWith('| Bug of 1 to 3 points |'));
  assert.ok(row, 'SKILL.md has no "Bug of 1 to 3 points" row');
  const lookup = row.indexOf('looks up the design decision behind the behaviour');
  const cause = row.indexOf('writes the cause as the user sees it');
  assert.notEqual(lookup, -1, 'the bug row does not send the Architect to look up the design decision');
  assert.ok(row.includes('(brief 1a)'), 'the bug row does not point to brief 1a');
  assert.ok(lookup < cause, 'the bug row writes the cause before it looks up the decision');
});
