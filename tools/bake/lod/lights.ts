// The backdrop band's night lights (P2-1023, ROAD_RULES.md section 19.3 "road lights as sprites", 19.4 "one draw call
// for lights", 19.6 "a toll: the highway running on with moving light sprites; the airport: the far runway lights"):
//   lamps     the street light heads of the band's main roads (OSM motorway to secondary and their links, through the
//             warp), one every LAMP_GAP_M of the road's class, on the median side of a one-way carriageway (the twin
//             arm masts of a divided road) and staggered on both sides of a two-way road; LED warm white on motorway,
//             trunk and primary, a share of the secondary roads on old sodium (OWNER_EYE.md night lines)
//   cars      the head and tail lights of traffic on the band's motorways and trunk roads (the highway past the
//             Gurugram toll, NH 9 past Ghazipur, GT Road past its naka): each light runs along one straight chunk of
//             its carriageway in the shader (far_lights.gdshader, a loop of the chunk with a fade at its ends), white
//             toward the camera and red away from it
//   runway    the approach lights of the airport's runways in the climb-out wedges: a centre row every 30 m out to
//             900 m from the threshold and a crossbar of single heads at 300 m (never a bar: every head a point)
// Every light is a point past the map's edge in the band (inBand), never inside the map (the city has its own lights).
// Out: one MultiMesh buffer (Godot's layout: a 3D transform of 12 floats, a colour of 4, custom data of 4 per
// instance), written as lod/lights.klt (KLT1: "KLT1", version, count, floats per instance, then the floats) and drawn
// by game/world/systems/far_ring.gd as one MultiMesh: one draw call. The transform's scale is the head's size in
// metres; the colour's alpha its energy; custom.xyz a moving light's chunk (metres, zero for a still one) and custom.w
// its speed in whole metres a second plus its phase (the fraction).
// Positions: game km (x east, y north), real km (projection.ts) and world metres (x = km * 1000 + ox, z = -km * 1000 +
// oz). No mirror.
import { toKm, toWorld } from './band.ts';
import type { Frame } from './band.ts';
import { pastEdgeKm } from './bandblocks.ts';

type P2 = [number, number];
type V3 = [number, number, number];

export const FLOATS = 20;
/** metres between two lamps by road class */
export const LAMP_GAP_M: Record<string, number> = { motorway: 40, trunk: 40, primary: 36, secondary: 38, motorway_link: 40, trunk_link: 40, primary_link: 36 };
/** the lamp head over the road, metres */
export const LAMP_H_M: Record<string, number> = { motorway: 12, trunk: 11, primary: 10, secondary: 9 };
export const LAMP_SIZE_M = 2.6;
/** LED warm white near neutral (OWNER_EYE.md: "LED warm white on main roads") and old high pressure sodium */
export const LED_RGB: V3 = [1.0, 0.87, 0.7];
export const SODIUM_RGB: V3 = [1.0, 0.62, 0.28];
/** the share of secondary roads still on sodium (per road, so a road is one colour) */
export const SODIUM_SHARE = 0.35;
/** a light this close to the edge or inside it is left out (the city's own lamps stand there) */
export const EDGE_SKIP_KM = 0.015;
/** traffic: the roads that carry moving lights, metres between two vehicles per lane, speed m/s */
export const CAR_CLASS: Record<string, { gap: number; v: [number, number] }> = { motorway: { gap: 55, v: [20, 26] }, trunk: { gap: 70, v: [13, 18] } };
export const CAR_H_M = 0.8;
export const CAR_SIZE_M = 1.4;
export const LANE_M = 3.5;
/** a chunk of a carriageway is straight within this many degrees and at most CHUNK_M long */
export const CHUNK_DEG = 4;
export const CHUNK_M = 400;
export const STEP_M = 20;
/** runway approach lights */
export const ALS_M = 900;
export const ALS_GAP_M = 30;
export const ALS_BAR_AT_M = 300;
export const ALS_BAR_HALF_M = 15;
export const ALS_BAR_GAP_M = 3;
export const ALS_RGB: V3 = [1.0, 0.93, 0.8];
export const ALS_SIZE_M = 1.6;
export const ALS_H_M = 1.2;

export interface LightRoadIn {
  /** world metres [x, z] */
  line: P2[];
  cls: string;
  oneway: boolean;
  lanes: number;
  bridge: boolean;
  seed: number;
}

