#!/usr/bin/env node
// P2-794: the element bench (harness/design/ELEMENT_FINISH_PLAN.md section 3). Reads harness/data/benches/<element>.json
// (4 or 5 samples of the element, each with a kind, a dated Delhi photo and its source; the element's punch rows), shoots
// every sample at 1.5, 3 and 10 m (camera to target) from an eye 1.6 m over the ground, at 15:00 and 22:00 (one
// shoot.mjs run per light through harness/verify/scripts/element_bench.js: traffic and crowd off, hud off, sim held), and
// draws harness/reports/bench/<element>/<date>_<label>.jpg: a row per sample, the photo first (date and source under
// it), then 1.5, 3, 10 m day and 1.5, 3, 10 m night; 1600 px wide. Frames and the per shot numbers are kept in
// harness/reports/bench/<element>/runs/<date>_<label>/ (meta.json), so --draw redraws without the game.
// Kinds: place (a point in the corridor and the heading the camera looks along) and person (a crowd row stood still by
// people('sheet') on the Chowk paving under a corridor lamp); a vehicle kind comes with the vehicles element.
// P2-803: a person with `walk` (a walk clip of bodies.json) is shot twice, standing (`clip`) and in the walk: its walk
// row is the sample id plus `w` on the sheet and in the frames (shotRows). `skin` [tone 0 light..1 deep, age (-1 the
// body's), tan, blush] sets the person's skin by hand (people('sheet') skin); `seed` the look's draw (default 7), so two
// people of one look get their own colours.
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const USAGE = `usage: node tools/look/bench.mjs <element> [--label before|after] [--draw] [--build] [--date YYYY-MM-DD]
  <element>      a bench of harness/data/benches/<element>.json (fixture: the 2 sample test bench)
  --label L      before (default) or after: the sheet's name, harness/reports/bench/<element>/<date>_<label>.jpg
  --draw         no game: draw the sheet again from the frames kept for that date and label
  --build        pass --build to the first shoot (the Godot import of this checkout)
  --date D       the sheet's date (default today, local)
Prints each shot's camera to target distance and clock, the time, the machine load and the sheet size.
A wrong element, a sample with no photo date or source, an unknown kind or a wrong flag exits 2.`;

export const SCRIPT = 'harness/verify/scripts/element_bench.js';
export const DISTS = [1.5, 3, 10];
export const LIGHTS = [{ light: 'day', time: 15 }, { light: 'night', time: 22 }];
export const KINDS = ['place', 'person'];
export const LABELS = ['before', 'after'];
export const TOL = 0.1;
export const EYE = 1.6;
// the golden corridor in world metres (km x 0.660 to 0.740, y 4.620 to 4.800: x = km * 1000 + 621.6, z = -(km * 1000)
// + 467.2) with 60 m for the Chowk mouth and the Lahori forecourt; a place outside it is printed, not refused
export const CORRIDOR = { x: [1281.6 - 60, 1361.6 + 60], z: [-4332.8 - 60, -4152.8 + 60] };

export class BenchError extends Error {
  constructor(msg) { super(msg); this.code = 2; }
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);
export const distTag = (d) => `d${String(d).replace('.', 'p')}`;
export const shotName = (element, sample, d, light) => `bench_${element}_${sample}_${distTag(d)}_${light}`;
export const frameName = (sample, d, light) => `${sample}_${distTag(d)}_${light}.png`;

