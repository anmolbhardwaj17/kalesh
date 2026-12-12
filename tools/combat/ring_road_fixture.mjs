// The Ring Road's lane and junction path ids round a no-combat zone (P2-1165, R-244), for the hook combat('zonelanes')
// of game/debug/zone_probe.gd: the tiles carry no road names, the bake's lane model does. A lane is the Ring Road when
// its strip is named Ring Road or Mahatma Gandhi Marg (data/pilot_centre/lanes.json; near Raj Ghat the bake classes it
// secondary, so the class alone cannot tell); a junction path is when it comes from or goes to such a lane. Only ids
// with a point within RADIUS_M of the zone outline are kept.
//   node tools/combat/ring_road_fixture.mjs [zone id]   writes harness/data/fixtures/ring_road_<zone id>.json
// The ids belong to one bake (bakeHash: game/world/tiles/index.json); a rebake needs a new run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = /^(ring road|mahatma gandhi marg)$/i;
const RADIUS_M = 300;
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export function ringRoadIds(lanesModel, graph, outline, radius = RADIUS_M) {
  const named = new Set(lanesModel.strips.map((s, i) => (NAME.test(s.name) ? i : -1)).filter((i) => i >= 0));
  const box = outline.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const near = (pts) => pts.some(([x, z]) => x > box[0] - radius && x < box[2] + radius && z > box[1] - radius && z < box[3] + radius);
  const lanes = graph.lanes.filter((l) => named.has(l.strip) && near(l.pts)).map((l) => l.id);
  const ring = new Set(graph.lanes.filter((l) => named.has(l.strip)).map((l) => l.id));
  const paths = graph.paths.filter((p) => (ring.has(p.from) || ring.has(p.to)) && near(p.pts)).map((p) => p.id);
  return { lanes, paths };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const zid = process.argv[2] || 'raj_ghat_q1210083';
  const zone = read('game/data/no_combat_zones.json').zones.find((z) => z.id === zid);
  if (!zone) throw new Error(`no zone ${zid}`);
  const ids = ringRoadIds(read('data/pilot_centre/lanes.json'), read('data/pilot_centre/lane_graph.json'), zone.outline);
  const out = {
    _doc: `The Ring Road (Mahatma Gandhi Marg) lane and junction path ids within ${RADIUS_M} m of the no-combat zone ${zid}, from the bake's lane model (tools/combat/ring_road_fixture.mjs, P2-1165, R-244). Read by the scenario no_combat_zone for combat('zonelanes').`,
    zone: zid,
    bakeHash: read('game/world/tiles/index.json').bakeHash,
    ...ids,
  };
  const file = `harness/data/fixtures/ring_road_${zid}.json`;
  fs.writeFileSync(path.join(ROOT, file), JSON.stringify(out) + '\n');
  console.log(`${file}: ${ids.lanes.length} lanes, ${ids.paths.length} paths`);
}
