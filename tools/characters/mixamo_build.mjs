#!/usr/bin/env node
// Mixamo clip build (P2-072): the owner's Mixamo clips (FBX, without skin, 30 fps) into the game's animation
// libraries for the three leads.
//   node tools/characters/mixamo_build.mjs            import every clip and build rig/mixamo/*.res and the per-lead sets
//   node tools/characters/mixamo_build.mjs --no-leads the shared libraries only
//   node tools/characters/mixamo_build.mjs --leads-only  the per-lead sets only (from the committed libraries)
//   node tools/characters/mixamo_build.mjs --combat [ids]  the leads' combat sets rig/combat_<id>.res (P2-1160, from the
//                                                       committed libraries) and their contact ticks into data/combat.json
// Source: assets_inbox/mixamo/<category>/<Clip Name>.fbx (gitignored: the Mixamo licence lets the game use the motion
// but not share the raw files). Only the converted Godot resources are committed.
// 1. Copies each FBX to the gitignored game/characters/mixamo_src/<category>/<slug>.fbx with an import setting that
//    retargets the Mixamo skeleton to Godot's SkeletonProfileHumanoid (rig/mixamo_bone_map.tres, the same map and rest
//    fix the lead models are imported with, P2-068), imports headless.
// 2. game/characters/tools/build_mixamo.gd writes game/characters/rig/mixamo/<category>.res (one AnimationLibrary per
//    category, clips named by slug: "Walking (1).fbx" is walking_1), with loop flags set and root motion moved from
//    the hips onto the profile's Root bone, and game/data/mixamo_clips.json (every clip by name with its category,
//    source file, length, loop, root motion and turn).
// 3. Then the same script with `-- leads` builds rig/mx_<id>.res per lead: the picked clips (mixamo_picks.json) aimed
//    onto the lead's limbs and fitted to the game's gaits (humanoid_anim.gd plays it).
// game/characters/mixamo_src is removed again (MIXAMO_KEEP=1 keeps it).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INBOX = path.join(ROOT, 'assets_inbox/mixamo');
const SRC = path.join(ROOT, 'game/characters/mixamo_src');

export function slug(name) {
  return name.toLowerCase().replace(/\.fbx$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Every clip in the inbox: [{category, file, name}], names unique (a repeated name gets its category in front). */
export function scan(dir = INBOX) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const cat of fs.readdirSync(dir).sort()) {
    const cdir = path.join(dir, cat);
    if (!fs.statSync(cdir).isDirectory()) continue;
    for (const f of fs.readdirSync(cdir).sort()) {
      if (!/\.fbx$/i.test(f)) continue;
      out.push({ category: slug(cat), file: `${cat}/${f}`, name: slug(f) });
    }
  }
  const seen = new Map();
  for (const c of out) seen.set(c.name, (seen.get(c.name) || 0) + 1);
  for (const c of out) if (seen.get(c.name) > 1) c.name = `${c.category}_${c.name}`;
  return out;
}

function importFile(rel) {
  return `[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[deps]\n\nsource_file="res://characters/mixamo_src/${rel}"\n\n[params]\n\n`
    + 'nodes/root_type=""\nnodes/root_name=""\nnodes/apply_root_scale=true\nnodes/root_scale=1.0\nnodes/import_as_skeleton_bones=false\n'
    + 'meshes/generate_lods=false\nmeshes/create_shadow_meshes=false\nskins/use_named_skins=true\n'
    + 'animation/import=true\nanimation/fps=30\nanimation/trimming=false\nanimation/remove_immutable_tracks=true\nanimation/import_rest_as_RESET=false\nimport_script/path=""\n'
    + '_subresources={\n"nodes": {\n"PATH:Skeleton3D": {\n"retarget/bone_map": Resource("res://characters/rig/mixamo_bone_map.tres"),\n'
    + '"retarget/rest_fixer/fix_silhouette/enable": false,\n"retarget/remove_tracks/unmapped_bones": true\n}\n}\n}\n'
    + 'fbx/importer=0\nfbx/allow_geometry_helper_nodes=false\nfbx/embedded_image_handling=1\nfbx/naming_version=2\n';
}

function godot(args, label) {
  const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const r = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', timeout: 1800000, maxBuffer: 256 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  if (r.status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text)) {
    console.log(text.split('\n').filter((l) => /ERROR|build_mixamo|at: /.test(l)).slice(0, 60).join('\n'));
    throw new Error(`${label} failed (exit ${r.status})`);
  }
  return text;
}

/** The median of a list of numbers (the middle one of three leads). */
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
/** A takedown's victim stands this far past the striking limb's reach at contact (half a chest, m), and never nearer
 * than MIN_MARK (two chests apart: a close blow such as an uppercut must not put the bodies through each other). */
export const VICTIM_DEPTH = 0.12;
export const MIN_MARK = 0.6;

/**
 * (P2-1160) combat.json with the contact ticks of the leads' combat sets written in. `perLead` is {lead: {move:
 * {contact, ticks, reachM, limb}}} from the build's `combat_contacts` lines, `takedowns` the picks' combat.takedowns.
 * The fist combo moves (jab, cross, hook) get `contact`: the median tick over the leads. The `takedowns` block (one per
 * lead: its style, the attacker's and victim's move, its own contact tick, length and the victim's mark distance) is
 * written before "pistol". Only those lines change; the rest of the file keeps its hand layout.
 */
