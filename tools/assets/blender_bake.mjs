#!/usr/bin/env node
// High to low bake tool (P2-823, harness/design/BLENDER_TASKS.md A1; docs/ARCHITECTURE.md "Library props").
// Bakes a detailed source of a prop onto its game mesh in headless Blender (tools/assets/bake_blender.py):
//   the game mesh   the intake's model, game/assets/library/<kind>/<kind>.glb (or --low): <kind>_LOD0.. meshes, the
//                   collision body and the front marker
//   the high source --high <scan or sculpt> (CC0 or CC-BY only: --licence and --url go into the report) or the kind's
//                   recipe, tools/assets/bake_recipes/<kind>.py (the high built in Blender from the kind's profile)
// and writes into --out (default harness/reports/blender_bake/<kind>/):
//   <kind>.glb             the game mesh with a new first UV map `bake` (the old one kept as `source_uv`), its
//                          materials keep their library names and carry the baked albedo, normal and occlusion
//   <kind>_normal.png      tangent space, OpenGL (+Y), Godot's and glTF's convention
//   <kind>_occlusion.png   ambient occlusion of the high and the ground it stands on
//   <kind>_curvature.png   0.5 flat, over 0.5 convex, under 0.5 concave
//   <kind>_position.png    16 bit, the surface's place in the model's bounds (glTF x, -z, y in r, g, b)
//   <kind>_albedo.png      the colour (the scan's material, or the game mesh's own paint for a recipe)
//   bake.json              the numbers: atlas size, texel density, triangles, bounds, the intake verdict
// at 512 px a metre on LOD0 (--ppm), then judges the glb with the asset intake (tools/assets/intake.mjs measureModel
// and judgeIntake, never copied into the library: a baked model goes in only through the intake command).
// The committed asset always comes from this script; the Blender MCP is only for looking.
const USAGE = `usage: node tools/assets/blender_bake.mjs <kind> [--low <game.glb>] [--high <mesh> --licence <CC0-1.0|CC-BY-4.0> --url <page> [--author "..."]]
         [--recipe <file.py>] [--out <dir>] [--ppm 512] [--samples 32] [--preview] [--no-intake] [--json]
  <kind>       an asset library kind with a model (game/assets/library/<kind>/<kind>.glb)
  --low        the game mesh to bake onto (default the kind's library model)
  --high       a detailed mesh (.glb .gltf .obj .fbx .ply .stl); without it the kind's recipe builds one
  --recipe     a recipe file (default tools/assets/bake_recipes/<kind>.py)
  --licence    the high source's licence: CC0-1.0 or CC-BY-4.0 (a CC-BY source also needs its game/data/credits.json line)
  --out        output folder (default harness/reports/blender_bake/<kind>/)
  --ppm        texel density of LOD0 in px a metre (default 512)
  --samples    Cycles samples per bake (default 32; fixed seed, the same job bakes the same maps)
  --preview    also render the baked model beside the game mesh at 3 m and 1.5 m (preview_3m.png, preview_1m5.png)
  --no-intake  skip the intake judgement
  env BLENDER  the Blender binary (default /opt/homebrew/bin/blender)
  exit 0 baked (and intake green), 1 refused or failed (the reason printed), 2 usage`;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PY = path.join(HERE, 'bake_blender.py');
const PREVIEW_PY = path.join(HERE, 'bake_preview_blender.py');
const FLAGS = ['low', 'high', 'recipe', 'licence', 'url', 'author', 'out', 'ppm', 'samples', 'preview', 'intake', 'json'];
/** Licences a high source may carry (owner 2026-12-03: "CC0 and CC-BY"). */
export const HIGH_LICENCES = ['CC0-1.0', 'CC-BY-4.0'];
export const HIGH_EXTS = ['.glb', '.gltf', '.obj', '.fbx', '.ply', '.stl'];
export const blenderPath = (env = process.env) => env.BLENDER || '/opt/homebrew/bin/blender';
const rel = (f) => (path.resolve(f).startsWith(ROOT + path.sep) ? path.relative(ROOT, path.resolve(f)) : path.resolve(f));

/** Reads a binary glTF: {json, bin}. Throws a plain message on a file that is not one. */
export function readGlb(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.length < 20 || b.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a binary glTF (no glTF magic)');
  if (b.readUInt32LE(4) !== 2) throw new Error(`glTF version ${b.readUInt32LE(4)}, the bake reads version 2`);
  const len = b.readUInt32LE(12);
  if (b.toString('ascii', 16, 20) !== 'JSON' || 20 + len > b.length) throw new Error('the glb has no readable JSON chunk');
  let json;
  try { json = JSON.parse(b.toString('utf8', 20, 20 + len)); } catch { throw new Error('the glb JSON chunk does not parse'); }
  let o = 20 + len;
  let bin = null;
  if (o + 8 <= b.length && b.toString('ascii', o + 4, o + 8) === 'BIN\0') bin = b.subarray(o + 8, o + 8 + b.readUInt32LE(o));
  return { json, bin };
}

