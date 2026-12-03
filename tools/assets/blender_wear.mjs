// Baked wear states (P2-826, harness/design/BLENDER_TASKS.md A2; OWNER_EYE.md "How assets are made"): the Node side of
// blender_bake.mjs --wear. Holds the three states (new, used, old), the area class rule that picks one (the area
// profile's own wear number: heavy in the old city, light in CP), the per material bare colours of the kinds proven
// on, the CC0 scans that break the masks up (fetched once from ambientCG into the gitignored data/wear/ and pinned
// in data/SOURCES.json with licence and URL), and the tripwire that keeps procedural noise out of the wear scripts.
// The Blender half is tools/assets/wear_blender.py.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { unsafeEntries } from './surface_sets_lib.mjs';

export const WEAR_ORDER = ['new', 'used', 'old'];

/**
 * The states. edge, dirt and foot: how far each mask reaches (0 none, 1 everywhere its shape allows); foot_m: the
 * height of the dust band in metres; fade: sun fade of the paint; breakup and contrast: how strongly the scan cuts
 * the mask's outline; chip: the edge scan value above which paint is gone (SurfaceImperfections015 p90 0.53, p70
 * 0.37, p40 0.23: about a tenth, a third and most of an arris chips). Numbers from the dated street photos of BLENDER_TASKS.md A2 (CP props kept clean, old city props
 * chipped to the substrate on every arris and dusty to the knee).
 */
export const WEAR_STATES = {
  new: { edge: 0.25, chip: 0.53, dirt: 0.35, foot: 0.7, foot_m: 0.1, fade: 0.0, curv_gain: 10, breakup: 0.9, contrast: 4.0, grime: 0.5, dirt_strength: 0.5, foot_strength: 0.35 },
  used: { edge: 0.5, chip: 0.37, dirt: 0.6, foot: 0.8, foot_m: 0.25, fade: 0.12, curv_gain: 10, breakup: 0.9, contrast: 4.0, grime: 0.45, dirt_strength: 0.75, foot_strength: 0.6 },
  old: { edge: 0.75, chip: 0.23, dirt: 0.85, foot: 0.9, foot_m: 0.45, fade: 0.28, curv_gain: 10, breakup: 1.0, contrast: 3.5, grime: 0.4, dirt_strength: 0.9, foot_strength: 0.85 },
};

/** The state an area wear number (0 to 1, harness/data/areas/profiles/<id>.json `wear`) picks. */
export function wearStateFor(wear) {
  const w = Number(wear);
  if (!Number.isFinite(w) || w < 0 || w > 1) throw new Error(`area wear must be a number from 0 to 1, got ${wear}`);
  return w < 0.3 ? 'new' : w < 0.6 ? 'used' : 'old';
}

/** The state of an area profile (its `wear` number). Throws on an unknown profile or one without a number. */
export function areaWearState(profileId, root) {
  const f = path.join(root, 'harness', 'data', 'areas', 'profiles', `${profileId}.json`);
  if (!/^[a-z0-9_]+$/.test(String(profileId)) || !fs.existsSync(f)) throw new Error(`no area profile ${profileId}`);
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (typeof p.wear !== 'number') throw new Error(`area profile ${profileId} has no wear number`);
  return wearStateFor(p.wear);
}

/** The --wear value: bare (true) or "all" is every state, else a comma list of states. Returns the ordered list. */
export function parseWear(v) {
  if (v == null || v === false) return [];
  if (v === true || v === 'all') return [...WEAR_ORDER];
  const asked = String(v).split(',').map((s) => s.trim()).filter(Boolean);
  const bad = asked.filter((s) => !WEAR_ORDER.includes(s));
  if (!asked.length || bad.length) throw new Error(`--wear takes ${WEAR_ORDER.join(', ')}, a comma list of them or all; got ${v}`);
  return WEAR_ORDER.filter((s) => asked.includes(s));
}

