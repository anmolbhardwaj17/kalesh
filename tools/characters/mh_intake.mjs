#!/usr/bin/env node
// MakeHuman body intake (P2-700): checks the owner's 17 rigged MakeHuman bodies against their manifest.json and writes
// what the game keeps of them.
// usage: node tools/characters/mh_intake.mjs [--dir <folder>] [--bodies a,b] [--no-write] [--sheet] [--help]
//   (no flags)       read every FBX of the delivery with headless Blender (tools/characters/mh_intake_blender.py), check
//                    each against the manifest, print one line per body and "N of 17 pass", then write
//                    game/data/people/mh_bodies.json, game/data/people/mh_licences.json and the MakeHuman credit rows
//                    of game/data/credits.json. Exits 1 when any body fails (nothing is written then).
//   --dir <folder>   the delivery folder (default assets_inbox/characters_raw/makehuman_2026-11-28, in this checkout or,
//                    from a worktree, the main checkout's; gitignored, never modified)
//   --manifest <f>   the manifest (default <dir>/manifest.json); --licences <f> the pack licences (default
//                    <dir>/packs_licences.json)
//   --bodies a,b     check only these bodies (names without .fbx); implies --no-write
//   --no-write       check and print only
//   --sheet          no check: draw harness/reports/characters/mh_lineup.jpg from the crowd_lineup shots
//                    (harness/reports/shots/lineup_*.png)
// Checks per body: 53 bones named in manifest order with the game_engine parents, the vertex, triangle and bone counts
// and the 52 face shape keys of the manifest, the height (bounding box) within 0.01 m of height_m with the feet at
// y 0, metres (UnitScaleFactor times the mesh model's scale is 100: 1 unit is 1 m), +Y up (FBX UpAxis 1, sign +1), the
// front +Z (the toes ahead of the ankles), the A-pose rest (each upper arm 20 to 70 degrees under the horizontal), and
// over the set one topology: the polygon index lists hash the same in every body, so bodies blend vertex by vertex.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BLENDER = process.env.BLENDER || '/opt/homebrew/bin/blender';
const PY = path.join(ROOT, 'tools/characters/mh_intake_blender.py');
const REL_DIR = 'assets_inbox/characters_raw/makehuman_2026-11-28';
const OUT_BODIES = 'game/data/people/mh_bodies.json';
const OUT_LICENCES = 'game/data/people/mh_licences.json';
const CREDITS = 'game/data/credits.json';
const USAGE = 'usage: node tools/characters/mh_intake.mjs [--dir <folder>] [--manifest <file>] [--licences <file>] [--bodies a,b] [--no-write] [--sheet] [--help]';
export const HEIGHT_TOL = 0.01;
export const A_POSE_DEG = [20, 70];
// The heights the owner asked MPFB for (manifest.json notes): a body under its range is flagged short for its age.
export const ASKED_HEIGHT = { teen_boy: [1.55, 1.7], teen_girl: [1.55, 1.7], kid_boy: [1.25, 1.4], kid_girl: [1.25, 1.4] };

