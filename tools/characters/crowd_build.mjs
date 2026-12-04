#!/usr/bin/env node
// Crowd body build (P2-162): every body of game/data/people/bodies.json baked for the crowd's one draw call a body:
// the mesh at three detail levels and every clip as a texture of bone matrices.
//   node tools/characters/crowd_build.mjs [<body id> ...]
//   node tools/characters/crowd_build.mjs --sheet   (P2-702: harness/reports/characters/mh_bodyset.jpg from the crowd_bodyset shots)
//   node tools/characters/crowd_build.mjs --clips   (P2-735: every clip id of every built file of rig/crowd with its source,
//     the folder's size; fails on a clip that is not Mixamo's (owner 2026-11-29: one motion library), a file in the
//     wrong folder or rig/crowd over its budget)
//   node tools/characters/crowd_build.mjs --relocate   (P2-943: moves every built file to its folder without a rebuild:
//     a weight 0 row and the clip file of a body no street row uses live in rig/crowd_bench, the rest in rig/crowd)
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

// P2-702: the MakeHuman FBX files the rows (of the ids asked, all when none) read: a row's `src`, a blend's `a` and `b`.
// P2-703: an outfit row's files (`dressed`, a blend of <body>__<outfit>.fbx) are written into mh_src by
// tools/characters/mh_dress.mjs, not copied from the delivery: they are left out here (dressedFiles lists them).
export const isDressed = (file) => String(file).includes('__');

export function dressedFiles(bodies, ids = []) {
  const out = new Set();
  for (const b of bodies) {
    if (ids.length && !ids.includes(b.id)) continue;
    if (b.dressed) out.add(b.dressed);
    if (b.blend) for (const f of [b.blend.a, b.blend.b]) if (isDressed(f)) out.add(f);
  }
  return [...out];
}

export function sourceFiles(bodies, ids = []) {
  const out = new Set();
  for (const b of bodies) {
    if (ids.length && !ids.includes(b.id)) continue;
    if (b.dressed) continue;
    if (b.src) out.add(b.src);
    if (b.blend) for (const f of [b.blend.a, b.blend.b]) if (!isDressed(f)) out.add(f);
  }
  return [...out];
}

// P2-702: the size of rig/crowd: every file, the row files and the clip files (one per body), in bytes.
export function crowdSize(dir) {
  const files = fs.readdirSync(dir).filter((x) => x.endsWith('.res'));
  const size = (f) => fs.statSync(path.join(dir, f)).size;
  const clips = files.filter((f) => f.endsWith('_clips.res'));
  return { files: files.length, clipFiles: clips.length, total: files.reduce((a, f) => a + size(f), 0), clips: clips.reduce((a, f) => a + size(f), 0) };
}

// P2-943: where each built file belongs (as crowd_files.gd dir_of and clips_path): file name -> 'out' (rig/crowd, what
// the street loads) or 'bench' (rig/crowd_bench: a weight 0 row, and the clip file of a body no street row uses).
export function crowdHomes(data) {
  const onStreet = (b) => (b.weight ?? 1) > 0;
  const streetBodies = new Set((data.bodies || []).filter(onStreet).map((b) => b.body || b.id));
  const out = {};
  for (const b of data.bodies || []) {
    out[`${b.id}.res`] = onStreet(b) ? 'out' : 'bench';
    const body = b.body || b.id;
    out[`${body}_clips.res`] = streetBodies.has(body) ? 'out' : 'bench';
  }
  return out;
}

// P2-943: the files of the two folders (name lists) that are not where crowdHomes puts them, or belong to no row.
export function misplaced(data, files) {
  const homes = crowdHomes(data);
  const bad = [];
  for (const [where, names] of Object.entries(files)) for (const f of names) if (homes[f] !== where) bad.push(`${where}/${f} (${homes[f] ? `belongs in ${homes[f]}` : 'no row'})`);
  return bad;
}

