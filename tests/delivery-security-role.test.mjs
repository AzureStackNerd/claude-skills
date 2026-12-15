// Guards the optional security role of delivery 0.13.0 (story #2): a project or a single story turns it on, and with it
// off a story runs exactly as before. With it on, the refinement holds a threat model before the GO (the refinement
// check fails without one), a How line on identity, authorisation, data or secrets carries the role's agreement beside
// the pair's, and the story is done only when the security review approves beside the Reviewer. The role ships in the
// plugin, so its text names no product, cloud or person. One case per acceptance criterion, then one row per branch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SKILL = join(ROOT, 'plugins', 'delivery', 'skills', 'delivering-a-story');
const read = (file) => readFileSync(join(SKILL, file), 'utf8').replace(/\r\n/g, '\n');

/** The `## ` section whose heading starts with `heading`, whitespace runs read as one space (the prose wraps). */
function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}`);
  assert.notEqual(start, -1, `no section "## ${heading}"`);
  const next = text.indexOf('\n## ', start + 4);
  return text.slice(start, next === -1 ? undefined : next).replace(/\s+/g, ' ');
}
const includes = (text, word, where) => assert.ok(text.includes(word), `"${word}" is missing from ${where}`);

const SECURITY_HEADING = '7. Security (optional role)';
const LAUNCH = 'hc run --bg --name security claude --name Security --model opus --effort high';
const START_RULE = 'only when it is on for this story';
const TAG = '(architect, developer and security, <date>)';
const DONE_RULE = 'the story is done only when the Reviewer and the security role both approve';
const FIVE = [['architect', 'Architect'], ['developer', 'Developer'], ['tester', 'TestWriter'], ['reviewer', 'Reviewer'], ['scrummaster', 'ScrumMaster']];
const launchLine = (pane, title) => new RegExp(`^hc run --bg --name ${pane} claude --name ${title} --model \\w+ --effort \\w+$`, 'm');

// A refinement the installed checker passes with the role off: every required section, one point resolved by the
// product owner, no threat model.
const REFINEMENT = [
  '# Refinement: #440 a condition holds at every moment',
  '',
  '## User value',
  '',
  'As a user in a fabrikam repo, I want a contoso-only rule to stay out of my context, so that only the rules that apply here reach me.',
  '',
  'When this is done, a user in a fabrikam repo no longer gets a contoso-only rule in full, at every moment.',
  '',
  '## Delivers value alone',
  '',
  'yes: the loader already reads conditions, so a hand-written condition starts to hold at once.',
  'Waits on: none',
  '',
  '## Acceptance criteria',
  '',
  '| AC | Criterion | Scenarios | Proving test |',
  '| --- | --- | --- | --- |',
  '| AC1 | A conditioned rule loads only where its condition holds | S1, S2 | tests/server.test.ts "every moment honours a condition" |',
  '',
  '## Dimensions',
  '',
  '| Dimension | Values | Rows |',
  '| --- | --- | --- |',
  '| The moment the rule loads at | startup, prompt | S1, S2 |',
  '',
  '## States, moments and places',
  '',
  '| Id | State, moment or place | Operation | Expected | Today | Carrier |',
  '| --- | --- | --- | --- | --- | --- |',
  '| S1 | startup moment at fabrikam | hook_context | contoso rule absent | as today | the place record |',
  '| S2 | prompt moment at fabrikam | hook_context | contoso rule absent | as today | the place record |',
  '',
  '## Conflicts and unclear points',
  '',
  '- [x] Finding 9 limits place reads to three moments. Answer: read the place per call instead, 1.2 ms measured. Serves: "a condition holds at every moment" (product owner, 2026-11-06)',
  '',
  '## Not in this story',
  '',
  'Writing a condition through a tool: slice 7 (#432).',
  '',
  '## Estimate',
  '',
  '**3 points.** Basis: 3 files, 1 contract, 2 rows, about 25 + 150 lines.',
  '',
].join('\n');
const THREAT_MODEL = [
  '## Threat model',
  '',
  'Who reaches what: a signed-in user reaches only the rules of their own repository.',
  'Data at stake: the rule text, which may name a customer.',
  'Where secrets sit: nowhere: the store holds no token, key or password.',
  '',
].join('\n');
/** The refinement with a story line under its title and the threat model after "Delivers value alone", each when given. */
function refinement({ line = null, threat = false } = {}) {
  let text = REFINEMENT;
  if (line !== null) text = text.replace(/^(# Refinement: [^\n]*\n)/, `$1\n${line}\n`);
  if (threat) text = text.replace('\n## Acceptance criteria\n', `\n${THREAT_MODEL}\n## Acceptance criteria\n`);
  return text;
}

