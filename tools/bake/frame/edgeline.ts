// The map edge line and the backdrop strips of the edge layer (P2-193; split from edges.ts in P2-218, the module size
// rule): the wall, fence or railing on the edge line with a barrier where a built road crosses it, and the backdrop
// pieces outside the pilot as flat strips on the ground. Pure; called by edges.ts `buildEdgeLayer`.
import type { P2 } from '../geom.ts';
import { pointInRing } from '../geom.ts';
import type { LaneHit } from './edgelanes.ts';
import { SAME_LEVEL_M, STOP_H, STRIP_LIFT_M } from './edges.ts';
import type { EdgeBox, EdgeInput, EdgeLayer, EdgeMat, EdgeSite } from './edges.ts';

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const unit = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};
/** yaw so that local +X runs along (ax, az). */
const yawOf = (ax: number, az: number): number => Math.atan2(-az, ax);
const WALL_H: Record<string, number> = { fence: 3, wall: 2.2, rail: 2.2, works: 2.4, toll: 2.4, scrub: 2.2, forest: 2.2, bund: 2.2 };
const SEG_M = 20;
/** The faces under a stretch of the edge wall are read this far apart (m)... */
const STAND_STEP_M = 1;
/** ...and up to this far over the ground (m): higher is a deck, shut by its own barrier where it crosses the line. */
const STAND_MAX_OVER_M = 3;

/** The outward normal of the edge ring at its stretch nearest p. */
export function outwardAt(ring: readonly P2[], p: P2): [number, number] {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    area += a.x * b.z - b.x * a.z;
  }
  const sgn = area > 0 ? -1 : 1;
  let best: [number, number] = [1, 0];
  let bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const L2 = vx * vx + vz * vz;
    if (L2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / L2));
    const d = Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t);
    if (d < bd) {
      bd = d;
      const L = Math.sqrt(L2);
      best = [(-vz / L) * sgn, (vx / L) * sgn];
    }
  }
  return best;
}

export type AddSite = (s: Omit<EdgeSite, 'x' | 'y' | 'z' | 'offM' | 'widthM'> & { x: number; y: number; z: number; widthM: number }) => number;

/** Push points on the edge wall for the game's push test: one every this many metres of the edge line, away from a gap. */
export const WALL_SAMPLE_M = 4000;

