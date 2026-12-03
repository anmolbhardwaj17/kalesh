#!/usr/bin/env node
// MakeHuman dress tool (P2-703, plan P2-697 step 4): fits the garments of game/data/people/wardrobe.json to every
// MakeHuman body in headless Blender with MPFB, so one garment follows every body type.
// usage: node tools/characters/mh_dress.mjs [--bodies a,b] [--check-only] [--no-rows] [--help]
//   (no flags)     every body of the delivery's manifest.json: recreate it with MPFB (HumanService.create_human with the
//                  manifest's settings, then add_builtin_rig 'game_engine', the calls the manifest's `method` names) and
//                  print the largest vertex gap to the delivered FBX (pass at 1 mm or less); dress it in each outfit its
//                  rows need (tools/characters/mh_dress_blender.py: ClothesService.fit_clothes_to_human through
//                  HumanService.add_mhclo_asset, ClothesService.set_up_rigging on the game_engine rig, the delete groups
//                  applied); write game/characters/mh_src/<body>__<outfit>.fbx (gitignored) with its import setting,
//                  the outfit rows of game/data/people/bodies.json (one per body and blend, the body's clip file
//                  shared) and the `fits` of wardrobe.json. Exits 1 when a body fails (no rows written then).
//   --bodies a,b   only these delivered bodies (names without .fbx); implies --no-rows
//   --check-only   recreate and compare only, no dressing
//   --no-rows      dress, but leave bodies.json and wardrobe.json as they are
//   --outfits a,b  (P2-707) only these outfits of wardrobe.json (the others' files and rows are left as they are)
// P2-707: an outfit may name the delivered `bodies` it fits (else every body of its sex; a blend only when both its
// sources are named), its `family` (shirt and trousers, tee and jeans, ...) and a `near` ceiling for the near level's
// body triangles (decisions.md 2026-11-28: a dressed row's near level 14,000 with the face parts) and `blends: false`
// (no blend row wears it: rig/crowd's 68 MB budget; a list: only those blend rows) and `except` (body rows that never
// wear it). A garment row with
// `tucked` sits under the bottom's waist (its layer 0, the bottom's 1; mh_dress_blender.py layer_of).
// P2-705: every dressed body also wears the face parts (FACE_PARTS: eyes, lashes, teeth, tongue from the MakeHuman
// system assets, CC0, downloaded once into data/characters (pinned in data/SOURCES.json, sha256 checked) and its face
// folders unzipped into tools/characters/cache/system); the
// triangles they add to the near level are printed per body (FACE_TRIS or less).
// P2-706: every outfit also wears the hair styles of its sex (game/data/people/hair.json, packs hair01 to hair03),
// each decimated once before the fit to its `tris` (HAIR_TRIS or less) and painted slot 11 with its style index in the
// colour's green; the near level's triangles per style are printed (hairTable) and every CC-BY style's author must be
// in credits.json (checkHair).
// The garment packs are unzipped once into tools/characters/cache/clothes/<pack> (gitignored). Blender: env BLENDER
// (default /opt/homebrew/bin/blender) with MPFB 2.0.18 installed as an extension. Then: node tools/characters/crowd_build.mjs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deliveryDir, mhImport } from './crowd_build.mjs';
import { paintMaps } from './mh_author_maps.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BLENDER = process.env.BLENDER || '/opt/homebrew/bin/blender';
const PY = path.join(ROOT, 'tools/characters/mh_dress_blender.py');
const CACHE = path.join(ROOT, 'tools/characters/cache/clothes');
const MH_SRC = path.join(ROOT, 'game/characters/mh_src');
const WARDROBE = 'game/data/people/wardrobe.json';
const BODIES = 'game/data/people/bodies.json';
const LICENCES = 'game/data/people/mh_licences.json';
const CREDITS = 'game/data/credits.json';
const HAIR = 'game/data/people/hair.json';
// the heaviest hair style's near level triangles (P2-706 acceptance)
export const HAIR_TRIS = 4000;
export const USAGE = 'usage: node tools/characters/mh_dress.mjs [--bodies a,b] [--outfits a,b] [--check-only] [--no-rows] [--author kurta_m,pyjama_m] [--maps kurta_m,pyjama_m] [--help]';
// P2-712: the garments this repo authors itself (tools/characters/mh_author_blender.py), shaped over the `on` body of
// the delivery and written as MPFB garments into AUTHORED/clothes/<asset> (pack 'kalesh' in wardrobe.json), so the
// dress run fits them to every body like a pack item. kind picks the shaping; the rest are its dials (m: metres a UV unit).
export const AUTHORED = path.join(ROOT, 'tools/characters/authored');
export const AUTHORED_PACK = 'kalesh';
export const AUTHOR_GARMENTS = {
  kurta_m: { kind: 'kurta', asset: 'kalesh_kurta_long', on: 'male', m: 2, hem_over_knee: 0, slit_below_hip: 0.06, flare: 0.1, skirt_rings: 9 },
  pyjama_m: { kind: 'pyjama', asset: 'kalesh_pyjama_straight', on: 'male', m: 2, leg_radius: 0.068, hem_over_ankle: 0.035 },
  // P2-715: the women's salwar kameez with its dupatta, authored on the female body in one run (the dupatta lies on the
  // kameez authored before it): a knee length kameez with a round scoop neck (no collar, no placket), slits from the
  // hip, three quarter sleeves; a loose salwar gathered into a cuff over the ankle; a dupatta over both shoulders
  kameez_f: { kind: 'kurta', asset: 'kalesh_kameez', on: 'female', m: 2, collar: false, placket: false, neck_tilt: 0.75, neck_over_base: 0.005,
    hem_over_knee: -0.03, slit_below_hip: 0.02, flare: 0.12, skirt_rings: 9, cuff_above_wrist: 0.1, ease_lowerarm: 0.016, ease_upperarm: 0.014 },
  salwar_f: { kind: 'pyjama', asset: 'kalesh_salwar', on: 'female', m: 2, leg_radius: 0.088, cuff: 0.056, gather: 0.13, hem_over_ankle: 0.045, thigh_ease: 0.006 },
  dupatta_f: { kind: 'dupatta', asset: 'kalesh_dupatta', on: 'female', m: 2, shoulder_share: 0.66, u_drop: 0.25, end_over_hip: -0.05 },
};
export const GAP_MM = 1;
export const NEAR_TRIS = 30000;
export const SLOTS = ['top', 'bottom', 'feet', 'over', 'head', 'hand'];
// P2-705: the face parts every dressed body wears (MakeHuman system assets, CC0, pinned in data/SOURCES.json
// makehuman_system_assets): the near level only (crowd_bake.gd FACE_SLOT); tris: decimated to about that many; squash:
// the share of its height off the skin a part keeps (the lash card's root band); back: m moved back into the mouth
const SYSTEM = path.join(ROOT, 'tools/characters/cache/system');
export const SYSTEM_URL = 'http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip';
export const SYSTEM_SHA256 = 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107';
export const FACE_PARTS = [
  { id: 'eyes', slot: 'eye', mhclo: 'eyes/low-poly/low-poly.mhclo' },
  { id: 'lashes', slot: 'lash', mhclo: 'eyelashes/eyelashes01/eyelashes01.mhclo', squash: 0.15 },
  { id: 'teeth', slot: 'teeth', mhclo: 'teeth/teeth_base/teeth_base.mhclo', tris: 360, back: 0.005 },
  { id: 'tongue', slot: 'tongue', mhclo: 'tongue/tongue01/tongue01.mhclo', tris: 96, back: 0.005 },
];
// the face parts' triangles a near level may add (P2-705 acceptance)
export const FACE_TRIS = 1500;

