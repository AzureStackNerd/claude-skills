// Guards the review rule of delivery 0.8.0: the independent Reviewer reads every sentence that states a behaviour the
// change alters, in the docs, the source and every skill or prompt text the repository ships, and a sentence the change
// made untrue (or fixed in one place and left in its twin) is a finding. Traced on one product's open bugs: half of the
// defects written after its gates existed were such sentences, a README or a skill line left behind by a change.
// Dropping the rule from brief 5 returns those bugs, silently.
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
  'Every sentence that states a changed behaviour is read',
  "the project file's docs paths",
  'every tracked `*.md`',
  'its source paths',
  'every skill or prompt text',
  'the hit lines only',
  'a new part the user sees that no doc describes',
  'quote each hit',
  'made untrue',
  'left in its twin',
  'a finding with an effect',
  'the greps you ran and their hit counts',
];

test('brief 5: the Reviewer reads every sentence that states a behaviour the change alters', () => {
  const text = section(read('briefs.md'), '5.');
  for (const word of WORDS) assert.ok(text.includes(word), `"${word}" is missing from briefs.md "## 5."`);
});

test('the Reviewer returns its sentence greps, so a review without them is visible', () => {
  const text = section(read('briefs.md'), '5.');
  const ret = text.slice(text.indexOf('Return:'));
  assert.ok(ret.includes('the sentence greps'), 'brief 5\'s Return does not ask for the sentence greps');
});
