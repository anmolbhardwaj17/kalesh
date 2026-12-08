// The skyline rim past the backdrop band (P2-1021, ROAD_RULES.md section 19.3 "the rim"): one mesh, one draw call,
// on a cylinder RIM_IN_KM to RIM_OUT_KM past the map's edge:
//   towers     OSM buildings TOWER_MIN_M or taller (height, else levels) whose warped place lies past the band
//              (Gurugram, Noida, Faridabad, Ghaziabad), each at its real bearing from India Gate, its depth on the rim
//              eased from how far past the edge the warp would put it (rimDepthKm)
//   chimneys   the standing chimneys of CITED_CHIMNEYS (an OSM node and a cited height each), placed as the towers
//   ridge      the Aravalli from the GLO-30 tile: per RIDGE_STEP_DEG ray from India Gate the highest relief over the
//              plain past the band, drawn as a low tent along the rim where it stands RIDGE_MIN_M or more
//   river      the Yamuna's OSM line through the warp (as the band's water), from RIVER_FROM_KM to RIVER_TO_KM past the edge
//   ground     the rim's own land (round 2, owner 2026-12-04 "Fix pillars first"): the band's ground run on at its fall
//              (groundY) from under the band's end out past RIM_OUT_KM, then an apron down to the far floor; the towers,
//              chimneys and the river stand on it (rimGroundY), so from the air past the edge nothing stands on the
//              floor 120 m under the map as a pale pillar, and each tower is drawn at its own height over its ground
//   marks      the skyline marks of landmark_list.json `skyline` drawn by the rim: their OSM building parts (height,
//              min_height, roof:shape skillion and flat) or buildings, at the mark's real bearing from India Gate and its
//              real distance held to the rim (markPlace); a mark drawn elsewhere (the Signature Bridge, the infra kit)
//              only gets its place
// Grey blockout (decisions.md 2026-12-03) in the far shader (far_lod.gdshader): CUSTOM0's alpha says whether a face
// carries windows (ALPHA_WINDOWS: towers), none (ALPHA_PLAIN: chimneys, the ridge, the river) or a night flood wash
// (ALPHA_FLOOD: the marks). Pure: build.ts reads the files and writes lod/rim.kfl.
//
// Positions: game km (x east, y north, from the design's origin), real km (projection.ts, India Gate origin) and
// world metres (x = km * 1000 + ox, z = -km * 1000 + oz). No mirror.

import { CLASS_BUILT, CLASS_GREEN, CLASS_RGB, CLASS_WATER, bandRgb } from './ring.ts';
import { centroid, pastEdgeKm } from './bandblocks.ts';
import { toKm, toWorld } from './band.ts';
import type { Frame } from './band.ts';
import { emptyMesh } from './farlod.ts';
import type { FarMesh } from './farlod.ts';
import { triangulateRing } from '../mesh/solids.ts';

type P2 = [number, number];
type V3 = [number, number, number];

export const RIM_IN_KM = 3;
export const RIM_OUT_KM = 5;
/** How fast the rim's depth runs from RIM_IN_KM toward RIM_OUT_KM with the warped distance past RIM_IN_KM (km). */
export const RIM_EASE_KM = 8;
export const TOWER_MIN_M = 40;
/** A footprint keeps at most this many corners (every k-th past it): a far silhouette, not a plan. */
export const TOWER_MAX_CORNERS = 16;
export const RIDGE_STEP_DEG = 0.25;
export const RIDGE_MIN_M = 25;
/** The shortest run of rays that is a ridge (degrees). */
export const RIDGE_MIN_RUN_DEG = 2;
/** The ridge is read along each ray from where the warp puts it RIM_IN_KM past the edge out to this real distance. */
export const RIDGE_REACH_KM = 40;
export const RIDGE_SAMPLE_KM = 0.09;
/** Half the window (samples) of the ground's median along a ray: about 0.8 km each way. */
export const RIDGE_WINDOW = 9;
/** The ridge's foot reaches at least this far each side of its crest, and this many times the crest's height. */
export const RIDGE_HALF_M = 600;
export const RIDGE_SLOPE = 4;
/** The ridge's crest stands this far past the edge on its ray; its relief is smoothed over this many rays each way. */
export const RIDGE_DEPTH_KM = 4.5;
export const RIDGE_SMOOTH = 6;
export const RIVER_FROM_KM = 4;
export const RIVER_TO_KM = 12;
export const RIVER_W_M = 300;
export const RIVER_SMOOTH = 8;
/** The rim's budget (P2-1021 acceptance 3). */
export const MAX_TRIS = 60000;
/** The rim stands this far into the ground under the far floor. */
export const SINK_M = 2;

/** The rim's ground: its rings stand where the nearest edge is this far (km) on each ray: under the band's end, the
 * rim out to GROUND_TO_KM on the band's fall, then the apron to the far floor at GROUND_FLOOR_KM. */
export const GROUND_LEVELS_KM = [2.2, 3.4, 4.6];
export const GROUND_TO_KM = RIM_OUT_KM + 0.4;
export const GROUND_FLOOR_KM = GROUND_TO_KM + 2.4;
export const GROUND_STEP_DEG = 0.5;
/** The rim's ground lies this far under the band's ground (the band draws over it where both are). */
export const GROUND_SINK_M = 3;
/** A tower or chimney stands this far into its ground. */
export const FOOT_SINK_M = 4;
/** A building the rim never draws as a prism: a TV or radio mast is a shaft with a pod, not its footprint raised (the
 * Pitampura TV tower, 235 m, was a needle; owner 2026-12-04). */