/** The MakeHuman system assets' face folders in the cache: downloaded once (sha256 checked) and unzipped. */
export function systemAssets() {
  if (FACE_PARTS.every((f) => fs.existsSync(path.join(SYSTEM, f.mhclo)))) return SYSTEM;
  fs.mkdirSync(SYSTEM, { recursive: true });
  const zip = path.join(ROOT, 'data/characters/makehuman_system_assets_cc0.zip');
  fs.mkdirSync(path.dirname(zip), { recursive: true });
  if (!fs.existsSync(zip)) {
    const r = spawnSync('curl', ['-sSL', '--max-time', '600', '-o', zip, SYSTEM_URL], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`download of the MakeHuman system assets failed: ${r.stderr}`);
  }
  const sum = spawnSync('shasum', ['-a', '256', zip], { encoding: 'utf8' }).stdout.split(/\s+/)[0];
  if (sum !== SYSTEM_SHA256) throw new Error(`MakeHuman system assets: sha256 ${sum}, data/SOURCES.json pins ${SYSTEM_SHA256}`);
  const r = spawnSync('unzip', ['-oq', zip, 'eyes/*', 'teeth/*', 'tongue/*', 'eyelashes/*', 'packs/*', '-d', SYSTEM], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`unzip of the MakeHuman system assets failed: ${r.stderr}`);
  return SYSTEM;
}