/** The parent of a bone of the 53 bone game_engine rig, from its name (Unreal mannequin naming). */
export function expectedParent(name) {
  const chain = { Root: null, pelvis: 'Root', spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' };
  if (name in chain) return chain[name];
  const m = name.match(/^(clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball)_([lr])$/);
  if (m) {
    const up = { clavicle: 'spine_03', upperarm: 'clavicle', lowerarm: 'upperarm', hand: 'lowerarm', thigh: 'pelvis', calf: 'thigh', foot: 'calf', ball: 'foot' }[m[1]];
    return up === 'spine_03' || up === 'pelvis' ? up : `${up}_${m[2]}`;
  }
  const f = name.match(/^(index|middle|pinky|ring|thumb)_0([123])_([lr])$/);
  if (f) return f[2] === '1' ? `hand_${f[3]}` : `${f[1]}_0${Number(f[2]) - 1}_${f[3]}`;
  return undefined;
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const deg = (r) => (r * 180) / Math.PI;

/** Derived numbers of one Blender facts row: height, feet, metres factor, front, A-pose angles. */
export function measure(f) {
  const out = {};
  if (f.bbox) {
    out.heightM = r4(f.bbox.max[1] - f.bbox.min[1]);
    out.feetY = r4(f.bbox.min[1]);
  }
  const s = f.meshModelScale ? f.meshModelScale[1] : null;
  const u = f.global ? f.global.UnitScaleFactor : null;
  out.metresPerUnit = s != null && u != null ? r4((s * u) / 100) : null;
  const bone = (n) => (f.bones || []).find((b) => b.name === n);
  const foot = bone('foot_l');
  const ball = bone('ball_l');
  if (foot && ball) out.front = ball.head[2] > foot.head[2] ? '+Z' : '-Z';
  out.aPoseDeg = {};
  for (const side of ['l', 'r']) {
    const b = bone(`upperarm_${side}`);
    if (!b) continue;
    const d = [b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]];
    out.aPoseDeg[side] = Math.round(deg(Math.atan2(-d[1], Math.hypot(d[0], d[2]))) * 10) / 10;
  }
  return out;
}

/** Reasons one body fails against its manifest row (empty: it passes). */
export function checkBody(f, entry, manifest) {
  const why = [];
  if (!f) return ['not read'];
  if (f.error) return [`Blender could not read it: ${f.error}`];
  if (!entry) return ['not in manifest.json'];
  const names = (f.bones || []).map((b) => b.name);
  const want = manifest.bone_names;
  if (names.length !== entry.bone_count) why.push(`${names.length} bones, manifest bone_count ${entry.bone_count}`);
  const i = want.findIndex((n, k) => names[k] !== n);
  if (i >= 0 || names.length !== want.length) {
    const missing = want.filter((n) => !names.includes(n));
    const extra = names.filter((n) => !want.includes(n));
    why.push(`bone names differ from the manifest order${i >= 0 ? ` at ${i} (${names[i] ?? 'none'}, want ${want[i]})` : ''}${missing.length ? `; missing ${missing.join(', ')}` : ''}${extra.length ? `; not in manifest ${extra.join(', ')}` : ''}`);
  }
  const badParent = (f.bones || []).filter((b) => expectedParent(b.name) !== undefined && b.parent !== expectedParent(b.name));
  if (badParent.length) why.push(`wrong parents: ${badParent.map((b) => `${b.name} under ${b.parent}, want ${expectedParent(b.name)}`).join('; ')}`);
  if (f.armatures !== 1 || f.meshes !== 1) why.push(`${f.armatures} armatures and ${f.meshes} meshes, want 1 and 1`);
  if (f.vertices !== entry.vertex_count) why.push(`${f.vertices} vertices, manifest ${entry.vertex_count}`);
  if (f.triangles !== entry.triangle_count) why.push(`${f.triangles} triangles, manifest ${entry.triangle_count}`);
  const keys = f.shapeKeys || [];
  const wantKeys = manifest.face_shape_keys?.names || [];
  const missKeys = wantKeys.filter((k) => !keys.includes(k));
  const extraKeys = keys.filter((k) => !wantKeys.includes(k));
  if (keys.length !== entry.face_shape_key_count || missKeys.length || extraKeys.length) {
    why.push(`${keys.length} face shape keys, manifest ${entry.face_shape_key_count}${missKeys.length ? `; missing ${missKeys.join(', ')}` : ''}${extraKeys.length ? `; extra ${extraKeys.join(', ')}` : ''}`);
  }
  const m = measure(f);
  if (m.heightM === undefined || Math.abs(m.heightM - entry.height_m) > HEIGHT_TOL) why.push(`height ${m.heightM} m, manifest ${entry.height_m} m (within ${HEIGHT_TOL})`);
  if (m.feetY === undefined || Math.abs(m.feetY) > HEIGHT_TOL) why.push(`feet at y ${m.feetY} m, want 0`);
  if (m.metresPerUnit === null || Math.abs(m.metresPerUnit - 1) > 1e-3) why.push(`scale: UnitScaleFactor ${f.global?.UnitScaleFactor} times model scale ${f.meshModelScale?.[1]} is ${m.metresPerUnit} m a unit, want 1`);
  if (!f.global || f.global.UpAxis !== 1 || f.global.UpAxisSign !== 1) why.push(`up axis ${f.global?.UpAxis} sign ${f.global?.UpAxisSign}, want +Y (1, 1)`);
  if (m.front !== '+Z') why.push(`front ${m.front ?? 'unknown'}, want +Z`);
  for (const side of ['l', 'r']) {
    const a = m.aPoseDeg[side];
    if (!(a >= A_POSE_DEG[0] && a <= A_POSE_DEG[1])) why.push(`upperarm_${side} ${a} degrees under the horizontal, want an A-pose ${A_POSE_DEG[0]} to ${A_POSE_DEG[1]}`);
  }
  return why;
}

/** Checks every row; the set passes when every body passes and all share one topology hash. */
export function checkSet(rows, manifest, names) {
  const byName = new Map(rows.map((r) => [path.basename(r.path || ''), r]));
  const results = names.map((file) => {
    const f = byName.get(file);
    const entry = manifest.files.find((e) => e.name === file);
    const reasons = f ? checkBody(f, entry, manifest) : ['file missing'];
    return { file, ok: reasons.length === 0, reasons, facts: f, entry };
  });
  const hashes = [...new Set(results.filter((r) => r.facts?.topologyHash).map((r) => r.facts.topologyHash))];
  if (hashes.length > 1) {
    const count = new Map();
    for (const r of results) if (r.facts?.topologyHash) count.set(r.facts.topologyHash, (count.get(r.facts.topologyHash) || 0) + 1);
    const major = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const r of results) {
      if (r.facts?.topologyHash && r.facts.topologyHash !== major) {
        r.reasons.push(`topology hash ${r.facts.topologyHash.slice(0, 12)} differs from the set's ${major.slice(0, 12)}`);
        r.ok = false;
      }
    }
  }
  return { results, pass: results.filter((r) => r.ok).length, topologyHashes: hashes };
}

