#!/usr/bin/env node
// P2-825: the look-dev stage tool. One game run (shoot.mjs with harness/verify/scripts/lookdev.js on the scene
// lookdev) shoots an asset library prop in the four fixed lights of game/data/lookdev.json, five cells each, then draws
// the sheet harness/reports/lookdev/<id>/<date>.jpg: the lights as rows, the cells as columns, the dated Delhi photo
// in the header. --help for the flags. Pure parts (args, poses, layout, photo pick): lookdev_lib.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { USAGE, parseLookdevArgs, posesFor, sheetLayout, photoFor, sizeFor, shotName, xmlEscape, VIEWS, kindOf, bakeOf, WEAR_RE, mountOf, STRIP_RE, stripPoses, STACK_RE, rowTag } from './lookdev_lib.mjs';

const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const R = (...p) => path.join(ROOT, ...p);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const opt = parseLookdevArgs(process.argv.slice(2));
if (opt.ok && opt.help) { console.log(USAGE); process.exit(0); }
if (!opt.ok) { console.error(`lookdev: ${opt.error}\n\n${USAGE}`); process.exit(2); }

const LD = readJson(R('game', 'data', 'lookdev.json'));
const kindFile = (id) => R('game', 'world', 'props', 'kinds', `${id}.gd`);
for (const id of [opt.id, opt.compare].filter(Boolean)) {
  if (!fs.existsSync(kindFile(kindOf(id)))) { console.error(`lookdev: "${id}" is not an asset library prop kind (no game/world/props/kinds/${kindOf(id)}.gd)`); process.exit(2); }
  const bk = bakeOf(id);
  if (bk && !fs.existsSync(R('harness', 'reports', 'blender_bake', bk.kind, `${bk.kind}.glb`))) { console.error(`lookdev: no bake of ${bk.kind} (run node tools/assets/blender_bake.mjs ${bk.kind} --wear)`); process.exit(2); }
}
const props = readJson(R('game', 'data', 'props_street.json'));
const top = Number(LD.stage.strip.top);
const ids = [opt.id, opt.compare].filter(Boolean);
// (P2-1039) the wire strip: its own five cells round the middle pole (game/data/lookdev_wire_strip.json)
const stripMid = () => { const d = readJson(R('game', 'data', 'lookdev_wire_strip.json')); const p = d.poles[Math.floor(d.poles.length / 2)]; return [p.x, top, p.z]; };
const assets = ids.map((id, k) => STRIP_RE.test(id) ? { id, size: [60, 16], poses: stripPoses(stripMid().map((v, j) => v + (j === 0 ? k * Number(LD.compareStep) : 0))) } : ({ id, size: sizeFor(kindOf(id), props, id === opt.id ? opt.size : opt.compareSize), poses: posesFor(sizeFor(kindOf(id), props, id === opt.id ? opt.size : opt.compareSize), [k * Number(LD.compareStep), top, 0], mountOf(fs.readFileSync(kindFile(kindOf(id)), 'utf8')), id === opt.id ? opt.aim : opt.compareAim) }));
const lights = LD.lights.map((l) => ({ id: l.id, label: l.label, hour: Number(l.hour), shade: !!l.shade }));
const date = opt.date || new Date().toISOString().slice(0, 10);
const out = opt.out ? path.resolve(opt.out) : R('harness', 'reports', 'lookdev', opt.id, `${date}.jpg`);
const shotsDir = R('harness', 'reports', 'shots');

const t0 = Date.now();
if (!opt.sheetOnly) {
  // (--query, not --args: shoot.mjs reads a value that starts with -- as a flag of its own)
  const args = ['harness/bin/shoot.mjs', '--query', `scene=lookdev&asset=${ids.join(',')}&time=12${opt.lightCal ? '&light-cal=on' : ''}`, '--hud', 'off', '--wait', '100',
    '--script', 'harness/verify/scripts/lookdev.js', '--scriptTimeout', '420000', '--params', JSON.stringify({ assets, lights }), '--out', `lookdev_${opt.id}_end`];
  console.log(`lookdev: one game run for ${ids.join(' and ')} (${lights.length} lights x ${VIEWS.length} cells)`);
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 600000 });
  const text = `${r.stdout || ''}${r.stderr || ''}`;
  const keep = text.split('\n').filter((l) => /^(script |times:|console errors|problems:|  |driver:|lookdev)/.test(l) && !/^  .*\.png$/.test(l));
  console.log(keep.join('\n'));
  if (r.status !== 0) { console.error(`lookdev: the game run failed (exit ${r.status})`); process.exit(1); }
}

