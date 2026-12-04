// Plain building masses of the frame tiles (P2-475, flow audit 2026-12-03 C.6): the grey blockout that stands on every
// built up frame tile until its family kit lands. Lots are cut along the road frontage by the area generator's infill
// (infill.ts) in its rough mode, with a profile view made from the zone's family (families.json: frontage, depth,
// setback, floors); each lot becomes one mass: its four corners, a foot under the lowest ground at the lot and a flat
// roof at the family's height over the highest ground. No kit pieces: those come with the map-scale recipe (P2-959)
// and the family kits. The files side is masses.mjs. Pure.
import type { P2 } from '../geom.ts';
import { rngFor } from '../rand.ts';
import type { Family, FamilyId } from './families.ts';
import type { Lot } from './infill.ts';
import type { ProfileView } from './views.ts';
import { floorsFor } from './views.ts';

export const MASSES = {
  /** A lot's front is at most this long (m): a longer front is cut in two. */
  maxFrontM: 60,
  /** The foot of a mass stands this far under the lowest ground at its corners (m), like a shell's sink. */
  sinkM: 0.3,
  /** A mass taller than this over its ground is cut to it (m). */
  maxHeightM: 120,
  /** The far skyline (1 km cells) carries only masses this tall or taller, foot to roof (m); the shells ring all. */
  skylineMinM: 18,
  /** Height over the ground storey per metre of the lot's shorter side, at most. */
  slenderness: 3,
} as const;

/** The family ids in a fixed order: a mass stores its family by index. */
export const MASS_FAMILIES: readonly FamilyId[] = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9'];

/** A profile view for the infill's rough mode from a family: every free frontage of a built up zone is cut into lots. */
export function massView(id: FamilyId, fam: Family): ProfileView {
  const s = fam.sizes;
  return {
    key: `family:${id}`, kind: 'rule', id, archetype: id, mix: [['mass', 1]], floors: s.floors, pmf: [],
    setback: [s.setback_m[0], s.setback_m[1]], frontage: [s.frontage_m[0], s.frontage_m[1]], colours: [],
    wear: 0, shops: false, shopEvery: false, balcony: 0, parapet: 0, continuous: true,
  };
}

/** The depth range of a family's lots for the rough infill (m). */
export function massDepth(fam: Family): [number, number] {
  return [Math.max(4, fam.sizes.depth_m[0]), Math.max(4, fam.sizes.depth_m[1])];
}

export interface Mass {
  /** Lot id (lot/<2x>_<2z>) and family. */
  id: string;
  family: FamilyId;
  /** The four corners in world metres, in the lot's order. */
  ring: P2[];
  /** Foot and roof (world metres). */
  y0: number;
  y1: number;
  floors: number;
  /** Grey shade of the blockout, 0 to 1. */
  shade: number;
}

/**
 * The mass of one lot: floors from the family's quantiles (a draw seeded by the tile and the lot), height the ground
 * storey plus the upper storeys plus the parapet, over the highest ground at the corners; null when the ground is not
 * known at a corner.
 */
export function massOfLot(lot: Lot, id: FamilyId, fam: Family, tile: { tx: number; tz: number }, groundAt: (x: number, z: number) => number): Mass | null {
  const ys = lot.ring.map((p) => groundAt(p.x, p.z));
  const c = lot.ring.reduce((a, p) => ({ x: a.x + p.x / lot.ring.length, z: a.z + p.z / lot.ring.length }), { x: 0, z: 0 });
  ys.push(groundAt(c.x, c.z));
  if (ys.some((y) => !Number.isFinite(y))) return null;
  const r = rngFor(tile.tx, tile.tz, lot.id, 'mass');
  const s = fam.sizes;
  const floors = floorsFor(s.floors, r.next());
  // a lot the ground left thin is no slab tower: at most slenderness times its shorter side over the ground storey
  const [a, b, , d] = lot.ring as [P2, P2, P2, P2];
  const side = Math.min(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(d.x - a.x, d.z - a.z));
  const h = Math.min(MASSES.maxHeightM, s.ground_storey_m + MASSES.slenderness * side, s.ground_storey_m + Math.max(0, floors - 1) * s.storey_m + s.parapet_m);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;
  return { id: lot.id, family: id, ring: lot.ring.map((p) => ({ x: r2(p.x), z: r2(p.z) })), y0: r2(lo - MASSES.sinkM), y1: r2(hi + h), floors, shade: r2(0.36 + 0.14 * r.next()) };
}

/**
 * One tile's record (tile metres from the tile's corner x * size, z * size and the tile origin's y): m = [family index,
 * y0, y1, shade, x0, z0, x1, z1, x2, z2, x3, z3] per mass.
 */
export function tileRecord(masses: readonly Mass[], corner: { x: number; y: number; z: number }): { m: number[][] } {
  const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;
  return {
    m: masses.map((m) => [MASS_FAMILIES.indexOf(m.family), r2(m.y0 - corner.y), r2(m.y1 - corner.y), m.shade, ...m.ring.flatMap((p) => [r2(p.x - corner.x), r2(p.z - corner.z)])]),
  };
}

