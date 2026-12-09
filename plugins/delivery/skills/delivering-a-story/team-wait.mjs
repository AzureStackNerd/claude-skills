#!/usr/bin/env node
// team-wait: the product owner's one wait on every herdr pane its session started. It comes back in the foreground,
// at once on news (a pane stopped, wrote a new `TO <pane>:` message, blocked, hit an error, exited or went away, or a
// message reached the product owner) and otherwise at its bound, and lists each pane with its status, its context
// left and every `TO <pane>:` message it wrote since the previous return. Run it as
// `node "${CLAUDE_SKILL_DIR}/team-wait.mjs"`, with no arguments. Exit 0 for every return, 2 for an error.
//
// Seams: TEAM_WAIT_HC (a script run with node in place of hc), TEAM_WAIT_BOUND_SECONDS (480),
// TEAM_WAIT_TICK_SECONDS (5), TEAM_WAIT_STATE_DIR (where the record of what a return showed is kept).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_BOUND_SECONDS = 480;
export const DEFAULT_TICK_SECONDS = 5;

/**
 * Where hc is, in the order the command looks: env TEAM_WAIT_HC (run with node), then hc on PATH, then the herdr
 * install path under LOCALAPPDATA. Returns { file, viaNode } or { places } naming each place looked in.
 */
export function findHc(env = process.env, platform = process.platform, exists = existsSync) {
  const places = [];
  if (env.TEAM_WAIT_HC) {
    if (exists(env.TEAM_WAIT_HC)) return { file: env.TEAM_WAIT_HC, viaNode: true };
    places.push(`TEAM_WAIT_HC=${env.TEAM_WAIT_HC}`);
  } else {
    places.push('TEAM_WAIT_HC (not set)');
  }
  const exe = platform === 'win32' ? 'hc.exe' : 'hc';
  const pathValue = env.PATH ?? env.Path ?? '';
  for (const dir of pathValue.split(delimiter).filter(Boolean)) {
    const file = join(dir, exe);
    if (exists(file)) return { file, viaNode: false };
  }
  places.push(`${exe} on PATH`);
  if (env.LOCALAPPDATA) {
    const file = join(env.LOCALAPPDATA, 'Programs', 'herdr-core', 'hc.exe');
    if (exists(file)) return { file, viaNode: false };
    places.push(file);
  } else {
    places.push('%LOCALAPPDATA%/Programs/herdr-core/hc.exe (LOCALAPPDATA is not set)');
  }
  return { places };
}

/** The last `ctx N%` on a pane's visible screen, else null (S21, S22). */
export function contextLeft(screen) {
  const all = [...String(screen ?? '').matchAll(/ctx (\d+)%/g)];
  return all.length ? Number(all.at(-1)[1]) : null;
}

/** Whether a pane's visible screen says a background shell it started still runs (S9, S10). */
export function shellRunning(screen) {
  return /\d+ shells? still running/.test(String(screen ?? ''));
}

const TO_START = /^(?:● | {0,2})TO ([a-z0-9_-]+):/;
const RULE = /^\s*─{10}/;
const SUMMARY_PART = String.raw`(?:(?:[Rr]ead|[Rr]an|[Ss]earched for|[Ww]rote|[Ee]dited|[Ll]isted|[Ff]etched|[Uu]pdated|[Cc]reated) \d+ [a-z]+(?: [a-z]+)?|[Cc]alled \S+)`;
/** A whole line Claude Code draws to sum up tool calls: `  Read 1 file, ran 8 shell commands (ctrl+o to expand)`. */
const SUMMARY = new RegExp(String.raw`^ {0,2}${SUMMARY_PART}(?:, ${SUMMARY_PART})*(?: \(ctrl\+o to expand\))?$`);
/**
 * A turn status line, by its shape, since the working spinner's glyph cycles: the finished `✻ Brewed for 9s · done
 * 11:20` and the working `* Boondoggling… (6s · ↓ 312 tokens)`, also drawn with `✶`, `✢` or `·`.
 */