/** The hair styles an outfit of `sex` wears (hair.json styles of that sex), as face parts of the job. */
export function hairJob(hair, sex, mhcloOf) {
  // a style with `use` wears another style's fit (round 2: the kid boy's side parting), so it is not fitted again
  return (hair.styles || []).map((h, i) => ({ h, i })).filter(({ h }) => h.sex === sex && !h.use)
    .map(({ h, i }) => ({ id: h.id, slot: 'hair', style: i, mhclo: mhcloOf(h), ...(h.tris ? { tris: h.tris } : {}) }));
}

/** hair.json against the pack licences and credits.json (as checkWardrobe): the problems, empty when it passes. */
export function checkHair(hair, licences, credits) {
  const errs = [];
  const creditText = (credits.lines || []).map((l) => `${l.text || ''} ${l.note || ''}`).join('\n');
  const styles = hair.styles || [];
  if (styles.length > 15) errs.push(`${styles.length} styles: the colour's green holds 15`);
  for (const h of styles) {
    const l = licenceOf(licences, h.pack, h.asset);
    if (!l) { errs.push(`${h.id}: ${h.pack}/${h.asset} is not in mh_licences.json`); continue; }
    if (h.licence !== l.row[1]) errs.push(`${h.id}: licence ${h.licence}, the pack says ${l.row[1]}`);
    if (h.author !== l.row[2]) errs.push(`${h.id}: author ${h.author}, the pack says ${l.row[2]}`);
    if (!['m', 'f'].includes(h.sex)) errs.push(`${h.id}: sex ${h.sex}`);
    // P2-787: `reads`, the sex the fitted cut reads as (crowd_looks.gd hair_style wears only a style that reads as its sex)
    if (h.reads !== undefined && !['m', 'f'].includes(h.reads)) errs.push(`${h.id}: reads ${h.reads}`);
    if (h.tris && h.tris > HAIR_TRIS) errs.push(`${h.id}: tris ${h.tris} over ${HAIR_TRIS}`);
    if (/BY/i.test(String(l.row[1]))) {
      for (const who of [l.row[2], l.row[3]].filter(Boolean)) if (!creditText.includes(who)) errs.push(`${h.id}: CC-BY author ${who} is not in credits.json`);
    }
  }
  return errs;
}

/** The table of hair styles fitted per body (rows of {body, outfit, hair: [{id, tris}]}) as printed lines. */
export function hairTable(rows) {
  const lines = [];
  for (const r of rows) for (const o of r.outfits || []) {
    const hair = (o.face || []).filter((f) => f.slot === 'hair');
    if (hair.length) lines.push(`hair ${r.name} ${o.id}: ${hair.map((f) => `${f.id} ${f.tris}`).join(', ')}`);
  }
  return lines;
}

/** The face parts of the job (absolute .mhclo paths). */
export function faceJob(dir) {
  return FACE_PARTS.map((f) => ({ ...f, mhclo: path.join(dir, f.mhclo) }));
}

const readJson = (rel, root = ROOT) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

/** Parses the flags; {error} on a flag it does not know. */
export function parseArgs(argv) {
  const out = { bodies: [], outfits: [], checkOnly: false, rows: true, help: false, author: [], maps: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--check-only') out.checkOnly = true;
    else if (a === '--no-rows') out.rows = false;
    else if (a === '--bodies' && argv[i + 1] && !argv[i + 1].startsWith('--')) { out.bodies = argv[++i].split(',').filter(Boolean); out.rows = false; }
    else if (a === '--outfits' && argv[i + 1] && !argv[i + 1].startsWith('--')) out.outfits = argv[++i].split(',').filter(Boolean);
    else if (a === '--author' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      out.author = argv[++i].split(',').filter(Boolean);
      const bad = out.author.filter((id) => !AUTHOR_GARMENTS[id]);
      if (bad.length) return { error: `--author: no authored garment ${bad.join(', ')} (${Object.keys(AUTHOR_GARMENTS).join(', ')})` };
    }
    // P2-804: repaint an authored garment's maps from its layout.json (no Blender, the shape unchanged)
    else if (a === '--maps' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      out.maps = argv[++i].split(',').filter(Boolean);
      const bad = out.maps.filter((id) => !AUTHOR_GARMENTS[id]);
      if (bad.length) return { error: `--maps: no authored garment ${bad.join(', ')} (${Object.keys(AUTHOR_GARMENTS).join(', ')})` };
    }
    else return { error: `unknown or incomplete flag ${a}` };
  }
  return out;
}

