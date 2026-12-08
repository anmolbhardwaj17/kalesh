#!/usr/bin/env node
// Asset intake gate (P2-150, system audit S1): nothing enters the game without passing its spec. Imports a GLB, glTF or
// FBX through Godot's own importers (tools/assets/intake.gd, headless, in an empty scratch project), judges it against
// the kind's spec in the asset library (tools/assets/intake_lib.mjs) and writes the report to
// harness/reports/intake/<kind>.json (the Props page shows it). A pass copies the model to
// game/assets/library/<kind>/<kind>.glb with asset.json (state candidate) and records `intake` on the kind in
// harness/data/asset_library.json; a fail prints each reason and exits 1. An asset becomes approved only after a critic
// or the judge scores it in place (asset library state rule, P2-137). P2-949: the source is the maker class (sourced_model,
// blender_model, blender_bake); code_model comes in only with --blockout and is never approved; `counts` prints the
// kinds by maker class. P2-827: each material slot's base colour range is printed and judged (30 to 240 sRGB,
// tools/assets/base_colour_lib.mjs; a new asset outside it is refused unless harness/data/base_colour_exceptions.json
// lists it with a reason); `audit` measures the whole library and writes harness/reports/lookdev/base_colour_audit.json.
// P2-950: a kind turns approved only with a look-dev record (lookdev {sheet, date, lights, reader}) whose reader check
// holds; `lookdev <kind> --sheet <file> --lights <rig>` records it (tools/assets/lookdev_lock.mjs), `lookdev` alone
// lists the kinds approved before look-dev (tools/assets/lookdev_lock_lib.mjs).
const USAGE = `usage: node tools/assets/intake.mjs <model.glb|.gltf|.fbx> --kind <library kind id> --licence <licence>
         [--source sourced_model|blender_model|blender_bake|cc0_library|ai_3d|owner_upload|code_model] [--blockout]
         [--url <source page>] [--author "..."] [--map slot=library_material,...] [--dry] [--json]
       node tools/assets/intake.mjs counts [--json]
       node tools/assets/intake.mjs audit [--json]
       node tools/assets/intake.mjs lookdev [--json]
       node tools/assets/intake.mjs lookdev <kind> --sheet <sheet image> --lights calibrated|day_cycle
         [--bar hero|common] [--date YYYY-MM-DD] [--dry] [--json]
  --kind     the asset library kind (node harness/bin/asset_library.mjs list); parametric kinds are never imported
  --licence  CC0-1.0, CC-BY-4.0, "own work (project)", "owner, <tool> commercial use", ...; CC0-1.0 implies
             --source cc0_library, CC-BY-4.0 implies sourced_model; a CC-BY model needs its page (--url) and a line
             in game/data/credits.json whose source names that page
  --source   the maker class (P2-949): sourced_model (CC0 or CC-BY with its page), blender_model (built in Blender),
             blender_bake (Blender detail baked onto a code mesh); a .glb stamped by blender_bake.mjs names its own
  --blockout take a code_model in as a blockout: code is blockout only and never becomes approved
  --url      the source page (needed for sourced_model, cc0_library, ai_3d and any CC-BY licence)
  --map      material slot names that are not library ids: "Stone=stone_sandstone_red,Metal=metal_painted"
  --dry      judge and write the report, but copy nothing and leave the library alone
  --json     print the report as JSON
  counts     the kinds of the asset library by maker class (the intake's source when a model passed it, else the
             kind's source) and the blockout count: the number the world status sheet reads
  audit      the base colour of every model in game/assets/library and every library material tone against 30 to
             240 sRGB (P2-827): count and ids outside, written to harness/reports/lookdev/base_colour_audit.json;
             existing assets are reported, never refused
  lookdev    (P2-950) a kind turns approved (spec and a verified judge pass) only with a look-dev record: the sheet
             harness/reports/lookdev/<kind or kind__variant>/<date>.jpg (tools/look/lookdev.mjs), its date, the light
             rig it was drawn in (--lights) and the Sonnet reader's reader.json beside it, which must pass
             harness/bin/lookdevread.mjs check at its bar (--bar overrides); refused or blocked, nothing is written.
             (P2-1012) For a blender_bake or blender_model intake the lock stands in for the judge pass (no score gate
             under the plan): approved with approvedBy lookdev_lock when its bar is the kind's (hero for cc_ and cp_
             kinds); the record names the intake model (model: sha256), and a new model needs a new sheet.
             With no kind: the counts, the kinds approved before look-dev (kept while their model is the same) and the
             kinds the judge passed that wait for a sheet
  base colour: every run prints each material slot's min and max base colour (sRGB levels; a texture judged on its
             1st to 99th percentile, metal on the low end only); a new asset outside 30 to 240 is refused unless
             harness/data/base_colour_exceptions.json lists its kind and slot with a reason
  exit 0 pass, 1 refused (each reason printed), 2 usage`;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import { resolveGodot } from '../../harness/bin/godot.mjs';