export const MAST_TAGS: [string, RegExp][] = [['communication:television', /^yes$/], ['communication:radio', /^yes$/], ['man_made', /^(tower|mast|communications_tower)$/], ['tower:type', /^communication$/]];

export const ALPHA_WINDOWS = 255;
export const ALPHA_FLOOD = 128;
export const ALPHA_PLAIN = 0;
/** Grey blockout shades: towers in the band's mass shades (0.46), chimneys a little darker, the marks their stone. */
export const TOWER_RGB: V3 = [117, 117, 117];
export const CHIMNEY_RGB: V3 = [104, 100, 96];
export const RIDGE_RGB: V3 = CLASS_RGB[CLASS_GREEN] as V3;
export const WATER_RGB: V3 = CLASS_RGB[CLASS_WATER] as V3;
/** The rim's ground: the band's built ground at its inner rings, the far floor's tint (far_floor.gdshader) where it
 * meets the floor. */
export const GROUND_IN_RGB: V3 = CLASS_RGB[CLASS_BUILT] as V3;
export const GROUND_OUT_RGB: V3 = bandRgb([0.62, 0.57, 0.47]);

/** The chimneys past the edge that stand today, each with its OSM node and a cited height (P2-1021 search). */
export const CITED_CHIMNEYS: { osm: string; name: string; h: number; source: string }[] = [
  {
    osm: 'node/11935286399',
    name: 'Okhla waste to energy plant stack (Timarpur-Okhla)',
    h: 60,
    source: 'CPCB compliance report in NGT OA 640/2018 (Sukhdev Vihar RWA vs State of NCT of Delhi), stack of the waste to energy plant 60 m: https://www.greentribunal.gov.in/sites/default/files/news_updates/Compliance%20Report%20in%20O.A.%20No.%20640%20of%202018%20Earlier%20O.A.%20No.%2022%20of%202013%20(Sukhdev%20Vihar%20Resident%27s%20Welfare%20Association.%20Vs.%20State%20of%20Delhi%20&%20Ors.).pdf',
  },
];

// ---- placement

/** Compass bearing (degrees clockwise from north) from a to b, km with y north. */
export function bearingDeg(a: readonly number[], b: readonly number[]): number {
  return ((Math.atan2((b[0] as number) - (a[0] as number), (b[1] as number) - (a[1] as number)) * 180) / Math.PI + 360) % 360;
}

/** The smallest difference of two bearings, signed (b less a), degrees. */
export function bearingDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

export function onRay(from: P2, bearing: number, km: number): P2 {
  const r = (bearing * Math.PI) / 180;
  return [from[0] + Math.sin(r) * km, from[1] + Math.cos(r) * km];
}

/** How far along a ray from `from` the edge polygon ends (its last crossing, km; 0 when the ray never crosses it). */
export function edgeAlongKm(polygon: readonly P2[], from: P2, bearing: number): number {
  const r = (bearing * Math.PI) / 180, dx = Math.sin(r), dy = Math.cos(r);
  let best = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j] as P2, b = polygon[i] as P2;
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - from[0]) * ey - (a[1] - from[1]) * ex) / den;
    const s = ((a[0] - from[0]) * dy - (a[1] - from[1]) * dx) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
  }
  return best;
}

/** The rim's depth past the edge (km) for a thing the warp would put `pastKm` past it: RIM_IN_KM, easing to RIM_OUT_KM. */
export function rimDepthKm(pastKm: number): number {
  return RIM_IN_KM + (RIM_OUT_KM - RIM_IN_KM) * (1 - Math.exp(-Math.max(0, pastKm - RIM_IN_KM) / RIM_EASE_KM));
}

export interface RimContext {
  frame: Frame;
  polygon: P2[];
  /** India Gate: its registry position in game km and its real km (Wikidata P625) */
  igGame: P2;
  igReal: P2;
  /** real km to game km (the warp, held past its data: bandblocks.ts extendedRealToGame) */
  r2g: (p: readonly [number, number]) => [number, number];
  /** the visible ground's height at a world point (the band's skirt) and the far floor's height */
  groundY: (x: number, z: number) => number;
  /** the map's ground at the edge nearest a world point: the rim's silhouettes stand on it (the land run on level
   * past the edge), so a mark rises over the city's horizon by its own height, not sunk by the skirt's fall */
  baseY: (x: number, z: number) => number;
  floorY: number;
  /** true where the band draws its ground (the river keeps to the band's ground there, to the floor past it) */
  bandAt: (x: number, z: number) => boolean;
}

/** A thing of the rim (tower, chimney, ridge point): null when the warp keeps it inside the band (the band draws it). */
export function rimPlace(c: RimContext, real: P2): { g: P2; bearing: number; depthKm: number; pastKm: number } | null {
  if (pastEdgeKm(c.r2g(real), c.polygon) < RIM_IN_KM) return null;
  const bearing = bearingDeg(c.igReal, real);
  const e = edgeAlongKm(c.polygon, c.igGame, bearing);
  // one depth for everything on the rim (towers, chimneys, the ridge, the marks): the real distance along the ray past
  // the edge, eased, so what stands nearer in Delhi stands nearer on the rim
  const past = Math.hypot(real[0] - c.igReal[0], real[1] - c.igReal[1]) - e;
  const depthKm = rimDepthKm(past);
  return { g: onRay(c.igGame, bearing, e + depthKm), bearing, depthKm, pastKm: past };
}

