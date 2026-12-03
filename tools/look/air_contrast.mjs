#!/usr/bin/env node
// P2-833: the far city's contrast in an air view shot. Usage:
//   node tools/look/air_contrast.mjs --h 70 --pitch-target 11.5,80.2 [--fov 70] [--from 300] <shot.png> [more shots]
// --h the camera's height over the ground (m); --pitch-target th,d the look target's height (m) and horizontal
// distance (m), which give the pitch; --fov the vertical field of view (deg, the game camera's 70); --from the near
// edge of the band (m). Prints one line per shot: the band's rows, mean luma, RMS contrast and mean local contrast.
import { createRequire } from 'node:module';
import { bandRows, bandContrast, pitchOf } from './air_contrast_lib.mjs';

const sharp = createRequire(import.meta.url)('sharp');
const argv = process.argv.slice(2);
const opt = { h: 70, fov: 70, from: 300, target: null, files: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--h') opt.h = Number(argv[++i]);
  else if (a === '--fov') opt.fov = Number(argv[++i]);
  else if (a === '--from') opt.from = Number(argv[++i]);
  else if (a === '--pitch-target') opt.target = argv[++i].split(',').map(Number);
  else if (a === '--help') { console.log('usage: node tools/look/air_contrast.mjs --h 70 --pitch-target <th>,<d> [--fov 70] [--from 300] <shot.png> ...'); process.exit(0); }
  else opt.files.push(a);
}
if (!opt.target || !opt.files.length || !Number.isFinite(opt.h)) { console.error('air_contrast: --h, --pitch-target and a shot are needed (--help)'); process.exit(2); }
const pitch = pitchOf(opt.h, opt.target[0], opt.target[1]);
for (const f of opt.files) {
  const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true });
  const [y0, y1] = bandRows(info.height, opt.h, pitch, opt.fov, opt.from);
  const c = bandContrast(data, info.width, info.channels, y0, y1);
  console.log(`AIR ${f}: past ${opt.from} m rows ${y0}..${y1} of ${info.height}, mean luma ${c.mean.toFixed(3)}, rms contrast ${c.rms.toFixed(4)}, local contrast ${c.local.toFixed(4)}`);
}
