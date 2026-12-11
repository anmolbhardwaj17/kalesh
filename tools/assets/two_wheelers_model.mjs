#!/usr/bin/env node
// The parked two-wheelers from sourced CC-BY models through the Blender path, one command a kind (P2-850,
// harness/design/BLENDER_TASKS.md B8):
//   node tools/assets/two_wheelers_model.mjs <parked_moto|parked_scooter> [--low-only] [any blender_bake.mjs flag: --wear all --preview ...]
// 1. checks the source (the owner's raw download in assets_inbox/vehicles_raw, found in this checkout or the main one,
//    and its sha256 against SOURCES below),
// 2. builds the normalised, repainted high and the game mesh in headless Blender (tools/assets/two_wheelers_blender.py)
//    into harness/reports/blender_model/<kind>/<kind>_high.glb and <kind>_low.glb, then gives the low its collision box
//    (OMI physics on <kind>_body and <kind>_shape) and stamps it blender_model,
// 3. bakes it with tools/assets/blender_bake.mjs --low <low> --high <high> --licence CC-BY-4.0 --url <page> --author
//    <author>, passing every other flag through.
// The baked glb then enters the library only through the intake (node tools/assets/intake.mjs ... --kind <kind>).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../harness/bin/lib.mjs';
import { readGlb, writeGlb, stampMaker, inspectLow, blenderPath, main as bakeMain } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TWO_WHEELER_SCRIPT = path.join(HERE, 'two_wheelers_blender.py');
/** The sources (CC BY 4.0, Sketchfab; the same files as the traffic vehicles' credits veh_royal_enfield_b and
 * veh_ola_scooter): raw file, its sha256, title, author and page. */
export const SOURCES = {
  parked_moto: { file: 'royal_enfield_classic_350.glb', sha256: '04781076994978cd767b38500fd7b1b13e74a5d2fdc01c4b3853246d1f12ac97', title: 'Royal enfield classic 350', author: 'Mansoor (https://sketchfab.com/mansoorman)',
    url: 'https://sketchfab.com/3d-models/royal-enfield-classic-350-f6495bfbffe443e89c499a2ba8766c88', credit: 'veh_royal_enfield_b' },
  parked_scooter: { file: 'ola_electric_activa.glb', sha256: '685424a9db1e3235c41c83f0f917a792716ba1f3d61c600b4415ce70b0bba314', title: 'OLA Electric Activa', author: 'nijjar creative (https://sketchfab.com/nijjarcreative)',
    url: 'https://sketchfab.com/3d-models/ola-electric-activa-e1f193f3097344df851db30d07332257', credit: 'veh_ola_scooter' },
};
export const TWO_WHEELER_KINDS = Object.keys(SOURCES);
export const LICENCE = 'CC-BY-4.0';
const USAGE = `usage: node tools/assets/two_wheelers_model.mjs <${TWO_WHEELER_KINDS.join('|')}> [--low-only] [blender_bake.mjs flags]`;

/** The folders a raw source may sit in: this checkout's assets_inbox, then the main checkout's (a lane worktree has
 * none of its own: assets_inbox is gitignored). */
export function rawDirs(root = ROOT, common = null) {
  const dirs = [path.join(root, 'assets_inbox', 'vehicles_raw')];
  let c = common;
  if (c == null) {
    try { c = path.resolve(root, execSync('git rev-parse --git-common-dir', { cwd: root, encoding: 'utf8' }).trim()); } catch { c = null; }
  }
  if (c) dirs.push(path.join(path.dirname(c), 'assets_inbox', 'vehicles_raw'));
  return [...new Set(dirs)];
}

/** The raw source of a kind: {file, sha256} or throws with the reason (missing file, wrong hash). */
export function findSource(kind, { dirs = rawDirs(), read = (f) => fs.readFileSync(f), exists = fs.existsSync } = {}) {
  const s = SOURCES[kind];
  if (!s) throw new Error(`no source for ${kind}`);
  for (const d of dirs) {
    const f = path.join(d, s.file);
    if (!exists(f)) continue;
    const sha = crypto.createHash('sha256').update(read(f)).digest('hex');
    if (s.sha256 && sha !== s.sha256) throw new Error(`${f}: sha256 ${sha}, the pinned source is ${s.sha256}`);
    return { file: f, sha256: sha };
  }
  throw new Error(`no ${s.file} in ${dirs.join(' or ')} (the owner's raw download of ${s.url})`);
}

/** The low's and the high's output paths of a kind. */
export const outPaths = (kind, root = ROOT) => {
  const dir = path.join(root, 'harness', 'reports', 'blender_model', kind);
  return { dir, low: path.join(dir, `${kind}_low.glb`), high: path.join(dir, `${kind}_high.glb`) };
};

