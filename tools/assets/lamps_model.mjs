#!/usr/bin/env node
// The street lamps built in Blender, one command a kind (P2-842, harness/design/BLENDER_TASKS.md B8):
//   node tools/assets/lamps_model.mjs <kind> [--low-only] [any blender_bake.mjs flag: --wear all --lookdev old ...]
// 1. builds the game mesh in headless Blender (tools/assets/lamps_blender.py: <kind>_LOD0..2, the collision body and
//    shape, the front marker) into harness/reports/blender_model/<kind>/<kind>_low.glb,
// 2. carries the code kind's collision shapes onto it (the OMI physics of game/assets/library/<kind>/<kind>.glb; the
//    Blender exporter writes none) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <that glb> and the kind's recipe (bake_recipes/<kind>.py, which
//    builds the high from the same description), passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { readGlb, writeGlb, carryPhysics, stampMaker, inspectLow, blenderPath, main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The kinds lamps_blender.py builds (its LOW table). */
export const LAMP_KINDS = ['lamp_street_pole', 'cc_lamp_heritage'];
const USAGE = `usage: node tools/assets/lamps_model.mjs <${LAMP_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** The low's output path of a kind. */
export const lowPath = (kind, root = ROOT) => path.join(root, 'harness', 'reports', 'blender_model', kind, `${kind}_low.glb`);

/**
 * Finishes a Blender-built low: the code model's collision bodies copied by node name, the maker stamped. Pure on the
 * two glTF JSON objects; returns {copied}. Refuses (throws) when the low has no LOD0 or no collision node to carry onto.
 */
export function finishLow(codeJson, lowJson, kind, { collision = true } = {}) {
  const names = new Set((lowJson.nodes || []).map((n) => n.name));
  // (P2-840) a kind with no collision (kit_cables: a wire overhead stops nothing) has no body to carry
  for (const want of collision ? [`${kind}_LOD0`, `${kind}_body`, `${kind}_shape`, 'front'] : [`${kind}_LOD0`, 'front']) {
    if (!names.has(want)) throw new Error(`the Blender low of ${kind} has no node ${want}`);
  }
  const copied = collision ? carryPhysics(codeJson, lowJson) : 0;
  if (collision && !copied) throw new Error(`no collision body carried from the code model of ${kind}`);
  stampMaker(lowJson, 'blender_model');
  return { copied };
}

/**
 * Builds the low of `kind` in Blender and finishes it. Returns {glb, tris, copied}. `script` the Blender script that
 * builds it (default lamps_blender.py; P2-837 poles_blender.py, through poles_model.mjs).
 */
export function buildLow(kind, { blender = blenderPath(), root = ROOT, script = path.join(HERE, 'lamps_blender.py'), collision = true } = {}) {
  const out = lowPath(kind, root);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-lamp-'));
  try {
    const job = path.join(tmp, 'job.json');
    const done = path.join(tmp, 'done.json');
    fs.writeFileSync(job, JSON.stringify({ kind, out, done }));
    const r = spawnSync(blender, ['-b', '--factory-startup', '-P', script, '--', job], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300000 });
    if (!fs.existsSync(done)) throw new Error(`Blender failed (exit ${r.status}):\n${`${r.stdout || ''}${r.stderr || ''}`.slice(-2000)}`);
    const res = JSON.parse(fs.readFileSync(done, 'utf8'));
    if (res.error) throw new Error(res.error);
    // (P2-1039) a kind with no collision carries no body from a code model, and a Blender-only piece has none
    const codeGlb = path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`);
    const code = collision || fs.existsSync(codeGlb) ? readGlb(fs.readFileSync(codeGlb)) : { json: {} };
    const low = readGlb(fs.readFileSync(out));
    const { copied } = finishLow(code.json, low.json, kind, { collision });
    fs.writeFileSync(out, writeGlb(low.json, low.bin));
    const check = inspectLow(fs.readFileSync(out));
    if (!check.ok) throw new Error(`the low is not a game mesh: ${check.reasons.join('; ')}`);
    // (P2-848) a script may also report its LOD0 surface by slot (booths_blender.py), to choose a big kind's tiling slots
    return { glb: out, tris: res.tris, copied, areas: res.lod0_area_by_slot || null };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function main(argv) {
  const kind = argv[0];
  if (!LAMP_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let low;
  try { low = buildLow(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  console.log(`low ${path.relative(ROOT, low.glb)}: LOD triangles ${low.tris.join(', ')}, collision nodes carried ${low.copied}, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (lowOnly) return 0;
  const rest = argv.slice(1).filter((a) => a !== '--low-only');
  return bakeMain([kind, '--low', low.glb, ...rest]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
