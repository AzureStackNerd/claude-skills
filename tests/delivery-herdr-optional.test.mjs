// Guards delivery 0.14.0 (story #3): herdr is optional. With hc found and this session in a herdr terminal the team runs
// in herdr panes as before; otherwise it runs inside this session on Claude Code's own subagents, with the same roles,
// gates and checks. team-mode.mjs decides which way and says why, from what it finds on the machine; the skill text
// carries the in-session counterpart of each pane rule. Each row below is derived from the refinement's scenario rows and
// the How lines' key phrases, not from what the code prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SKILL = join(ROOT, 'plugins', 'delivery', 'skills', 'delivering-a-story');
const SCRIPT = join(SKILL, 'team-mode.mjs');
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const skillText = () => read(join(SKILL, 'SKILL.md'));
const briefsText = () => read(join(SKILL, 'briefs.md'));
const flat = (text) => text.replace(/\s+/g, ' ');
const EXE = process.platform === 'win32' ? 'hc.exe' : 'hc';
const WORK = mkdtempSync(join(tmpdir(), 'herdr-optional-'));
const emptyDir = () => mkdtempSync(join(WORK, 'empty-'));

/** The section whose heading line starts with `marker` (`## X` or `### X`), up to the next heading of the same or a
 * higher level, whitespace runs read as one space. */
function section(text, marker) {
  const level = marker.match(/^#+/)[0];
  const start = text.indexOf(`\n${marker}`);
  assert.notEqual(start, -1, `no section "${marker}"`);
  const rest = text.slice(start + 1 + marker.length);
  const next = rest.search(new RegExp(`\\n#{1,${level.length}} `));
  return flat(next === -1 ? rest : rest.slice(0, next));
}

/** A folder holding an empty file named as hc: findHc only asks whether the file exists. */
function hcDir() {
  const dir = mkdtempSync(join(WORK, 'hc-'));
  writeFileSync(join(dir, EXE), '');
  return dir;
}

/** process.env without the herdr and agent-team variables, with `set` on top; PATH and LOCALAPPDATA default to empty
 * folders, and a key set to undefined is removed (case-insensitively, as Windows reads them). */
function envWith(set) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!/^(HC_|TEAM_WAIT_|CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS$)/i.test(k)) env[k] = v;
  }
  const all = { PATH: emptyDir(), LOCALAPPDATA: emptyDir(), ...set };
  for (const [k, v] of Object.entries(all)) {
    for (const key of Object.keys(env)) if (key.toLowerCase() === k.toLowerCase()) delete env[key];
    if (v !== undefined) env[k] = v;
  }
  return env;
}

/** Runs team-mode.mjs with no arguments in a fake environment. */
function mode(set) {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', timeout: 60000, env: envWith(set) });
  const out = r.stdout ?? '';
  const lines = out.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  return { status: r.status, stdout: out, stderr: r.stderr ?? '', lines, all: `stdout:\n${out}\nstderr:\n${r.stderr}` };
}

/** Exactly two lines on stdout, nothing on stderr, exit 0: the How line's contract for every case. */
function expectMode(r, line1, line2) {
  assert.deepEqual(r.lines, [line1, line2], r.all);
  assert.equal(r.stderr, '', `stderr is not empty: ${r.stderr}`);
  assert.equal(r.status, 0, `exit ${r.status}\n${r.all}`);
}

const NOT_IN_TERMINAL = (path) => `hc found at ${path}, but this session is not in a herdr terminal (HC_TERMINAL_ID is not set)`;
const IN_TERMINAL = (path, id) => `hc found at ${path} and this session runs in herdr terminal ${id}`;

// ---- AC1, S1-S3, S41: team-mode.mjs says the mode and why, from what it finds ----

test('AC1 S1 the start says the mode and why: hc on PATH and HC_TERMINAL_ID set gives panes', () => {
  const dir = hcDir();
  expectMode(mode({ PATH: dir, HC_TERMINAL_ID: 't42' }), 'panes', IN_TERMINAL(join(dir, EXE), 't42'));
});

test('AC1 S2 the start says the mode and why: hc on PATH, HC_TERMINAL_ID not set gives session', () => {
  const dir = hcDir();
  expectMode(mode({ PATH: dir, HC_TERMINAL_ID: undefined }), 'session', NOT_IN_TERMINAL(join(dir, EXE)));
});

