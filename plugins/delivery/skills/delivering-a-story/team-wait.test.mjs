// Tests for team-wait.mjs, the product owner's one wait on its herdr panes. Run them with Node's built-in test
// runner; the repository README gives the command. Every row runs the command as a process, the way the skill calls
// it, against a fake hc (env TEAM_WAIT_HC) that answers from a scenario file: no real herdr is ever reached.
//
// The fake answers `ls` and `read` calls from the scenario's phases and `wait` calls from its list of waits. Each
// wait call moves the fake to the next phase (the last phase repeats), so a pane can change state "during the wait"
// however many ls and read calls the command makes around it. Every call is logged, one line of args each.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const SKILL_DIR = import.meta.dirname;
const SCRIPT = join(SKILL_DIR, 'team-wait.mjs');
const MAIN = 't16j';

/** The fake hc: answers by its args, logs each call, moves one phase per wait call. */
const FAKE_HC = `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const key = args.join(' ');
if (process.env.FAKE_HC_LOG) appendFileSync(process.env.FAKE_HC_LOG, key + '\\n');
const file = process.env.FAKE_HC_SCENARIO;
const scenario = JSON.parse(readFileSync(file, 'utf8'));
const countFile = file + '.waits';
const waits = existsSync(countFile) ? Number(readFileSync(countFile, 'utf8')) : 0;
let answer;
if (args[0] === 'wait') {
  answer = scenario.waits[Math.min(waits, scenario.waits.length - 1)];
  writeFileSync(countFile, String(waits + 1));
} else {
  answer = scenario.phases[Math.min(waits, scenario.phases.length - 1)][key];
}
if (!answer) { process.stderr.write('fake hc: no answer for "' + key + '"\\n'); process.exit(1); }
const finish = () => { process.stdout.write(answer.stdout ?? ''); process.stderr.write(answer.stderr ?? ''); process.exit(answer.exit ?? 0); };
if (answer.delayMs) setTimeout(finish, answer.delayMs); else finish();
`;

const WORK = mkdtempSync(join(tmpdir(), 'team-wait-test-'));
const FAKE = join(WORK, 'fake-hc.mjs');
writeFileSync(FAKE, FAKE_HC);

/** A wait that ended without news (any reason but message), and one that ended on a message to main. */
const TIMEOUT = { stdout: JSON.stringify({ children: [], ended: true, reason: 'timeout', terminal: MAIN }) };
/** Verbatim shape of a real `hc wait --json` answer on a message to main, with `from` set per row. */
const message = (from) => ({
  stdout: JSON.stringify({ children: [], ended: true, exit_code: null, from, reason: 'message', signal: null, status: null, terminal: MAIN, turn: 0 }),
});

/** A Claude Code child pane of main, as `hc ls --json` lists it. */
const pane = (name, address, status, turn, extra = {}) => ({
  address, agent: 'claude-code', cwd: '/repo', name, parent: MAIN, state: 'live', status, turn, where: 'repo / 1', ...extra,
});
/** Main's own terminal: listed by hc ls, never one of its panes. */
const MAIN_TERMINAL = { address: MAIN, agent: 'claude-code', cwd: '/repo', state: 'live', status: 'working', turn: 6, where: 'repo / 1' };

/** A pane's screen: its last lines, a footer with a status line holding `ctx N%` (none when ctx is null). */
function screenText({ body = '', ctx = 87, shell = null, spinner = '✻ Worked for 1m 2s' } = {}) {
  const status = ctx === null ? '  /repo  ◆  feature/x  ◆  Opus' : `  /repo  ◆  feature/x  ◆  Opus  ◆  ctx ${ctx}%  ◆  5h 28%`;
  const footer = shell ? `  ⏵⏵ auto mode on · ${shell}` : '  ⏵⏵ auto mode on (shift+tab to cycle)';
  return `${body}\n\n${spinner}\n\n${'─'.repeat(40)}\n❯ \n${'─'.repeat(40)}\n${status}\n${footer}`;
}

/** Claude Code's working spinner lines as seen on real panes (review 1, F1): the first glyph cycles while it works. */
const SPINNERS = [
  '* Boondoggling… (6s · ↓ 312 tokens)', '✶ Boondoggling… (9s · ↓ 400 tokens)', '· Actualizing… (29m 34s · ↓ 13.2k tokens)',
  '✢ Kerfuffling… (3m 32s · ↓ 15.1k tokens)', '· Photosynthesizing… (1m 45s · ↓ 8.8k tokens)',
];
let spinnerTurn = 0;

/**
 * One phase of the fake: `panes` are terminals (Claude Code children or any other), each with optional `history`
 * (text above the screen), `body`, `ctx`, `shell`, `readFail` (an answer both reads give instead of the text), and
 * `partial` (a screen text both reads give; the history read then answers as real hc does while a pane works:
 * complete false, how "screen", why "working"); `finished` are terminals only `ls --all` lists. Reads answer as
 * `hc read --json` does: a full history read is complete true, how "stitched", as seen once a pane stopped.
 */
function phase(panes, { finished = [], others = [] } = {}) {
  const live = [MAIN_TERMINAL, ...panes.map(({ t }) => t), ...others];
  const answers = {
    'ls --json': { stdout: JSON.stringify({ hidden_finished: finished.length, terminals: live }) },
    'ls --all --json': { stdout: JSON.stringify({ hidden_finished: 0, terminals: [...live, ...finished.map(({ t }) => t)] }) },
  };
  for (const p of [...panes, ...finished]) {
    // A working pane's screen draws the working spinner, its glyph changing from one phase to the next, as on a real
    // pane; a stopped pane's screen draws the finished line.
    spinnerTurn += 1;
    const spinner = p.t.status === 'working' ? SPINNERS[spinnerTurn % SPINNERS.length] : undefined;
    const screen = p.partial ?? screenText({ ...p, spinner: p.spinner ?? spinner });
    const delayMs = p.readDelayMs;
    answers[`read ${p.t.name} --lines 0 --json`] = p.readFail ?? { delayMs, stdout: JSON.stringify({ complete: false, how: 'screen', text: screen }) };
    answers[`read ${p.t.name} --lines 10000 --json`] = p.readFail ?? {
      delayMs,
      stdout: JSON.stringify(p.partial === undefined
        ? { complete: true, how: 'stitched', text: `${p.history ?? ''}\n${screen}` }
        : { complete: false, how: 'screen', why: 'working', text: p.partial }),
    };
    // hc get answers only for a pane hc ls shows blocked or error, as the command asks only for those; a get for any
    // other pane finds no answer, so the hc log shows it. `get` overrides the dialog ({ msg, statusMs }), or `getFail`
    // replaces the answer.
    if (p.t.status === 'blocked' || p.t.status === 'error') {
      answers[`get ${p.t.name} --json`] = p.getFail ?? { stdout: JSON.stringify(hcGet(p.t, p.get)) };
    }
  }
  return answers;
}

/**
 * A pane's `hc get --json` answer in the shape of a real one (main's probe, 13:24; personal paths replaced): the
 * dialog's text in `status.msg`, the moment its status began in top-level `status_ms`.
 */
function hcGet(t, { msg = 'approve Bash: touch /work/a.txt', statusMs = 1796819048409 } = {}) {
  return {
    address: t.address, argv: ['claude', '--name', t.name], cols: 200, created_ms: 1796819044336, cwd: '/repo',
    die_with_parent: true, exit_code: null, finished_ms: null, identity: 'ghostty 1.3.2-dev', keep: false,
    labels: { where: 'repo / 1' }, name: t.name, notify: true, parent: t.parent, pid: 21052, reason: null, reported: true,
    rm: false, rows: 120, screen: 'exact', signal: null, state: t.state,
    status: { app: 'claude-code', kind: t.status === 'blocked' ? 'permission' : 'error', msg, state: t.status },
    status_ms: statusMs, template: null, title: t.name, turn: t.turn,
  };
}

/** Env for the command: the inherited herdr and seam variables removed, then `set` applied (undefined unsets). */
function envWith(set) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!/^(HC_|TEAM_WAIT_|FAKE_HC_)/i.test(k)) env[k] = v;
  }
  for (const [k, v] of Object.entries(set)) {
    if (/^path$/i.test(k)) for (const key of Object.keys(env)) if (/^path$/i.test(key)) delete env[key];
    if (v === undefined) delete env[k]; else env[k] = v;
  }
  return env;
}

/**
 * An empty folder every row's PATH and LOCALAPPDATA point to unless the row sets its own: a command that ignores
 * TEAM_WAIT_HC then finds no hc at all, never the real herdr's.
 */
const NO_HC = mkdtempSync(join(WORK, 'no-hc-'));

/** A fresh folder for one row: its state dir, scenario and log live there. */
function rowDir() {
  const dir = mkdtempSync(join(WORK, 'row-'));
  mkdirSync(join(dir, 'state'));
  return dir;
}

/**
 * Runs the command once against `scenario` ({ phases, waits }) in `dir`, with `env` on top of the defaults (fake hc,
 * main's address, the row's state dir, a short tick). Returns its exit status, output lines, elapsed ms and hc log.
 */
function run(dir, scenario, env = {}) {
  const file = join(dir, 'scenario.json');
  writeFileSync(file, JSON.stringify(scenario));
  rmSync(`${file}.waits`, { force: true });
  const log = join(dir, 'hc.log');
  writeFileSync(log, '');
  const started = Date.now();
  const result = spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    timeout: 120000,
    env: envWith({
      PATH: NO_HC, LOCALAPPDATA: NO_HC,
      TEAM_WAIT_HC: FAKE, FAKE_HC_SCENARIO: file, FAKE_HC_LOG: log, HC_TERMINAL_ID: MAIN,
      TEAM_WAIT_STATE_DIR: join(dir, 'state'), TEAM_WAIT_TICK_SECONDS: '0.05', TEAM_WAIT_BOUND_SECONDS: '30', ...env,
    }),
  });
  const elapsed = Date.now() - started;
  const lines = (result.stdout ?? '').split(/\r?\n/).map((l) => l.replace(/\s+$/, ''));
  while (lines.length && lines.at(-1) === '') lines.pop();
  return {
    status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '', lines, elapsed,
    log: readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean),
  };
}