/** Area of the overlap test: twice the signed area of a ring (positive anticlockwise seen from +Y with x east, z south). */
export function ringArea2(ring: readonly P2[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j] as P2).x * (ring[i] as P2).z - (ring[i] as P2).x * (ring[j] as P2).z;
  return a;
}

/** True when two convex rings overlap by more than a touch (separating axis test with a tolerance in metres). */
export function convexOverlap(a: readonly P2[], b: readonly P2[], tol = 0.05): boolean {
  for (const ring of [a, b]) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i] as P2;
      const q = ring[(i + 1) % ring.length] as P2;
      const nx = q.z - p.z;
      const nz = p.x - q.x;
      const L = Math.hypot(nx, nz) || 1;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const v of a) {
        const d = (v.x * nx + v.z * nz) / L;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const v of b) {
        const d = (v.x * nx + v.z * nz) / L;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (a1 <= b0 + tol || b1 <= a0 + tol) return false;
    }
  }
  return true;
}

/** The interior fill: how the free ground behind the frontage (or a built up tile with no road) is cut into masses. */
export const INTERIOR = {
  /** A lane between two rows of masses (m), and the clear ground kept from any road face or blocked cell (m). */
  laneM: 5,
  clearM: 2.5,
  /** Probe spacing over a candidate (m). */
  probeM: 1.5,
  /** Gap between two masses of one row (m) by family, and the share of cells left empty. */
  gapM: { K1: [0, 0.5], K2: [0.5, 3], K3: [8, 20], K4: [3, 6], K5: [10, 25], K6: [0, 2], K7: [12, 30], K8: [0, 0.6], K9: [6, 20] } as Record<FamilyId, [number, number]>,
  /** K9 (heritage walls and ruins) has no interior fill: its ruins are placed things, only its road walls are masses. */
  skip: { K1: 0.05, K2: 0.1, K3: 0.25, K4: 0.1, K5: 0.45, K6: 0.2, K7: 0.3, K8: 0.05, K9: 1 } as Record<FamilyId, number>,
  /** A front is at most this long inside a block (m), and a row of masses runs at most `crossEveryM` before a lane. */
  maxFrontM: 45,
  crossEveryM: 55,
} as const;

export interface InteriorInput {
  /** The tile's own square (world metres): a lot is kept when its middle lies in it. */
  own: { minX: number; minZ: number; maxX: number; maxZ: number };
  /** The row direction (radians from +X toward +Z): the tile's main road direction. */
  angle: number;
  /** True where a mass may stand (plain ground, clear of roads, walks, water, open land and pads). */
  free: (x: number, z: number) => boolean;
  /** True where a lot or mass already stands. */
  taken: (ring: readonly P2[]) => boolean;
  famAt: (x: number, z: number) => FamilyId | null;
  families: Readonly<Record<string, Family>>;
  tile: { tx: number; tz: number };
}

/**
 * Rows of lots over the free ground of a built up tile, along the tile's main road direction: each row as deep as its
 * family's depth, lanes of `laneM` between the rows, lots along a row by the family's frontage and gap. A lot stands
 * only where every probe point is free and nothing stands yet. Deterministic for a tile. Pure.
 */