test('AC1 S2 an empty HC_TERMINAL_ID counts as not set', () => {
  const dir = hcDir();
  expectMode(mode({ PATH: dir, HC_TERMINAL_ID: '' }), 'session', NOT_IN_TERMINAL(join(dir, EXE)));
});

test('AC1 S3 the start says the mode and why: no hc anywhere gives session and each place looked', () => {
  const local = emptyDir();
  const places = ['TEAM_WAIT_HC (not set)', `${EXE} on PATH`, join(local, 'Programs', 'herdr-core', 'hc.exe')];
  expectMode(mode({ LOCALAPPDATA: local, HC_TERMINAL_ID: undefined }), 'session', `hc not found; looked in: ${places.join('; ')}`);
});

test('AC1 S3 hc is looked for first: HC_TERMINAL_ID set with no hc gives session and hc not found', () => {
  const local = emptyDir();
  const places = ['TEAM_WAIT_HC (not set)', `${EXE} on PATH`, join(local, 'Programs', 'herdr-core', 'hc.exe')];
  expectMode(mode({ LOCALAPPDATA: local, HC_TERMINAL_ID: 't42' }), 'session', `hc not found; looked in: ${places.join('; ')}`);
});

test('AC1 S3 LOCALAPPDATA not set is named as such among the places', () => {
  const places = ['TEAM_WAIT_HC (not set)', `${EXE} on PATH`, '%LOCALAPPDATA%/Programs/herdr-core/hc.exe (LOCALAPPDATA is not set)'];
  expectMode(mode({ LOCALAPPDATA: undefined, HC_TERMINAL_ID: undefined }), 'session', `hc not found; looked in: ${places.join('; ')}`);
});

test('AC1 S1 hc found through TEAM_WAIT_HC gives panes with that path', () => {
  const file = join(hcDir(), EXE);
  expectMode(mode({ TEAM_WAIT_HC: file, HC_TERMINAL_ID: 't7' }), 'panes', IN_TERMINAL(file, 't7'));
});

test('AC1 S3 a TEAM_WAIT_HC naming no file is named among the places', () => {
  const local = emptyDir();
  const missing = join(local, 'no-such-hc');
  const places = [`TEAM_WAIT_HC=${missing}`, `${EXE} on PATH`, join(local, 'Programs', 'herdr-core', 'hc.exe')];
  expectMode(mode({ TEAM_WAIT_HC: missing, LOCALAPPDATA: local, HC_TERMINAL_ID: 't7' }), 'session', `hc not found; looked in: ${places.join('; ')}`);
});

test('AC1 S1 hc found at the herdr install path under LOCALAPPDATA gives panes', () => {
  const local = emptyDir();
  const dir = join(local, 'Programs', 'herdr-core');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'hc.exe'), '');
  expectMode(mode({ LOCALAPPDATA: local, HC_TERMINAL_ID: 't9' }), 'panes', IN_TERMINAL(join(dir, 'hc.exe'), 't9'));
});

test('AC1 agent teams on or off changes nothing in the mode lines (no agent-teams line)', () => {
  const dir = hcDir();
  for (const teams of ['1', '0', '', 'true', undefined]) {
    expectMode(mode({ PATH: dir, HC_TERMINAL_ID: undefined, CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: teams }), 'session', NOT_IN_TERMINAL(join(dir, EXE)));
  }
});

test('AC1 the start says the mode and why: SKILL.md runs the check before any role starts', () => {
  const text = section(skillText(), '### Which way the team runs');
  for (const word of ['node "${CLAUDE_SKILL_DIR}/team-mode.mjs"', 'Before any role starts, tell the user which way the team runs and why']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Which way the team runs"`);
  }
});

// ---- AC2, S4, S46: inside a herdr terminal nothing changes ----

test('AC2 inside a herdr terminal nothing changes: the setup keeps its heading prefix and its panes section', () => {
  const text = skillText();
  assert.ok(text.includes('\n## The setup: herdr panes, or this session\n'), 'no "## The setup: herdr panes, or this session" heading');
  const setup = text.slice(text.indexOf('\n## The setup: herdr panes'));
  const end = setup.indexOf('\n## ', 4);
  const body = end === -1 ? setup : setup.slice(0, end);
  for (const sub of ['### Which way the team runs', '### Starting the panes', '### Inside this session']) {
    assert.ok(body.includes(`\n${sub}\n`), `"${sub}" is not under "## The setup: herdr panes, or this session"`);
  }
});