/** The problems of a bench file (an empty list: good). root resolves the photo files (skipped when null). */
export function benchProblems(b, element, { root = null } = {}) {
  const p = [];
  if (!b || typeof b !== 'object') return ['the bench is not a JSON object'];
  if (b.element !== element) p.push(`element is ${JSON.stringify(b.element)}, the file name says ${element}`);
  if (b.punch !== undefined && !(Array.isArray(b.punch) && b.punch.every((r) => typeof r === 'string'))) p.push('punch must be a list of punch row ids (strings)');
  if (b.rollout !== undefined && !(Array.isArray(b.rollout) && b.rollout.every((r) => typeof r === 'string'))) p.push('rollout must be a list of punch row ids (strings)');
  if (!Array.isArray(b.samples) || b.samples.length < 1 || b.samples.length > 6) { p.push('samples must be a list of 1 to 6 samples (an element bench has 4 or 5)'); return p; }
  const ids = new Set();
  for (const [i, s] of b.samples.entries()) {
    const at = `sample ${i + 1}${s && s.id ? ` (${s.id})` : ''}`;
    if (!s || typeof s !== 'object') { p.push(`${at}: not an object`); continue; }
    if (typeof s.id !== 'string' || !/^[a-z0-9]+$/.test(s.id)) p.push(`${at}: id must be lower case letters and digits`);
    else if (ids.has(s.id)) p.push(`${at}: id repeated`);
    else ids.add(s.id);
    if (!KINDS.includes(s.kind)) p.push(`${at}: unknown kind ${JSON.stringify(s.kind)} (${KINDS.join(', ')})`);
    const ph = s.photo;
    if (!ph || typeof ph !== 'object') p.push(`${at}: no photo`);
    else {
      if (typeof ph.file !== 'string' || !ph.file) p.push(`${at}: photo has no file`);
      else if (root && !fs.existsSync(path.join(root, ph.file))) p.push(`${at}: photo file ${ph.file} is missing`);
      if (typeof ph.date !== 'string' || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(ph.date)) p.push(`${at}: photo has no date (YYYY, YYYY-MM or YYYY-MM-DD)`);
      if (typeof ph.source !== 'string' || ph.source.trim().length < 4) p.push(`${at}: photo has no source`);
    }
    if (!Array.isArray(s.at) || s.at.length !== 2 || !s.at.every(num)) p.push(`${at}: at must be [x, z] in world metres`);
    if (!num(s.heading) || s.heading < 0 || s.heading >= 360) p.push(`${at}: heading must be compass degrees 0 to 360 (the way the camera looks)`);
    if (s.h !== undefined && (!num(s.h) || Math.abs(EYE - s.h) > DISTS[0] * (1 - TOL))) p.push(`${at}: h (target height over the ground) must leave the ${DISTS[0]} m shot reachable from a ${EYE} m eye (${(EYE - DISTS[0] * (1 - TOL)).toFixed(2)} to ${(EYE + DISTS[0] * (1 - TOL)).toFixed(2)})`);
    if (s.kind === 'person' && (typeof s.row !== 'string' || !s.row)) p.push(`${at}: a person names its crowd row (row)`);
    if (s.seed !== undefined && !Number.isInteger(s.seed)) p.push(`${at}: seed must be a whole number (the look's draw)`);
    if (s.walk !== undefined && (s.kind !== 'person' || typeof s.walk !== 'string' || !s.walk)) p.push(`${at}: walk must be a walk clip id of a person`);
    if (s.skin !== undefined && !(Array.isArray(s.skin) && s.skin.length === 4 && s.skin.every(num) && s.skin[0] >= 0 && s.skin[0] <= 1)) p.push(`${at}: skin must be [tone 0..1, age (-1 the body's), tan, blush]`);
    if (s.faults !== undefined && !(Array.isArray(s.faults) && s.faults.every((r) => typeof r === 'string'))) p.push(`${at}: faults must be a list of strings`);
    if (s.punch !== undefined && !(Array.isArray(s.punch) && s.punch.every((r) => typeof r === 'string'))) p.push(`${at}: punch must be a list of punch row ids (strings)`);
  }
  if (Array.isArray(b.samples)) for (const s of b.samples) if (s && s.walk && ids.has(`${s.id}w`)) p.push(`sample ${s.id}: its walk row ${s.id}w is another sample's id`);
  const pa = punchAttach(b);
  if (pa.unknown.length) p.push(`punch rows on a sample but not in the bench's punch list: ${pa.unknown.join(', ')}`);
  if (pa.twice.length) p.push(`punch rows on two samples: ${pa.twice.join(', ')}`);
  if (pa.rolloutUnknown.length) p.push(`rollout rows not in the bench's punch list: ${pa.rolloutUnknown.join(', ')}`);
  if (pa.rolloutAndSample.length) p.push(`punch rows both on a sample and on the rollout: ${pa.rolloutAndSample.join(', ')}`);
  return p;
}