/** Writes a binary glTF from its JSON and BIN chunk. */
export function writeGlb(json, bin) {
  let j = Buffer.from(JSON.stringify(json), 'utf8');
  if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  const parts = [Buffer.alloc(12), Buffer.alloc(8), j];
  if (bin) {
    let bb = Buffer.from(bin);
    if (bb.length % 4) bb = Buffer.concat([bb, Buffer.alloc(4 - (bb.length % 4))]);
    const h = Buffer.alloc(8); h.writeUInt32LE(bb.length, 0); h.write('BIN\0', 4, 'ascii');
    parts.push(h, bb);
  }
  parts[1].writeUInt32LE(j.length, 0); parts[1].write('JSON', 4, 'ascii');
  const total = parts.reduce((a, p) => a + p.length, 0);
  parts[0].write('glTF', 0, 'ascii'); parts[0].writeUInt32LE(2, 4); parts[0].writeUInt32LE(total, 8);
  return Buffer.concat(parts);
}

/** The LOD level of a node name (<part>_LOD<n>), or null. */
const lodOf = (name) => { const m = /_lod(\d+)$/i.exec(String(name || '')); return m ? Number(m[1]) : null; };

/**
 * Checks a game mesh before Blender opens it: a binary glTF with at least one visible mesh node, every mesh with
 * triangles and positions. Returns {ok, reasons, lods: [{name, lod, tris}]}. Pure.
 */
export function inspectLow(buf) {
  let g;
  try { g = readGlb(buf); } catch (e) { return { ok: false, reasons: [e.message], lods: [] }; }
  const { json } = g;
  const reasons = [];
  const lods = [];
  for (const n of json.nodes || []) {
    if (n.mesh == null) continue;
    if (/-(conv)?colonly$/i.test(n.name || '')) continue;
    const mesh = (json.meshes || [])[n.mesh];
    if (!mesh) { reasons.push(`node ${n.name || '?'} names mesh ${n.mesh}, which is not in the file`); continue; }
    let tris = 0;
    for (const p of mesh.primitives || []) {
      if (p.mode != null && p.mode !== 4) { reasons.push(`${n.name}: a primitive is not triangles (mode ${p.mode})`); continue; }
      if (p.attributes?.POSITION == null) { reasons.push(`${n.name}: a primitive has no positions`); continue; }
      const acc = (json.accessors || [])[p.indices ?? p.attributes.POSITION];
      tris += Math.floor((acc?.count || 0) / 3);
    }
    if (!tris) reasons.push(`${n.name || 'a mesh'} has no triangles`);
    lods.push({ name: n.name || '', lod: lodOf(n.name), tris });
  }
  if (!lods.length) reasons.push('no visible mesh to bake onto');
  else if (lods.some((l) => l.lod != null) && !lods.some((l) => l.lod === 0)) reasons.push('LOD meshes but no <name>_LOD0');
  return { ok: reasons.length === 0, reasons, lods };
}

/** Copies the OMI physics extensions (collision bodies and shapes) of the source glb onto the nodes of the same name
 * in the baked one: Blender's glTF round trip drops them. Pure on the two JSON objects; returns the count copied. */
export function carryPhysics(src, dst) {
  const byName = new Map((dst.nodes || []).map((n) => [n.name, n]));
  let copied = 0;
  for (const n of src.nodes || []) {
    const ext = n.extensions || {};
    const keep = Object.fromEntries(Object.entries(ext).filter(([k]) => k.startsWith('OMI_physics')));
    if (!Object.keys(keep).length) continue;
    const d = byName.get(n.name);
    if (!d) continue;
    d.extensions = { ...(d.extensions || {}), ...keep };
    copied++;
  }
  if (copied) {
    const top = Object.fromEntries(Object.entries(src.extensions || {}).filter(([k]) => k.startsWith('OMI_physics')));
    if (Object.keys(top).length) dst.extensions = { ...(dst.extensions || {}), ...top };
    const used = (src.extensionsUsed || []).filter((k) => k.startsWith('OMI_physics'));
    dst.extensionsUsed = [...new Set([...(dst.extensionsUsed || []), ...used])];
  }
  return copied;
}

/**
 * The argument check of a run, before anything is read or baked. Returns {exit, text} to stop, or {job} with the
 * resolved paths. `exists` and `env` are injectable for the tests.
 */