/** The map edge: a wall, fence or railing on the edge line with a gap only where a built road crosses it, a barrier across that road at the line. */
export function edgeLine(inp: EdgeInput, ring: P2[], W: (q: readonly [number, number]) => P2, out: EdgeLayer, groundAt: (x: number, z: number) => number, box: (b: EdgeBox) => void, addSite: AddSite): void {
  const { lanes, edge, net } = inp;
  const stretch = edge.stretches.map((s) => ({ ...s, w: s.p.map(W) }));
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    area += a.x * b.z - b.x * a.z;
  }
  const outSign = area > 0 ? -1 : 1;
  const whatAt = (q: P2): { what: string; name: string } => {
    let best = { what: 'wall', name: '', d: Infinity };
    for (const s of stretch) for (const v of s.w) {
      const d = Math.hypot(v.x - q.x, v.z - q.z);
      if (d < best.d) best = { what: s.what, name: s.name, d };
    }
    return best;
  };
  const exits = net.exits.map((x) => ({ id: x.id, p: W(x.at) }));
  const arms = net.closedArms.map((a) => ({ name: a.name, p: W(a.mouth[1]) }));
  let water: number[] = [];
  let run = WALL_SAMPLE_M / 2;
  const flushWater = (): void => {
    if (water.length >= 6) out.strips.push({ site: -1, mat: 'water', widthM: 40, pts: water });
    water = [];
  };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 0.01) continue;
    const ux = (b.x - a.x) / L;
    const uz = (b.z - a.z) / L;
    const nx = -uz * outSign;
    const nz = ux * outSign;
    const kind = whatAt({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    const h = WALL_H[kind.what] ?? 2.2;
    const mat: EdgeMat = kind.what === 'river' ? 'rail' : kind.what === 'fence' ? 'fence' : 'wall';
    // where built roads cross this line: gaps in the wall on the ground's level, a barrier across every crossing road
    const gaps: [number, number][] = [];
    const hits = lanes.crossings(a.x, a.z, b.x, b.z);
    const groups: LaneHit[][] = [];
    for (const hgt of hits) {
      const g = groups[groups.length - 1];
      const last = g?.[g.length - 1];
      if (g && last && hgt.d - last.d < 6 && Math.abs(hgt.y - last.y) < SAME_LEVEL_M) g.push(hgt);
      else groups.push([hgt]);
    }
    for (const g of groups) {
      const s0 = Math.max(0, (g[0] as LaneHit).d - 3.2);
      const s1 = Math.min(L, (g[g.length - 1] as LaneHit).d + 3.2);
      const y = g.reduce((m, hgt) => m + hgt.y, 0) / g.length;
      const cx = a.x + ux * (s0 + s1) / 2;
      const cz = a.z + uz * (s0 + s1) / 2;
      const gy = groundAt(cx, cz);
      const onGround = !Number.isFinite(gy) || Math.abs(y - gy) < 3;
      if (onGround) gaps.push([s0, s1]);
      const ex = exits.find((x) => Math.hypot(x.p.x - cx, x.p.z - cz) < 400);
      const arm = arms.find((x) => Math.hypot(x.p.x - cx, x.p.z - cz) < 120);
      const at = ex ? ex.id : arm ? arm.name : 'leak';
      const site = addSite({ id: `E${String(out.sites.filter((s) => s.kind === 'edge').length + 1).padStart(3, '0')}`, kind: 'edge', name: kind.name, barrier: 'edge', x: cx, y, z: cz, dir: [nx, nz], widthM: s1 - s0, listed: [cx, cz], set: false, stops: true, clear: true, at, note: `${g.length} lane crossings of the edge line${onGround ? '' : ' on a deck'}` });
      const yaw = yawOf(ux, uz);
      box({ x: cx, y: y - 0.2, z: cz, yaw, w: s1 - s0 + 0.4, h: STOP_H + 0.2, d: 0.15, mat: 'grille', collide: true, site });
      box({ x: cx - nx * 0.8, y: y + 1.0, z: cz - nz * 0.8, yaw, w: s1 - s0, h: 0.12, d: 0.12, mat: 'bar', collide: false, site });
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let s = 0;
    const runs: [number, number][] = [];
    for (const [g0, g1] of gaps) {
      if (g0 > s) runs.push([s, g0]);
      s = Math.max(s, g1);
    }
    if (s < L) runs.push([s, L]);
    for (const [r0, r1] of runs) {
      const n = Math.max(1, Math.ceil((r1 - r0) / SEG_M));
      for (let k = 0; k < n; k++) {
        const t0 = r0 + ((r1 - r0) * k) / n;
        const t1 = r0 + ((r1 - r0) * (k + 1)) / n;
        const g0 = groundAt(a.x + ux * t0, a.z + uz * t0);
        const g1 = groundAt(a.x + ux * t1, a.z + uz * t1);
        if (!Number.isFinite(g0) && !Number.isFinite(g1)) {
          (out.wallSkipped ??= []).push({ x0: r3(a.x + ux * t0), z0: r3(a.z + uz * t0), x1: r3(a.x + ux * t1), z1: r3(a.z + uz * t1) });
          continue;
        }
        const y0 = Number.isFinite(g0) ? g0 : g1;
        const y1 = Number.isFinite(g1) ? g1 : g0;
        const lo = Math.min(y0, y1) - 0.4;
        // over the highest face a car or a walker stands on along the stretch (a railbed on an embankment, a kerb; not
        // a road: one that crosses the line has its own barrier), up to 3 m over the ground (higher is a deck)
        let hiY = Math.max(y0, y1);
        if (inp.standY) {
          for (let t = t0; t <= t1 + 1e-6; t += STAND_STEP_M) {
            const sy = inp.standY(a.x + ux * t, a.z + uz * t);
            if (Number.isFinite(sy) && sy > hiY && sy <= Math.min(y0, y1) + STAND_MAX_OVER_M) hiY = sy;
          }
        }
        // the wall ends 0.25 m past its run so corners close; not into a gap
        const e0 = r0 === 0 || k > 0 ? 0.25 : 0;
        const e1 = r1 === L || k < n - 1 ? 0.25 : 0;
        const c = (t0 - e0 + t1 + e1) / 2;
        box({ x: a.x + ux * c, y: lo, z: a.z + uz * c, yaw: yawOf(ux, uz), w: t1 - t0 + e0 + e1, h: hiY - lo + h, d: mat === 'rail' ? 0.2 : 0.4, mat, collide: true, site: -1 });
      }
    }
    // a push point in the middle of a run of wall, at most one per stretch of WALL_SAMPLE_M
    run += L;
    const longest = runs.reduce<[number, number] | null>((m, r) => (!m || r[1] - r[0] > m[1] - m[0] ? r : m), null);
    const tMid = longest ? (longest[0] + longest[1]) / 2 : 0;
    const qMid = { x: a.x + ux * tMid, z: a.z + uz * tMid };
    if (run >= WALL_SAMPLE_M && longest && longest[1] - longest[0] > 30 && Number.isFinite(groundAt(qMid.x, qMid.z))) {
      run = 0;
      const q = qMid;
      addSite({ id: `W${String(out.sites.filter((x) => x.kind === 'wall').length + 1).padStart(2, '0')}`, kind: 'wall', name: kind.name, barrier: mat === 'rail' ? 'rail' : mat === 'fence' ? 'fence' : 'wall', x: q.x, y: groundAt(q.x, q.z), z: q.z, dir: [nx, nz], widthM: 20, listed: [q.x, q.z], set: false, stops: true, clear: true, note: kind.what });
    }
    if (kind.what === 'river') {
      for (const t of [0, L]) {
        const q = { x: a.x + ux * t + nx * 22, z: a.z + uz * t + nz * 22 };
        const gq = groundAt(q.x, q.z);
        if (Number.isFinite(gq)) water.push(r3(q.x), r3(gq + 0.05), r3(q.z));
      }
    } else flushWater();
  }
  flushWater();
}

/** The backdrop pieces outside the pilot as flat grey strips on the ground, cut back where they meet a built road. */
export function backdropStrips(inp: EdgeInput, ring: P2[], W: (q: readonly [number, number]) => P2, out: EdgeLayer, groundAt: (x: number, z: number) => number): void {
  const { lanes, net } = inp;
  for (const piece of net.pieces) {
    if (piece.status !== 'backdrop' || piece.src === inp.pilotSrc) continue;
    const pts = piece.pts.map(W);
    const dense: P2[] = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k] as P2;
      const b = pts[k + 1] as P2;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 8));
      for (let j = 0; j < n; j++) dense.push({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n });
    }
    dense.push(pts[pts.length - 1] as P2);
    let run: number[] = [];
    const flush = (): void => {
      if (run.length >= 6) out.strips.push({ site: -1, mat: 'backdrop', widthM: sw, pts: run });
      run = [];
    };
    const sw = Math.max(2.5, Math.min(14, piece.widthM));
    dense.forEach((q, k) => {
      const a = dense[Math.max(0, k - 1)] as P2;
      const b = dense[Math.min(dense.length - 1, k + 1)] as P2;
      const along = unit(b.x - a.x, b.z - a.z);
      const ax = -along[1];
      const az = along[0];
      const ys = [groundAt(q.x, q.z), groundAt(q.x + (ax * sw) / 2, q.z + (az * sw) / 2), groundAt(q.x - (ax * sw) / 2, q.z - (az * sw) / 2)].filter((v) => Number.isFinite(v));
      if (!ys.length) {
        flush();
        return;
      }
      const gy = Math.max(...ys) + STRIP_LIFT_M;
      // on a built road, or outside the edge: no strip there
      const onRoad = lanes.near(q.x, q.z, 12).some((h) => Math.abs(h.y - gy) < 3 && h.d < (lanes.lanes[h.lane]?.widthM ?? 3) / 2 + sw / 2 + 0.6);
      if (onRoad || !pointInRing(q, ring)) {
        flush();
        return;
      }
      run.push(r3(q.x), r3(gy), r3(q.z));
    });
    flush();
  }
}
