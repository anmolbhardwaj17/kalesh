#!/usr/bin/env node
// P2-652: the colour of each road stud glint at night, read off the shots that
// harness/verify/scripts/p2652_glint_colour.js takes (its GLINTS log line through shoot.mjs). Per glint (its screen
// pixel from the game): the mean of the 3 by 3 pixels at its centre (the core as the eye sees it, sRGB 0..1) and the
// ring 7 to 10 px out (the road under it, median per channel). A glint counts as visible when its core differs from
// the ring by 0.12 or more (RGB distance). Its hue (degrees) and saturation (HSV) are read at the centre pixel. Bands: red under
// 15 or over 340 degrees, amber 15 to 55, white a saturation under 0.3. The owner's bar (2026-11-28): on Janpath and
// NSM every visible glint red or amber with a saturation of 0.6 or more; white only on fast-road lane lines.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0] === '--help') {
  console.log('usage: node tools/look/glint_colour.mjs <shoot output with the GLINTS line> [--shots <dir>] [--json] [--list]');
  process.exit(argv[0] ? 0 : 2);
}
const at = argv.indexOf('--shots');
const dir = at >= 0 ? argv[at + 1] : 'harness/reports/shots';
const text = fs.readFileSync(argv[0], 'utf8');
const line = text.split('\n').find((l) => /\bGLINTS \{/.test(l));
if (!line) {
  console.error('no GLINTS line in the output (did the script run?)');
  process.exit(1);
}
const data = JSON.parse(line.slice(line.indexOf('GLINTS ') + 7));

/** HSV of an sRGB 0..1 triple: [hue degrees, saturation, value]. */
export function hsv(r, g, b) {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  const d = hi - lo;
  let h = 0;
  if (d > 1e-6) {
    if (hi === r) h = 60 * (((g - b) / d) % 6);
    else if (hi === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, hi > 0 ? d / hi : 0, hi];
}

/** The band of a hue and saturation: white, red, amber or other. */
export function band(h, s) {
  if (s < 0.3) return 'white';
  if (h < 15 || h > 340) return 'red';
  if (h <= 55) return 'amber';
  return 'other';
}

const report = [];
for (const sp of data.spots) {
  const file = path.join(dir, `${sp.shot}.png`);
  const { data: img, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const o = (y * info.width + x) * 3;
    return [img[o] / 255, img[o + 1] / 255, img[o + 2] / 255];
  };
  const rows = [];
  for (const g of sp.glints) {
    const cx = Math.round(g[0]);
    const cy = Math.round(g[1]);
    if (cx < 10 || cy < 10 || cx >= info.width - 10 || cy >= info.height - 10) continue;
    // the core: the mean of the 3 by 3 pixels at the centre (the quad's solid core is about 3 px across)
    const peak = [0, 0, 0];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const p = px(cx + dx, cy + dy);
        for (let k = 0; k < 3; k++) peak[k] += p[k] / 9;
      }
    const ring = [];
    for (let a = 0; a < 24; a++) {
      const rr = 7 + (a % 4);
      const t = (a / 24) * Math.PI * 2;
      ring.push(px(Math.round(cx + Math.cos(t) * rr), Math.round(cy + Math.sin(t) * rr)));
    }
    const med = [0, 1, 2].map((k) => ring.map((p) => p[k]).sort((a, b) => a - b)[ring.length >> 1]);
    // visible: the core differs from the road round it by 0.12 or more (RGB distance, sRGB 0..1)
    const lift = Math.hypot(peak[0] - med[0], peak[1] - med[1], peak[2] - med[2]);
    const [h, s, v] = hsv(...peak);
    const q = hsv(g[3], g[4], g[5]);
    rows.push({ x: cx, y: cy, m: g[2], lift: +lift.toFixed(3), visible: lift >= 0.12, hue: Math.round(h), sat: +s.toFixed(2), val: +v.toFixed(2), band: band(h, s), quad: { hue: Math.round(q[0]), sat: +q[1].toFixed(2), max: +q[2].toFixed(2), band: band(q[0], q[1]) } });
  }
  const vis = rows.filter((r) => r.visible);
  const by = { red: 0, amber: 0, white: 0, other: 0 };
  for (const r of vis) by[r.band]++;
  const lowSat = vis.filter((r) => r.band !== 'white' && r.sat < 0.6).length;
  const quadBy = { red: 0, amber: 0, white: 0, other: 0 };
  for (const r of rows) quadBy[r.quad.band]++;
  report.push({ id: sp.id, shot: sp.shot, studs: sp.studs, drawn: rows.length, visible: vis.length, bands: by, underSat06: lowSat, quadBands: quadBy, satMin: vis.length ? Math.min(...vis.filter((r) => r.band !== 'white').map((r) => r.sat)) : null, rows: argv.includes('--list') ? rows : undefined });
}
if (argv.includes('--json')) console.log(JSON.stringify(report, null, 1));
else
  for (const r of report) {
    console.log(`${r.id}: studs near ${JSON.stringify(r.studs)}, glints drawn ${r.drawn}, visible ${r.visible}: ${JSON.stringify(r.bands)}, coloured under saturation 0.6: ${r.underSat06}, least saturation ${r.satMin}; quad colours ${JSON.stringify(r.quadBands)}`);
    if (r.rows) for (const q of r.rows) console.log(`  (${q.x}, ${q.y}) ${q.m} m lift ${q.lift} hue ${q.hue} sat ${q.sat} val ${q.val} ${q.band}${q.visible ? '' : ' (not visible)'} | quad ${q.quad.band} hue ${q.quad.hue} sat ${q.quad.sat}`);
  }
