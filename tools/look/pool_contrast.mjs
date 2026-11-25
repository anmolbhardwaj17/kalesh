#!/usr/bin/env node
// P2-164: the lamp pool contrast of a night shot (criterion 1b of the golden street's lights): reads the POOLS log line
// that harness/verify/scripts/golden_pd01_pools.js prints through shoot.mjs, and per view and pool pair the luminance of
// the shot at the pool centre and at the asphalt midway between two neighbouring pools (a 9 by 9 pixel patch each,
// relative luminance of the linearised sRGB). Prints centre, midway and their ratio; the check wants 2 or more.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_pools.js > /tmp/p.txt
//      node tools/look/pool_contrast.mjs /tmp/p.txt [--shots harness/reports/shots]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0] === '--help') {
  console.log('usage: node tools/look/pool_contrast.mjs <shoot output with the POOLS line> [--shots <dir>]');
  process.exit(argv[0] ? 0 : 2);
}
const shotsAt = argv.indexOf('--shots');
const dir = shotsAt >= 0 ? argv[shotsAt + 1] : 'harness/reports/shots';
const text = fs.readFileSync(argv[0], 'utf8');
const line = text.split('\n').find((l) => /\bPOOLS \{/.test(l));
if (!line) {
  console.error('no POOLS line in the output (did the script run?)');
  process.exit(1);
}
const data = JSON.parse(line.slice(line.indexOf('POOLS ') + 6));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

async function patch(img, w, h, ch, x, y, r = 4) {
  let sum = 0;
  let n = 0;
  for (let j = y - r; j <= y + r; j++)
    for (let i = x - r; i <= x + r; i++) {
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const o = (j * w + i) * ch;
      sum += 0.2126 * lin(img[o] / 255) + 0.7152 * lin(img[o + 1] / 255) + 0.0722 * lin(img[o + 2] / 255);
      n++;
    }
  return n ? sum / n : 0;
}

let worst = Infinity;
for (const [name, v] of Object.entries(data.views)) {
  const file = path.join(dir, `${v.shot}.png`);
  const { data: img, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  console.log(`${name} (${file}): ${v.pools} pools within 120 m (${v.lit} with a real light; rig lights ${v.stats ? v.stats.lit : '?'}), ${v.pairs.length} pairs in view`);
  for (const p of v.pairs) {
    const c = await patch(img, info.width, info.height, info.channels, p.pool[0], p.pool[1]);
    const m = await patch(img, info.width, info.height, info.channels, p.mid[0], p.mid[1]);
    const ratio = m > 0 ? c / m : Infinity;
    worst = Math.min(worst, ratio);
    console.log(`  pool at px ${p.pool[0]},${p.pool[1]} (${p.pool[2]} m${p.fixed ? ', blueprint lamp' : ''}${p.lit ? ', lit' : ', decal only'}) L ${c.toFixed(4)}; midway px ${p.mid[0]},${p.mid[1]} (${p.mid[2]} m, lamps ${p.apartM} m apart) L ${m.toFixed(4)}; ratio ${ratio.toFixed(2)}`);
  }
}
console.log(worst === Infinity ? 'no pairs measured' : `worst ratio ${worst.toFixed(2)} (want 2 or more)`);
