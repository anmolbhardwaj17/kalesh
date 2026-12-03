#!/usr/bin/env node
// Lane tags of the RP-172 plan (P2-944, flow audit E7): every open task listed in harness/state/plan_RP168.json rp172.lanes
// gets its lane (cp-trial, blender, world, people), so `task.mjs next --lane <lane>` hands out that lane's work.
//   node harness/bin/lane_tag_rp172.mjs            print one `node harness/bin/task.mjs tag <id> --lane <lane>` line per open
//                                                  task whose lane differs (read only; paste them, or use --run)
//   node harness/bin/lane_tag_rp172.mjs --check    one line: "<n> untagged" (exit 0 when n is 0, else 1)
//   node harness/bin/lane_tag_rp172.mjs --run      run those tag commands, one task.mjs call each (a state write: orchestrator only)
//   node harness/bin/lane_tag_rp172.mjs --help
// Open means not done or skipped. A partial keeps the lane it was opened in (partials.mjs partialLane reads t.partial.lane),
// so tagging it changes only where its follow-ups go. Ids missing from the backlog are reported on stderr and skipped.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PATHS, H } from './lib.mjs';
import { LANES } from './partials.mjs';

const USAGE = 'usage: node harness/bin/lane_tag_rp172.mjs [--check | --run | --help]';
const CLOSED = new Set(['done', 'skipped']);

/** The lane lists of a plan's rp172 block: { lane: [ids] } (keys starting with _ are notes). Throws on an unknown lane or an id in two lanes. */
export function laneLists(plan) {
  const lanes = plan?.rp172?.lanes;
  if (!lanes || typeof lanes !== 'object') throw new Error('plan has no rp172.lanes block');
  const out = {}; const seen = new Map();
  for (const [lane, ids] of Object.entries(lanes)) {
    if (lane.startsWith('_')) continue;
    if (!LANES.includes(lane)) throw new Error(`rp172.lanes names lane ${lane}, not one of ${LANES.join(', ')}`);
    if (!Array.isArray(ids)) throw new Error(`rp172.lanes.${lane} is not a list`);
    for (const id of ids) {
      if (seen.has(id) && seen.get(id) !== lane) throw new Error(`${id} is in two lanes: ${seen.get(id)} and ${lane}`);
      seen.set(id, lane);
    }
    out[lane] = [...ids];
  }
  return out;
}

/** What to tag: { tags: [{ id, lane, from }], missing: [ids], open: n } for the open listed tasks whose `lane` field differs. */
export function tagPlan(plan, backlog) {
  const byId = new Map((backlog.tasks || []).map((t) => [t.id, t]));
  const tags = []; const missing = []; let open = 0;
  for (const [lane, ids] of Object.entries(laneLists(plan))) {
    for (const id of ids) {
      const t = byId.get(id);
      if (!t) { missing.push(id); continue; }
      if (CLOSED.has(t.status)) continue;
      open++;
      if (t.lane !== lane) tags.push({ id, lane, from: t.lane ?? null });
    }
  }
  return { tags, missing, open };
}

export const tagLine = (x) => `node harness/bin/task.mjs tag ${x.id} --lane ${x.lane}`;

function main(argv) {
  const flags = argv.filter((a) => a.startsWith('--'));
  const bad = [...flags.filter((a) => !['--check', '--run', '--help'].includes(a)), ...argv.filter((a) => !a.startsWith('--'))];
  if (bad.length || flags.length > 1) { console.error(`lane_tag_rp172: unknown ${bad.join(' ') || flags.join(' ')}\n${USAGE}`); return 2; }
  if (flags[0] === '--help') { console.log(USAGE); return 0; }
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  let r;
  try { r = tagPlan(read(H('state', 'plan_RP168.json')), read(PATHS.backlog)); } catch (e) { console.error(`lane_tag_rp172: ${e.message}`); return 1; }
  for (const id of r.missing) console.error(`lane_tag_rp172: ${id} is not in the backlog, skipped`);
  if (flags[0] === '--check') { console.log(`${r.tags.length} untagged (of ${r.open} open tasks in rp172.lanes)`); return r.tags.length ? 1 : 0; }
  if (flags[0] === '--run') {
    const task = path.join(path.dirname(fileURLToPath(import.meta.url)), 'task.mjs');
    for (const x of r.tags) {
      const p = spawnSync(process.execPath, [task, 'tag', x.id, '--lane', x.lane], { encoding: 'utf8', env: process.env });
      process.stdout.write(p.stdout || ''); process.stderr.write(p.stderr || '');
      if (p.status !== 0) { console.error(`lane_tag_rp172: tag ${x.id} failed (exit ${p.status})`); return 1; }
    }
    console.log(`tagged ${r.tags.length}`);
    return 0;
  }
  for (const x of r.tags) console.log(tagLine(x));
  console.log(`# ${r.tags.length} to tag (of ${r.open} open tasks in rp172.lanes)`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
