// The backdrop band past the map's edge (P2-1019, ROAD_RULES.md section 19.2, harness/design/map/roads/edge.json
// `ring`): its outline, the warp carried on past the edge, and the ground class map (built up, green, water, sand)
// of its ground skirt. Pure: tools/bake/lod/build.ts reads edge.json, warp.json and the ring's OSM areas
// (tools/bake/sources/ringareas.ts) and writes the skirt cells.
//
// Positions: the design files' game km (x east, y north, from India Gate) and world metres (x = km * 1000 + offset x,
// z = -km * 1000 + offset z: block metres plus the composite's offset). No mirror anywhere.

type P2 = [number, number];

// ---- the ring outline

export interface EdgeRing {
  polygon: P2[];
  stretches: { name: string; what: string; ringKm: number; p: P2[] }[];
  ring: { climbOutCorridors: { ref: string; p: P2[] }[] };
}

/** One part of the band: a stretch of the edge with its width, or a climb-out wedge (a triangle). */
export interface RingPart {
  name: string;
  kind: 'stretch' | 'wedge';
  ringKm: number;
  p: P2[];
}

export function ringParts(edge: EdgeRing): RingPart[] {
  return [
    ...edge.stretches.map((s) => ({ name: s.name, kind: 'stretch' as const, ringKm: s.ringKm, p: s.p })),
    ...edge.ring.climbOutCorridors.map((c) => ({ name: `climb-out ${c.ref}`, kind: 'wedge' as const, ringKm: 0, p: c.p })),
  ];
}

