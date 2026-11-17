// What the one bake hands the elevation solve besides the lane model (P2-191): the design height of every station
// on a structure (the final road map's `structure.heightM`, a target of the solve, never a fixed height). A pilot
// road end a road of the final road map goes on from is a joint of the one lane model since P2-243: it needs no tie
// height and no check of its own. Pure.
import type { GraphEdge } from '../graph/build.ts';
import type { Strip } from '../roads/model.ts';
import type { LaneBuild } from '../roads/network.ts';

/**
 * Per strip and station: the design height above the ground (a deck) or under it (the roofed stretch of an
 * underpass), NaN where the road is free to follow the ground. `targets` is keyed by the way key of the edge piece.
 */
export function stationTargets(build: Pick<LaneBuild, 'strips' | 'road'>, targets: ReadonlyMap<string, number>): (Float64Array | undefined)[] {
  const byId = new Map<string, GraphEdge>();
  for (const e of build.road.source) byId.set(e.id, e);
  const up = (ways: readonly string[]): number => Math.max(0, ...ways.map((w) => targets.get(w) ?? 0));
  const down = (ways: readonly string[]): number => Math.min(0, ...ways.map((w) => targets.get(w) ?? 0));
  return build.strips.map((s: Strip) => {
    const edge = byId.get(s.edge);
    const out = new Float64Array(s.st.length).fill(NaN);
    let any = false;
    s.st.forEach((st, i) => {
      let t = 0;
      if (edge) {
        const p = edge.pieces.find((q) => st.s <= q.s1 + 1e-6) ?? edge.pieces[edge.pieces.length - 1];
        const v = p ? targets.get(p.way) ?? 0 : 0;
        if (v > 0 && st.bridge) t = v;
        else if (v < 0 && p?.tunnel) t = v;
      } else if (st.bridge && st.layer > 0) t = up(s.ways);
      else if (st.layer < 0 && !st.bridge) t = down(s.ways);
      if (t !== 0) {
        out[i] = t;
        any = true;
      }
    });
    return any ? out : undefined;
  });
}

/** The road deck of a double-deck bridge hangs this far under the rail top (m): the middle of the 7.8 to 8.4 m of P2-231. */
export const LOWER_DECK_UNDER_RAIL_M = 8.1;

/**
 * The lower deck of a double-deck bridge (P2-243, Loha Pul: the railway on the upper deck, the road on the lower
 * one, railbridge.ts `upperDeckM`): every deck station of a road under the upper deck (within `halfM` of a rail
 * bridge line of the place) takes the height that keeps it LOWER_DECK_UNDER_RAIL_M under the rail top as its design
 * height, in place of the height over the ground under it. The two decks of one bridge run side by side over each
 * other: the road deck no longer follows the river bed down between the banks. Sets `targets` in place (heights
 * above the ground model, as stationTargets gives them) and returns how many stations it set.
 */
export function lowerDeckTargets(
  strips: readonly Strip[], targets: (Float64Array | undefined)[], rails: readonly { pts: readonly { x: number; z: number }[]; layer: number; bridge: boolean; tunnel: boolean }[],
  upperDeck: (pts: readonly { x: number; z: number }[]) => number | null, ground: (x: number, z: number) => number, halfM: number,
): number {
  let set = 0;
  for (const line of rails) {
    if (!line.bridge || line.tunnel || line.pts.length < 2) continue;
    const railH = upperDeck(line.pts);
    if (railH === null) continue;
    const rl = line.layer * 2 + 1;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of line.pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    strips.forEach((s, si) => {
      s.st.forEach((st, i) => {
        if (!st.bridge || st.layer * 2 + 1 >= rl || st.x < minX - halfM || st.x > maxX + halfM || st.z < minZ - halfM || st.z > maxZ + halfM) return;
        let near = false;
        for (let k = 0; k + 1 < line.pts.length && !near; k++) {
          const p = line.pts[k] as { x: number; z: number };
          const q = line.pts[k + 1] as { x: number; z: number };
          const dx = q.x - p.x;
          const dz = q.z - p.z;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 0 ? Math.max(0, Math.min(1, ((st.x - p.x) * dx + (st.z - p.z) * dz) / l2)) : 0;
          near = Math.hypot(p.x + dx * t - st.x, p.z + dz * t - st.z) <= halfM;
        }
        if (!near) return;
        let t = targets[si];
        if (!t) targets[si] = t = new Float64Array(s.st.length).fill(NaN);
        t[i] = railH - LOWER_DECK_UNDER_RAIL_M - ground(st.x, st.z);
        set++;
      });
    });
  }
  return set;
}

/**
 * Bridge heads at the joins (P2-243): a pilot road that ended at the pilot outline on a bridge or in a tunnel was
 * tied there to its structure's height (the solve's deck, water and tunnel ties). The road goes on now as a road of
 * the final road map, so the end is a joint, not a map edge end; the strip end at such a joint keeps that tie, so
 * the structure stands at its height at its abutment and the roads of the pilot beside it keep the heights the
 * signed pilot bake gave them. A join at grade gets no tie: both roads follow the ground and the one solve carries
 * the slope across. Returns, per join, the nearest strip end on a structure within `reachM`.
 */
export function bridgeHeadTies(strips: readonly Strip[], tunnels: readonly (ArrayLike<number> | undefined)[] | undefined, joins: readonly { x: number; z: number }[], reachM = 8): { strip: number; end: 'start' | 'end' }[] {
  const out: { strip: number; end: 'start' | 'end' }[] = [];
  for (const j of joins) {
    // the nearest strip end on a structure (the lane model may end both strips a few metres off the node, with a taper between)
    let best: { strip: number; end: 'start' | 'end' } | null = null;
    let bd = reachM;
    for (let si = 0; si < strips.length; si++) {
      const st = (strips[si] as Strip).st;
      for (const [end, i] of [['start', 0], ['end', st.length - 1]] as ['start' | 'end', number][]) {
        const p = st[i];
        if (!p || !(p.bridge || tunnels?.[si]?.[i] === 1)) continue;
        const d = Math.hypot(p.x - j.x, p.z - j.z);
        if (d < bd) {
          bd = d;
          best = { strip: si, end };
        }
      }
    }
    if (best && !out.some((o) => o.strip === best?.strip && o.end === best?.end)) out.push(best);
  }
  return out;
}