/** P2-795: the element's punch rows against the samples' own `punch` lists (each row on exactly one sample).
 *  P2-803: or on the bench's `rollout` list (a row of the crowd as a whole: counts, budgets, drivers), not on a sample.
 *  Returns {rows, attached, rollout, open (rows on no sample and not on the rollout), unknown (on a sample, not in the
 *  list), twice, rolloutUnknown, rolloutAndSample}. */
export function punchAttach(b) {
  const rows = Array.isArray(b?.punch) ? b.punch.filter((r) => typeof r === 'string') : [];
  const roll = Array.isArray(b?.rollout) ? b.rollout.filter((r) => typeof r === 'string') : [];
  const on = new Map();
  for (const s of Array.isArray(b?.samples) ? b.samples : []) for (const r of Array.isArray(s?.punch) ? s.punch : []) on.set(r, [...(on.get(r) || []), s.id]);
  return {
    rows: rows.length,
    attached: rows.filter((r) => (on.get(r) || []).length === 1).length,
    rollout: rows.filter((r) => roll.includes(r) && !on.has(r)).length,
    open: rows.filter((r) => !on.has(r) && !roll.includes(r)),
    rolloutUnknown: roll.filter((r) => !rows.includes(r)),
    rolloutAndSample: roll.filter((r) => on.has(r)),
    unknown: [...on.keys()].filter((r) => !rows.includes(r)),
    twice: [...on.entries()].filter(([, ids]) => ids.length > 1).map(([r, ids]) => `${r} (${ids.join(', ')})`),
  };
}

/** P2-803: the rows the bench shoots and draws: each sample, and after a person with `walk` its walk row (id + `w`,
 *  clip the walk, name + ", in the walk", the same photo, `pose` stand or walk). */
export function shotRows(b) {
  return (b.samples || []).flatMap((s) => (s.kind === 'person' && s.walk
    ? [{ ...s, pose: 'stand' }, { ...s, id: `${s.id}w`, clip: s.walk, pose: 'walk', name: `${s.name || s.id}, in the walk` }]
    : [s]));
}

/** Reads and checks harness/data/benches/<element>.json; throws BenchError (exit 2) on a wrong element or bench. */
export function readBench(root, element) {
  if (typeof element !== 'string' || !/^[a-z0-9_-]+$/.test(element)) throw new BenchError(`element must be a bench name (lower case, digits, _ and -): ${JSON.stringify(element)}`);
  const dir = path.join(root, 'harness/data/benches');
  const file = path.join(dir, `${element}.json`);
  if (!fs.existsSync(file)) {
    const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
    throw new BenchError(`no bench ${element}: harness/data/benches/${element}.json is missing (benches: ${have.join(', ') || 'none'})`);
  }
  let b;
  try { b = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new BenchError(`harness/data/benches/${element}.json does not parse: ${e.message}`); }
  const p = benchProblems(b, element, { root });
  if (p.length) throw new BenchError(`bench ${element} refused:\n${p.map((x) => `  ${x}`).join('\n')}`);
  return b;
}

/** The sheet's columns: the photo, then each distance by day, then each by night. */
export function columns() {
  return [{ kind: 'photo', title: 'photo' }, ...LIGHTS.flatMap(({ light, time }) => DISTS.map((d) => ({ kind: 'shot', light, time, dist: d, title: `${d} m ${light} ${String(time).padStart(2, '0')}:00` })))];
}

/** Pixel boxes of the sheet: a header band, a column title band, then per sample a label band, a row of tiles 16:9
 *  and a caption band under them (the photo's date and source; each shot's distance and clock). */
