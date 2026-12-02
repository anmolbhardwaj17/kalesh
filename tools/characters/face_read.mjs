#!/usr/bin/env node
// The face read (P2-782, owner note mmx5o5jp1: "why people are do dark in game, plus so blurry").
// usage: node tools/characters/face_read.mjs [--report file] [--shots dir] [--aa] [--json out] [--help]
//   reads the FACE READ line of a people_face_read or people_face_aa run (harness/verify/scripts/crowd_lineup.js
//   faceRead) and its shots face_<aa>_<light>_<d>m_tone_<i>.png; per shot and face prints the lit cheek's sRGB luma
//   (the brighter 9 px median of the two projected cheek points, as skin_tones.mjs reads it) and the sharpness of a
//   face crop and a cloth crop (the chest) of 0.16 m: the mean absolute Laplacian of sRGB luma times 100.
//   Without --aa it checks the face floors (every tone's lit cheek: FLOOR.sun in sun, FLOOR.shade in shade) and exits 1
//   when a face is under; --aa prints the sharpness table by anti-aliasing mode and distance (no floor check).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { litCheekAt, srgbLuma, toSrgb } from './skin_tones.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const USAGE = 'usage: node tools/characters/face_read.mjs [--report file] [--shots dir] [--aa] [--json out] [--help]';
/** The face floors (sRGB luma of the lit cheek) of every tone, the deepest the binding one: a deep face in the sun reads
 *  with its features at 2 to 5 m; in open shade (the face turned from the sun, sky light only) the deepest real skin
 *  (CIE L* 30) reads about 0.14, true to life, so the shade floor sits under it (lifting it would lighten the tone). */
export const FLOOR = { sun: 0.28, shade: 0.13 };

/** The FACE READ record of a verify report (the script's log line is held as a string in the report). */
export function faceReadOf(reportText) {
  const s = JSON.stringify(JSON.parse(reportText));
  const i = s.lastIndexOf('FACE READ');
  if (i < 0) return null;
  const j = s.indexOf('{', i);
  let depth = 0;
  let k = j;
  for (; k < s.length; k++) {
    if (s[k] === '{') depth++;
    if (s[k] === '}' && --depth === 0) break;
  }
  return JSON.parse(s.slice(j, k + 1).replace(/\\"/g, '"'));
}

/** Sharpness of a square crop (centre x, y, half size r) of an RGB(A) raw buffer: the mean absolute 4-neighbour
 *  Laplacian of sRGB luma (0..1) times 100. A softer image of the same scene reads lower. */
export function sharpness(buf, w, h, ch, x, y, r) {
  const L = (px, py) => {
    const o = (py * w + px) * ch;
    return (0.2126 * buf[o] + 0.7152 * buf[o + 1] + 0.0722 * buf[o + 2]) / 255;
  };
  let sum = 0;
  let n = 0;
  for (let j = Math.max(1, y - r); j <= Math.min(h - 2, y + r); j++) {
    for (let i = Math.max(1, x - r); i <= Math.min(w - 2, x + r); i++) {
      sum += Math.abs(4 * L(i, j) - L(i - 1, j) - L(i + 1, j) - L(i, j - 1) - L(i, j + 1));
      n++;
    }
  }
  return n ? Math.round((sum / n) * 10000) / 100 : 0;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(USAGE);
    return 0;
  }
  const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const report = path.resolve(ROOT, opt('--report', 'harness/reports/latest.json'));
  const shots = path.resolve(ROOT, opt('--shots', 'harness/reports/shots'));
  const fr = faceReadOf(fs.readFileSync(report, 'utf8'));
  if (!fr) {
    console.error(`${report}: no FACE READ line (run verify --only people_face_read)`);
    return 2;
  }
  const rows = [];
  for (const rd of fr.reads) {
    const file = path.join(shots, `${rd.name}.png`);
    if (!fs.existsSync(file)) {
      console.error(`missing shot ${file}`);
      continue;
    }
    const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    const sx = info.width / fr.viewport[0];
    const sy = info.height / fr.viewport[1];
    for (const p of rd.people) {
      if (p.cheeks.length !== 2) continue;
      const pts = p.cheeks.map(([x, y]) => [Math.round(x * sx), Math.round(y * sy)]);
      const lit = litCheekAt(data, info.width, info.height, info.channels, pts);
      const mid = [Math.round((pts[0][0] + pts[1][0]) / 2), Math.round((pts[0][1] + pts[1][1]) / 2)];
      const r = Math.max(4, Math.round((p.facePx * sx) / 2));
      const faceSharp = sharpness(data, info.width, info.height, info.channels, mid[0], mid[1], r);
      // a read whose shot drew no person (the run's first read does, cause not found): a flat face crop, skipped
      if (faceSharp < 1) {
        console.log(`FACE skip ${rd.name} ${p.body}: no person drawn (face crop sharpness ${faceSharp})`);
        continue;
      }
      rows.push({
        name: rd.name, aa: rd.aa, light: rd.light, dist: rd.dist, tone: rd.i, body: p.body,
        cheek: Math.round(srgbLuma(lit.c) * 1000) / 1000,
        cheekRgb: lit.c.map((c) => Math.round(toSrgb(c) * 255)),
        faceSharp,
        clothSharp: sharpness(data, info.width, info.height, info.channels, Math.round(p.chest[0] * sx), Math.round(p.chest[1] * sy), r),
      });
    }
  }
  const out = opt('--json', null);
  if (out) fs.writeFileSync(path.resolve(ROOT, out), JSON.stringify(rows, null, 1));
  if (args.includes('--aa')) {
    const keys = [...new Set(rows.map((r) => `${r.aa}|${r.dist}`))];
    console.log('FACE AA mode, distance: face sharpness (m, f), cloth sharpness (m, f), cheek luma (m, f)');
    for (const k of keys) {
      const rs = rows.filter((r) => `${r.aa}|${r.dist}` === k);
      const [aa, d] = k.split('|');
      console.log(`FACE AA ${aa.padEnd(13)} ${d} m: face ${rs.map((r) => r.faceSharp).join(', ')}; cloth ${rs.map((r) => r.clothSharp).join(', ')}; cheek ${rs.map((r) => r.cheek).join(', ')}`);
    }
    return 0;
  }
  let bad = 0;
  for (const light of ['sun', 'shade']) {
    for (const d of [...new Set(rows.map((r) => r.dist))]) {
      const rs = rows.filter((r) => r.light === light && r.dist === d);
      if (!rs.length) continue;
      const low = rs.filter((r) => r.cheek < FLOOR[light]);
      bad += low.length;
      const by = (b) => rs.filter((r) => r.body.includes(b)).map((r) => r.cheek.toFixed(2)).join(' ');
      console.log(`FACE ${light} ${d} m: lit cheek sRGB luma by tone 0..7, male ${by('_male')}; female ${by('_female')}; floor ${FLOOR[light]}, under ${low.length}`);
      console.log(`FACE ${light} ${d} m sharpness: face ${Math.round(rs.reduce((a, r) => a + r.faceSharp, 0) / rs.length * 100) / 100}, cloth ${Math.round(rs.reduce((a, r) => a + r.clothSharp, 0) / rs.length * 100) / 100} (mean)`);
    }
  }
  console.log(bad ? `FACE FAIL: ${bad} faces under the floor` : 'FACE OK: every face over its floor');
  return bad ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => process.exit(c), (e) => {
    console.error(e);
    process.exit(2);
  });
}