import { formatLibrary } from '../../harness/bin/asset_library_lib.mjs';
import { judgeIntake, parseMap, intakeRecord, recordIntake, glbMakerStamp, makerCounts, tilingOfGlb, classLines } from './intake_lib.mjs';
import { rangeLine, exceptionsProblems, textureRange, OWN_MAKERS } from './base_colour_lib.mjs';
import { capGlbImages } from './atlas_fill.mjs';
import { finishMap } from './atlas_fill.mjs';
import { auditLibrary, auditText } from './base_colour_audit.mjs';
import { recordLookdev } from './lookdev_lock.mjs';
import { lookdevStatus, statusText } from './lookdev_lock_lib.mjs';

// real path: Godot warns on a case mismatch when the shell's cwd spells the folder differently
const HERE = fs.realpathSync.native(path.dirname(fileURLToPath(import.meta.url)));
const FLAGS = ['kind', 'licence', 'source', 'url', 'author', 'map', 'dry', 'json', 'blockout'];
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const rel = (f) => (path.resolve(f).startsWith(ROOT + path.sep) ? path.relative(ROOT, path.resolve(f)) : path.resolve(f));

export const FILES = {
  library: path.join(ROOT, 'harness', 'data', 'asset_library.json'),
  sizes: path.join(ROOT, 'harness', 'data', 'asset_sizes.json'),
  materials: path.join(ROOT, 'game', 'data', 'materials.json'),
  credits: path.join(ROOT, 'game', 'data', 'credits.json'),
  reports: path.join(ROOT, 'harness', 'reports', 'intake'),
  assets: path.join(ROOT, 'game', 'assets', 'library'),
  exceptions: path.join(ROOT, 'harness', 'data', 'base_colour_exceptions.json'),
  audit: path.join(ROOT, 'harness', 'reports', 'lookdev', 'base_colour_audit.json'),
  surfaces: path.join(ROOT, 'game', 'assets', 'surfaces'),
};

/** (P2-1055) The library's surface sets a tiling slot may draw: {id: set.json} for every game/assets/surfaces/<id>/. */
export function surfaceSets(dir = FILES.surfaces) {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return out; }
  for (const n of names) {
    const j = readJ(path.join(dir, n, 'set.json'), null);
    if (j) out[n] = j;
  }
  return out;
}

/** (P2-827) What the base colour row needs: materials.json `materials` and the exceptions (with the file's own problems). */
export function colourInputs() {
  const file = readJ(FILES.exceptions, null);
  return { materials: readJ(FILES.materials, { materials: {} }).materials || {}, exceptions: Array.isArray(file?.exceptions) ? file.exceptions : [], problems: exceptionsProblems(file) };
}

/** Measures a model through Godot (headless, an empty scratch project so no game autoload runs). With `outGlb` it also
 * writes the model as .glb. Returns the measurement; throws with a plain message when Godot cannot read it. */