/** game/data/people/mh_licences.json from packs_licences.json. */
export function licenceTable(packs, source) {
  const names = new Set();
  const rows = packs.packs.map((p) => {
    const orig = [...new Set(p.assets.map((a) => a.original_author).filter(Boolean))].sort();
    for (const n of p.cc_by_authors) names.add(n);
    for (const a of p.assets) if (a.license === 'CC-BY' && a.original_author) names.add(a.original_author);
    return {
      pack: p.pack, zip: p.zip, licence: p.license, assetLicences: p.asset_license_counts, ccByAuthors: p.cc_by_authors, originalAuthors: orig,
      assets: p.assets.map((a) => [a.asset, a.license, a.author || null, a.original_author || null, a.source || null]),
    };
  });
  const credit = [...names].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  return {
    _doc: 'The MakeHuman asset packs the owner delivered with the bodies (P2-700, from packs_licences.json; the zips stay in the gitignored delivery folder). licence is the pack-level result: CC-BY when any asset is CC-BY. assets rows: [asset, licence, author, original author, source]. Every CC-BY asset the game uses puts its author (and original author) in game/data/credits.json; skins "with genitals" are never used (decisions.md 2026-11-28).',
    source,
    counts: { packs: rows.length, cc0: rows.filter((r) => r.licence === 'CC0').length, ccBy: rows.filter((r) => r.licence === 'CC-BY').length, creditNames: credit.length },
    creditNames: credit,
    packs: rows,
  };
}

export const CREDIT_ROWS = [
  {
    id: 'mh_base',
    text: 'Human base mesh, body shapes and face units: MakeHuman (makehumancommunity.org); the bodies were made by the owner with MPFB 2 and are changed by this project (fitted clothes, hair, skin)',
    licence: 'CC0 1.0 Universal (the MakeHuman base mesh and targets; the program itself is AGPL and is not part of the game)',
    source: 'https://static.makehumancommunity.org/makehuman/faq/what_license_does_makehuman_use.html',
    since: 'P2-700',
    note: 'files: assets_inbox/characters_raw/makehuman_2026-11-28/*.fbx (gitignored), checked in game/data/people/mh_bodies.json; the face units are the faceunits01 pack by Mika Suominen (CC0).',
  },
  {
    id: 'mpfb',
    text: 'Characters made with MPFB 2, the MakeHuman plugin for Blender, by the MakeHuman Community',
    licence: 'GPL-3.0 (the plugin, not shipped; what it outputs from the CC0 MakeHuman assets is CC0)',
    source: 'https://github.com/makehumancommunity/mpfb2',
    since: 'P2-700',
    note: 'MPFB 2.0.18 in Blender 5.0.1, rig game_engine (manifest.json); the CC-BY pack items the game uses get their own lines (game/data/people/mh_licences.json).',
  },
];