/** The licence row [asset, licence, author, original author, source] and pack row of an asset in mh_licences.json. */
export function licenceOf(licences, pack, asset) {
  const p = (licences.packs || []).find((x) => x.pack === pack);
  if (!p) return null;
  const a = (p.assets || []).find((r) => r[0] === asset);
  return a ? { pack: p, row: a } : null;
}

/**
 * Checks wardrobe.json against the pack licences and credits.json: every row has an id, pack, asset, a slot of SLOTS,
 * a licence and an author that match mh_licences.json; a CC-BY row (or one with an original author) has its author in
 * a credits.json line; every outfit names known rows. Returns the list of problems (empty when it passes).
 */
export function checkWardrobe(wardrobe, licences, credits) {
  const errs = [];
  const ids = new Set();
  const creditText = (credits.lines || []).map((l) => `${l.text || ''} ${l.note || ''}`).join('\n');
  for (const r of wardrobe.items || []) {
    const name = r.id || `(row ${r.asset || '?'})`;
    if (!r.id) errs.push(`${name}: no id`);
    if (ids.has(r.id)) errs.push(`${name}: id twice`);
    ids.add(r.id);
    if (!r.pack || !r.asset) { errs.push(`${name}: no pack or asset`); continue; }
    if (!SLOTS.includes(r.slot)) errs.push(`${name}: slot ${r.slot} is not one of ${SLOTS.join(', ')}`);
    if (!r.licence) errs.push(`${name}: no licence`);
    if (!r.author) errs.push(`${name}: no author`);
    const l = licenceOf(licences, r.pack, r.asset);
    if (!l) { errs.push(`${name}: ${r.pack}/${r.asset} is not in mh_licences.json`); continue; }
    if (r.licence && r.licence !== l.row[1]) errs.push(`${name}: licence ${r.licence}, the pack says ${l.row[1]}`);
    if (r.author && r.author !== l.row[2]) errs.push(`${name}: author ${r.author}, the pack says ${l.row[2]}`);
    if (/BY/i.test(String(r.licence || l.row[1]))) {
      for (const who of [l.row[2], l.row[3]].filter(Boolean)) {
        if (!creditText.includes(who)) errs.push(`${name}: CC-BY author ${who} is not in credits.json`);
      }
    }
  }
  for (const o of wardrobe.outfits || []) {
    for (const it of o.items || []) if (!ids.has(it)) errs.push(`outfit ${o.id}: no item ${it}`);
    const slots = (o.items || []).map((it) => (wardrobe.items || []).find((r) => r.id === it)?.slot).filter(Boolean);
    if (new Set(slots).size !== slots.length) errs.push(`outfit ${o.id}: two items in one slot`);
  }
  return errs;
}

/** The outfit of a body row (its sex's; a kid row of sex f takes the f outfit). */
export function outfitFor(wardrobe, sex) {
  return (wardrobe.outfits || []).find((o) => o.sex === sex) || (wardrobe.outfits || [])[0];
}

/**
 * (P2-707) The outfits a plain MakeHuman row wears: every outfit of its sex whose `bodies` (delivered bases) hold its
 * source, or both of a blend's sources; an outfit with no `bodies` fits every body of its sex. `only`: outfit ids.
 */
export function outfitsFor(wardrobe, b, only = []) {
  const srcs = b.src ? [baseOf(b.src)] : b.blend ? [baseOf(b.blend.a), baseOf(b.blend.b)] : [];
  // round 6 (decisions.md 2026-12-02 'P2-707 round 5 budgets'): `except` names the body rows that never wear an outfit
  // (the old and thin blends poke through the whole tee); `blends` as a list lets only those blend rows wear it
  const blendOk = (o) => !b.blend || (Array.isArray(o.blends) ? o.blends.includes(b.id) : o.blends !== false);
  return (wardrobe.outfits || []).filter((o) => o.sex === b.sex && (!only.length || only.includes(o.id))
    && (!Array.isArray(o.bodies) || srcs.every((s) => o.bodies.includes(s))) && blendOk(o)
    && !(Array.isArray(o.except) && o.except.includes(b.id)));
}

/** (P2-707) The garments of an outfit for the Blender job: a `tucked` top under the bottom (layers 0 and 1). */
/**
 * (P2-712 run 3) The cloth layer offset of an outfit: a garment's layer rides in rest.w as slot + layer / 32 and must
 * stay under the next slot (15 at most), so an outfit with a layer over 15 carries each layer less this base (its
 * row's `clothBase`, crowd_body.gdshaderinc cloth_base). Throws when its layers span more than 15.
 */
