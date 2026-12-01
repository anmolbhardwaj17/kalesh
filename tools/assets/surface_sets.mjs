#!/usr/bin/env node
// Surface sets (P2-743, content pilot task 1 of harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 7): fetches the
// 12 scanned CC0 texture sets of the old city family from Poly Haven (API) and ambientCG, pins every downloaded file in
// data/SOURCES.json, and conforms each to game/assets/surfaces/<id>/: albedo.webp (tone matched to the kit palette tone
// of the kind it replaces), normal.webp (OpenGL, +Y green up: Godot's convention) and orm.webp (R occlusion, G roughness,
// B metal), 1024 px for a 2 m tile, whole repeats of the scan so the tiling is kept. It prints a table (repeats, px per
// metre, seam error, tone, mean, tone error) and writes one contact sheet per set to harness/reports/surfaces/<id>.jpg.
// Nothing here runs the game; the shader paths behind --surfaces=sets read the sets (later pilot tasks).
// Logic and the set table: tools/assets/surface_sets_lib.mjs. Downloads go to the gitignored data/surfaces/.
const USAGE = `usage: node tools/assets/surface_sets.mjs [--ids a,b] [--offline] [--list]
  --ids      only these sets (default: all 12; ids in tools/assets/surface_sets_lib.mjs SETS)
  --offline  no network: use the pinned files in data/surfaces/ (refused when a file is missing or its sha256 changed)
  --list     print the sets, their tone sources and tile plans, and exit (no network, no writes)
  exit 0 every set passed, 1 a set was refused (not written) or a download failed, 2 usage`;
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import * as L from './surface_sets_lib.mjs';

export const UA = 'asset-fetch/1.0';
export const paths = (root) => ({
  data: path.join(root, 'data', 'surfaces'),
  out: path.join(root, 'game', 'assets', 'surfaces'),
  reports: path.join(root, 'harness', 'reports', 'surfaces'),
  sources: path.join(root, 'data', 'SOURCES.json'),
  records: path.join(root, 'harness', 'data', 'licence_records.json'),
});
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);

/** The tone sources of the repo at `root`. */
export function toneSources(root) {
  const kits = readJ(path.join(root, 'game', 'world', 'kits', 'kits.json'), {});
  const mats = readJ(path.join(root, 'game', 'data', 'materials.json'), {});
  return { palette: kits.palette, kits: kits.kits, materials: mats.materials, shader: (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } } };
}

async function fetchBuf(url, fetchImpl = fetch) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetchImpl(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; }
  }
  throw last;
}

/** Pins one local file in the pin list object (data/SOURCES.json `files`). */
export function pin(pins, key, file, { root, url, set, note }) {
  const buf = fs.readFileSync(file);
  const lib = L.LIBRARIES[set.library];
  pins.files[key] = {
    file: path.relative(root, file), bytes: buf.length, sha256: sha(buf), date: today(), url, licence: L.LICENCE,
    licenceUrl: lib.licenceUrl, credit: lib.credit(set.asset, set.author), note: `P2-743 surface set ${set.id}: ${note}`,
  };
}

/** Checks a pinned file is on disk with its pinned sha256 (for --offline and a rerun). Returns the path or throws. */
export function pinnedFile(pins, key, root) {
  const p = pins.files[key];
  if (!p) throw new Error(`${key} is not pinned in data/SOURCES.json (run once without --offline)`);
  const f = path.join(root, p.file);
  if (!fs.existsSync(f)) throw new Error(`${p.file} is missing (pinned as ${key})`);
  const s = sha(fs.readFileSync(f));
  if (s !== p.sha256) throw new Error(`${p.file} changed since it was pinned (sha256 ${s.slice(0, 12)}, pin ${p.sha256.slice(0, 12)})`);
  return f;
}

const near = (a, b) => Math.abs(a - b) <= 0.01 * Math.max(a, b);

/** Poly Haven: the API record (dimensions, authors) and the 2k colour (jpg), GL normal (png) and arm (jpg: AO,
 * roughness, metal) files. Returns { albedo, normal, orm } local paths. */