export function planRun(argv, { exists = fs.existsSync, env = process.env } = {}) {
  const args = parseArgs(argv, { booleans: ['preview', 'json', 'no-intake'] });
  const noIntake = !!args['no-intake'];
  delete args['no-intake'];
  const kind = args._[0];
  const chk = checkCliArgs({ ...args, _: args._.slice(1) }, FLAGS, USAGE);
  if (chk.exit !== null) return { exit: chk.exit, text: chk.text };
  if (!kind || !/^[a-z0-9_]+$/.test(kind)) return { exit: 2, text: `${kind ? `bad kind id "${kind}"` : 'no kind'}\n\n${USAGE}` };
  for (const k of ['low', 'high', 'recipe', 'licence', 'url', 'author', 'out', 'ppm', 'samples']) {
    if (args[k] === true) return { exit: 2, text: `--${k} needs a value\n\n${USAGE}` };
  }
  const num = (v, d, lo, hi, name) => {
    if (v == null) return d;
    const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`--${name} must be a number from ${lo} to ${hi}, got ${v}`);
    return n;
  };
  let ppm; let samples;
  try { ppm = num(args.ppm, 512, 64, 4096, 'ppm'); samples = Math.round(num(args.samples, 32, 1, 4096, 'samples')); } catch (e) { return { exit: 2, text: e.message }; }
  const blender = blenderPath(env);
  if (!exists(blender)) return { exit: 1, text: `no Blender at ${blender}: install Blender 4.2 or newer, or set BLENDER to its binary` };
  const low = path.resolve(args.low || path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`));
  if (!exists(low)) return { exit: 1, text: `no game mesh at ${rel(low)}: run the intake for ${kind} first, or pass --low` };
  let high = null; let recipe = null;
  if (args.high) {
    high = path.resolve(args.high);
    if (!exists(high)) return { exit: 1, text: `no high mesh at ${args.high}` };
    if (!HIGH_EXTS.includes(path.extname(high).toLowerCase())) return { exit: 1, text: `${path.basename(high)}: the high mesh must be ${HIGH_EXTS.join(' ')}` };
    if (!HIGH_LICENCES.includes(args.licence)) return { exit: 1, text: `a high source needs --licence ${HIGH_LICENCES.join(' or ')} (owner 2026-12-03: CC0 and CC-BY only), got ${args.licence || 'none'}` };
    if (!/^https?:\/\//.test(String(args.url || ''))) return { exit: 1, text: 'a high source needs its page: --url https://...' };
  } else {
    recipe = path.resolve(args.recipe || path.join(HERE, 'bake_recipes', `${kind}.py`));
    if (!exists(recipe)) return { exit: 1, text: `no high source for ${kind}: pass --high <scan or sculpt> or add ${rel(recipe)}` };
  }
  const out = path.resolve(args.out || path.join(ROOT, 'harness', 'reports', 'blender_bake', kind));
  return {
    job: {
      kind, low, high, recipe, out, ppm, samples, blender, preview: !!args.preview, intake: !noIntake, json: !!args.json,
      source: high ? { licence: args.licence, url: args.url, author: args.author || null } : { licence: 'own code (project)', source: 'code_model' },
    },
  };
}

/** Writes the two names over the left and right halves of a preview. */
async function label(file, [left, right]) {
  const { default: sharp } = await import('sharp');
  const img = sharp(fs.readFileSync(file));
  const { width, height } = await img.metadata();
  const esc = (t) => t.replace(/[<>&]/g, '');
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><style>text{font:600 30px sans-serif;fill:#fff;stroke:#000;stroke-width:1px}</style>`
    + `<text x="${width * 0.25}" y="${height - 30}" text-anchor="middle">${esc(left)}</text><text x="${width * 0.75}" y="${height - 30}" text-anchor="middle">${esc(right)}</text></svg>`;
  fs.writeFileSync(file, await img.composite([{ input: Buffer.from(svg) }]).png().toBuffer());
}

function runBlender(blender, script, jobFile, timeout = 900000) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '-P', script, '--', jobFile], { encoding: 'utf8', maxBuffer: 64 << 20, timeout });
  return { status: r.status, log: `${r.stdout || ''}${r.stderr || ''}`, timedOut: r.error?.code === 'ETIMEDOUT' };
}