export function clothBase(wardrobe, o) {
  const ts = o.items.map((id) => wardrobe.items.find((r) => r.id === id)).filter((r) => r && r.layer !== false).map((r) => wardrobe.items.indexOf(r) + 1);
  if (!ts.length) return 0;
  const base = Math.max(0, Math.max(...ts) - 15);
  if (base > 0 && Math.min(...ts) <= base) throw new Error(`outfit ${o.id}: cloth layers ${ts.join(', ')} span more than 15`);
  return base;
}

export function garmentJob(wardrobe, o, mhcloOf) {
  const item = (id) => wardrobe.items.find((r) => r.id === id);
  const tucked = o.items.some((id) => item(id)?.tucked);
  return o.items.map((id) => {
    const r = item(id);
    // round 2: the garment's layer of the cloth texture array (tools/characters/mh_cloth.mjs: wardrobe order + 1)
    // P2-712 run 2: the layer rides in rest.w as slot + layer / 32 (crowd_body.gdshaderinc), so layer 16 reads as the
    // next slot (the 16th garment, the pyjama, drew in the shoe colour); a row with `layer: false` draws no cloth layer
    // (its look colour and the code folds). Run 3: an outfit whose layers run past 15 carries them as layer - its
    // clothBase (the row's `clothBase`, the shader's uniform cloth_base), so any 15 consecutive layers fit
    const base = clothBase(wardrobe, o);
    const t = r.layer === false ? 0 : wardrobe.items.indexOf(r) + 1;
    const g = { id, slot: r.slot, mhclo: mhcloOf(r), tex: t > 0 ? t - base : 0 };
    if (r.subdiv) g.subdiv = r.subdiv;
    // round 2: a dense pack garment (the logo tee's modelled folds, 10,281 triangles) is decimated to `tris` once
    if (r.tris) g.tris = r.tris;
    // round 3: a garment's loose pieces hanging more than `drop` m off its shell (the shorts' wallet chain) are taken out
    if (r.drop) g.drop = r.drop;
    // round 5 (control test: the raw pack tee on the plain body is clean; our push, flare and hem smoothing tore its
    // sleeve rolls and flared its hem): a `raw` garment keeps MPFB's fit as it is, the skin under it sinks instead
    if (r.raw) g.raw = true;
    // P2-712 run 2: an authored kurta's skirt hangs from the hips as one panel front and back (mh_dress_blender.py skirt_weights)
    if (r.skirt) g.skirt = true;
    // P2-715: a closed shell garment (the dupatta) tucks what is under it behind its outer sheet only
    if (r.shell) g.shell = true;
    // P2-785: a turned-down collar (the shirt): neck skin counts as under it only where the cloth lies over it
    if (r.collar) g.collar = true;
    if (tucked && r.slot === 'top') g.layer = 0;
    if (tucked && r.slot === 'bottom') g.layer = 1;
    return g;
  });
}

const baseOf = (file) => path.basename(file, '.fbx');

/**
 * The outfit rows of bodies.json made from its plain MakeHuman rows (a `src` or a `blend`, no `outfit`): one per row,
 * id <row>_<outfit>, `body` the plain row (its clip file is shared), the scene the dressed FBX; a blend's sources
 * dressed in the blend's outfit. Returns {rows, pairs}: pairs the [delivered base, outfit id] the rows need.
 */
export function outfitRows(bodies, wardrobe, only = []) {
  const rows = [];
  const pairs = new Map();
  for (const b of bodies.bodies || []) {
    if (b.outfit || !(b.src || b.blend)) continue;
    for (const o of outfitsFor(wardrobe, b, only)) {
    // (P2-709) a rewrite keeps the row's street weight (the swap turned the street's rows on); a new row starts off
    const prev = (bodies.bodies || []).find((r) => r.id === `${b.id}_${o.id}`);
    const row = { ...b, id: `${b.id}_${o.id}`, body: b.id, outfit: o.id, weight: prev?.weight ?? 0 };
    if (o.family) row.family = o.family;
    // P2-712 run 3: the outfit's cloth layer offset (clothBase)
    const cb = clothBase(wardrobe, o);
    if (cb > 0) row.clothBase = cb;
    else delete row.clothBase;
    // the near level keeps the whole dressed mesh (body less the skin under the cloth, plus the garments), or (P2-707)
    // the outfit's `near` ceiling
    if (Array.isArray(b.lods) && b.lods.length) row.lods = b.lods.map((l, i) => (i === 0 ? { ...l, tris: o.near || Math.max(l.tris, NEAR_TRIS) } : l));
    if (b.src) {
      const f = `${baseOf(b.src)}__${o.id}.fbx`;
      delete row.src;
      row.dressed = f;
      row.scene = `res://characters/mh_src/${f}`;
      pairs.set(`${baseOf(b.src)}|${o.id}`, [baseOf(b.src), o.id]);
    } else {
      row.blend = { ...b.blend, a: `${baseOf(b.blend.a)}__${o.id}.fbx`, b: `${baseOf(b.blend.b)}__${o.id}.fbx` };
      for (const s of [b.blend.a, b.blend.b]) pairs.set(`${baseOf(s)}|${o.id}`, [baseOf(s), o.id]);
    }
    rows.push(row);
    }
  }
  return { rows, pairs: [...pairs.values()] };
}

