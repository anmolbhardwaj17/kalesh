// Golden street dressing at fixed places (P2-160): the things a blueprint pins to one place (layPoints) and the Chowk
// median's planted beds (layBeds), laid before the recipes of dressing.ts. Pure: the plot pass gives the fit.
import type { BedSpec, DressData, Edge, FitFn, Placement, PointEntry, Try, XZ } from './dressing.ts';
import { Line, R2_A, R2_B, hashStr, rng, yawOf } from './dressing.ts';

/** A compass heading (degrees, 0 north, 90 east) as a world direction (x east, z south). */
export const dirOf = (h: number): XZ => [Math.sin((h * Math.PI) / 180), -Math.cos((h * Math.PI) / 180)];

/**
 * The things at blueprint points (P2-160): each member at the nearest place round its point (a spiral of tries 0.3 m
 * apart out to `r`) where it fits on one of its sets, its front to the heading with a seeded turn inside `jitter`.
 * A member that finds no place is left out (the placement report counts it against the blueprint).
 */
export function layPoints(points: PointEntry[], data: DressData, fit: FitFn, seed: number): Placement[] {
  const out: Placement[] = [];
  for (const pt of points) {
    const kind = data.kinds[pt.kind];
    if (!kind) continue;
    const r = rng(hashStr(`point:${pt.id}`) ^ seed);
    const n = pt.n ?? 1;
    const [ax, az] = dirOf(pt.along ?? 0);
    let s = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) s += pt.step ? pt.step[0] + r() * (pt.step[1] - pt.step[0]) : 1.5;
      const bx = pt.at[0] + ax * s;
      const bz = pt.at[1] + az * s;
      const h = pt.head === undefined ? r() * 360 : pt.head + (r() * 2 - 1) * (pt.jitter ?? 0);
      const [fx, fz] = dirOf(h);
      const sc = pt.scale ? pt.scale[0] + r() * (pt.scale[1] - pt.scale[0]) : 1;
      const hu = kind.half[0] * sc;
      const hv = kind.half[1] * sc;
      const R = pt.r ?? 3;
      let done = false;
      for (let rad = 0; rad <= R + 1e-6 && !done; rad += 0.3) {
        const m = rad < 1e-6 ? 1 : Math.ceil((2 * Math.PI * rad) / 0.4);
        const a0 = r() * Math.PI * 2;
        for (let k = 0; k < m && !done; k++) {
          const x = bx + Math.cos(a0 + (k * 2 * Math.PI) / m) * rad;
          const z = bz + Math.sin(a0 + (k * 2 * Math.PI) / m) * rad;
          for (const set of pt.set) {
            const t: Try = { kind: pt.kind, edge: `${set}:point`, x, z, fx, fz, hu, hv, ex: x, ez: z, nx: 0, nz: 0, keep: 0 };
            if (!fit(t, true)) continue;
            if (kind.on) out.push({ k: kind.on, x, z, yaw: yawOf(fx, fz), s: sc, area: pt.area, cls: kind.on, edge: t.edge, t });
            out.push({ k: pt.kind, x, z, yaw: yawOf(fx, fz), s: sc, area: pt.area, cls: pt.kind, edge: t.edge, t });
            done = true;
            break;
          }
        }
      }
    }
  }
  return out;
}

/** One laid bed: its footprint (a candidate the fit took) and the fence bays and plants laid on it. */
export interface Bed {
  t: Try;
  items: Placement[];
  /** Metres of fence round it. */
  fenceM: number;
}

/** A stadium (a rectangle `len` by `wid` with round ends) round (cx, cz), its length along (ux, uz), `n` points. */
export function stadium(cx: number, cz: number, ux: number, uz: number, len: number, wid: number, n = 40): XZ[] {
  const rr = wid / 2;
  const half = Math.max(0, len / 2 - rr);
  const vx = -uz;
  const vz = ux;
  const out: XZ[] = [];
  const per = Math.max(3, Math.floor(n / 2));
  for (const end of [1, -1]) {
    for (let k = 0; k < per; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / (per - 1);
      const lu = end * (half + Math.cos(a) * rr);
      const lv = end * Math.sin(a) * rr;
      out.push([cx + ux * lu + vx * lv, cz + uz * lu + vz * lv]);
    }
  }
  return out;
}

/**
 * The Chowk median's planted beds (P2-160): `count` beds placed along the spec's edges in a seeded draw, each centred
 * on the strip inward of its edge (`depth(x, z, nx, nz)` gives the strip's depth there), as long as the spec draws
 * and as wide as the strip allows (less the margins); a bed the fit refuses (a crossing, another bed, a lamp) is
 * skipped. Each laid bed gives its fence bays round a stadium (cut into bays of `bay` metres, each bay's local +X
 * along its chord and scaled to it) and its plants inside, spread by the seed.
 */