async function fetchPolyhaven(set, ctx) {
  const dir = path.join(ctx.paths.data, 'polyhaven', set.asset);
  const key = (m) => `surface_ph_${set.asset}_${m}`;
  const maps = { albedo: ['Diffuse', 'jpg'], normal: ['nor_gl', 'png'], orm: ['arm', 'jpg'] };
  if (!ctx.offline) {
    fs.mkdirSync(dir, { recursive: true });
    const infoUrl = `https://api.polyhaven.com/info/${set.asset}`;
    const info = JSON.parse((await fetchBuf(infoUrl, ctx.fetch)).toString('utf8'));
    const dims = (info.dimensions || []).map((v) => v / 1000);
    if (!(near(dims[0], set.metres[0]) && near(dims[1], set.metres[1]))) throw new Error(`Poly Haven says ${set.asset} is ${dims.join(' x ')} m, the table says ${set.metres.join(' x ')}`);
    set.author = Object.keys(info.authors || {}).join(', ');
    fs.writeFileSync(path.join(dir, 'info.json'), `${JSON.stringify(info, null, 1)}\n`);
    pin(ctx.pins, key('info'), path.join(dir, 'info.json'), { root: ctx.root, url: infoUrl, set, note: 'the API record (dimensions in mm, authors)' });
    const files = JSON.parse((await fetchBuf(`https://api.polyhaven.com/files/${set.asset}`, ctx.fetch)).toString('utf8'));
    for (const [m, [k, fmt]] of Object.entries(maps)) {
      const f = files?.[k]?.['2k']?.[fmt];
      if (!f) throw new Error(`Poly Haven ${set.asset} has no 2k ${k} ${fmt}`);
      const local = path.join(dir, path.basename(new URL(f.url).pathname));
      const old = ctx.pins.files[key(m)];
      if (!(old && fs.existsSync(local) && sha(fs.readFileSync(local)) === old.sha256 && old.url === f.url)) {
        fs.writeFileSync(local, await fetchBuf(f.url, ctx.fetch));
        if (f.md5 && crypto.createHash('md5').update(fs.readFileSync(local)).digest('hex') !== f.md5) throw new Error(`${f.url}: md5 does not match the API`);
        pin(ctx.pins, key(m), local, { root: ctx.root, url: f.url, set, note: `${k} 2k ${fmt}` });
      }
    }
  } else {
    set.author = Object.keys(readJ(pinnedFile(ctx.pins, key('info'), ctx.root), {}).authors || {}).join(', ');
  }
  return Object.fromEntries(Object.keys(maps).map((m) => [m, pinnedFile(ctx.pins, key(m), ctx.root)]));
}

/** ambientCG: the API record (dimensions in cm) and the 2K-PNG zip, unpacked into its own fresh empty folder after
 * every entry name is checked (an untrusted archive). Returns { albedo, normal, ao, rough, metal } local paths. */
async function fetchAmbientcg(set, ctx) {
  const dir = path.join(ctx.paths.data, 'ambientcg', set.asset);
  const zipName = `${set.asset}_2K-PNG.zip`;
  const zipKey = `surface_acg_${set.asset}_zip`;
  const zipUrl = `https://ambientcg.com/get?file=${zipName}`;
  const zip = path.join(dir, zipName);
  if (!ctx.offline) {
    fs.mkdirSync(dir, { recursive: true });
    const apiUrl = `https://ambientcg.com/api/v2/full_json?id=${set.asset}&include=dimensionsData`;
    const api = JSON.parse((await fetchBuf(apiUrl, ctx.fetch)).toString('utf8'));
    const a = (api.foundAssets || [])[0];
    if (!a) throw new Error(`ambientCG has no ${set.asset}`);
    const dims = [a.dimensionX / 100, a.dimensionY / 100];
    if (!(near(dims[0], set.metres[0]) && near(dims[1], set.metres[1]))) throw new Error(`ambientCG says ${set.asset} is ${dims.join(' x ')} m, the table says ${set.metres.join(' x ')}`);
    fs.writeFileSync(path.join(dir, 'info.json'), `${JSON.stringify(a, null, 1)}\n`);
    pin(ctx.pins, `surface_acg_${set.asset}_info`, path.join(dir, 'info.json'), { root: ctx.root, url: apiUrl, set, note: 'the API record (dimensions in cm)' });
    const old = ctx.pins.files[zipKey];
    if (!(old && fs.existsSync(zip) && sha(fs.readFileSync(zip)) === old.sha256)) {
      fs.writeFileSync(zip, await fetchBuf(zipUrl, ctx.fetch));
      pin(ctx.pins, zipKey, zip, { root: ctx.root, url: zipUrl, set, note: 'the 2K-PNG archive' });
    }
  }
  pinnedFile(ctx.pins, zipKey, ctx.root);
  const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').map((s) => s.trim()).filter(Boolean);
  const bad = L.unsafeEntries(names);
  if (bad.length) throw new Error(`${zipName} has unsafe entries: ${bad.join(', ')}`);
  const un = path.join(dir, 'unpacked');
  fs.rmSync(un, { recursive: true, force: true });
  fs.mkdirSync(un);
  execFileSync('unzip', ['-q', zip, '-d', un]);
  const out = {};
  for (const m of ['albedo', 'normal', 'ao', 'rough', 'metal']) {
    const n = L.pickAcgMap(names, m);
    if (!n) { out[m] = null; continue; }
    out[m] = path.join(un, n);
    const k = `surface_acg_${set.asset}_${m}`;
    if (!ctx.offline) pin(ctx.pins, k, out[m], { root: ctx.root, url: zipUrl, set, note: `${n}, unpacked from ${zipName}` });
    else pinnedFile(ctx.pins, k, ctx.root);
  }
  return out;
}