/** The pane lines (`== ...`) of a return, in order. */
const paneLines = (r) => r.lines.filter((l) => l.startsWith('== '));
/** The non-empty lines printed under the pane line of `name` (its new TO blocks). */
function section(r, name) {
  const start = r.lines.findIndex((l) => l.startsWith(`== ${name} `));
  assert.notEqual(start, -1, `no pane line for ${name} in:\n${r.stdout}${r.stderr}`);
  const out = [];
  for (const l of r.lines.slice(start + 1)) {
    if (l.startsWith('== ')) break;
    if (l.trim() !== '') out.push(l);
  }
  return out;
}
/** Asserts the call came back at once: well before its 30 s bound. */
const atOnce = (r) => assert.ok(r.elapsed < 10000, `took ${r.elapsed} ms with a 30 s bound; stdout:\n${r.stdout}${r.stderr}`);
/** Asserts the call came back at its bound `s` and not before: no news held it up nor ended it early. */
function atBound(r, s) {
  assert.equal(r.lines[0], `team-wait: nothing new after ${s} s`, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  assert.ok(r.elapsed >= s * 1000 * 0.5, `returned after ${r.elapsed} ms, before its ${s} s bound`);
  assert.ok(r.elapsed <= s * 1000 + 1500, `returned after ${r.elapsed} ms, past its ${s} s bound`);
}
/** One static phase repeated; waits time out. */
const still = (panes, opts) => ({ phases: [phase(panes, opts)], waits: [TIMEOUT] });
/** State `before` until the first wait call, `after` from then on. */
const change = (before, after, opts = {}) => ({ phases: [phase(before, opts.before), phase(after, opts.after)], waits: [TIMEOUT] });

/** The architect's real read while it worked (11:39): hc gave only its screen, complete false. */
const REAL_PARTIAL_READ = { complete: false, how: "screen", lines: [
  "",
  "❯ <hc from=\"t16j\">FROM main: read /work/scratch/claude-skills-1/msg-main-gate3-1.md</hc>",
  "",
  "  Ran 2 shell commands",
  "",
  "● Write(/work/scratch/claude-skills-1/msg-architect-to-developer2-1.md)",
  "  ⎿  Wrote 22 lines to /work/scratch/claude-skills-1/msg-architect-to-developer2-1.md",
  "       1 # FROM architect: the two points main left open at gate 3 (msg-main-gate3-1.md), my position for your How lines",
  "       2",
  "       3 ## (1) hc read's output form: always `--json`, read `.text`",
  "       4",
  "       5 - The command passes `--json` on both reads: `read <name> --lines 0 --json` and `read <name> --lines 10000 --json`,",
  "       6   and takes the screen or history from the `text` field. Why: main measured at 11:28 that a piped `hc read` prints plain",
  "       7   text and only `--json` prints `{\"complete\":...,\"how\":...,\"text\":\"...\"}`; hc's own help says JSON is the default when",
  "       8   piped except for `run` and `read`. Asking for JSON makes the form explicit instead of resting on that exception.",
  "       9 - A read that fails (a non-zero exit, unparsable JSON, no `text` string) leaves that pane unread for this pass: it is",
  "      10   listed with `ctx unknown` and no shell flag, shows no blocks, and its record entry is kept unchanged, so nothing it",
  "     … +12 lines",
  "",
  "  Ran 1 shell command",
  "",
  "● I've sent developer2 my position on both of main's open points, and I'm waiting for it to write the How lines or answer.",
  "",
  "  1. How the command reads a pane: always ask hc for JSON (hc read <name> --lines … --json) and take the screen from its text field.",
  "     - A read that fails leaves that pane unread for this pass: it shows ctx unknown, no shell flag and no blocks, and what it has already shown stays unchanged. Nothing it wrote is marked shown, and",
  "       it can't look finished by mistake.",
  "     - This changes How lines 7 and 12. The TestWriter also has to align the fake's keys and answers to the new form.",
  "  2. A pane exit faked as state exited: confirmed, nothing to change. How line 6 already treats any state other than live as an exit, so the command doesn't depend on hc's actual word for it.",
  "     - Not checked: whether a finished pane stays in hc ls --all until it is removed. Main's live smoke can show that.",
  "",
  "  My message is at /work/scratch/claude-skills-1/msg-architect-to-developer2-1.md.",
  "",
  "✻ Sautéed for 32s · done 11:28",
  "",
  "❯ <hc from=\"t16j\">FROM main: live finding, read /work/scratch/claude-skills-1/msg-main-live-1.md</hc>",
  "",
  "  Ran 3 shell commands",
  "",
  "❯ <hc from=\"t16r developer2\">FROM developer2: How line 10 amendment from main live run 1 (block end rule), my proposal with the real lines:",
  "  /work/scratch/claude-skills-1/msg-developer2-to-architect-1.md. Agree or change?</hc>",
  "",
  "  Read 1 file, ran 3 shell commands",
  "",
  "● Update(/work/scratch/claude-skills-1/summary-probe.mjs)",
  "  ⎿  Added 1 line, removed 1 line",
  "      1  // Tests a whole-line tool-summary regex on the real pane histories (read-only).",
  "      2  import { readFileSync } from 'node:fs';",
  "      3 -const V = String.raw`(?:[Rr]ead|[Rr]an|[Ss]earched for|[Ww]rote|[Ee]dited|[Ll]isted|[Ff]etched|[Uu]pdated|[Cc]reated) /d+ [a-z]+(?: [a-z]+)*|[Cc]alled /S+`;",
  "      3 +const V = String.raw`(?:[Rr]ead|[Rr]an|[Ss]earched for|[Ww]rote|[Ee]dited|[Ll]isted|[Ff]etched|[Uu]pdated|[Cc]reated) /d+ [a-z]+(?: [a-z]+)?|[Cc]alled /S+`;",
  "      4  const re = new RegExp(`^ {0,2}(?:${V})(?:, (?:${V}))*$`);",
  "      5  const control = ['  Ran 1 shell command', '  Read 1 file, listed 2 directories, called plugin:Memory:Memory, ran 7 shell commands', '  Read 2 files and found the row', '  Ran 3 t",
  "         ests, all green', '  Read 2 files today'];",
  "      6  console.log('control:', control.map((l) => re.test(l)));",
  "",
  "  Ran 1 shell command",
  "",
  "● Write(/work/scratch/claude-skills-1/msg-architect-to-developer2-2.md)",
  "  ⎿  Wrote 34 lines to /work/scratch/claude-skills-1/msg-architect-to-developer2-2.md",
  "       1 # FROM architect: How line 10 amendment, agreed with two changes (11:45)",
  "       2",
  "       3 Agreed: `∷ `, `⎿` after any spaces, and a tool-summary line as new end lines; blank lines never end a block.",
  "       4",
  "       5 ## Change 1: `Called <name>` is a summary segment too",
  "       6",
  "       7 Seen: architect history line 26, `  Called plugin:Memory:Memory, ran 1 shell command`. Your rule (a verb, a space,",
  "       8 a digit) misses it, because \"Called\" is followed by a tool name, not a count.",
  "       9",
  "      10 ## Change 2: a summary is the whole line, not its start",
  "     … +24 lines",
  "",
  "  Ran 1 shell command",
  "",
  "● Update(/work/scratch/claude-skills-1/msg-architect-to-developer2-2.md)",
  "  ⎿  Added 2 lines, removed 2 lines",
  "      14",
  "      15  ```text",
  "      16  ^ {0,2}(?:V)(?:, (?:V))*$",
  "      17 -V = (?:[Rr]ead|[Rr]an|[Ss]earched for|[Ww]rote|[Ee]dited|[Ll]isted|[Fe]etched|[Uu]pdated|[Cc]reated) /d+ [a-z]+(?: [a-z]+)?|[Cc]alled /S+",
  "      17 +V = (?:[Rr]ead|[Rr]an|[Ss]earched for|[Ww]rote|[Ee]dited|[Ll]isted|[Ff]etched|[Uu]pdated|[Cc]reated) /d+ [a-z]+(?: [a-z]+)?|[Cc]alled /S+",
  "      18  ```",
  "      19",
  "      20 -(fix my typo when you copy it: `[Ff]etched`). Measured with `/work/scratch/claude-skills-1/summary-probe.mjs` on the",
  "      20 +Measured with `/work/scratch/claude-skills-1/summary-probe.mjs` on the",
  "      21  three real histories: 38 summary lines match, every one after a blank line; controls `  Read 2 files and found the",
  "      22  row` and `  Ran 3 tests, all green` do not match; `  Read 2 files today` does (the residual risk, name it). Requiring",
  "      23  the blank line before it as well is your call; all 38 have one.",
  "",
  "● I agreed to developer2's fix for how a TO block ends (How line 10), with two changes, and I'm waiting for it to write the line.",
  "",
  "  The fix: a block now also ends at the stop-hook line (∷ ), at tool output (⎿), and at Claude Code's collapsed tool summaries such as \"Read 1 file, ran 8 shell commands\". Blank lines still don't end",
  "  a block. My two changes:",
  "",
  "  1. Called <name> also counts as a summary. Its real case is architect line 26, \"Called plugin:Memory:Memory, ran 1 shell command\", which developer2's rule missed.",
  "  2. A summary must be the whole line, not just its start. Under developer2's rule, a message line like \"Read 2 files and found the row\" would cut the block short.",
  "",
  "  I checked the tightened pattern on the three real histories from main's run:",
  "  - All 38 summary lines match, and each one comes after a blank line.",
  "  - My prose controls \"Read 2 files and found the row\" and \"Ran 3 tests, all green\" do not match.",
  "  - \"Read 2 files today\" does match. That is the risk left, and the How line will name it.",
  "",
  "  I also listed four rows for the TestWriter, taken from those histories, to be red before developer2 edits. My answer is in /work/scratch/claude-skills-1/msg-architect-to-developer2-2.md and the",
  "  probe script in /work/scratch/claude-skills-1/summary-probe.mjs.",
  "",
  "✻ Brewed for 2m 1s · done 11:39",
  "",
  "❯ <hc from=\"t16r developer2\">FROM developer2: How line 10 written with your two changes, plus one: an optional  (ctrl+o to expand) tail, which 3 real summary lines carry (s18-read.json and the 1136",
  "  histories); my probe /work/scratch/claude-skills-1/summary-probe-d2.mjs: 41 of 41 summary-shaped lines match, your controls stay out, \"Read 2 files today\" is the named residual risk. No",
  "  blank-line-before requirement. Rows asked of the tester.</hc>",
  "",
  "  Reading the amended How line 10 and running developer2's probe",
  "  ⎿  $ cd /work/scratch/claude-skills/refinements; ls -l --time-style=+%H:%M:%S 1-wake-helper.md; grep -n '^- A TO block starts' 1-wake-helper.md | cut -c1-2000; cd /work/scratch/claude-skills-1",
  "     && timeout 30 node summary-probe-d2.mjs 2>&1 | tail -8",
  "",
  "* Boondoggling… (6s · ↓ 312 tokens)",
  "",
  "──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── Architect ─",
  "❯",
  "────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────",
  "  /work/GitHub/AzureStackNerd/claude-skills  ◆  feature/1-wake-helper  ◆  Opus 5.5  ◆  ctx 69%  ◆  5h 45%  ◆  7d 9%",
  "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt",
] };

/** The architect's real full read (11:36, complete true, how stitched), lines 720-1015: five TO blocks. */
const REAL_FULL_READ = [
  "       9 root, 11:07: FAIL on the six open points only; every Today and Carrier cell passes. One note: D1 (the addressee of a TO",
  "      10 line) has 2 values and 1 row, S23, which covers both.",
  "     … +56 lines",
  "",
  "● Gate 1's refinement is ready for main: the checker now fails only on the six open points.",
  "",
  "  TO main: READY, gate 1 refinement for story 1. The full report, with every option priced, is in /work/scratch/claude-skills-1/report-architect-gate1.md.",
  "  - Checker (11:07, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): fails on the six open points only. All 34 rows have Today and Carrier cells copied from the",
  "    Developer.",
  "  - Estimate: 5 points; the Developer's count and mine agree. It holds for every option except \"returns at once\" in point 4, which the Developer prices at 8.",
  "  - Rows not run: none. The Developer ran all 34 lines and there is no live line.",
  "  - Open points, with my proposal for each:",
  "    a. AC1's bound: near 540 s, 300 s or under 100 s. All three are 5 points. I propose 540 s plus a sentence in the skill giving the Bash timeout to pass (stakeholder decides).",
  "    b. Blocked, error and exit: do they end the wait? Both options are 5 points. I propose they do, since a pane stuck on a dialog would otherwise sit unseen until the bound (stakeholder decides).",
  "    c. What AC3 remembers between calls: every option needs one new record that nothing has today. For the first call I propose showing every line still readable, the only option that keeps \"none",
  "       missed\" (product owner decides).",
  "    d. A message to main during the wait:",
  "       - \"Does not return\" is 5 points.",
  "       - \"Returns at once\" is 8, because its only signal (hc's message reason) has never been seen to fire while main is inside a Bash call.",
  "       - Settling it takes a run only main can make: hc wait --children any --json --timeout 60 while a pane sends main a message.",
  "       - I propose \"does not return\" (stakeholder decides).",
  "    e. AC5's skill sentences: SKILL.md:121 and :154, plus one sentence on the call's timeout. That sentence is required if the bound in point 1 is above about 100 s (product owner decides).",
  "    f. The TO line alone or its whole block: both are 5 points. I propose the whole block (stakeholder decides if \"line\" is read as AC3's limit).",
  "",
  "∷ Ran 1 stop hook",
  "  ⎿  Stop hook says: Memory: your reply above says what a memory below is about. Check your reply against it now. Its closing lines are its status line, open question and closing line, or simply",
  "     its own last lines when it has none of these. Unless the reply needs a correction or a memory did not fit, reply again with those closing lines and nothing else: no word about this check or the",
  "     memory, also when the memory does not apply to the reply. If it needs a correction, or a memory did not fit, say that first, then end with those closing lines as corrected, so they are the last",
  "     words of the turn.",
  "",
  "     - [user] Before proposing a fix, run it forward: what the fixed thing reports next, and … — Before I propose a fix or a story, run it forward on today's data: what would the fixed version report",
  "     or recommend, and is that useful? Then size the smallest version that delivers it; never offer the big one first. · (id)",
  "",
  "● TO main: READY, gate 1 refinement for story 1. The full report, with every option priced, is in /work/scratch/claude-skills-1/report-architect-gate1.md.",
  "  - Checker (11:07): fails on the six open points only. All 34 rows have the Developer's Today and Carrier cells.",
  "  - Estimate: 5 points; the Developer's count and mine agree. It holds for every option except \"returns at once\" in point 4, which is 8 points.",
  "  - Rows not run: none.",
  "  - Open points, with my proposal for each:",
  "    a. AC1's bound: 540 s plus a sentence in the skill giving the Bash timeout to pass (stakeholder decides).",
  "    b. Blocked, error and exit: they end the wait (stakeholder decides).",
  "    c. First call: show every line still readable on each pane (product owner decides).",
  "    d. A message to main: the wait does not end for it. \"Returns at once\" is 8 points and rests on a signal no one has seen fire; only main can run the check (stakeholder decides).",
  "    e. AC5's skill sentences: SKILL.md:121 and :154, plus one sentence on the call's timeout (product owner decides).",
  "    f. TO line or block: show the whole block (stakeholder decides if \"line\" is read as AC3's limit).",
  "",
  "✻ Sautéed for 1m 21s · done 11:08",
  "",
  "❯ <hc from=\"t16j\">FROM main: live result for the message-to-main point is in /work/scratch/claude-skills-1/msg-main-probe-1.md; the Developer reprices it, then record it and send TO main.</hc>",
  "",
  "  Read 1 file, ran 1 shell command",
  "",
  "● I'm waiting on the Developer to reprice \"returns at once\" for a message to main. Main's live probe showed hc's message signal fires while main's own Bash call runs: reason:\"message\", from:\"t16n\",",
  "  after 2 s.",
  "",
  "  I've asked the Developer to send S29's Today cell in the live form along with the new price. I also asked whether S30 keeps its cell, since the probe covered a pane's hc send and not the stakeholder",
  "  typing into main.",
  "",
  "✻ Churned for 13s · done 11:09",
  "",
  "❯ <hc from=\"t16p developer\">FROM developer: reprice and S29 cells: /work/scratch/claude-skills-1/msg-developer-to-architect-3.md. S29 live cell passes the checker; S30 keeps its new cell (typing is",
  "  unseen); \"returns at once\" now 5 points, so both options are 5.</hc>",
  "",
  "  Searched for 1 pattern, read 2 files",
  "",
  "● Update(/work/scratch/claude-skills/refinements/1-wake-helper.md)",
  "  ⎿  Added 1 line, removed 1 line",
  "      135  | S26 | The skill's sentences on how the product owner waits | The product owner reads the skill | They tell it to use the command, with the call it needs to stay in the foreground,",
  "           and no longer to wait with `hc wait` | changes: SKILL.md:154 says the product owner waits with `hc wait --children any`, and SKILL.md:121 says `hc wait --children` reports on a child",
  "            pane; dragged: tests/delivery-direct-messages.test.mjs \"what is the product owner's or the stakeholder's goes to main (setup)\" passes today | SKILL.md, the setup section |",
  "      136  | S27 | A pane writes a new `TO <pane>:` line and ends its turn while a background shell it started still runs | The product owner waits | The call returns at once with that line (a",
  "           new TO line is news), and shows the pane as still working | new; no row asserts it (grep \"shell still running\": 0 hits) | the pane's screen: the `TO <pane>:` line and the line `N she",
  "           ll still running`; within one call nothing to carry |",
  "      137  | S28 | A pane just started and not yet given a task sits idle, beside other panes or alone | The product owner waits | The idle pane is no news: the call does not return because of",
  "           it, and each return shows it as idle with no task yet | new; no row asserts it (grep \"idle\": 0 hits) | hc ls `status` and `turn` (`turn` 0 also while a pane works on its first task,",
  "           seen for this pane at its start) |",
  "      138 -| S29 | A pane sends main a message directly while main waits | The product owner waits | Proposed (open point on a message to main): the call returns at once and says a message wait",
  "          -s for the product owner | new; no row asserts it (grep \"message waits\": 0 hits) | hc's parent news with reason `message`, named only by `hc wait --children any` (its help text; not s",
  "          -een firing) |",
  "      138 +| S29 | A pane sends main a message directly while main waits | The product owner waits | Proposed (open point on a message to main): the call returns at once and says a message wait",
  "          +s for the product owner | live: main had scrummaster run hc send t16j while main ran hc wait --children any --json --timeout 90 in its own Bash call; today: it returned after 2 s wit",
  "          +h \"reason\":\"message\" and \"from\":\"t16n\"; no row asserts it (grep \"message waits\": 0 hits) | the return of hc wait --children any --json: reason message and from (seen in main's live r",
  "          +un) |",
  "      139  | S30 | The stakeholder types into main's session while main waits | The product owner waits | Proposed (open point on a message to main): the call returns at once and says a message",
  "            waits for the product owner | new; no row asserts it (grep \"message waits\": 0 hits) | hc's parent news with reason `message`, named only by `hc wait --children any` (its help text;",
  "           not seen firing) |",
  "      140  | S31 | A pane is closed after a return and before the next call | The product owner waits again | The next return says once that the pane is gone; later returns no longer list it |",
  "           new; no row asserts it (grep \"team-wait\": 0 hits) | none today |",
  "      141  | S32 | hc is neither on PATH nor at the herdr install path | The product owner runs the command | The call returns at once and says hc was not found and where it looked; never \"no p",
  "           anes\" | new; no row asserts it (grep \"not found\": 0 hits) | env `PATH` and `LOCALAPPDATA`; nothing to carry |",
  "",
  "● Update(/work/scratch/claude-skills/refinements/1-wake-helper.md)",
  "  ⎿  Added 2 lines, removed 2 lines",
  "      167  **5 points.** Basis: the Developer's count, and the Architect's: 2 new files (the command, its test file with a fake",
  "      168  hc), 3 changed (SKILL.md, README.md, the plugin's plugin.json); 3 contracts (the command's call and output, a new record",
  "      169  of what a return showed, SKILL.md's wait instruction); about 31 test rows for 34 scenario rows and 1 dragged row; about",
  "      170 -220 lines of source and 350 of test (the Developer's guess, not measured). It holds with the message-to-main point",
  "      171 -answered \"does not return\"; the Developer prices \"returns at once\" at 8 points.",
  "      170 +220 lines of source and 350 of test (the Developer's guess, not measured). It holds for both answers to the",
  "      171 +message-to-main point: the Developer repriced \"returns at once\" from 8 to 5 after main's live run for S29.",
  "      172",
  "      173  ## Notes for gate 2",
  "      174",
  "",
  "● Update(/work/scratch/claude-skills-1/report-architect-gate1.md)",
  "  ⎿  Added 6 lines, removed 5 lines",
  "      49     - My proposal: every readable line; it is the only one that keeps \"none missed\".",
  "      50  4. **A message to main during the wait** (S29, S30). Who: the stakeholder (returning widens AC2's news).",
  "      51     - Does not return; the message is read when the call returns, up to the bound later: 5 points, +0.",
  "      52 -   - Returns at once and says a message waits: **8 points**. Its only source is hc's parent news with reason",
  "      53 -     `message`, which only `hc wait --children any` gives, and that call returns at once on every idle child; nobody has",
  "      54 -     seen `message` fire for a message arriving while main runs a Bash call. Settling run, main's own: in its next",
  "      55 -     wait, `hc wait --children any --json --timeout 60` while a pane sends main a message; read the reason.",
  "      56 -   - My proposal: does not return. Against it: a stakeholder's message waits up to the bound.",
  "      52 +   - Returns at once and says a message waits: **5 points** (repriced from 8 after main's live run, 11:08: a pane's",
  "      53 +     `hc send` to main during main's own Bash call ended `hc wait --children any --json` after 2 s with",
  "      54 +     `\"reason\":\"message\"`, `\"from\":\"t16n\"`). About +40 source lines and +3 test rows (guess); no new file, record or",
  "      55 +     field. Risk left: the stakeholder typing into main (S30) rests on `hc wait --help` alone; if typing does not fire",
  "      56 +     `message`, S30 fails while S29 holds, and S30 becomes an AC question. Only the stakeholder can run that check.",
  "      57 +   - My proposal (changed): returns at once. Against it: S30's half is unproven.",
  "      58  5. **AC5's skill sentences** (S26). Who: the product owner.",
  "      59     - SKILL.md:121 and :154 only: 2 sentence edits.",
  "      60     - Those plus a sentence on the call's timeout and on never running it in the background: +1 sentence, same file;",
  "",
  "  Read 1 file, ran 1 shell command",
  "",
  "● Update(/work/scratch/claude-skills-1/report-architect-gate1.md)",
  "  ⎿  Added 4 lines, removed 4 lines",
  "      15  changed (SKILL.md, README.md, plugin.json); 3 contracts (the command's call and output, a new record of what a return",
  "      16  showed, SKILL.md's wait instruction); about 31 test rows and 1 dragged row",
  "      17  (`tests/delivery-direct-messages.test.mjs \"what is the product owner's or the stakeholder's goes to main (setup)\"`,",
  "      18 -passes today); about 220 lines source and 350 test (the Developer's guess). Holds for every option below except one",
  "      19 -(point 4, \"returns at once\": 8).",
  "      18 +passes today); about 220 lines source and 350 test (the Developer's guess). Holds for every option below (point 4's",
  "      19 +\"returns at once\" repriced from 8 to 5 after main's live run).",
  "      20",
  "      21  ## Rows not run",
  "      22",
  "      23 -None: the Developer ran all 34 run-list lines; no live line. Only point 4's \"returns at once\" needs a live run, and it",
  "      24 -is main's (below).",
  "      23 +None: the Developer ran all 34 run-list lines, and S29 carries main's live run (11:08). S30 (the stakeholder typing",
  "      24 +into main) is `new`, its signal unseen; only the stakeholder can produce it.",
  "      25",
  "      26  ## Open points, each option priced (prices are the Developer's)",
  "      27",
  "",
  "● S29's live cell is in the refinement and the reprice is recorded; the checker (11:09:40) still fails only on the six open points.",
  "",
  "  TO main: RECORDED, open point 4 (a message to main during the wait).",
  "  - S29: its Today cell is now the live form from your 11:08 run: \"reason\":\"message\" and \"from\":\"t16n\" after 2 s. Its carrier is that return's reason and from. Both are the Developer's, copied",
  "    unchanged.",
  "  - S30: keeps its new cell. The stakeholder typing into main rests only on hc wait --help and nobody has seen it, so only the stakeholder can produce it.",
  "  - Reprice: \"returns at once\" is now 5 points, down from 8. Both options are 5, so the estimate stays at 5 for every answer. The Developer guesses about +40 source lines and +3 test rows, with no new",
  "    file, record or field.",
  "  - My proposal changes to \"returns at once\" (stakeholder decides). The case against it: if typing turns out not to fire message, S29 still holds, S30 fails and becomes an AC question.",
  "  - Files updated: the refinement (S29 row, Estimate) and /work/scratch/claude-skills-1/report-architect-gate1.md (point 4, Estimate, Rows not run). The other five points are unchanged.",
  "",
  "✻ Worked for 31s · done 11:09",
  "",
  "❯ <hc from=\"t16j\">FROM main: second gate-1 run: /work/scratch/claude-skills-1/msg-main-to-architect-2.md</hc>",
  "",
  "  Read 2 files, ran 4 shell commands",
  "",
  "● The checker now passes on the refinement; all five rewordings are in.",
  "",
  "  TO main: DONE, second and last gate-1 run.",
  "  - Checker (11:11:52, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): PASS, exit 0. Its one note: D1 (the addressee of a TO line) has 2 values and 1 row, S23,",
  "    which covers both.",
  "  - Rows reworded: S2, S5, S6, S11–S14, S23, S27, S29, S30 and S34; no other row was touched. One addition beyond your list: S29 and S30 now end \"with its sender\", because the answer recorded for the",
  "    message point says that. For S30 (the stakeholder typing into main), what hc reports as the sender is unseen.",
  "  - AC1–AC3, verbatim:",
  "",
  "    AC1: One call always comes back in the foreground: with no news it returns after at most 480 s (8 minutes), well before the Bash tool's 600 s limit, whatever the panes do.",
  "",
  "    AC2: It comes back as soon as there is news (a pane ended its turn, wrote a new TO <pane>: message, blocked on a dialog, hit an error or exited, or someone, a pane or the stakeholder, messaged the",
  "    product owner directly), and not while every pane is still working, nor at once because another pane sits idle, nor for a message between two panes.",
  "",
  "    AC3: Each return shows, for every pane the session started: its status, its context left, and every TO <pane>: message it wrote since the previous return (the TO line and the block under it, up to",
  "    where the pane's message ends), none shown twice and none missed.",
  "",
  "✻ Churned for 51s · done 11:11",
  "",
  "❯ <hc from=\"t16j\">FROM main: GO at 11:13. Gate 2 started 11:13. Your brief: /work/scratch/claude-skills-1/brief-2a-architect.md</hc>",
  "",
  "  Read 2 files, ran 3 shell commands",
  "",
  "❯ <hc from=\"t16j\">FROM main: a fact for gate 2, seen 11:13: a pane message to main (tester sent \"TESTER_READY\" via hc send) also ended main's hc wait --children all --json --timeout 480 at once, with",
  "  reason \"message\" while other children were still working. So --children all returns on a message to the parent too, not only --children any.</hc>",
  "",
  "  Ran 3 shell commands",
  "",
  "● I'm ready for gate 2 and waiting for the Developer's proposal; my turn ends here until it arrives.",
  "",
  "  - Main's 11:13 fact (a pane's message to main also ends hc wait --children all) has gone to the Developer, since it changes how news can be detected.",
  "  - What I've read so far:",
  "    - SKILL.md:36–38 already runs the skill's scripts through ${CLAUDE_SKILL_DIR}.",
  "    - The S26 change must keep the three phrases the dragged test checks in the setup section: `TO main:`, \"an AC change\" and \"READY, AGREED, DONE or BLOCKED\".",
  "    - tests/no-project-specifics.test.mjs forbids terms such as (a test runner), (a source folder) and (a scratch path) in any file in the skill folder.",
  "    - tests/reader.test.mjs has the fake-command pattern.",
  "  - Where I'll push back on the proposal:",
  "    - --children all returns at once when no child is working, so a wait loop built on it would spin.",
  "    - If turn goes up when a message reaches a pane mid-turn, treating that as news breaks S4.",
  "    - A wrapped line inside a received brief that starts with spaces and then TO main: would be picked up as the pane's own message (S17).",
  "    - The end-of-block rule should include the next ●  line.",
  "    - \"1 shell\" vs \"2 shells\" both need to read as a shell running.",
  "    - The 480 s bound has to include reading every pane at the end.",
  "    - On Windows, node may not find a fake hc on PATH, so the tests may need a way to point the command at the fake. That one goes to the TestWriter.",
  "",
  "✻ Sautéed for 1m 43s · done 11:15",
  "",
  "❯ <hc from=\"t16p developer\">FROM developer: gate 2 proposal (15 How lines, numbered; answer per number): /work/scratch/claude-skills-1/msg-developer-to-architect-4.md. Uses main 11:13 fact: tick =",
  "  hc wait --children all --timeout 5. Candidate SKILL.md text: /work/scratch/claude-skills/refinements/1-wake-helper.md.candidate.md. Estimate 5.</hc>",
  "",
  "  Read 1 file, ran 1 shell command",
  "",
  "❯ <hc from=\"t16p developer\">FROM developer: amendment to my proposal from the TestWriter pins (items 4, 8, 9, 12; exact args, stdout lines, state file name):",
  "  /work/scratch/claude-skills-1/msg-developer-pins-1.md. Please answer proposal and pins together.</hc>",
  "",
  "  Read 1 file",
  "",
  "● Write(/work/scratch/claude-skills-1/msg-architect-to-developer-3.md)",
  "  ⎿  Wrote 41 lines to /work/scratch/claude-skills-1/msg-architect-to-developer-3.md",
  "       1 # FROM architect: answer to proposal items 1 to 15 and pins 1 to 4 (11:20)",
  "       2",
  "       3 Agreed as written: 1, 3, 7, 8, 12, 13, 14, 15, pins 1, 2, 4. Agreed with a change: 2, 4, 5, 6, 9, 10, 11, pin 3.",
  "       4 Your reading of AC2 \"nor for a message between two panes\" as S4's receiver side: agreed; I will name it to main in",
  "       5 AGREED as a reading, not a change.",
  "       6",
  "       7 ## Changes asked",
  "       8",
  "       9 - **2. Only Claude Code children count.** Panes are the children whose `agent` is `claude-code`; another child (a",
  "      10   program started with `hc run`) is neither listed nor judged. \"Not in this story\" leaves those out, and a program's",
  "     … +31 lines",
  "",
  "  Ran 1 shell command",
  "",
  "● I've answered the Developer's 15 proposal items and the TestWriter's 4 pins in one message, by number, and I'm now waiting for the How lines.",
  "",
  "  Agreed as written (11): items 1, 3, 7, 8, 12, 13, 14 and 15, and pins 1, 2 and 4.",
  "",
  "  Agreed with a change (8):",
  "  - 2: only Claude Code children count as panes.",
  "  - 4: a return on a message to main still lists every pane and saves what it showed.",
  "  - 5: the 480 s bound includes the final read of the panes.",
  "  - 6: a status hc gives that the design doesn't know is shown as hc gives it and counts once as news.",
  "  - 9: print first, then save what was shown, so a killed call shows a message twice rather than never.",
  "  - 10: a block that grows after it was shown must not make the earlier blocks show again. This is the change with weight.",
  "  - 11: a TO line starts at the margin, so tool output can't start a false block.",
  "  - Pin 3: if hc ls itself fails, return at once with exit 2.",
  "",
  "  Risk left open, for main's live smoke: a message to main while every pane is idle may only arrive late. The test is the stakeholder typing into main while every pane is idle.",
  "",
  "  Gate 2 so far: the candidate SKILL.md text is agreed. The dragged test's three phrases stay on the unchanged lines SKILL.md:152–153. The estimate is still 5. My message is at",
  "  /work/scratch/claude-skills-1/msg-architect-to-developer-3.md.",
  "",
  "✻ Baked for 3m 30s · done 11:18",
  "",
  "❯ <hc from=\"t16p developer\">FROM developer: all 8 changes taken as written; the How section is in the refinement (15 lines, checker PASS). Item 10: overlap with whitespace collapsed, the last",
  "  overlapping block may have grown and shows only its new lines under \"  (continued) <its TO line>\", residual risk named. Please read the How lines and send AGREED or the line to change.</hc>",
  "",
  "  Ran 1 shell command",
  "",
  "● The How section (mtime 11:19:29) has all eight changes as asked, and I find no line to change. Telling the Developer, then main.",
  "",
  "  Ran 1 shell command",
  "",
  "● TO main: AGREED, gate 2 for story 1, 11:22. The 15 How lines are in the refinement's How section (mtime 11:19:29, the Developer's checker run: PASS). Estimate unchanged at 5. Each line in short:",
  "  1. team-wait.mjs sits in the skill folder and runs as node \"${CLAUDE_SKILL_DIR}/team-wait.mjs\" with no arguments. Node built-ins only; exit 0 on every return, 2 on an error.",
  "  2. The session is env HC_TERMINAL_ID. Its panes are the children whose agent is claude-code; no herdr terminal means exit 2 (S33).",
  "  3. hc is looked for in env TEAM_WAIT_HC, then PATH, then the herdr install path; not found means exit 2, naming each place (S32).",
  "  4. The wait is a 5 s loop on hc wait --children all, padded with a timer so idle panes never spin it. A message to main ends the call with a full return.",
  "  5. The 480 s bound includes the final read of every pane.",
  "  6. News per pane is checked against the record:",
  "     - news: a new or grown block, or a stop not yet reported for its turn and status.",
  "     - not news: a working pane, or done with a shell still running (shown as working).",
  "     - a pane at turn 0 shows as \"idle, no task yet\", and a gone pane is reported once.",
  "  7. ctx and the shell flag come from the visible screen; TO blocks come from the history (--lines 10000).",
  "  8. The record is a JSON file in the temp folder, keyed by HC_SCOPE and HC_TERMINAL_ID, with entries per pane address. It is written after the output is printed.",
  "  9. New blocks are found by position, with whitespace collapsed. A block that grew shows only its new lines, under (continued).",
  "  10. A TO line starts at the margin (●  or at most two spaces), and lines of a received message are skipped (S17).",
  "  11. The output lines are pinned, so tests compare whole lines.",
  "  12. The tests use a fake hc chosen through env variables, with the bound and tick shortened.",
  "  13. One test file, team-wait.test.mjs, holds the five AC test names and runs the command as a process.",
  "  14. The SKILL.md text is in 1-wake-helper.md.candidate.md. The three phrases the dragged test checks stay unchanged.",
  "  15. README gets three changes (Needs row, test list, an Upgrading note) and the version goes to 0.12.0.",
  "",
  "  - A reading for you to confirm: AC2's \"nor for a message between two panes\" is read as the receiving pane's side (S4). A pane's own TO <pane>: message is still news (AC3, S23).",
  "  - For your live smoke:",
  "    a. The stakeholder types into main while every pane is idle. --children all may then return \"none working\" first, so the message could be late. This also covers S30, which nobody has seen fire",
  "       yet.",
  "    b. The shell flag pattern /d+ shells? still running has not been seen on a real screen.",
  "    c. hc's values for blocked, error and exit have never been seen; the tests fake them from hc's help text.",
  "  - Known limit, named in How line 9: after a pane's history is cleared or trimmed past the read, a new block whose text equals the last one shown can be taken as already shown.",
  "",
  "✻ Sautéed for 40s · done 11:20",
  "",
  "❯ <hc from=\"t16j\">FROM main: gate 2 closed; live smoke on the candidate SKILL.md text 3/3 followed. You stay for gate 3: the builder is now the fresh pane developer2 (the gate-2 developer retires);",
];

/** Real pane histories (live reads, 11:36), each with the pane's own message lines as a return must show them. */
const REAL_HISTORIES = [
  ["a message followed by a stop hook and its memory lines (architect 726-752)", [
    "  TO main: READY, gate 1 refinement for story 1. The full report, with every option priced, is in /work/scratch/claude-skills-1/report-architect-gate1.md.",
    "  - Checker (11:07, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): fails on the six open points only. All 34 rows have Today and Carrier cells copied from the",
    "    Developer.",
    "  - Estimate: 5 points; the Developer's count and mine agree. It holds for every option except \"returns at once\" in point 4, which the Developer prices at 8.",
    "  - Rows not run: none. The Developer ran all 34 lines and there is no live line.",
    "  - Open points, with my proposal for each:",
    "    a. AC1's bound: near 540 s, 300 s or under 100 s. All three are 5 points. I propose 540 s plus a sentence in the skill giving the Bash timeout to pass (stakeholder decides).",
    "    b. Blocked, error and exit: do they end the wait? Both options are 5 points. I propose they do, since a pane stuck on a dialog would otherwise sit unseen until the bound (stakeholder decides).",
    "    c. What AC3 remembers between calls: every option needs one new record that nothing has today. For the first call I propose showing every line still readable, the only option that keeps \"none",
    "       missed\" (product owner decides).",
    "    d. A message to main during the wait:",
    "       - \"Does not return\" is 5 points.",
    "       - \"Returns at once\" is 8, because its only signal (hc's message reason) has never been seen to fire while main is inside a Bash call.",
    "       - Settling it takes a run only main can make: hc wait --children any --json --timeout 60 while a pane sends main a message.",
    "       - I propose \"does not return\" (stakeholder decides).",
    "    e. AC5's skill sentences: SKILL.md:121 and :154, plus one sentence on the call's timeout. That sentence is required if the bound in point 1 is above about 100 s (product owner decides).",
    "    f. The TO line alone or its whole block: both are 5 points. I propose the whole block (stakeholder decides if \"line\" is read as AC3's limit).",
    "",
    "∷ Ran 1 stop hook",
    "  ⎿  Stop hook says: Memory: your reply above says what a memory below is about. Check your reply against it now. Its closing lines are its status line, open question and closing line, or simply",
    "     its own last lines when it has none of these. Unless the reply needs a correction or a memory did not fit, reply again with those closing lines and nothing else: no word about this check or the",
    "     memory, also when the memory does not apply to the reply. If it needs a correction, or a memory did not fit, say that first, then end with those closing lines as corrected, so they are the last",
    "     words of the turn.",
    "",
    "     - [user] Before proposing a fix, run it forward: what the fixed thing reports next, and … — Before I propose a fix or a story, run it forward on today's data: what would the fixed version report",
    "     or recommend, and is that useful? Then size the smallest version that delivers it; never offer the big one first. · (id)",
    "",
  ], [
    "  TO main: READY, gate 1 refinement for story 1. The full report, with every option priced, is in /work/scratch/claude-skills-1/report-architect-gate1.md.",
    "  - Checker (11:07, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): fails on the six open points only. All 34 rows have Today and Carrier cells copied from the",
    "  Developer.",
    "  - Estimate: 5 points; the Developer's count and mine agree. It holds for every option except \"returns at once\" in point 4, which the Developer prices at 8.",
    "  - Rows not run: none. The Developer ran all 34 lines and there is no live line.",
    "  - Open points, with my proposal for each:",
    "  a. AC1's bound: near 540 s, 300 s or under 100 s. All three are 5 points. I propose 540 s plus a sentence in the skill giving the Bash timeout to pass (stakeholder decides).",
    "  b. Blocked, error and exit: do they end the wait? Both options are 5 points. I propose they do, since a pane stuck on a dialog would otherwise sit unseen until the bound (stakeholder decides).",
    "  c. What AC3 remembers between calls: every option needs one new record that nothing has today. For the first call I propose showing every line still readable, the only option that keeps \"none",
    "  missed\" (product owner decides).",
    "  d. A message to main during the wait:",
    "  - \"Does not return\" is 5 points.",
    "  - \"Returns at once\" is 8, because its only signal (hc's message reason) has never been seen to fire while main is inside a Bash call.",
    "  - Settling it takes a run only main can make: hc wait --children any --json --timeout 60 while a pane sends main a message.",
    "  - I propose \"does not return\" (stakeholder decides).",
    "  e. AC5's skill sentences: SKILL.md:121 and :154, plus one sentence on the call's timeout. That sentence is required if the bound in point 1 is above about 100 s (product owner decides).",
    "  f. The TO line alone or its whole block: both are 5 points. I propose the whole block (stakeholder decides if \"line\" is read as AC3's limit).",
  ]],
  ["a message with blank lines inside it, ended by a status mark (architect 884-906)", [
    "  TO main: DONE, second and last gate-1 run.",
    "  - Checker (11:11:52, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): PASS, exit 0. Its one note: D1 (the addressee of a TO line) has 2 values and 1 row, S23,",
    "    which covers both.",
    "  - Rows reworded: S2, S5, S6, S11–S14, S23, S27, S29, S30 and S34; no other row was touched. One addition beyond your list: S29 and S30 now end \"with its sender\", because the answer recorded for the",
    "    message point says that. For S30 (the stakeholder typing into main), what hc reports as the sender is unseen.",
    "  - AC1–AC3, verbatim:",
    "",
    "    AC1: One call always comes back in the foreground: with no news it returns after at most 480 s (8 minutes), well before the Bash tool's 600 s limit, whatever the panes do.",
    "",
    "    AC2: It comes back as soon as there is news (a pane ended its turn, wrote a new TO <pane>: message, blocked on a dialog, hit an error or exited, or someone, a pane or the stakeholder, messaged the",
    "    product owner directly), and not while every pane is still working, nor at once because another pane sits idle, nor for a message between two panes.",
    "",
    "    AC3: Each return shows, for every pane the session started: its status, its context left, and every TO <pane>: message it wrote since the previous return (the TO line and the block under it, up to",
    "    where the pane's message ends), none shown twice and none missed.",
    "",
    "✻ Churned for 51s · done 11:11",
    "",
    "❯ <hc from=\"t16j\">FROM main: GO at 11:13. Gate 2 started 11:13. Your brief: /work/scratch/claude-skills-1/brief-2a-architect.md</hc>",
    "",
    "  Read 2 files, ran 3 shell commands",
    "",
    "❯ <hc from=\"t16j\">FROM main: a fact for gate 2, seen 11:13: a pane message to main (tester sent \"TESTER_READY\" via hc send) also ended main's hc wait --children all --json --timeout 480 at once, with",
    "  reason \"message\" while other children were still working. So --children all returns on a message to the parent too, not only --children any.</hc>",
  ], [
    "  TO main: DONE, second and last gate-1 run.",
    "  - Checker (11:11:52, check-refinement.mjs on /work/scratch/claude-skills/refinements/1-wake-helper.md): PASS, exit 0. Its one note: D1 (the addressee of a TO line) has 2 values and 1 row, S23,",
    "  which covers both.",
    "  - Rows reworded: S2, S5, S6, S11–S14, S23, S27, S29, S30 and S34; no other row was touched. One addition beyond your list: S29 and S30 now end \"with its sender\", because the answer recorded for the",
    "  message point says that. For S30 (the stakeholder typing into main), what hc reports as the sender is unseen.",
    "  - AC1–AC3, verbatim:",
    "  AC1: One call always comes back in the foreground: with no news it returns after at most 480 s (8 minutes), well before the Bash tool's 600 s limit, whatever the panes do.",
    "  AC2: It comes back as soon as there is news (a pane ended its turn, wrote a new TO <pane>: message, blocked on a dialog, hit an error or exited, or someone, a pane or the stakeholder, messaged the",
    "  product owner directly), and not while every pane is still working, nor at once because another pane sits idle, nor for a message between two panes.",
    "  AC3: Each return shows, for every pane the session started: its status, its context left, and every TO <pane>: message it wrote since the previous return (the TO line and the block under it, up to",
    "  where the pane's message ends), none shown twice and none missed.",
  ]],
  ["a message whose paragraph after a blank line starts at the margin (architect 985-1015)", [
    "● TO main: AGREED, gate 2 for story 1, 11:22. The 15 How lines are in the refinement's How section (mtime 11:19:29, the Developer's checker run: PASS). Estimate unchanged at 5. Each line in short:",
    "  1. team-wait.mjs sits in the skill folder and runs as node \"${CLAUDE_SKILL_DIR}/team-wait.mjs\" with no arguments. Node built-ins only; exit 0 on every return, 2 on an error.",
    "  2. The session is env HC_TERMINAL_ID. Its panes are the children whose agent is claude-code; no herdr terminal means exit 2 (S33).",
    "  3. hc is looked for in env TEAM_WAIT_HC, then PATH, then the herdr install path; not found means exit 2, naming each place (S32).",
    "  4. The wait is a 5 s loop on hc wait --children all, padded with a timer so idle panes never spin it. A message to main ends the call with a full return.",
    "  5. The 480 s bound includes the final read of every pane.",
    "  6. News per pane is checked against the record:",
    "     - news: a new or grown block, or a stop not yet reported for its turn and status.",
    "     - not news: a working pane, or done with a shell still running (shown as working).",
    "     - a pane at turn 0 shows as \"idle, no task yet\", and a gone pane is reported once.",
    "  7. ctx and the shell flag come from the visible screen; TO blocks come from the history (--lines 10000).",
    "  8. The record is a JSON file in the temp folder, keyed by HC_SCOPE and HC_TERMINAL_ID, with entries per pane address. It is written after the output is printed.",
    "  9. New blocks are found by position, with whitespace collapsed. A block that grew shows only its new lines, under (continued).",
    "  10. A TO line starts at the margin (●  or at most two spaces), and lines of a received message are skipped (S17).",
    "  11. The output lines are pinned, so tests compare whole lines.",
    "  12. The tests use a fake hc chosen through env variables, with the bound and tick shortened.",
    "  13. One test file, team-wait.test.mjs, holds the five AC test names and runs the command as a process.",
    "  14. The SKILL.md text is in 1-wake-helper.md.candidate.md. The three phrases the dragged test checks stay unchanged.",
    "  15. README gets three changes (Needs row, test list, an Upgrading note) and the version goes to 0.12.0.",
    "",
    "  - A reading for you to confirm: AC2's \"nor for a message between two panes\" is read as the receiving pane's side (S4). A pane's own TO <pane>: message is still news (AC3, S23).",
    "  - For your live smoke:",
    "    a. The stakeholder types into main while every pane is idle. --children all may then return \"none working\" first, so the message could be late. This also covers S30, which nobody has seen fire",
    "       yet.",
    "    b. The shell flag pattern /d+ shells? still running has not been seen on a real screen.",
    "    c. hc's values for blocked, error and exit have never been seen; the tests fake them from hc's help text.",
    "  - Known limit, named in How line 9: after a pane's history is cleared or trimmed past the read, a new block whose text equals the last one shown can be taken as already shown.",
    "",
    "✻ Sautéed for 40s · done 11:20",
    "",
    "❯ <hc from=\"t16j\">FROM main: gate 2 closed; live smoke on the candidate SKILL.md text 3/3 followed. You stay for gate 3: the builder is now the fresh pane developer2 (the gate-2 developer retires);",
  ], [
    "  TO main: AGREED, gate 2 for story 1, 11:22. The 15 How lines are in the refinement's How section (mtime 11:19:29, the Developer's checker run: PASS). Estimate unchanged at 5. Each line in short:",
    "  1. team-wait.mjs sits in the skill folder and runs as node \"${CLAUDE_SKILL_DIR}/team-wait.mjs\" with no arguments. Node built-ins only; exit 0 on every return, 2 on an error.",
    "  2. The session is env HC_TERMINAL_ID. Its panes are the children whose agent is claude-code; no herdr terminal means exit 2 (S33).",
    "  3. hc is looked for in env TEAM_WAIT_HC, then PATH, then the herdr install path; not found means exit 2, naming each place (S32).",
    "  4. The wait is a 5 s loop on hc wait --children all, padded with a timer so idle panes never spin it. A message to main ends the call with a full return.",
    "  5. The 480 s bound includes the final read of every pane.",
    "  6. News per pane is checked against the record:",
    "  - news: a new or grown block, or a stop not yet reported for its turn and status.",
    "  - not news: a working pane, or done with a shell still running (shown as working).",
    "  - a pane at turn 0 shows as \"idle, no task yet\", and a gone pane is reported once.",
    "  7. ctx and the shell flag come from the visible screen; TO blocks come from the history (--lines 10000).",
    "  8. The record is a JSON file in the temp folder, keyed by HC_SCOPE and HC_TERMINAL_ID, with entries per pane address. It is written after the output is printed.",
    "  9. New blocks are found by position, with whitespace collapsed. A block that grew shows only its new lines, under (continued).",
    "  10. A TO line starts at the margin (●  or at most two spaces), and lines of a received message are skipped (S17).",
    "  11. The output lines are pinned, so tests compare whole lines.",
    "  12. The tests use a fake hc chosen through env variables, with the bound and tick shortened.",
    "  13. One test file, team-wait.test.mjs, holds the five AC test names and runs the command as a process.",
    "  14. The SKILL.md text is in 1-wake-helper.md.candidate.md. The three phrases the dragged test checks stay unchanged.",
    "  15. README gets three changes (Needs row, test list, an Upgrading note) and the version goes to 0.12.0.",
    "  - A reading for you to confirm: AC2's \"nor for a message between two panes\" is read as the receiving pane's side (S4). A pane's own TO <pane>: message is still news (AC3, S23).",
    "  - For your live smoke:",
    "  a. The stakeholder types into main while every pane is idle. --children all may then return \"none working\" first, so the message could be late. This also covers S30, which nobody has seen fire",
    "  yet.",
    "  b. The shell flag pattern /d+ shells? still running has not been seen on a real screen.",
    "  c. hc's values for blocked, error and exit have never been seen; the tests fake them from hc's help text.",
    "  - Known limit, named in How line 9: after a pane's history is cleared or trimmed past the read, a new block whose text equals the last one shown can be taken as already shown.",
  ]],
  ["a message followed by a tool summary line (developer2 6-14)", [
    "❯ <hc from=\"t16j\">FROM main: You are developer2, the builder of story 1. Your brief: /work/scratch/claude-skills-1/brief-4a-developer2.md</hc>",
    "",
    "  Read 2 files",
    "",
    "● TO main: DEVELOPER2_READY",
    "",
    "  Read 1 file, ran 8 shell commands",
    "",
    "● Write(/work/scratch/claude-skills-1/draft-team-wait.mjs)",
  ], [
    "  TO main: DEVELOPER2_READY",
  ]],
  ["two equal messages, the first followed by a stop hook, the second by the screen (developer2 455-487)", [
    "",
    "  Done & verified: the command, the docs and the version bump, all by the run above.",
    "  Done but not verified: the real hc paths are tested only through the fake: hc read --json text, hc wait --children all with reason message, and the state hc gives an exited pane. Main's live smoke",
    "  covers those.",
    "  Not done: the commit, which is main's.",
    "  Needs attention: none.",
    "",
    "  TO main: DONE",
    "",
    "∷ Ran 1 stop hook",
    "  ⎿  Stop hook says: Memory: your reply above says what a memory below is about. Check your reply against it now. Its closing lines are its status line, open question and closing line, or simply",
    "     its own last lines when it has none of these. Unless the reply needs a correction or a memory did not fit, reply again with those closing lines and nothing else: no word about this check or the",
    "     memory, also when the memory does not apply to the reply. If it needs a correction, or a memory did not fit, say that first, then end with those closing lines as corrected, so they are the last",
    "     words of the turn.",
    "",
    "     - [user] Needs attention is empty by default — Needs attention is \"none\" by default: only a blocker I cannot lift or a task decision that is truly his, with evidence; fix in-scope minors myself,",
    "     never list my own proposals. · (id)",
    "",
    "     - [user] \"Is it true?\" is answered with the command, in the same turn — When the user asks whether something is true, or before a verdict he will act on, the answer opens with the command run in",
    "     that same turn and its output; an unchecked verdict is worded as unchecked, never asserted. · (id)",
    "",
    "● Not done: the commit, which is main's.",
    "  Needs attention: none.",
    "",
    "  TO main: DONE",
    "",
    "✻ Worked for 5m 8s · done 11:33",
    "",
    "─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── Developer2 ─",
    "❯",
    "────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────",
    "  /work/GitHub/AzureStackNerd/claude-skills  ◆  feature/1-wake-helper  ◆  Opus 5.5  ◆  ctx 84%  ◆  5h 42%  ◆  7d 9%",
    "  ⏵⏵ auto mode on (shift+tab to cycle)",
  ], [
    "  TO main: DONE",
    "  TO main: DONE",
  ]],
  ["a message ended by a status mark (passes today) (scrummaster 10-20)", [
    "● Skill(delivery:delivering-a-story)",
    "  ⎿  Loaded skill",
    "",
    "  Searched for 1 pattern, read 2 files",
    "",
    "● SCRUMMASTER_READY",
    "",
    "  TO main: READY",
    "",
    "✻ Baked for 6s · done 10:54",
    "",
  ], [
    "  TO main: READY",
  ]],
];

const BOUND = { TEAM_WAIT_BOUND_SECONDS: '2' };

test('returns by its bound while every pane stays working', async (t) => {
  await t.test('S1 no child pane: returns at once, "no pane running"', () => {
    const shell = { address: 't16x', agent: 'pwsh', cwd: '/repo', name: 'shell1', parent: MAIN, state: 'live', turn: 3, where: 'repo / 1' };
    const r = run(rowDir(), still([], { others: [shell] }));
    assert.equal(r.lines[0], 'team-wait: no pane running', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.equal(r.status, 0);
    atOnce(r);
  });

  await t.test('S2 one pane working: nothing new at the bound, shown working with its ctx', () => {
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'working', 9), ctx: 87 }]), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), ['== architect t16k ctx 87%: working']);
    assert.equal(r.status, 0);
  });

  await t.test('S3 several panes working: nothing new at the bound, each shown in hc ls order; other children and other sessions left out', () => {
    const other = { address: 't16x', agent: 'pwsh', cwd: '/repo', name: 'shell1', parent: MAIN, state: 'live', turn: 3, where: 'repo / 1' };
    const stranger = { ...pane('reviewer', 't20a', 'working', 1), parent: 't20' };
    const r = run(rowDir(), still([
      { t: pane('architect', 't16k', 'working', 9), ctx: 87 },
      { t: pane('developer', 't16p', 'working', 5), ctx: 40 },
      { t: pane('tester', 't16q', 'working', 2), ctx: 9 },
    ], { others: [other, stranger] }), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), [
      '== architect t16k ctx 87%: working', '== developer t16p ctx 40%: working', '== tester t16q ctx 9%: working',
    ]);
  });

  await t.test('S2 the bound is 480 s by default: a tick longer than it is cut below 480', () => {
    const r = run(rowDir(), { phases: [phase([{ t: pane('architect', 't16k', 'working', 9) }])], waits: [message('t16k')] },
      { TEAM_WAIT_BOUND_SECONDS: undefined, TEAM_WAIT_TICK_SECONDS: '1000' });
    const wait = r.log.find((l) => l.startsWith('wait '));
    assert.ok(wait, `no wait call in the hc log: ${JSON.stringify(r.log)}; stderr: ${r.stderr}`);
    const timeout = Number(wait.match(/--timeout (\S+)$/)?.[1]);
    assert.ok(timeout > 400 && timeout <= 480, `first wait's timeout is ${timeout}, not cut to the 480 s bound: ${wait}`);
  });

  await t.test('S2 the tick is 5 s by default and every wait is --children all', () => {
    const r = run(rowDir(), { phases: [phase([{ t: pane('architect', 't16k', 'working', 9) }])], waits: [message('t16k')] },
      { TEAM_WAIT_BOUND_SECONDS: undefined, TEAM_WAIT_TICK_SECONDS: undefined });
    const waits = r.log.filter((l) => l.startsWith('wait '));
    assert.deepEqual(waits, ['wait --children all --json --timeout 5'], `hc log: ${JSON.stringify(r.log)}; stderr: ${r.stderr}`);
    assert.ok(r.elapsed < 4000, `a message return took ${r.elapsed} ms: it waited out the 5 s tick`);
  });

  await t.test('hc ls failing returns at once with exit 2 and hc\'s own error, never a wait to the bound', () => {
    const listing = JSON.stringify({ hidden_finished: 0, terminals: [MAIN_TERMINAL, pane('architect', 't16k', 'working', 9)] });
    for (const failed of [{ stderr: 'server not running', exit: 1 }, { stdout: listing, stderr: 'server not running', exit: 1 }]) {
      const scenario = { phases: [{ ...phase([{ t: pane('architect', 't16k', 'working', 9) }]), 'ls --json': failed }], waits: [TIMEOUT] };
      const r = run(rowDir(), scenario);
      assert.equal(r.stderr.split(/\r?\n/)[0], 'team-wait: hc ls failed: server not running', `stdout given: ${!!failed.stdout}; stderr:\n${r.stderr}`);
      assert.equal(r.status, 2);
      atOnce(r);
    }
  });

  await t.test('S2 the seams take fractional seconds: a 1.5 s bound, a 0.05 s tick', () => {
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'working', 9) }]), { TEAM_WAIT_BOUND_SECONDS: '1.5' });
    atBound(r, 1.5);
    assert.equal(r.log.find((l) => l.startsWith('wait ')), 'wait --children all --json --timeout 0.05', `hc log: ${JSON.stringify(r.log)}`);
  });

  await t.test('AC1 the bound covers the last read: with slow reads the call still ends by its bound', () => {
    // A tick longer than the bound makes the one wait run to the bound minus the pass: the last read then ends by the
    // bound, while a wait cut only to the bound puts a whole pass after it.
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'working', 9), readDelayMs: 700 }]),
      { TEAM_WAIT_BOUND_SECONDS: '3', TEAM_WAIT_TICK_SECONDS: '10' });
    assert.equal(r.lines[0], 'team-wait: nothing new after 3 s', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.ok(r.elapsed <= 3800, `returned after ${r.elapsed} ms with a 3 s bound and 1.4 s passes: the last pass ran past the bound`);
  });

  await t.test('AC1 a wait that comes back early is padded to the tick, so idle panes never spin the loop', () => {
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'working', 9) }]),
      { TEAM_WAIT_BOUND_SECONDS: '3', TEAM_WAIT_TICK_SECONDS: '1.5' });
    atBound(r, 3);
    const waits = r.log.filter((l) => l.startsWith('wait '));
    assert.ok(waits.length >= 1 && waits.length <= 3,`${waits.length} waits in a 3 s bound with a 1.5 s tick: ${JSON.stringify(waits)}`);
  });
});