// P2-735: the clip table a row bakes (as build_crowd.gd): a `mixamo` row the shared clips whose src is mx: plus
// `mhClips`, any other row the shared table; then the row's own `clips` over it. Clip id -> src.
export function clipSources(data, row) {
  const out = {};
  const shared = data.clips || {};
  for (const [id, c] of Object.entries(shared)) if (!row.mixamo || String(c.src).startsWith('mx:')) out[id] = String(c.src);
  if (row.mixamo) for (const [id, c] of Object.entries(data.mhClips || {})) out[id] = String(c.src);
  for (const [id, c] of Object.entries(row.clips || {})) out[id] = String(c.src);
  return out;
}

// P2-735: the files of `build_crowd.gd --list` (file, id, body, clipsFile, clips) against bodies.json: per file that
// carries clips, its row, each clip's src and the ones not from Mixamo (a src that is not mx:, or a clip the table no
// longer has, which a stale build would carry).
export function checkClipFiles(files, data) {
  const rows = data.bodies || [];
  const out = [];
  for (const f of files) {
    if (!f.clips || !f.clips.length) continue;
    const row = rows.find((b) => b.id === f.id) || rows.find((b) => (b.body || b.id) === f.body);
    const srcs = row ? clipSources(data, row) : {};
    const src = Object.fromEntries(f.clips.map((c) => [c, srcs[c] || '?']));
    out.push({ file: f.file, row: row ? row.id : null, clips: f.clips, src, foreign: f.clips.filter((c) => !String(srcs[c] || '').startsWith('mx:')) });
  }
  return out;
}

// P2-703: 55 MB with the outfit rows (decisions.md 2026-12-01 'rig/crowd budget'); 40 MB again once the plain grey rows retire;
// 68 MB while the pack tees are fitted whole (decisions.md 2026-12-02 'P2-707 round 5 budgets', until P2-712); 75 MB with
// the kurta rows of the men and the women (decisions.md 2026-12-02 'P2-777 rig budget'); 65 MB again since P2-778 retired
// ten rows nothing draws or reads (decisions.md 2026-12-02 'P2-778 rig/crowd back to 65 MB'); 67 MB since the street rows'
// far level is their middle mesh (P2-768; decisions.md 2026-12-02 'P2-768 far level'); 50 MB since the weight 0 rows and
// their bodies' clip files moved to rig/crowd_bench (P2-943; decisions.md 2026-12-04 'P2-943 crowd bench folder')
export const CROWD_BUDGET_BYTES = 50e6;
const CROWD_DIR = path.join(ROOT, 'game/characters/rig/crowd');
const BENCH_DIR = path.join(ROOT, 'game/characters/rig/crowd_bench');

function folderFiles() {
  const ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.res')) : []);
  return { out: ls(CROWD_DIR), bench: ls(BENCH_DIR) };
}

function godotBin() {
  return spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
}

// Copies the FBX of every row with `src` (of the ids asked) into mh_src with its import setting; imports when any changed.
function prepareSources(ids) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8'));
  const files = sourceFiles(data.bodies, ids);
  const dressed = dressedFiles(data.bodies, ids);
  for (const f of dressed) {
    if (!fs.existsSync(path.join(MH_SRC, f))) { console.log(`crowd_build: failed (no ${path.join(MH_SRC, f)}: run node tools/characters/mh_dress.mjs first)`); process.exit(1); }
  }
  if (!files.length && !dressed.length) return;
  const dir = deliveryDir();
  fs.mkdirSync(MH_SRC, { recursive: true });
  // a dressed file newer than its import is imported again
  let changed = dressed.some((f) => {
    const imported = path.join(ROOT, 'game/.godot/imported');
    const hit = fs.existsSync(imported) && fs.readdirSync(imported).find((x) => x.startsWith(`${f}-`) && x.endsWith('.scn'));
    return !hit || fs.statSync(path.join(imported, hit)).mtimeMs < fs.statSync(path.join(MH_SRC, f)).mtimeMs;
  });
  for (const file of files) {
    const from = path.join(dir, file);
    if (!fs.existsSync(from)) { console.log(`crowd_build: failed (no ${from}; the MakeHuman delivery is gitignored, main checkout only)`); process.exit(1); }
    const to = path.join(MH_SRC, file);
    const imp = `${to}.import`;
    const want = mhImport(file);
    if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(from).size) { fs.copyFileSync(from, to); changed = true; }
    if (!fs.existsSync(imp) || !fs.readFileSync(imp, 'utf8').startsWith(want.slice(0, want.indexOf('[params]')))
      || !fs.readFileSync(imp, 'utf8').includes('mh_bone_map.tres')) { fs.writeFileSync(imp, want); changed = true; }
  }
  if (changed || !fs.existsSync(path.join(ROOT, 'game/.godot/imported'))) {
    const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '--import'], { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) { console.log(`crowd_build: import failed (exit ${r.status})\n${r.stderr.slice(-2000)}`); process.exit(1); }
    console.log(`crowd_build: imported ${[...files, ...dressed].join(", ")} through rig/mh_bone_map.tres`);
  }
}