/** Runs the repository's refinement check, the command gate 1 runs, in a scratch repository with this project file (null: none). */
function checkInRepository(project, text) {
  const dir = mkdtempSync(join(tmpdir(), 'security-role-'));
  if (project !== null) {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'delivery.md'), `# Project\n\n\`\`\`json\n${JSON.stringify(project, null, 2)}\n\`\`\`\n`);
  }
  const file = join(dir, 'refinement.md');
  writeFileSync(file, text);
  return spawnSync(process.execPath, [join(SKILL, 'check-refinement.mjs'), file], { cwd: dir, encoding: 'utf8' });
}

// --- One case per acceptance criterion ---

test('AC1 the role off or absent leaves a story as today', () => {
  for (const project of [null, {}, { securityRole: false }]) {
    const run = checkInRepository(project, refinement());
    assert.equal(run.status, 0, `${JSON.stringify(project)}: ${run.stdout}`);
    assert.match(run.stdout, /^PASS: /);
  }
  const off = checkInRepository({ securityRole: true }, refinement({ line: 'Security role: off' }));
  assert.equal(off.status, 0, `the story's off wins over the project's on: ${off.stdout}`);
  const setup = section(read('SKILL.md'), 'The setup');
  includes(setup, START_RULE, 'SKILL.md "## The setup" (the starting rule)');
  for (const [pane, title] of FIVE) assert.match(read('SKILL.md'), launchLine(pane, title), `the launch line of ${pane} is gone`);
});

test('AC2 gate 1 does not pass a role-on story without its threat model', () => {
  const projectOn = checkInRepository({ securityRole: true }, refinement());
  assert.equal(projectOn.status, 1, projectOn.stdout);
  assert.match(projectOn.stdout, /Threat model/);
  const storyOn = checkInRepository({}, refinement({ line: 'Security role: on' }));
  assert.equal(storyOn.status, 1, storyOn.stdout);
  assert.match(storyOn.stdout, /Threat model/);
  const given = checkInRepository({ securityRole: true }, refinement({ threat: true }));
  assert.equal(given.status, 0, given.stdout);
  const template = read('refinement-template.md');
  for (const word of ['## Threat model', 'Who reaches what:', 'Data at stake:', 'Where secrets sit:', 'Touches none:']) includes(template, word, 'refinement-template.md');
});

test('AC3 a security choice needs the role\'s agreement beside the pair\'s', () => {
  const security = section(read('briefs.md'), SECURITY_HEADING);
  includes(security, TAG, `briefs.md "## ${SECURITY_HEADING}"`);
  includes(section(read('briefs.md'), '6.'), 'architect, developer and security', 'briefs.md "## 6." (the Scrum Master checks the third signer)');
  includes(security, 'stakeholder', `briefs.md "## ${SECURITY_HEADING}" (a disagreement goes to the stakeholder)`);
  includes(security, 'deciding architect', `briefs.md "## ${SECURITY_HEADING}" (in autonomous mode to the deciding architect)`);
});

