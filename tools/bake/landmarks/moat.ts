// A fort's dry moat along the wall lines the map draws (P2-311 round 2; layout fact red_fort_surroundings
// wall_from_moat: "the fort wall rises straight out of a dry grass moat of 20 to 25 m on the west and south sides").
// The registry's wall heights are measured from the moat bed (the Red Fort: 33 m on the city side, en.wikipedia), so
// over the ground outside the moat the wall stands the height less the moat's depth (about 21 m in the dated forecourt
// photo, target board pd01_day_p2 2023-11-29). The band runs from just inside the wall line (under the wall's body, so
// the cut never shows behind it) out to the moat's width, on the stretches of the high city side; the roads, the water,
// the fort's own buildings (a barbican stands on its causeway at the forecourt's level) and the pads laid before stay
// out. Its inset ring (BANK_M in) is forced into the ground too, so the bank is a steep step the kit's retaining wall
// hides (game/world/landmarks/recipes/red_fort_ground.gd). Pure.
import { EndType, FillRule, JoinType, differenceD, inflatePathsD, unionD } from 'clipper2-ts';
import type { PathD, PathsD } from 'clipper2-ts';
import { pointSegment, ringArea, segmentCrossing } from '../geom.ts';
import type { P2 } from '../geom.ts';

/** The band starts this far inside the wall line (m): under the wall's body (its inner face stands 2.2 m in). */
export const MOAT_INSIDE_M = 2.0;
/** The bank: the bed starts this far in from the band's edge (m); the retaining wall stands just past it. */
export const MOAT_BANK_M = 1.5;
/** ... and this far out from the wall line (m): inside the wall's outer foot (4 m out), so the step is under it. */
export const MOAT_BED_FROM_WALL_M = 3.5;
/** A stretch of wall has a moat where its height is at least this share of the way from the back to the front height. */
export const MOAT_FRONT_SHARE = 0.75;
/** Clearances (m): roads, water, the fort's buildings and the pads laid before. */
const ROAD_CLEAR_M = 1.5;
const WATER_CLEAR_M = 0.5;
const PART_CLEAR_M = 1.0;
const MIN_RING_M2 = 30;
/** The fort's buildings the moat keeps clear of are its gates, barbicans and rooms (up to this area, m2): the map's
 * large outlines of the fort's grounds behind the wall run along the wall itself and would close the whole band. */
export const MOAT_PART_MAX_M2 = 20000;
/** A band narrower than this is no moat (m). */
export const MOAT_MIN_WIDE_M = 8;
/** A wall with another wall line this near in front of it (m) is an inner wall, or the inner line of a wall drawn
 * twice: no moat (the fort is about 500 m across). */
const MOAT_SHADOW_M = 400;
/** A wall point this near a building's outline (m) lies on it. */
const OUTLINE_M = 3;
const WALL_LIKE_M = 150;
const WALL_THIN_M = 8;
/** The band is cut along the wall in pieces this long (m). */
const PIECE_M = 10;
const PRECISION = 3;

export interface MoatSpec {
  widthM: number;
  depthM: number;
}

const toPath = (ring: readonly P2[]): PathD => ring.map((p) => ({ x: p.x, y: p.z }));
const fromPath = (p: PathD): P2[] => p.map((q) => ({ x: Math.round(q.x * 1000) / 1000, z: Math.round(q.y * 1000) / 1000 }));
const inflate = (paths: PathsD, d: number): PathsD => inflatePathsD(paths, d, JoinType.Miter, EndType.Polygon, 2, PRECISION);
const unite = (a: PathsD): PathsD => unionD(a, [], FillRule.NonZero, PRECISION);
const minus = (a: PathsD, b: PathsD): PathsD => (b.length ? differenceD(a, b, FillRule.NonZero, PRECISION) : a);

/** The moat edit of a registry entry (extent moat_width_m and moat_depth_m), or null. */
export function moatSpec(extent: Readonly<Record<string, unknown>> | null | undefined): MoatSpec | null {
  const w = Number(extent?.['moat_width_m'] ?? 0);
  const d = Number(extent?.['moat_depth_m'] ?? 0);
  return w > 0 && d > 0 ? { widthM: w, depthM: d } : null;
}