test('AC2 S46 the description names both ways, so nothing limits the skill to herdr panes', () => {
  const description = skillText().match(/^description: (.*)$/m)[1];
  assert.ok(description.includes('herdr panes'), 'the description no longer names herdr panes');
  assert.ok(description.includes('inside this session'), 'the description does not name the team inside this session');
  assert.ok(description.includes('security role'), 'the description no longer names the security role');
});

test('AC2 no text still says the team never runs as subagents in the main session', () => {
  assert.ok(!flat(skillText()).includes('never as Agent-tool teammates in the main session'),
    'SKILL.md still says the team runs only in herdr panes');
});

// ---- AC3, S5, S43, S44, S48: the same roles, gates and checks inside this session ----

test('AC3 the same roles, gates and checks inside this session: each role starts with the Agent tool, without a name', () => {
  const text = section(skillText(), '### Inside this session');
  for (const word of ['with the Agent tool, without a `name`', '`description` starts with the role']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Inside this session"`);
  }
});

test('AC3 S48 the security role runs as a pane or as a role inside this session', () => {
  assert.ok(flat(briefsText()).includes('You are the pane or role `security`'), 'brief 7 still speaks only to the pane `security`');
});

// ---- AC4, S5, S8, S9: the pair messages each other directly inside this session ----

test('AC4 the pair messages each other directly inside this session: addresses in team.md, re-read before each send', () => {
  const text = section(skillText(), '### Inside this session');
  assert.ok(text.includes('`team.md` before every SendMessage'), '"`team.md` before every SendMessage" is missing from SKILL.md "### Inside this session"');
});

test('AC4 one reply rule inside this session: the final report goes to whoever started or resumed the run', () => {
  const phrase = 'Your final report goes to whoever started or resumed this run';
  assert.ok(section(briefsText(), '## Every agent').includes(phrase), `"${phrase}" is missing from briefs.md "## Every agent"`);
  assert.ok(section(skillText(), '### Inside this session').includes(phrase), `"${phrase}" is missing from SKILL.md "### Inside this session"`);
});

// ---- AC5, S6: the product owner waits on the roles inside this session ----

test('AC5 the product owner waits on the roles inside this session: names those working, ends its turn, wakes on a report', () => {
  const text = flat(skillText());
  for (const word of ['name the roles still working and end your turn', 'and each message a role sends you, starts your next turn']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md`);
  }
});

// ---- AC6, S7: the Scrum Master watches the roles inside this session ----

test('AC6 the Scrum Master watches the roles inside this session: each role logs its messages to a file it reads', () => {
  const text = flat(briefsText());
  for (const word of ['`messages/<role>.md`', 'never send the Scrum Master a copy by message']) {
    assert.ok(text.includes(word), `"${word}" is missing from briefs.md`);
  }
});

// ---- AC7, S12, S16, S52: a failed role is replaced inside this session ----

test('AC7 a failed role is replaced inside this session: TaskStop only a run still going, never message the old role', () => {
  // 0.14.1: a live run (2026-12-15) saw every TaskStop on an ended run answer "No task found".
  const text = section(skillText(), '### Inside this session');
  for (const word of ['TaskStop it if its run is still going', '"No task found" or "not running"', 'Never message the old role again']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Inside this session"`);
  }
});

test('AC7 S16 S52 roles survive a compaction and team.md is re-read; after a restart they did not survive', () => {
  // 0.14.1: a live run (2026-12-15) resumed a role after /compact; the old bullet read as if a compaction ended them.
  const text = section(skillText(), '### Inside this session');
  for (const word of [
    'After a compaction of your own session**: the roles survive it, so start no fresh ones',
    're-read `team.md` and the gate files',
    'Seen with every role idle at the compaction; a role whose run went on across one is not checked',
    'After a restart of your own session**: a `team.md` left from an earlier session means those roles did not survive',
  ]) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Inside this session"`);
  }
});

// ---- AC8, S14, S18: the retrospective and the close inside this session ----

test('AC8 the retrospective and the close inside this session: every role stopped and team.md emptied', () => {
  // Read in "### Inside this session", not the whole file: step 7 repeats "empty `team.md`", so a whole-file search
  // would stay green with the close and time-box rule (S14) gone from the setup.
  const text = section(skillText(), '### Inside this session');
  for (const word of ['empty `team.md`', 'time box']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Inside this session"`);
  }
});

// ---- AC10, S40-S42: the user's word on the mode ----

