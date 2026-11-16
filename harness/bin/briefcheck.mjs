#!/usr/bin/env node
// Launch check for agent briefs (P2-126): refuses an Agent launch of a builder, verifier, director or editor whose prompt has
// no fresh brief stamp from `task.mjs brief`. Logic in brief_lib.mjs checkLaunch.
//
//   As a Claude Code PreToolUse hook (matcher "Agent|Task"; entry in harness/design/BRIEF_HOOK_PROPOSAL.md): reads the hook
//   JSON on stdin; exit 0 lets the launch through, exit 2 refuses it with the reason on stderr (shown to the orchestrator).
//   By hand, to test a prompt before a launch:
//     node harness/bin/briefcheck.mjs --prompt <file> --agent builder     prints ok or the refusal (exit 0 or 2)
//     node harness/bin/briefcheck.mjs --help
// Fresh means: the stamp names this agent's role, the digest block in the prompt is unchanged (its hash is the stamp's), the
// stamp is under maxAgeHours old (harness/data/brief_digest.json) and a digest built now from the registry has the same hash.
// A check that cannot load the rules lets the launch through with a note: a broken checker never stops the loop.
import fs from 'node:fs';
import { ROOT, PATHS, parseArgs } from './lib.mjs';
import { checkLaunch, loadContext } from './brief_lib.mjs';

const USAGE = 'usage: node harness/bin/briefcheck.mjs  (PreToolUse hook: the hook JSON on stdin)\n       node harness/bin/briefcheck.mjs --prompt <file> --agent builder|verifier|director|editor';

const load = () => loadContext(ROOT, { backlogFile: PATHS.backlog });

function decide(input) {
  let r;
  try { r = checkLaunch(input, load); } catch (e) { r = { allow: true, why: `briefcheck error (${e.message}); let through` }; }
  return r;
}

const argv = process.argv.slice(2);
if (argv.length) {
  const args = parseArgs(argv);
  const unknown = Object.keys(args).filter((k) => k !== '_' && !['prompt', 'agent', 'help'].includes(k));
  if (args.help) { console.log(USAGE); process.exit(0); }
  if (unknown.length || args._.length || !args.prompt || args.prompt === true || !args.agent || args.agent === true) {
    console.log(`${unknown.length ? `unknown ${unknown.map((k) => `--${k}`).join(' ')}\n` : ''}${USAGE}`);
    process.exit(2);
  }
  let prompt;
  try { prompt = fs.readFileSync(String(args.prompt), 'utf8'); } catch { console.log(`briefcheck: cannot read ${args.prompt}`); process.exit(2); }
  const r = decide({ tool_name: 'Agent', tool_input: { subagent_type: String(args.agent), prompt } });
  console.log(r.allow ? `ok: ${r.why}` : r.why);
  process.exit(r.allow ? 0 : 2);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let input;
  try { input = JSON.parse(raw || '{}'); } catch { process.exit(0); }
  const r = decide(input);
  if (r.allow) process.exit(0);
  process.stderr.write(`briefcheck: ${r.why}\n`);
  process.exit(2);
});
