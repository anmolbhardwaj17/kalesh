// Ground gaps inside the map edge (P2-192): every point inside the edge has a drawn face and a collider face under
// it. The check reads the written tiles: every face that looks up, drawn and collider apart, is rastered on a 0.5 m
// grid of the world (a face may hang over its tile's edge, so it marks every tile it reaches), and a grid point
// inside the edge that no face covers is a gap: a hole to fall through or to see through. A face covers a point
// within 5 cm of it in plan, so hairlines between two meshes (float rounding at a shared edge) do not count.
// Why: the frame bake 1f0fbd44d11e6c had a crack 1.3 m wide and 250 m long by NH-48 with every gate green (P2-200).
import type { P2 } from '../geom.ts';

/** Grid step (m). A gap this wide or wider is always seen; a narrower one when a grid point falls in it. */
export const GAP_CELL_M = 0.5;
/** A face covers a grid point this near it in plan (m). */
export const GAP_TOL_M = 0.05;

export type GapLayer = 'drawn' | 'collider';

export interface GapSite {
  /** Grid points of the site (joined across tile lines). */
  points: number;
  areaM2: number;
  /** Its box and its first point, world metres. */
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  at: [number, number];
  /** What is missing there: the collider, the drawn face or both. */
  missing: 'both' | 'collider' | 'drawn';
  tile: string;
}

export interface GapResult {
  cellM: number;
  tolM: number;
  /** Grid points inside the edge. */
  inside: number;
  /** Grid points inside the edge with no collider face, with no drawn face, with either missing. */
  noCollider: number;
  noDrawn: number;
  points: number;
  areaM2: number;
  /** Tile squares that reach inside the edge and have no tile file. */
  missingTiles: string[];
  /** The gaps as joined sites, the largest first (the first 40). */
  sites: GapSite[];
  siteCount: number;
}

/** The coverage of a tile set on the world grid: one bit per grid point and layer, kept per tile. */
export class GapRaster {
  readonly size: number;
  readonly n: number;
  private readonly bits = new Map<string, [Uint8Array, Uint8Array]>();

  constructor(tileSize: number) {
    this.size = tileSize;
    this.n = Math.round(tileSize / GAP_CELL_M);
  }

  /** A tile of the set (its grid exists even when no face reaches it). */
  addTile(tx: number, tz: number): void {
    const key = `${tx}_${tz}`;
    if (!this.bits.has(key)) this.bits.set(key, [new Uint8Array(Math.ceil((this.n * this.n) / 8)), new Uint8Array(Math.ceil((this.n * this.n) / 8))]);
  }

  has(tx: number, tz: number): boolean {
    return this.bits.has(`${tx}_${tz}`);
  }

  /** One face in world metres (plan only matters, with the turning sense: only a face whose front looks up counts). */
  addFace(layer: GapLayer, x0: number, z0: number, x1: number, z1: number, x2: number, z2: number): void {
    // front face up: clockwise seen from above in (x, z) with z south, as tile/checks.ts TriSet reads it
    const ny = -((z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0));
    if (!(ny > 0)) return;
    const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
    const ad = Math.abs(den);
    if (ad < 1e-9) return;
    // barycentric a is the distance from the edge opposite its corner over the height on that edge: -tol metres is -tol * |edge| / |den|
    const ta = (-GAP_TOL_M * Math.hypot(x1 - x2, z1 - z2)) / ad;
    const tb = (-GAP_TOL_M * Math.hypot(x0 - x2, z0 - z2)) / ad;
    const tc = (-GAP_TOL_M * Math.hypot(x0 - x1, z0 - z1)) / ad;
    const minX = Math.min(x0, x1, x2) - GAP_TOL_M;
    const maxX = Math.max(x0, x1, x2) + GAP_TOL_M;
    const minZ = Math.min(z0, z1, z2) - GAP_TOL_M;
    const maxZ = Math.max(z0, z1, z2) + GAP_TOL_M;
    const S = this.size;
    const n = this.n;
    const li = layer === 'drawn' ? 0 : 1;
    for (let tx = Math.floor(minX / S); tx <= Math.floor(maxX / S); tx++) {
      for (let tz = Math.floor(minZ / S); tz <= Math.floor(maxZ / S); tz++) {
        const pair = this.bits.get(`${tx}_${tz}`);
        if (!pair) continue;
        const dst = pair[li] as Uint8Array;
        const bx = tx * S;
        const bz = tz * S;
        const i0 = Math.max(0, Math.ceil((minX - bx) / GAP_CELL_M - 0.5));
        const i1 = Math.min(n - 1, Math.floor((maxX - bx) / GAP_CELL_M - 0.5));
        const j0 = Math.max(0, Math.ceil((minZ - bz) / GAP_CELL_M - 0.5));
        const j1 = Math.min(n - 1, Math.floor((maxZ - bz) / GAP_CELL_M - 0.5));
        for (let j = j0; j <= j1; j++) {
          const z = bz + (j + 0.5) * GAP_CELL_M;
          for (let i = i0; i <= i1; i++) {
            const x = bx + (i + 0.5) * GAP_CELL_M;
            const a = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
            if (a < ta) continue;
            const b = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
            if (b < tb || 1 - a - b < tc) continue;
            const k = j * n + i;
            dst[k >> 3] = (dst[k >> 3] as number) | (1 << (k & 7));
          }
        }
      }
    }
  }