/** How far up from the back height to the front height a wall height is (0 at the back, 1 at the front). */
const frontShare = (h: number, frontH: number, backH: number): number => (frontH > backH ? Math.max(0, Math.min(1, (h - backH) / (frontH - backH))) : 1);

/**
 * The wall's height over the ground outside the moat: the registry's height from the moat bed less the depth on the
 * front, blended to the back height on the flanks (the river side has no moat: its 18 m stand on the bank).
 */
export function visibleHeight(h: number, frontH: number, backH: number, depthM: number): number {
  return Math.round((h - depthM * frontShare(h, frontH, backH)) * 10) / 10;
}

/** The outward normal of segment ab: the side away from the fort's middle. */
function outward(a: P2, b: P2, centre: P2): P2 {
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  let o = { x: (b.z - a.z) / len, z: -(b.x - a.x) / len };
  if (o.x * ((a.x + b.x) / 2 - centre.x) + o.z * ((a.z + b.z) / 2 - centre.z) < 0) o = { x: -o.x, z: -o.z };
  return o;
}

/** The outer rings of a set without holes or scraps, largest first. */
function outers(paths: PathsD, minArea: number): P2[][] {
  const rings = paths.map(fromPath).filter((r) => r.length >= 3);
  let big = 0;
  for (const r of rings) if (Math.abs(ringArea(r)) > Math.abs(big)) big = ringArea(r);
  return rings.filter((r) => Math.sign(ringArea(r)) === Math.sign(big) && Math.abs(ringArea(r)) >= minArea).sort((p, q) => Math.abs(ringArea(q)) - Math.abs(ringArea(p)));
}

/**
 * The moat band along a fort's wall lines: a strip from MOAT_INSIDE_M inside each front stretch out to the width, a
 * wedge at each outer corner, the roads, water, the fort's buildings and the pads kept out. `heights` are the
 * registry's (from the bed). Returns the band's rings and, for each, its inset ring (the top of the bed).
 */
