// Golden street dressing at fixed places (P2-160): the things a blueprint pins to one place (layPoints) and the Chowk
// median's planted beds (layBeds), laid before the recipes of dressing.ts. Pure: the plot pass gives the fit.
import type { BedSpec, DressData, Edge, FitFn, MedianSpec, Placement, PointEntry, Try, XZ } from './dressing.ts';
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
      // a line at one heading with no jitter is designed (the forecourt benches, a cone line): it keeps its line
      const formal = pt.head !== undefined && !(pt.jitter ?? 0);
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
            if (kind.on) out.push({ k: kind.on, x, z, yaw: yawOf(fx, fz), s: sc, area: pt.area, cls: kind.on, edge: t.edge, t, ...(formal ? { f: true } : {}) });
            out.push({ k: pt.kind, x, z, yaw: yawOf(fx, fz), s: sc, area: pt.area, cls: pt.kind, edge: t.edge, t, ...(formal ? { f: true } : {}) });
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

/** A piece of a median strip: its middle, its unit axis, its length and width (m), the edge it was read from. */
export interface MedianPiece {
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  len: number;
  wid: number;
  edge: Edge;
}

/**
 * The pieces of a median strip (P2-310) from the edges of its walk set: each edge's middle line moved half the strip's
 * depth inward; the two sides of one piece give one piece (the second is dropped where its middle lies on the first's
 * axis). Sorted along the street (the first piece's axis).
 */
export function medianPieces(edges: Edge[], spec: MedianSpec, depth: (x: number, z: number, nx: number, nz: number, set: string) => number): MedianPiece[] {
  const out: MedianPiece[] = [];
  for (const e of edges) {
    if (!spec.edges.includes(e.kind)) continue;
    const a = e.pts[0] as XZ;
    const b = e.pts[e.pts.length - 1] as XZ;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < spec.minLength) continue;
    let ux = (b[0] - a[0]) / len;
    let uz = (b[1] - a[1]) / len;
    // the inward normal (left of travel) and the strip's depth at the middle
    const nx = -uz;
    const nz = ux;
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    const set = e.kind.split(':')[0] as string;
    const wid = depth(mx, mz, nx, nz, set);
    if (wid < spec.minWidth || wid > spec.maxWidth) continue;
    const cx = mx + nx * (wid / 2);
    const cz = mz + nz * (wid / 2);
    if (ux < 0 || (ux === 0 && uz < 0)) {
      ux = -ux;
      uz = -uz;
    }
    const twin = out.find((p) => {
      const dx = cx - p.cx;
      const dz = cz - p.cz;
      return Math.abs(-dx * p.uz + dz * p.ux) < 1 && Math.abs(dx * p.ux + dz * p.uz) < Math.max(p.len, len) / 2 && Math.abs(ux * p.ux + uz * p.uz) > 0.95;
    });
    if (twin) {
      // the longer of the two sides holds the piece
      if (len > twin.len) Object.assign(twin, { cx, cz, ux, uz, len, wid, edge: e });
      continue;
    }
    out.push({ cx, cz, ux, uz, len, wid, edge: e });
  }
  const ax = out[0]?.ux ?? 1;
  const az = out[0]?.uz ?? 0;
  return out.sort((p, q) => p.cx * ax + p.cz * az - (q.cx * ax + q.cz * az));
}

/** What a median layout laid: its items, and the mesh fenced beds among them (for the placement report). */
export interface MedianLaid {
  items: Placement[];
  beds: Bed[];
  pieces: number;
  /** The ground every item and bed took (the recipes' later fits hold it). */
  tries: Try[];
}

/**
 * The redeveloped Chowk's median, laid as designed (P2-310, owner 2026-11-22 notes 7 and 8 and photos chandni_chowk_main
 * 03, 06, 07, 09): every piece of the strip between two crossing gaps holds one module, symmetric about its middle,
 * the modules in the spec's `pattern` along the street:
 * - `bed`: a planted bed in its mesh fence in the middle (one big shrub at its centre, smaller ones in pairs round it),
 *   a terracotta planter with a sapling at each end on the axis;
 * - `screens`: a big planter with a sapling in the middle with shrubs in pairs on the axis, hidden in a bed of jaali
 *   screens standing in two straight lines along the strip, a pair of small planters across the axis at each end;
 * - `box`: the same screens round an electric feeder box in the middle (the screens hide it), shrubs in pairs.
 * Every item stands on the strip's own set; one the fit refuses is left out (never moved). All are formal.
 */