/**
 * Per kind and library material: bare, the colour a chipped edge shows (what is under the paint, sRGB hex); rough,
 * the material's roughness; bare_rough, the chipped edge's. A kind missing here gets DEFAULT_MATERIAL for every slot.
 */
export const DEFAULT_MATERIAL = { bare: '#9a958c', rough: 0.8, bare_rough: 0.85 };
export const WEAR_KINDS = {
  bollard_striped: {
    kit_paint: { bare: '#a8a296', rough: 0.55, bare_rough: 0.9 },
    concrete_precast: { bare: '#bdb7aa', rough: 0.9, bare_rough: 0.92 },
  },
  handcart: {
    metal_painted: { bare: '#7d6a52', rough: 0.6, bare_rough: 0.85 },
    wood_plank: { bare: '#a1978a', rough: 0.85, bare_rough: 0.9 },
    metal_painted_dark: { bare: '#8e8b85', rough: 0.7, bare_rough: 0.45 },
    plastic_moulded: { bare: '#b9b4aa', rough: 0.6, bare_rough: 0.75 },
  },
  // (P2-830) roto-moulded plastic does not chip to another colour: a scuff is the same red, sun-faded and dulled
  barricade_water_red: {
    plastic_moulded: { bare: '#c98a7e', rough: 0.6, bare_rough: 0.78 },
    print_sign: { bare: '#d8d2c6', rough: 0.5, bare_rough: 0.8 },
  },
};

/**
 * How far the curvature bake looks (metres, bake_blender.py curv_m; default 0.004) per kind. The edge mask reaches as
 * far as the curvature does: a 4 mm reach on a handcart's 4 mm arris is a 1 px line at 3 m, while a thela's green
 * paint is chipped back a centimetre or two along every arris (Street View 04 of Netaji Subhash Marg, 2025-10).
 */
export const WEAR_CURV_M = { handcart: 0.015, barricade_water_red: 0.012 };

/** The material table of a kind for the Blender job: every material of the glb gets an entry. */
export function wearMaterials(kind, materialNames) {
  const k = WEAR_KINDS[kind] || {};
  return Object.fromEntries(materialNames.map((m) => [m, { ...DEFAULT_MATERIAL, ...(k[m] || {}) }]));
}