async function loadRaw(file, channels) {
  let s = sharp(file);
  s = channels === 1 ? s.extractChannel(0) : s.removeAlpha().toColourspace('srgb');
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), w: info.width, h: info.height, c: info.channels };
}

/** One source image to the 1024 px tile: wrap-padded (3 x 3 repeat) so the resample sees the far edge as its
 * neighbour, resized to one repeat, cut back to one repeat, then repeated nx by ny. Never upscales. */
export async function conform(img, plan) {
  const [tw, th] = plan.repeatPx;
  if (img.w < tw || img.h < th) throw new Error(`source ${img.w} x ${img.h} is smaller than one repeat (${tw} x ${th}): no upscaling`);
  const raw = { raw: { width: img.w, height: img.h, channels: img.c } };
  const big = await sharp(Buffer.from(img.data), raw).extend({ top: img.h, bottom: img.h, left: img.w, right: img.w, extendWith: 'repeat' }).raw().toBuffer();
  const one = await sharp(big, { raw: { width: img.w * 3, height: img.h * 3, channels: img.c } })
    .resize(tw * 3, th * 3, { fit: 'fill', kernel: 'lanczos3' }).extract({ left: tw, top: th, width: tw, height: th }).raw().toBuffer();
  return L.tileRepeat(new Uint8Array(one), tw, th, plan.repeats[0], plan.repeats[1], img.c);
}

const rawOpts = (w, h, c = 3) => ({ raw: { width: w, height: h, channels: c } });
async function writeWebp(file, data, w, { lossless }) {
  await sharp(Buffer.from(data), rawOpts(w, w)).webp(lossless ? { lossless: true, effort: 5 } : { quality: 92, smartSubsample: true, effort: 5 }).toFile(file);
  const back = await loadRaw(file, 3);
  return back.data;
}