/** Bakes one job (planRun's). Returns {ok, text, result}. */
export async function bake(job) {
  const say = [];
  const check = inspectLow(fs.readFileSync(job.low));
  if (!check.ok) return { ok: false, text: `refused: ${rel(job.low)} is not a game mesh the bake can use:\n  ${check.reasons.join('\n  ')}` };
  fs.mkdirSync(job.out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-bake-'));
  const jobFile = path.join(tmp, 'job.json');
  const t0 = Date.now();
  try {
    for (const f of fs.readdirSync(job.out)) if (/\.(png|glb)$|^done\.json$/.test(f)) fs.rmSync(path.join(job.out, f));
    fs.writeFileSync(jobFile, JSON.stringify({ kind: job.kind, low: job.low, high: job.high, recipe: job.recipe, out: job.out, ppm: job.ppm, samples: job.samples }));
    const r = runBlender(job.blender, PY, jobFile);
    const doneFile = path.join(job.out, 'done.json');
    if (!fs.existsSync(doneFile)) return { ok: false, text: `Blender failed (exit ${r.status}${r.timedOut ? ', timed out' : ''}):\n${r.log.slice(-2500)}` };
    const done = JSON.parse(fs.readFileSync(doneFile, 'utf8'));
    fs.rmSync(doneFile);
    if (done.error) return { ok: false, text: `refused: ${done.error}` };
    // the collision shapes back from the source (Blender drops OMI_physics)
    const src = readGlb(fs.readFileSync(job.low));
    const out = readGlb(fs.readFileSync(done.glb));
    const copied = carryPhysics(src.json, out.json);
    fs.writeFileSync(done.glb, writeGlb(out.json, out.bin));
    const result = {
      _doc: 'High to low bake (P2-823, tools/assets/blender_bake.mjs). size: atlas px; texel: px a metre over LOD0; uvFraction: LOD0 share of the atlas.',
      kind: job.kind, date: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000),
      low: rel(job.low), high: job.high ? rel(job.high) : null, recipe: job.recipe ? rel(job.recipe) : null, source: job.source,
      glb: rel(done.glb), maps: Object.fromEntries(Object.entries(done.maps).map(([k, v]) => [k, rel(v)])),
      size: done.size, texel: done.texel, ppm: done.ppm, worldArea: done.worldArea, uvFraction: done.uvFraction,
      highTris: done.highTris, lowTris: done.lowTris, lods: done.lods, albedoFrom: done.albedoFrom, bounds: done.bounds,
      physicsNodes: copied, blender: done.blender, samples: done.samples, intake: null, preview: null,
    };
    say.push(`baked ${job.kind}: ${done.size} px atlas, ${done.texel} px/m on LOD0, high ${done.highTris} triangles onto ${done.lowTris}, ${result.seconds} s`);
    for (const [k, v] of Object.entries(result.maps)) say.push(`  ${k.padEnd(10)} ${v}`);
    say.push(`  glb        ${result.glb} (collision nodes carried: ${copied})`);
    let ok = true;
    if (job.intake) {
      const { intakeVerdict } = await import('./blender_bake_intake.mjs');
      const v = await intakeVerdict(job.kind, done.glb, job.source);
      result.intake = v;
      for (const c of v.checks || []) say.push(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.check.padEnd(10)} ${JSON.stringify(c.value)}${c.why.length ? ` (${c.why.join('; ')})` : ''}`);
      for (const w of v.warnings || []) say.push(`  note ${w}`);
      say.push(v.ok ? `intake PASS ${job.kind} (judged only: nothing copied into the library)` : `intake REFUSED ${job.kind}: ${v.reasons.join('; ')}`);
      ok = v.ok;
    }
    if (job.preview) {
      fs.writeFileSync(jobFile, JSON.stringify({ kind: job.kind, code: job.low, baked: done.glb, out: job.out }));
      const p = runBlender(job.blender, PREVIEW_PY, jobFile);
      const shots = ['preview_3m.png', 'preview_1m5.png'].map((f) => path.join(job.out, f)).filter((f) => fs.existsSync(f));
      for (const f of shots) await label(f, ['game mesh (code, no maps)', `baked (${job.kind}, ${done.size} px atlas)`]);
      result.preview = shots.map(rel);
      say.push(shots.length ? `preview ${shots.map(rel).join(', ')}` : `preview failed (exit ${p.status}):\n${p.log.slice(-1500)}`);
      if (!shots.length) ok = false;
    }
    fs.writeFileSync(path.join(job.out, 'bake.json'), `${JSON.stringify(result, null, 2)}\n`);
    say.push(`report ${rel(path.join(job.out, 'bake.json'))}`);
    return { ok, text: say.join('\n'), result };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function main(argv) {
  const plan = planRun(argv);
  if (plan.exit != null) { console.log(plan.text); return plan.exit; }
  const r = await bake(plan.job);
  console.log(plan.job.json && r.result ? JSON.stringify(r.result, null, 2) : r.text);
  return r.ok ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.stack || e.message); process.exit(1); });
}
