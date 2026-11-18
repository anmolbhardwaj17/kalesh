// Before and after sheets of the zoning sites (P2-121): the shots of the scenario zoning_lutyens (harness/verify/scripts/
// zoning_sites.js) kept under harness/reports/map/zoning/before/ and after/, side by side per site.
//   node tools/bake/areas/zonesheet.mjs            writes p2121_houses_15m.jpg, p2121_houses_60m.jpg and
//                                                   p2121_streets.jpg into harness/reports/map/zoning/
// The dashboard page /zoning shows them. The dated photos beside the game are on the reality sheets of the houses
// (node harness/bin/reality.mjs sheet lm_<house>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIR = path.join(ROOT, 'harness', 'reports', 'map', 'zoning');
const W = 640, H = 360, L = 24;
const label = (t, w) => Buffer.from(`<svg width="${w}" height="${L}"><rect width="100%" height="100%" fill="#111"/><text x="8" y="17" fill="#eee" font-family="Helvetica" font-size="14">${t.replace(/&/g, '&amp;')}</text></svg>`);
const nice = (s) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

async function sheet(name, title, rows) {
  const comps = [{ input: label(title, W * 2), left: 0, top: 0 }];
  let y = L;
  for (const r of rows) {
    for (const [k, [folder, side]] of [['before', 'Before: the rule grid from OSM tags'], ['after', 'After: the district zone map']].entries()) {
      const f = path.join(DIR, folder, r.file);
      comps.push({ input: label(`${r.label}. ${side}`, W), left: k * W, top: y });
      if (fs.existsSync(f)) comps.push({ input: await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer(), left: k * W, top: y + L });
    }
    y += H + L;
  }
  const out = path.join(DIR, name);
  await sharp({ create: { width: W * 2, height: y, channels: 3, background: '#000' } }).composite(comps).jpeg({ quality: 84 }).toFile(out);
  console.log(`sheet: ${path.relative(ROOT, out)} (${rows.length} sites)`);
}

const after = fs.existsSync(path.join(DIR, 'after')) ? fs.readdirSync(path.join(DIR, 'after')).filter((f) => /^p2121_.*\.png$/.test(f)).sort() : [];
const sites = (suffix) => after.filter((f) => f.endsWith(`_${suffix}.png`)).map((f) => ({ file: f, label: nice(f.replace(/^p2121_/, '').replace(`_${suffix}.png`, '')) + (suffix === 'street' ? ', down the street' : `, ${suffix} m in front`) }));
if (!after.length) { console.log('no shots under harness/reports/map/zoning/after: run node harness/bin/verify.mjs --only zoning_lutyens --no-build --no-checks and copy harness/reports/shots/p2121_*.png there'); process.exit(1); }
await sheet('p2121_houses_15m.jpg', 'Zoning round India Gate: the five princely houses from 15 m, at player height', sites('15'));
await sheet('p2121_houses_60m.jpg', 'Zoning round India Gate: the five princely houses from 60 m, at player height', sites('60'));
await sheet('p2121_streets.jpg', 'Zoning along the Lutyens edge: four streets, at player height', sites('street'));