const STATUS_LINE = /^[^\s\p{L}\p{N}] \p{Lu}\p{L}*(?: for \d|…)/u;

/**
 * Whether a line ends a TO block: a line starting `✻ ` or any turn status line, a prompt (`❯`), a reply or tool call (`● `), a hook (`∷ `),
 * tool output or a hook's answer (`⎿` after any spaces), a tool summary line, or a rule. A blank line never does.
 */
function endsBlock(line) {
  return (
    line.startsWith('✻ ') ||
    STATUS_LINE.test(line) ||
    line.startsWith('❯') ||
    line.startsWith('● ') ||
    line.startsWith('∷ ') ||
    /^\s*⎿/.test(line) ||
    SUMMARY.test(line) ||
    RULE.test(line)
  );
}

/** A block line as shown: a leading `● ` and leading spaces removed, trailing spaces trimmed. */
function cleanLine(line) {
  return line.replace(/^● /, '').trim();
}

/**
 * The pane's own `TO <pane>:` blocks in a history, in order: { to, lines }. A block starts at a TO line at the margin
 * and ends before an end line (endsBlock), another TO line, or the history's end; trailing blank lines are dropped.
 * A received message (from a line starting `❯ ` up to the one holding `</hc>`, or the first blank line) is skipped,
 * so a brief quoting `TO main:` is not the pane's own (S17).
 */
export function parseBlocks(history) {
  const blocks = [];
  let block = null;
  let received = false;
  const close = () => {
    if (block) {
      while (block.lines.length > 1 && block.lines.at(-1) === '') block.lines.pop();
      blocks.push(block);
      block = null;
    }
  };
  for (const raw of String(history ?? '').split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (received) {
      if (line.includes('</hc>') || line === '') received = false;
      continue;
    }
    const start = TO_START.exec(line);
    if (start) {
      close();
      block = { to: start[1], lines: [cleanLine(line)] };
      continue;
    }
    if (line.startsWith('❯ ')) {
      close();
      if (!line.includes('</hc>')) received = true;
      continue;
    }
    if (block && endsBlock(line)) {
      close();
      continue;
    }
    if (block) block.lines.push(cleanLine(line));
  }
  close();
  return blocks;
}

/** A block's text for comparing: its lines joined, whitespace collapsed, so a terminal re-wrap changes nothing. */
export function blockText(lines) {
  return lines.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Which blocks of a read are new against the shown list, by an order-preserving match: the heaviest common
 * subsequence, where a pair weighs 2 when the texts are equal and 1 when the shown entry is the shown list's last and
 * the block's text starts with it (it grew). A gap (a block scrolled off between two calls) or one changed block
 * leaves only those blocks unmatched; equal text matches the earliest block, so a later repeat is new (S16).
 * Returns { items: [{ block, newLines }] in history order, newLines null for a whole new block, grown: the grown
 * block's text or null }.
 */
export function newBlocks(current, shown) {
  const texts = current.map((b) => blockText(b.lines));
  const n = texts.length;
  const k = shown.length;
  const weight = (i, j) => {
    if (texts[i] === shown[j]) return 2;
    return j === k - 1 && texts[i].startsWith(shown[j]) ? 1 : 0;
  };
  const best = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= k; j += 1) {
      const w = weight(i - 1, j - 1);
      best[i][j] = Math.max(best[i - 1][j], best[i][j - 1], w > 0 ? best[i - 1][j - 1] + w : 0);
    }
  }
  const matched = new Map();
  for (let i = n, j = k; i > 0 && j > 0; ) {
    if (best[i - 1][j] === best[i][j]) i -= 1;
    else if (best[i][j - 1] === best[i][j]) j -= 1;
    else {
      matched.set(i - 1, j - 1);
      i -= 1;
      j -= 1;
    }
  }
  const items = [];
  let grown = null;
  current.forEach((block, i) => {
    if (!matched.has(i)) {
      items.push({ block, newLines: null });
      return;
    }
    const was = shown[matched.get(i)];
    if (texts[i] === was) return;
    let cut = 1;
    while (cut < block.lines.length && blockText(block.lines.slice(0, cut)).length < was.length) cut += 1;
    // A line that grew in place (more words on the last shown line) is shown again whole.
    if (blockText(block.lines.slice(0, cut)).length > was.length) cut -= 1;
    const newLines = block.lines.slice(cut);
    grown = texts[i];
    if (newLines.length > 0) items.push({ block, newLines });
  });
  return { items, grown };
}