function segDist(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

export function lineDist(p: P2, line: readonly P2[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < line.length; i++) d = Math.min(d, segDist(p, line[i] as P2, line[i + 1] as P2));
  return d;
}

export function inPolygon(p: P2, ring: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as P2, b = ring[j] as P2;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/**
 * How far a game km point lies past one part's outer rim (km; 0 or less is inside the part's reach): a stretch reaches
 * ringKm from its line, a wedge is its triangle.
 */
export function partOvershoot(p: P2, part: RingPart): number {
  if (part.kind === 'stretch') return lineDist(p, part.p) - part.ringKm;
  return inPolygon(p, part.p) ? 0 : lineDist(p, [...part.p, part.p[0] as P2]);
}

/** The band at a game km point: the part it belongs to (the one it lies deepest in) and how far past the rim it is. */
export interface RingAt {
  inside: boolean;
  part: number;
  overshootKm: number;
}

export function ringAt(p: P2, parts: readonly RingPart[], polygon: readonly P2[]): RingAt {
  let best = Infinity, bi = -1;
  for (let i = 0; i < parts.length; i++) {
    const o = partOvershoot(p, parts[i] as RingPart);
    // a wedge point that is also in a stretch's reach belongs to the stretch (the wedge is the part past it)
    const key = (parts[i] as RingPart).kind === 'wedge' && o <= 0 ? -1e-9 : o;
    if (key < best) { best = key; bi = i; }
  }
  const over = Math.max(best, -1e9);
  return { inside: over <= 0 && !inPolygon(p, polygon), part: bi, overshootKm: over };
}

// ---- the warp carried on past the edge

export interface GameToReal {
  gameToReal(q: readonly [number, number]): [number, number] | null;
}

/**
 * Game km to real km everywhere: the warp where it has data, and past the end of its game image the shift it has at
 * the last point it covers on the line from India Gate (the shift is held along each ray). The warp's outer points
 * carry a smooth mean shift, so the held shift is smooth too and the map never folds there (warpFold checks it).
 */
export function extendedGameToReal(warp: GameToReal): (q: readonly [number, number]) => [number, number] {
  const cache = new Map<string, [number, number]>();
  return (q) => {
    const direct = warp.gameToReal(q);
    if (direct) return direct;
    // the ray from India Gate: bisection for the last covered point
    const k = `${Math.atan2(q[1], q[0]).toFixed(5)}`;
    let shift = cache.get(k);
    if (!shift) {
      const r = Math.hypot(q[0], q[1]);
      const ux = q[0] / r, uy = q[1] / r;
      let lo = 0, hi = r;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (warp.gameToReal([ux * mid, uy * mid])) lo = mid;
        else hi = mid;
      }
      const b: P2 = [ux * lo, uy * lo];
      const rb = warp.gameToReal(b) as [number, number];
      shift = [rb[0] - b[0], rb[1] - b[1]];
      cache.set(k, shift);
    }
    return [q[0] + shift[0], q[1] + shift[1]];
  };
}

/**
 * The fold check of a game to real map over a grid of game km points: the smallest Jacobian determinant of its
 * central differences (1 for no change, 0 or less is a fold) and where it is.
 */
export function warpFold(f: (q: readonly [number, number]) => [number, number], pts: readonly P2[], h = 0.05): { minDet: number; at: P2 | null } {
  let minDet = Infinity, at: P2 | null = null;
  for (const q of pts) {
    const ax = f([q[0] + h, q[1]]), bx = f([q[0] - h, q[1]]), ay = f([q[0], q[1] + h]), by = f([q[0], q[1] - h]);
    const det = (((ax[0] - bx[0]) / (2 * h)) * ((ay[1] - by[1]) / (2 * h))) - (((ax[1] - bx[1]) / (2 * h)) * ((ay[0] - by[0]) / (2 * h)));
    if (det < minDet) { minDet = det; at = [q[0], q[1]]; }
  }
  return { minDet, at };
}

// ---- the ground class map

export const CLASS_NONE = 0;
export const CLASS_BUILT = 1;
export const CLASS_GREEN = 2;
export const CLASS_WATER = 3;
export const CLASS_SAND = 4;
export const CLASS_NAMES: Record<number, string> = { [CLASS_BUILT]: 'built', [CLASS_GREEN]: 'green', [CLASS_WATER]: 'water', [CLASS_SAND]: 'sand' };
/** A class with a higher rank wins where areas overlap: a sand bar in the river, a pond in a field, a park in a colony. */
export const CLASS_RANK: Record<number, number> = { [CLASS_NONE]: 0, [CLASS_BUILT]: 1, [CLASS_GREEN]: 2, [CLASS_WATER]: 3, [CLASS_SAND]: 4 };
/** Where OSM has no area the band is built up: the ring is the edge of Delhi, Noida, Ghaziabad and Gurugram. */
export const CLASS_DEFAULT = CLASS_BUILT;

/** The class of an OSM area by its tags, CLASS_NONE when it says nothing about the ground. */
export function classOfTags(t: Record<string, string | undefined>): number {
  const n = t.natural, l = t.landuse, w = t.waterway, le = t.leisure;
  if (n === 'sand' || n === 'beach' || n === 'bare_rock' || n === 'scree' || l === 'quarry') return CLASS_SAND;
  if (n === 'water' || w === 'riverbank' || w === 'dock' || l === 'reservoir' || l === 'basin' || t.water !== undefined) return CLASS_WATER;
  if (n === 'wood' || n === 'scrub' || n === 'grassland' || n === 'heath' || n === 'wetland' ||
    l === 'forest' || l === 'grass' || l === 'meadow' || l === 'farmland' || l === 'orchard' || l === 'plant_nursery' || l === 'village_green' ||
    l === 'recreation_ground' || l === 'cemetery' || l === 'greenfield' || le === 'park' || le === 'golf_course' || le === 'garden' || le === 'nature_reserve') return CLASS_GREEN;
  if (l === 'residential' || l === 'commercial' || l === 'industrial' || l === 'retail' || l === 'construction' || l === 'railway' ||
    l === 'military' || l === 'garages' || l === 'brownfield' || l === 'institutional' || l === 'education' || t.aeroway === 'aerodrome') return CLASS_BUILT;
  return CLASS_NONE;
}

/** A raster of the class over a box of real km (cell (i, j) covers x0 + i c .. and y0 + j c ..; y north). */
export class ClassGrid {
  readonly x0: number;
  readonly y0: number;
  readonly c: number;
  readonly nx: number;
  readonly ny: number;
  readonly v: Uint8Array;
  constructor(x0: number, y0: number, c: number, nx: number, ny: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.c = c;
    this.nx = nx;
    this.ny = ny;
    this.v = new Uint8Array(nx * ny);
  }

  /** Fills an area (outer rings and holes, real km; even-odd over all its rings) with `cls` where it outranks. */
  fill(rings: readonly (readonly P2[])[], cls: number): void {
    let ymin = Infinity, ymax = -Infinity;
    for (const r of rings) for (const p of r) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const j0 = Math.max(0, Math.ceil((ymin - this.y0) / this.c - 0.5)), j1 = Math.min(this.ny - 1, Math.floor((ymax - this.y0) / this.c - 0.5));
    const rank = CLASS_RANK[cls] as number;
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const y = this.y0 + (j + 0.5) * this.c;
      xs.length = 0;
      for (const r of rings) {
        for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
          const a = r[i] as P2, b = r[k] as P2;
          if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let s = 0; s + 1 < xs.length; s += 2) {
        const i0 = Math.max(0, Math.ceil(((xs[s] as number) - this.x0) / this.c - 0.5)), i1 = Math.min(this.nx - 1, Math.floor(((xs[s + 1] as number) - this.x0) / this.c - 0.5));
        for (let i = i0; i <= i1; i++) {
          const k = j * this.nx + i;
          if ((CLASS_RANK[this.v[k] as number] as number) < rank) this.v[k] = cls;
        }
      }
    }
  }

  /** The class at a real km point (CLASS_DEFAULT where no area says, or outside the raster). */
  at(p: readonly [number, number]): number {
    const i = Math.floor((p[0] - this.x0) / this.c), j = Math.floor((p[1] - this.y0) / this.c);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return CLASS_DEFAULT;
    const v = this.v[j * this.nx + i] as number;
    return v === CLASS_NONE ? CLASS_DEFAULT : v;
  }
}