/** A skyline mark: its real bearing from India Gate, on the rim by the same depth as the rest (rimDepthKm). */
export function markPlace(c: RimContext, real: P2): { g: P2; bearing: number; depthKm: number; realKm: number } {
  const bearing = bearingDeg(c.igReal, real);
  const realKm = Math.hypot(real[0] - c.igReal[0], real[1] - c.igReal[1]);
  const e = edgeAlongKm(c.polygon, c.igGame, bearing);
  const depthKm = rimDepthKm(realKm - e);
  return { g: onRay(c.igGame, bearing, e + depthKm), bearing, depthKm, realKm };
}

/** The rim's ground at a world point: the band's ground (groundY, its fall run on) less GROUND_SINK_M out to
 * GROUND_TO_KM past the nearest edge, then straight down to the far floor at GROUND_FLOOR_KM, the floor past it. */
export function rimGroundY(c: RimContext, x: number, z: number): number {
  const d = pastEdgeKm(toKm(c.frame, x, z), c.polygon);
  const g = c.groundY(x, z) - GROUND_SINK_M;
  if (d <= GROUND_TO_KM) return g;
  const t = Math.min(1, (d - GROUND_TO_KM) / (GROUND_FLOOR_KM - GROUND_TO_KM));
  const fl = c.floorY - SINK_M;
  return Math.max(fl, g + (fl - g) * t);
}

/** Along a ray from India Gate's game place, the distance (km from India Gate) where the nearest edge is `d` km away. */
export function rayAtPastKm(c: RimContext, bearing: number, d: number): number {
  const e = edgeAlongKm(c.polygon, c.igGame, bearing);
  let lo = e + d, hi = e + d + 30;
  if (pastEdgeKm(onRay(c.igGame, bearing, lo), c.polygon) >= d) return lo;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (pastEdgeKm(onRay(c.igGame, bearing, mid), c.polygon) < d) lo = mid; else hi = mid;
  }
  return hi;
}

/** True for a tagged mast (MAST_TAGS). */
export const isMast = (t: Record<string, string | undefined>): boolean => MAST_TAGS.some(([k, re]) => re.test(String(t[k] ?? '')));

/** A real km ring moved so its anchor lands on a game km point, in world metres (shape and heading kept: no scale). */
export function moveRing(f: Frame, ring: readonly P2[], anchorReal: P2, anchorGame: P2): P2[] {
  const w = toWorld(f, anchorGame);
  const open = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1] ? ring.slice(0, -1) : ring;
  return open.map((p) => [w[0] + (p[0] - anchorReal[0]) * 1000, w[1] - (p[1] - anchorReal[1]) * 1000]);
}

// ---- heights

/** An OSM height: the height tag, else levels (3.2 m a floor and a 1 m parapet); NaN when neither says. */
export function osmHeight(t: Record<string, string | undefined>): number {
  const h = Number.parseFloat(String(t.height ?? '').replace(/m$/, '').trim());
  if (Number.isFinite(h) && h > 0 && h < 1000) return h;
  const lv = Number.parseFloat(String(t['building:levels'] ?? ''));
  return Number.isFinite(lv) && lv >= 1 && lv <= 200 ? lv * 3.2 + 1 : NaN;
}

// ---- mesh

function pushFace(m: FarMesh, pts: readonly V3[], out: V3, rgb: V3, alpha: number, origin: V3): void {
  if (pts.length < 3) return;
  const [a, b, c] = pts as [V3, V3, V3];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  const l = Math.hypot(out[0], out[1], out[2]) || 1;
  const base = m.pos.length / 3;
  for (const p of pts) {
    m.pos.push(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]);
    m.nrm.push(out[0] / l, out[1] / l, out[2] / l);
    m.col.push(rgb[0], rgb[1], rgb[2], alpha);
  }
  // (farlod.ts quad) cross(p1 - p0, p2 - p0) points away from the front of a clockwise front face
  const flip = cx * out[0] + cy * out[1] + cz * out[2] >= 0;
  for (let i = 1; i + 1 < pts.length; i++) {
    if (flip) m.idx.push(base, base + i + 1, base + i);
    else m.idx.push(base, base + i, base + i + 1);
  }
}

/** The plane normal of three points, turned to face up (a roof's). */
function upNormal(a: V3, b: V3, c: V3): V3 {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  return n;
}

/**
 * A prism over a world ring (x, z): walls from `foot` to each corner's top and a roof through the tops (flat, or a
 * skillion when the tops differ). Returns the triangles added.
 */
