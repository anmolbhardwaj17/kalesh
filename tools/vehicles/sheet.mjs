#!/usr/bin/env node
// Vehicle shot sheets (P2-054). Renders through game/vehicles/tools/vehicle_shots.gd (a window parked off screen) and
// lays the shots out with sharp, about 1600 px wide, in harness/reports/vehicles/.
//   node tools/vehicles/sheet.mjs --raw [ids]    the raw models as delivered (orientation check): raw_<id>.jpg
//   node tools/vehicles/sheet.mjs --ab [ids]     original vs game at 2, 15 and 60 m plus the game LODs: ab_<id>.jpg
//   node tools/vehicles/sheet.mjs --game [ids]   the game model from four sides: game_<id>.jpg
// --draw only redraws from the shots already in harness/reports/vehicles/shots/. Ids are tools/vehicles/models.json ids.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MODELS, RAW_DIR, gameFile } from './models.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'harness/reports/vehicles');
const SHOTS = path.join(OUT, 'shots');
const args = process.argv.slice(2);
const mode = args.includes('--ab') ? 'ab' : args.includes('--game') ? 'game' : 'raw';
const ids = args.filter((a) => !a.startsWith('--'));
// the 15 and 60 m frames are cropped to their middle and enlarged (nearest pixel, so the real pixels show)
const CROP = { d15: 3, d60: 8 };
const list = MODELS.filter((m) => !ids.length || ids.includes(m.id));

function jobsFor(m) {
  const raw = { name: `raw_${m.id}`, file: path.join(RAW_DIR, m.file), rot: m.rot || [0, 0, 0], length: m.length };
  const game = { name: `game_${m.id}`, file: gameFile(m.id), game: true };
  if (mode === 'raw') return [{ ...raw, length: 0, views: ['q_front', 'side', 'front', 'top'] }];
  if (mode === 'game') return [{ ...game, views: ['q_front', 'side', 'q_rear', 'top'] }];
  const out = [{ ...raw, views: ['d2', 'd15', 'd60'] }, { ...game, views: ['d2', 'd15', 'd60', 'q_front'] }];
  for (const lod of [1, 2, 3]) out.push({ ...game, name: `game_${m.id}_lod${lod}`, lod, views: ['q_front'] });
  return out;
}

function render(jobs) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const spec = path.join(SHOTS, 'jobs.json');
  fs.writeFileSync(spec, JSON.stringify({ out: SHOTS, jobs }));
  const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const r = spawnSync('node', ['harness/bin/heavylock.mjs', '--', bin, '--path', 'game', '--position', '30000,30000', '-s', 'res://vehicles/tools/vehicle_shots.gd', '--', spec, '--fps=off'], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  const err = (r.stderr || '').split('\n').filter((l) => /ERROR|error/.test(l)).slice(0, 12).join('\n');
  if (r.status !== 0 || err) console.log(`sheet: render exit ${r.status}\n${err}`);
}

function label(text, w, h = 26) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="#222"/><text x="8" y="${h - 8}" font-family="Helvetica" font-size="15" fill="#eee">${esc}</text></svg>`);
}

async function grid(rows, file, title) {
  // rows: [[{file, label}]]; each cell scaled to cellW
  const cols = Math.max(...rows.map((r) => r.length));
  const cellW = Math.floor(1600 / cols);
  const comp = [];
  let y = 0;
  comp.push({ input: label(title, 1600, 30), left: 0, top: 0 });
  y = 30;
  for (const row of rows) {
    let x = 0;
    let rowH = 0;
    for (const c of row) {
      if (!fs.existsSync(c.file)) { x += cellW; continue; }
      let img = sharp(c.file);
      if (c.crop) {
        // the middle of the frame, enlarged: the vehicle stands at the look-at point
        const meta0 = await sharp(c.file).metadata();
        const cw = Math.round(meta0.width / c.crop);
        const ch = Math.round(meta0.height / c.crop);
        img = sharp(await sharp(c.file).extract({ left: Math.round((meta0.width - cw) / 2), top: Math.round((meta0.height - ch) / 2), width: cw, height: ch }).png().toBuffer());
      }
      img = img.resize({ width: cellW, kernel: 'nearest' });
      const buf = await img.png().toBuffer();
      const meta = await sharp(buf).metadata();
      comp.push({ input: buf, left: x, top: y + 24 });
      comp.push({ input: label(c.label, cellW, 24), left: x, top: y });
      rowH = Math.max(rowH, meta.height + 24);
      x += cellW;
    }
    y += rowH;
  }
  await sharp({ create: { width: 1600, height: y, channels: 3, background: '#333' } }).composite(comp).jpeg({ quality: 85 }).toFile(file);
  console.log(path.relative(ROOT, file));
}

const jobs = list.flatMap(jobsFor).filter((j) => fs.existsSync(j.file));
if (!args.includes('--draw')) render(jobs);
for (const m of list) {
  const s = (n, v) => path.join(SHOTS, `${n}_${v}.png`);
  if (mode === 'raw') {
    await grid([['q_front', 'side', 'front', 'top'].map((v) => ({ file: s(`raw_${m.id}`, v), label: `${m.id} raw ${v}` }))], path.join(OUT, `raw_${m.id}.jpg`), `${m.id}: ${m.file} as delivered`);
  } else if (mode === 'game') {
    await grid([['q_front', 'side', 'q_rear', 'top'].map((v) => ({ file: s(`game_${m.id}`, v), label: `${m.id} game ${v}` }))], path.join(OUT, `game_${m.id}.jpg`), `${m.id}: game model`);
  } else {
    const st = m.stats || {};
    await grid([
      ['d2', 'd15', 'd60'].map((v) => ({ file: s(`raw_${m.id}`, v), label: `original ${v.slice(1)} m${CROP[v] ? ` (middle, x${CROP[v]})` : ''}`, crop: CROP[v] })),
      ['d2', 'd15', 'd60'].map((v) => ({ file: s(`game_${m.id}`, v), label: `game ${v.slice(1)} m${CROP[v] ? ` (middle, x${CROP[v]})` : ''}`, crop: CROP[v] })),
      [{ file: s(`game_${m.id}`, 'q_front'), label: 'LOD0' }, ...[1, 2, 3].map((l) => ({ file: s(`game_${m.id}_lod${l}`, 'q_front'), label: l === 3 ? 'far proxy' : `LOD${l}` }))],
    ], path.join(OUT, `ab_${m.id}.jpg`), `${m.id} (${m.parody?.make || ''} ${m.parody?.model || ''}): original vs game`);
  }
}
