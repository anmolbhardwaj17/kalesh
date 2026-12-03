#!/usr/bin/env node
// The skin tone sheet (P2-704): the eight tones of the dial beside their dated Delhi photos.
// usage: node tools/characters/skin_tones.mjs [--shots dir] [--dusk dir] [--report file] [--tag street] [--calibrate] [--help]
//   reads harness/design/reference/skin/tones.json (the swatches: the median cheek of each photo), the skin_tones
//   scenario's shots skin_tone_<i>.png (--shots, default harness/reports/shots) and the cheek screen points it logged
//   (--report, default harness/reports/latest.json); prints each tone's day cheek luma and hue (R over G) against its
//   swatch and the difference in percent (criterion: luma within 10). The lit cheek of a face is the brighter of its
//   two projected cheek points; the sheet turns each body so its head is square to the camera (the idle clip turns
//   mh_male_o1m's head to his right, so round 1 read his cheek on the nose's side). Then it draws
//   harness/reports/characters/skin_tones.jpg: per tone the photo's cheek crop, the swatch, the male and female faces
//   at 1.5 m by day and (with --dusk dir, the skin_tones_dusk shots skin_dusk_tone_<i>) at golden hour.
//   P2-793: the judged line is SKIN PAIR, the P2-782 basis: per tone the male and the female lit cheek within 10
//   percent of their mean (one tone draws the same on both sexes; exit 1 when not). The swatch offsets below are the
//   retired basis (the ramp is measured albedo since P2-782), printed for reference only.
//   P2-738 (retired by P2-782): each face's own cheek against every swatch; --calibrate also
//   fits looks.json skinSexGain (the per sex trim, sexTrim), and a skin_tones_dusk run in the same report (its
//   SKIN DUSK TONES line, the faces turned to the low sun) prints each face's lit cheek sRGB luma (0.15 or more).
//   --calibrate rewrites looks.json skinTones so each tone's day cheek (both faces' mean) moves onto its swatch in hue as
//   well as luma: each channel of the albedo times swatch over measured in linear light, a channel's change held within
//   0.8 to 1.25 of the luma's (no purple overshoot from the warm sun); rerun the scenario after.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TONES = 'harness/design/reference/skin/tones.json';
const LOOKS = 'game/data/people/looks.json';
const OUT = 'harness/reports/characters/skin_tones.jpg';
export const USAGE = 'usage: node tools/characters/skin_tones.mjs [--shots dir] [--dusk dir] [--report file] [--tag street] [--calibrate] [--help]';
export const TOLERANCE = 0.1;

export const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export const luma = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
export const hexLin = (h) => [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255));
export const linHex = (l) => '#' + l.map((c) => Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255).toString(16).padStart(2, '0')).join('');

/** The lit cheek of a face: its two projected cheek points (the sheet holds each face square to the camera,
 *  crowd_lineup.js TURNS, on a clip with no root drift), the brighter 9 px median (the photo's cheek is a lit one).
 *  Answers the colour and the point. */
export function litCheekAt(buf, w, h, ch, pts) {
  const pick = pts.map(([x, y]) => ({ c: patchMedian(buf, w, ch, x, y, 4), at: [x, y] }));
  return pick.sort((p, q) => luma(q.c) - luma(p.c))[0];
}

export function litCheek(buf, w, h, ch, pts) {
  return litCheekAt(buf, w, h, ch, pts).c;
}

/** The linear median colour of a (2r+1) square patch of an RGB(A) raw buffer. */
export function patchMedian(buf, w, ch, x, y, r) {
  const px = [[], [], []];
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const o = ((y + j) * w + (x + i)) * ch;
      for (let k = 0; k < 3; k++) px[k].push(toLin(buf[o + k] / 255));
    }
  }
  return px.map((a) => a.sort((p, q) => p - q)[a.length >> 1]);
}