  /** The faces of a mesh (x, y, z per vertex from `origin`, three indices per face). */
  addMesh(layer: GapLayer, pos: ArrayLike<number>, idx: ArrayLike<number>, origin: readonly [number, number, number]): void {
    const ox = origin[0];
    const oz = origin[2];
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const a = (idx[k] as number) * 3;
      const b = (idx[k + 1] as number) * 3;
      const c = (idx[k + 2] as number) * 3;
      this.addFace(layer, (pos[a] as number) + ox, (pos[a + 2] as number) + oz, (pos[b] as number) + ox, (pos[b + 2] as number) + oz, (pos[c] as number) + ox, (pos[c + 2] as number) + oz);
    }
  }

  /** Collider faces (nine numbers per face from `origin`). */
  addColliderFaces(faces: ArrayLike<number>, origin: readonly [number, number, number]): void {
    const ox = origin[0];
    const oz = origin[2];
    for (let k = 0; k + 8 < faces.length; k += 9) this.addFace('collider', (faces[k] as number) + ox, (faces[k + 2] as number) + oz, (faces[k + 3] as number) + ox, (faces[k + 5] as number) + oz, (faces[k + 6] as number) + ox, (faces[k + 8] as number) + oz);
  }

  /** Grid indices (j * n + i) of one tile that lack a drawn face or a collider face (P2-552: holes two tile sets share). */
  lacking(tx: number, tz: number): Set<number> {
    const out = new Set<number>();
    const pair = this.bits.get(`${tx}_${tz}`);
    for (let k = 0; k < this.n * this.n; k++) {
      const bit = 1 << (k & 7);
      if (!pair || ((pair[0][k >> 3] as number) & bit) === 0 || ((pair[1][k >> 3] as number) & bit) === 0) out.add(k);
    }
    return out;
  }

  /** The gaps inside a ring (world metres). */
  gaps(ring: readonly P2[]): GapResult {
    const S = this.size;
    const n = this.n;
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const p of ring) {
      box.minX = Math.min(box.minX, p.x);
      box.maxX = Math.max(box.maxX, p.x);
      box.minZ = Math.min(box.minZ, p.z);
      box.maxZ = Math.max(box.maxZ, p.z);
    }
    // the ring's crossings of a row, sorted: inside between the 1st and the 2nd, the 3rd and the 4th
    const crossings = (z: number): number[] => {
      const xs: number[] = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i] as P2;
        const b = ring[j] as P2;
        if (a.z > z !== b.z > z) xs.push(((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x);
      }
      return xs.sort((p, q) => p - q);
    };
    const res: GapResult = { cellM: GAP_CELL_M, tolM: GAP_TOL_M, inside: 0, noCollider: 0, noDrawn: 0, points: 0, areaM2: 0, missingTiles: [], sites: [], siteCount: 0 };
    // gap points by world grid key, 1 no collider, 2 no drawn face
    const gap = new Map<number, number>();
    const W = 1 << 21;
    const keyOf = (gi: number, gj: number): number => (gi + W / 2) * W + (gj + W / 2);
    for (let tz = Math.floor(box.minZ / S); tz <= Math.floor(box.maxZ / S); tz++) {
      for (let tx = Math.floor(box.minX / S); tx <= Math.floor(box.maxX / S); tx++) {
        const pair = this.bits.get(`${tx}_${tz}`);
        const bx = tx * S;
        const bz = tz * S;
        let insideHere = 0;
        for (let j = 0; j < n; j++) {
          const z = bz + (j + 0.5) * GAP_CELL_M;
          const xs = crossings(z);
          for (let q = 0; q + 1 < xs.length; q += 2) {
            const i0 = Math.max(0, Math.ceil(((xs[q] as number) - bx) / GAP_CELL_M - 0.5));
            const i1 = Math.min(n - 1, Math.ceil(((xs[q + 1] as number) - bx) / GAP_CELL_M - 0.5) - 1);
            if (i1 < i0) continue;
            insideHere += i1 - i0 + 1;
            if (!pair) continue;
            const d = pair[0] as Uint8Array;
            const c = pair[1] as Uint8Array;
            for (let i = i0; i <= i1; i++) {
              const k = j * n + i;
              const bit = 1 << (k & 7);
              const hasD = ((d[k >> 3] as number) & bit) !== 0;
              const hasC = ((c[k >> 3] as number) & bit) !== 0;
              if (hasD && hasC) continue;
              if (!hasC) res.noCollider++;
              if (!hasD) res.noDrawn++;
              gap.set(keyOf(tx * n + i, tz * n + j), (hasC ? 0 : 1) | (hasD ? 0 : 2));
            }
          }
        }
        res.inside += insideHere;
        if (!pair && insideHere > 0) res.missingTiles.push(`${tx}_${tz}`);
      }
    }
    res.points = gap.size;
    res.areaM2 = Math.round(gap.size * GAP_CELL_M * GAP_CELL_M * 100) / 100;
    // joined sites (8 neighbours), in grid order so the list is the same on every run
    const keys = [...gap.keys()].sort((a, b) => a - b);
    const seen = new Set<number>();
    const sites: GapSite[] = [];
    for (const k0 of keys) {
      if (seen.has(k0)) continue;
      seen.add(k0);
      const stack = [k0];
      let points = 0;
      let kinds = 0;
      let minI = Infinity, maxI = -Infinity, minJ = Infinity, maxJ = -Infinity;
      while (stack.length) {
        const k = stack.pop() as number;
        const gi = Math.floor(k / W) - W / 2;
        const gj = (k % W) - W / 2;
        points++;
        kinds |= gap.get(k) as number;
        minI = Math.min(minI, gi);
        maxI = Math.max(maxI, gi);
        minJ = Math.min(minJ, gj);
        maxJ = Math.max(maxJ, gj);
        for (let di = -1; di <= 1; di++) {
          for (let dj = -1; dj <= 1; dj++) {
            const q = keyOf(gi + di, gj + dj);
            if (seen.has(q) || !gap.has(q)) continue;
            seen.add(q);
            stack.push(q);
          }
        }
      }
      const gi0 = Math.floor(k0 / W) - W / 2;
      const gj0 = (k0 % W) - W / 2;
      const w = (g: number): number => Math.round((g + 0.5) * GAP_CELL_M * 100) / 100;
      sites.push({ points, areaM2: Math.round(points * GAP_CELL_M * GAP_CELL_M * 100) / 100, minX: w(minI), minZ: w(minJ), maxX: w(maxI), maxZ: w(maxJ), at: [w(gi0), w(gj0)], missing: kinds === 3 ? 'both' : kinds === 1 ? 'collider' : 'drawn', tile: `${Math.floor(gi0 / n)}_${Math.floor(gj0 / n)}` });
    }
    res.siteCount = sites.length;
    res.sites = sites.sort((a, b) => b.points - a.points || a.at[0] - b.at[0] || a.at[1] - b.at[1]).slice(0, 40);
    return res;
  }
}
