// The lane graph's road ends check (P2-1133): every driving lane with no `next` in a baked tile folder, sorted into
// true ends (nothing starts where it ends) and cut ends (a lane or junction path starts within JOIN_M of its end, but
// the graph does not link them: a way on the bake left out). A cut end beside a sibling lane of the same strip that ends
// at the same point and does link on is the lane drop rule of tools/bake/roads/laneout.ts laneGraph ("a lane that tapers
// to nothing runs on into the lane beside it"): it looks only at the lane next to the taper and skips it when that lane
// tapers too, so the outer of two lanes tapering side by side gets no way on (ITO s4595.1:0 beside s4595.2:0). The
// live ring never routes into one (game/ai/traffic_horizon.gd); the bake rule stays as it is (the map is locked).
// Usage: node tools/fixtures/laneends.mjs [tilesDir] [--all]  (main road classes only unless --all). Reads files only.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLaneGraph } from './lanegraph.mjs';

/** Two ends closer than this meet, metres (game/ai/traffic_geo.gd JOIN_M). */
export const JOIN_M = 2.0;
/** The road classes a main road end is listed for. */
export const MAIN = ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link'];

const end = (p) => p.pts[p.pts.length - 1];
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const stripOf = (id) => id.replace(/\.\d+:\d+$/, '');

/**
 * The road ends of a lane graph (Map id -> {id, cls, kind, next, pts}): {ends: count of true ends, cut: [{id, cls, starts
 * (ids starting at its end), rule: 'lane drop beside a taper' | 'unlinked'}]}.
 */
export function roadEnds(pieces, { joinM = JOIN_M } = {}) {
  const cell = (q) => `${Math.floor(q[0] / 4)},${Math.floor(q[2] / 4)}`;
  const starts = new Map();
  const ends = new Map();
  for (const p of pieces.values()) {
    const s = p.pts[0];
    (starts.get(cell(s)) ?? starts.set(cell(s), []).get(cell(s))).push(p);
    const e = end(p);
    (ends.get(cell(e)) ?? ends.set(cell(e), []).get(cell(e))).push(p);
  }
  const near = (grid, q) => {
    const out = [];
    const cx = Math.floor(q[0] / 4);
    const cz = Math.floor(q[2] / 4);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) out.push(...(grid.get(`${cx + dx},${cz + dz}`) ?? []));
    return out;
  };
  let trueEnds = 0;
  const cut = [];
  for (const p of pieces.values()) {
    if (p.kind !== 'lane' || (p.next ?? []).length) continue;
    const e = end(p);
    const at = near(starts, e).filter((q) => q.id !== p.id && d2(q.pts[0], e) < joinM).map((q) => q.id).sort();
    if (!at.length) {
      trueEnds++;
      continue;
    }
    const sibling = near(ends, e).some((q) => q.id !== p.id && q.kind === 'lane' && stripOf(q.id) === stripOf(p.id) && (q.next ?? []).length && d2(end(q), e) < joinM);
    cut.push({ id: p.id, cls: p.cls, starts: at, rule: sibling ? 'lane drop beside a taper' : 'unlinked' });
  }
  cut.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ends: trueEnds, cut };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../game/world/tiles');
  const all = process.argv.includes('--all');
  const { pieces } = readLaneGraph(dir);
  const r = roadEnds(pieces);
  const list = r.cut.filter((c) => all || MAIN.includes(c.cls));
  const byRule = r.cut.reduce((m, c) => ({ ...m, [c.rule]: (m[c.rule] ?? 0) + 1 }), {});
  console.log(`lane graph road ends (${dir}): ${pieces.size} pieces, true ends ${r.ends}, cut ends ${r.cut.length} (${Object.entries(byRule).map(([k, v]) => `${v} ${k}`).join(', ')})`);
  for (const c of list) console.log(`  ${c.id} ${c.cls}: ${c.rule}; starts at its end: ${c.starts.join(' ')}`);
}