export function sheetLayout(samples, { width = 1600, gap = 2, header = 24, titles = 18, label = 18, caption = 26 } = {}) {
  const cols = columns();
  const colW = Math.floor(width / cols.length);
  const tileW = colW - gap;
  const tileH = Math.round((tileW * 9) / 16);
  const rowH = label + tileH + caption + gap;
  const top0 = header + titles;
  const rows = samples.map((s, r) => {
    const top = top0 + r * rowH;
    return { sample: s.id, labelTop: top, tiles: cols.map((c, i) => ({ ...c, left: i * colW + Math.floor(gap / 2), top: top + label, width: tileW, height: tileH, captionTop: top + label + tileH })) };
  });
  return { width, height: top0 + samples.length * rowH, colW, tileW, tileH, header, titles, label, caption, cols, rows };
}

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const svgText = (w, h, lines, { size = 12, fill = '#16181c', color = '#e8e4da' } = {}) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="${fill}"/>${lines.map((l, i) => `<text x="4" y="${Math.round((i + 0.8) * (h / Math.max(lines.length, 1)))}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="${color}">${esc(l)}</text>`).join('')}</svg>`);
const grey = (w, h, s) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="#2a2d33"/><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#9a968e">${esc(s)}</text></svg>`);
/** A source shortened to fit a cell: the host and the last path part. */
export function shortSource(src, max = 40) {
  let s = String(src);
  try { const u = new URL(s); const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || ''); s = `${u.hostname.replace(/^www\./, '').replace('commons.wikimedia.org', 'Commons')} ${last.replace(/^File:/, '')}`; } catch { /* a plain text source */ }
  return s.length > max ? `${s.slice(0, max - 1)}~` : s;
}
const hhmm = (h) => (num(h) ? `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}` : '?');

/**
 * Draws the sheet. frames: a folder of <sample>_<dist tag>_<light>.png; recs: the shot records (for the captions).
 * Returns { file, width, height, bytes, missing }.
 */
export async function drawSheet({ root, bench, frames, recs = [], file, head = '', quality = 86 }) {
  const sharp = (await import('sharp')).default;
  const L = sheetLayout(bench.samples);
  const parts = [{ input: svgText(L.width, L.header, [head || `bench ${bench.element}`], { size: 13, fill: '#0f1114' }), left: 0, top: 0 }];
  L.cols.forEach((c, i) => parts.push({ input: svgText(L.colW, L.titles, [c.title], { size: 11, fill: '#0f1114', color: '#c8c4ba' }), left: i * L.colW, top: L.header }));
  const missing = [];
  const by = new Map(recs.map((r) => [`${r.sample}|${r.dist}|${r.light}`, r]));
  for (const [ri, row] of L.rows.entries()) {
    const s = bench.samples[ri];
    parts.push({ input: svgText(L.width, L.label, [`${s.id}  ${s.kind}  ${s.name || ''}`.trim()], { size: 12 }), left: 0, top: row.labelTop });
    for (const t of row.tiles) {
      let img = null;
      let cap;
      if (t.kind === 'photo') {
        const f = path.join(root, s.photo.file);
        if (fs.existsSync(f)) img = await sharp(f).resize(t.width, t.height, { fit: 'contain', background: '#0f1114' }).png().toBuffer();
        else missing.push(`photo ${s.id}`);
        cap = [`photo ${s.photo.date}`, shortSource(s.photo.source)];
      } else {
        const f = path.join(frames, frameName(s.id, t.dist, t.light));
        if (fs.existsSync(f)) img = await sharp(f).resize(t.width, t.height, { fit: 'cover' }).png().toBuffer();
        else missing.push(`${s.id} ${t.dist} m ${t.light}`);
        const r = by.get(`${s.id}|${t.dist}|${t.light}`);
        cap = r ? [`${t.dist} m: cam ${r.camDist.toFixed(2)} m`, `clock ${hhmm(r.hour)}`] : [`${t.dist} m`, 'no record'];
      }
      parts.push({ input: img || grey(t.width, t.height, t.kind === 'photo' ? 'photo missing' : 'missing frame'), left: t.left, top: t.top });
      parts.push({ input: svgText(t.width, L.caption, cap, { size: 10, fill: '#16181c', color: '#bdb9af' }), left: t.left, top: t.captionTop });
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: L.width, height: L.height, channels: 3, background: '#16181c' } }).composite(parts).jpeg({ quality, mozjpeg: true }).toFile(file);
  return { file, width: L.width, height: L.height, bytes: fs.statSync(file).size, missing };
}