export function writeContacts(text, perLead, takedowns) {
  let out = text;
  const fists = out.indexOf('"fists": {');
  const end = out.indexOf(']', fists);
  if (fists < 0 || end < 0) throw new Error('combat.json: no melee.fists.combo');
  let block = out.slice(fists, end);
  for (const id of ['jab', 'cross', 'hook']) {
    const ticks = Object.values(perLead).map((m) => m[id]?.contact).filter((v) => Number.isInteger(v));
    if (!ticks.length) continue;
    const re = new RegExp(`(\\{ "id": "${id}",[^}]*?)(, "contact": \\d+)? \\}`);
    if (!re.test(block)) throw new Error(`combat.json: no fists move ${id}`);
    block = block.replace(re, `$1, "contact": ${median(ticks)} }`);
  }
  out = out.slice(0, fists) + block + out.slice(end);
  const rows = Object.entries(takedowns).map(([lead, td]) => {
    const m = perLead[lead]?.[`takedown_${lead}`];
    if (!m) throw new Error(`no takedown_${lead} measured on ${lead}`);
    return `    "${lead}": { "style": "${td.style}", "move": "takedown_${lead}", "victim": "takedown_${lead}_victim", "contact": ${m.contact}, "ticks": ${m.ticks}, "markM": ${Math.round(Math.max(MIN_MARK, m.reachM + VICTIM_DEPTH) * 100) / 100} }`;
  });
  const tdBlock = '  "takedowns": {\n'
    + '    "_doc": "P2-1160: one takedown per lead, written by tools/characters/mixamo_build.mjs --combat. move and victim are the action slot moves (characters/anim_actions.gd) the attacker and the victim play from the same tick; contact the tick the blow lands, ticks the attacker\'s length; markM how far in front of the attacker the victim stands, facing it (the striking limb\'s reach at contact plus half a chest, at least 0.6 m). game/combat/combat_moves.gd snaps a victim within 0.3 m of the mark onto it.",\n'
    + `${rows.join(',\n')}\n  },\n`;
  const old = /  "takedowns": \{\n[\s\S]*?\n  \},\n/;
  if (old.test(out)) out = out.replace(old, tdBlock);
  else {
    const at = out.indexOf('  "pistol": {');
    if (at < 0) throw new Error('combat.json: no "pistol" block');
    out = out.slice(0, at) + tdBlock + out.slice(at);
  }
  JSON.parse(out);
  return out;
}

/** (P2-1160) Builds the combat sets of `ids` (all leads when empty) and writes their contact ticks into combat.json. */
function combat(ids) {
  const text = godot(['--headless', '--path', 'game', '-s', 'res://characters/tools/build_mixamo.gd', '--quit-after', '200000', '--', 'leads', 'combat', ...ids], 'combat');
  console.log(text.split('\n').filter((l) => /^(build_mixamo|lead |combat |  strike|  reaction|  root)/.test(l)).join('\n'));
  const perLead = {};
  for (const l of text.split('\n')) {
    const m = /^combat_contacts (\w+) (.*)$/.exec(l);
    if (m) perLead[m[1]] = JSON.parse(m[2]);
  }
  const picks = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/mixamo_picks.json'), 'utf8'));
  const takedowns = picks.combat.takedowns;
  if (Object.keys(perLead).length < Object.keys(takedowns).length) {
    console.log(`mixamo_build: ${Object.keys(perLead).length} of ${Object.keys(takedowns).length} leads built; combat.json is written only from a build of every lead`);
    return;
  }
  const file = path.join(ROOT, 'game/data/combat.json');
  fs.writeFileSync(file, writeContacts(fs.readFileSync(file, 'utf8'), perLead, takedowns));
  console.log(`mixamo_build: contact ticks written to game/data/combat.json: ${JSON.stringify(Object.fromEntries(Object.entries(perLead).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([m, r]) => [m, r.contact]))])))}`);
}

function main() {
  if (process.argv.includes('--combat')) { combat(process.argv.slice(process.argv.indexOf('--combat') + 1).filter((a) => !a.startsWith('--'))); return; }
  const clips = scan();
  if (!clips.length) { console.log('mixamo_build: no clips in assets_inbox/mixamo'); return; }
  const leads = !process.argv.includes('--no-leads');
  if (process.argv.includes('--leads-only')) {
    const lo = godot(['--headless', '--path', 'game', '-s', 'res://characters/tools/build_mixamo.gd', '--quit-after', '200000', '--', 'leads'], 'leads');
    console.log(lo.split('\n').filter((l) => /^(build_mixamo|lead |gait |aim )/.test(l)).join('\n'));
    return;
  }
  fs.rmSync(SRC, { recursive: true, force: true });
  for (const c of clips) {
    const rel = `${c.category}/${c.name}.fbx`;
    fs.mkdirSync(path.join(SRC, c.category), { recursive: true });
    fs.copyFileSync(path.join(INBOX, c.file), path.join(SRC, rel));
    fs.writeFileSync(path.join(SRC, `${rel}.import`), importFile(rel));
  }
  fs.writeFileSync(path.join(SRC, 'list.json'), JSON.stringify(clips, null, 1));
  console.log(`mixamo_build: ${clips.length} clips copied`);
  try {
    godot(['--headless', '--path', 'game', '--import'], 'import');
    const out = godot(['--headless', '--path', 'game', '-s', 'res://characters/tools/build_mixamo.gd', '--quit-after', '200000', '--', 'library'], 'library');
    console.log(out.split('\n').filter((l) => /^(build_mixamo|lib )/.test(l)).join('\n'));
    if (leads) {
      const lo = godot(['--headless', '--path', 'game', '-s', 'res://characters/tools/build_mixamo.gd', '--quit-after', '200000', '--', 'leads'], 'leads');
      console.log(lo.split('\n').filter((l) => /^(build_mixamo|lead |gait |aim )/.test(l)).join('\n'));
    }
  } finally {
    if (!process.env.MIXAMO_KEEP) fs.rmSync(SRC, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
