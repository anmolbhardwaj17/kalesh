#!/usr/bin/env node
// P2-1141: the relaunch step's command (the step itself runs inside verify.mjs: harness/bin/godotdriver.mjs, logic in
// relaunch_lib.mjs, docs/GAME_HOOKS.md "Quit and continue (relaunch)").
// usage: node harness/bin/relaunch.mjs [--check] [--scenarios <file>] [--leftovers [--clean] [--max-age-h <h>] [--dir <folder>]]
//   --check        (the default) lint every relaunch step of scenarios.json: options, never the first step, not headless
//   --scenarios    another scenarios file to lint (default harness/verify/scenarios.json)
//   --leftovers    list the harness save folders (Godot user data saves_harness/) and which are leftovers (no write
//                  for --max-age-h hours, default 6: a run that died between its quit and the next boot)
//   --clean        with --leftovers: remove the leftover folders
//   --dir          the saves_harness folder to read (default: Godot's user data folder of the project)
// A wrong flag prints this usage and exits 2.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cliArgs } from './lib.mjs';
import { LEFTOVER_AGE_H, checkScenarios, harnessSlots, projectName, removeSlot, userDataDir } from './relaunch_lib.mjs';

export const USAGE = `usage: node harness/bin/relaunch.mjs [--check] [--scenarios <file>] [--leftovers [--clean] [--max-age-h <h>] [--dir <folder>]]
  --check        (the default) lint every relaunch step of scenarios.json
  --scenarios    the scenarios file to lint (default harness/verify/scenarios.json)
  --leftovers    list the harness save folders and the leftovers (no write for --max-age-h hours, default ${LEFTOVER_AGE_H})
  --clean        with --leftovers: remove the leftover folders
  --dir          the saves_harness folder (default: Godot's user data folder of the project)`;

const args = cliArgs(process.argv.slice(2), ['check', 'scenarios', 'leftovers', 'clean', 'max-age-h', 'dir'], USAGE);
const bad = (m) => { console.log(`${m}\n\n${USAGE}`); process.exit(2); };
if (args.clean && !args.leftovers) bad('--clean goes with --leftovers');

if (args.leftovers) {
  const maxAgeH = args['max-age-h'] === undefined ? LEFTOVER_AGE_H : Number(args['max-age-h']);
  if (!Number.isFinite(maxAgeH) || maxAgeH <= 0) bad(`--max-age-h ${args['max-age-h']}: want a number of hours above 0`);
  let dir = typeof args.dir === 'string' ? path.resolve(args.dir) : null;
  if (!dir) {
    const name = projectName(fs.readFileSync(path.join(ROOT, 'game', 'project.godot'), 'utf8')) || 'Kalesh';
    dir = path.join(userDataDir(name), 'saves_harness');
  }
  const slots = harnessSlots(dir, { maxAgeH });
  console.log(`${dir}: ${slots.length} folder(s), ${slots.filter((s) => s.leftover).length} leftover(s) (no write for ${maxAgeH} h)`);
  for (const s of slots) {
    let gone = '';
    if (s.leftover && args.clean) gone = removeSlot(s.path) ? ' removed' : '';
    console.log(`  ${s.name}  ${s.ageH} h${s.leftover ? '  leftover' : ''}${gone}`);
  }
  process.exit(0);
}

const file = typeof args.scenarios === 'string' ? path.resolve(args.scenarios) : path.join(ROOT, 'harness', 'verify', 'scenarios.json');
let list;
try { list = JSON.parse(fs.readFileSync(file, 'utf8')).scenarios; } catch (e) { console.log(`cannot read ${file}: ${e.message}`); process.exit(2); }
const r = checkScenarios(list);
console.log(`${path.relative(ROOT, file) || file}: ${r.steps} relaunch step(s), ${r.problems.length} problem(s)`);
for (const p of r.problems) console.log(`  ${p}`);
process.exit(r.problems.length ? 1 : 0);