/** Upserts the CREDIT_ROWS into a credits.json object (by id, in place, new rows at the end). */
export function upsertCredits(credits) {
  for (const row of CREDIT_ROWS) {
    const i = credits.lines.findIndex((l) => l.id === row.id);
    if (i >= 0) credits.lines[i] = row;
    else credits.lines.push(row);
  }
  return credits;
}

/** The delivery folder: this checkout's, or from a worktree the main checkout's. */
export function defaultDir(root = ROOT) {
  const own = path.join(root, REL_DIR);
  if (fs.existsSync(own)) return own;
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  if (r.status === 0) {
    const main = path.join(path.dirname(r.stdout.trim()), REL_DIR);
    if (fs.existsSync(main)) return main;
  }
  return own;
}

/** Runs Blender once over the files and answers its facts rows. */
export function readFacts(files) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-intake-'));
  const out = path.join(tmp, 'facts.json');
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', PY, '--', out, ...files], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0 || !fs.existsSync(out)) {
    throw new Error(`blender failed (${r.status}): ${String(r.stderr || '').slice(-800)}${String(r.stdout || '').slice(-800)}`);
  }
  const rows = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.rmSync(tmp, { recursive: true, force: true });
  return rows;
}

/** Writes a broken copy of `src` (rename_bone, drop_vertex, height) with the delivery's export settings (tests). */
export function breakCopy(kind, src, out) {
  const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', PY, '--', '--break', kind, src, out], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0 || !fs.existsSync(out)) throw new Error(`blender break ${kind} failed: ${String(r.stderr || '').slice(-800)}`);
}

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** The mh_bodies.json object of a passing set. */
export function bodiesTable(set, manifest, dir) {
  const first = set.results[0].facts;
  const bodies = set.results.map((r) => {
    const m = measure(r.facts);
    const id = r.file.replace(/\.fbx$/, '');
    const s = r.entry.settings;
    const asked = ASKED_HEIGHT[id] || null;
    const file = path.join(dir, r.file);
    return {
      id, file: r.file, sha256: sha256(file), bytes: fs.statSync(file).size,
      vertices: r.facts.vertices, polygons: r.facts.polygons, triangles: r.facts.triangles, bones: r.facts.bones.length, faceShapeKeys: r.facts.shapeKeys.length,
      heightM: m.heightM, manifestHeightM: r.entry.height_m, feetY: m.feetY, aPoseDeg: m.aPoseDeg,
      settings: { gender: s.gender, age: s.age, ageYears: s.age_years_approx, weight: s.weight, muscle: s.muscle, height: s.height, proportions: s.proportions },
      askedHeightM: asked, shortForAge: asked ? m.heightM < asked[0] : false,
    };
  });
  return {
    _doc: 'The owner\'s 17 rigged MakeHuman base bodies (P2-700, written by tools/characters/mh_intake.mjs; the FBX stay in the gitignored delivery folder `source`). Every body passed the intake: 53 game_engine bones in this order with these parents, 13,380 vertices, 26,756 triangles, the 52 face shape keys, the height within 0.01 m of the manifest with the feet at y 0, 1 unit = 1 m, +Y up, front +Z, an A-pose rest, and one topology hash for all (so bodies blend vertex by vertex at build time). shortForAge: under the height the owner asked MPFB for (askedHeightM; not adjusted, manifest notes); the crowd rows scale them to Delhi heights (P2-702).',
    source: REL_DIR,
    mpfbVersion: manifest.mpfb_version, blenderVersion: manifest.blender_version, rig: 'game_engine',
    frame: { up: '+Y', front: '+Z', unit: 'm' },
    topologyHash: set.topologyHashes[0],
    boneNames: first.bones.map((b) => b.name),
    boneParents: first.bones.map((b) => b.parent),
    faceShapeKeys: manifest.face_shape_keys.names,
    bodies,
  };
}

