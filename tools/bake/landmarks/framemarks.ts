// Far landmark stand-ins of the frame stage (P2-476): the rows of harness/data/frame_marks.json carried through the
// layout warp (frame/warp.ts) onto the game grid and stood on the frame ground. Pure: the driver
// tools/bake/sources/framemarks.ts reads the files and writes game/data/frame_marks.json.
// Positions: real km from India Gate (projection.ts), game km (the warp), world metres (x = km * 1000 + ox,
// z = -km * 1000 + oz, the composite index's offset). No mirror.
import { sightCap } from '../lod/bandblocks.ts';
import type { SightLine } from '../lod/bandblocks.ts';

type P2 = [number, number];

export interface MarkTower {
  osm: string;
  name: string;
  /** real km ring (x east, y north) */
  ring: P2[];
  heightM: number;
}

export interface MarkIn {
  id: string;
  name: string;
  tier: string;
  worship: boolean;
  /** real km */
  real: P2;
  heightM: number;
  radiusM: number | null;
  towers: MarkTower[];
  model: string;
  replaces: string | null;
  /** (P2-1043) the ground the city keeps clear round the mark (real km ring, e.g. a heritage site's boundary), or none */
  clear?: P2[] | null;
  /** (P2-1044) named road views that must see the mark: the eye (world metres x, z: the road point of the frame_marks
   *  scenario), the share of the mark's height the line aims at (default SIGHT_AIM), and for a tower group the towers
   *  aimed at (OSM refs; default all) */
  sight?: { view: string; eye: P2; aim?: number; to?: string[] }[];
  /** (P2-1044) the masses within `withinM` of the mark (a tower's middle, or the foot) stand no higher than `maxM`, so
   *  the mark reads over its quarter from the air */
  crown?: { withinM: number; maxM: number } | null;
}

export interface MarkOut {
  id: string;
  name: string;
  tier: string;
  worship: boolean;
  /** world metres of the foot: the frame ground under the mark (the lowest ground over its footprint) */
  pos: [number, number, number];
  realKm: P2;
  gameKm: P2;
  heightM: number;
  /** footprint radius (m) round pos: the circle the masses and the sight lines keep clear */
  radiusM: number;
  /** towers: the footprint rings in metres from pos (x east, z south) and their heights */
  towers: { osm: string; name: string; ring: P2[]; heightM: number; footY: number }[];
  model: string;
  replaces: string | null;
  /** (P2-1043) the clear ground ring in metres from pos (x east, z south), or null: no frame mass stands on it */
  clear: P2[] | null;
  /** (P2-1044) the sight corridors from named road views (bandblocks.ts SightLine: world metres eye and aim, the
   *  mark's half width at the aim); no mass or planted tree stands over the line (markSightCap) */
  sight: SightLine[];
  /** (P2-1044) the height cap of the masses round the mark (world metres x, z of each middle, the reach, the top over
   *  the ground), or null */
  crown: { at: P2[]; withinM: number; maxM: number } | null;
}

export interface PlaceCtx {
  r2g: (p: readonly [number, number]) => [number, number] | null;
  ox: number;
  oz: number;
  /** the frame ground's height at a world point, or null where no ground face is */
  groundAt: (x: number, z: number) => number | null;
}

export const toWorld = (c: PlaceCtx, g: P2): P2 => [g[0] * 1000 + c.ox, -g[1] * 1000 + c.oz];

/** The lowest ground of a set of world points (a foot sunk to the lowest ground never floats). */
function lowest(c: PlaceCtx, pts: P2[]): number {
  let low = Infinity;
  for (const p of pts) {
    const y = c.groundAt(p[0], p[1]);
    if (y !== null && y < low) low = y;
  }
  if (!Number.isFinite(low)) throw new Error('frame marks: no frame ground under the mark');
  return low;
}

function circle(centre: P2, r: number, n = 8): P2[] {
  const out: P2[] = [centre];
  for (let k = 0; k < n; k++) out.push([centre[0] + r * Math.cos((2 * Math.PI * k) / n), centre[1] + r * Math.sin((2 * Math.PI * k) / n)]);
  return out;
}