export function moatAlongWalls(
  walls: readonly { pts: readonly P2[]; heights: readonly number[] }[],
  centre: P2,
  frontH: number,
  backH: number,
  spec: MoatSpec,
  keepOut: { roads: PathsD; water: PathsD; parts: readonly (readonly P2[])[]; pads: PathsD },
): { rings: P2[][]; beds: P2[][] } {
  const pieces: PathsD = [];
  const w = spec.widthM;
  // the fort's buildings: its gates, barbicans and rooms, not the long thin outlines the map draws of the wall itself
  const parts = keepOut.parts.filter((r) => !wallLike(r));
  // what stays out of the moat: the roads and paths, the water, the fort's own buildings and the pads laid before
  const cut: PathsD = [];
  if (keepOut.roads.length) cut.push(...inflate(unite(keepOut.roads), ROAD_CLEAR_M));
  if (keepOut.water.length) cut.push(...inflate(unite(keepOut.water), WATER_CLEAR_M));
  if (parts.length) cut.push(...inflate(unite(parts.map(toPath)), PART_CLEAR_M));
  if (keepOut.pads.length) cut.push(...inflate(unite(keepOut.pads), PART_CLEAR_M));
  const all: [P2, P2][] = [];
  for (const wall of walls) for (let k = 0; k + 1 < wall.pts.length; k++) all.push([wall.pts[k] as P2, wall.pts[k + 1] as P2]);
  const front: [P2, P2][] = [];
  for (const wall of walls) {
    // a wall that outlines one of the fort's own buildings (a barbican's loop) stands on the forecourt: no moat
    if (outlinesPart(wall.pts, parts)) continue;
    const n = wall.pts.length;
    let prev: P2 | null = null;
    for (let k = 0; k + 1 < n; k++) {
      const a = wall.pts[k] as P2;
      const b = wall.pts[k + 1] as P2;
      const high = Math.min(frontShare(wall.heights[k] as number, frontH, backH), frontShare(wall.heights[k + 1] as number, frontH, backH)) >= MOAT_FRONT_SHARE;
      const o = outward(a, b, centre);
      // (an inner wall, or the inner line of a wall the map draws twice: another wall line stands in front of it)
      if (!high || Math.hypot(b.x - a.x, b.z - a.z) < 0.01 || shadowed(a, b, o, all)) {
        prev = null;
        continue;
      }
      front.push([a, b]);
      const at = (p: P2, d: number): P2 => ({ x: p.x + o.x * d, z: p.z + o.z * d });
      // in pieces of about PIECE_M along the wall, each kept only where it reaches the wall: what a path or a building
      // at the wall's foot cuts off beyond it is no moat
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(len / PIECE_M));
      for (let i = 0; i < steps; i++) {
        const s0 = { x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps };
        const s1 = { x: a.x + ((b.x - a.x) * (i + 1)) / steps, z: a.z + ((b.z - a.z) * (i + 1)) / steps };
        const quad = minus([toPath([at(s0, -MOAT_INSIDE_M), at(s1, -MOAT_INSIDE_M), at(s1, w), at(s0, w)])], cut);
        for (const r of outers(quad, 0.5)) if (r.some((q) => pointSegment(q, s0, s1).d <= MOAT_INSIDE_M + 0.5)) pieces.push(toPath(r));
      }
      // the wedge between this stretch and the one before at their shared point (an outer corner leaves a gap)
      if (prev) {
        const bx = prev.x + o.x;
        const bz = prev.z + o.z;
        const bl = Math.hypot(bx, bz);
        if (bl > 0.1) pieces.push(toPath([a, { x: a.x + prev.x * w, z: a.z + prev.z * w }, { x: a.x + (bx / bl) * w, z: a.z + (bz / bl) * w }, at(a, w)]));
      }
      prev = o;
    }
  }
  if (!pieces.length) return { rings: [], beds: [] };
  let band = minus(unite(pieces), cut);
  // no strip narrower than MOAT_MIN_WIDE_M (a sliver between the wall and a path at its foot), and only pieces that
  // reach the wall: a ditch cut off from the wall by a path is no moat
  band = inflate(inflate(band, -MOAT_MIN_WIDE_M / 2), MOAT_MIN_WIDE_M / 2);
  const rings = outers(band, MIN_RING_M2).filter((r) => r.some((q) => front.some(([a, b]) => pointSegment(q, a, b).d <= MOAT_INSIDE_M + 1.5)));
  // the bed: in from the band's edge by the bank, and from the wall line by MOAT_BED_FROM_WALL_M (the map draws the
  // wall's own outline as a building, whose ground stays up: the step from it down to the bed stays under the wall)
  const wallZone = unite(front.flatMap(([a, b]) => inflatePathsD([toPath([a, b])], MOAT_BED_FROM_WALL_M, JoinType.Miter, EndType.Square, 2, PRECISION)));
  const beds: P2[][] = [];
  for (const r of rings) beds.push(...outers(minus(inflate([toPath(r)], -MOAT_BANK_M), wallZone), 4));
  return { rings, beds };
}

/** True when another wall line crosses the ray from the middle of ab out along o within MOAT_SHADOW_M. */
function shadowed(a: P2, b: P2, o: P2, all: readonly [P2, P2][]): boolean {
  const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const p = { x: m.x + o.x * 0.5, z: m.z + o.z * 0.5 };
  const q = { x: m.x + o.x * MOAT_SHADOW_M, z: m.z + o.z * MOAT_SHADOW_M };
  return all.some(([c, d]) => !(c === a && d === b) && segmentCrossing(p, q, c, d) !== null);
}

/** True for a footprint that is the wall itself: long (its outline over WALL_LIKE_M) and thin (twice its area over its
 * outline under WALL_THIN_M: its mean width). */
function wallLike(r: readonly P2[]): boolean {
  let per = 0;
  for (let i = 0; i < r.length; i++) per += Math.hypot((r[(i + 1) % r.length] as P2).x - (r[i] as P2).x, (r[(i + 1) % r.length] as P2).z - (r[i] as P2).z);
  return per > WALL_LIKE_M && (2 * Math.abs(ringArea(r as P2[]))) / per < WALL_THIN_M;
}

