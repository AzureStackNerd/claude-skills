#!/usr/bin/env node
// team-mode: which way the delivery team runs, from what this machine has. The product owner runs it before any role
// starts, as `node "${CLAUDE_SKILL_DIR}/team-mode.mjs"`, with no arguments (SKILL.md, "Which way the team runs").
//
// It prints exactly two lines and exits 0 in every case:
//   line 1: `panes` (herdr's hc found and this session runs in a herdr terminal) or `session` (otherwise);
//   line 2: the reason, from what it found.
// hc is looked for first, the way team-wait.mjs looks (findHc: TEAM_WAIT_HC, then hc on PATH, then the herdr install
// path under LOCALAPPDATA); then HC_TERMINAL_ID, where an empty value counts as not set, as in team-wait.mjs.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findHc } from './team-wait.mjs';

/** The two lines for an environment: [`panes` or `session`, the reason]. */
export function teamMode(env = process.env, platform = process.platform, exists = undefined) {
  const found = findHc(env, platform, exists); // undefined takes findHc's own default (existsSync)
  if (!found.file) return ['session', `hc not found; looked in: ${found.places.join('; ')}`];
  const terminalId = env.HC_TERMINAL_ID;
  if (!terminalId) {
    return ['session', `hc found at ${found.file}, but this session is not in a herdr terminal (HC_TERMINAL_ID is not set)`];
  }
  return ['panes', `hc found at ${found.file} and this session runs in herdr terminal ${terminalId}`];
}

/** A path with every link resolved, or null when it cannot be resolved. */
function real(path) {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

// Run as a command, not imported: compare the two paths with links resolved, since Node keeps the typed path in
// process.argv[1] (a junction or symlink stays as typed) but gives import.meta.url the real one.
const invoked = process.argv[1] ? real(process.argv[1]) : null;
if (invoked && invoked === real(fileURLToPath(import.meta.url))) process.stdout.write(`${teamMode().join('\n')}\n`);
