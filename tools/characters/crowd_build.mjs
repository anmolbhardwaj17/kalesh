#!/usr/bin/env node
// Crowd body build (P2-162): every body of game/data/people/bodies.json baked for the crowd's one draw call a body:
// the mesh at three detail levels and every clip as a texture of bone matrices.
//   node tools/characters/crowd_build.mjs [<body id> ...]
// Runs game/characters/tools/build_crowd.gd headless (bake code: game/characters/crowd/crowd_bake.gd) and writes
// game/characters/rig/crowd/<id>.res (committed). Prints one line per body and per clip: rows, length, the ground
// height, a walk's own speed and slide, a sit's seat height. A new character model: add its row to bodies.json, run this.
// P2-701: a row with `src` (an FBX of the owner's MakeHuman delivery, gitignored) is first copied into the gitignored
// game/characters/mh_src/ with an import setting that renames its game_engine bones to Godot's
// SkeletonProfileHumanoid through game/characters/rig/mh_bone_map.tres (rest fixer: frames to the profile's, the
// node transforms applied, the A-pose kept), and the project is imported headless once.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const MH_REL = 'assets_inbox/characters_raw/makehuman_2026-11-28';
const MH_SRC = path.join(ROOT, 'game/characters/mh_src');

// The MakeHuman delivery folder: this checkout's, or (from a git worktree) the main checkout's.
export function deliveryDir(root = ROOT) {
  const own = path.join(root, MH_REL);
  if (fs.existsSync(own)) return own;
  const git = path.join(root, '.git');
  if (fs.existsSync(git) && fs.statSync(git).isFile()) {
    const line = fs.readFileSync(git, 'utf8').trim();
    const at = line.indexOf('/.git/');
    if (line.startsWith('gitdir:') && at > 0) {
      const main = path.join(line.slice(7, at).trim(), MH_REL);
      if (fs.existsSync(main)) return main;
    }
  }
  return own;
}

// The import setting of one MakeHuman FBX (`file`, e.g. male.fbx): the skeleton (node <base>_rig/Skeleton3D, as MPFB
// exports it) retargeted through rig/mh_bone_map.tres, the silhouette fixer off so the delivered A-pose rest stays.
export function mhImport(file) {
  const base = path.basename(file, '.fbx');
  return `[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[deps]\n\nsource_file="res://characters/mh_src/${file}"\n\n[params]\n\n`
    + 'nodes/root_type=""\nnodes/root_name=""\nnodes/apply_root_scale=true\nnodes/root_scale=1.0\nnodes/import_as_skeleton_bones=false\n'
    + 'meshes/ensure_tangents=false\nmeshes/generate_lods=false\nmeshes/create_shadow_meshes=false\nmeshes/light_baking=0\n'
    + 'skins/use_named_skins=true\nanimation/import=false\nimport_script/path=""\n'
    + `_subresources={\n"nodes": {\n"PATH:${base}_rig/Skeleton3D": {\n"retarget/bone_map": Resource("res://characters/rig/mh_bone_map.tres"),\n`
    + '"retarget/rest_fixer/fix_silhouette/enable": false\n}\n}\n}\n'
    + 'fbx/importer=0\nfbx/allow_geometry_helper_nodes=false\nfbx/embedded_image_handling=0\n';
}

function godotBin() {
  return spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
}

// Copies the FBX of every row with `src` (of the ids asked) into mh_src with its import setting; imports when any changed.
function prepareSources(ids) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8'));
  const rows = data.bodies.filter((b) => b.src && (!ids.length || ids.includes(b.id)));
  if (!rows.length) return;
  const dir = deliveryDir();
  fs.mkdirSync(MH_SRC, { recursive: true });
  let changed = false;
  for (const b of rows) {
    const from = path.join(dir, b.src);
    if (!fs.existsSync(from)) { console.log(`crowd_build: failed (body ${b.id}: no ${from}; the MakeHuman delivery is gitignored, main checkout only)`); process.exit(1); }
    const to = path.join(MH_SRC, b.src);
    const imp = `${to}.import`;
    const want = mhImport(b.src);
    if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(from).size) { fs.copyFileSync(from, to); changed = true; }
    if (!fs.existsSync(imp) || !fs.readFileSync(imp, 'utf8').startsWith(want.slice(0, want.indexOf('[params]')))
      || !fs.readFileSync(imp, 'utf8').includes('mh_bone_map.tres')) { fs.writeFileSync(imp, want); changed = true; }
  }
  if (changed || !fs.existsSync(path.join(ROOT, 'game/.godot/imported'))) {
    const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '--import'], { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) { console.log(`crowd_build: import failed (exit ${r.status})\n${r.stderr.slice(-2000)}`); process.exit(1); }
    console.log(`crowd_build: imported ${rows.map((b) => b.src).join(', ')} through rig/mh_bone_map.tres`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2);
  prepareSources(ids);
  const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '-s', 'res://characters/tools/build_crowd.gd', '--quit-after', '200000', ...(ids.length ? ['--', ...ids] : [])],
    { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  const bad = r.status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text) || !/build_crowd: ok/.test(text);
  const lines = text.split('\n').filter((l) => /^(body|clip|build_crowd)/.test(l) || (bad && /ERROR|error|at:/.test(l)));
  console.log(lines.join('\n'));
  if (bad) { console.log(`crowd_build: failed (exit ${r.status})`); process.exit(1); }
  const dir = path.join(ROOT, 'game/characters/rig/crowd');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.res'))) console.log(`${path.relative(ROOT, path.join(dir, f))} ${(fs.statSync(path.join(dir, f)).size / 1e6).toFixed(2)} MB`);
}