test('AC10 the user\'s word on the mode: inside this session on their word; panes where they cannot run wait for a choice', () => {
  const text = section(skillText(), '### Which way the team runs');
  for (const word of ['on your word', 'no role starts until the user chooses']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md "### Which way the team runs"`);
  }
});

// ---- AC11, S24-S29, S53: what the user is told inside this session ----

test('AC11 what the user is told inside this session: how to watch a role and which settings cannot be kept', () => {
  const text = flat(skillText());
  for (const word of ['`/tasks`', 'runs on this session\'s settings, not its own']) {
    assert.ok(text.includes(word), `"${word}" is missing from SKILL.md`);
  }
});

// ---- AC12, S45: the front page names herdr as optional ----

test('AC12 the front page names herdr as optional, with an upgrade note for delivery 0.14.0', () => {
  const readme = flat(read(join(ROOT, 'README.md')));
  assert.ok(readme.includes('herdr is optional'), '"herdr is optional" is missing from README.md');
  assert.ok(readme.includes('Upgrading to delivery 0.14.0'), 'README.md has no "Upgrading to delivery 0.14.0" note');
});

test('AC12 delivery ships as 0.14.1', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, 'plugins', 'delivery', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.version, '0.14.1');
});

test('the README upgrade note for 0.14.1 keeps the roles across a compaction only as far as was seen', () => {
  const notes = section(read(join(ROOT, 'README.md')), '## Upgrading delivery');
  assert.ok(notes.includes('carry on after you compact the session (seen with every role idle at the compaction)'),
    'README.md "## Upgrading delivery" has no scoped 0.14.1 compaction line');
});

test('delivery 0.14.1 has its CHANGELOG entry on the compaction and TaskStop wording', () => {
  const changelog = read(join(ROOT, 'CHANGELOG.md'));
  assert.match(changelog, /\n## delivery 0\.14\.1\b/, 'CHANGELOG.md has no "## delivery 0.14.1" entry');
  const entry = section(changelog, '## delivery 0.14.1');
  for (const word of ['survive', 'TaskStop only when its run is still going']) {
    assert.ok(entry.includes(word), `"${word}" is missing from CHANGELOG.md "## delivery 0.14.1"`);
  }
});

test('AC12 delivery 0.14.0 has its CHANGELOG entry', () => {
  const changelog = read(join(ROOT, 'CHANGELOG.md'));
  assert.match(changelog, /\n## delivery 0\.14\.0\b/, 'CHANGELOG.md has no "## delivery 0.14.0" entry');
});

// ---- Per-site rows after the build (area 1): each changed or new part of SKILL.md and briefs.md carries the in-session
// counterpart of a pane rule; a row per part keeps a later edit from dropping one silently. ----

const SITE_RULES = [
  { name: 'S3 the checker path is written into a role\'s brief inside this session too', file: 'SKILL.md', marker: '## The project file and the backlog adapter', words: ['a pane or a role inside this session has no other way to find it'] },
  { name: 'AC4 the team table says the roles inside this session message each other directly too', file: 'SKILL.md', marker: '## The team and who decides', words: ['inside this session, the roles do the same'] },
  { name: 'S48 the security role is a sixth role inside this session', file: 'SKILL.md', marker: '## The team and who decides', words: ['a sixth role inside this session'] },
  { name: 'AC6 the Scrum Master reads each role\'s message log inside this session (team)', file: 'SKILL.md', marker: '## The team and who decides', words: ['inside this session it reads each role\'s message log'] },
  { name: 'S3 panes need herdr and a herdr terminal; inside this session only Claude Code and Node.js', file: 'SKILL.md', marker: '## The setup: herdr panes, or this session', words: ['**Prerequisites for panes:**', 'Inside this session the team needs nothing beyond Claude Code and Node.js'] },
  { name: 'S2 S3 a session start tells the user a herdr terminal gives each role a pane', file: 'SKILL.md', marker: '### Which way the team runs', words: ['gives each role a pane of its own'] },
  { name: 'S19 a spike runs as always and says nothing about herdr', file: 'SKILL.md', marker: '### Which way the team runs', words: ['A spike runs as it always does', 'nothing is said about herdr'] },
  { name: 'AC3 "pane" elsewhere in the skill means a role inside this session too', file: 'SKILL.md', marker: '### Inside this session', words: ['"pane" means a role inside this session too'] },
  { name: 'AC6 each role logs what it sends to messages/<role>.md, a file and never a message (setup)', file: 'SKILL.md', marker: '### Inside this session', words: ['`messages/<role>.md`', 'The copy is a file, never a message'] },
  { name: 'AC3 one session per story holds for the roles inside this session too', file: 'SKILL.md', marker: '## The setup: herdr panes, or this session', words: ['That holds for the panes and the roles inside this session'] },
  { name: 'AC8 S18 step 7 sends the lessons to the Scrum Master\'s team.md address and closes inside this session', file: 'SKILL.md', marker: '## The product owner\'s part', words: ['the lessons go to the Scrum Master\'s address in `team.md`', 'TaskStop every role still running and empty `team.md`'] },
  { name: 'AC3 the cost line counts what the receiving role reads inside this session', file: 'SKILL.md', marker: '## Cost: what a story reads and where it goes', words: ['inside this session, what the receiving role reads'] },
  { name: 'AC4 the common brief gives the in-session rules and the team.md path', file: 'briefs.md', marker: '## The brief files', words: ['the rules of "Inside this session" below instead of `hc send`', 'with the path of the story\'s `team.md`'] },
  { name: 'AC4 a role sends by SendMessage to the team.md address, re-read before each send (every agent)', file: 'briefs.md', marker: '## Every agent', words: ['re-read `team.md` before every SendMessage', '`FROM <your role>:`'] },
  { name: 'AC7 a failed role is stopped, its team.md line rewritten, and never messaged again (every agent)', file: 'briefs.md', marker: '## Every agent', words: ['a failed role is stopped with TaskStop if its run is still going', 'its line in `team.md` is rewritten for its replacement', 'nobody messages it again'] },
  { name: 'AC6 brief 6 reads every messages/*.md inside this session and answers by SendMessage', file: 'briefs.md', marker: '## 6.', words: ['read every `messages/*.md`', 'answer no logged line', 'your gate status to `main` by SendMessage'] },
];

for (const { name, file, marker, words } of SITE_RULES) {
  test(`${file} ${marker}: ${name}`, () => {
    const text = section(read(join(SKILL, file)), marker);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "${marker}"`);
  });
}

test('AC1 importing team-mode.mjs prints nothing: the two lines come only when it is run', () => {
  const url = new URL(`file:///${SCRIPT.replace(/[\\]/g, '/')}`).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(url)}); if (typeof m.teamMode !== 'function') process.exit(3);`],
    { encoding: 'utf8', timeout: 60000, env: envWith({ HC_TERMINAL_ID: undefined }) });
  assert.equal(r.stdout, '', `importing printed:\n${r.stdout}`);
  assert.equal(r.status, 0, `exit ${r.status}\n${r.stderr}`);
});

test('AC1 run by a path whose drive letter case differs (Windows), team-mode.mjs still prints its two lines', { skip: process.platform !== 'win32' }, () => {
  const lower = SCRIPT.replace(/^[A-Z]:/, (d) => d.toLowerCase());
  const upper = SCRIPT.replace(/^[a-z]:/, (d) => d.toUpperCase());
  for (const script of [lower, upper]) {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 60000, env: envWith({ HC_TERMINAL_ID: undefined }) });
    assert.equal((r.stdout ?? '').split(/\r?\n/)[0], 'session', `run as ${script}:\n${r.stdout}\n${r.stderr}`);
  }
});

test('AC1 run through a linked folder (a junction or symlink to the skill folder), team-mode.mjs still prints its two lines', async () => {
  // Node resolves the main module's real path for import.meta.url but keeps the typed path in process.argv[1], so a
  // guard comparing the two prints nothing when the skill folder is reached through a link (seen: exit 0, no output).
  const { symlinkSync } = await import('node:fs');
  const link = join(mkdtempSync(join(WORK, 'link-')), 'skill');
  symlinkSync(SKILL, link, process.platform === 'win32' ? 'junction' : 'dir');
  const r = spawnSync(process.execPath, [join(link, 'team-mode.mjs')], { encoding: 'utf8', timeout: 60000, env: envWith({ HC_TERMINAL_ID: undefined }) });
  assert.equal((r.stdout ?? '').split(/\r?\n/)[0], 'session', `run through ${link}:\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  assert.equal(r.status, 0);
});

// ---- Per-site rows after the build (area 3): the front page, the release notes and the plugin description ----

const README_RULES = [
  { name: 'S45 the plugin table names subagents inside your session for delivery and docs', marker: '## The plugins', words: ['as subagents inside your own session', 'A team of subagents inside your session'] },
  { name: 'S45 the prerequisites say herdr is optional', marker: '## Prerequisites', words: ['herdr is optional', '`team-mode.mjs`'] },
  { name: 'AC1 S45 the delivery section says Claude tells which way the team runs and why', marker: '### `delivery`', words: ['tells you which way the team runs and why', 'you can ask for that even where panes could run'] },
  { name: 'S45 the delivery section says what each way gives and loses', marker: '### `delivery`', words: ['herdr is optional. Panes give you every role side by side', 'a role runs on your session\'s settings rather than a settings file of its own'] },
  { name: 'AC5 the delivery section says the product owner ends its turn inside your session', marker: '### `delivery`', words: ['Inside your session it ends its turn instead', 'each role\'s report wakes it'] },
  { name: 'AC12 the upgrade note for delivery 0.14.0 sits under Upgrading delivery', marker: '## Upgrading delivery', words: ['**Upgrading to delivery 0.14.0:** herdr is optional'] },
];

for (const { name, marker, words } of README_RULES) {
  test(`README.md ${marker}: ${name}`, () => {
    const text = section(read(join(ROOT, 'README.md')), marker);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from README.md "${marker}"`);
  });
}

test('AC12 S46 the delivery plugin description names both ways and the security role', () => {
  const plugin = JSON.parse(readFileSync(join(ROOT, 'plugins', 'delivery', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.ok(plugin.description.includes('subagents inside the session'), `the plugin description does not name the team inside the session: ${plugin.description}`);
  assert.ok(plugin.description.includes('herdr panes'), 'the plugin description no longer names herdr panes');
  assert.ok(plugin.description.includes('security role'), 'the plugin description no longer names the security role');
});

test('AC1 importing team-mode.mjs with a script argument that names no file prints nothing and does not throw', () => {
  const url = new URL(`file:///${SCRIPT.replace(/[\\]/g, '/')}`).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(url)});`, join(WORK, 'no-such-script.mjs')],
    { encoding: 'utf8', timeout: 60000, env: envWith({ HC_TERMINAL_ID: undefined }) });
  assert.equal(r.status, 0, `exit ${r.status}\n${r.stderr}`);
  assert.equal(r.stdout, '', `importing printed:\n${r.stdout}`);
});

// ---- Fix round 1 ----

test('F2 S45 the README never says the in-session delivery team needs only Claude Code: team-mode.mjs and the checkers run on Node.js', () => {
  const readme = flat(read(join(ROOT, 'README.md')));
  // Up to the sentence's end: a dot followed by a space or the end, so the dot inside "Node.js" does not end it.
  const claims = readme.match(/needs nothing beyond .*?(?=[.;](?:\s|$))/g) ?? [];
  for (const claim of claims) assert.ok(claim.includes('Node.js'), `README.md says "${claim}", without Node.js`);
  const inSession = section(read(join(ROOT, 'README.md')), '### `delivery`');
  assert.ok(/Inside your session[^.]*Node\.js/.test(inSession), 'the delivery section does not say the team inside your session needs Node.js');
});

// F1: what is main's reaches main in each place: a pane at the end of its turn; inside this session in the final
// report of a run main started or resumed, else by SendMessage, because a run another role resumed reports to that role.
const F1_RULES = [
  { name: 'F1 a pane puts what is main\'s in a TO main: block at the end of its turn (every agent)', file: 'briefs.md', marker: '## Every agent', words: ['As a pane, put it in a `TO main:` block at the end of your turn'] },
  { name: 'F1 inside this session, in a run main started or resumed, the TO main: block is in the final report (every agent)', file: 'briefs.md', marker: '## Every agent', words: ['in a run `main` started or resumed, put the `TO main:` block in your final report'] },
  { name: 'F1 inside this session, in a run another role resumed, what is main\'s goes by SendMessage, never only in the final report (every agent)', file: 'briefs.md', marker: '## Every agent', words: ['in a run another role resumed', 'send what is main\'s to `main` with SendMessage the moment you have it, never only in your final report'] },
  { name: 'F1 the common brief says how a role inside this session reaches main', file: 'briefs.md', marker: '## The brief files', words: ['in the final report of a run `main` started or resumed, else by SendMessage to `main`'] },
  { name: 'F1 the setup says how a role inside this session reaches main', file: 'SKILL.md', marker: '## The setup: herdr panes, or this session', words: ['the `TO main:` block in the final report of a run `main` started or resumed, else by SendMessage to `main`'] },
];

for (const { name, file, marker, words } of F1_RULES) {
  test(`${file} ${marker}: ${name}`, () => {
    const text = section(read(join(SKILL, file)), marker);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "${marker}"`);
  });
}