export async function measureModel(file, outGlb = '') {
  const g = await resolveGodot({ allowDownload: true });
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-intake-'));
  try {
    fs.writeFileSync(path.join(proj, 'project.godot'), 'config_version=5\n\n[application]\nconfig/name="intake"\n');
    const args = ['--headless', '--path', proj, '-s', path.join(HERE, 'intake.gd'), '--', path.resolve(file), ...(outGlb ? [path.resolve(outGlb)] : [])];
    const r = spawnSync(g.path, args, { encoding: 'utf8', timeout: 240000, maxBuffer: 64 * 1024 * 1024 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const failed = /INTAKE_FAIL (.*)/.exec(out);
    if (failed) throw new Error(failed[1].trim());
    const line = out.split('\n').find((l) => l.startsWith('INTAKE_JSON '));
    if (!line) throw new Error(r.error?.code === 'ETIMEDOUT' ? 'Godot took too long to import the model' : 'Godot gave no measurement');
    return JSON.parse(line.slice('INTAKE_JSON '.length));
  } finally {
    fs.rmSync(proj, { recursive: true, force: true });
  }
}

// (P2-1004) The wear states of a Blender bake (blender_bake.mjs --wear): maps beside the glb, copied into the library
// beside the baked model as WebP of at most WEAR_SIDE px a side (the game picks a state per instance).
export const WEAR_STATES = ['new', 'used', 'old'];
const WEAR_SIDE = 2048;
const JUDGE_SIDE = 256;

/** The wear maps beside a baked glb: [{state, albedo, roughness}] for every state whose albedo is there. */
export function wearMaps(glb, kindId) {
  const dir = path.dirname(path.resolve(glb));
  return WEAR_STATES.map((state) => ({ state, albedo: path.join(dir, `${kindId}_albedo_${state}.png`), roughness: path.join(dir, `${kindId}_roughness_${state}.png`) }))
    .filter((w) => fs.existsSync(w.albedo)).map((w) => ({ ...w, roughness: fs.existsSync(w.roughness) ? w.roughness : null }));
}

/** The base colour rows of the wear states (each albedo judged where the bake's own albedo is opaque: on the model). */
export async function wearRanges(glb, kindId) {
  const maps = wearMaps(glb, kindId);
  if (!maps.length) return [];
  const { default: sharp } = await import('sharp');
  const px = async (f) => (await sharp(f).ensureAlpha().resize(JUDGE_SIDE, JUDGE_SIDE, { kernel: 'nearest' }).raw().toBuffer());
  const base = path.join(path.dirname(path.resolve(glb)), `${kindId}_albedo.png`);
  const mask = fs.existsSync(base) ? await px(base) : null;
  const rows = [];
  for (const w of maps) {
    const r = textureRange(`wear ${w.state}`, await px(w.albedo), mask);
    if (r) rows.push(r);
  }
  return rows;
}

/** Copies the wear maps into the library folder `dir` (WebP, at most WEAR_SIDE a side, the empty atlas filled from
 * the islands around it so far mips show no black seams; atlas_fill.mjs). Returns the written files. */
async function copyWear(maps, dir, kindId, glb) {
  const { default: sharp } = await import('sharp');
  const base = path.join(path.dirname(path.resolve(glb)), `${kindId}_albedo.png`);
  const mask = fs.existsSync(base) ? base : null;
  const wrote = [];
  for (const w of maps) {
    for (const [part, src] of [['albedo', w.albedo], ['roughness', w.roughness]]) {
      if (!src) continue;
      const f = path.join(dir, `${kindId}_${part}_${w.state}.webp`);
      const { data, info } = await finishMap(src, mask, WEAR_SIDE);
      const img = sharp(data, { raw: info });
      await (part === 'albedo' ? img.removeAlpha().webp({ quality: 92 }) : img.greyscale().webp({ quality: 92 })).toFile(f);
      wrote.push(f);
    }
  }
  return wrote;
}

function out(msg) { console.log(msg); }

/** The counts by maker class as text lines (P2-949). */
export function countsText(c) {
  const lines = [`maker classes over ${c.total} kinds (${rel(FILES.library)}; the intake's source when a model passed it, else the kind's source)`];
  for (const [m, n] of Object.entries(c.byMaker)) lines.push(`  ${m.padEnd(16)} ${n}`);
  lines.push(`  ${'new makers'.padEnd(16)} ${c.new} (sourced_model, blender_model, blender_bake)`);
  lines.push(`  ${'blockout'.padEnd(16)} ${c.blockout} (code_model taken in with --blockout, never approved)`);
  return lines.join('\n');
}

/** (P2-950) `lookdev`: the look-dev standing of the library, or one kind's look-dev record (refused when the sheet, the
 * light rig or the reader's list do not hold). */
function lookdevCmd(args) {
  const kindId = args._[1];
  const chk = checkCliArgs({ ...args, _: args._.slice(2) }, kindId ? ['sheet', 'lights', 'bar', 'date', 'dry', 'json'] : ['json'], USAGE);
  if (chk.exit !== null) { out(chk.text); return chk.exit; }
  const lib = readJ(FILES.library, null);
  if (!lib) { out(`no asset library at ${rel(FILES.library)}`); return 1; }
  if (!kindId) {
    const s = lookdevStatus(lib);
    out(args.json ? JSON.stringify(s, null, 2) : statusText(s));
    return s.refused.length ? 1 : 0;
  }
  const str = (v) => (v === undefined || v === true ? undefined : String(v));
  if (!str(args.sheet) || !str(args.lights)) { out(`lookdev <kind> needs --sheet and --lights\n\n${USAGE}`); return 2; }
  const materialIds = new Set(Object.keys(readJ(FILES.materials, { materials: {} }).materials || {}));
  const r = recordLookdev(lib, kindId, { root: ROOT, sheet: str(args.sheet), rig: str(args.lights), bar: str(args.bar), date: str(args.date), materialIds });
  if (args.json) out(JSON.stringify({ kind: kindId, ok: r.ok, refused: r.refused, blocking: r.blocking, warnings: r.warnings, record: r.record, state: r.kind?.state ?? null, dry: !!args.dry }, null, 2));
  else {
    for (const w of r.warnings) out(`note ${w}`);
    if (r.refused.length) out(`REFUSED ${kindId} look-dev:\n${r.refused.map((x) => `  - ${x}`).join('\n')}`);
    else if (!r.ok) out(`LOCK BLOCKED ${kindId} (bar ${r.bar}): ${r.blocking.length} reader row(s) a player notices\n${r.blocking.map((b) => `  - [${b.notice} m] ${b.differs}`).join('\n')}`);
  }
  if (!r.ok) return 1;
  if (!args.dry) {
    const i = lib.kinds.findIndex((k) => k.id === kindId);
    lib.kinds[i] = r.kind;
    fs.writeFileSync(FILES.library, formatLibrary(lib));
  }
  if (!args.json) out(`LOOK-DEV ${kindId}: ${r.record.sheet} (${r.record.date}, ${r.record.lights.rig}), reader lock ok at bar ${r.record.lock.bar}, ${r.record.lock.rows} row(s) for the next pass; state ${r.kind.state}${args.dry ? ' (dry run, nothing written)' : `; wrote ${rel(FILES.library)}`}`);
  return 0;
}

export async function main(argv) {
  const args = parseArgs(argv, { booleans: ['dry', 'json', 'blockout'] });
  const file = args._[0];
  if (file === 'lookdev') return lookdevCmd(args);
  if (file === 'counts') {
    const chk = checkCliArgs({ ...args, _: args._.slice(1) }, ['json'], USAGE);
    if (chk.exit !== null) { out(chk.text); return chk.exit; }
    const lib = readJ(FILES.library, null);
    if (!lib) { out(`no asset library at ${rel(FILES.library)}`); return 1; }
    const c = makerCounts(lib);
    out(args.json ? JSON.stringify(c, null, 2) : `${countsText(c)}\n  ${'look-dev'.padEnd(16)} ${lookdevStatus(lib).before.length} approved before look-dev (P2-950: intake.mjs lookdev)`);
    return 0;
  }
  if (file === 'audit') {
    const chk = checkCliArgs({ ...args, _: args._.slice(1) }, ['json'], USAGE);
    if (chk.exit !== null) { out(chk.text); return chk.exit; }
    const lib = readJ(FILES.library, null);
    if (!lib) { out(`no asset library at ${rel(FILES.library)}`); return 1; }
    const rep = await auditLibrary({ lib, dir: FILES.assets, measure: (f) => measureModel(f), ...colourInputs(), rel });
    fs.mkdirSync(path.dirname(FILES.audit), { recursive: true });
    fs.writeFileSync(FILES.audit, `${JSON.stringify(rep, null, 2)}\n`);
    out(args.json ? JSON.stringify(rep, null, 2) : `${auditText(rep)}\nwrote ${rel(FILES.audit)}`);
    return 0;
  }
  const chk = checkCliArgs({ ...args, _: args._.slice(1) }, FLAGS, USAGE);
  if (chk.exit !== null) { out(chk.text); return chk.exit; }
  if (!file) { out(`no model file\n\n${USAGE}`); return 2; }
  if (!args.kind || args.kind === true) { out(`--kind is required\n\n${USAGE}`); return 2; }
  if (!fs.existsSync(file)) { out(`no such file ${file}`); return 2; }
  const ext = path.extname(file).toLowerCase();
  if (!['.glb', '.gltf', '.fbx'].includes(ext)) { out(`${file}: the intake takes .glb, .gltf or .fbx`); return 2; }
  let map;
  try { map = parseMap(args.map === true ? '' : args.map); } catch (e) { out(e.message); return 2; }

  const lib = readJ(FILES.library, null);
  if (!lib) { out(`no asset library at ${rel(FILES.library)}: run node harness/bin/asset_library.mjs sync`); return 1; }
  const kind = lib.kinds.find((k) => k.id === args.kind);
  if (!kind) { out(`${args.kind} is not in the asset library: add it with node harness/bin/asset_library.mjs add ${args.kind} --class <class>`); return 1; }
  const materialIds = new Set(Object.keys(readJ(FILES.materials, { materials: {} }).materials || {}));
  const sizes = readJ(FILES.sizes, null);
  // (P2-949) a .glb stamped by blender_bake.mjs or a Blender build script names its maker class when --source is not given
  const stamped = ext === '.glb' && (!args.source || args.source === true) ? glbMakerStamp(fs.readFileSync(file)) : null;
  const meta = { licence: args.licence === true ? '' : args.licence, source: args.source === true || !args.source ? stamped : args.source, url: args.url === true ? null : args.url, author: args.author === true ? null : args.author, blockout: !!args.blockout };
  const credits = readJ(FILES.credits, { lines: [] });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-intake-out-'));
  let converted = ext === '.glb' ? '' : path.join(tmp, `${kind.id}.glb`);
  // (P2-1004) a Blender-made glb enters with its embedded maps at most WEAR_SIDE a side and its empty atlas filled
  if (OWN_MAKERS.includes(meta.source) && ext === '.glb') {
    const before = fs.statSync(file).size;
    const capped = await capGlbImages(fs.readFileSync(file), WEAR_SIDE);
    converted = path.join(tmp, `${kind.id}.glb`);
    fs.writeFileSync(converted, capped.buf);
    out(`maps     ${capped.images.map((i) => `${i.name} ${i.from.join('x')} to ${i.to.join('x')}`).join(', ')}; glb ${(before / 1e6).toFixed(2)} MB to ${(capped.buf.length / 1e6).toFixed(2)} MB`);
  }
  let measure;
  try {
    measure = ext === '.glb' && converted ? await measureModel(converted) : await measureModel(file, converted);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    out(`refused: Godot could not import ${file}: ${e.message}`);
    return 1;
  }
  const colour = colourInputs();
  // (P2-1004) a Blender-made model is taken in beside the code model with its wear maps, judged on its baked textures
  const own = OWN_MAKERS.includes(meta.source) && ext === '.glb';
  const wear = own ? await wearRanges(file, kind.id) : [];
  // (P2-1055) the slots the glb names as tiling are judged against their library surface set, not the atlas spec
  if (ext === '.glb') measure.tiling = tilingOfGlb(fs.readFileSync(file));
  const verdict = judgeIntake(kind, measure, { meta, map, materialIds, sizes, credits, materials: colour.materials, exceptions: colour.exceptions, wearRanges: wear, surfaceSets: surfaceSets() });
  for (const p of colour.problems) verdict.warnings.push(`base colour exceptions: ${p}`);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const date = new Date().toISOString();
  const reportFile = path.join(FILES.reports, `${kind.id}.json`);
  let wrote = null;
  if (verdict.ok && !args.dry) {
    const dir = path.join(FILES.assets, kind.id);
    fs.mkdirSync(dir, { recursive: true });
    const glb = path.join(dir, own ? `${kind.id}_baked.glb` : `${kind.id}.glb`);
    const metaFile = path.join(dir, 'asset.json');
    // (P2-1004) the code model's record stays as `code`: it is still the bake's low and the tests' build
    const prev = readJ(metaFile, null);
    const code = own ? (prev?.code || (prev && !OWN_MAKERS.includes(prev.source) ? { source: prev.source, files: prev.files, sha256: prev.sha256, measured: prev.measured, date: prev.date } : null)) : null;
    fs.copyFileSync(converted || file, glb);
    const extra = own ? await copyWear(wearMaps(file, kind.id), dir, kind.id, file) : [];
    const files = [glb, ...extra].map(rel);
    const rec = intakeRecord({ verdict, meta, files, sha256, date, report: rel(reportFile) });
    fs.writeFileSync(metaFile, `${JSON.stringify({ kind: kind.id, class: kind.class, original: path.basename(file), ...rec, ...(code ? { code } : {}) }, null, 2)}\n`);
    recordIntake(lib, kind.id, { ...rec, files: [...files, rel(metaFile)] }, { materialIds });
    lib.count = lib.kinds.length;
    fs.writeFileSync(FILES.library, formatLibrary(lib));
    wrote = [...files, rel(metaFile), rel(FILES.library)];
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  const report = {
    _doc: 'Asset intake report (P2-150, tools/assets/intake.mjs). ok: every check passed; reasons: what refused it; checks: one row per rule with the measured value and the limit.',
    kind: kind.id, class: kind.class, file: rel(file), sha256, date, engine: measure.engine || null, ok: verdict.ok,
    state: verdict.ok ? (args.dry ? 'would be candidate (dry run)' : 'candidate') : 'refused',
    reasons: verdict.reasons, warnings: verdict.warnings, checks: verdict.checks, measured: verdict.measured, summary: verdict.summary,
    licence: meta.licence || null, source: verdict.source, sourceUrl: meta.url || null, blockout: verdict.blockout, credit: verdict.credit, dry: !!args.dry, wrote,
    baseColour: verdict.baseColour || [],
  };
  fs.mkdirSync(FILES.reports, { recursive: true });
  fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  if (args.json) out(JSON.stringify(report, null, 2));
  else {
    for (const c of verdict.checks) {
      // (P2-827) the base colour row prints one line per material slot instead of its raw value
      const value = c.check === 'base_colour' ? `${c.value.length} slot(s)${c.value.map((r) => `\n       ${rangeLine(r)}`).join('')}` : JSON.stringify(c.value);
      out(`${c.ok ? 'ok  ' : 'FAIL'} ${c.check.padEnd(10)} ${value}${c.why.length ? `\n       ${c.why.join('\n       ')}` : ''}`);
    }
    for (const l of classLines(verdict.summary, verdict.summary?.texelClasses)) out(l);
    for (const w of verdict.warnings) out(`note ${w}`);
    out(verdict.ok ? `PASS ${kind.id}: ${args.dry ? 'dry run, nothing copied' : `candidate, wrote ${wrote.join(', ')}`}; report ${rel(reportFile)}` : `REFUSED ${kind.id}: ${verdict.reasons.length} reason(s); report ${rel(reportFile)}`);
  }
  return verdict.ok ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.message); process.exit(1); });
}