const text = (w, h, s, size = 15, fill = '#16181c') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="${fill}"/><text x="6" y="${Math.round(h * 0.72)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#e8e4da">${s}</text></svg>`);

/** Drawn heights per body from the last crowd_lineup run in harness/reports/latest.json, if there is one. */
function drawnHeights(root) {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(root, 'harness/reports/latest.json'), 'utf8'));
    const line = (r.scenarios?.crowd_lineup?.script?.log || []).find((l) => / crowd_lineup \{/.test(l));
    const out = JSON.parse(line.slice(line.indexOf('{')));
    return Object.fromEntries(out.bodies.map((b) => [b.id, b.heightM]));
  } catch {
    return {};
  }
}

/** harness/reports/characters/mh_lineup.jpg (1600 px wide): the row shot, then the 17 front shots cropped to the body
 *  and its 2 m pole (red bar and number at the manifest height), 4 a row, each labelled with the manifest height and
 *  the height Godot drew in the last crowd_lineup run. */
export async function drawSheet(root = ROOT) {
  const sharp = (await import('sharp')).default;
  const shots = path.join(root, 'harness/reports/shots');
  const table = JSON.parse(fs.readFileSync(path.join(root, OUT_BODIES), 'utf8'));
  const tiles = table.bodies.filter((b) => fs.existsSync(path.join(shots, `lineup_${b.id}_front.png`)));
  if (!tiles.length) throw new Error(`no lineup_<body>_front.png in ${shots}: run the crowd_lineup scenario first`);
  const drawn = drawnHeights(root);
  const cols = 4;
  const W = 1600;
  const T = [400, 490];
  const L = 24;
  const rowShot = path.join(shots, 'lineup_row.png');
  const comp = [];
  let top = 0;
  comp.push({ input: text(W, 30, `MakeHuman intake (P2-700): ${tiles.length} delivered bodies, raw, plain grey, A-pose rest, course scene, day, sim held`, 17), left: 0, top });
  top += 30;
  comp.push({ input: text(W, 24, 'each beside a 2 m pole (10 cm bands, ticks every 5 cm, numbers from 1.0 m); the red bar and red number are the manifest height', 15), left: 0, top });
  top += 24;
  if (fs.existsSync(rowShot)) {
    const m = await sharp(rowShot).metadata();
    const box = { left: 0, top: Math.round(m.height * 0.38), width: m.width, height: Math.round(m.height * 0.2) };
    const img = await sharp(rowShot).extract(box).resize(W, null).png().toBuffer();
    const mm = await sharp(img).metadata();
    comp.push({ input: img, left: 0, top });
    top += mm.height;
  }
  for (let i = 0; i < tiles.length; i++) {
    const b = tiles[i];
    const f = path.join(shots, `lineup_${b.id}_front.png`);
    const m = await sharp(f).metadata();
    const box = { left: Math.round(m.width * 0.25), top: Math.round(m.height * 0.07), width: Math.round(m.width * 0.4), height: Math.round(m.height * 0.87) };
    const img = await sharp(f).extract(box).resize(T[0], T[1], { fit: 'contain', background: '#16181c' }).png().toBuffer();
    const x = (i % cols) * T[0];
    const y = top + Math.floor(i / cols) * (T[1] + L);
    comp.push({ input: img, left: x, top: y });
    const d = drawn[b.id] !== undefined ? `, drawn ${drawn[b.id].toFixed(3)}` : '';
    comp.push({ input: text(T[0], L, `${b.id}: manifest ${b.manifestHeightM.toFixed(3)} m${d}${b.shortForAge ? ' (short for age)' : ''}`, 14), left: x, top: y + T[1] });
  }
  const H = top + Math.ceil(tiles.length / cols) * (T[1] + L);
  const outDir = path.join(root, 'harness/reports/characters');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'mh_lineup.jpg');
  await sharp({ create: { width: W, height: H, channels: 3, background: '#16181c' } }).composite(comp).jpeg({ quality: 86 }).toFile(file);
  return file;
}

export function parseArgs(argv) {
  const o = { dir: null, manifest: null, licences: null, bodies: null, write: true, sheet: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--no-write') o.write = false;
    else if (a === '--sheet') o.sheet = true;
    else if (['--dir', '--manifest', '--licences', '--bodies'].includes(a) && i + 1 < argv.length) o[a.slice(2)] = argv[++i];
    else return { error: `unknown or incomplete flag ${a}` };
  }
  if (o.bodies) {
    o.bodies = o.bodies.split(',').map((s) => s.trim().replace(/\.fbx$/, '')).filter(Boolean);
    o.write = false;
  }
  return o;
}

async function main(argv) {
  const o = parseArgs(argv);
  if (o.error) {
    console.error(`${o.error}\n${USAGE}`);
    return 2;
  }
  if (o.help) {
    console.log(USAGE);
    return 0;
  }
  if (o.sheet) {
    console.log(`sheet: ${path.relative(ROOT, await drawSheet())}`);
    return 0;
  }
  const dir = o.dir ? path.resolve(o.dir) : defaultDir();
  const manifestFile = o.manifest ? path.resolve(o.manifest) : path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestFile)) {
    console.error(`no manifest at ${manifestFile}`);
    return 1;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const names = o.bodies ? o.bodies.map((b) => `${b}.fbx`) : manifest.files.map((f) => f.name);
  const present = names.filter((n) => fs.existsSync(path.join(dir, n)));
  const rows = present.length ? readFacts(present.map((n) => path.join(dir, n))) : [];
  const set = checkSet(rows, manifest, names);
  for (const r of set.results) {
    const m = r.facts && !r.facts.error ? measure(r.facts) : {};
    const nums = r.facts && !r.facts.error ? `${r.facts.bones?.length} bones, ${r.facts.vertices} vertices, ${r.facts.triangles} triangles, ${r.facts.shapeKeys?.length} face keys, height ${m.heightM} m (manifest ${r.entry?.height_m}), A-pose ${m.aPoseDeg?.l}/${m.aPoseDeg?.r} deg` : '';
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.file.padEnd(18)} ${nums}${r.ok ? '' : `\n     ${r.reasons.join('\n     ')}`}`);
  }
  console.log(`topology hash: ${set.topologyHashes.length === 1 ? set.topologyHashes[0] : `${set.topologyHashes.length} different (${set.topologyHashes.map((h) => h.slice(0, 12)).join(', ')})`}`);
  console.log(`${set.pass} of ${names.length} pass`);
  if (set.pass !== names.length) return 1;
  if (!o.write) return 0;
  const table = bodiesTable(set, manifest, dir);
  fs.mkdirSync(path.join(ROOT, 'game/data/people'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, OUT_BODIES), `${JSON.stringify(table, null, 2)}\n`);
  const short = table.bodies.filter((b) => b.shortForAge).map((b) => `${b.id} ${b.heightM} m (asked ${b.askedHeightM.join(' to ')})`);
  console.log(`wrote ${OUT_BODIES}: ${table.bodies.length} bodies; short for their age: ${short.join(', ') || 'none'}`);
  const licFile = o.licences ? path.resolve(o.licences) : path.join(dir, 'packs_licences.json');
  const packs = JSON.parse(fs.readFileSync(licFile, 'utf8'));
  const lic = licenceTable(packs, `${REL_DIR}/packs_licences.json`);
  fs.writeFileSync(path.join(ROOT, OUT_LICENCES), `${JSON.stringify(lic, null, 2)}\n`);
  const srcNames = new Set(packs.all_credit_names || []);
  const same = srcNames.size === lic.creditNames.length && lic.creditNames.every((n) => srcNames.has(n));
  console.log(`wrote ${OUT_LICENCES}: ${lic.counts.packs} packs (${packs.packs.length} in packs_licences.json; ${lic.counts.cc0} CC0, ${lic.counts.ccBy} CC-BY), ${lic.creditNames.length} CC-BY credit names (${srcNames.size} in all_credit_names, ${same ? 'equal' : 'DIFFERENT'})`);
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, CREDITS), 'utf8'));
  upsertCredits(credits);
  fs.writeFileSync(path.join(ROOT, CREDITS), `${JSON.stringify(credits, null, 2)}\n`);
  console.log(`credits: ${CREDIT_ROWS.map((r) => r.id).join(', ')} in ${CREDITS}`);
  return same && lic.counts.packs === packs.packs.length ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.stack || String(e)); process.exitCode = 1; });
}