export function placeMark(c: PlaceCtx, m: MarkIn): MarkOut {
  // a group of towers stands round the middle of their rings, not round the row's quoted place
  const real: P2 = m.towers.length ? mean(m.towers.map((t) => mean(t.ring))) : m.real;
  const g = c.r2g(real);
  if (!g) throw new Error(`frame marks: ${m.id} lies outside the warp's frame`);
  const w = toWorld(c, g);
  const towers: MarkOut['towers'] = [];
  let radius = m.radiusM ?? 0;
  let all: P2[] = [];
  for (const t of m.towers) {
    // (P2-1043) a tower keeps its true shape: its middle goes through the warp, its ring follows rigidly in real
    // metres (vertex by vertex the warp stretched DLF Building 5 by 27 percent)
    const tc = mean(t.ring);
    const q = c.r2g(tc);
    if (!q) throw new Error(`frame marks: ${m.id} ${t.osm} lies outside the warp's frame`);
    const cw = toWorld(c, q);
    const ringW = t.ring.map((p) => [cw[0] + (p[0] - tc[0]) * 1000, cw[1] - (p[1] - tc[1]) * 1000] as P2);
    all = all.concat(ringW);
    const rel = ringW.map((p) => [round(p[0] - w[0]), round(p[1] - w[1])] as P2);
    for (const p of rel) radius = Math.max(radius, Math.hypot(p[0], p[1]));
    towers.push({ osm: t.osm, name: t.name, ring: rel, heightM: t.heightM, footY: 0 });
  }
  let clear: P2[] | null = null;
  if (m.clear && m.clear.length >= 3) {
    clear = m.clear.map((p) => {
      const q = c.r2g(p);
      if (!q) throw new Error(`frame marks: ${m.id} clear ring lies outside the warp's frame`);
      const v = toWorld(c, q);
      return [round(v[0] - w[0]), round(v[1] - w[1])] as P2;
    });
  }
  const footPts = m.towers.length ? all : circle(w, Math.max(1, radius));
  const y = lowest(c, footPts);
  for (let i = 0; i < towers.length; i++) {
    const tw = towers[i] as MarkOut['towers'][number];
    const ringW = tw.ring.map((p) => [p[0] + w[0], p[1] + w[1]] as P2);
    tw.footY = round(lowest(c, ringW) - y);
  }
  // (P2-1044) the aims: a single mark's foot, or each tower's middle (half width its ring's reach, at most SIGHT_HALF_MAX_M)
  const aims = towers.length
    ? towers.map((t) => {
      const [mx, mz] = mean(t.ring);
      const reach = Math.max(...t.ring.map((p) => Math.hypot(p[0] - mx, p[1] - mz)));
      return { ref: t.osm, x: w[0] + mx, z: w[1] + mz, y: y + t.footY, h: t.heightM, half: Math.min(reach, SIGHT_HALF_MAX_M) };
    })
    : [{ ref: m.id, x: w[0], z: w[1], y, h: m.heightM, half: Math.max(1, radius) }];
  const sight: SightLine[] = [];
  for (const s of m.sight ?? []) {
    const ey = c.groundAt(s.eye[0], s.eye[1]) ?? y;
    for (const a of aims) {
      if (s.to && !s.to.includes(a.ref)) continue;
      sight.push({ id: `${m.id}:${s.view}${towers.length ? `:${a.ref}` : ''}`, eye: [round(s.eye[0]), round(ey + SIGHT_EYE_M), round(s.eye[1])], aim: [round(a.x), round(a.y + a.h * (s.aim ?? SIGHT_AIM)), round(a.z)], halfM: round(a.half) });
    }
  }
  const crown = m.crown ? { at: aims.map((a) => [round(a.x), round(a.z)] as P2), withinM: m.crown.withinM, maxM: m.crown.maxM } : null;
  return { id: m.id, name: m.name, tier: m.tier, worship: m.worship, pos: [round(w[0]), round(y), round(w[1])], realKm: [round(real[0], 4), round(real[1], 4)], gameKm: [round(g[0], 4), round(g[1], 4)], heightM: m.heightM, radiusM: round(radius), towers, model: m.model, replaces: m.replaces, clear, sight, crown };
}