/** bodies.json with the outfit rows put in (by id: replaced in place, new ones after the plain rows). */
export function upsertRows(bodies, rows) {
  const list = [...(bodies.bodies || [])];
  for (const r of rows) {
    const i = list.findIndex((x) => x.id === r.id);
    if (i >= 0) list[i] = r;
    else list.push(r);
  }
  return { ...bodies, bodies: list };
}

function unzipPack(dir, licences, pack) {
  const p = (licences.packs || []).find((x) => x.pack === pack);
  if (!p) throw new Error(`pack ${pack} is not in mh_licences.json`);
  // P2-712: the garments this repo authors (mh_dress.mjs --author) are committed, not zipped
  if (pack === AUTHORED_PACK) return AUTHORED;
  const to = path.join(CACHE, pack);
  if (fs.existsSync(path.join(to, 'clothes')) || fs.existsSync(path.join(to, 'hair'))) return to;
  fs.mkdirSync(to, { recursive: true });
  const r = spawnSync('unzip', ['-oq', path.join(dir, 'packs', p.zip), '-d', to], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`unzip ${p.zip} failed: ${r.stderr}`);
  return to;
}

/** (P2-712) The Blender job of --author: the garments' dials, each on the settings of its `on` body. */
export function authorJob(ids, manifest) {
  const on = AUTHOR_GARMENTS[ids[0]].on;
  const f = manifest.files.find((x) => baseOf(x.name) === on);
  if (!f) throw new Error(`no body ${on} in the manifest`);
  if (ids.some((id) => AUTHOR_GARMENTS[id].on !== on)) throw new Error('--author: one run authors on one body');
  return { settings: f.settings, garments: ids.map((id) => ({ id, ...AUTHOR_GARMENTS[id], name: AUTHOR_GARMENTS[id].asset,
    dir: path.join(AUTHORED, 'clothes', AUTHOR_GARMENTS[id].asset), author: 'Kalesh', licence: 'CC0' })) };
}

