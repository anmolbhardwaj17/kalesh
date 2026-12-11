#!/usr/bin/env node
// Builds a kind's game mesh in Blender (P2-836, the CP kit): runs tools/assets/blender_models/<kind>.py headless,
// which writes <kind>_LOD0.. meshes (material slots named after library materials, the paint in the vertex colours),
// a <kind>-convcolonly hull and the `front` marker into one glb, then stamps it blender_model
// (asset.extras.kalesh_maker, P2-949) and prints the triangles per level. The glb is the low of the bake:
//   node tools/assets/blender_model.mjs cp_column
//   node tools/assets/blender_bake.mjs cp_column --low harness/reports/blender_model/cp_column/cp_column.glb --wear
// or in one command (P2-968): everything after --bake goes to blender_bake.mjs with --low set to the built glb:
//   node tools/assets/blender_model.mjs k4_window_bay --bake --wear all --preview --lookdev used --light-cal
// The model enters the game only through the intake (tools/assets/intake.mjs), after the bake.
const USAGE = `usage: node tools/assets/blender_model.mjs <kind> [--out <file.glb>] [--json] [--bake <blender_bake.mjs flags>]
  <kind>   a kind with a script tools/assets/blender_models/<kind>.py
  --out    the glb (default harness/reports/blender_model/<kind>/<kind>.glb)
  --bake   then bake it: the flags after --bake go to tools/assets/blender_bake.mjs <kind> --low <the glb>
  env BLENDER  the Blender binary (default /opt/homebrew/bin/blender)
  exit 0 built, 1 failed, 2 usage`;
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import { readGlb, writeGlb, stampMaker, inspectLow, blenderPath, main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The script and output of a run, or {exit, text} on a usage problem. Pure but for `exists`. */
export function planModel(argv, { exists = fs.existsSync } = {}) {
  const cut = argv.indexOf('--bake');
  const bake = cut >= 0 ? argv.slice(cut + 1) : null;
  if (cut >= 0) argv = argv.slice(0, cut);
  const args = parseArgs(argv, { booleans: ['json'] });
  const kind = args._[0];
  const chk = checkCliArgs({ ...args, _: args._.slice(1) }, ['out', 'json'], USAGE);
  if (chk.exit !== null) return { exit: chk.exit, text: chk.text };
  if (!kind || !/^[a-z0-9_]+$/.test(kind)) return { exit: 2, text: `${kind ? `bad kind id "${kind}"` : 'no kind'}\n\n${USAGE}` };
  if (args.out === true) return { exit: 2, text: `--out needs a value\n\n${USAGE}` };
  const script = path.join(HERE, 'blender_models', `${kind}.py`);
  if (!exists(script)) return { exit: 1, text: `no Blender model script for ${kind}: add tools/assets/blender_models/${kind}.py` };
  const out = path.resolve(args.out || path.join(ROOT, 'harness', 'reports', 'blender_model', kind, `${kind}.glb`));
  if (bake && bake.some((a) => a === '--low' || a === '--out')) return { exit: 2, text: `--bake sets --low itself and writes to the bake folder; leave --low and --out off\n\n${USAGE}` };
  return { kind, script, out, json: !!args.json, bake };
}

async function main(argv) {
  const plan = planModel(argv);
  if (plan.exit != null) { console.log(plan.text); return plan.exit; }
  const blender = blenderPath();
  if (!fs.existsSync(blender)) { console.log(`no Blender at ${blender}: set BLENDER`); return 1; }
  const t0 = Date.now();
  fs.rmSync(plan.out, { force: true });
  const r = spawnSync(blender, ['-b', '--factory-startup', '-P', plan.script, '--', plan.out], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300000 });
  if (!fs.existsSync(plan.out)) { console.log(`Blender failed (exit ${r.status}):\n${`${r.stdout || ''}${r.stderr || ''}`.slice(-2500)}`); return 1; }
  const g = readGlb(fs.readFileSync(plan.out));
  stampMaker(g.json, 'blender_model');
  fs.writeFileSync(plan.out, writeGlb(g.json, g.bin));
  const check = inspectLow(fs.readFileSync(plan.out));
  const res = { kind: plan.kind, glb: path.relative(ROOT, plan.out), seconds: Math.round((Date.now() - t0) / 100) / 10, ok: check.ok, reasons: check.reasons, lods: check.lods, materials: check.materials };
  if (plan.json) console.log(JSON.stringify(res, null, 2));
  else {
    console.log(`${plan.kind}: ${res.glb} in ${res.seconds} s, maker blender_model`);
    for (const l of check.lods) console.log(`  ${l.name.padEnd(24)} ${l.tris} triangles`);
    console.log(`  materials ${check.materials.join(', ')}`);
    if (!check.ok) console.log(`  REFUSED: ${check.reasons.join('; ')}`);
  }
  if (!check.ok) return 1;
  if (!plan.bake) return 0;
  return bakeMain([plan.kind, '--low', plan.out, ...plan.bake]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(e.message); process.exit(1); });
}