export function layMedian(spec: MedianSpec, edges: Edge[], data: DressData, fit: FitFn, depth: (x: number, z: number, nx: number, nz: number, set: string) => number): MedianLaid {
  const pieces = medianPieces(edges, spec, depth);
  const items: Placement[] = [];
  const beds: Bed[] = [];
  const tries: Try[] = [];
  const set = (spec.edges[0] ?? 'planter:walk').split(':')[0] as string;
  const edgeKind = `${set}:median`;
  // `free`: inside a bed whose ground the fit already took (its plants), placed without a fit of their own
  const put = (pc: MedianPiece, k: string, a: number, b: number, fx: number, fz: number, s: number, free = false): Placement | null => {
    const kd = data.kinds[k];
    if (!kd) return null;
    const vx = -pc.uz;
    const vz = pc.ux;
    const x = pc.cx + pc.ux * a + vx * b;
    const z = pc.cz + pc.uz * a + vz * b;
    const t: Try = { kind: k, edge: edgeKind, x, z, fx, fz, hu: kd.half[0] * s, hv: kd.half[1] * s, ex: x, ez: z, nx: vx, nz: vz, keep: 0 };
    if (!free) {
      if (!fit(t, true)) return null;
      tries.push(t);
    }
    const area = pc.edge.area;
    if (kd.on) items.push({ k: kd.on, x, z, yaw: yawOf(fx, fz), s, area, cls: kd.on, edge: edgeKind, f: true });
    const p: Placement = { k, x, z, yaw: yawOf(fx, fz), s, area, cls: k, edge: edgeKind, f: true };
    items.push(p);
    return p;
  };
  // shrubs in pairs on the axis round the middle (the big one first), as far as `reach` from it
  const shrubs = (pc: MedianPiece, from: number, reach: number, big: boolean, free = false): void => {
    if (big) put(pc, spec.plant, 0, 0, pc.ux, pc.uz, spec.plantScale[1] * 1.12, free);
    for (let a = from, k = 0; a <= reach + 1e-6; a += spec.shrubStep, k++) {
      const s = spec.plantScale[1] - (spec.plantScale[1] - spec.plantScale[0]) * Math.min(1, k / 2);
      for (const sg of [1, -1]) put(pc, spec.plant, sg * a, 0, pc.ux, pc.uz, s, free);
    }
  };
  pieces.forEach((whole, i) => {
    const type = spec.pattern[i % spec.pattern.length] as string;
    let use = whole.len - 2 * spec.endM;
    if (use < 3) return;
    // the module's middle: the piece's, or moved along it (up to 3 m) where a street lamp pole stands in the way; the
    // module keeps its own symmetry about its middle and shrinks to the piece's room on its shorter side
    let pc = whole;
    const vx = -pc.uz;
    const vz = pc.ux;
    let kind = type;
    if (kind === 'bed') {
      const wid = Math.min(spec.bedWidth[1], pc.wid - 2 * spec.margin);
      const top = Math.min(spec.bedLength[1], Math.max(spec.bedLength[0], use - 2 * spec.endPlanterM));
      // the longest bed the ground takes (a lamp pole by the strip shortens it); none: the piece gets screens instead
      let laid: Try | null = null;
      let len = top;
      for (const shift of [0, 1, -1, 2, -2, 3, -3]) {
        const room = use - 2 * Math.abs(shift);
        const cx = whole.cx + whole.ux * shift;
        const cz = whole.cz + whole.uz * shift;
        for (len = Math.min(top, room - 2 * spec.endPlanterM); wid >= spec.bedWidth[0] && len >= spec.bedLength[0] - 1e-6; len -= 0.5) {
          const t: Try = { kind: spec.fence, edge: edgeKind, x: cx, z: cz, fx: vx, fz: vz, hu: wid / 2 + 0.1, hv: len / 2 + 0.1, ex: cx, ez: cz, nx: vx, nz: vz, keep: 0 };
          if (fit(t, true)) {
            laid = t;
            pc = { ...whole, cx, cz };
            use = room;
            break;
          }
        }
        if (laid) break;
      }
      if (laid) {
        const bed: Bed = { t: laid, items: [], fenceM: 0 };
        const ring = stadium(pc.cx, pc.cz, pc.ux, pc.uz, len, wid, 48);
        const nb = Math.max(4, Math.round(ringLength(ring) / spec.bay));
        const at = evenly(ring, nb);
        for (let k = 0; k < at.length; k++) {
          const a = at[k] as XZ;
          const b = at[(k + 1) % at.length] as XZ;
          const dx = b[0] - a[0];
          const dz = b[1] - a[1];
          const l = Math.hypot(dx, dz);
          bed.fenceM += l;
          bed.items.push({ k: spec.fence, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-dz, dx), s: l / spec.bay, area: pc.edge.area, cls: spec.fence, edge: edgeKind, f: true });
        }
        items.push(...bed.items);
        const n0 = items.length;
        // inside the fence: the big shrub in the middle, pairs on the axis and two rows of pairs beside it
        const inner = len / 2 - spec.plantInset - 0.4;
        shrubs(pc, spec.shrubStep, inner, true, true);
        const side = wid / 2 - spec.plantInset - 0.2;
        if (side > 0.75) for (let a = spec.shrubStep / 2; a <= inner - 0.3; a += spec.shrubStep) for (const sa of [1, -1]) for (const sb of [1, -1]) put(pc, spec.plant, sa * a, sb * side, pc.ux, pc.uz, spec.plantScale[0], true);
        bed.items.push(...items.slice(n0));
        beds.push(bed);
        // a planter with its sapling at each end, outside the fence
        const end = len / 2 + spec.endPlanterM / 2 + 0.1;
        if (end + 0.6 <= use / 2 + 0.05) for (const sg of [1, -1]) put(pc, spec.sapling, sg * end, 0, pc.ux, pc.uz, spec.bigScale);
        return;
      }
      kind = 'screens';
    }
    // the screens: two straight lines of jaali along the strip, their faces out to the walks
    const sw = (data.kinds[spec.screen]?.half[1] ?? 0.66) * 2;
    const n = Math.max(2, Math.min(spec.screensMax, Math.floor((use - 2 * spec.endPlanterM) / sw)));
    const lineHalf = (n * sw) / 2;
    const off = pc.wid / 2 - spec.screenInset;
    const centre = kind === 'box' ? spec.box : spec.sapling;
    // the middle first: what the screens are for
    let mid: Placement | null = null;
    for (const shift of [0, 1, -1, 2, -2, 3, -3]) {
      const at = { ...whole, cx: whole.cx + whole.ux * shift, cz: whole.cz + whole.uz * shift };
      mid = kind === 'box' ? put(at, centre, 0, 0, at.ux, at.uz, 1) : put(at, centre, 0, 0, at.ux, at.uz, spec.bigScale);
      if (mid) {
        pc = at;
        use -= 2 * Math.abs(shift);
        break;
      }
    }
    if (!mid) return;
    for (let k = 0; k < n; k++) {
      const a = -lineHalf + sw * (k + 0.5);
      for (const sg of [1, -1]) put(pc, spec.screen, a, sg * off, sg * vx, sg * vz, 1);
    }
    shrubs(pc, kind === 'box' ? spec.shrubStep + 0.15 : spec.shrubStep, lineHalf - 0.5, false);
    // a pair of small planters across the axis at each end, outside the screens
    const end = lineHalf + spec.endPlanterM / 2;
    const pair = Math.min(0.7, pc.wid / 2 - 0.95);
    if (end + 0.6 <= use / 2 + 0.05) for (const sg of [1, -1]) for (const sb of [1, -1]) put(pc, spec.planter, sg * end, sb * pair, pc.ux, pc.uz, spec.smallScale);
  });
  return { items, beds, pieces: pieces.length, tries };
}

function ringLength(ring: XZ[]): number {
  let per = 0;
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k] as XZ;
    const b = ring[(k + 1) % ring.length] as XZ;
    per += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return per;
}

/** `n` points at equal steps of arc round a closed ring. */
function evenly(ring: XZ[], n: number): XZ[] {
  const per = ringLength(ring);
  const at: XZ[] = [];
  let walked = 0;
  let want = 0;
  for (let k = 0; k < ring.length && at.length < n; k++) {
    const a = ring[k] as XZ;
    const b = ring[(k + 1) % ring.length] as XZ;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (want <= walked + l && at.length < n) {
      const f = (want - walked) / Math.max(l, 1e-6);
      at.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      want += per / n;
    }
    walked += l;
  }
  return at;
}