/** Builds one set from its local source files: conform, tone match, write, measure. Returns the table row and maps. */
export async function buildSet(id, set, src, ctx) {
  const plan = L.tilePlan(set.metres);
  const tone = L.resolveTone(set.tone, ctx.tones);
  const row = { id, asset: set.asset, repeats: plan.repeats, pxPerM: Math.max(...plan.pxPerM), tone: tone.hex, mean: '-', seam: null, toneError: null, ok: false, why: [] };
  if (!plan.ok) { row.why.push(plan.why); return { row }; }
  const albedoSrc = await loadRaw(src.albedo, 3);
  const normalSrc = await loadRaw(src.normal, 3);
  let ormSrc;
  if (src.orm) ormSrc = await loadRaw(src.orm, 3);
  else {
    const one = async (f) => (f ? (await sharp(f).extractChannel(0).resize(albedoSrc.w, albedoSrc.h, { fit: 'fill' }).raw().toBuffer()) : null);
    ormSrc = { data: L.packOrm(await one(src.ao), await one(src.rough), await one(src.metal), albedoSrc.w * albedoSrc.h), w: albedoSrc.w, h: albedoSrc.h, c: 3 };
  }
  const alb = await conform(albedoSrc, plan);
  const nor = await conform(normalSrc, plan);
  L.renormalise(nor.data);
  const orm = await conform(ormSrc, plan);
  const matched = L.toneMatch(alb.data, tone.linear);
  const dir = path.join(ctx.paths.out, id);
  const tmp = path.join(ctx.paths.out, `.${id}.tmp`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const A = await writeWebp(path.join(tmp, 'albedo.webp'), matched.data, L.TILE_PX, { lossless: false });
  const N = await writeWebp(path.join(tmp, 'normal.webp'), nor.data, L.TILE_PX, { lossless: true });
  const O = await writeWebp(path.join(tmp, 'orm.webp'), orm.data, L.TILE_PX, { lossless: true });
  const mean = L.meanLinear(A);
  const seam = Math.max(L.seamError(A, L.TILE_PX, L.TILE_PX).max, L.seamError(N, L.TILE_PX, L.TILE_PX, 3, 2).max, L.seamError(O, L.TILE_PX, L.TILE_PX).max);
  Object.assign(row, { mean: L.rgbToHex(mean.map(L.linToSrgb)), seam, toneError: L.toneError(mean, tone.linear) });
  const verdict = L.judgeSet({ plan, seam, toneError: row.toneError, size: [L.TILE_PX, L.TILE_PX], maps: { albedo: 1, normal: 1, orm: 1 } });
  row.ok = verdict.ok; row.why = verdict.why;
  const lib = L.LIBRARIES[set.library];
  const meta = {
    id, name: set.name, task: 'P2-743', replaces: set.replaces,
    source: { library: set.library, asset: set.asset, page: lib.page(set.asset), licence: L.LICENCE, licenceRecord: lib.record, credit: lib.credit(set.asset, set.author) },
    tile_m: L.TILE_M, px: L.TILE_PX, scan_m: set.metres, repeats: plan.repeats, px_per_m: plan.pxPerM.map((v) => Math.round(v)),
    tone: { hex: tone.hex, from: tone.ref }, mean_albedo: row.mean, tone_error: +row.toneError.toFixed(4), seam_error: +seam.toFixed(4),
    maps: { albedo: 'albedo.webp (sRGB, tone matched)', normal: 'normal.webp (OpenGL: +X right, +Y green up; Godot convention)', orm: 'orm.webp (R occlusion, G roughness, B metal; linear data)' },
  };
  fs.writeFileSync(path.join(tmp, 'set.json'), `${JSON.stringify(meta, null, 1)}\n`);
  // a refused set never reaches the game: its files go to harness/reports/surfaces/refused/<id>/ to be looked at
  const keep = row.ok ? dir : path.join(ctx.paths.reports, 'refused', id);
  fs.rmSync(keep, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(keep), { recursive: true });
  fs.renameSync(tmp, keep);
  if (row.ok) fs.rmSync(path.join(ctx.paths.reports, 'refused', id), { recursive: true, force: true });
  return { row, meta, maps: { before: alb.data, albedo: A, normal: N, orm: O } };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (w, h, text, size = 15, fill = '#e8e8e8') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><text x="4" y="${Math.round(h * 0.72)}" font-family="Helvetica, Arial" font-size="${size}" fill="${fill}">${esc(text)}</text></svg>`);

/** The contact sheet of one set (1600 px wide JPEG): the scan before the tone match, the set's albedo with a 1 m bar,
 * 2 x 2 tiles (4 m: the seams and the repeat), the relief under a low sun from the top left, then the normal and the
 * occlusion, roughness and metal channels, with the numbers and the tone swatches. */
export async function contactSheet(file, built) {
  const { row, meta, maps } = built;
  const P = 390; const G = 8; const T = 24; const W = 1600;
  const px = L.TILE_PX; const n = px * px;
  const panel = async (data, c = 3, w = px, h = px) => sharp(Buffer.from(data), rawOpts(w, h, c)).resize(P, P, { kernel: 'lanczos3' }).png().toBuffer();
  const chan = (k) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = maps.orm[i * 3 + k]; return o; };
  const tiled = L.tileRepeat(maps.albedo, px, px, 2, 2);
  const bar = Math.round(P / L.TILE_M);
  const ruler = Buffer.from(`<svg width="${P}" height="${P}" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="${P - 22}" width="${bar}" height="8" fill="#fff" stroke="#000"/><text x="${14 + bar}" y="${P - 13}" font-family="Helvetica" font-size="13" fill="#fff" stroke="#000" stroke-width="0.4">1 m</text></svg>`);
  const tiles = [
    ['scan before the tone match', await panel(maps.before)],
    ['albedo (2 m tile)', await sharp(await panel(maps.albedo)).composite([{ input: ruler }]).png().toBuffer()],
    ['2 x 2 tiles (4 m): seams and repeat', await sharp(Buffer.from(tiled.data), rawOpts(tiled.w, tiled.h)).resize(P, P).png().toBuffer()],
    ['relief (tilt x3): low sun from top left', await panel(L.reliefPreview(maps.albedo, maps.normal, maps.orm, n))],
    ['normal (GL, +Y up)', await panel(maps.normal)],
    ['occlusion (R)', await panel(chan(0), 1)],
    ['roughness (G)', await panel(chan(1), 1)],
    ['metal (B)', await panel(chan(2), 1)],
  ];
  // the wrap corner, where four tiles meet, at 4x (each panel 98 px of the tile on a side, about 19 cm)
  const zoom = async (data) => {
    const t = L.tileRepeat(data, px, px, 2, 2);
    const z = Math.round(P / 4);
    return sharp(Buffer.from(t.data), rawOpts(t.w, t.h)).extract({ left: px - z / 2, top: px - z / 2, width: z, height: z }).resize(P, P, { kernel: 'nearest' }).png().toBuffer();
  };
  tiles.push(['wrap corner of 4 tiles, 4x: albedo', await zoom(maps.albedo)], ['wrap corner, 4x: normal', await zoom(maps.normal)], ['wrap corner, 4x: relief (tilt x3)', await zoom(L.reliefPreview(maps.albedo, maps.normal, maps.orm, n))]);
  const head = 64; const foot = 70;
  const H = head + 3 * (P + T + G) + foot;
  const comps = [];
  comps.push({ input: label(W, 34, `${meta.id}: ${meta.name}   (${meta.source.library} ${meta.source.asset}, ${meta.source.licence})`, 22, '#ffffff'), left: 8, top: 4 });
  comps.push({ input: label(W, 26, `replaces: ${meta.replaces}`, 15, '#c8c8c8'), left: 8, top: 36 });
  tiles.forEach(([t, buf], i) => {
    const x = G + (i % 4) * (P + G); const y = head + Math.floor(i / 4) * (P + T + G);
    comps.push({ input: label(P, T, t, 14), left: x, top: y });
    comps.push({ input: buf, left: x, top: y + T });
  });
  const fy = head + 3 * (P + T + G) + 6;
  const sw = (hex) => Buffer.from(`<svg width="54" height="54" xmlns="http://www.w3.org/2000/svg"><rect width="54" height="54" fill="${hex}" stroke="#888"/></svg>`);
  comps.push({ input: sw(row.tone), left: G, top: fy }, { input: sw(row.mean), left: G + 60, top: fy });
  const pct = (v) => `${(v * 100).toFixed(2)} percent`;
  comps.push({ input: label(W - 140, 26, `tone ${row.tone} (${meta.tone.from})  |  mean albedo ${row.mean}  |  tone error ${pct(row.toneError)}`, 15), left: G + 124, top: fy });
  comps.push({ input: label(W - 140, 26, `scan ${meta.scan_m.join(' x ')} m, ${meta.repeats.join(' x ')} repeats in 2 m, ${meta.px_per_m.join(' x ')} px per m  |  seam error ${pct(row.seam)}  |  ${row.ok ? 'passed' : `REFUSED: ${row.why.join('; ')}`}`, 15), left: G + 124, top: fy + 28 });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: '#26282a' } }).composite(comps).jpeg({ quality: 86 }).toFile(file);
  return file;
}

/** Writes the index of the sets on disk (game/assets/surfaces/surfaces.json), from each set's set.json. */
export function writeIndex(out) {
  const sets = {};
  if (fs.existsSync(out)) for (const d of fs.readdirSync(out).sort()) {
    const m = readJ(path.join(out, d, 'set.json'), null);
    if (m) sets[d] = { name: m.name, tone: m.tone.hex, tone_from: m.tone.from, scan_m: m.scan_m, repeats: m.repeats, source: `${m.source.library} ${m.source.asset}`, licence: m.source.licence };
  }
  const idx = {
    _doc: 'Surface sets (P2-743, tools/assets/surface_sets.mjs): scanned CC0 texture sets, one folder each with albedo.webp (sRGB, mean tone matched to the kit palette tone of the kind it replaces), normal.webp (OpenGL, +Y up, Godot convention) and orm.webp (R occlusion, G roughness, B metal), 1024 px for a 2 m tile (512 px per metre), tiling. Read only behind --surfaces=sets (content pilot). Each folder\'s set.json has the source, licence, credit, tone and measured seam and tone errors; every downloaded file is pinned in data/SOURCES.json.',
    tile_m: L.TILE_M, px: L.TILE_PX, sets,
  };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'surfaces.json'), `${JSON.stringify(idx, null, 1)}\n`);
  return idx;
}

/** Runs the tool. Returns the exit code. `opts.root` (default ROOT) points every path at a scratch copy in tests;
 * `opts.fetch` replaces the network. */
export async function run(argv, opts = {}) {
  const args = parseArgs(argv, { booleans: ['offline', 'list'] });
  const chk = checkCliArgs(args, ['ids', 'offline', 'list'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  const root = opts.root || ROOT;
  const sets = opts.sets || L.SETS;
  const ids = args.ids && args.ids !== true ? String(args.ids).split(',').map((s) => s.trim()).filter(Boolean) : Object.keys(sets);
  const unknown = ids.filter((i) => !sets[i]);
  if (unknown.length) { console.log(`unknown set ${unknown.join(', ')}\n\n${USAGE}`); return 2; }
  const probs = L.setProblems(sets);
  if (probs.length) { console.log(`refused: the set table has problems:\n${probs.join('\n')}`); return 1; }
  const ctx = { root, paths: paths(root), offline: !!args.offline, fetch: opts.fetch || fetch, tones: toneSources(root) };
  const records = new Set((readJ(ctx.paths.records, { records: [] }).records || []).map((r) => r.id));
  const noRecord = [...new Set(ids.map((i) => L.LIBRARIES[sets[i].library].record))].filter((r) => !records.has(r));
  if (noRecord.length) { console.log(`refused: no licence record ${noRecord.join(', ')} in harness/data/licence_records.json`); return 1; }
  if (args.list) {
    for (const i of ids) {
      const s = sets[i]; const p = L.tilePlan(s.metres); const t = L.resolveTone(s.tone, ctx.tones);
      console.log(`${i.padEnd(26)} ${s.library.padEnd(9)} ${s.asset.padEnd(24)} ${s.metres.join('x').padEnd(9)} rep ${p.repeats.join('x')} ${p.pxPerM.map((v) => Math.round(v)).join('x')} px/m  tone ${t.hex} (${t.ref})`);
    }
    return 0;
  }
  ctx.pins = readJ(ctx.paths.sources, { files: {} });
  ctx.pins.files ||= {};
  const rows = [];
  for (const id of ids) {
    const set = { ...sets[id], id };
    try {
      const src = set.library === 'polyhaven' ? await fetchPolyhaven(set, ctx) : await fetchAmbientcg(set, ctx);
      if (!ctx.offline) fs.writeFileSync(ctx.paths.sources, `${JSON.stringify(ctx.pins, null, 2)}\n`);
      const built = await buildSet(id, set, src, ctx);
      rows.push(built.row);
      if (built.meta) {
        const f = await contactSheet(path.join(ctx.paths.reports, `${id}.jpg`), built);
        console.log(`${id}: ${built.row.ok ? 'written' : 'refused'}, sheet ${path.relative(root, f)}`);
      }
    } catch (e) {
      rows.push({ id, asset: set.asset, repeats: L.tilePlan(set.metres).repeats, pxPerM: 0, tone: '-', mean: '-', seam: null, toneError: null, ok: false, why: [e.message] });
      console.log(`${id}: refused: ${e.message}`);
    }
  }
  writeIndex(ctx.paths.out);
  const refusedDir = path.join(ctx.paths.reports, 'refused');
  if (fs.existsSync(refusedDir) && !fs.readdirSync(refusedDir).length) fs.rmdirSync(refusedDir);
  console.log(`\n${L.TABLE_HEAD}`);
  for (const r of rows) console.log(L.tableRow(r));
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`\n${rows.length - bad} of ${rows.length} sets passed (seam under ${L.LIMITS.seam * 100} percent, tone within ${L.LIMITS.tone * 100} percent, ${L.PX_PER_M} px per metre within ${L.LIMITS.scale * 100} percent)`);
  return bad ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  process.exit(await run(process.argv.slice(2)));
}