/** True when most of a wall line's points lie on the outline of one of the fort's buildings. */
function outlinesPart(pts: readonly P2[], parts: readonly (readonly P2[])[]): boolean {
  if (!parts.length || pts.length < 3) return false;
  let on = 0;
  for (const q of pts) {
    if (parts.some((r) => r.some((c, i) => pointSegment(q, c, r[(i + 1) % r.length] as P2).d <= OUTLINE_M))) on++;
  }
  return on >= pts.length * 0.6;
}

/**
 * What the placement keeps of a cut moat: its band and bed rings as ground pieces of class moat, the surroundings
 * row, the kit's moat, and the walls' heights turned into heights over the ground outside the moat (the kit adds the
 * depth back where the wall rises out of the bed). Changes `walls` in place.
 */
export function layMoat(
  landmark: string,
  walls: { heights: number[] }[],
  cut: { rings: P2[][]; beds: P2[][] },
  spec: MoatSpec,
  frontH: number,
  backH: number,
  source: string,
  ref: string,
): {
  ground: { landmark: string; cls: 'moat'; ring: P2[]; depth: number; material: string }[];
  surroundings: { kind: 'moat'; source: 'rule'; ref: string; size: number; note: string }[];
  moat: { rings: P2[][]; depthM: number; widthM: number } | null;
} {
  const ground = [...cut.rings, ...cut.beds].map((ring) => ({ landmark, cls: 'moat' as const, ring, depth: spec.depthM, material: 'moat' }));
  for (const wl of walls) wl.heights = wl.heights.map((h) => visibleHeight(h, frontH, backH, spec.depthM));
  const size = cut.rings.reduce((sum, r) => sum + Math.abs(ringArea(r)), 0);
  const note = `a dry moat ${spec.widthM} m wide and ${spec.depthM} m deep along the wall's front (${frontH} m from its bed); edit: ${source}`;
  return {
    ground,
    surroundings: size > 0 ? [{ kind: 'moat', source: 'rule', ref, size: Math.round(size * 10) / 10, note }] : [],
    moat: cut.rings.length ? { rings: cut.rings, depthM: spec.depthM, widthM: spec.widthM } : null,
  };
}

/**
 * A moat band outside a fort whose outline is its wall (P2-006): `gap` m outside the outline and `mw` wide, on the
 * front half only (the river side of a river fort has no moat), off the roads and the water. Moved here from
 * place.ts unchanged (P2-311 round 2, the module size rule).
 */
export function moatOutsideRing(
  landmark: string,
  ring: readonly P2[],
  c: P2,
  front: P2 | null,
  mw: number,
  gap: number,
  depth: number,
  roads: PathsD,
  wet: PathsD,
  source: string,
  ref: string,
): { ground: { landmark: string; cls: 'moat'; ring: P2[]; depth: number; material: string }[]; surroundings: { kind: 'moat'; source: 'rule'; ref: string; size: number; note: string }[] } {
  let band = minus(inflate([toPath(ring)], gap + mw), inflate([toPath(ring)], gap));
  if (front) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of ring) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    const far2 = Math.hypot(x1 - x0, z1 - z0) * 2;
    const side = { x: -front.z, z: front.x };
    const back: P2[] = [
      { x: c.x + side.x * far2, z: c.z + side.z * far2 }, { x: c.x - side.x * far2, z: c.z - side.z * far2 },
      { x: c.x - side.x * far2 - front.x * far2, z: c.z - side.z * far2 - front.z * far2 }, { x: c.x + side.x * far2 - front.x * far2, z: c.z + side.z * far2 - front.z * far2 },
    ];
    band = minus(band, [toPath(back)]);
  }
  if (roads.length) band = minus(band, inflate(unite(roads), 1.5));
  if (wet.length) band = minus(band, inflate(wet, 0.5));
  const rings = outers(band, MIN_RING_M2);
  const size = rings.reduce((sum, r) => sum + Math.abs(ringArea(r)), 0);
  return {
    ground: rings.map((r) => ({ landmark, cls: 'moat' as const, ring: r, depth, material: 'moat' })),
    surroundings: size > 0 ? [{ kind: 'moat', source: 'rule', ref, size: Math.round(size * 10) / 10, note: `a band ${mw} m wide, ${gap} m outside the wall, on the front half (edit: ${source})` }] : [],
  };
}
