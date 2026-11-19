// Where a median wall runs (P2-159, harness/data/median_walls.json): the rule names its street and two ends on the
// signed map (harness/design/map/roads/final_network.json), a U-turn gap or a node, never a lat and lon box. The wall
// runs the street's median between the two ends; its box (block metres, x east, z = -north) is the street's pieces
// between them plus `sideM` on each side, the zone where the road shader paints the street of the photos. Read by the
// mesh step (meshstage.ts readMedianWalls), the road style grid (tools/bake/areas/write_roadstyle.mjs) and the
// vegetation pass (tools/vegetation/build.mjs), so all three use one stretch; the files are read by
// tools/bake/sources/medianwallfile.ts readWalls. Pure.
import type { P2 } from '../geom.ts';
import type { MedianWall } from './medianfaces.ts';

/** One end of a wall on the map: a U-turn gap of the network (its id) or a network node (its index). */
export interface WallEnd {
  uturnGap?: string;
  node?: number;
}

export interface WallRule {
  id: string;
  names: string[];
  heightM: number;
  from: WallEnd;
  to: WallEnd;
  /** Metres beside the street's outermost centre line that the paint zone (the box) takes in. */
  sideM: number;
}

/** The parts of final_network.json the resolver reads (game km, x east, y north). */
export interface WallNetwork {
  nodes: [number, number][];
  pieces: { id: string; name: string; pts: [number, number][] }[];
  uturnGaps?: { id: string; at: [number, number] }[];
}

export interface ResolvedWall extends MedianWall {
  /** The two ends as game km y (south, north) and what they are. */
  ends: { southKm: number; northKm: number; from: string; to: string };
  /** The centre lines of the street's pieces between the ends, block metres (the vegetation pass keeps median shrubs off them). */
  lines: P2[][];
}

/** The game km y span of one end on the map. Throws when the map has no such feature. */
export function endSpan(net: WallNetwork, end: WallEnd): { lo: number; hi: number; what: string } {
  if (typeof end.uturnGap === 'string') {
    const piece = net.pieces.find((p) => p.id === end.uturnGap);
    const gap = net.uturnGaps?.find((g) => g.id === end.uturnGap);
    const ys = piece ? piece.pts.map((p) => p[1]) : gap ? [gap.at[1]] : [];
    if (!ys.length) throw new Error(`median wall end: no U-turn gap ${end.uturnGap} in the network`);
    return { lo: Math.min(...ys), hi: Math.max(...ys), what: `U-turn gap ${end.uturnGap}` };
  }
  if (typeof end.node === 'number') {
    const n = net.nodes[end.node];
    if (!n) throw new Error(`median wall end: no node ${end.node} in the network`);
    return { lo: n[1], hi: n[1], what: `node ${end.node}` };
  }
  throw new Error(`median wall end ${JSON.stringify(end)}: needs uturnGap or node`);
}

/** The rule as the bake uses it: the box and the street lines between the two map ends, block metres. */
export function resolveWall(rule: WallRule, net: WallNetwork): ResolvedWall {
  const a = endSpan(net, rule.from);
  const b = endSpan(net, rule.to);
  const south = Math.min(a.lo, b.lo);
  const north = Math.max(a.hi, b.hi);
  const lines: P2[][] = [];
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const p of net.pieces) {
    if (!rule.names.includes(p.name)) continue;
    // the piece's points between the ends, with the first point past each end so a segment crossing it counts
    const keep: [number, number][] = [];
    for (let i = 0; i < p.pts.length; i++) {
      const q = p.pts[i] as [number, number];
      const prev = p.pts[i - 1];
      const next = p.pts[i + 1];
      const inside = (v: [number, number] | undefined): boolean => !!v && v[1] >= south && v[1] <= north;
      if (inside(q) || inside(prev) || inside(next)) keep.push(q);
    }
    if (keep.length < 2) continue;
    for (const q of keep) {
      if (q[1] < south || q[1] > north) continue;
      x0 = Math.min(x0, q[0]);
      x1 = Math.max(x1, q[0]);
    }
    lines.push(keep.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 })));
  }
  if (!Number.isFinite(x0)) throw new Error(`median wall ${rule.id}: no piece named ${rule.names.join(', ')} between ${a.what} and ${b.what}`);
  return {
    id: rule.id,
    names: rule.names,
    heightM: rule.heightM,
    box: { minX: x0 * 1000 - rule.sideM, maxX: x1 * 1000 + rule.sideM, minZ: -north * 1000, maxZ: -south * 1000 },
    ends: { southKm: south, northKm: north, from: a.what, to: b.what },
    lines,
  };
}

/** Checks one rule of the file; returns it typed or throws with what is missing. */
export function checkRule(w: unknown): WallRule {
  const r = w as Partial<WallRule>;
  const endOk = (e: unknown): boolean => !!e && (typeof (e as WallEnd).uturnGap === 'string' || typeof (e as WallEnd).node === 'number');
  if (typeof r.id !== 'string' || !Array.isArray(r.names) || !r.names.length || !endOk(r.from) || !endOk(r.to) || !(typeof r.heightM === 'number' && r.heightM >= 0.3 && r.heightM <= 1.2) || !(typeof r.sideM === 'number' && r.sideM >= 0 && r.sideM <= 150)) {
    throw new Error(`harness/data/median_walls.json: entry ${JSON.stringify(w)} needs an id, names, from and to (each a uturnGap id or a node index of final_network.json), a height of 0.3 to 1.2 m and sideM of 0 to 150 m`);
  }
  return r as WallRule;
}

/** Distance (m) from a point to the nearest of the lines. */
export function distToLines(lines: readonly (readonly P2[])[], x: number, z: number): number {
  let best = Infinity;
  for (const l of lines) {
    for (let i = 0; i + 1 < l.length; i++) {
      const a = l[i] as P2;
      const b = l[i + 1] as P2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    }
  }
  return best;
}
