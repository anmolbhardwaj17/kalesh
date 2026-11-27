#!/usr/bin/env node
// P2-547: the ring profile of the Red Fort's flood pools from straight-down night shots. Reads the P2547 log line that
// harness/verify/scripts/p2547_fort_pools.js prints through shoot.mjs (its "down" views and the "fittings" near them:
// [id, x, y, z, kind, pool x, pool z, pool radius]) and, per pool in a down view, the mean luma (Rec. 709 weights on
// the shot's sRGB values, 0..1) of 10 cm rings round the pool's middle from 0.3 m to 1 m past its radius, the pixels
// within 0.6 m of the fitting itself (its plinth and lens) left out. Prints each pool's rings and its largest step
// between neighbouring rings; the check (P2-547 criterion 1) wants every step 0.08 or less. A pool whose middle is no
// brighter than past its edge is not seen from above (under a roof) and left out.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --size 1600x900 \
//        --script harness/verify/scripts/p2547_fort_pools.js --params '{"views":[],"down":[...],"fittings":[x,z,r]}' > out.txt
//      node tools/look/pool_rings.mjs out.txt [--shots harness/reports/shots] [--max 0.08] [--radius 6]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RING_M = 0.1;
const SKIP_FIT_M = 0.6;

/** The mean luma of each RING_M ring round (cx, cy) px out to `outM` m from `fromM`, at `k` px a metre; pixels within
 * `skip` px of (fx, fy) are left out. `px` is RGB(A) bytes, `ch` channels. Returns [{r, luma, n}]. */
export function rings(px, w, h, ch, cx, cy, k, fromM, outM, fx = -1e9, fy = -1e9, skip = 0) {
  const n = Math.ceil((outM - fromM) / RING_M);
  const sum = new Array(n).fill(0);
  const cnt = new Array(n).fill(0);
  const rpx = outM * k;
  for (let y = Math.max(0, Math.floor(cy - rpx)); y <= Math.min(h - 1, Math.ceil(cy + rpx)); y++) {
    for (let x = Math.max(0, Math.floor(cx - rpx)); x <= Math.min(w - 1, Math.ceil(cx + rpx)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / k;
      if (d < fromM || d >= outM) continue;
      if (Math.hypot(x + 0.5 - fx, y + 0.5 - fy) < skip) continue;
      const i = Math.floor((d - fromM) / RING_M);
      const o = (y * w + x) * ch;
      sum[i] += (0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]) / 255;
      cnt[i]++;
    }
  }
  return sum.map((s, i) => ({ r: +(fromM + i * RING_M).toFixed(2), luma: cnt[i] ? s / cnt[i] : NaN, n: cnt[i] }));
}

/** The largest step in luma between neighbouring rings that both have pixels: {step, at}. */
export function maxStep(list) {
  let best = { step: 0, at: null };
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    if (!a.n || !b.n) continue;
    const s = Math.abs(b.luma - a.luma);
    if (s > best.step) best = { step: s, at: b.r };
  }
  return best;
}

async function main() {
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help') {
    console.log('usage: node tools/look/pool_rings.mjs <shoot output with the P2547 line> [--shots <dir>] [--max 0.08]');
    process.exit(argv[0] ? 0 : 2);
  }
  const opt = (name, def) => (argv.indexOf(name) >= 0 ? argv[argv.indexOf(name) + 1] : def);
  const dir = opt('--shots', 'harness/reports/shots');
  const limit = Number(opt('--max', '0.08'));
  const line = fs.readFileSync(argv[0], 'utf8').split('\n').find((l) => /\bP2547 \{/.test(l));
  if (!line) {
    console.error('no P2547 line in the output (did the script run with "down" views and "fittings"?)');
    process.exit(1);
  }
  const data = JSON.parse(line.slice(line.indexOf('P2547 ') + 6));
  // (a probe from before P2-547 lists no pool: the pool round the fitting itself, --radius m)
  const fallR = Number(opt('--radius', '6'));
  const fits = (data.fittings || []).map((f) => (f.length > 5 ? f : [...f, f[1], f[3], fallR])).filter((f) => f[7] > 0);
  let worst = 0;
  let pools = 0;
  for (const [name, v] of Object.entries(data.views)) {
    if (!v.h) continue;
    const file = path.join(dir, `p2547_${name}_${data.light}.png`);
    const { data: px, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    const [camx, camy, camz] = v.camera.pos;
    // straight down, the image's up north (-Z): px a metre at the ground under the camera
    const k = info.height / 2 / ((camy - v.ground) * Math.tan(((v.fov / 2) * Math.PI) / 180));
    const to = (x, z) => [info.width / 2 + (x - camx) * k, info.height / 2 + (z - camz) * k];
    for (const f of fits) {
      const [cx, cy] = to(f[5], f[6]);
      const R = f[7];
      if (cx - (R + 1) * k < 0 || cy - (R + 1) * k < 0 || cx + (R + 1) * k > info.width || cy + (R + 1) * k > info.height) continue;
      const [fx, fy] = to(f[1], f[3]);
      const list = rings(px, info.width, info.height, info.channels, cx, cy, k, 0.3, R + 1.0, fx, fy, SKIP_FIT_M * k);
      const st = maxStep(list);
      // a pool not seen from above (under a roof or an arcade): its middle no brighter than past its edge
      const edge = list[list.length - 1].luma;
      if (!(list[3].luma - edge > 0.05)) {
        console.log(`${name} pool at ${f[5]}, ${f[6]}: not seen (middle ${list[3].luma.toFixed(3)}, past the edge ${edge.toFixed(3)})`);
        continue;
      }
      worst = Math.max(worst, st.step);
      pools++;
      console.log(`${name} pool at ${f[5]}, ${f[6]} (radius ${R} m, ${k.toFixed(0)} px/m): rings ${list.map((r) => r.luma.toFixed(3)).join(' ')}`);
      console.log(`  largest step ${st.step.toFixed(3)} at ${st.at} m; middle ${list[3].luma.toFixed(3)}, at the radius ${list[Math.round((R - 0.3) / RING_M)]?.luma.toFixed(3)}`);
    }
  }
  console.log(`POOL_RINGS pools ${pools}, worst step ${worst.toFixed(3)} (limit ${limit}): ${pools && worst <= limit ? 'ok' : 'FAIL'}`);
  process.exit(pools && worst <= limit ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