test('AC4 a role-on story is not done until the security review approves', () => {
  includes(section(read('briefs.md'), '6.'), DONE_RULE, 'briefs.md "## 6."');
  const security = section(read('briefs.md'), SECURITY_HEADING);
  for (const word of ['APPROVE', 'CHANGES']) includes(security, word, `briefs.md "## ${SECURITY_HEADING}"`);
  assert.match(section(read('SKILL.md'), 'The gates'), /security/i, 'SKILL.md "## The gates" names no security verdict');
});

test('AC5 the role ships in the plugin and names no product, cloud or person', () => {
  const skill = read('SKILL.md');
  assert.ok(skill.split('\n').includes(LAUNCH), `SKILL.md lacks the launch line "${LAUNCH}"`);
  const security = section(read('briefs.md'), SECURITY_HEADING);
  const vendor = /\b(?:azure|aws|amazon|gcp|google|microsoft|entra|defender|okta|key ?vault)\b/i;
  assert.doesNotMatch(security, vendor, `briefs.md "## ${SECURITY_HEADING}" names a product or cloud`);
  for (const line of skill.split('\n').filter((l) => /security/i.test(l))) assert.doesNotMatch(line, vendor, `SKILL.md: ${line}`);
  for (const file of ['SKILL.md', 'briefs.md', 'project-file-template.md', 'refinement-template.md']) {
    assert.doesNotMatch(read(file), /\.claude[\\/]agents|azure-security/i, `${file} leans on a user-level agent`);
  }
  includes(read('project-file-template.md'), '"securityRole"', 'project-file-template.md');
});

// --- One row per branch ---

test('S3 SKILL.md: the security launch line stands in its own block, apart from the five', () => {
  const skill = read('SKILL.md');
  const blocks = [...skill.matchAll(/^```shell\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  const own = blocks.find((b) => b.includes(LAUNCH));
  assert.ok(own, 'no shell block holds the security launch line');
  for (const [pane, title] of FIVE) assert.doesNotMatch(own, launchLine(pane, title), `the security block also starts ${pane}`);
});

test('S29 project-file-template.md: "securityRole" is read from delivery 0.13.0 on', () => {
  const template = read('project-file-template.md');
  includes(template, '"securityRole"', 'project-file-template.md');
  includes(template, '0.13.0', 'project-file-template.md');
});

test('S27 SKILL.md "The team and who decides": the security role is in the team', () => {
  assert.match(section(read('SKILL.md'), 'The team and who decides'), /security/i);
});

test('S28 SKILL.md "Red flags": three rows name the security role', () => {
  const rows = read('SKILL.md').split('\n## Red flags')[1].split('\n## ')[0].split('\n').filter((l) => l.startsWith('|') && /security/i.test(l));
  assert.ok(rows.length >= 3, `expected at least 3 red-flag rows naming security, found ${rows.length}`);
});

test('S30 S31 S32 SKILL.md "Size decides the runs": bug and small fix name the security role, a spike does not', () => {
  const rows = read('SKILL.md').split('\n## Size decides the runs')[1].split('\n## ')[0].split('\n');
  const row = (name) => rows.filter((l) => new RegExp(`^\\|\\s*\\**${name}`, 'i').test(l)).join(' ');
  assert.match(row('Bug'), /security/i, 'the bug row names no security role');
  assert.match(row('Small fix'), /security/i, 'the small-fix row names no security role');
  assert.notEqual(row('Spike'), '', 'the size table has no spike row');
  assert.doesNotMatch(row('Spike'), /security/i, 'the spike row names the security role');
});

test('S23 SKILL.md "The product owner\'s part": the security pane is briefed and sends its lessons when on', () => {
  assert.match(section(read('SKILL.md'), 'The product owner\'s part'), /security/i);
});

test('S34 briefs.md: the security role has one brief section with gates 1, 2 and 4, and a row in the brief table', () => {
  const briefs = read('briefs.md');
  assert.equal(briefs.split(`\n## ${SECURITY_HEADING}`).length, 2, `expected exactly one "## ${SECURITY_HEADING}"`);
  const security = section(briefs, SECURITY_HEADING);
  for (const gate of ['gate 1', 'gate 2', 'gate 4']) assert.match(security, new RegExp(gate, 'i'), `"## ${SECURITY_HEADING}" has no ${gate} part`);
  includes(security, 'STRIDE', `briefs.md "## ${SECURITY_HEADING}" (the threat model's prompts)`);
  assert.match(section(briefs, 'The brief files'), /security/i, 'the brief table has no security row');
});

test('the release: plugin.json says 0.14.1 and the README names the role and its 0.13.0 upgrade', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, 'plugins', 'delivery', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.version, '0.14.1');
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /security/i);
  includes(readme, '0.13.0', 'README.md');
});