/** The library surface tones of a kind's game script (OPTS "<material>": {"tone": Color("#rrggbb")}), sRGB 0..1. */
export function materialTones(gd) {
  const out = {};
  const re = /"([a-z0-9_]+)"\s*:\s*\{[^\n]*?"tone"\s*:\s*Color\("#([0-9a-fA-F]{6})"\)/g;
  for (const m of String(gd).matchAll(re)) out[m[1]] = [0, 2, 4].map((i) => Math.round((parseInt(m[2].slice(i, i + 2), 16) / 255) * 1e4) / 1e4);
  return out;
}

/**
 * The scans, all CC0 from ambientCG (licence row ambientcg_cc0 in harness/data/licence_records.json). role: what the
 * scan does in the masks; map: the file of the 2K-PNG archive used; tile_m: one tile every so many metres on the prop.
 */
export const WEAR_SCANS = {
  edge: { asset: 'SurfaceImperfections015', map: 'Opacity', tile_m: 0.5, why: 'blotchy grunge: the outline of chips along an arris' },
  streak: { asset: 'SurfaceImperfections003', map: 'Opacity', tile_m: 0.7, why: 'vertical streaky grime: dirt in grooves and dust rising from the foot' },
  dust: { asset: 'Ground054', map: 'Color', tile_m: 0.45, why: 'dry tan ground: the colour of Delhi footpath dust and grime' },
};
export const scanUrl = (asset) => `https://ambientcg.com/get?file=${asset}_2K-PNG.zip`;
export const scanPage = (asset) => `https://ambientcg.com/a/${asset}`;
export const scanPinKey = (asset) => `wear_${asset}`;

/**
 * The words of a procedural texture: a wear mask must come from the baked maps and the scans only. Returns the
 * matching lines of a script's text (comments included: the tripwire is deliberately blunt).
 */
const NOISE_RE = /noise|musgrave|voronoi|wave_?texture|texwave|white_?noise|perlin|simplex|fbm|hash3|random|gradient_?texture|texgradient/i;
export function noiseHits(text) {
  return String(text).split('\n').map((l, i) => ({ line: i + 1, text: l })).filter((l) => NOISE_RE.test(l.text));
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/**
 * Fetches (or offline, checks) the scans: data/wear/ambientcg/<asset>/<asset>_2K-PNG.zip, pinned in data/SOURCES.json
 * under wear_<asset>, unpacked into a fresh folder after checking every entry name. Returns {role: {file, tile_m,
 * asset, url, page, licence}}. ctx: {root, offline, fetch}.
 */
export async function ensureScans(ctx) {
  const pinsFile = path.join(ctx.root, 'data', 'SOURCES.json');
  const pins = JSON.parse(fs.readFileSync(pinsFile, 'utf8'));
  let changed = false;
  const out = {};
  for (const [role, s] of Object.entries(WEAR_SCANS)) {
    const dir = path.join(ctx.root, 'data', 'wear', 'ambientcg', s.asset);
    const zip = path.join(dir, `${s.asset}_2K-PNG.zip`);
    const key = scanPinKey(s.asset);
    const url = scanUrl(s.asset);
    const pin = pins.files[key];
    const okOnDisk = pin && fs.existsSync(zip) && sha(fs.readFileSync(zip)) === pin.sha256;
    if (!okOnDisk) {
      if (ctx.offline) throw new Error(`${path.relative(ctx.root, zip)} is missing or changed (pinned as ${key}): run once online`);
      fs.mkdirSync(dir, { recursive: true });
      const r = await (ctx.fetch || fetch)(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (pin && pin.sha256 !== sha(buf)) throw new Error(`${s.asset}: the download differs from its pin (sha256 ${sha(buf).slice(0, 12)})`);
      fs.writeFileSync(zip, buf);
      pins.files[key] = {
        file: path.relative(ctx.root, zip), bytes: buf.length, sha256: sha(buf), date: new Date().toISOString().slice(0, 10), url,
        licence: 'CC0 1.0', licenceUrl: 'https://docs.ambientcg.com/license/',
        credit: `Created using ${s.asset} from ambientCG.com, licensed under the Creative Commons CC0 1.0 Universal License`,
        note: `P2-826 baked wear: the ${s.map} map of ${s.asset} (${scanPage(s.asset)}), ${s.why}; tools/assets/blender_wear.mjs`,
      };
      changed = true;
    }
    const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').map((n) => n.trim()).filter(Boolean);
    const bad = unsafeEntries(names);
    if (bad.length) throw new Error(`${path.basename(zip)} has unsafe entries: ${bad.join(', ')}`);
    const want = names.find((n) => n.endsWith(`_${s.map}.png`));
    if (!want) throw new Error(`${path.basename(zip)} has no ${s.map} map`);
    const un = path.join(dir, 'unpacked');
    const file = path.join(un, want);
    if (!fs.existsSync(file)) {
      fs.rmSync(un, { recursive: true, force: true });
      fs.mkdirSync(un);
      execFileSync('unzip', ['-q', zip, want, '-d', un]);
    }
    out[role] = { file, tile_m: s.tile_m, asset: s.asset, map: s.map, url, page: scanPage(s.asset), licence: 'CC0-1.0' };
  }
  if (changed) fs.writeFileSync(pinsFile, `${JSON.stringify(pins, null, 2)}\n`);
  return out;
}

/** The wear part of a Blender job. */
export function wearJob({ kind, states, scans, materials, py }) {
  return {
    py, order: states, samples: 4,
    states: Object.fromEntries(states.map((s) => [s, WEAR_STATES[s]])),
    scans: Object.fromEntries(Object.entries(scans).map(([r, s]) => [r, { file: s.file, tile_m: s.tile_m }])),
    materials: wearMaterials(kind, materials),
  };
}