async function author(args) {
  const t0 = Date.now();
  const dir = deliveryDir(ROOT);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mh_author_'));
  fs.writeFileSync(path.join(tmp, 'job.json'), JSON.stringify(authorJob(args.author, manifest)));
  const r = spawnSync(BLENDER, ['-b', '-P', path.join(ROOT, 'tools/characters/mh_author_blender.py'), '--', path.join(tmp, 'job.json'), path.join(tmp, 'out.json')],
    { cwd: ROOT, encoding: 'utf8', timeout: 1800000, maxBuffer: 64 * 1024 * 1024 });
  if (!fs.existsSync(path.join(tmp, 'out.json'))) { console.log(`mh_dress: author failed (exit ${r.status})\n${(r.stdout + r.stderr).slice(-3000)}`); process.exit(1); }
  const res = JSON.parse(fs.readFileSync(path.join(tmp, 'out.json'), 'utf8'));
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const g of res.rows) {
    g.mhclo = path.relative(ROOT, g.mhclo);
    fs.writeFileSync(path.join(ROOT, path.dirname(g.mhclo), 'layout.json'), `${JSON.stringify(g, null, 2)}\n`);
    console.log(`author ${g.id}: ${g.mhclo} ${g.vertices} v ${g.tris} tris, ${g.deleteVerts} skin vertices in its delete group, round trip on its own body ${g.roundTripMm} mm`);
  }
  // run 2: each garment's own maps (a diffuse of its weave, folds, placket, collar band and hem stitches) and .mhmat
  for (const g of res.rows) {
    const m = await paintMaps(path.join(ROOT, path.dirname(g.mhclo)), g, AUTHOR_GARMENTS[g.id]);
    console.log(`maps ${g.id}: ${m.files.join(', ')} (${m.size} px, ${m.features.join(', ')})`);
  }
  console.log(`mh_dress: ${res.rows.length} garments authored in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) { console.log(`mh_dress: ${args.error}\n${USAGE}`); process.exit(2); }
  if (args.help) { console.log(USAGE); process.exit(0); }
  if (args.author.length) { await author(args); return; }
  if (args.maps.length) {
    for (const id of args.maps) {
      const dir = path.join(AUTHORED, 'clothes', AUTHOR_GARMENTS[id].asset);
      const m = await paintMaps(dir, JSON.parse(fs.readFileSync(path.join(dir, 'layout.json'), 'utf8')), AUTHOR_GARMENTS[id]);
      console.log(`maps ${id}: ${m.files.join(', ')} (${m.size} px, relief ${m.reliefMm} mm, ${m.features.join(', ')})`);
    }
    return;
  }
  const t0 = Date.now();
  const dir = deliveryDir(ROOT);
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) { console.log(`mh_dress: failed (no ${dir}/manifest.json; the MakeHuman delivery is gitignored, main checkout only)`); process.exit(1); }
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const wardrobe = readJson(WARDROBE);
  const licences = readJson(LICENCES);
  const credits = readJson(CREDITS);
  const hair = readJson(HAIR);
  const bad = [...checkWardrobe(wardrobe, licences, credits), ...checkHair(hair, licences, credits)];
  if (bad.length) { console.log(`mh_dress: wardrobe.json refused:\n  ${bad.join('\n  ')}`); process.exit(1); }
  const bodies = readJson(BODIES);
  const { rows, pairs } = outfitRows(bodies, wardrobe, args.outfits);
  const files = manifest.files.filter((f) => (!args.bodies.length || args.bodies.includes(baseOf(f.name)))
    && (!args.outfits.length || pairs.some((p) => p[0] === baseOf(f.name))));
  if (!files.length) { console.log(`mh_dress: no body of ${args.bodies.join(', ')} in the manifest\n${USAGE}`); process.exit(2); }
  fs.mkdirSync(MH_SRC, { recursive: true });
  const face = args.checkOnly ? [] : faceJob(systemAssets());
  const job = { bodies: files.map((f) => {
    const base = baseOf(f.name);
    const outfits = args.checkOnly ? [] : pairs.filter((p) => p[0] === base).map(([, oid]) => {
      const o = wardrobe.outfits.find((x) => x.id === oid);
      const hairOf = (h) => path.join(unzipPack(dir, licences, h.pack), 'hair', h.asset, `${h.asset}.mhclo`);
      return { id: oid, base: `${base}__${oid}`, out: path.join(MH_SRC, `${base}__${oid}.fbx`), face: [...face, ...hairJob(hair, o.sex, hairOf)], garments: garmentJob(wardrobe, o, (r) => path.join(unzipPack(dir, licences, r.pack), 'clothes', r.asset, `${r.asset}.mhclo`)) };
    });
    return { name: base, fbx: path.join(dir, f.name), settings: f.settings, outfits };
  }) };
  // the skin under each outfit's cloth is found on every body of the delivery (one topology for all; see the Blender half)
  if (!args.checkOnly) {
    job.cover = {};
    for (const oid of new Set(pairs.map((p) => p[1]))) {
      const o = wardrobe.outfits.find((x) => x.id === oid);
      // P2-707: an outfit made for some bodies is probed on those (and a blend's sources) only
      const probe = manifest.files.filter((f) => !Array.isArray(o.bodies) || o.bodies.includes(baseOf(f.name)));
      job.cover[oid] = { outfit: { id: oid, base: `cover__${oid}`, out: '', garments: garmentJob(wardrobe, o, (r) => path.join(unzipPack(dir, licences, r.pack), 'clothes', r.asset, `${r.asset}.mhclo`)) },
        bodies: probe.map((f) => ({ name: baseOf(f.name), settings: f.settings })) };
    }
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mh_dress_'));
  job.faceDir = path.join(tmp, 'face');
  fs.writeFileSync(path.join(tmp, 'job.json'), JSON.stringify(job));
  const r = spawnSync(BLENDER, ['-b', '-P', PY, '--', path.join(tmp, 'job.json'), path.join(tmp, 'out.json')],
    { cwd: ROOT, encoding: 'utf8', timeout: 5400000, maxBuffer: 256 * 1024 * 1024 });
  if (!fs.existsSync(path.join(tmp, 'out.json'))) { console.log(`mh_dress: Blender failed (exit ${r.status})\n${(r.stdout + r.stderr).slice(-3000)}`); process.exit(1); }
  const res = JSON.parse(fs.readFileSync(path.join(tmp, 'out.json'), 'utf8'));
  const out = res.rows;
  for (const [oid, n] of Object.entries(res.cover || {})) console.log(`cover ${oid}: ${n} skin vertices under the cloth on 80 percent or more of the ${(job.cover[oid] || {}).bodies?.length ?? manifest.files.length} bodies it fits removed, ${(res.kept || {})[oid] ?? 0} kept out of the delete groups as they show at an opening (${res.coverSeconds} s for every cover pass)`);
  fs.rmSync(tmp, { recursive: true, force: true });
  let fails = 0;
  let dressed = 0;
  for (const b of out) {
    for (const o of b.outfits || []) {
      const parts = (o.face || []).filter((f) => f.slot !== 'hair');
      const ft = parts.reduce((a, f) => a + f.tris, 0);
      for (const f of (o.face || []).filter((x) => x.slot === 'hair' && x.tris > HAIR_TRIS)) b.error = b.error || `hair ${f.id} ${f.tris} triangles over ${HAIR_TRIS}`;
      console.log(`face ${b.name} ${o.id}: ${parts.map((f) => `${f.id} ${f.tris} tris${f.trisBefore !== f.tris ? ` (of ${f.trisBefore})` : ''}`).join(', ')}; ${ft} added to the near level (${FACE_TRIS} or less: ${ft <= FACE_TRIS ? 'pass' : 'FAIL'})`);
      if (ft > FACE_TRIS) b.error = b.error || `face parts ${ft} triangles over ${FACE_TRIS}`;
    }
    const ok = !b.error && b.gapMm != null && b.gapMm <= GAP_MM && b.vertices[0] === b.vertices[1];
    if (!ok) fails++;
    const fits = (b.outfits || []).map((o) => `${o.id} ${o.vertices} v (skin ${o.skinVertices}: ${o.skinRemoved - (o.coveredRemoved || 0)} by the delete groups, ${o.coveredRemoved || 0} covered; ${o.reweighted ?? '?'} reweighted and ${o.sunk ?? '?'} sunk under the cloth, ${o.flared ?? '?'} hem vertices flared; ${o.garments.map((g) => `${g.id} ${g.vertices}`).join(', ')}) ${o.seconds} s`);
    dressed += (b.outfits || []).length;
    console.log(`${ok ? 'pass' : 'FAIL'} ${b.name}: recreated ${b.vertices ? b.vertices.join(' vs ') : '?'} vertices, largest gap ${b.gapMm ?? '?'} mm (mean ${b.meanGapMm ?? '?'} mm), ${b.bones} bones${fits.length ? `; ${fits.join('; ')}` : ''}${b.error ? `  ERROR ${b.error}\n${b.trace}` : ''}`);
    for (const o of b.outfits || []) fs.writeFileSync(path.join(MH_SRC, `${o.id ? `${b.name}__${o.id}` : b.name}.fbx.import`), mhImport(`${b.name}__${o.id}.fbx`));
  }
  for (const l of hairTable(out)) console.log(l);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`mh_dress: ${out.length - fails} of ${out.length} bodies recreated within ${GAP_MM} mm; ${dressed} dressed files in ${secs} s`);
  if (fails) process.exit(1);
  if (args.rows && !args.checkOnly) {
    const ran = new Set(pairs.map((p) => p[1]));
    for (const it of wardrobe.items) {
      const used = wardrobe.outfits.filter((o) => o.items.includes(it.id)).map((o) => o.id);
      // P2-707: a run of some outfits leaves the fits of garments it did not dress
      if (!used.some((u) => ran.has(u))) continue;
      const now = out.flatMap((b) => (b.outfits || []).filter((o) => used.includes(o.id)).map(() => b.name));
      it.fits = [...new Set([...(args.outfits.length ? it.fits || [] : []), ...now])].sort();
    }
    fs.writeFileSync(path.join(ROOT, WARDROBE), `${JSON.stringify(wardrobe, null, 2)}\n`);
    const next = upsertRows(bodies, rows);
    fs.writeFileSync(path.join(ROOT, BODIES), `${JSON.stringify(next, null, 2)}\n`);
    console.log(`mh_dress: ${rows.length} outfit rows in ${BODIES} (${rows.filter((x) => x.blend).length} blends); next: node tools/characters/crowd_build.mjs ${rows.map((x) => x.id).slice(0, 2).join(' ')} ...`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
