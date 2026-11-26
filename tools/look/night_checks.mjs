#!/usr/bin/env node
// P2-430 and P2-441: the night light numbers of the golden corridor and the Red Fort, read off the shots that
// harness/verify/scripts/p2430_night_checks.js takes (its NIGHT log line through shoot.mjs). Display luma: Rec. 709 of
// the sRGB pixel (0 to 1), a 5 by 5 pixel patch a sample; the linear ratio beside it where a ratio is asked.
// Per view: the single-arm poles in frame (fort side, median and forecourt; the market side's apart), the zone's heads
// within 1 m of a crown, the crowns' brightest pixels (green-dominant pixels: max and 99.5th percentile luma), each
// mast's pool (the road within 5 m of its foot) against mid-span to the next lamp, the forecourt's mean, the fort wall
// (columns of wall pixels over the forecourt: the base quarter over the top quarter, and the stone's mean HSV
// saturation), the washed faces in frame with their nearest fitting, the glare at each fitting in frame and the spill
// at the fittings' feet against 10 m out.
// Use: node tools/look/night_checks.mjs <shoot output> [--shots harness/reports/shots] [--json]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { luma, patch, mean, r3, crownLuma, wallGradient } from './night_lib.mjs';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0] === '--help') {
  console.log('usage: node tools/look/night_checks.mjs <shoot output with the NIGHT line> [--shots <dir>] [--json]');
  process.exit(argv[0] ? 0 : 2);
}
const at = argv.indexOf('--shots');
const dir = at >= 0 ? argv[at + 1] : 'harness/reports/shots';
const asJson = argv.includes('--json');
const text = fs.readFileSync(argv[0], 'utf8');
const line = text.split('\n').find((l) => /\bNIGHT \{/.test(l));
if (!line) {
  console.error('no NIGHT line in the output (did the script run?)');
  process.exit(1);
}
const data = JSON.parse(line.slice(line.indexOf('NIGHT ') + 6));
const out = { light: data.light, views: {} };
for (const [name, v] of Object.entries(data.views)) {
  const file = path.join(dir, `${v.shot}.png`);
  const { data: img, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const row = { shot: file };
  // the frame's mean display luma (the readability floor of a night shot, 0.15)
  let fsum = 0;
  let blown = 0;
  for (let i = 0; i < w * h; i++) {
    const l = luma(img[i * 3], img[i * 3 + 1], img[i * 3 + 2]);
    fsum += l;
    if (l > 0.95) blown++;
  }
  row.frameLuma = r3(fsum / (w * h));
  // (P2-441 round 2) the share of the frame blown out (display luma over 0.95): a lit slab, not a pool
  row.blownPct = r3((100 * blown) / (w * h));
  // the fort side, the median and the forecourt edge: east of the market side's kerb (km x 0.690) and not a market
  // side pole (its arm reaching east); poles further west stand on other streets
  const counted = v.singles.filter((s) => !s.market && s.km[0] >= 0.69);
  row.singleArmPoles = counted.length;
  row.singleArmAt = counted.map((s) => s.km);
  row.marketSidePoles = v.singles.length - counted.length;
  if (v.midTally) row.midTally = v.midTally;
  row.mastsInFrame = v.mastsInFrame.length;
  row.headsInCrowns = v.crowns.within1m.length;
  row.crowns = crownLuma(img, w, h);
  if (v.pools) {
    row.pools = v.pools.map((p) => {
      const pl = p.pool.map((q) => patch(img, w, h, q[0], q[1]));
      const ml = p.mid.map((q) => patch(img, w, h, q[0], q[1]));
      const pool = mean(pl.map((q) => q[0]));
      const mid = mean(ml.map((q) => q[0]));
      const poolLin = mean(pl.map((q) => q[1]));
      const midLin = mean(ml.map((q) => q[1]));
      return { km: p.km, samples: pl.length, poolLuma: r3(pool), midLuma: r3(mid), ratio: r3(pool / mid), linearRatio: r3(poolLin / midLin), nextM: p.nextM };
    });
  }
  if (v.forecourt) {
    const fl = v.forecourt.map((q) => patch(img, w, h, q[0], q[1])[0]);
    row.forecourt = { samples: fl.length, meanLuma: r3(mean(fl)) };
  }
  if (name.startsWith('pd01_to_lahori') || name.startsWith('fn_gate_plaza')) {
    // the whole front, and its parts: the city wall either side and the gate with its barbican in the middle (the
    // columns of the fixed view at 1280 px)
    const rows = name.startsWith('pd01_to_lahori') ? [240, 400] : [180, 480];
    const k = w / 1280;
    const parts = name.startsWith('pd01_to_lahori') ? { wallLeft: [0, 550], gate: [555, 895], wallRight: [900, 1280] } : { wallLeft: [0, 190], barbican: [190, 1140], wallRight: [1140, 1280] };
    row.wall = wallGradient(img, w, h, rows);
    row.wall.parts = {};
    for (const [pn, c] of Object.entries(parts)) {
      const g = wallGradient(img, w, h, rows, [Math.round(c[0] * k), Math.round(c[1] * k)]);
      row.wall.parts[pn] = { columns: g.columns, baseOverTop: r3(g.baseOverTop), saturation: r3(g.saturation) };
    }
    for (const kk of ['baseOverTop', 'saturation']) row.wall[kk] = r3(row.wall[kk]);
  }
  row.faces = v.faces.map((f) => ({ id: f.id, a: f.a.map(Math.round), b: f.b.map(Math.round), nearestFittingM: f.nearestFittingM }));
  row.facesOver20m = row.faces.filter((f) => !(f.nearestFittingM <= 20)).length;
  row.glare = v.fittings
    .filter((f) => f.px[2] <= 25)
    .map((f) => ({ id: f.id, dM: f.px[2], px: f.px.slice(0, 2), luma: r3(patch(img, w, h, f.px[0], f.px[1], 1)[0]), ring: r3(mean([[-8, 0], [8, 0], [0, -8], [0, 8]].map(([dx, dy]) => patch(img, w, h, f.px[0] + dx, f.px[1] + dy, 1)[0]))) }));
  row.spill = v.spill.map((s) => {
    const a = mean(s.foot.map((q) => patch(img, w, h, q[0], q[1])[0]));
    const b = mean(s.out10.map((q) => patch(img, w, h, q[0], q[1])[0]));
    return { id: s.id, at: s.at.map(Math.round), footLuma: r3(a), out10Luma: r3(b), ratio: r3(a / b), cornered: !!s.cornered };
  });
  out.views[name] = row;
}
if (asJson) {
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
for (const [name, r] of Object.entries(out.views)) {
  console.log(`${name}_${out.light} (${r.shot}): frame mean luma ${r.frameLuma}, blown (luma over 0.95) ${r.blownPct} percent`);
  console.log(`  single-arm poles in frame (fort side, median, forecourt): ${r.singleArmPoles}${r.singleArmAt.length ? ' at ' + JSON.stringify(r.singleArmAt) : ''}; market side ${r.marketSidePoles}; masts in frame ${r.mastsInFrame}`);
  console.log(`  zone lamp heads within 1 m of a crown: ${r.headsInCrowns}; crown pixels ${r.crowns.pixels}, max luma ${r3(r.crowns.max)}, p99.5 ${r3(r.crowns.p995)}`);
  for (const p of r.pools || []) console.log(`  pool mast ${JSON.stringify(p.km)}: road within 5 m luma ${p.poolLuma} (${p.samples} samples), mid-span ${p.midLuma} (next lamp ${p.nextM} m), ratio ${p.ratio} (linear ${p.linearRatio})`);
  if (r.forecourt) console.log(`  forecourt mean luma ${r.forecourt.meanLuma} (${r.forecourt.samples} samples)`);
  if (r.wall) console.log(`  fort wall: base over top ${r.wall.baseOverTop} (${r.wall.columns} columns), stone saturation ${r.wall.saturation}; ${Object.entries(r.wall.parts).map(([k, g]) => `${k} ${g.baseOverTop} sat ${g.saturation} (${g.columns})`).join(', ')}`);
  if (r.faces.length) console.log(`  washed faces in frame ${r.faces.length}, with no fitting within 20 m ${r.facesOver20m}; nearest fitting m: ${r.faces.map((f) => f.nearestFittingM).join(', ')}`);
  for (const g of r.glare) console.log(`  glare ${g.id} at ${g.dM} m px ${g.px}: lens luma ${g.luma}, 8 px out ${g.ring}`);
  for (const s of r.spill) console.log(`  spill ${s.id} ${JSON.stringify(s.at)}: foot luma ${s.footLuma}, 10 m out ${s.out10Luma}, ratio ${s.ratio}${s.cornered ? ' (an inner corner: 10 m out is at the foot of the next lit face, not judged)' : ''}`);
}