/**
 * The shown list after this read: a full read's blocks, which hold everything shown, in history order; after a
 * screen read the list stays, its grown last entry replaced and every new block appended, so it never shrinks.
 */
export function nextShown(shown, current, found, complete) {
  const texts = current.map((b) => blockText(b.lines));
  if (complete) return texts;
  const next = found.grown === null ? [...shown] : [...shown.slice(0, -1), found.grown];
  for (const item of found.items) if (item.newLines === null) next.push(blockText(item.block.lines));
  return next;
}

/**
 * A pane's status to show and whether it is a stop to report: `working` and `done` with a shell running are no stop;
 * `done` at turn 0 is `idle, no task yet`, no stop; an exit (state other than live) is `exited`; `done`, `blocked`,
 * `error` and any other value hc gives are stops, shown as hc's own value.
 */
export function judge(terminal, screen) {
  if (terminal.state && terminal.state !== 'live') return { status: 'exited', stop: true };
  const status = terminal.status ?? 'unknown';
  if (status === 'working') return { status, stop: false };
  if (status === 'done') {
    if (shellRunning(screen)) return { status: 'working', stop: false };
    if (Number(terminal.turn) === 0) return { status: 'idle, no task yet', stop: false };
  }
  return { status, stop: true };
}

/**
 * The key a stop is reported under: `turn:status`; for a `blocked` or `error` pane also `status_ms` and `status.msg`
 * of `hc get <name> --json`, which stay put while one dialog is open and tell a second dialog from the first, also
 * between two calls. A failed get keeps the reported key at the same turn and status, so it is never news by itself.
 */
function stopKey(hc, terminal, status, reported) {
  const base = `${terminal.turn ?? ''}:${status}`;
  if (status !== 'blocked' && status !== 'error') return base;
  const detail = statusDetail(hc, terminal.name ?? terminal.address);
  if (detail !== null) return `${base}:${detail}`;
  return reported && (reported === base || reported.startsWith(`${base}:`)) ? reported : base;
}

/** `status_ms:status.msg` from `hc get <name> --json`, or null when the call fails or carries neither field. */
function statusDetail(hc, name) {
  const result = hc(['get', name, '--json']);
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout);
    const ms = parsed?.status_ms;
    const msg = parsed?.status?.msg;
    if (ms === undefined && msg === undefined) return null;
    return `${ms ?? ''}:${msg ?? ''}`;
  } catch {
    return null;
  }
}

function sleepSeconds(seconds) {
  if (seconds > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.round(seconds * 1000));
}

function seconds(value, fallback) {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) && n > 0 ? n : fallback;
}

/** A number of seconds as hc's --timeout takes it: no more than three decimals, no trailing zeros. */
function timeoutArg(value) {
  return String(Number(value.toFixed(3)));
}

class HcError extends Error {}

function makeHc(found) {
  return (args) => {
    const command = found.viaNode ? process.execPath : found.file;
    const argv = found.viaNode ? [found.file, ...args] : args;
    const result = spawnSync(command, argv, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
    return { code: result.status ?? 1, stdout: result.stdout ?? '', stderr: (result.stderr ?? '') || String(result.error?.message ?? '') };
  };
}

function listTerminals(hc, args) {
  const result = hc(args);
  let parsed = null;
  if (result.code === 0) {
    try {
      parsed = JSON.parse(result.stdout);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || !Array.isArray(parsed.terminals)) {
    throw new HcError(`team-wait: hc ls failed: ${(result.stderr || result.stdout).trim()}`);
  }
  return parsed.terminals;
}

/**
 * A pane's screen (lines 0) or history from `hc read --json`: { text, complete }, where complete is true only for a
 * full history (a working pane answers only its screen, complete false); null when the read failed.
 */
function readText(hc, name, lines) {
  const result = hc(['read', name, '--lines', String(lines), '--json']);
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout);
    return parsed && typeof parsed.text === 'string' ? { text: parsed.text, complete: parsed.complete === true } : null;
  } catch {
    return null;
  }
}

