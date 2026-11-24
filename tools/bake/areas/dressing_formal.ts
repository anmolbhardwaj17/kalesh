// The formal mode of the street dressing (P2-310, owner 2026-11-22: designed furniture is laid, not scattered): one item
// every pitch on a world lattice along each edge, at one offset, facing and scale, gaps where the ground refuses. Called
// by dressing.ts layEntry for an entry with `formal`. Pure.
import type { DressData, DressKind, Edge, Entry, FitFn, Placement, Try, XZ } from './dressing.ts';
import { Line, yawOf } from './dressing.ts';

/**
 * A formal entry (P2-310): along each edge it may use, one item every `pitch` metres on a world lattice along the edge's
 * own direction (u = the dot of the place with the unit tangent: positions where u is a whole number of pitches, so
 * parallel edges and the pieces of one edge line up), `out` at its middle, the yaw's turn exactly (a round kind square
 * to the edge), the middle of its scale. A refused place stays empty.
 */
export function layFormal(e: Entry, cls: string, edges: Edge[], pitch: number, data: DressData, fit: FitFn, made: Placement[], take: boolean): void {
  const kind = data.kinds[e.kind] as DressKind;
  const p0 = Math.max(0.3, pitch);
  const d = (e.out[0] + e.out[1]) / 2;
  const sc = e.scale ? (e.scale[0] + e.scale[1]) / 2 : 1;
  for (const edge of edges) {
    if (!e.edges.includes(edge.kind)) continue;
    const line = new Line(edge.pts);
    if (line.length < 0.5) continue;
    const a = edge.pts[0] as XZ;
    const b = edge.pts[edge.pts.length - 1] as XZ;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // the lattice's direction: the chord's, signed so both sides of a median (opposite directions) read the same axis
    let ux = (b[0] - a[0]) / L;
    let uz = (b[1] - a[1]) / L;
    if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uz < 0)) {
      ux = -ux;
      uz = -uz;
    }
    const u0 = a[0] * ux + a[1] * uz;
    const forward = (b[0] - a[0]) * ux + (b[1] - a[1]) * uz > 0;
    // the arc length of the first lattice place past the edge's start (the chord's projection is close to the arc)
    const first = forward ? Math.ceil(u0 / p0) * p0 - u0 : u0 - Math.floor(u0 / p0) * p0;
    const edgeKind = e.on ? `${e.on}:${edge.kind.split(':')[1]}` : edge.kind;
    for (let s = first; s <= line.length + 1e-6; s += p0) {
      const p = line.at(s);
      const x = p.x + p.nx * d;
      const z = p.z + p.nz * d;
      let fx = p.tz;
      let fz = -p.tx;
      if (e.yaw === 'back') {
        fx = -fx;
        fz = -fz;
      } else if (e.yaw === 'along' || e.yaw === 'any' || kind.sym) {
        fx = ux;
        fz = uz;
      }
      const t: Try = { kind: e.kind, edge: edgeKind, x, z, fx, fz, hu: kind.half[0] * sc, hv: kind.half[1] * sc, ex: p.x, ez: p.z, nx: p.nx, nz: p.nz, keep: e.keep ?? 0, ...(e.depth ? { depth: e.depth } : {}) };
      if (!fit(t, take)) continue;
      if (kind.on) made.push({ k: kind.on, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edgeKind, f: true });
      made.push({ k: e.kind, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edgeKind, f: true, ...(take ? {} : { t }) });
    }
  }
}