function cheeksOf(report, key = 'SKIN TONES ') {
  const s = JSON.stringify(JSON.parse(fs.readFileSync(report, 'utf8')));
  const i = s.indexOf(key);
  if (i < 0) {
    if (key !== 'SKIN TONES ') return null;
    throw new Error(`${report}: no SKIN TONES line (run verify --only skin_tones)`);
  }
  const j = s.indexOf('[', i);
  let depth = 0;
  let k = j;
  for (; k < s.length; k++) {
    if (s[k] === '[') depth++;
    if (s[k] === ']' && --depth === 0) break;
  }
  return JSON.parse(s.slice(j, k + 1).replace(/\\"/g, '"'));
}

/** The albedo (linear) that moves the measured cheek `got` onto the swatch `sw`: per channel, each channel's change
 *  held within 0.8 to 1.25 of the luma's (the warm sun is in both the photo and the shot, so the match is mostly a
 *  luma one; the clamp and blue held under green stop a purple overshoot). */
/** The per sex trims (P2-738): each face's own day cheek onto the swatches. `rows` [{sw, male, female}] in linear
 *  luma; answers the factors {m, f} to multiply looks.json skinSexGain by (the geometric mean of swatch over face over
 *  the tones, split so the two trims keep their product: the tone ramp carries the common part). */
export function sexTrim(rows) {
  const gm = (a) => Math.exp(a.reduce((x, v) => x + Math.log(v), 0) / a.length);
  const m = gm(rows.map((r) => r.sw / r.male));
  const f = gm(rows.map((r) => r.sw / r.female));
  const k = Math.sqrt(m * f);
  return { m: m / k, f: f / k };
}

/** The P2-782 skin basis (P2-793): the ramp is measured albedo, so a tone is no longer judged against its photo
 *  swatch (light times albedo times exposure); what is judged is that one tone draws the same on both sexes: per tone
 *  the male and the female lit cheek (linear luma) within `tol` of their mean. `rows` [{i, male, female}]; answers
 *  {rows: [{i, gapPct}], worstPct, pass}. */
export function pairCheck(rows, tol = TOLERANCE) {
  const out = rows.map((r) => {
    const mean = (r.male + r.female) / 2;
    const gap = mean > 0 ? Math.abs(r.male - r.female) / mean : 1;
    return { i: r.i, gapPct: Math.round(gap * 1000) / 10 };
  });
  const worstPct = out.reduce((w, r) => Math.max(w, r.gapPct), 0);
  return { rows: out, worstPct, pass: out.length > 0 && worstPct <= tol * 100 };
}

/** The sRGB luma (0..1) of a linear colour: what the shot shows (the readability floor, 0.15 at dusk and night). */
export const srgbLuma = (c) => luma(c.map(toSrgb));

export function calibrate(al, sw, got) {
  const kl = luma(sw) / Math.max(luma(got), 1e-5);
  const out = al.map((a, k) => a * Math.min(kl * 1.25, Math.max(kl * 0.8, sw[k] / Math.max(got[k], 1e-5))));
  // skin's albedo never runs bluer than green (a purple face under a neutral or night light)
  out[2] = Math.min(out[2], out[1] * 0.92);
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help')) return console.log(USAGE);
  const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
  const shots = path.resolve(ROOT, opt('--shots', 'harness/reports/shots'));
  const dusk = opt('--dusk', null);
  const tones = JSON.parse(fs.readFileSync(path.join(ROOT, TONES), 'utf8'));
  // P2-706: --tag street reads the skin_tones_street run (its SKIN STREET TONES line, shots skin_street_tone_<i>)
  const tag = opt('--tag', '');
  const cheeks = tag ? cheeksOf(path.resolve(ROOT, opt('--report', 'harness/reports/latest.json')), `SKIN ${tag.toUpperCase()} TONES `) : cheeksOf(path.resolve(ROOT, opt('--report', 'harness/reports/latest.json')));
  if (!cheeks) throw new Error(`no SKIN ${tag.toUpperCase()} TONES line in the report (run verify --only skin_tones_${tag})`);
  const looks = JSON.parse(fs.readFileSync(path.join(ROOT, LOOKS), 'utf8'));
  const rows = [];
  let worst = 0;
  let worstFace = 0;
  for (const c of cheeks) {
    const t = tones.tones[c.i];
    const img = sharp(path.join(shots, `skin_${tag ? `${tag}_` : ''}tone_${c.i}.png`));
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    // each face's lit cheek (the photo's cheek is a lit one)
    const got = c.cheeks.map((pts) => litCheek(data, info.width, info.height, info.channels, pts));
    const sw = hexLin(t.hex);
    const ls = got.map(luma);
    const off = ls.map((l) => (l - luma(sw)) / luma(sw));
    const meanOff = (ls[0] + ls[1]) / 2 / luma(sw) - 1;
    worst = Math.max(worst, Math.abs(meanOff));
    worstFace = Math.max(worstFace, ...off.map(Math.abs));
    const rg = (c) => Math.round((toSrgb(c[0]) / Math.max(toSrgb(c[1]), 1e-5)) * 100) / 100;
    rows.push({ i: c.i, id: t.id, swatch: t.hex, swatchLuma: +luma(sw).toFixed(4), male: +ls[0].toFixed(4), female: +ls[1].toFixed(4), offPct: off.map((o) => Math.round(o * 1000) / 10), meanPct: Math.round(meanOff * 1000) / 10, rg: [rg(sw), rg(got[0]), rg(got[1])], got, albedo: looks.skinTones[c.i] });
  }
  console.log('SKIN tone | swatch | swatch luma | male cheek | female cheek | off % (male, female) | off % of the two faces\' mean | R/G swatch, male, female | albedo');
  for (const r of rows) console.log(`SKIN ${r.id} | ${r.swatch} | ${r.swatchLuma} | ${r.male} | ${r.female} | ${r.offPct.join(', ')} | ${r.meanPct} | ${r.rg.join(', ')} | ${r.albedo}`);
  // one albedo serves every body: the two faces' mean is held to the swatch; each face's own offset is printed too (the
  // male head of idle_a hangs a little forward, so his cheek takes less sun than hers)
  // P2-793: the swatch offsets are the retired basis (P2-782: the ramp is measured albedo, not a fit onto the photo
  // cheeks), printed for reference and never judged; the judged line is the pair (male against female, same tone)
  console.log(`SKIN swatch offsets (retired basis, P2-782, info only): worst ${Math.round(worst * 1000) / 10}% of the two faces' mean, worst single face ${Math.round(worstFace * 1000) / 10}%`);
  const pc = pairCheck(rows);
  console.log(`SKIN PAIR (P2-782 basis${tag ? `, ${tag} pose` : ''}) male against female lit cheek per tone: ${pc.rows.map((r) => `t${r.i} ${r.gapPct}%`).join(', ')}; worst ${pc.worstPct}% (within ${TOLERANCE * 100}: ${pc.pass ? 'pass' : 'FAIL'})`);
  if (!pc.pass) process.exitCode = 1;
  // P2-782: the ramp is measured skin albedo (tones.json albedo rows); fitting it onto the photo cheeks drew the deep
  // half near black (owner note mmx5o5jp1), so --calibrate runs only with --force-photo-fit
  if (args.includes('--calibrate') && !args.includes('--force-photo-fit')) {
    console.log('SKIN --calibrate is retired (P2-782): looks.json skinTones is the albedo of tones.json, not a fit onto photo cheeks; pass --force-photo-fit to run the old fit');
  } else if (args.includes('--calibrate')) {
    // the per sex trims first (each face onto the swatch), then the ramp on the two faces' mean as the trims will draw it
    const tr = sexTrim(rows.map((r) => ({ sw: r.swatchLuma, male: r.male, female: r.female })));
    const gain = looks.skinSexGain || { m: 1, f: 1 };
    looks.skinSexGain = { m: Math.round(gain.m * tr.m * 1000) / 1000, f: Math.round(gain.f * tr.f * 1000) / 1000 };
    looks.skinTones = rows.map((r) => {
      return linHex(calibrate(hexLin(r.albedo), hexLin(r.swatch), [0, 1, 2].map((k) => (r.got[0][k] * tr.m + r.got[1][k] * tr.f) / 2)));
    });
    const text = fs.readFileSync(path.join(ROOT, LOOKS), 'utf8')
      .replace(/"skinTones": \[[^\]]*\]/, `"skinTones": ${JSON.stringify(looks.skinTones)}`)
      .replace(/"skinSexGain": \{[^}]*\}/, `"skinSexGain": {"m": ${looks.skinSexGain.m}, "f": ${looks.skinSexGain.f}}`);
    fs.writeFileSync(path.join(ROOT, LOOKS), text);
    console.log(`SKIN calibrated skinSexGain ${JSON.stringify(looks.skinSexGain)} skinTones ${JSON.stringify(looks.skinTones)}`);
  }
  // the dusk read (P2-738 criterion 2): each face's lit cheek in the skin_tones_dusk shots, sRGB luma 0.15 or more
  const duskCheeks = cheeksOf(path.resolve(ROOT, opt('--report', 'harness/reports/latest.json')), 'SKIN DUSK TONES ');
  if (duskCheeks) {
    const ddir = dusk ? path.resolve(ROOT, dusk) : shots;
    let low = 1;
    const parts = [];
    for (const c of duskCheeks) {
      const f = path.join(ddir, `skin_dusk_tone_${c.i}.png`);
      if (!fs.existsSync(f)) continue;
      const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
      const ls = c.cheeks.map((pts) => srgbLuma(litCheek(data, info.width, info.height, info.channels, pts)));
      low = Math.min(low, ...ls);
      parts.push(`t${c.i} ${ls.map((l) => l.toFixed(3)).join('/')}`);
    }
    console.log(`SKIN DUSK lit cheek sRGB luma (male/female): ${parts.join(', ')}; lowest ${low.toFixed(3)} (0.15 or more: ${low >= 0.15 ? 'pass' : 'FAIL'})`);
  }
  // the sheet: per tone a row of the photo's cheek crop, the swatch, the day pair, the dusk pair
  const W = 300;
  const tiles = [];
  for (const r of rows) {
    const t = tones.tones[r.i];
    const ph = path.join(ROOT, 'harness/design/reference/skin', t.photo);
    const crop = await sharp(ph).extract({ left: Math.max(0, t.at[0] - 120), top: Math.max(0, t.at[1] - 120), width: 240, height: 240 }).resize(W, W).toBuffer();
    const sw = await sharp({ create: { width: W, height: W, channels: 3, background: r.swatch } }).png().toBuffer();
    const faces = async (dir, pre) => {
      const f = path.join(dir, `${pre}_tone_${r.i}.png`);
      if (!fs.existsSync(f)) return sharp({ create: { width: 2 * W, height: W, channels: 3, background: '#222' } }).png().toBuffer();
      return sharp(f).extract({ left: 300, top: 120, width: 1000, height: 500 }).resize(2 * W, W).toBuffer();
    };
    const row = [crop, sw, await faces(shots, tag ? `skin_${tag}` : 'skin')];
    if (dusk) row.push(await faces(path.resolve(ROOT, dusk), 'skin_dusk'));
    tiles.push(row);
  }
  const cols = dusk ? 6 : 4;
  const comp = [];
  tiles.forEach((row, y) => {
    let x = 0;
    for (const b of row) {
      comp.push({ input: b, left: x, top: y * W });
      x += b === row[0] || b === row[1] ? W : 2 * W;
    }
  });
  fs.mkdirSync(path.dirname(path.join(ROOT, OUT)), { recursive: true });
  const out = tag ? OUT.replace('.jpg', `_${tag}.jpg`) : OUT;
  await sharp({ create: { width: cols * W, height: rows.length * W, channels: 3, background: '#111' } }).composite(comp).jpeg({ quality: 86 }).toFile(path.join(ROOT, out));
  console.log(`SKIN sheet ${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
