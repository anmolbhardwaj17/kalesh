#!/usr/bin/env node
// P2-725: the player's car under flyover deck lamps (owner 2026-11-28: the Sultan read washed-out beige, its rear near
// white). Reads the CARLUMA line harness/verify/scripts/p2725_flyover_lamps.js prints through shoot.mjs and, per view,
// the relative luminance (linearised sRGB, 9 by 9 px) of the shot at the car's boot and roof points. Passes when every
// deck view's boot is no brighter than the brightest ground view's boot (criterion 5: a lit ground road).
// Use: node tools/look/car_luma.mjs <shoot output> [--shots harness/reports/shots]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0] === '--help') {
  console.log('usage: node tools/look/car_luma.mjs <shoot output with the CARLUMA line> [--shots <dir>] [--tunnel]');
  process.exit(argv[0] ? 0 : 2);
}
const shotsAt = argv.indexOf('--shots');
const dir = shotsAt >= 0 ? argv[shotsAt + 1] : 'harness/reports/shots';
const line = fs.readFileSync(argv[0], 'utf8').split('\n').find((l) => /\bCARLUMA \{/.test(l));
if (!line) {
  console.error('no CARLUMA line in the output (did the script run?)');
  process.exit(1);
}
const data = JSON.parse(line.slice(line.indexOf('CARLUMA ') + 8));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function patch(img, w, h, ch, at, r = 4) {
  if (!at) return NaN;
  let sum = 0;
  let n = 0;
  for (let j = at[1] - r; j <= at[1] + r; j++)
    for (let i = at[0] - r; i <= at[0] + r; i++) {
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const o = (j * w + i) * ch;
      sum += 0.2126 * lin(img[o] / 255) + 0.7152 * lin(img[o + 1] / 255) + 0.0722 * lin(img[o + 2] / 255);
      n++;
    }
  return n ? sum / n : NaN;
}
// P2-732 (--tunnel, harness/verify/scripts/p2732_tunnel_car_light.js): the car under a tunnel roof by day and by night
// takes the strips' light only, so its roof reads the same at both hours: passes when the day and night roof luminance
// differ by under 20 percent of the brighter. Prints each view's roof and boot luminance and its warmth (R / B).
if (argv.includes('--tunnel')) {
  const rows = {};
  for (const [name, v] of Object.entries(data.views)) {
    const file = path.join(dir, `${v.shot}.png`);
    const { data: img, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    const r = patch(img, info.width, info.height, info.channels, v.roof);
    const b = patch(img, info.width, info.height, info.channels, v.boot);
    let rs = 0;
    let bs = 0;
    for (let j = v.roof[1] - 4; j <= v.roof[1] + 4; j++)
      for (let i = v.roof[0] - 4; i <= v.roof[0] + 4; i++) {
        const o = (j * info.width + i) * info.channels;
        rs += img[o];
        bs += img[o + 2];
      }
    rows[name] = r;
    console.log(`${name}: roof px ${v.roof} L ${r.toFixed(4)} warmth ${(rs / Math.max(bs, 1)).toFixed(2)}; boot px ${v.boot} L ${b.toFixed(4)}`);
  }
  const ls = Object.values(rows);
  const spread = (Math.max(...ls) - Math.min(...ls)) / Math.max(...ls, 1e-6);
  const ok = ls.length >= 2 && spread < 0.2;
  console.log(`roof spread over the hours ${(spread * 100).toFixed(1)} %: ${ok ? 'PASS' : 'FAIL'} (want under 20 %)`);
  process.exit(ok ? 0 : 1);
}
let ground = -Infinity;
let deck = -Infinity;
for (const [name, v] of Object.entries(data.views)) {
  const file = path.join(dir, `${v.shot}.png`);
  const { data: img, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const b = patch(img, info.width, info.height, info.channels, v.boot);
  const r = patch(img, info.width, info.height, info.channels, v.roof);
  if (v.deck) deck = Math.max(deck, b);
  else ground = Math.max(ground, b);
  console.log(`${name}${v.deck ? ' (deck)' : ' (ground)'}: boot px ${v.boot} L ${b.toFixed(4)}; roof px ${v.roof} L ${r.toFixed(4)}`);
}
const ok = Number.isFinite(deck) && Number.isFinite(ground) && deck <= ground;
console.log(`deck boot max ${deck.toFixed(4)}, ground boot max ${ground.toFixed(4)}: ${ok ? 'PASS' : 'FAIL'} (want deck no higher)`);
process.exit(ok ? 0 : 1);