export interface LightsCtx {
  frame: Frame;
  /** the edge polygon, game km */
  polygon: P2[];
  /** true where the band has ground (world metres) */
  inBand: (x: number, z: number) => boolean;
  /** the band's ground height (world metres) */
  groundY: (x: number, z: number) => number;
  /** true over water or sand (a bridge's lamps stand on its deck) */
  overWater: (x: number, z: number) => boolean;
  /** a bridge deck's top over the band ground */
  deckM: number;
}

export interface LightsOut {
  buf: Float32Array;
  count: number;
  lamps: number;
  cars: number;
  runway: number;
  /** the moving lights' chunks, km of carriageway */
  carKm: number;
  byClass: Record<string, number>;
}

/** a small hash in 0..1 */
export function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** True where a light may stand: in the band and past the edge. */
export function lightAt(c: LightsCtx, x: number, z: number): boolean {
  return c.inBand(x, z) && pastEdgeKm(toKm(c.frame, x, z), c.polygon) >= EDGE_SKIP_KM;
}

/** Points every `gap` metres along a line from `start` metres, with the unit direction there. */
export function along(line: readonly P2[], gap: number, start: number, fn: (x: number, z: number, dx: number, dz: number) => void): void {
  let next = start;
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1] as P2, b = line[i] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    while (next <= run + l) {
      const t = next - run;
      fn(a[0] + dx * t, a[1] + dz * t, dx, dz);
      next += gap;
    }
    run += l;
  }
}

function push(buf: number[], x: number, y: number, z: number, size: number, rgb: V3, energy: number, move: V3 = [0, 0, 0], w = 0): void {
  buf.push(size, 0, 0, x, 0, size, 0, y, 0, 0, size, z, rgb[0], rgb[1], rgb[2], energy, move[0], move[1], move[2], w);
}

/** Straight chunks of a polyline (each at most CHUNK_M, bent at most CHUNK_DEG), as index pairs. */
export function chunks(pts: readonly V3[]): [number, number][] {
  const out: [number, number][] = [];
  let i0 = 0;
  const cos = Math.cos((CHUNK_DEG * Math.PI) / 180);
  for (let j = 1; j < pts.length; j++) {
    const a = pts[i0] as V3, p = pts[j - 1] as V3, b = pts[j] as V3;
    const lx = b[0] - a[0], lz = b[2] - a[2], ll = Math.hypot(lx, lz);
    const sx = b[0] - p[0], sz = b[2] - p[2], sl = Math.hypot(sx, sz);
    const bent = ll > 0 && sl > 0 && (lx * sx + lz * sz) / (ll * sl) < cos;
    if ((bent || ll > CHUNK_M) && j - 1 > i0) {
      out.push([i0, j - 1]);
      i0 = j - 1;
    }
  }
  if (pts.length - 1 > i0) out.push([i0, pts.length - 1]);
  return out;
}