export function layBeds(spec: BedSpec, edges: Edge[], count: number, data: DressData, fit: FitFn, depth: (x: number, z: number, nx: number, nz: number, set: string) => number, seed: number): Bed[] {
  const beds: Bed[] = [];
  if (count <= 0) return beds;
  const cands: { x: number; z: number; tx: number; tz: number; nx: number; nz: number; edge: Edge }[] = [];
  for (const e of edges) {
    if (!spec.edges.includes(e.kind)) continue;
    const line = new Line(e.pts);
    for (let s = 1.5; s < line.length - 1.5; s += 2) cands.push({ ...line.at(s), edge: e });
  }
  const r = rng(hashStr(`beds:${spec.fence}`) ^ seed);
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cands[i], cands[j]] = [cands[j] as (typeof cands)[number], cands[i] as (typeof cands)[number]];
  }
  const plantKind = data.kinds[spec.plant];
  for (const c of cands) {
    if (beds.length >= count) break;
    const set = c.edge.kind.split(':')[0] as string;
    const d = depth(c.x, c.z, c.nx, c.nz, set);
    const wid = Math.min(spec.width[1], d - 2 * spec.margin);
    if (wid < spec.width[0]) continue;
    const len = spec.length[0] + r() * (spec.length[1] - spec.length[0]);
    const cx = c.x + c.nx * (d / 2);
    const cz = c.z + c.nz * (d / 2);
    // the bed's footprint: its length along the edge, the fence line plus a fence's depth all round
    const t: Try = { kind: spec.fence, edge: c.edge.kind, x: cx, z: cz, fx: c.nx, fz: c.nz, hu: wid / 2 + 0.1, hv: len / 2 + 0.1, ex: c.x, ez: c.z, nx: c.nx, nz: c.nz, keep: 0 };
    if (!fit(t, true)) continue;
    const items: Placement[] = [];
    const ring = stadium(cx, cz, c.tx, c.tz, len, wid, 48);
    let per = 0;
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k] as XZ;
      const b = ring[(k + 1) % ring.length] as XZ;
      per += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const nb = Math.max(4, Math.round(per / spec.bay));
    // equal steps of arc round the ring: the bay ends
    const at: XZ[] = [];
    let walked = 0;
    let want = 0;
    for (let k = 0; k < ring.length && at.length < nb; k++) {
      const a = ring[k] as XZ;
      const b = ring[(k + 1) % ring.length] as XZ;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (want <= walked + l && at.length < nb) {
        const f = (want - walked) / Math.max(l, 1e-6);
        at.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        want += per / nb;
      }
      walked += l;
    }
    let fenceM = 0;
    for (let k = 0; k < at.length; k++) {
      const a = at[k] as XZ;
      const b = at[(k + 1) % at.length] as XZ;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l = Math.hypot(dx, dz);
      fenceM += l;
      // local +X along the chord: rotation.y = atan2(-dz, dx)
      items.push({ k: spec.fence, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-dz, dx), s: l / spec.bay, area: c.edge.area, cls: spec.fence, edge: c.edge.kind });
    }
    if (plantKind) {
      const iw = Math.max(0, wid - 2 * spec.plantInset);
      const il = Math.max(0, len - 2 * spec.plantInset);
      const np = Math.max(1, Math.round(spec.per_m2 * (il * iw + (Math.PI / 4 - 1) * iw * iw)));
      const u0 = r();
      const v0 = r();
      for (let k = 0; k < np; k++) {
        // a jittered walk along the bed, side to side by the R2 sequence: never a row
        const fu = ((k + 0.5) / np - 0.5) * Math.max(0, il - iw * 0.6) + (r() * 2 - 1) * 0.12;
        const fv = (((v0 + k * R2_B) % 1) - 0.5) * iw * 0.9;
        const x = cx + c.tx * fu + c.nx * fv;
        const z = cz + c.tz * fu + c.nz * fv;
        const s = spec.plantScale[0] + ((u0 + k * R2_A) % 1) * (spec.plantScale[1] - spec.plantScale[0]);
        items.push({ k: spec.plant, x, z, yaw: r() * Math.PI * 2, s, area: c.edge.area, cls: spec.plant, edge: c.edge.kind });
      }
    }
    beds.push({ t, items, fenceM });
  }
  return beds;
}