/** (P2-1044) Eye height over the road of a named road view (m): the frame_marks road views stand the camera 1.5 m up. */
export const SIGHT_EYE_M = 1.5;
/** (P2-1044) Default share of a mark's height its sight line aims at: the part over it shows from the road. */
export const SIGHT_AIM = 0.3;
/** (P2-1044) A tower's half width in a corridor (m): a slice of a wide slab reads as the tower; the whole slab would
 *  open a wedge through its quarter. */
export const SIGHT_HALF_MAX_M = 45;

/** (P2-1044) The highest top (world y) a mass or a tree of half width `half` at (x, z) may have so every named road
 *  view of the rows still sees its mark (bandblocks.ts sightCap on the rows' corridors); Infinity off every corridor. */
export function markSightCap(rows: readonly Pick<MarkOut, 'sight'>[]): (x: number, z: number, half?: number) => number {
  const lines = rows.flatMap((r) => r.sight ?? []);
  return (x, z, half = 0) => (lines.length ? sightCap(lines, x, z, half) : Infinity);
}

/** (P2-1044) The highest top over its ground (m) a mass with its middle at (x, z) may have: a crown's cap within its
 *  reach of one of its middles, else Infinity. */
export function markCrownCap(rows: readonly Pick<MarkOut, 'crown'>[]): (x: number, z: number) => number {
  const crowns = rows.flatMap((r) => (r.crown ? [r.crown] : []));
  return (x, z) => {
    let cap = Infinity;
    for (const c of crowns) if (c.at.some((p) => Math.hypot(p[0] - x, p[1] - z) <= c.withinM)) cap = Math.min(cap, c.maxM);
    return cap;
  };
}

/** Pad round a frame mark's footprint where no frame mass stands (m): the walk and lawn at its foot. */
export const MARK_PAD_M = 12;

/** (P2-1043) The world rings a frame mass keeps off, from the rows of game/data/frame_marks.json: each mark's clear
 *  ring (its site, as given), each tower ring grown by `padM` round its own middle, and (a single mark) the footprint
 *  disc grown by `padM` (16 sides). Pure: the masses pass (areas/masses.mjs) reads the file. */
export function markPads(rows: readonly Pick<MarkOut, 'pos' | 'radiusM' | 'towers' | 'clear'>[], padM = MARK_PAD_M): { x: number; z: number }[][] {
  const out: { x: number; z: number }[][] = [];
  for (const r of rows) {
    const [px, , pz] = r.pos;
    if (r.clear && r.clear.length >= 3) out.push(r.clear.map(([x, z]) => ({ x: px + x, z: pz + z })));
    for (const t of r.towers) {
      const [mx, mz] = mean(t.ring);
      out.push(t.ring.map(([x, z]) => {
        const d = Math.hypot(x - mx, z - mz) || 1;
        return { x: px + x + ((x - mx) / d) * padM, z: pz + z + ((z - mz) / d) * padM };
      }));
    }
    if (!r.towers.length && r.radiusM > 0) {  // a group of towers keeps off its own rings, not its whole circle
      const rr = r.radiusM + padM;
      out.push(Array.from({ length: 16 }, (_, k) => ({ x: px + rr * Math.cos((k * Math.PI) / 8), z: pz + rr * Math.sin((k * Math.PI) / 8) })));
    }
  }
  return out;
}

/** Area of a flat ring (shoelace, m2). */
export function ringArea(r: readonly P2[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i] as P2;
    const q = r[(i + 1) % r.length] as P2;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function mean(pts: readonly P2[]): P2 {
  let x = 0;
  let y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

function round(v: number, d = 3): number {
  const k = 10 ** d;
  return Math.round(v * k) / k;
}