/** The shot records of a shoot's output: the script's last `BENCH [...]` log line. */
export function parseBenchLog(out) {
  const lines = String(out).split('\n').filter((l) => / BENCH \[/.test(l) || /^BENCH \[/.test(l));
  if (!lines.length) return null;
  const l = lines[lines.length - 1];
  try { return JSON.parse(l.slice(l.indexOf('BENCH [') + 6)); } catch { return null; }
}

/** The problems of the shot records against the bench: each distance within TOL, each clock at its light's hour. */
export function checkRecs(bench, recs) {
  const p = [];
  for (const s of bench.samples) for (const { light, time } of LIGHTS) for (const d of DISTS) {
    const r = recs.find((x) => x.sample === s.id && x.dist === d && x.light === light);
    if (!r) { p.push(`${s.id} ${d} m ${light}: no shot`); continue; }
    if (!(Math.abs(r.camDist - d) <= d * TOL)) p.push(`${s.id} ${d} m ${light}: camera ${r.camDist} m from the target (within ${TOL * 100} %)`);
    if (!(num(r.hour) && Math.abs(r.hour - time) < 0.05)) p.push(`${s.id} ${d} m ${light}: clock ${hhmm(r.hour)} (want ${time}:00)`);
  }
  return p;
}

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const load1 = () => Math.round(os.loadavg()[0] * 100) / 100;

export async function main(argv = process.argv.slice(2)) {
  const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const { parseArgs, checkCliArgs } = await import('../../harness/bin/lib.mjs');
  const args = parseArgs(argv, { booleans: ['build', 'draw', 'help'] });
  const element = args._.shift();
  const chk = checkCliArgs(args, ['label', 'build', 'draw', 'date', 'help'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  if (!element) { console.log(USAGE); return 2; }
  const label = args.label === undefined ? 'before' : String(args.label);
  if (!LABELS.includes(label)) { console.log(`--label must be ${LABELS.join(' or ')}\n\n${USAGE}`); return 2; }
  if (args.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(args.date))) { console.log(`--date must be YYYY-MM-DD\n\n${USAGE}`); return 2; }
  let bench;
  try { bench = readBench(ROOT, element); } catch (e) { if (e instanceof BenchError) { console.log(e.message); return 2; } throw e; }
  const pa = punchAttach(bench);
  if (pa.rows) console.log(`bench: punch rows ${pa.rows}, attached to one sample each ${pa.attached}${pa.rollout ? `, to the rollout ${pa.rollout}` : ''}${pa.open.length ? `, on no sample: ${pa.open.join(', ')}` : ''}`);
  for (const s of bench.samples) if (!(s.at[0] >= CORRIDOR.x[0] && s.at[0] <= CORRIDOR.x[1] && s.at[1] >= CORRIDOR.z[0] && s.at[1] <= CORRIDOR.z[1])) console.log(`bench: note: ${s.id} at ${s.at.join(', ')} is outside the golden corridor (x ${CORRIDOR.x.join(' to ')}, z ${CORRIDOR.z.join(' to ')})`);
  const now = new Date();
  const date = args.date ? String(args.date) : localDate(now);
  const DIR = path.join(ROOT, 'harness/reports/bench', element);
  const runDir = path.join(DIR, 'runs', `${date}_${label}`);
  const SHOTS = path.join(ROOT, 'harness/reports/shots');
  let sha = 'nogit';
  try { sha = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
  let meta;
  let failed = false;
  if (args.draw) {
    try { meta = JSON.parse(fs.readFileSync(path.join(runDir, 'meta.json'), 'utf8')); } catch { console.log(`bench: no run kept for ${date} ${label} (${path.relative(ROOT, runDir)}); run without --draw first`); return 1; }
  } else {
    const t0 = Date.now();
    const loads = [load1()];
    meta = { element, label, date, sha, at: now.toISOString(), samples: bench.samples.map((s) => s.id), lights: {}, recs: [] };
    fs.rmSync(runDir, { recursive: true, force: true });
    fs.mkdirSync(runDir, { recursive: true });
    const samples = shotRows(bench).map(({ photo, faults, name, punch, walk, ...s }) => s);
    for (const [i, { light, time }] of LIGHTS.entries()) {
      const params = { element, light, time, dists: DISTS, samples };
      const cmd = ['harness/bin/shoot.mjs', ...(i === 0 && args.build ? ['--build'] : []), '--query', `time=${time}&traffic=off&people=off`, '--hud', 'off', '--zone', 'PD-01', '--script', SCRIPT, '--scriptTimeout', '900000', '--params', JSON.stringify(params)];
      console.log(`bench: ${light} (time=${time}, traffic and crowd off): node harness/bin/shoot.mjs ... --script ${SCRIPT}`);
      const tl = Date.now();
      const r = spawnSync('node', cmd, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      loads.push(load1());
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      const m = out.match(/console errors: (\d+)/);
      const errors = m ? Number(m[1]) : null;
      const scriptOk = /script \S+: ok/.test(out);
      const recs = parseBenchLog(out) || [];
      console.log(out.split('\n').filter((l) => /^(script |console errors|  \S.*error|problems:|times:|load warnings)/.test(l)).map((l) => `  ${l}`).join('\n'));
      if (r.status !== 0 || errors !== 0 || !scriptOk || !recs.length) { failed = true; console.log(`bench: the ${light} shoot did not finish cleanly (exit ${r.status}, script ${scriptOk ? 'ok' : 'not ok'}, console errors ${errors ?? '?'})\n${out.slice(-2500)}`); }
      let kept = 0;
      for (const rec of recs) {
        const src = path.join(SHOTS, `${rec.shot}.png`);
        if (fs.existsSync(src) && fs.statSync(src).mtimeMs >= tl - 1000) { fs.copyFileSync(src, path.join(runDir, frameName(rec.sample, rec.dist, rec.light))); kept++; }
      }
      meta.recs.push(...recs);
      meta.lights[light] = { time, consoleErrors: errors, script: scriptOk ? 'ok' : 'fail', frames: kept, seconds: Math.round((Date.now() - tl) / 1000) };
      for (const rec of recs) console.log(`  shot ${rec.shot}: camera to target ${rec.camDist.toFixed(3)} m (want ${rec.dist}, ${((Math.abs(rec.camDist - rec.dist) / rec.dist) * 100).toFixed(1)} % off), clock ${hhmm(rec.hour)}`);
      console.log(`bench: ${light}: ${kept} of ${samples.length * DISTS.length} frames kept, ${meta.lights[light].seconds} s`);
    }
    meta.seconds = Math.round((Date.now() - t0) / 1000);
    meta.load = { start: loads[0], max: Math.max(...loads), end: loads[loads.length - 1] };
    fs.writeFileSync(path.join(runDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  }
  const rows = { ...bench, samples: shotRows(bench) };
  const p = checkRecs(rows, meta.recs);
  if (p.length) { failed = true; console.log(`bench: shot checks:\n${p.map((x) => `  ${x}`).join('\n')}`); }
  else console.log(`bench: shot checks: ${meta.recs.length} shots, every distance within ${TOL * 100} % and every clock at 15:00 (day) or 22:00 (night)`);
  const file = path.join(DIR, `${date}_${label}.jpg`);
  const s = await drawSheet({ root: ROOT, bench: rows, frames: runDir, recs: meta.recs, file, head: `bench ${element}  ${label}  ${date}  ${meta.sha}  (photo, then 1.5, 3, 10 m at 15:00, then at 22:00; eye 1.6 m)` });
  if (s.missing.length) { failed = true; console.log(`bench: missing (grey tiles): ${s.missing.join(', ')}`); }
  console.log(`sheet: ${path.relative(ROOT, s.file)} ${s.width}x${s.height}, ${rows.samples.length} rows x ${columns().length} cells, ${(s.bytes / 1024 / 1024).toFixed(2)} MB${s.bytes < 2 * 1024 * 1024 ? '' : ' (over 2 MB)'}`);
  if (s.bytes >= 2 * 1024 * 1024) failed = true;
  if (meta.seconds !== undefined) console.log(`time: ${meta.seconds} s (${(meta.seconds / 60).toFixed(1)} min) for ${bench.samples.length} samples, both lights; machine load start ${meta.load.start}, max ${meta.load.max}, end ${meta.load.end}`);
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => process.exit(c)).catch((e) => { console.error(e.stack || e.message); process.exit(1); });
