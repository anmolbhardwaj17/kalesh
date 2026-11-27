#!/usr/bin/env node
// P2-374: the dressing's lamp posts of a zone (harness/data/zone_views.json box_km) from the baked dress tiles
// (game/world/tiles/dress/<tx>_<tz>.json, 250 m tiles in world metres: world = tile * 250 + local), as
// [world x, world z, yaw rad]: the `lamps` param of harness/verify/scripts/zone_pools.js.
// Use: node tools/look/zone_lamps.mjs PD-02 [--kind cc_lamp_heritage] [--params]  (--params: the script's params JSON)
import fs from 'node:fs';

const argv = process.argv.slice(2);
const zone = argv[0];
if (!zone || zone === '--help') {
  console.log('usage: node tools/look/zone_lamps.mjs <zone> [--kind cc_lamp_heritage] [--params]');
  process.exit(zone ? 0 : 2);
}
const ki = argv.indexOf('--kind');
const kind = ki >= 0 ? argv[ki + 1] : 'cc_lamp_heritage';
const zones = JSON.parse(fs.readFileSync('harness/data/zone_views.json', 'utf8'));
const z = zones[zone] || (zones.zones && zones.zones[zone]);
if (!z) {
  console.error(`no zone ${zone} in harness/data/zone_views.json`);
  process.exit(1);
}
// km -> world metres (zone_views.js): x = km x * 1000 + 621.6, z = -(km y * 1000) + 467.2; a 60 m margin
const [x0, x1, y0, y1] = z.box_km;
const wx = [x0 * 1000 + 621.6 - 60, x1 * 1000 + 621.6 + 60];
const wz = [-(y1 * 1000) + 467.2 - 60, -(y0 * 1000) + 467.2 + 60];
const out = [];
for (let tx = Math.floor(wx[0] / 250); tx <= Math.floor(wx[1] / 250); tx++)
  for (let tz = Math.floor(wz[0] / 250); tz <= Math.floor(wz[1] / 250); tz++) {
    const f = `game/world/tiles/dress/${tx}_${tz}.json`;
    if (!fs.existsSync(f)) continue;
    for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).d || []) {
      if (e[0] !== kind) continue;
      const p = [Math.round((tx * 250 + e[1]) * 100) / 100, Math.round((tz * 250 + e[3]) * 100) / 100, Math.round(e[4] * 1000) / 1000];
      if (p[0] >= wx[0] && p[0] <= wx[1] && p[1] >= wz[0] && p[1] <= wz[1]) out.push(p);
    }
  }
if (argv.includes('--params')) console.log(JSON.stringify({ zone, lamps: out }));
else console.log(`${out.length} ${kind} posts in ${zone} (60 m margin)\n${JSON.stringify(out)}`);