test('returns on news and not on an idle pane or a message between panes', async (t) => {
  await t.test('S4 a working pane messaged by another pane is no news: nothing new at the bound, shown working', () => {
    const received = '❯ <hc from="t16k">FROM architect: settle item 4, then\n  TO main: AGREED\n  as your last line.</hc>\n\n  Read 1 file';
    const r = run(rowDir(), change(
      [{ t: pane('developer', 't16p', 'working', 5), ctx: 40 }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('developer', 't16p', 'working', 5), ctx: 40, history: received }, { t: pane('architect', 't16k', 'working', 9) }],
    ), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 40%: working', '== architect t16k ctx 87%: working']);
    assert.deepEqual(section(r, 'developer'), []);
  });

  await t.test('S5 a working pane writes a TO block: returns at once with it, the pane shown working', () => {
    const r = run(rowDir(), change(
      [{ t: pane('architect', 't16k', 'working', 9) }, { t: pane('developer', 't16p', 'working', 5) }],
      [{ t: pane('architect', 't16k', 'working', 9), history: '● TO main: READY, refinement written' }, { t: pane('developer', 't16p', 'working', 5) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== architect t16k ctx 87%: working', '== developer t16p ctx 87%: working']);
    assert.deepEqual(section(r, 'architect'), ['  TO main: READY, refinement written']);
    atOnce(r);
  });

  await t.test('S6 a pane ends its turn beside a working pane: returns at once, shown done, the other working', () => {
    const r = run(rowDir(), change(
      [{ t: pane('developer', 't16p', 'working', 4), ctx: 40 }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('developer', 't16p', 'done', 5), ctx: 38 }, { t: pane('architect', 't16k', 'working', 9) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 38%: done', '== architect t16k ctx 87%: working']);
    atOnce(r);
  });

  await t.test('S34 first call while a pane already ended its turn: returns at once with it', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 3), ctx: 50 }, { t: pane('architect', 't16k', 'working', 9) }]));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 50%: done', '== architect t16k ctx 87%: working']);
    atOnce(r);
  });

  await t.test('S7 a stop shown at the previous return is no news at the next call: nothing new at the bound', () => {
    const dir = rowDir();
    const panes = [{ t: pane('developer', 't16p', 'done', 3), ctx: 50 }, { t: pane('architect', 't16k', 'working', 9) }];
    const first = run(dir, still(panes));
    assert.equal(first.lines[0], 'team-wait: news from developer', `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still(panes), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 50%: done', '== architect t16k ctx 87%: working']);
  });

  await t.test('S7 a stop shown at the previous return does not hide another pane\'s news', () => {
    const dir = rowDir();
    const first = run(dir, still([{ t: pane('developer', 't16p', 'done', 3) }, { t: pane('architect', 't16k', 'working', 9) }]));
    assert.equal(first.lines[0], 'team-wait: news from developer', `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, change(
      [{ t: pane('developer', 't16p', 'done', 3) }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('developer', 't16p', 'done', 3) }, { t: pane('architect', 't16k', 'done', 10) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    atOnce(r);
  });

  await t.test('S8 a pane that ended its turn between two calls is news at once at the second', () => {
    const dir = rowDir();
    const first = run(dir, still([{ t: pane('developer', 't16p', 'working', 4) }]), BOUND);
    atBound(first, 2);
    const r = run(dir, still([{ t: pane('developer', 't16p', 'done', 5), history: '● TO main: DONE, sites in the gate file' }]));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, sites in the gate file']);
    atOnce(r);
  });

  await t.test('S8 a pane that stopped again at a later turn, or stopped another way at the same turn, is news again', () => {
    for (const [label, later] of [
      ['a later turn', pane('developer', 't16p', 'done', 4)], ['the same turn, now blocked', pane('developer', 't16p', 'blocked', 3)],
      ['the same turn, now another status hc gives', pane('developer', 't16p', 'paused', 3)],
    ]) {
      const dir = rowDir();
      const first = run(dir, still([{ t: pane('developer', 't16p', 'done', 3) }]));
      assert.equal(first.lines[0], 'team-wait: news from developer', `${label}, first call:\n${first.stdout}${first.stderr}`);
      const r = run(dir, still([{ t: later }]));
      assert.equal(r.lines[0], 'team-wait: news from developer', `${label}; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
      atOnce(r);
    }
  });

  await t.test('S7 a stop reported before a call that could not read the pane stays reported after it', () => {
    const dir = rowDir();
    const developer = (extra) => [{ t: pane('developer', 't16p', 'done', 3), history: '● TO main: DONE', ...extra }];
    const first = run(dir, still(developer()));
    assert.equal(first.lines[0], 'team-wait: news from developer', `first call:\n${first.stdout}${first.stderr}`);
    atBound(run(dir, still(developer({ readFail: { stderr: 'terminal busy', exit: 1 } })), BOUND), 2);
    const r = run(dir, still(developer()), BOUND);
    atBound(r, 2);
    assert.deepEqual(section(r, 'developer'), [], 'a block shown before the unread call is shown again');
  });

  await t.test('S11 a reported dialog or error left and entered again in the same turn, within one call, is news again', () => {
    for (const status of ['blocked', 'error']) {
      const dir = rowDir();
      const tester = (s) => [{ t: pane('tester', 't16q', s, 3) }, { t: pane('architect', 't16k', 'working', 9) }];
      const first = run(dir, still(tester(status)));
      assert.equal(first.lines[0], 'team-wait: news from tester', `${status}, first call:\n${first.stdout}${first.stderr}`);
      const r = run(dir, { phases: [phase(tester(status)), phase(tester('working')), phase(tester(status))], waits: [TIMEOUT] });
      assert.equal(r.lines[0], 'team-wait: news from tester', `${status}; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
      assert.deepEqual(paneLines(r), [`== tester t16q ctx 87%: ${status}`, '== architect t16k ctx 87%: working']);
      atOnce(r);
    }
  });

  await t.test('S11 a reported dialog left at one call is news again when the next call finds it entered again', () => {
    const dir = rowDir();
    const tester = (s) => [{ t: pane('tester', 't16q', s, 3) }, { t: pane('architect', 't16k', 'working', 9) }];
    const first = run(dir, still(tester('blocked')));
    assert.equal(first.lines[0], 'team-wait: news from tester', `first call:\n${first.stdout}${first.stderr}`);
    atBound(run(dir, still(tester('working')), BOUND), 2);
    const r = run(dir, still(tester('blocked')));
    assert.equal(r.lines[0], 'team-wait: news from tester', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    atOnce(r);
  });

  await t.test('S11 a second dialog or error at the same turn, never seen working between calls, is news: by its text, its start, or both', () => {
    const cases = [
      ['blocked', 'only its text differs', { msg: 'approve Bash: touch /work/b.txt' }],
      ['blocked', 'only its start differs', { statusMs: 1796819099000 }],
      ['blocked', 'both differ', { msg: 'approve Bash: touch /work/b.txt', statusMs: 1796819099000 }],
      ['error', 'both differ', { msg: 'API error: overloaded', statusMs: 1796819099000 }],
    ];
    for (const [status, label, second] of cases) {
      const dir = rowDir();
      const tester = (get) => [{ t: pane('tester', 't16q', status, 3), get }, { t: pane('architect', 't16k', 'working', 9) }];
      const first = run(dir, still(tester()));
      assert.equal(first.lines[0], 'team-wait: news from tester', `${status}, ${label}, first call:\n${first.stdout}${first.stderr}`);
      const r = run(dir, still(tester(second)));
      assert.equal(r.lines[0], 'team-wait: news from tester', `${status}, ${label}; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
      atOnce(r);
    }
  });

  await t.test('S7 control: the same dialog, same text and start, at the next call is no news', () => {
    const dir = rowDir();
    const tester = [{ t: pane('tester', 't16q', 'blocked', 3), get: { msg: 'approve Bash: touch /work/a.txt' } }, { t: pane('architect', 't16k', 'working', 9) }];
    const first = run(dir, still(tester));
    assert.equal(first.lines[0], 'team-wait: news from tester', `first call:\n${first.stdout}${first.stderr}`);
    atBound(run(dir, still(tester), BOUND), 2);
  });

  await t.test('S7 a failed hc get is never news by itself: after a reported dialog it keeps that stop', () => {
    const failures = {
      'a non-zero exit': { stderr: 'no such terminal', exit: 1 },
      'a non-zero exit with a JSON answer': {
        stdout: JSON.stringify(hcGet(pane('tester', 't16q', 'blocked', 3), { msg: 'approve Bash: touch /work/c.txt', statusMs: 1796819099000 })),
        exit: 1,
      },
      'unparsable JSON': { stdout: 'not json' },
      'neither field': { stdout: JSON.stringify({ address: 't16q', status: { state: 'blocked' } }) },
    };
    for (const [how, getFail] of Object.entries(failures)) {
      const dir = rowDir();
      const tester = (extra) => [{ t: pane('tester', 't16q', 'blocked', 3), ...extra }, { t: pane('architect', 't16k', 'working', 9) }];
      const first = run(dir, still(tester()));
      assert.equal(first.lines[0], 'team-wait: news from tester', `${how}, first call:\n${first.stdout}${first.stderr}`);
      const r = run(dir, still(tester({ getFail })), BOUND);
      atBound(r, 2);
      assert.deepEqual(paneLines(r), ['== tester t16q ctx 87%: blocked', '== architect t16k ctx 87%: working'], how);
    }
  });

  await t.test('S11 hc get is asked only for a blocked or error pane: a done or working pane makes no get call', () => {
    const r = run(rowDir(), still([
      { t: pane('tester', 't16q', 'blocked', 3) }, { t: pane('developer', 't16p', 'done', 5) }, { t: pane('architect', 't16k', 'working', 9) },
    ]));
    const gets = r.log.filter((l) => l.startsWith('get '));
    assert.ok(gets.length >= 1, `no hc get for the blocked pane: ${JSON.stringify(r.log)}`);
    assert.deepEqual([...new Set(gets)], ['get tester --json'], `hc get for another pane: ${JSON.stringify(gets)}`);
  });

  await t.test('S7 control: a reported dialog still open on every pass of the next call is no news', () => {
    const dir = rowDir();
    const tester = [{ t: pane('tester', 't16q', 'blocked', 3) }, { t: pane('architect', 't16k', 'working', 9) }];
    const first = run(dir, still(tester));
    assert.equal(first.lines[0], 'team-wait: news from tester', `first call:\n${first.stdout}${first.stderr}`);
    atBound(run(dir, still(tester), BOUND), 2);
  });

  await t.test('S6 two panes with news are named in hc ls order', () => {
    const r = run(rowDir(), change(
      [{ t: pane('architect', 't16k', 'working', 9) }, { t: pane('developer', 't16p', 'working', 4) }],
      [{ t: pane('architect', 't16k', 'done', 10) }, { t: pane('developer', 't16p', 'done', 5) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from architect, developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S11 a pane blocks on a dialog: returns at once, shown blocked', () => {
    const r = run(rowDir(), change(
      [{ t: pane('tester', 't16q', 'working', 2) }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('tester', 't16q', 'blocked', 2) }, { t: pane('architect', 't16k', 'working', 9) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from tester', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== tester t16q ctx 87%: blocked', '== architect t16k ctx 87%: working']);
    atOnce(r);
  });

  await t.test('S12 a pane hits an error: returns at once, shown error', () => {
    const r = run(rowDir(), change(
      [{ t: pane('tester', 't16q', 'working', 2) }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('tester', 't16q', 'error', 2) }, { t: pane('architect', 't16k', 'working', 9) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from tester', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== tester t16q ctx 87%: error', '== architect t16k ctx 87%: working']);
    atOnce(r);
  });

  await t.test('S13 a pane exits: returns at once, shown exited', () => {
    const tester = { t: pane('tester', 't16q', 'working', 2) };
    const r = run(rowDir(), change(
      [tester, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('architect', 't16k', 'working', 9) }],
      { after: { finished: [{ t: { ...pane('tester', 't16q', 'done', 2), state: 'exited' } }] } },
    ));
    assert.equal(r.lines[0], 'team-wait: news from tester', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.ok(paneLines(r).some((l) => /^== tester t16q ctx (\d+%|unknown): exited$/.test(l)), `no exited line:\n${r.stdout}`);
    atOnce(r);
  });

  await t.test('a status hc gives that the command does not know is news once, shown as hc\'s own value', () => {
    const dir = rowDir();
    const panes = [{ t: pane('tester', 't16q', 'paused', 2) }];
    const r = run(dir, still(panes));
    assert.equal(r.lines[0], 'team-wait: news from tester', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== tester t16q ctx 87%: paused']);
    const again = run(dir, still(panes), BOUND);
    atBound(again, 2);
  });

  await t.test('S28 a pane idle at turn 0 is no news, first call and later: shown "idle, no task yet"', () => {
    const dir = rowDir();
    const panes = [{ t: pane('reviewer', 't16r', 'done', 0), ctx: 99 }, { t: pane('architect', 't16k', 'working', 9) }];
    for (const call of ['first', 'later']) {
      const r = run(dir, still(panes), BOUND);
      atBound(r, 2);
      assert.deepEqual(paneLines(r), ['== reviewer t16r ctx 99%: idle, no task yet', '== architect t16k ctx 87%: working'], `${call} call`);
    }
  });

  await t.test('S29 a pane messages main: returns at once naming the sender pane, with the full pane list', () => {
    const r = run(rowDir(), {
      phases: [phase([{ t: pane('scrummaster', 't16n', 'working', 4) }, { t: pane('architect', 't16k', 'working', 9) }])],
      waits: [message('t16n')],
    });
    assert.equal(r.lines[0], 'team-wait: a message waits for you from scrummaster', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== scrummaster t16n ctx 87%: working', '== architect t16k ctx 87%: working']);
    atOnce(r);
  });

  await t.test('S29 a message from an address that is none of the panes names that address', () => {
    const r = run(rowDir(), { phases: [phase([{ t: pane('architect', 't16k', 'working', 9) }])], waits: [message('t99')] });
    assert.equal(r.lines[0], 'team-wait: a message waits for you from t99', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    atOnce(r);
  });

  await t.test('S30 the stakeholder types into main: returns at once, "from your own terminal"', () => {
    for (const from of [null, undefined, MAIN]) {
      const r = run(rowDir(), { phases: [phase([{ t: pane('architect', 't16k', 'working', 9) }])], waits: [message(from)] });
      assert.equal(r.lines[0], 'team-wait: a message waits for you from your own terminal', `from ${from}; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
      atOnce(r);
    }
  });

  await t.test('S29 a message and pane news in one return: the message line first, then the news line', () => {
    const r = run(rowDir(), {
      phases: [
        phase([{ t: pane('developer', 't16p', 'working', 4) }, { t: pane('scrummaster', 't16n', 'working', 4) }]),
        phase([{ t: pane('developer', 't16p', 'done', 5) }, { t: pane('scrummaster', 't16n', 'working', 4) }]),
      ],
      waits: [message('t16n')],
    });
    assert.deepEqual(r.lines.slice(0, 2), ['team-wait: a message waits for you from scrummaster', 'team-wait: news from developer'],
      `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('every hc wait the command makes is --children all, never any', () => {
    const r = run(rowDir(), still([{ t: pane('reviewer', 't16r', 'done', 0) }, { t: pane('architect', 't16k', 'working', 9) }]),
      { TEAM_WAIT_BOUND_SECONDS: '3' });
    const waits = r.log.filter((l) => l.startsWith('wait '));
    assert.ok(waits.length >= 1, `no wait call: ${JSON.stringify(r.log)}; stderr: ${r.stderr}`);
    for (const w of waits) assert.match(w, /^wait --children all --json --timeout \d+(\.\d+)?$/);
  });
});

test('shows each new TO line once and none missed', async (t) => {
  await t.test('S14 the first call shows every readable TO block of a pane, each with its addressee (S23)', () => {
    const history = '● TO main: READY, three open points\n  1. the bound\n  2. the record\n✻ Brewed for 2s\n\n● TO developer: item 4 settled';
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'done', 3), history }]));
    assert.deepEqual(section(r, 'architect'), [
      '  TO main: READY, three open points', '  1. the bound', '  2. the record', '  TO developer: item 4 settled',
    ], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S15 a later call shows only the blocks written since the previous return', () => {
    const dir = rowDir();
    const one = '● TO main: READY';
    const first = run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: one }]));
    assert.deepEqual(section(first, 'architect'), ['  TO main: READY'], `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, change(
      [{ t: pane('architect', 't16k', 'working', 4), history: one }],
      [{ t: pane('architect', 't16k', 'done', 4), history: `${one}\n✻ Brewed\n● TO main: AGREED` }],
    ));
    assert.deepEqual(section(r, 'architect'), ['  TO main: AGREED'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S16 a block with the same text as an earlier one is shown as new', () => {
    const dir = rowDir();
    const one = '● TO main: READY';
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: one }]));
    const r = run(dir, change(
      [{ t: pane('architect', 't16k', 'working', 4), history: one }],
      [{ t: pane('architect', 't16k', 'done', 4), history: `${one}\n✻ Brewed\n● TO main: READY` }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'architect'), ['  TO main: READY']);
  });

  await t.test('S17 a TO line inside a received message is not the pane\'s own, up to </hc>', () => {
    const history = '❯ <hc from="t16j">FROM main: when done, end with\n  TO main: DONE\n  as your last line.</hc>\n\n  Read 2 files';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'developer'), []);
  });

  await t.test('S17 a received message without </hc> ends at its first blank line; the pane\'s own block after it shows', () => {
    const history = '❯ FROM main: reply with\n  TO main: QUOTED\n\n● TO main: OWN';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: OWN'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S17 a received message ends at its </hc>, also on its own first line, and a block right after it shows', () => {
    const history = [
      '❯ <hc from="t16k">FROM architect: agreed</hc>', '● TO main: AFTER ONE-LINE',
      '❯ <hc from="t16j">FROM main: end with', '  TO main: QUOTED</hc>', '● TO main: AFTER MULTI-LINE',
    ].join('\n');
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: AFTER ONE-LINE', '  TO main: AFTER MULTI-LINE'],
      `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S15 with several blocks shown, a later call shows only the one written after them', () => {
    const dir = rowDir();
    const two = '● TO main: first\n✻ Brewed\n● TO developer: second';
    const first = run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: two }]));
    assert.deepEqual(section(first, 'architect'), ['  TO main: first', '  TO developer: second'], `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: `${two}\n✻ Brewed\n● TO main: third` }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: third'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 when the first shown block no longer matches, only the block in its place is shown, not the ones after it', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: alpha\n✻ Brewed\n● TO main: omega' }]));
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: '● TO main: other\n✻ Brewed\n● TO main: omega' }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: other'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S17 a TO line in indented tool output is not a block', () => {
    const history = '● Bash(cat brief.md)\n  ⎿  read this first\n     TO main: READY\n● Done reading.';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), [], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S18 a block scrolled off the screen is still shown from the history', () => {
    const history = `● TO main: READY, scrolled off\n✻ Brewed\n${Array.from({ length: 80 }, (_, i) => `  line ${i}`).join('\n')}`;
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'done', 3), history, body: '  only recent lines here' }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: READY, scrolled off'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S19 a replacement under the same name shows all its blocks as new and none of the old pane\'s', () => {
    const dir = rowDir();
    const first = run(dir, still([{ t: pane('developer', 't16p', 'done', 3), history: '● TO main: old pane done' }]));
    assert.deepEqual(section(first, 'developer'), ['  TO main: old pane done'], `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still([{ t: pane('developer', 't16z', 'done', 2), history: '● TO main: new pane done' }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: new pane done'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.ok(paneLines(r).includes('== developer t16z ctx 87%: done'), `no line for the replacement:\n${r.stdout}`);
    assert.ok(!r.stdout.includes('old pane done'), 'the old pane\'s block is shown again');
  });

  await t.test('S19 a replacement whose block repeats the old pane\'s text still shows it', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('developer', 't16p', 'done', 3), history: '● TO main: READY' }]));
    const r = run(dir, still([{ t: pane('developer', 't16z', 'done', 2), history: '● TO main: READY' }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: READY'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  for (const [name, lines, expected] of REAL_HISTORIES) {
    await t.test(`S23 real history: ${name}: the block is the pane's message, no more`, () => {
      const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'done', 3), history: lines.join('\n') }]));
      assert.deepEqual(section(r, 'architect'), expected, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    });
  }

  await t.test('S23 a block ends before a tool summary line after a blank line (Called plugin)', () => {
    const history = '● TO main: DONE, sites written\n\n  Called plugin:memory:memory, ran 1 shell command\n\n  later text of the turn';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, sites written'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S23 a block ends before a tool summary line with its (ctrl+o to expand) tail', () => {
    const history = '● TO main: DONE, sites written\n  Searched for 1 pattern, read 1 file (ctrl+o to expand)\n  later text of the turn';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, sites written'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S23 control: a message line that only starts like a tool summary stays in the block', () => {
    const history = '● TO main: DONE, sites written\n  Read 2 files and found the row\n  that the gate names';
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, sites written', '  Read 2 files and found the row', '  that the gate names'],
      `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 real reads in order: full, then a working screen read, then full again: nothing shown twice', () => {
    const dir = rowDir();
    const full = REAL_FULL_READ.join('\n');
    const first = run(dir, still([{ t: pane('architect', 't16k', 'done', 14), history: full }]));
    assert.equal(first.lines[0], 'team-wait: news from architect', `first call:\n${first.stdout}${first.stderr}`);
    const shown = section(first, 'architect');
    assert.ok(shown.length > 0, 'the first call showed no block');
    const second = run(dir, still([{ t: pane('architect', 't16k', 'working', 15), partial: REAL_PARTIAL_READ.lines.join('\n') }]), BOUND);
    atBound(second, 2);
    assert.deepEqual(section(second, 'architect'), [], `a working screen read showed blocks:\n${second.stdout}`);
    // The pane stops at the turn it worked in: a new stop, so news, but no block it showed before.
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 15), history: full }]));
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'architect'), [], `blocks shown again after the screen read:\n${r.stdout}`);
  });

  await t.test('S5 a working pane\'s screen read shows a new block under the last shown one at once; the next full read shows nothing again', () => {
    const dir = rowDir();
    const a = '● TO main: READY, alpha';
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: a }]));
    const screen = screenText({ body: `${a}\n✻ Brewed\n❯ <hc from="t16j">FROM main: go</hc>\n\n● TO main: AGREED, beta` });
    const second = run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screen }]));
    assert.equal(second.lines[0], 'team-wait: news from architect', `stdout:\n${second.stdout}\nstderr:\n${second.stderr}`);
    assert.deepEqual(section(second, 'architect'), ['  TO main: AGREED, beta']);
    atOnce(second);
    const again = run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screen }]), BOUND);
    atBound(again, 2);
    assert.deepEqual(section(again, 'architect'), [], `the same screen read showed the block again:\n${again.stdout}`);
    const full = `${a}\n✻ Brewed\n❯ <hc from="t16j">FROM main: go</hc>\n\n● TO main: AGREED, beta`;
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: full }]));
    assert.deepEqual(section(r, 'architect'), [], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a gap: blocks written before and after one seen on a screen read are shown, that one not again', () => {
    const dir = rowDir();
    const block = (x) => `● TO main: ${x}\n✻ Brewed`;
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: [block('A'), block('B')].join('\n') }]));
    const second = run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screenText({ body: block('C') }) }]));
    assert.deepEqual(section(second, 'architect'), ['  TO main: C'], `second call:\n${second.stdout}${second.stderr}`);
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 5), history: ['A', 'B', 'X', 'C', 'D'].map(block).join('\n') }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: X', '  TO main: D'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a new block that starts with the last shown one\'s text is new and whole, not "(continued)"', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('developer', 't16p', 'done', 3), history: '  TO main: DONE' }]));
    const r = run(dir, still([{ t: pane('developer', 't16p', 'done', 4), history: '  TO main: DONE\n✻ Brewed\n  TO main: DONE, second run.' }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, second run.'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a shown block whose body changed other than by growth shows again alone', () => {
    const dir = rowDir();
    const blocks = (b) => `● TO main: A\n✻ Brewed\n● TO main: B\n  ${b}\n✻ Brewed\n● TO main: C`;
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: blocks('first body') }]));
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: blocks('another body') }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: B', '  another body'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    const third = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: blocks('another body') }]), BOUND);
    atBound(third, 2);
    assert.deepEqual(section(third, 'architect'), [], `the next full read showed blocks again:\n${third.stdout}`);
  });

  await t.test('AC3 a shown block that is not the last one and now holds more lines is new and whole, not "(continued)"', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: A\n✻ Brewed\n● TO main: B' }]));
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: '● TO main: A\n  more\n✻ Brewed\n● TO main: B' }]));
    assert.deepEqual(section(r, 'architect'), ['  TO main: A', '  more'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a last line that grew in place shows its new words (none missed)', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('architect', 't16k', 'working', 3), history: '● TO main: READY with points' }]));
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: READY with points and more' }]));
    assert.ok(section(r, 'architect').includes('  TO main: READY with points and more'), `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a block that grew on a screen read shows its new lines once, not again at the next screen read', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: A' }]));
    const screen = screenText({ body: '● TO main: A\n  a line A grew' });
    const second = run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screen }]));
    assert.deepEqual(section(second, 'architect'), ['  (continued) TO main: A', '  a line A grew'], `second call:\n${second.stdout}${second.stderr}`);
    const r = run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screen }]), BOUND);
    atBound(r, 2);
    assert.deepEqual(section(r, 'architect'), [], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S23 each tool summary form ends a block: Wrote, Edited, Listed, Fetched, Updated, Created, Read, ran, Searched for, Called', () => {
    const summaries = ['Wrote 1 file', 'Edited 2 files', 'Listed 1 directory', 'Fetched 1 url', 'Updated 1 todo', 'Created 1 file',
      'Read 3 files', 'Read 1 file, ran 2 shell commands', 'Searched for 2 patterns', 'Called plugin:x:y'];
    for (const summary of summaries) {
      const history = `● TO main: DONE\n  ${summary}\n  later text of the turn`;
      const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
      assert.deepEqual(section(r, 'developer'), ['  TO main: DONE'], `"${summary}"; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    }
  });

  await t.test('AC3 a grown last block shows only its new lines under "(continued)", after another block', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('architect', 't16k', 'working', 3), history: '● TO main: A\n✻ Brewed\n● TO main: B' }]));
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: A\n✻ Brewed\n● TO main: B\n  a line B grew' }]));
    assert.deepEqual(section(r, 'architect'), ['  (continued) TO main: B', '  a line B grew'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S23 a block ends before a bare ❯ prompt line and before a ⎿ line, with no other end line before them', () => {
    for (const [label, end] of [['bare ❯', '❯'], ['⎿', '  ⎿  Stop hook says: check your reply']]) {
      const history = `● TO main: DONE, sites written\n${end}\n  stray text after it`;
      const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history }]));
      assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, sites written'], `${label}; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    }
  });

  await t.test('AC3 a block\'s trailing blank lines are not printed under its pane', () => {
    const r = run(rowDir(), still([
      { t: pane('architect', 't16k', 'done', 3), history: '● TO main: READY\n\n\n' }, { t: pane('developer', 't16p', 'working', 4) },
    ]));
    const start = r.lines.indexOf('== architect t16k ctx 87%: done');
    assert.notEqual(start, -1, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(r.lines.slice(start + 1, r.lines.indexOf('== developer t16p ctx 87%: working')), ['  TO main: READY']);
  });

  await t.test('AC3 a block re-wrapped at a double space is not shown again', () => {
    const dir = rowDir();
    const first = run(dir, still([{ t: pane('architect', 't16k', 'working', 3), history: '● TO main: one.  two' }]));
    assert.deepEqual(section(first, 'architect'), ['  TO main: one.  two'], `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still([{ t: pane('architect', 't16k', 'working', 3), history: '● TO main: one.\n  two' }]), BOUND);
    atBound(r, 2);
    assert.deepEqual(section(r, 'architect'), []);
  });

  await t.test('AC3 an equal block outweighs a grown one: the shown block matches its equal, the other is new and whole', () => {
    const dir = rowDir();
    run(dir, still([{ t: pane('developer', 't16p', 'done', 3), history: '  TO main: DONE' }]));
    const r = run(dir, still([{ t: pane('developer', 't16p', 'done', 4), history: '  TO main: DONE, second run.\n✻ Brewed\n  TO main: DONE' }]));
    assert.deepEqual(section(r, 'developer'), ['  TO main: DONE, second run.'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('AC3 a screen read that holds only an older shown block changes nothing shown', () => {
    const dir = rowDir();
    const both = '● TO main: A\n✻ Brewed\n● TO main: B';
    run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: both }]));
    atBound(run(dir, still([{ t: pane('architect', 't16k', 'working', 4), partial: screenText({ body: '● TO main: A' }) }]), BOUND), 2);
    // The pane stops at the turn it worked in: a new stop, so news, but no block it showed before.
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 4), history: both }]));
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'architect'), [], 'a block shown before the screen read is shown again');
  });

  await t.test('S23 a block ends before Claude Code\'s working spinner line, whatever its glyph, and before the finished one', () => {
    for (const spinner of [...SPINNERS, '✻ Brewed for 9s · done 11:20', '✶ Worked for 2s · done 11:20']) {
      const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history: `● TO main: READY\n${spinner}\n  later text` }]));
      assert.deepEqual(section(r, 'developer'), ['  TO main: READY'], `"${spinner}"; stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    }
    const control = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 2), history: '● TO main: READY\n  * Checking… (x)\n✻ Brewed for 9s · done 11:20' }]));
    assert.deepEqual(section(control, 'developer'), ['  TO main: READY', '  * Checking… (x)'], `control; stdout:\n${control.stdout}`);
  });

  await t.test('S5 a working pane\'s block under a spinner whose glyph changes between calls is shown once', () => {
    const dir = rowDir();
    const read = (spinner) => [{ t: pane('architect', 't16k', 'working', 4), partial: screenText({ body: '● TO main: READY, alpha', spinner }) }];
    const first = run(dir, still(read(SPINNERS[0])));
    assert.deepEqual(section(first, 'architect'), ['  TO main: READY, alpha'], `first call:\n${first.stdout}${first.stderr}`);
    for (const spinner of SPINNERS.slice(1, 4)) {
      const r = run(dir, still(read(spinner)), BOUND);
      atBound(r, 2);
      assert.deepEqual(section(r, 'architect'), [], `"${spinner}": the block was shown again`);
    }
  });

  await t.test('S20 a pane with no TO block is shown with no lines under it', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 3), ctx: 61 }]));
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 61%: done'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(section(r, 'developer'), []);
  });

  await t.test('S21 the ctx shown is the last ctx N% on the screen', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 3), ctx: 87, body: '  an old line said ctx 12% here' }]));
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: done'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S22 no ctx on the screen shows "ctx unknown", even when the history holds an old one', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 3), ctx: null, history: '  /repo  ◆  ctx 55%  ◆  5h 2%' }]));
    assert.deepEqual(paneLines(r), ['== developer t16p ctx unknown: done'], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S23 a block ends at ✻, ❯, ●, a rule or the next TO line, and runs to the history\'s end otherwise', () => {
    const history = [
      '● TO main: one', '  more of one', '✻ Brewed for 2s',
      '  TO architect: two', '❯ a typed prompt', '',
      '● TO developer: three', '● Bash(ls)',
      '  TO main: four', '─'.repeat(10),
      '  TO main: five', '  TO main: six', '  last of six',
    ].join('\n');
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'done', 3), history }]));
    assert.deepEqual(section(r, 'architect'), [
      '  TO main: one', '  more of one', '  TO architect: two', '  TO developer: three', '  TO main: four',
      '  TO main: five', '  TO main: six', '  last of six',
    ], `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('a block that grew since the previous return shows only its new lines under "(continued)"', () => {
    const dir = rowDir();
    const first = run(dir, still([{ t: pane('architect', 't16k', 'working', 3), history: '● TO main: READY with points' }]));
    assert.deepEqual(section(first, 'architect'), ['  TO main: READY with points'], `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still([{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: READY with points\n  1. the bound' }]));
    assert.deepEqual(section(r, 'architect'), ['  (continued) TO main: READY with points', '  1. the bound'],
      `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('a failed read leaves the pane unread: ctx unknown, hc\'s status, no stop, no blocks, no news, record kept', () => {
    const failures = {
      'a non-zero exit': { stderr: 'terminal busy', exit: 1 },
      'a non-zero exit with a text in its JSON': { stdout: JSON.stringify({ complete: true, how: 'stitched', text: 'ctx 50%' }), exit: 1 },
      'unparsable JSON': { stdout: 'not json at all' },
      'no text string': { stdout: JSON.stringify({ complete: true, how: 'stitched' }) },
    };
    for (const [how, readFail] of Object.entries(failures)) {
      const dir = rowDir();
      const history = '● TO main: DONE, sites written';
      const unread = run(dir, still([{ t: pane('developer', 't16p', 'done', 5), history, readFail }]), BOUND);
      atBound(unread, 2);
      assert.deepEqual(paneLines(unread), ['== developer t16p ctx unknown: done'], `${how}; stdout:\n${unread.stdout}`);
      assert.deepEqual(section(unread, 'developer'), [], `${how}: blocks shown from an unread pane`);
      const read = run(dir, still([{ t: pane('developer', 't16p', 'done', 5), history }]));
      assert.equal(read.lines[0], 'team-wait: news from developer', `${how}, next call with the read working:\n${read.stdout}${read.stderr}`);
      assert.deepEqual(section(read, 'developer'), ['  TO main: DONE, sites written'], `${how}: the block was marked shown while unread`);
      atOnce(read);
    }
  });

  await t.test('S31 a pane closed between calls is shown gone once, last, then no longer listed', () => {
    const dir = rowDir();
    const architect = { t: pane('architect', 't16k', 'working', 9) };
    const first = run(dir, still([{ t: pane('tester', 't16q', 'done', 3) }, architect]));
    assert.equal(first.lines[0], 'team-wait: news from tester', `first call:\n${first.stdout}${first.stderr}`);
    const r = run(dir, still([architect]));
    const lines = paneLines(r);
    assert.equal(lines[0], '== architect t16k ctx 87%: working', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.match(lines.at(-1) ?? '', /^== tester t16q ctx (\d+%|unknown): gone$/);
    assert.equal(r.lines[0], 'team-wait: news from tester');
    const third = run(dir, still([architect]), BOUND);
    atBound(third, 2);
    assert.deepEqual(paneLines(third), ['== architect t16k ctx 87%: working']);
  });

  await t.test('the record is one file per scope and main: noscope without HC_SCOPE, and another scope starts clean', () => {
    const dir = rowDir();
    const panes = [{ t: pane('architect', 't16k', 'done', 3), history: '● TO main: READY' }];
    run(dir, still(panes));
    assert.ok(existsSync(join(dir, 'state', `noscope-${MAIN}.json`)), 'no record noscope-t16j.json in the state dir');
    const one = run(dir, still(panes), { HC_SCOPE: 'alpha' });
    assert.deepEqual(section(one, 'architect'), ['  TO main: READY'], `scope alpha:\n${one.stdout}${one.stderr}`);
    assert.ok(existsSync(join(dir, 'state', `alpha-${MAIN}.json`)), 'no record alpha-t16j.json in the state dir');
    const two = run(dir, still(panes), { HC_SCOPE: 'beta' });
    assert.deepEqual(section(two, 'architect'), ['  TO main: READY'], `scope beta:\n${two.stdout}${two.stderr}`);
  });
});

test('a pane with a shell running is shown working', async (t) => {
  await t.test('S9 done with "1 shell still running" on its screen: no news, shown working', () => {
    const r = run(rowDir(), change(
      [{ t: pane('developer', 't16p', 'working', 4) }, { t: pane('architect', 't16k', 'working', 9) }],
      [{ t: pane('developer', 't16p', 'done', 5), shell: '1 shell still running' }, { t: pane('architect', 't16k', 'working', 9) }],
    ), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: working', '== architect t16k ctx 87%: working']);
  });

  await t.test('S9 "2 shells still running" also keeps it working', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 5), shell: '2 shells still running' }]), BOUND);
    atBound(r, 2);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: working']);
  });

  await t.test('S9 a shell line only in the history, not on the screen, does not keep it working', () => {
    const r = run(rowDir(), still([{ t: pane('developer', 't16p', 'done', 5), history: '  ⏵⏵ auto mode on · 1 shell still running' }]));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: done']);
    atOnce(r);
  });

  await t.test('S10 the shell ends: returns at once, shown done', () => {
    const r = run(rowDir(), change(
      [{ t: pane('developer', 't16p', 'done', 5), shell: '1 shell still running' }],
      [{ t: pane('developer', 't16p', 'done', 5) }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: done']);
    atOnce(r);
  });

  await t.test('S27 a new TO block and an ended turn with a shell running: returns at once with the block, shown working', () => {
    const r = run(rowDir(), change(
      [{ t: pane('developer', 't16p', 'working', 4) }],
      [{ t: pane('developer', 't16p', 'done', 5), shell: '1 shell still running', history: '● TO main: build started' }],
    ));
    assert.equal(r.lines[0], 'team-wait: news from developer', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.deepEqual(paneLines(r), ['== developer t16p ctx 87%: working']);
    assert.deepEqual(section(r, 'developer'), ['  TO main: build started']);
    atOnce(r);
  });
});

/** A folder holding an hc that is a link to (or copy of) node: found, it runs, and `ls --json` fails in it. */
function hcFolder(sub = '') {
  const dir = join(mkdtempSync(join(WORK, 'hc-')), sub);
  mkdirSync(dir, { recursive: true });
  const target = join(dir, process.platform === 'win32' ? 'hc.exe' : 'hc');
  try { linkSync(process.execPath, target); } catch { copyFileSync(process.execPath, target); }
  return dir;
}

test('runs from the plugin and the skill names it', async (t) => {
  await t.test('S24 the command ships in the skill folder and imports only node: built-ins', () => {
    assert.ok(existsSync(SCRIPT), 'team-wait.mjs is not in the skill folder');
    const source = readFileSync(SCRIPT, 'utf8');
    const specifiers = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2]);
    assert.ok(specifiers.length > 0, 'no import found');
    assert.deepEqual(specifiers.filter((s) => !s.startsWith('node:')), []);
  });

  await t.test('S24 hc on PATH is found when TEAM_WAIT_HC is not set', () => {
    const r = run(rowDir(), still([]), { TEAM_WAIT_HC: undefined, PATH: hcFolder(), LOCALAPPDATA: mkdtempSync(join(WORK, 'empty-')) });
    assert.match(r.stderr.split(/\r?\n/)[0], /^team-wait: hc ls failed: /, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S25 hc only at LOCALAPPDATA/Programs/herdr-core is found', () => {
    const local = mkdtempSync(join(WORK, 'local-'));
    const target = join(local, 'Programs', 'herdr-core');
    mkdirSync(target, { recursive: true });
    const exe = join(target, 'hc.exe');
    try { linkSync(process.execPath, exe); } catch { copyFileSync(process.execPath, exe); }
    const r = run(rowDir(), still([]), { TEAM_WAIT_HC: undefined, PATH: mkdtempSync(join(WORK, 'empty-')), LOCALAPPDATA: local });
    assert.match(r.stderr.split(/\r?\n/)[0], /^team-wait: hc ls failed: /, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('TEAM_WAIT_HC wins over an hc on PATH', () => {
    const r = run(rowDir(), still([{ t: pane('architect', 't16k', 'done', 3) }]), { PATH: hcFolder() });
    assert.equal(r.lines[0], 'team-wait: news from architect', `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
  });

  await t.test('S32 hc nowhere: exit 2 at once naming each place looked, never "no pane running"', () => {
    const r = run(rowDir(), still([]), {
      TEAM_WAIT_HC: undefined, PATH: mkdtempSync(join(WORK, 'empty-')), LOCALAPPDATA: mkdtempSync(join(WORK, 'empty-')),
    });
    const line = r.stderr.split(/\r?\n/)[0];
    assert.match(line, /^team-wait: hc not found; looked in: [^;]+; [^;]+; [^;]+$/, `stderr:\n${r.stderr}\nstdout:\n${r.stdout}`);
    assert.match(line, /herdr-core/);
    assert.equal(r.status, 2);
    assert.ok(!r.stdout.includes('no pane running'), 'reads as "no pane running"');
    atOnce(r);
  });

  await t.test('S33 outside a herdr terminal: exit 2 at once, never "no pane running"', () => {
    const r = run(rowDir(), still([]), { HC_TERMINAL_ID: undefined });
    assert.equal(r.stderr.split(/\r?\n/)[0], 'team-wait: runs only in the product owner\'s herdr terminal (HC_TERMINAL_ID is not set)',
      `stderr:\n${r.stderr}\nstdout:\n${r.stdout}`);
    assert.equal(r.status, 2);
    assert.ok(!r.stdout.includes('no pane running'), 'reads as "no pane running"');
    atOnce(r);
  });

  await t.test('S26 the skill tells the product owner to wait with the command, in the foreground, not with hc wait', () => {
    const skill = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    assert.ok(skill.includes('node "${CLAUDE_SKILL_DIR}/team-wait.mjs"'), 'SKILL.md does not give the call');
    assert.ok(skill.includes('600000'), 'SKILL.md does not give the Bash timeout 600000');
    assert.ok(skill.includes('never with `run_in_background`'), 'SKILL.md does not forbid run_in_background');
    assert.ok(!skill.includes('waits with `hc wait --children any`'), 'SKILL.md still says to wait with hc wait --children any');
    assert.ok(!skill.includes('so the pane is its child and `hc wait --children` reports on it'), 'SKILL.md still says hc wait reports on a pane');
  });

  await t.test('importing the command runs nothing: only running it as a file starts the wait', () => {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(new URL('./team-wait.mjs', import.meta.url).href)});`], {
      encoding: 'utf8', timeout: 30000, env: envWith({}),
    });
    assert.equal(`${r.stdout}${r.stderr}`, '', 'importing it wrote output');
    assert.equal(r.status, 0);
  });

  await t.test('S24 the README names the command among the delivery plugin\'s needs and lists its test file', () => {
    const readme = readFileSync(join(SKILL_DIR, '..', '..', '..', '..', 'README.md'), 'utf8');
    const needs = readme.split(/\r?\n/).find((l) => l.startsWith('| `delivery` |') && l.includes('Node.js')) ?? '';
    assert.ok(needs.includes('`team-wait.mjs`'), `the delivery row of the needs table does not name team-wait.mjs: ${needs}`);
    assert.ok(readme.includes('plugins/delivery/skills/delivering-a-story/team-wait.test.mjs'), 'the README\'s test command leaves out team-wait.test.mjs');
  });

  await t.test('the README\'s newest delivery upgrade note is the plugin\'s version', () => {
    const readme = readFileSync(join(SKILL_DIR, '..', '..', '..', '..', 'README.md'), 'utf8');
    const { version } = JSON.parse(readFileSync(join(SKILL_DIR, '..', '..', '.claude-plugin', 'plugin.json'), 'utf8'));
    const notes = [...readme.matchAll(/\*\*Upgrading to delivery (\d+)\.(\d+)\.(\d+):\*\*/g)].map((m) => m.slice(1).map(Number));
    notes.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    assert.equal(notes.at(-1)?.join('.'), version);
  });
});