/** The exact class of a real km point from the areas themselves (the check's truth, not the raster). */
export function classOfAreas(p: P2, areas: readonly { cls: number; rings: P2[][]; box: [number, number, number, number] }[]): number {
  let best = CLASS_NONE;
  for (const a of areas) {
    if (p[0] < a.box[0] || p[0] > a.box[2] || p[1] < a.box[1] || p[1] > a.box[3]) continue;
    if ((CLASS_RANK[a.cls] as number) <= (CLASS_RANK[best] as number)) continue;
    let inside = false;
    for (const r of a.rings) if (inPolygon(p, r)) inside = !inside;
    if (inside) best = a.cls;
  }
  return best === CLASS_NONE ? CLASS_DEFAULT : best;
}

type V3 = [number, number, number];
const srgb = (l: number): number => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
/**
 * A vertex colour that far_lod.gdshader draws as the near ground's class colour: the shader takes a vertex colour to
 * linear and times `gain` (0.78), the bare ground's class colour (ground_class.gdshaderinc: pow 2.2) to linear
 * and times gc_gain (0.55); so the band's ground reads in the same tone as the far ground inside the edge.
 */
export function bandRgb(gc: V3, gain = 0.78, gcGain = 0.55): V3 {
  return gc.map((c) => Math.round(Math.min(1, srgb((c ** 2.2 * gcGain) / gain)) * 255)) as V3;
}
/** The band's colours per class: built from the near ground's built class, green its lawn and dry grass between,
 * sand its river sand; water the far rings' water (KIND_RGB of farlod.ts, the same as inside the edge). */
export const CLASS_RGB: Record<number, V3> = {
  [CLASS_BUILT]: bandRgb([0.55, 0.49, 0.4]),
  [CLASS_GREEN]: bandRgb([0.5, 0.49, 0.33]),
  [CLASS_WATER]: [70, 86, 80],
  [CLASS_SAND]: bandRgb([0.64, 0.59, 0.49]),
};
export function classOfRgb(c: readonly number[]): number {
  for (const k of [CLASS_BUILT, CLASS_GREEN, CLASS_WATER, CLASS_SAND]) {
    const r = CLASS_RGB[k] as V3;
    if (r[0] === c[0] && r[1] === c[1] && r[2] === c[2]) return k;
  }
  return CLASS_NONE;
}