// --- One row per text site the build changed, so each goes red when that site alone is reverted ---

const skillSection = (heading) => section(read('SKILL.md'), heading);
const rowsOf = (text, start) => text.split('\n').filter((l) => l.startsWith(start));

test('S27 SKILL.md team: the security role has its own team bullet', () => {
  const team = read('SKILL.md').split('\n## The team and who decides')[1].split('\n## ')[0];
  assert.ok(team.split('\n').some((l) => /^- \*\*Security\b/.test(l)), 'no "- **Security" bullet in "The team and who decides"');
});

test('S27 SKILL.md RASCI: a Sec column, its rows, and never A on a what', () => {
  const team = read('SKILL.md').split('\n## The team and who decides')[1].split('\n## ')[0];
  const header = rowsOf(team, '| Activity')[0] ?? '';
  const cells = header.split('|').map((c) => c.trim());
  const sec = cells.indexOf('Sec');
  assert.notEqual(sec, -1, `no Sec column: ${header}`);
  const cell = (activity) => (rowsOf(team, `| ${activity} |`)[0] ?? '').split('|').map((c) => c.trim())[sec];
  for (const activity of ['Threat model', 'A security choice (how)', 'Security review']) assert.match(cell(activity) ?? '', /R/, `${activity}: the Sec cell is not R`);
  for (const activity of ['User story, value, ACs', 'Change to an AC', 'Open points: what']) assert.doesNotMatch(cell(activity) ?? 'missing', /A|missing/, `${activity}: the security role decides a what`);
});

test('S3 SKILL.md "The setup": the pane list names `security` when the role is on', () => {
  includes(skillSection('The setup').split('```shell')[0], '`security`', 'SKILL.md "## The setup" before the launch block');
});

test('S31 SKILL.md "The setup": a small fix that touches these brings the security pane for gates 2 and 4', () => {
  includes(skillSection('The setup'), 'security pane for gates 2 and 4', 'SKILL.md "## The setup" (the small-fix sentence)');
});

test('AC2 S6 SKILL.md gates table: gate 1 names the threat model', () => {
  assert.match(rowsOf(read('SKILL.md'), '| 1. ')[0] ?? '', /threat model/i);
});

test('AC3 S14 SKILL.md gates table: gate 2 passes only with the security role\'s AGREED when it is on', () => {
  assert.match(rowsOf(read('SKILL.md'), '| 2. ')[0] ?? '', /security role is on, it says AGREED|security[^|]*AGREED/i);
});

test('AC4 SKILL.md gates table: gate 4 passes only with the security review\'s APPROVE when it is on', () => {
  assert.match(rowsOf(read('SKILL.md'), '| 4. ')[0] ?? '', /security[^|]*APPROVE/i);
});

test('S4 SKILL.md "The product owner\'s part": the story\'s word is read before any pane starts, never inferred', () => {
  const part = skillSection('The product owner\'s part');
  includes(part, 'Security role: on', 'SKILL.md "## The product owner\'s part"');
  assert.match(part, /never infer/i, 'the product owner may infer the word from what the story touches');
});

