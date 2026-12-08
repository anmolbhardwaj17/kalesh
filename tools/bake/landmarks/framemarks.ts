// Far landmark stand-ins of the frame stage (P2-476): the rows of harness/data/frame_marks.json carried through the
// layout warp (frame/warp.ts) onto the game grid and stood on the frame ground. Pure: the driver
// tools/bake/sources/framemarks.ts reads the files and writes game/data/frame_marks.json.
// Positions: real km from India Gate (projection.ts), game km (the warp), world metres (x = km * 1000 + ox,
// z = -km * 1000 + oz, the composite index's offset). No mirror.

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
    const ringW = t.ring.map((p) => {
      const q = c.r2g(p);
      if (!q) throw new Error(`frame marks: ${m.id} ${t.osm} lies outside the warp's frame`);
      return toWorld(c, q);
    });
    all = all.concat(ringW);
    const rel = ringW.map((p) => [round(p[0] - w[0]), round(p[1] - w[1])] as P2);
    for (const p of rel) radius = Math.max(radius, Math.hypot(p[0], p[1]));
    towers.push({ osm: t.osm, name: t.name, ring: rel, heightM: t.heightM, footY: 0 });
  }
  const footPts = m.towers.length ? all : circle(w, Math.max(1, radius));
  const y = lowest(c, footPts);
  for (let i = 0; i < towers.length; i++) {
    const tw = towers[i] as MarkOut['towers'][number];
    const ringW = tw.ring.map((p) => [p[0] + w[0], p[1] + w[1]] as P2);
    tw.footY = round(lowest(c, ringW) - y);
  }
  return { id: m.id, name: m.name, tier: m.tier, worship: m.worship, pos: [round(w[0]), round(y), round(w[1])], realKm: [round(real[0], 4), round(real[1], 4)], gameKm: [round(g[0], 4), round(g[1], 4)], heightM: m.heightM, radiusM: round(radius), towers, model: m.model, replaces: m.replaces };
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
