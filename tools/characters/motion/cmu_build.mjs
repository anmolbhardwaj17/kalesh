#!/usr/bin/env node
// CMU motion build (P2-727): the picks of game/data/people/motion_test.json from the cgspeed BVH conversion of the CMU
// Graphics Lab Motion Capture Database into one Godot animation library the crowd bake plays as `cmu:<id>`.
//   node tools/characters/motion/cmu_build.mjs [--keep]
// 1. Headless Blender (env BLENDER, default /opt/homebrew/bin/blender) runs cmu_bvh_blender.py on each pick's BVH (read
//    from the gitignored download assets_inbox/motion_libs/cmu_cgspeed/bvh/, never run, only read) and writes
//    game/characters/cmu_src/<id>.fbx (gitignored) with the Mixamo import setting (rig/mixamo_bone_map.tres).
// 2. Godot imports them headless; game/characters/tools/build_cmu.gd writes game/characters/rig/cmu/cmu.res and
//    game/data/cmu_clips.json (per clip: cut, length, loop, travel speed in hip heights a second, the source skeleton's
//    bone offsets for the limb aims).
// The licence (CMU: free for research and commercial projects, the raw data not resold; cgspeed adds no limits):
// decisions.md 2026-11-29 and game/data/credits.json id `cmu_mocap`.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const BVH_REL = 'assets_inbox/motion_libs/cmu_cgspeed/bvh';
const SRC = path.join(ROOT, 'game/characters/cmu_src');

/** The import setting of a converted clip: Mixamo names, so the Mixamo bone map and rest fix apply. */
export function importFile(file) {
  return `[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[deps]\n\nsource_file="res://characters/cmu_src/${file}"\n\n[params]\n\n`
    + 'nodes/root_type=""\nnodes/root_name=""\nnodes/apply_root_scale=true\nnodes/root_scale=1.0\nnodes/import_as_skeleton_bones=false\n'
    + 'meshes/generate_lods=false\nmeshes/create_shadow_meshes=false\nskins/use_named_skins=true\n'
    + 'animation/import=true\nanimation/fps=30\nanimation/trimming=false\nanimation/remove_immutable_tracks=true\nanimation/import_rest_as_RESET=false\nimport_script/path=""\n'
    + '_subresources={\n"nodes": {\n"PATH:Armature/Skeleton3D": {\n"retarget/bone_map": Resource("res://characters/rig/mixamo_bone_map.tres"),\n'
    + '"retarget/rest_fixer/fix_silhouette/enable": false,\n"retarget/remove_tracks/unmapped_bones": true\n}\n}\n}\n'
    + 'fbx/importer=0\nfbx/allow_geometry_helper_nodes=false\nfbx/embedded_image_handling=1\nfbx/naming_version=2\n';
}

/** Checks the pick list: unique ids, a BVH trial name, a cut of [from < to], a known mode, a walk's period range. */
export function checkPicks(data) {
  const errors = [];
  const seen = new Set();
  for (const p of data.picks || []) {
    if (!/^[a-z_]+$/.test(p.id || '')) errors.push(`pick ${p.id}: id must be lower case letters and _`);
    if (seen.has(p.id)) errors.push(`pick ${p.id}: repeated`);
    seen.add(p.id);
    if (!/^\d+_\d+$/.test(p.bvh || '')) errors.push(`pick ${p.id}: bvh must be a trial like 143_32`);
    if (!Array.isArray(p.cut) || p.cut.length !== 2 || !(p.cut[0] >= 0 && p.cut[1] > p.cut[0])) errors.push(`pick ${p.id}: cut must be [from, to] seconds, from < to`);
    if (!['walk', 'stand', 'sit'].includes(p.mode)) errors.push(`pick ${p.id}: mode must be walk, stand or sit`);
    if (p.fps !== undefined && ![60, 120].includes(p.fps)) errors.push(`pick ${p.id}: fps must be 60 or 120 (the capture's true rate)`);
    if (p.mode === 'walk' && !(Array.isArray(p.period) && p.period[0] > 0 && p.period[1] > p.period[0] && p.period[1] < p.cut[1] - p.cut[0])) errors.push(`pick ${p.id}: a walk needs period [min, max] seconds inside its cut`);
  }
  return errors;
}

function godot(args, label) {
  const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const r = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', timeout: 1800000, maxBuffer: 256 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  if (r.status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text)) {
    console.log(text.split('\n').filter((l) => /ERROR|build_cmu|at: /.test(l)).slice(0, 60).join('\n'));
    throw new Error(`${label} failed (exit ${r.status})`);
  }
  return text;
}

function main() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/motion_test.json'), 'utf8'));
  const errors = checkPicks(data);
  if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
  const blender = process.env.BLENDER || '/opt/homebrew/bin/blender';
  fs.mkdirSync(SRC, { recursive: true });
  for (const p of data.picks) {
    const bvh = path.join(ROOT, BVH_REL, `${p.bvh}.bvh`);
    if (!fs.existsSync(bvh)) { console.log(`cmu_build: no ${path.relative(ROOT, bvh)} (download the trial from the cgspeed conversion first)`); process.exit(1); }
    const out = path.join(SRC, `${p.id}.fbx`);
    const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', path.join(ROOT, 'tools/characters/motion/cmu_bvh_blender.py'), '--', bvh, out, String(p.cut[0]), String(p.cut[1]), String(p.fps || 120)],
      { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
    const line = `${r.stdout}`.split('\n').find((l) => l.startsWith('cmu_bvh_blender:'));
    if (r.status !== 0 || !line?.includes(' ok ')) { console.log(`cmu_build: ${p.id} failed\n${(r.stdout + r.stderr).slice(-1500)}`); process.exit(1); }
    fs.writeFileSync(`${out}.import`, importFile(`${p.id}.fbx`));
    console.log(`cmu_build: ${p.id} <- ${p.bvh} ${line.replace(/^.*frames/, 'frames')}`);
  }
  fs.writeFileSync(path.join(SRC, 'list.json'), JSON.stringify(data.picks, null, 1));
  try {
    godot(['--headless', '--path', 'game', '--import'], 'import');
    const o = godot(['--headless', '--path', 'game', '-s', 'res://characters/tools/build_cmu.gd', '--quit-after', '200000'], 'build');
    console.log(o.split('\n').filter((l) => /^(build_cmu|clip )/.test(l)).join('\n'));
  } finally {
    if (!process.argv.includes('--keep')) fs.rmSync(SRC, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