export function interiorLots(inp: InteriorInput): Lot[] {
  const { own } = inp;
  const ux = Math.cos(inp.angle);
  const uz = Math.sin(inp.angle);
  const vx = -uz;
  const vz = ux;
  const cx = (own.minX + own.maxX) / 2;
  const cz = (own.minZ + own.maxZ) / 2;
  // the rotated frame covers the square with a margin of half a row
  const R = (own.maxX - own.minX) * 0.75 + 20;
  const r = rngFor(inp.tile.tx, inp.tile.tz, 'interior', 'mass');
  const lots: Lot[] = [];
  const at = (u: number, v: number): P2 => ({ x: cx + ux * u + vx * v, z: cz + uz * u + vz * v });
  const ringFree = (ring: P2[]): boolean => {
    const [a, b, , d] = ring as [P2, P2, P2, P2];
    const nu = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / INTERIOR.probeM));
    const nv = Math.max(2, Math.ceil(Math.hypot(d.x - a.x, d.z - a.z) / INTERIOR.probeM));
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const x = a.x + ((b.x - a.x) * i) / nu + ((d.x - a.x) * j) / nv;
        const z = a.z + ((b.z - a.z) * i) / nu + ((d.z - a.z) * j) / nv;
        if (!inp.free(x, z)) return false;
      }
    }
    return !inp.taken(ring);
  };
  const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;
  let v = -R;
  while (v < R) {
    const fam0 = inp.famAt(at(0, v).x, at(0, v).z) ?? 'K2';
    const f0 = inp.families[fam0] as Family;
    const depth = Math.max(6, r.range(f0.sizes.depth_m[0], Math.min(f0.sizes.depth_m[1], 40)));
    let u = -R + r.range(0, 6);
    let run = 0;
    while (u < R) {
      if (run >= INTERIOR.crossEveryM) {
        u += INTERIOR.laneM;
        run = 0;
      }
      const p = at(u, v + depth / 2);
      const fam = inp.famAt(p.x, p.z);
      if (!fam) {
        u += 8;
        continue;
      }
      const f = inp.families[fam] as Family;
      const front = Math.max(3, r.range(f.sizes.frontage_m[0], Math.min(f.sizes.frontage_m[1], INTERIOR.maxFrontM)));
      const gap = r.range(INTERIOR.gapM[fam][0], INTERIOR.gapM[fam][1]);
      const skip = r.chance(INTERIOR.skip[fam]);
      const ring = [at(u, v), at(u + front, v), at(u + front, v + depth), at(u, v + depth)].map((q) => ({ x: r2(q.x), z: r2(q.z) }));
      const mx = (ring[0]!.x + ring[2]!.x) / 2;
      const mz = (ring[0]!.z + ring[2]!.z) / 2;
      if (!skip && mx >= own.minX && mx < own.maxX && mz >= own.minZ && mz < own.maxZ && ringFree(ring)) {
        lots.push({ id: `lot/i${Math.round(mx * 2)}_${Math.round(mz * 2)}`, ring, area: r2(front * depth), profile: `family:${fam}`, edge: 'interior', widthM: r2(front), depthM: r2(depth) });
        u += front + gap;
        run += front + gap;
      } else {
        u += skip ? front + gap : 2;
        run = 0;
      }
    }
    v += depth + INTERIOR.laneM;
  }
  return lots;
}

/** The main road direction of a set of polylines (length weighted, modulo a right angle), radians. */
export function mainAngle(lines: readonly (readonly P2[])[]): number {
  let sx = 0;
  let sz = 0;
  for (const pts of lines) {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1] as P2;
      const b = pts[k] as P2;
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 1e-6) continue;
      const t = Math.atan2(b.z - a.z, b.x - a.x) * 4;
      sx += Math.cos(t) * L;
      sz += Math.sin(t) * L;
    }
  }
  return sx === 0 && sz === 0 ? 0 : Math.atan2(sz, sx) / 4;
}

/**
 * The solid of one tile's mass records (masses.mjs layout) in world metres for the far ring (tools/bake/lod/build.ts):
 * per mass four walls and a flat roof, 20 vertices and 10 triangles. `corner` is the tile corner and origin y; masses
 * lower than `minHeightM` (foot to roof) are left out (the skyline keeps only the tall ones). `code` (P2-1009) is the far
 * ring's wall colour per vertex, two floats a vertex like a shell's UV2 (x: 0xRRGGBB): the mass's sRGB grey shade, so
 * the far masses read the same mid grey as the near ones, not the stand-in cream.
 */
export function massSolids(list: readonly (readonly number[])[], corner: { x: number; y: number; z: number }, minHeightM = 0): { pos: Float32Array; idx: Uint32Array; code: Float32Array } {
  const ok = list.filter((m) => m.length >= 12 && (m[2] as number) - (m[1] as number) >= minHeightM);
  const pos = new Float32Array(ok.length * 20 * 3);
  const idx = new Uint32Array(ok.length * 30);
  const code = new Float32Array(ok.length * 20 * 2);
  let v = 0;
  let t = 0;
  for (const m of ok) {
    const g = Math.max(0, Math.min(255, Math.round((m[3] as number) * 255)));
    code.fill((g << 16) | (g << 8) | g, v * 2, (v + 20) * 2);
    const y0 = (m[1] as number) + corner.y;
    const y1 = (m[2] as number) + corner.y;
    const xz = [0, 1, 2, 3].map((k) => [(m[4 + 2 * k] as number) + corner.x, (m[5 + 2 * k] as number) + corner.z] as [number, number]);
    const put = (x: number, y: number, z: number): number => {
      pos[v * 3] = x;
      pos[v * 3 + 1] = y;
      pos[v * 3 + 2] = z;
      return v++;
    };
    for (let k = 0; k < 4; k++) {
      const [ax, az] = xz[k] as [number, number];
      const [bx, bz] = xz[(k + 1) % 4] as [number, number];
      const a0 = put(ax, y0, az);
      const b0 = put(bx, y0, bz);
      const b1 = put(bx, y1, bz);
      const a1 = put(ax, y1, az);
      idx.set([a0, b0, b1, a0, b1, a1], t);
      t += 6;
    }
    const r = xz.map(([x, z]) => put(x, y1, z));
    idx.set([r[0] as number, r[1] as number, r[2] as number, r[0] as number, r[2] as number, r[3] as number], t);
    t += 6;
  }
  return { pos, idx, code };
}
