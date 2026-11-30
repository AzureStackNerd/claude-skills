// Guards the rules of delivery 0.6.0 that keep a story fast once the slow rounds are gone: slim briefs written once per
// story, a time box on every story, spikes kept out of the gates, the Developer's How-line check before DONE, mutation
// runs counted from the sites, and dimensions crossed only within a set. Each sits in the text read at the moment it
// applies; dropping one in a later edit returns a story to the rounds it removed, silently.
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

const RULES = [
  { name: 'one common brief and a short role brief per pane (product owner)', file: 'briefs.md', heading: 'The brief files', words: ['One common brief', 'once per story', 'about fifteen lines per pane', 'never at SKILL.md', 'what-points already known', 'a run is named by a scenario row, or it is not made'] },
  { name: 'the product owner writes the brief files first, known what-points included', file: 'SKILL.md', heading: 'The product owner\'s part', words: ['common brief', 'role brief', 'every what-point you already know of'] },
  { name: 'every story has a time box set at the GO', file: 'SKILL.md', heading: 'The gates', words: ['Every story has a time box', 'in hours beside the estimate', 'At half the box', 'at the box every pane stops', 'Going on needs the stakeholder\'s word'] },
  { name: 'a spike gets no refinement, no gates and no panes', file: 'SKILL.md', heading: 'Size decides the runs', words: ['Spike:', 'no gates and no panes', 'never goes through refinement or the gates', 'one-shot subagents', 'positive control', 'no mutation proofs', 'never given the product owner\'s conclusion'] },
  { name: 'the Developer checks every How line against its diff before DONE', file: 'briefs.md', heading: '4a.', words: ['Check every How line against your own diff before DONE', 'quote the hunk that carries it', 'calls that existing function', 'DONE with that How-line list'] },
  { name: 'mutation runs come from the sites and are granted whole (TestWriter)', file: 'briefs.md', heading: '4b.', words: ['source paths only, never', 'Count the runs from the Developer\'s sites', 'grants it whole', 'counted with the edit that made them'] },
  { name: 'gate reports give the time used against the box (Scrum Master)', file: 'briefs.md', heading: '6.', words: ['the time used against the story\'s time box'] },
  { name: 'only what interacts is crossed: a product per set', file: 'SKILL.md', heading: 'The gates', words: ['Only what interacts is crossed', 'set\'s letter', 'the product per set', 'about 50 cells'] },
];

for (const { name, file, heading, words } of RULES) {
  test(`${file} ${heading}: ${name}`, () => {
    const text = section(read(file), heading);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "## ${heading}"`);
  });
}

test('the old fixed cap of 15 mutation runs is gone, so no site is left unproved for want of a run', () => {
  const briefs = read('briefs.md').replace(/\s+/g, ' ');
  assert.ok(!/At most 15 test runs/.test(briefs), 'briefs.md still caps mutations at 15 runs');
  assert.ok(!/count against the 15/.test(briefs), 'briefs.md still counts re-runs against the 15');
});

test('the skill description loads the skill for a spike too and points at its spike section, where the spike rules live', () => {
  const text = read('SKILL.md');
  const head = text.split('\n---\n')[0];
  assert.match(head, /For a spike/);
  assert.match(head, /section "A spike"/);
  assert.ok(text.includes('**A spike** never goes through refinement or the gates'), 'the section the description names is in the body');
});

test('the run rule binds only the decision briefs, never the review brief that requires probes', () => {
  const files = section(read('briefs.md'), 'The brief files');
  assert.ok(files.includes('The gate-1 and gate-2 briefs, and a deciding architect\'s'), 'the rule names its briefs');
  assert.ok(files.includes('The build and review briefs keep their own runs and probes'));
  assert.ok(section(read('briefs.md'), '5.').includes('or a probe'), 'brief 5 still asks the Reviewer to probe');
});