test('S34 SKILL.md "The product owner\'s part": the security pane gets brief 7 at gates 1, 2 and 4', () => {
  const part = skillSection('The product owner\'s part');
  for (const gate of ['gate-1', 'gate-2', 'gate-4']) includes(part, `${gate} part of brief 7`, 'SKILL.md "## The product owner\'s part"');
});

test('S23 SKILL.md "The product owner\'s part": the security pane is among the panes that send their lessons', () => {
  assert.match(skillSection('The product owner\'s part'), /security[^.]*lessons/i);
});

test('S14 SKILL.md "Cost": the Scrum Master reads the How lines\' signers when the role is on', () => {
  assert.match(skillSection('Cost'), /How lines'? signers/);
});

test('S34 briefs.md brief table: a row for brief 7', () => {
  assert.ok(read('briefs.md').split('\n').some((l) => /^\| 7 \|.*security/i.test(l)), 'no "| 7 |" row naming security in the brief table');
});

test('S4 briefs.md "The brief files": the common brief carries the story\'s Security role line', () => {
  includes(section(read('briefs.md'), 'The brief files'), 'Security role: on', 'briefs.md "## The brief files"');
});

test('S4 refinement-template.md: the story\'s word goes under the title, and the threat model is optional', () => {
  const head = read('refinement-template.md').split('\n## ')[0];
  includes(head, 'Security role: on', 'the refinement template\'s head comment');
  includes(head, '"Threat model"', 'the refinement template\'s head comment (the optional sections)');
});

test('AC5 README.md: the plugin table names the role, the upgrade note says how to turn it on, and six panes are guarded', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.split('\n').some((l) => l.startsWith('| `delivery` |') && /security/i.test(l)), 'the plugin table row does not name the security role');
  includes(readme, 'Upgrading to delivery 0.13.0', 'README.md');
  includes(readme, 'six panes', 'README.md (the launch-command guard)');
});

test('S4 S5 SKILL.md "The setup": the story\'s word wins, else the project file\'s key, else off', () => {
  const setup = skillSection('The setup');
  includes(setup, 'the story\'s word wins', 'SKILL.md "## The setup" (the precedence)');
  includes(setup, '"securityRole": true', 'SKILL.md "## The setup" (the project file\'s key)');
  assert.match(setup, /Else it is off/i, 'SKILL.md "## The setup" has no default off');
});

// Fix round 1, F2: every text the How writer reads at gates 2 and 3 names the third signer when the role is on.
const THIRD = 'architect, developer and security';

test('F2 refinement-template.md: the How comment names the third signer', () => {
  includes(read('refinement-template.md').split('\n## How')[1] ?? '', THIRD, 'refinement-template.md "## How"');
});

test('F2 SKILL.md gates table: the gate-2 artifact names the third signer', () => {
  const cells = (rowsOf(read('SKILL.md'), '| 2. ')[0] ?? '').split('|').map((c) => c.trim());
  includes(cells[3] ?? '', THIRD, 'SKILL.md gates table, gate 2, its artifact cell');
});

for (const brief of ['2a.', '2b.', '4a.']) {
  test(`F2 briefs.md ${brief}: the brief names the third signer`, () => {
    includes(section(read('briefs.md'), brief), THIRD, `briefs.md "## ${brief}"`);
  });
}

// Fix round 1, F3: the team list's twins name the role.
test('F3 SKILL.md description: the team list names the security role', () => {
  const description = /^description: (.*)$/m.exec(read('SKILL.md'))?.[1] ?? '';
  assert.match(description, /security/i, 'the skill description does not name the security role');
});

test('F3 plugin.json description: the team list names the security role', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, 'plugins', 'delivery', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.match(plugin.description, /security/i, 'plugin.json description does not name the security role');
});

test('F3 briefs.md "Every agent": a pane may message `security` when the role is on', () => {
  includes(section(read('briefs.md'), 'Every agent'), '`security`', 'briefs.md "## Every agent" (the pane names)');
});