// ------------------------------------------------------------------ the sheet
const { default: sharp } = await import('sharp');
const rows = [];
for (const l of lights) for (const a of assets) rows.push({ light: l, asset: a });
const L = sheetLayout({ rows: rows.length });
const comp = [];
const svg = (w, h, body, bg = '#16171a') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${bg}"/>${body}</svg>`);
const text = (x, y, s, size = 16, fill = '#e8e8e8', weight = 'normal') => `<text x="${x}" y="${y}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${xmlEscape(s)}</text>`;
const missing = [];
for (const c of L.cells) {
  const row = rows[c.row];
  const view = row.asset.poses[c.col];
  const f = path.join(shotsDir, `${shotName(row.asset.id, row.light.id, view.id)}.png`);
  if (!fs.existsSync(f)) { missing.push(path.basename(f)); comp.push({ input: svg(c.w, c.h, text(10, 24, 'no shot', 16, '#f66')), left: c.x, top: c.y }); continue; }
  comp.push({ input: await sharp(f).resize(c.w, c.h, { fit: 'cover' }).png().toBuffer(), left: c.x, top: c.y });
}
for (const lb of L.labels) {
  const row = rows[lb.row];
  const lines = [text(10, 28, row.light.label.split(' ')[0], 20, '#fff', 'bold'), text(10, 50, row.light.label.split(' ').slice(1).join(' '), 15, '#cfd2d6')];
  if (assets.length > 1) {
    const isNew = row.asset.id === opt.id;
    // (P2-1060) a stacked facade beside its single bay: the rows say which, not new and old
    const rt = rowTag(row.asset.id, isNew, ids.some((i) => STACK_RE.test(i)));
    lines.push(text(10, 78, rt.tag, 13, isNew ? '#9fe09f' : '#f0b070', 'bold'), text(10, 96, kindOf(row.asset.id).slice(0, 20), 12, isNew ? '#9fe09f' : '#f0b070'), text(10, 112, rt.what || (bakeOf(row.asset.id) ? `Blender bake${bakeOf(row.asset.id).state ? `, ${bakeOf(row.asset.id).state}` : ''}` : `library model${WEAR_RE.test(row.asset.id) ? `, ${WEAR_RE.exec(row.asset.id)[2]}` : ''}`), 11, '#aeb2b8'));
  }
  comp.push({ input: svg(lb.w, lb.h, lines.join('')), left: lb.x, top: lb.y });
}
for (const cp of L.captions) comp.push({ input: svg(cp.w, cp.h, text(6, 17, assets[0].poses[cp.col].label, 14, '#cfd2d6'), '#202226'), left: cp.x, top: cp.y });