/** One pass: every pane of the session, read and judged against the record. */
function readPanes(hc, terminalId, record) {
  const live = listTerminals(hc, ['ls', '--json']);
  const all = listTerminals(hc, ['ls', '--all', '--json']);
  const mine = (t) => t.parent === terminalId && t.agent === 'claude-code';
  const order = [];
  const seen = new Set();
  for (const t of [...live, ...all]) {
    if (mine(t) && !seen.has(t.address)) {
      seen.add(t.address);
      order.push(t);
    }
  }
  const byAddress = new Map(all.map((t) => [t.address, t]));
  for (const t of live) if (!byAddress.has(t.address)) byAddress.set(t.address, t);
  const panes = order.map((listed) => {
    const terminal = { ...listed, ...(byAddress.get(listed.address) ?? {}) };
    const name = terminal.name ?? terminal.address;
    const exited = terminal.state && terminal.state !== 'live';
    const screen = exited ? null : readText(hc, name, 0);
    const history = exited ? null : readText(hc, name, 10000);
    const before = record.panes[terminal.address];
    if (!exited && (screen === null || history === null)) {
      // An unread pane: no stop judged, nothing marked shown, its record entry kept.
      return {
        address: terminal.address,
        name,
        ctx: null,
        status: terminal.status ?? 'unknown',
        key: null,
        news: false,
        items: [],
        shown: before?.shown ?? [],
        previousStop: before?.stop ?? null,
      };
    }
    const { status, stop } = judge(terminal, screen?.text);
    const key = stop ? stopKey(hc, terminal, status, before?.stop ?? null) : null;
    const stopNews = stop && (!before || before.stop !== key);
    // Seen out of a stop: its reported stop is cleared, so entering the same stop again (a second dialog) is news.
    if (!stop && before) before.stop = null;
    const shownBefore = before?.shown ?? [];
    const blocks = history === null ? [] : parseBlocks(history.text);
    const found = history === null ? { items: [], grown: null } : newBlocks(blocks, shownBefore);
    return {
      address: terminal.address,
      name,
      ctx: screen === null ? null : contextLeft(screen.text),
      status,
      key,
      news: stopNews || found.items.length > 0,
      items: found.items,
      shown: history === null ? shownBefore : nextShown(shownBefore, blocks, found, history.complete),
      previousStop: before?.stop ?? null,
    };
  });
  const listed = new Set(all.map((t) => t.address));
  for (const t of live) listed.add(t.address);
  const gone = Object.entries(record.panes)
    .filter(([address]) => !listed.has(address))
    .map(([address, entry]) => ({ address, name: entry.name ?? address, ctx: null, status: 'gone', news: true, items: [] }));
  const names = new Map([...all, ...live].map((t) => [t.address, t.name ?? t.address]));
  return { panes, gone, names };
}

function paneLines(pane) {
  const ctx = pane.ctx === null ? 'ctx unknown' : `ctx ${pane.ctx}%`;
  const out = [`== ${pane.name} ${pane.address} ${ctx}: ${pane.status}`];
  for (const { block, newLines } of pane.items) {
    if (newLines !== null) out.push(`  (continued) ${block.lines[0]}`);
    for (const line of newLines ?? block.lines) out.push(`  ${line}`.trimEnd());
  }
  return out;
}