/** The lamps, cars and runway lights of the band. */
export function buildLights(c: LightsCtx, roads: readonly LightRoadIn[], runways: readonly { a: P2; b: P2 }[]): LightsOut {
  const buf: number[] = [];
  let lamps = 0, cars = 0, runway = 0, carM = 0;
  const byClass: Record<string, number> = {};
  const baseY = (r: LightRoadIn, x: number, z: number): number => c.groundY(x, z) + (r.bridge && c.overWater(x, z) ? c.deckM : 0);
  for (const r of roads) {
    const base = r.cls.replace(/_link$/, '');
    const gap = LAMP_GAP_M[r.cls] ?? 40;
    const h = LAMP_H_M[base] ?? 10;
    const half = Math.max(1, r.lanes) * LANE_M * 0.5;
    const rgb = base === 'secondary' && hash01(r.seed * 3.1) < SODIUM_SHARE ? SODIUM_RGB : LED_RGB;
    let side = 0;
    along(r.line, gap, hash01(r.seed) * gap, (x, z, dx, dz) => {
      // right of the travel direction (x east, z south): (-dz, dx); India keeps left, so the median is on the right
      const off = r.oneway ? half + 0.5 : (side++ % 2 === 0 ? 1 : -1) * (half + 1);
      const lx = x - dz * off, lz = z + dx * off;
      if (!lightAt(c, lx, lz)) return;
      push(buf, lx, baseY(r, lx, lz) + h, lz, LAMP_SIZE_M, rgb, 1.0);
      lamps++;
      byClass[r.cls] = (byClass[r.cls] ?? 0) + 1;
    });
    const cc = CAR_CLASS[r.cls];
    if (!cc) continue;
    // each direction of travel: a one-way carriageway its own, a two-way road both, on its left half
    for (const dir of r.oneway ? [1] : [1, -1]) {
      const line = dir === 1 ? r.line : [...r.line].reverse();
      const lanes = r.oneway ? Math.max(1, r.lanes) : Math.max(1, Math.floor(r.lanes / 2));
      // runs of points in the band
      const runs: V3[][] = [];
      let cur: V3[] = [];
      along(line, STEP_M, 0, (x, z) => {
        if (lightAt(c, x, z)) cur.push([x, baseY(r, x, z) + CAR_H_M, z]);
        else if (cur.length) { runs.push(cur); cur = []; }
      });
      if (cur.length) runs.push(cur);
      let k = 0;
      for (const run of runs) {
        for (const [i0, i1] of chunks(run)) {
          const a = run[i0] as V3, b = run[i1] as V3;
          const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
          if (L < STEP_M) continue;
          carM += L;
          const ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L;
          for (let lane = 0; lane < lanes; lane++) {
            // lanes across the carriageway (one-way) or left of the middle (two-way)
            const off = r.oneway ? (lane - (lanes - 1) / 2) * LANE_M : -(lane + 0.5) * LANE_M;
            const ox = -uz * off, oz = ux * off;
            const seed = r.seed * 7.7 + dir * 3.3 + lane * 1.9 + k * 0.37;
            const v = cc.v[0] + (cc.v[1] - cc.v[0]) * hash01(seed);
            const n = Math.max(1, Math.round(L / (cc.gap * (0.8 + 0.4 * hash01(seed + 1)))));
            for (let i = 0; i < n; i++) {
              const ph = (i + 0.6 * hash01(seed + i * 0.13)) / n;
              push(buf, a[0] + ox, a[1], a[2] + oz, CAR_SIZE_M, [1, 1, 1], 1.0, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Math.round(v) + Math.min(0.999, ph % 1));
              cars++;
            }
          }
          k++;
        }
      }
    }
  }
  for (const rw of runways) {
    // out from the threshold `a`, away from the runway's other end `b`
    const l = Math.hypot(rw.a[0] - rw.b[0], rw.a[1] - rw.b[1]) || 1;
    const ux = (rw.a[0] - rw.b[0]) / l, uz = (rw.a[1] - rw.b[1]) / l;
    const put = (x: number, z: number): void => {
      if (!lightAt(c, x, z)) return;
      push(buf, x, c.groundY(x, z) + ALS_H_M, z, ALS_SIZE_M, ALS_RGB, 1.0);
      runway++;
    };
    for (let d = ALS_GAP_M; d <= ALS_M + 0.1; d += ALS_GAP_M) put(rw.a[0] + ux * d, rw.a[1] + uz * d);
    for (let s = ALS_BAR_GAP_M; s <= ALS_BAR_HALF_M + 0.1; s += ALS_BAR_GAP_M) {
      for (const sg of [1, -1]) put(rw.a[0] + ux * ALS_BAR_AT_M - uz * s * sg, rw.a[1] + uz * ALS_BAR_AT_M + ux * s * sg);
    }
  }
  return { buf: Float32Array.from(buf), count: buf.length / FLOATS, lamps, cars, runway, carKm: Math.round(carM / 100) / 10, byClass };
}

/** The KLT1 file of a lights buffer. */
export function encodeKLT1(buf: Float32Array): Uint8Array {
  const out = new Uint8Array(16 + buf.byteLength);
  const dv = new DataView(out.buffer);
  out.set([75, 76, 84, 49], 0);
  dv.setUint32(4, 1, true);
  dv.setUint32(8, buf.length / FLOATS, true);
  dv.setUint32(12, FLOATS, true);
  for (let i = 0; i < buf.length; i++) dv.setFloat32(16 + i * 4, buf[i] as number, true);
  return out;
}

/** A moving light's place at time t (seconds), as far_lights.gdshader draws it: its chunk start plus the chunk times
 * the fraction of its loop. */
export function carAt(inst: Float32Array | number[], t: number): V3 {
  const x = inst[3] as number, y = inst[7] as number, z = inst[11] as number;
  const mx = inst[16] as number, my = inst[17] as number, mz = inst[18] as number, w = inst[19] as number;
  const L = Math.hypot(mx, my, mz);
  if (L < 1e-3) return [x, y, z];
  const v = Math.floor(w), ph = w - v;
  const f = (((t * v) / L + ph) % 1 + 1) % 1;
  return [x + mx * f, y + my * f, z + mz * f];
}

/** game km to world metres (re-export for build.ts) */
export const kmToWorld = (f: Frame, p: P2): P2 => toWorld(f, p);
