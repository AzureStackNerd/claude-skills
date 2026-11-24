// Guards delivery 0.7.0: panes message each other directly instead of through the product owner, what is the product
// owner's or the stakeholder's still goes to main, and the Scrum Master watches the panes' messages and sets a process
// slip straight with the pane. Measured before the change: a direct message arrives as <hc from="tNN name">, so the
// receiver replies by name; a round trip took about 25 seconds with no relay; a message to a busy pane arrived
// mid-turn and was handled in that turn; the Scrum Master spotted a planted AC change and corrected that pane.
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
  { name: 'panes message each other directly, by name (setup)', file: 'SKILL.md', heading: 'The setup: herdr panes', words: ['Panes message each other directly', '<hc from="tNN name">', 'replies to it the same way', 'starts with its sender\'s name', 'arrives mid-turn'] },
  { name: 'what is the product owner\'s or the stakeholder\'s goes to main (setup)', file: 'SKILL.md', heading: 'The setup: herdr panes', words: ['`TO main:`', 'an AC change', 'READY, AGREED, DONE or BLOCKED'] },
  { name: 'the product owner no longer relays the pair (team)', file: 'SKILL.md', heading: 'The team and who decides', words: ['the panes message each other directly', 'watches the panes\' messages'] },
  { name: 'a pane sends directly and names itself (every agent)', file: 'briefs.md', heading: 'Every agent', words: ['send a message to another pane yourself', 'hc send <pane>', 'FROM <your pane>:', '`TO main:`', 'never decided between two panes'] },
  { name: 'the Scrum Master watches the messages and corrects a process slip (brief 6)', file: 'briefs.md', heading: '6.', words: ['Watch the messages between panes', 'hc read <pane>', 'set it straight with that pane directly', 'Tell `main` in your next report'] },
  { name: 'the Scrum Master sends any drop, skip or change of an AC or a row to main without judging it (brief 6)', file: 'briefs.md', heading: '6.', words: ['drop, skip, change or work around an AC or a scenario row', 'without judging whether it narrows'] },
  { name: 'an AC change made between panes is a red flag the Scrum Master corrects', file: 'SKILL.md', heading: 'Red flags', words: ['in a message to another pane', 'The Scrum Master sets it straight with that pane directly'] },
  { name: 'the common brief carries the direct-message rules, and an answer arrives as a new turn', file: 'briefs.md', heading: 'The brief files', words: ['`hc send` to the other pane', '`FROM <pane>:`', 'an AC change is never decided between panes', '`TO main:` for what is main\'s'] },
  { name: 'a pane ends its turn after sending only when it needs the answer before going on (every agent)', file: 'briefs.md', heading: 'Every agent', words: ['only when you need its answer before you can go on', 'arrives as your next turn', 'needs no answer', 'go on working'] },
  { name: 'the common brief ends a turn only for an answer it needs', file: 'briefs.md', heading: 'The brief files', words: ['end your turn only to wait for an answer you need'] },
  { name: 'a message is sent in single quotes, a long one through a file (every agent)', file: 'briefs.md', heading: 'Every agent', words: ['in single quotes', 'backticks inside double quotes run as a command', 'write it to a file under the scratch path'] },
  { name: 'a message to a busy pane arrives mid-turn (every agent)', file: 'briefs.md', heading: 'Every agent', words: ['arrives mid-turn, at its next step'] },
  { name: 'the Scrum Master saves the lessons only once every pane named has sent them (brief 6)', file: 'briefs.md', heading: '6.', words: ['the panes whose lessons to expect', 'only once every one of them has arrived'] },
  { name: 'the product owner names the panes whose lessons the Scrum Master waits for (step 7)', file: 'SKILL.md', heading: 'The product owner\'s part', words: ['tell `scrummaster` which panes will send lessons'] },
];

for (const { name, file, heading, words } of RULES) {
  test(`${file} ${heading}: ${name}`, () => {
    const text = section(read(file), heading);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "## ${heading}"`);
  });
}

test('no text still tells the product owner to relay every message, or a pane that it cannot reach another pane', () => {
  const skill = read('SKILL.md').replace(/\s+/g, ' ');
  const briefs = read('briefs.md').replace(/\s+/g, ' ');
  assert.ok(!/The product owner relays every message/.test(skill), 'SKILL.md still says the product owner relays every message');
  assert.ok(!/relays the messages between panes/.test(skill), 'SKILL.md still says the product owner relays the messages between panes');
  assert.ok(!/cannot reach another pane/.test(briefs), 'briefs.md still says a pane cannot reach another pane');
  assert.ok(!/relays it whole with `hc send`/.test(briefs), 'briefs.md still says the product owner relays each message');
  assert.ok(!/read only after its run ends/.test(briefs), 'briefs.md still says a message to a busy agent waits for the end of its run');
  assert.ok(!/the message rules below \(TO blocks,/.test(briefs), 'the common brief still lists TO blocks as how panes message each other');
  assert.ok(!/hc send <pane> "<text>"/.test(briefs) && !/hc send <pane> "<text>"/.test(skill), 'a message is still shown in double quotes, where backticks run');
});