export function prism(m: FarMesh, ring: readonly P2[], foot: number, tops: readonly number[], rgb: V3, alpha: number, origin: V3): number {
  const n = ring.length;
  if (n < 3) return 0;
  const t0 = m.idx.length;
  let s = 0;
  for (let i = 0; i < n; i++) { const p = ring[i] as P2, q = ring[(i + 1) % n] as P2; s += p[0] * q[1] - q[0] * p[1]; }
  const sg = s >= 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = ring[i] as P2, b = ring[j] as P2;
    const ta = tops[i] as number, tb = tops[j] as number;
    if (ta <= foot && tb <= foot) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    pushFace(m, [[a[0], foot, a[1]], [b[0], foot, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [sg * dz, 0, -sg * dx], rgb, alpha, origin);
  }
  const tri = triangulateRing(ring.map((p) => [p[0], p[1]] as [number, number]));
  for (let k = 0; k + 2 < tri.length; k += 3) {
    const pa = ring[tri[k] as number] as P2, pb = ring[tri[k + 1] as number] as P2, pc = ring[tri[k + 2] as number] as P2;
    const a: V3 = [pa[0], tops[tri[k] as number] as number, pa[1]], b: V3 = [pb[0], tops[tri[k + 1] as number] as number, pb[1]], c: V3 = [pc[0], tops[tri[k + 2] as number] as number, pc[1]];
    pushFace(m, [a, b, c], upNormal(a, b, c), rgb, alpha, origin);
  }
  return (m.idx.length - t0) / 3;
}

/** Every k-th corner of a ring longer than `max` (a far silhouette). */
export function thinRing(ring: readonly P2[], max = TOWER_MAX_CORNERS): P2[] {
  if (ring.length <= max) return [...ring];
  const k = Math.ceil(ring.length / max);
  return ring.filter((_, i) => i % k === 0);
}

/** The tops of a part's corners: flat at `top`, or a skillion falling roofH toward the compass bearing `dir`. */
export function partTops(ring: readonly P2[], top: number, roof: { shape?: string; height?: number; dir?: number }): number[] {
  if (roof.shape !== 'skillion' || !(roof.height && roof.height > 0) || roof.dir === undefined || !Number.isFinite(roof.dir)) return ring.map(() => top);
  const r = (roof.dir * Math.PI) / 180;
  // world x east, z south: the compass bearing's unit vector is (sin, -cos)
  const s = ring.map((p) => p[0] * Math.sin(r) - p[1] * Math.cos(r));
  const lo = Math.min(...s), hi = Math.max(...s);
  return s.map((v) => top - (roof.height as number) * (hi > lo ? (v - lo) / (hi - lo) : 0));
}

// ---- the rim

export interface RimFeatureIn {
  id: string;
  osm: string;
  kind: 'Polygon' | 'Line' | 'Point';
  rings: P2[][];
  tags: Record<string, string>;
}

export interface RimMarkIn {
  id: string;
  name: string;
  /** the real km point its bearing is taken from (the row's position) */
  real: P2;
  drawnBy: 'rim' | 'infra' | 'none';
  /** rim marks: building parts or buildings within withinM of `real`, or a model (P2-1032: `model` its mesh; withinM
   * the circle the band and the towers keep out of) */
  silhouette?: { from: 'parts' | 'buildings' | 'model'; withinM: number; fallbackM?: number; model?: string };
  heightM: number | null;
  /** (P2-1032) the mark's mesh when silhouette.from is model */
  model?: RimMeshIn;
}

/** A far mark's mesh (P2-1032, sources/rimsources.ts readGlbModel): glTF space (x east, y up, z south, metres from
 * the model's origin at its foot), counter-clockwise front faces, raw sRGB bytes per vertex. */
export interface RimMeshIn {
  pos: readonly number[];
  nrm: readonly number[];
  rgb: readonly number[];
  idx: readonly number[];
}

/**
 * (P2-1032) A model mark on the rim: its vertices moved to the world point (x, z), its foot on `foot`, unturned (the
 * model is north up as the world: glTF x east, z south), the faces turned clockwise for Godot (as the glTF importer
 * does), the night flood wash in the alpha over its foot (y over 0); the vertices under the model's foot (its podium's
 * skirt) reach down to skirtY when that is lower. Returns the triangles added and the model's top over its foot.
 */
export function placeModel(m: FarMesh, model: RimMeshIn, x: number, z: number, foot: number, origin: V3, skirtY = -Infinity): { tris: number; top: number } {
  const base = m.pos.length / 3;
  let top = -Infinity;
  for (let i = 0; i < model.pos.length / 3; i++) {
    const px = model.pos[i * 3] as number, py = model.pos[i * 3 + 1] as number, pz = model.pos[i * 3 + 2] as number;
    top = Math.max(top, py);
    // the model's foot (y under 0: its podium's skirt) runs down to skirtY where the ground falls away under it
    m.pos.push(x + px - origin[0], (py < 0 ? Math.min(foot + py, skirtY) : foot + py) - origin[1], z + pz - origin[2]);
    const nx = model.nrm[i * 3] as number, ny = model.nrm[i * 3 + 1] as number, nz = model.nrm[i * 3 + 2] as number;
    const l = Math.hypot(nx, ny, nz) || 1;
    m.nrm.push(nx / l, ny / l, nz / l);
    // (P2-1037) the flood washes the building, never its grounds: the foot and under it (a lawn mound) stay plain
    m.col.push(model.rgb[i * 3] as number, model.rgb[i * 3 + 1] as number, model.rgb[i * 3 + 2] as number, py > 0 ? ALPHA_FLOOD : ALPHA_PLAIN);
  }
  for (let t = 0; t + 2 < model.idx.length; t += 3) m.idx.push(base + (model.idx[t] as number), base + (model.idx[t + 2] as number), base + (model.idx[t + 1] as number));
  return { tris: Math.floor(model.idx.length / 3), top: Number.isFinite(top) ? top : 0 };
}

export interface RimMarkOut {
  id: string;
  name: string;
  drawnBy: 'rim' | 'infra' | 'none';
  realBearing: number;
  gameBearing: number;
  errDeg: number;
  realKm: number;
  depthKm: number;
  /** world metres of the anchor (x, z) and the ground the rim stands it on (y) */
  pos: [number, number];
  groundY: number;
  parts: number;
  tris: number;
  heightM: number | null;
  drawnM: number | null;
  heightFrom: string;
}

export interface RimOut {
  mesh: FarMesh;
  origin: V3;
  towers: { n: number; tris: number; tallest: number; byFrom: Record<string, number>; inBand: number; masts: string[]; list: [string, number, number, number][] };
  chimneys: { osm: string; name: string; h: number; drawn: boolean; why: string }[];
  ridge: { rays: number; drawn: number; maxRelief: number; tris: number; from: number; to: number; runs: { from: number; to: number; maxRelief: number; peakKm: number }[] };
  river: { segments: number; km: number; tris: number };
  ground: { rays: number; tris: number; toKm: number; floorKm: number };
  marks: RimMarkOut[];
  tris: number;
}

/** The real km ring of a feature's outer polygon, and its centroid. */
const outer = (f: RimFeatureIn): P2[] => (f.rings[0] ?? []) as P2[];

export function buildRim(c: RimContext, feats: readonly RimFeatureIn[], marks: readonly RimMarkIn[], dem: ((real: P2) => number | null) | null, origin: V3): RimOut {
  const m = emptyMesh();
  const foot = c.floorY - SINK_M;
  // the marks first: their silhouettes, and the circles the towers keep out of
  const taken: { c: P2; r: number }[] = [];
  const markOut: RimMarkOut[] = [];
  for (const k of marks) {
    const pl = markPlace(c, k.real);
    const w = toWorld(c.frame, pl.g);
    const gameBearing = bearingDeg(c.igGame, pl.g);
    let parts = 0, tris = 0, drawnM: number | null = null, heightFrom = k.drawnBy === 'infra' ? 'drawn by the infra kit' : 'not drawn';
    // a mark drawn by nobody (no sourced silhouette that reads as it yet): its footprints are still kept out of the band and the towers
    if (k.drawnBy === 'none' && k.silhouette) taken.push({ c: k.real, r: k.silhouette.withinM / 1000 + 0.02 });
    if (k.drawnBy === 'rim' && k.silhouette) {
      const within = k.silhouette.withinM / 1000;
      taken.push({ c: k.real, r: within + 0.02 });
      // on the rim's ground (round 2): a mark of the rim stands on the land the towers stand on
      const ground = rimGroundY(c, w[0], w[1]) + GROUND_SINK_M;
      if (k.silhouette.from === 'model') {
        // (P2-1032) a sourced or Blender-made mesh, its foot on the rim's ground
        if (k.model) {
          // on the map's level at the edge (baseY: it rises over the city's horizon by its own height, as the infra
          // marks), its podium's skirt run down to the rim's ground under it (no gap from the air)
          const r = placeModel(m, k.model, w[0], w[1], c.baseY(w[0], w[1]), origin, ground - GROUND_SINK_M - FOOT_SINK_M);
          tris += r.tris;
          parts = 1;
          drawnM = r.top;
          heightFrom = `the model ${k.silhouette.model ?? ''}`.trim();
        } else heightFrom = `no model read for ${k.silhouette.model ?? 'the mark'}`;
      }
      const pick = k.silhouette.from === 'model' ? [] : feats.filter((f) => f.kind === 'Polygon' && (k.silhouette?.from === 'parts' ? f.tags['building:part'] !== undefined && f.tags['building:part'] !== 'no' : f.tags.building !== undefined && f.tags.building !== 'no'))
        .filter((f) => { const ce = centroid(outer(f)); return Math.hypot(ce[0] - k.real[0], ce[1] - k.real[1]) <= within; });
      for (const f of pick) {
        let h = osmHeight(f.tags), from = 'osm';
        if (!Number.isFinite(h)) { h = k.silhouette.fallbackM ?? NaN; from = 'fallback'; }
        if (!Number.isFinite(h)) continue;
        const ring = moveRing(c.frame, outer(f), k.real, pl.g);
        const minH = Number.parseFloat(f.tags.min_height ?? '0') || 0;
        const tops = partTops(ring, ground + h, { shape: f.tags['roof:shape'], height: Number.parseFloat(f.tags['roof:height'] ?? ''), dir: Number.parseFloat(f.tags['roof:direction'] ?? '') });
        tris += prism(m, ring, minH > 0 ? ground + minH : ground - GROUND_SINK_M - FOOT_SINK_M, tops, (f.tags['building:colour'] === 'white' || k.silhouette.from === 'parts') ? [214, 210, 200] : TOWER_RGB, ALPHA_FLOOD, origin);
        parts++;
        drawnM = Math.max(drawnM ?? 0, h);
        heightFrom = from === 'osm' ? `OSM ${k.silhouette.from === 'parts' ? 'building:part' : 'building'} height tags` : `no OSM height: the fallback ${k.silhouette.fallbackM} m`;
      }
    }
    markOut.push({
      id: k.id, name: k.name, drawnBy: k.drawnBy, realBearing: pl.bearing, gameBearing, errDeg: bearingDiff(pl.bearing, gameBearing), realKm: pl.realKm,
      depthKm: pl.depthKm, pos: [w[0], w[1]], groundY: k.drawnBy === 'rim' && k.silhouette?.from !== 'model' ? rimGroundY(c, w[0], w[1]) + GROUND_SINK_M : c.baseY(w[0], w[1]), parts, tris, heightM: k.heightM, drawnM, heightFrom,
    });
  }
  const inTaken = (p: P2): boolean => taken.some((t) => Math.hypot(p[0] - t.c[0], p[1] - t.c[1]) <= t.r);
  // the towers
  const towers: RimOut['towers'] = { n: 0, tris: 0, tallest: 0, byFrom: {}, inBand: 0, masts: [], list: [] };
  for (const f of feats) {
    if (f.kind !== 'Polygon' || f.tags.building === undefined || f.tags.building === 'no') continue;
    const h = osmHeight(f.tags);
    if (!(h >= TOWER_MIN_M)) continue;
    if (isMast(f.tags)) { towers.masts.push(`${f.osm} ${Math.round(h)} m`); continue; }
    const ring0 = outer(f);
    if (ring0.length < 4) continue;
    const ce = centroid(ring0);
    if (inTaken(ce)) continue;
    const pl = rimPlace(c, ce);
    if (!pl) { towers.inBand++; continue; }
    const ring = moveRing(c.frame, thinRing(ring0), ce, pl.g);
    const w = toWorld(c.frame, pl.g);
    // on the rim's ground at its own height (round 2): walls from FOOT_SINK_M under the ground, never from the floor
    const g = rimGroundY(c, w[0], w[1]) + GROUND_SINK_M;
    towers.tris += prism(m, ring, g - GROUND_SINK_M - FOOT_SINK_M, ring.map(() => g + h), TOWER_RGB, ALPHA_WINDOWS, origin);
    towers.n++;
    // [osm id, bearing from India Gate, km past the edge on the rim, height m]
    towers.list.push([f.osm, Math.round(pl.bearing * 10) / 10, Math.round(pl.depthKm * 100) / 100, Math.round(h)]);
    towers.tallest = Math.max(towers.tallest, h);
    const from = f.tags.height !== undefined ? 'height' : 'levels';
    towers.byFrom[from] = (towers.byFrom[from] ?? 0) + 1;
  }
  // the chimneys of CITED_CHIMNEYS
  const chimneys: RimOut['chimneys'] = [];
  for (const ch of CITED_CHIMNEYS) {
    const f = feats.find((q) => q.osm === ch.osm);
    if (!f) { chimneys.push({ ...ch, drawn: false, why: 'not in the OSM extract' }); continue; }
    const p = centroid(outer(f));
    const pl = rimPlace(c, p);
    if (!pl) { chimneys.push({ ...ch, drawn: false, why: 'the warp puts it inside the map or the band (not skyline)' }); continue; }
    const w = toWorld(c.frame, pl.g);
    const r = 4;
    const ring: P2[] = [];
    for (let i = 0; i < 8; i++) ring.push([w[0] + r * Math.cos((i * Math.PI) / 4), w[1] + r * Math.sin((i * Math.PI) / 4)]);
    const g = rimGroundY(c, w[0], w[1]) + GROUND_SINK_M;
    prism(m, ring, g - GROUND_SINK_M - FOOT_SINK_M, ring.map(() => g + ch.h), CHIMNEY_RGB, ALPHA_PLAIN, origin);
    chimneys.push({ ...ch, drawn: true, why: `at bearing ${pl.bearing.toFixed(2)}, ${pl.depthKm.toFixed(2)} km past the edge` });
  }
  // the ridge
  const ridge: RimOut['ridge'] = { rays: 0, drawn: 0, maxRelief: 0, tris: 0, from: NaN, to: NaN, runs: [] };
  if (dem) {
    const t0 = m.idx.length;
    const pts: ({ g: P2; top: number; rel: number; bearing: number } | null)[] = [];
    // (the runs of rays that stand, for the report)
    for (let b = 0; b < 360; b += RIDGE_STEP_DEG) {
      ridge.rays++;
      // where the warp puts the ray RIM_IN_KM past the edge (bisection on the real distance)
      const at = (km: number): P2 => onRay(c.igReal, b, km);
      let lo = 0.5, hi = RIDGE_REACH_KM;
      if (pastEdgeKm(c.r2g(at(hi)), c.polygon) < RIM_IN_KM) { pts.push(null); continue; }
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (pastEdgeKm(c.r2g(at(mid)), c.polygon) < RIM_IN_KM) lo = mid; else hi = mid; }
      const raw: { km: number; h: number }[] = [];
      for (let km = hi; km <= RIDGE_REACH_KM; km += RIDGE_SAMPLE_KM) {
        const h = dem(at(km));
        if (h !== null) raw.push({ km, h });
      }
      if (raw.length < 20) { pts.push(null); continue; }
      // GLO-30 is a surface model (roofs and trees in it): the ground is the median over RIDGE_WINDOW samples, so a
      // tower or a grove is not a hill; a ridge is wide
      const hs: number[] = [];
      let best = -Infinity, bestKm = NaN;
      for (let i = 0; i < raw.length; i++) {
        const win = raw.slice(Math.max(0, i - RIDGE_WINDOW), i + RIDGE_WINDOW + 1).map((q) => q.h).sort((x, y) => x - y);
        const h = win[Math.floor(win.length / 2)] as number;
        hs.push(h);
        if (h > best) { best = h; bestKm = (raw[i] as { km: number }).km; }
      }
      hs.sort((x, y) => x - y);
      const plain = hs[Math.floor(hs.length * 0.25)] as number;
      const rel = best - plain;
      if (!(rel >= RIDGE_MIN_M)) { pts.push(null); continue; }
      if (!rimPlace(c, at(bestKm))) { pts.push(null); continue; }
      // one depth for the whole ridge (RIDGE_DEPTH_KM past the edge on its ray): a crest that stepped in and out with
      // each ray's peak made long wedge ramps (owner 2026-12-04)
      const pl = { g: onRay(c.igGame, b, edgeAlongKm(c.polygon, c.igGame, b) + RIDGE_DEPTH_KM) };
      const w = toWorld(c.frame, pl.g);
      // the ridge keeps its apparent height from India Gate (the rim holds it nearer than it is: its relief shrinks
      // by the same share), so a hill 20 km out never towers over a temple at 7 km
      const shrink = Math.min(1, Math.hypot(pl.g[0] - c.igGame[0], pl.g[1] - c.igGame[1]) / bestKm);
      pts.push({ g: pl.g, top: c.baseY(w[0], w[1]) + rel * shrink, rel, bearing: b });
      const last = ridge.runs[ridge.runs.length - 1];
      if (last && Math.abs(last.to + RIDGE_STEP_DEG - b) < 1e-6) { last.to = b; if (rel > last.maxRelief) { last.maxRelief = Math.round(rel); last.peakKm = Math.round(bestKm * 10) / 10; } }
      else ridge.runs.push({ from: b, to: b, maxRelief: Math.round(rel), peakKm: Math.round(bestKm * 10) / 10 });
      ridge.maxRelief = Math.max(ridge.maxRelief, rel);
    }
    // a ridge is long: a run shorter than RIDGE_MIN_RUN_DEG is a lone hump (a landfill, a flyover in the surface model)
    ridge.runs = ridge.runs.filter((r) => {
      if (r.to - r.from >= RIDGE_MIN_RUN_DEG) return true;
      for (let b = r.from; b <= r.to + 1e-9; b += RIDGE_STEP_DEG) pts[Math.round(b / RIDGE_STEP_DEG)] = null;
      return false;
    });
    ridge.maxRelief = Math.max(0, ...ridge.runs.map((r) => r.maxRelief));
    // the relief smoothed over RIDGE_SMOOTH rays each way and eased to the ground at each end of a run (no cap, no
    // wall end), then a tent per pair of neighbouring rays that both stand
    const n = pts.length;
    const base = pts.map((p) => (p ? c.baseY(...toWorld(c.frame, p.g)) : NaN));
    const top = pts.map((p, i) => {
      if (!p) return NaN;
      let sum = 0, k = 0, end = RIDGE_SMOOTH + 1;
      for (let d = -RIDGE_SMOOTH; d <= RIDGE_SMOOTH; d++) {
        const q = pts[(i + d + n) % n];
        if (q) { sum += q.top - (base[(i + d + n) % n] as number); k++; } else end = Math.min(end, Math.abs(d));
      }
      return (base[i] as number) + (sum / k) * Math.min(1, end / (RIDGE_SMOOTH + 1));
    });
    const tent = (i: number): { t: V3; a: V3; b: V3 } => {
      const p = pts[i] as { g: P2 };
      const w = toWorld(c.frame, p.g);
      const dx = w[0] - toWorld(c.frame, c.igGame)[0], dz = w[1] - toWorld(c.frame, c.igGame)[1];
      const l = Math.hypot(dx, dz) || 1;
      const half = Math.max(RIDGE_HALF_M, RIDGE_SLOPE * ((top[i] as number) - foot));
      return { t: [w[0], top[i] as number, w[1]], a: [w[0] - (dx / l) * half, foot, w[1] - (dz / l) * half], b: [w[0] + (dx / l) * half, foot, w[1] + (dz / l) * half] };
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (!pts[i]) continue;
      ridge.drawn++;
      if (Number.isNaN(ridge.from)) ridge.from = (pts[i] as { bearing: number }).bearing;
      ridge.to = (pts[i] as { bearing: number }).bearing;
      const A = tent(i);
      if (!pts[j]) continue;
      const B = tent(j);
      const inN = upNormal(A.a, B.a, B.t), outN = upNormal(A.b, B.b, B.t);
      pushFace(m, [A.a, B.a, B.t, A.t], inN, RIDGE_RGB, ALPHA_PLAIN, origin);
      pushFace(m, [A.b, B.b, B.t, A.t], outN, RIDGE_RGB, ALPHA_PLAIN, origin);
    }
    ridge.tris = (m.idx.length - t0) / 3;
  }
  // the river: the Yamuna's lines through the warp, past the band's water
  const river = { segments: 0, km: 0, tris: 0 };
  {
    const t0 = m.idx.length;
    for (const f of feats) {
      if (f.kind !== 'Line' || f.tags.waterway !== 'river' || !/yamuna/i.test(`${f.tags.name ?? ''} ${f.tags['name:en'] ?? ''}`)) continue;
      // the warp's held shift changes from ray to ray past its data: the line is smoothed (RIVER_SMOOTH points each
      // way) so it runs on as a river, not a saw
      const raw = (f.rings[0] ?? []).map((p) => c.r2g(p));
      const line = raw.map((_, i) => {
        let sx = 0, sy = 0, k = 0;
        for (let d = -RIVER_SMOOTH; d <= RIVER_SMOOTH; d++) { const q = raw[i + d]; if (q) { sx += q[0]; sy += q[1]; k++; } }
        return [sx / k, sy / k] as P2;
      });
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i] as P2, b = line[i + 1] as P2;
        const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const past = pastEdgeKm(mid, c.polygon);
        if (past < RIVER_FROM_KM || past > RIVER_TO_KM) continue;
        const wa = toWorld(c.frame, a), wb = toWorld(c.frame, b);
        const dx = wb[0] - wa[0], dz = wb[1] - wa[1], l = Math.hypot(dx, dz);
        if (l < 1) continue;
        const ux = dx / l, uz = dz / l, h = RIVER_W_M / 2;
        // each piece reaches half a width past its ends, so the bends close
        const p0: P2 = [wa[0] - ux * h, wa[1] - uz * h], p1: P2 = [wb[0] + ux * h, wb[1] + uz * h];
        // on the band's ground, else on the rim's ground (its sink back: the band's level), else the floor
        const y = (x: number, z: number): number => (c.bandAt(x, z) ? c.groundY(x, z) : rimGroundY(c, x, z) + GROUND_SINK_M) + 0.5;
        const ya = y(wa[0], wa[1]), yb = y(wb[0], wb[1]);
        pushFace(m, [[p0[0] - uz * h, ya, p0[1] + ux * h], [p1[0] - uz * h, yb, p1[1] + ux * h], [p1[0] + uz * h, yb, p1[1] - ux * h], [p0[0] + uz * h, ya, p0[1] - ux * h]], [0, 1, 0], WATER_RGB, ALPHA_PLAIN, origin);
        river.segments++;
        river.km += l / 1000;
      }
    }
    river.tris = (m.idx.length - t0) / 3;
  }
  // the rim's ground (round 2): per GROUND_STEP_DEG ray from India Gate, rings where the nearest edge is
  // GROUND_LEVELS_KM, GROUND_TO_KM and GROUND_FLOOR_KM away, at rimGroundY; a strip of quads between neighbouring rays
  const ground = { rays: 0, tris: 0, toKm: Math.round(GROUND_TO_KM * 10) / 10, floorKm: Math.round(GROUND_FLOOR_KM * 10) / 10 };
  {
    const t0 = m.idx.length;
    const levels = [...GROUND_LEVELS_KM, GROUND_TO_KM, GROUND_FLOOR_KM];
    const rays: { p: V3; rgb: V3 }[][] = [];
    for (let b = 0; b < 360; b += GROUND_STEP_DEG) {
      rays.push(levels.map((d, i) => {
        const w = toWorld(c.frame, onRay(c.igGame, b, rayAtPastKm(c, b, d)));
        const y = i === levels.length - 1 ? c.floorY - SINK_M : rimGroundY(c, w[0], w[1]);
        const t = Math.min(1, Math.max(0, (d - (GROUND_LEVELS_KM[0] as number)) / (GROUND_FLOOR_KM - (GROUND_LEVELS_KM[0] as number))));
        const rgb = GROUND_IN_RGB.map((v, k) => Math.round(v + ((GROUND_OUT_RGB[k] as number) - v) * t)) as V3;
        return { p: [w[0], y, w[1]] as V3, rgb };
      }));
    }
    ground.rays = rays.length;
    const base = (): number => m.pos.length / 3;
    for (let i = 0; i < rays.length; i++) {
      const A = rays[i] as { p: V3; rgb: V3 }[], B = rays[(i + 1) % rays.length] as { p: V3; rgb: V3 }[];
      for (let k = 0; k + 1 < levels.length; k++) {
        const q = [A[k], B[k], B[k + 1], A[k + 1]] as { p: V3; rgb: V3 }[];
        const n0 = base();
        const nrm = upNormal(q[0]!.p, q[1]!.p, q[2]!.p);
        const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
        for (const v of q) {
          m.pos.push(v.p[0] - origin[0], v.p[1] - origin[1], v.p[2] - origin[2]);
          m.nrm.push(nrm[0] / l, nrm[1] / l, nrm[2] / l);
          m.col.push(v.rgb[0], v.rgb[1], v.rgb[2], ALPHA_PLAIN);
        }
        // the same winding rule as pushFace: front face up
        const ux = q[1]!.p[0] - q[0]!.p[0], uz = q[1]!.p[2] - q[0]!.p[2];
        const vx = q[2]!.p[0] - q[0]!.p[0], vz = q[2]!.p[2] - q[0]!.p[2];
        const cy = uz * vx - ux * vz;
        if (cy >= 0) m.idx.push(n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2);
        else m.idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
      }
    }
    ground.tris = (m.idx.length - t0) / 3;
  }
  return { mesh: m, origin, towers, chimneys, ridge, river, ground, marks: markOut, tris: m.idx.length / 3 };
}