/** The return's text: its first line (or two), then every pane in hc ls order, gone panes last. */
export function render({ message, panes, gone, bound }) {
  const lines = [];
  if (message) lines.push(`team-wait: a message waits for you from ${message}`);
  const news = [...panes, ...gone].filter((p) => p.news).map((p) => p.name);
  if (news.length) lines.push(`team-wait: news from ${news.join(', ')}`);
  if (!message && !news.length) lines.push(`team-wait: nothing new after ${bound} s`);
  for (const pane of [...panes, ...gone]) lines.push(...paneLines(pane));
  return `${lines.join('\n')}\n`;
}

function recordFile(env) {
  const dir = env.TEAM_WAIT_STATE_DIR || join(tmpdir(), 'team-wait');
  return { dir, file: join(dir, `${env.HC_SCOPE || 'noscope'}-${env.HC_TERMINAL_ID}.json`) };
}

function loadRecord(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed && typeof parsed.panes === 'object' && parsed.panes !== null) return parsed;
  } catch {
    // no record: the first call of the session
  }
  return { panes: {} };
}

function saveRecord(where, panes) {
  const record = { panes: {} };
  for (const pane of panes) {
    record.panes[pane.address] = { name: pane.name, stop: pane.key ?? pane.previousStop, shown: pane.shown };
  }
  mkdirSync(where.dir, { recursive: true });
  writeFileSync(where.file, `${JSON.stringify(record, null, 2)}\n`);
}

/** The wait itself; returns the exit code. */
export function main(env = process.env, stdout = process.stdout, stderr = process.stderr) {
  const terminalId = env.HC_TERMINAL_ID;
  if (!terminalId) {
    stderr.write("team-wait: runs only in the product owner's herdr terminal (HC_TERMINAL_ID is not set)\n");
    return 2;
  }
  const found = findHc(env);
  if (!found.file) {
    stderr.write(`team-wait: hc not found; looked in: ${found.places.join('; ')}\n`);
    return 2;
  }
  const hc = makeHc(found);
  const bound = seconds(env.TEAM_WAIT_BOUND_SECONDS, DEFAULT_BOUND_SECONDS);
  const tick = seconds(env.TEAM_WAIT_TICK_SECONDS, DEFAULT_TICK_SECONDS);
  const where = recordFile(env);
  const record = loadRecord(where.file);
  const start = Date.now();
  let longestPass = 0;
  let message = null;
  try {
    for (;;) {
      const passStart = Date.now();
      const { panes, gone, names } = readPanes(hc, terminalId, record);
      longestPass = Math.max(longestPass, (Date.now() - passStart) / 1000);
      if (!panes.length && !gone.length) {
        if (message) stdout.write(`team-wait: a message waits for you from ${message}\n`);
        stdout.write('team-wait: no pane running\n');
        saveRecord(where, []);
        return 0;
      }
      const remaining = bound - (Date.now() - start) / 1000 - longestPass;
      if (message || [...panes, ...gone].some((p) => p.news) || remaining <= 0) {
        stdout.write(render({ message, panes, gone, bound }));
        saveRecord(where, panes);
        return 0;
      }
      const wait = Math.min(tick, remaining);
      const waitStart = Date.now();
      const result = hc(['wait', '--children', 'all', '--json', '--timeout', timeoutArg(wait)]);
      try {
        const answer = JSON.parse(result.stdout);
        if (answer && answer.reason === 'message') {
          message = answer.from ? (answer.from === terminalId ? 'your own terminal' : (names.get(answer.from) ?? answer.from)) : 'your own terminal';
          continue;
        }
      } catch {
        // any other answer only ends the tick
      }
      sleepSeconds(wait - (Date.now() - waitStart) / 1000);
    }
  } catch (error) {
    if (error instanceof HcError) {
      stderr.write(`${error.message}\n`);
      return 2;
    }
    throw error;
  }
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
const sameFile = process.platform === 'win32' ? invoked.toLowerCase() === import.meta.url.toLowerCase() : invoked === import.meta.url;
if (sameFile) process.exitCode = main();