// the header: title lines on the left, the photo on the right
const refs = fs.existsSync(R('harness', 'data', 'reality_refs.json')) ? readJson(R('harness', 'data', 'reality_refs.json')) : null;
// (P2-830) a given photo keeps the date of the reference it is (a gitignored photo read from the main checkout)
const isStrip = STRIP_RE.test(opt.id);
// (P2-1039) the strip is judged beside the whole of add_01 ("Old Delhi Bazaar", 2026-02-07: the wire mass over a market
// street), not the pole's crop of it
const add01 = (((refs && refs.refs && refs.refs[kindOf(opt.id)]) || []).find((r) => r && r.file && /add_01\.jpg$/.test(r.file)) || null);
const known = isStrip && add01 ? { ...add01, crop: null } : photoFor(kindOf(opt.id), refs);
// (P2-1001) any of the kind's dated references, not only its first: a given photo keeps its own date and author
const named = opt.photo ? (((refs && refs.refs && refs.refs[kindOf(opt.id)]) || []).find((r) => r && r.file && r.date && path.basename(r.file) === path.basename(opt.photo)) || null) : null;
const photo = opt.photo ? (named ? { ...named, file: opt.photo } : { file: opt.photo, date: 'given', author: '', lic: '' }) : known;
const H = L.header;
const photoBox = { w: 560, h: H.h - 40 };
let photoLine = 'no dated photo for this id (--photo <file>)';
let photoBuf = null;
if (photo) {
  const pf = path.isAbsolute(photo.file) ? photo.file : R(photo.file);
  if (fs.existsSync(pf)) {
    let img = sharp(pf);
    const m = await img.metadata();
    if (Array.isArray(photo.crop) && photo.crop.length === 4) {
      const [x0, y0, x1, y1] = photo.crop;
      // (P2-835) the size from the rounded corners, so a crop to the photo's edge never reaches a pixel past it
      const left = Math.round(x0 * m.width);
      const top = Math.round(y0 * m.height);
      img = sharp(pf).extract({ left, top, width: Math.max(1, Math.min(m.width, Math.round(x1 * m.width)) - left), height: Math.max(1, Math.min(m.height, Math.round(y1 * m.height)) - top) });
    }
    photoBuf = await img.resize(photoBox.w, photoBox.h, { fit: 'inside' }).png().toBuffer();
    photoLine = `photo ${photo.date}${photo.author ? `, ${photo.author}` : ''}${photo.lic ? `, ${String(photo.lic).split(' (')[0]}` : ''}`;
  } else photoLine = `photo missing: ${photo.file}`;
}
let sha = '';
try { sha = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { sha = '?'; }
const sizes = assets.map((a) => `${a.id} framed as ${a.size[0]} x ${a.size[1]} m`).join('; ');
const head = [
  text(16, 40, `${opt.id}${opt.compare ? (ids.some((i) => STACK_RE.test(i)) ? `  beside  ${opt.compare}` : `  (new)  beside  ${opt.compare}  (old)`) : ''}`, 30, '#fff', 'bold'),
  text(16, 72, `look-dev stage, ${date}, git ${sha}, light rig: ${opt.lightCal ? 'calibrated' : LD.rig}`, 17, '#cfd2d6'),
  text(16, 100, 'grey floor 18 percent, street strip (footpath pavers, kerb), grey ball, chrome ball, 24 patch chart, figure 1.75 m', 15, '#aeb2b8'),
  text(16, 124, 'rows: the game\'s own day cycle at 12:00, 12:00 in open shade (sun off), 18:30, 22:00 under one street lamp', 15, '#aeb2b8'),
  text(16, 148, isStrip ? 'street strip: 3 poles 26 m apart, bays along, drops to 2 fronts behind and 2 across the road; cells at 3, 10 and 25 m' : `cells: four angles at 3 m (more when the asset is bigger), one at 10 m; ${sizes}`, 15, '#aeb2b8'),
  text(16, 172, `shots: harness/reports/shots/lookdev_${opt.id}_<light>_<view>.png`, 13, '#8d9198'),
  text(L.width - photoBox.w - 16, H.h - 10, photoLine.slice(0, 90), 13, '#cfd2d6'),
];
comp.unshift({ input: svg(H.w, H.h, head.join(''), '#0f1012'), left: 0, top: 0 });
if (photoBuf) {
  const pm = await sharp(photoBuf).metadata();
  comp.push({ input: photoBuf, left: L.width - photoBox.w - 16 + Math.round((photoBox.w - pm.width) / 2), top: 8 + Math.round((photoBox.h - pm.height) / 2) });
}
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: L.width, height: L.height, channels: 3, background: '#0b0b0c' } }).composite(comp).jpeg({ quality: 88 }).toFile(out);
const kb = Math.round(fs.statSync(out).size / 1024);
console.log(`lookdev sheet: ${path.relative(ROOT, out)} (${L.width} x ${L.height}, ${kb} KB, ${rows.length} rows x ${VIEWS.length} cells, ${photo ? 'photo' : 'no photo'})${missing.length ? `, ${missing.length} shots missing: ${missing.slice(0, 4).join(', ')}` : ''}`);
console.log(`lookdev: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (missing.length) process.exit(1);
