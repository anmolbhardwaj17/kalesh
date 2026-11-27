// P2-472: picks the walk-up spots of the frame planting shots (harness/data/fixtures/frame_planting_spots.json) from the
// frame planting (game/world/tiles_frame/veg/): per view of harness/data/fixtures/city_rough_views.json named on the
// command line, the hedge nearest the view with ten or more hedges within 15 m and a flowering shrub within 12 m (a
// planted median, verge or island bed), and a camera 8 m down its row, 1.7 m up, looking back along it.
// Run: node tools/vegetation/frame_spots.mjs [ids...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VEG = path.join(ROOT, 'game', 'world', 'tiles_frame', 'veg');
const idx = JSON.parse(fs.readFileSync(path.join(VEG, 'index.json'), 'utf8'));
const frame = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'world', 'tiles_frame', 'index.json'), 'utf8'));
const views = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'fixtures', 'city_rough_views.json'), 'utf8')).places;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['ix_dhaula_kuan', 'ix_nizamuddin', 'join_vikas_marg', 'ix_cyber_city'];
const HEDGE = idx.bushes.findIndex((b) => b.id === 'hedge');
const oy = Object.fromEntries(frame.tiles.map((t) => [t.id, t.origin[1]]));
const all = [];
for (const id of Object.keys(idx.tiles)) {
  const [tx, tz] = id.split('_').map(Number);
  for (const b of JSON.parse(fs.readFileSync(path.join(VEG, `${id}.json`), 'utf8')).b) all.push({ k: b[0], x: b[1] + tx * idx.size, y: b[2] + oy[id], z: b[3] + tz * idx.size });
}
const spots = [];
for (const vid of ids) {
  const v = views.find((p) => p.id === vid);
  const best = all.filter((b) => b.k === HEDGE && Math.hypot(b.x - v.x, b.z - v.z) < 900)
    .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))
    .find((h) => all.filter((o) => o.k === HEDGE && Math.hypot(o.x - h.x, o.z - h.z) < 15).length >= 10 && all.some((o) => idx.bushes[o.k].flower && Math.hypot(o.x - h.x, o.z - h.z) < 12));
  if (!best) { console.log(`${vid}: no planted spot within 900 m`); continue; }
  // the row's direction: the farthest hedge within 15 m
  const far = all.filter((o) => o.k === HEDGE && Math.hypot(o.x - best.x, o.z - best.z) < 15).sort((a, b) => Math.hypot(b.x - best.x, b.z - best.z) - Math.hypot(a.x - best.x, a.z - best.z))[0];
  const L = Math.hypot(far.x - best.x, far.z - best.z) || 1;
  const d = [(best.x - far.x) / L, (best.z - far.z) / L];
  const cam = [best.x + d[0] * 8, best.y + 1.7, best.z + d[1] * 8];
  spots.push({ id: `${vid}_spot`, view: vid, fromViewM: Math.round(Math.hypot(best.x - v.x, best.z - v.z)), bush: [best.x, best.y, best.z].map((n) => Math.round(n * 100) / 100), cam: cam.map((n) => Math.round(n * 100) / 100), player: [best.x + d[0] * 40, best.y + 0.5, best.z + d[1] * 40].map((n) => Math.round(n * 100) / 100) });
  console.log(`${vid}: spot ${spots.at(-1).fromViewM} m from the view at ${spots.at(-1).bush}`);
}
const out = path.join(ROOT, 'harness', 'data', 'fixtures', 'frame_planting_spots.json');
fs.writeFileSync(out, JSON.stringify({ _doc: 'P2-472 walk-up spots of the frame planting (tools/vegetation/frame_spots.mjs on the frame planting of frame bake ' + idx.bakeHash + '): camera 8 m down a planted hedge row, 1.7 m up, looking back along it; the player parked 40 m behind the camera.', spots }, null, 1));
