// The built lanes of a tile folder as one searchable set (P2-193): every lane and junction path of every tile, in
// world metres, in a grid of segments. The edge layer (edges.ts) asks it where a road is near a closure and where a
// lane crosses a barrier or the map edge; the reach check (edgechecks.ts) walks its links. Pure.

export interface BuiltLane {
  id: string;
  kind: 'lane' | 'path';
  /** The lane or junction path this piece is a part of, and its number along it. */
  of: string;
  part: number;
  /** A lane both ways (the one lane of a narrow street): `back` lists what follows at its near end. */
  both: boolean;
  cls: string;
  widthM: number;
  layer: number;
  modes: string[];
  next: string[];
  back: string[];
  /** x, y, z per point in world metres, in the direction of travel. */
  pts: number[];
}

export interface LaneHit {
  lane: number;
  seg: number;
  /** The point on the lane nearest the query (or the crossing), world metres. */
  x: number;
  y: number;
  z: number;
  d: number;
  /** Unit direction of travel of that segment. */
  dx: number;
  dz: number;
}

const CELL = 25;
const key = (i: number, j: number): string => `${i},${j}`;

export class LaneGrid {
  readonly lanes: BuiltLane[];
  private cells = new Map<string, number[]>();

  constructor(lanes: BuiltLane[]) {
    this.lanes = lanes;
    lanes.forEach((l, li) => {
      const n = l.pts.length / 3;
      for (let s = 0; s + 1 < n; s++) {
        const ax = l.pts[s * 3] as number;
        const az = l.pts[s * 3 + 2] as number;
        const bx = l.pts[s * 3 + 3] as number;
        const bz = l.pts[s * 3 + 5] as number;
        for (let i = Math.floor(Math.min(ax, bx) / CELL); i <= Math.floor(Math.max(ax, bx) / CELL); i++) {
          for (let j = Math.floor(Math.min(az, bz) / CELL); j <= Math.floor(Math.max(az, bz) / CELL); j++) {
            const k = key(i, j);
            let c = this.cells.get(k);
            if (!c) this.cells.set(k, (c = []));
            c.push(li, s);
          }
        }
      }
    });
  }

  private segs(minX: number, minZ: number, maxX: number, maxZ: number): [number, number][] {
    const out: [number, number][] = [];
    const seen = new Set<number>();
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++) {
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const c = this.cells.get(key(i, j));
        if (!c) continue;
        for (let k = 0; k < c.length; k += 2) {
          const li = c[k] as number;
          const s = c[k + 1] as number;
          const id = li * 4096 + s;
          if (seen.has(id)) continue;
          seen.add(id);
          out.push([li, s]);
        }
      }
    }
    return out;
  }

  private seg(li: number, s: number): { ax: number; ay: number; az: number; bx: number; by: number; bz: number } {
    const p = (this.lanes[li] as BuiltLane).pts;
    return { ax: p[s * 3] as number, ay: p[s * 3 + 1] as number, az: p[s * 3 + 2] as number, bx: p[s * 3 + 3] as number, by: p[s * 3 + 4] as number, bz: p[s * 3 + 5] as number };
  }

  /** The nearest point of every lane segment within r of (x, z), nearest first, one hit per lane. */
  near(x: number, z: number, r: number): LaneHit[] {
    const best = new Map<number, LaneHit>();
    for (const [li, s] of this.segs(x - r, z - r, x + r, z + r)) {
      const g = this.seg(li, s);
      const vx = g.bx - g.ax;
      const vz = g.bz - g.az;
      const L2 = vx * vx + vz * vz;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - g.ax) * vx + (z - g.az) * vz) / L2)) : 0;
      const px = g.ax + vx * t;
      const pz = g.az + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d > r) continue;
      const old = best.get(li);
      if (old && old.d <= d) continue;
      const L = Math.sqrt(L2) || 1;
      best.set(li, { lane: li, seg: s, x: px, y: g.ay + (g.by - g.ay) * t, z: pz, d, dx: vx / L, dz: vz / L });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }

  /** Every lane segment the segment a to b crosses, with the crossing point (one hit per lane and segment). */
  crossings(ax: number, az: number, bx: number, bz: number): LaneHit[] {
    const out: LaneHit[] = [];
    for (const [li, s] of this.segs(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) {
      const g = this.seg(li, s);
      const rx = bx - ax;
      const rz = bz - az;
      const sx = g.bx - g.ax;
      const sz = g.bz - g.az;
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = g.ax - ax;
      const qz = g.az - az;
      const t = (qx * sz - qz * sx) / den;
      const u = (qx * rz - qz * rx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const L = Math.hypot(sx, sz) || 1;
      out.push({ lane: li, seg: s, x: ax + rx * t, y: g.ay + (g.by - g.ay) * u, z: az + rz * t, d: t * Math.hypot(rx, rz), dx: sx / L, dz: sz / L });
    }
    return out.sort((p, q) => p.d - q.d);
  }
}

/** The lanes of decoded tiles in world metres (tile lane points are metres from the tile origin). */
export function worldLanes(tiles: Iterable<{ origin: [number, number, number]; lanes?: { id: string; kind: 'lane' | 'path'; of?: string; part?: number; cls: string; widthM: number; layer: number; modes?: string[]; next: string[]; back?: string[]; pts: number[] }[] }>): BuiltLane[] {
  const out: BuiltLane[] = [];
  for (const t of tiles) {
    const [ox, oy, oz] = t.origin;
    for (const l of t.lanes ?? []) {
      const pts = l.pts.map((v, i) => Math.round((v + (i % 3 === 0 ? ox : i % 3 === 1 ? oy : oz)) * 1000) / 1000);
      out.push({ id: l.id, kind: l.kind, of: l.of ?? l.id, part: l.part ?? 0, both: l.back !== undefined, cls: l.cls, widthM: l.widthM, layer: l.layer, modes: l.modes ?? ['car', 'auto', 'two_wheeler', 'cycle', 'foot'], next: l.next, back: l.back ?? [], pts });
    }
  }
  return out;
}