/**
 * The collision box on the low (the Blender export writes no physics): OMI_physics_body static on <kind>_body, a
 * collider on <kind>_shape naming one box of `size` (glTF x, y, z). Pure on the glTF JSON; throws when a node is
 * missing.
 */
export function boxPhysics(json, kind, size) {
  const body = (json.nodes || []).find((n) => n.name === `${kind}_body`);
  const shape = (json.nodes || []).find((n) => n.name === `${kind}_shape`);
  if (!body || !shape) throw new Error(`the low of ${kind} has no ${kind}_body or ${kind}_shape node`);
  if (!(json.nodes || []).some((n) => n.name === `${kind}_LOD0`)) throw new Error(`the low of ${kind} has no ${kind}_LOD0`);
  if (!(json.nodes || []).some((n) => n.name === 'front')) throw new Error(`the low of ${kind} has no front marker`);
  json.extensions = { ...(json.extensions || {}), OMI_physics_shape: { shapes: [{ type: 'box', box: { size: size.map((x) => Math.round(x * 1000) / 1000) } }] } };
  body.extensions = { ...(body.extensions || {}), OMI_physics_body: { motion: { type: 'static' } } };
  shape.extensions = { ...(shape.extensions || {}), OMI_physics_body: { collider: { shape: 0 } } };
  json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'OMI_physics_body', 'OMI_physics_shape'])];
  stampMaker(json, 'blender_model');
  return json;
}

/** Builds the high and the low of `kind` in Blender and finishes the low. Returns the script's result plus the source. */
export function buildTwoWheeler(kind, { blender = blenderPath(), root = ROOT } = {}) {
  const src = findSource(kind);
  const out = outPaths(kind, root);
  fs.mkdirSync(out.dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-2w-'));
  try {
    const job = path.join(tmp, 'job.json');
    const done = path.join(tmp, 'done.json');
    fs.writeFileSync(job, JSON.stringify({ kind, src: src.file, out: out.low, high: out.high, done, node: process.execPath }));
    const r = spawnSync(blender, ['-b', '--factory-startup', '-P', TWO_WHEELER_SCRIPT, '--', job], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 1200000 });
    if (!fs.existsSync(done)) throw new Error(`Blender failed (exit ${r.status}):\n${`${r.stdout || ''}${r.stderr || ''}`.slice(-2500)}`);
    const res = JSON.parse(fs.readFileSync(done, 'utf8'));
    if (res.error) throw new Error(res.error);
    const low = readGlb(fs.readFileSync(out.low));
    boxPhysics(low.json, kind, res.box.size);
    fs.writeFileSync(out.low, writeGlb(low.json, low.bin));
    const check = inspectLow(fs.readFileSync(out.low));
    if (!check.ok) throw new Error(`the low is not a game mesh: ${check.reasons.join('; ')}`);
    return { ...res, source: src };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function main(argv) {
  const kind = argv[0];
  if (!TWO_WHEELER_KINDS.includes(kind)) { console.log(USAGE); return 2; }
  const lowOnly = argv.includes('--low-only');
  const t0 = Date.now();
  let b;
  try { b = buildTwoWheeler(kind); } catch (e) { console.log(`refused: ${e.message}`); return 1; }
  const s = SOURCES[kind];
  console.log(`source ${path.basename(b.source.file)} sha256 ${b.source.sha256} (${s.title}, ${s.author}, ${LICENCE}, ${s.url})`);
  console.log(`normalised: scale ${b.norm.scale}, levelled ${b.norm.pitch_deg} deg, ${b.norm.length_m} by ${b.norm.width_m} by ${b.norm.height_m} m; high ${b.highTris} triangles`);
  console.log(`low ${path.relative(ROOT, b.glb)}: LOD triangles ${b.tris.join(', ')}, pieces ${JSON.stringify(b.stats)}, cuts ${(b.cuts || []).map((c) => `${c[1].to} (${c[1].step})`).join(', ')}, box ${b.box.size.map((x) => x.toFixed(2)).join(' x ')} m, ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(`VARY add-on boxes (helmets): ${JSON.stringify(b.addons)}`);
  console.log(`LOD0 area by slot (m2): ${Object.entries(b.lod0_area_by_slot).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (lowOnly) return 0;
  const rest = argv.slice(1).filter((a) => a !== '--low-only');
  return bakeMain([kind, '--low', b.glb, '--high', b.high, '--licence', LICENCE, '--url', s.url, '--author', s.author, ...rest]);
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