// P2-702: harness/reports/characters/mh_bodyset.jpg (1600 px wide) from the crowd_bodyset shots: the adults, the kids
// and teens, the blends between their sources, the blends walking, and the two close views at 3 m, each labelled.
export async function drawBodyset(root = ROOT) {
  const sharp = (await import('sharp')).default;
  const shots = path.join(root, 'harness/reports/shots');
  const W = 1600;
  const label = (s) => Buffer.from(`<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="30" fill="#16181c"/><text x="8" y="21" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#e8e4da">${s}</text></svg>`);
  const rows = [
    ['crowd_bodyset_adults', 'P2-702 crowd body set, plain grey, rest heights. Adults: male, female, male and female middle, old, heavy, thin, muscle'],
    ['crowd_bodyset_young', 'Kids and teens beside male and female: male, teen_boy (scaled to 1.60 m), kid_boy, kid, kid_girl (1.27 m), teen_girl (1.54 m), female'],
    ['crowd_bodyset_blends', 'Blends between their sources: male, mf25, mf75, female | male, 50/50, male_heavy | male_middle, middle-heavy, male_heavy | female_old, thin elder, female_thin | male_old, thin elder, male_thin'],
    ['crowd_bodyset_walk', 'The six blends on walk_b (Mixamo), side on, one phase'],
  ];
  const comp = [];
  let top = 0;
  for (const [name, text] of rows) {
    const f = path.join(shots, `${name}.png`);
    if (!fs.existsSync(f)) throw new Error(`no ${name}.png in ${shots}: run the crowd_bodyset scenario first`);
    comp.push({ input: label(text), left: 0, top });
    top += 30;
    const m = await sharp(f).metadata();
    const img = await sharp(f).extract({ left: 0, top: Math.round(m.height * 0.2), width: m.width, height: Math.round(m.height * 0.6) }).resize(W, null).png().toBuffer();
    comp.push({ input: img, left: 0, top });
    top += (await sharp(img).metadata()).height;
  }
  const closes = ['crowd_bodyset_mh_mix_middle_heavy_close', 'crowd_bodyset_mh_teen_girl_close'].map((n) => path.join(shots, `${n}.png`)).filter((f) => fs.existsSync(f));
  if (closes.length) {
    comp.push({ input: label('At 3 m: the middle-aged heavy man (blend) and teen_girl (scaled)'), left: 0, top });
    top += 30;
    let h = 0;
    for (let i = 0; i < closes.length; i++) {
      const img = await sharp(closes[i]).resize(W / 2, null).png().toBuffer();
      comp.push({ input: img, left: i * (W / 2), top });
      h = Math.max(h, (await sharp(img).metadata()).height);
    }
    top += h;
  }
  const out = path.join(root, 'harness/reports/characters/mh_bodyset.jpg');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width: W, height: top, channels: 3, background: '#16181c' } }).composite(comp).jpeg({ quality: 86 }).toFile(out);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === '--sheet') {
  console.log(`sheet: ${path.relative(ROOT, await drawBodyset())}`);
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === '--clips') {
  const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '-s', 'res://characters/tools/build_crowd.gd', '--quit-after', '20000', '--', '--list'],
    { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  if (r.status !== 0 || !/build_crowd: ok/.test(text)) { console.log(`crowd_build --clips: failed (exit ${r.status})\n${text.slice(-2000)}`); process.exit(1); }
  const files = text.split('\n').filter((l) => l.startsWith('crowd_file ')).map((l) => JSON.parse(l.slice(11)));
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8'));
  const checked = checkClipFiles(files, data);
  let bad = 0;
  for (const c of checked) {
    bad += c.foreign.length;
    console.log(`${c.file} (${c.row}) ${c.clips.length} clips: ${c.clips.map((x) => `${x}=${c.src[x]}`).join(' ')}${c.foreign.length ? `  NOT MIXAMO: ${c.foreign.join(', ')}` : ''}`);
  }
  const sz = crowdSize(CROWD_DIR);
  const bz = fs.existsSync(BENCH_DIR) ? crowdSize(BENCH_DIR) : { files: 0, total: 0 };
  const wrong = misplaced(data, folderFiles());
  console.log(`rig/crowd: ${sz.files} files, ${checked.length} carry clips, ${bad} clips not from Mixamo; size ${(sz.total / 1e6).toFixed(2)} MB (budget ${CROWD_BUDGET_BYTES / 1e6} MB)`);
  console.log(`rig/crowd_bench: ${bz.files} files, ${(bz.total / 1e6).toFixed(2)} MB (weight 0 rows, not loaded on the street)`);
  if (wrong.length) console.log(`misplaced: ${wrong.join(', ')} (node tools/characters/crowd_build.mjs --relocate)`);
  process.exit(bad || wrong.length || sz.total > CROWD_BUDGET_BYTES ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === '--relocate') {
  const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '-s', 'res://characters/tools/build_crowd.gd', '--quit-after', '20000', '--', '--relocate'],
    { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  console.log(text.split('\n').filter((l) => /^(relocate|build_crowd)/.test(l) || /ERROR/.test(l)).join('\n'));
  if (r.status !== 0 || !/build_crowd: ok/.test(text)) { console.log(`crowd_build --relocate: failed (exit ${r.status})`); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8'));
  const wrong = misplaced(data, folderFiles());
  const sz = crowdSize(CROWD_DIR);
  const bz = crowdSize(BENCH_DIR);
  console.log(`rig/crowd ${(sz.total / 1e6).toFixed(2)} MB in ${sz.files} files (budget ${CROWD_BUDGET_BYTES / 1e6} MB); rig/crowd_bench ${(bz.total / 1e6).toFixed(2)} MB in ${bz.files} files${wrong.length ? `; misplaced: ${wrong.join(', ')}` : ''}`);
  process.exit(wrong.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && !process.argv[2]?.startsWith('--')) {
  const ids = process.argv.slice(2);
  prepareSources(ids);
  const r = spawnSync(godotBin(), ['--headless', '--path', 'game', '-s', 'res://characters/tools/build_crowd.gd', '--quit-after', '200000', ...(ids.length ? ['--', ...ids] : [])],
    { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  const bad = r.status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text) || !/build_crowd: ok/.test(text);
  const lines = text.split('\n').filter((l) => /^(body|blend|clip|build_crowd)/.test(l) || (bad && /ERROR|error|at:/.test(l)));
  console.log(lines.join('\n'));
  if (bad) { console.log(`crowd_build: failed (exit ${r.status})`); process.exit(1); }
  for (const dir of [CROWD_DIR, BENCH_DIR].filter((d) => fs.existsSync(d))) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.res'))) console.log(`${path.relative(ROOT, path.join(dir, f))} ${(fs.statSync(path.join(dir, f)).size / 1e6).toFixed(2)} MB`);
  }
  const sz = crowdSize(CROWD_DIR);
  console.log(`rig/crowd total ${(sz.total / 1e6).toFixed(2)} MB in ${sz.files} files (${sz.clipFiles} clip files, one a body: ${(sz.clips / 1e6).toFixed(2)} MB; budget ${CROWD_BUDGET_BYTES / 1e6} MB)`);
  if (fs.existsSync(BENCH_DIR)) { const bz = crowdSize(BENCH_DIR); console.log(`rig/crowd_bench total ${(bz.total / 1e6).toFixed(2)} MB in ${bz.files} files`); }
  const wrong = misplaced(JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8')), folderFiles());
  if (wrong.length) console.log(`misplaced: ${wrong.join(', ')} (node tools/characters/crowd_build.mjs --relocate)`);
}
