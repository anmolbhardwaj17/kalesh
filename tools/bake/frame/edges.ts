// The edges of the road network in the grey world (P2-193, GREY_TEST_BRIEF.md section 4 and 5, ROAD_RULES.md 21 and
// 22): what harness/design/map/roads/final_network.json says stands where a road stops, built as plain shapes. The four
// manned exits (a row of booths with shut barrier gates, the U-turn line), the closed arms (a barricade in the 30 m
// mouth with its reason as floating text), every side closure (a gate, grille, boom, barricade, bollards or wall by its
// `barrier`, from wall to wall across its arm), the gates (an open gateway of two pillars beside the road, with the
// name), the backdrop lanes outside the pilot (flat grey strips, no lane model) and the map edge (a wall, fence or
// railing on the edge line, the river beyond as a blue band; a gap only where a built road crosses it, shut by a
// barrier). World metres (x east, z south, y up); design km become world metres by X = x * 1000 + offset.x,
// Z = -y * 1000 + offset.z. Pure: the lanes and the ground height come in, boxes, strips, labels and sites go out.
import type { P2 } from '../geom.ts';
import { alongLine, ray } from './edgetrack.ts';
import type { Track } from './edgetrack.ts';
import { pointInRing } from '../geom.ts';
import type { LaneGrid, LaneHit } from './edgelanes.ts';

export type EdgeMat = 'gate' | 'grille' | 'boom' | 'bar' | 'booth' | 'barricade' | 'wall' | 'fence' | 'rail' | 'post' | 'pillar' | 'marker';
export const EDGE_MATS: readonly EdgeMat[] = ['gate', 'grille', 'boom', 'bar', 'booth', 'barricade', 'wall', 'fence', 'rail', 'post', 'pillar', 'marker'];
export type StripMat = 'backdrop' | 'uturn' | 'water';
export const STRIP_MATS: readonly StripMat[] = ['backdrop', 'uturn', 'water'];
export type BarrierKind = 'gate' | 'grille' | 'boom' | 'barricade' | 'bollards' | 'wall' | 'door';
export type SiteKind = 'exit' | 'arm' | 'closure' | 'gate' | 'edge' | 'wall' | 'mouth';

/** A box: centre x, z, its foot y, turned by yaw about +Y (local +X runs along (cos yaw, -sin yaw) in x, z), w along local X, d along local Z. */
export interface EdgeBox {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  mat: EdgeMat;
  collide: boolean;
  site: number;
}

export interface EdgeStrip {
  site: number;
  mat: StripMat;
  widthM: number;
  /** x, y, z per point, world metres, the strip's centre line. */
  pts: number[];
  /** Width at every point where it changes along the strip (a taper); else `widthM` all along. */
  ws?: number[];
}

export interface EdgeLabel {
  site: number;
  text: string;
  x: number;
  y: number;
  z: number;
}

export interface EdgeSite {
  id: string;
  kind: SiteKind;
  name: string;
  barrier: BarrierKind | 'posts' | 'booths' | 'gateway' | 'edge' | 'wall' | 'fence' | 'rail';
  /** The middle of what was built, world metres. */
  x: number;
  y: number;
  z: number;
  /** The way a player pushes into it (unit, x and z): from the open road side into the shut side. */
  dir: [number, number];
  /** Across the way in, wall to wall (m). */
  widthM: number;
  /** The place the data gives (world x, z) and how far the built middle stands from it (m). */
  listed: [number, number];
  offM: number;
  /** Opens with the debug key (a mission set). */
  set: boolean;
  /** What it stops: a car and a walker (a gateway stops nothing). */
  stops: boolean;
  /** No lane of another road crosses it any more (false: it stands where the data says, across a road). */
  clear: boolean;
  /** The vehicles that pass it (access posts: the gap lets a two-wheeler, or an auto too, through); a walker always passes posts. */
  passes?: string[];
  note?: string;
  /** The design piece it shuts, its status, and for an edge crossing what it belongs to (an exit, an arm, or a leak). */
  arm?: string;
  status?: string;
  at?: string;
}

export interface EdgeLayer {
  boxes: EdgeBox[];
  strips: EdgeStrip[];
  labels: EdgeLabel[];
  sites: EdgeSite[];
  /** Points that took no height from a lane or the ground (0 is used), and the first of them. */
  noHeight: number;
  noHeightAt: [number, number][];
}

interface NetPiece {
  id: string;
  src: string;
  status: string;
  widthM: number;
  level: number;
  pts: [number, number][];
  name?: string;
}

export interface EdgeNetwork {
  exits: { id: string; name: string; road: string; at: [number, number]; uTurnLine: { id: string; at: [number, number] } | null }[];
  closedArms: { name: string; how: string; junction: [number, number]; mouth: [[number, number], [number, number]]; closureStandsM: number }[];
  closures: { district: string; at: [number, number]; arm: string; widthM?: number; kind: string; barrier: string; by?: string }[];
  gates: { district: string; name: string; at: [number, number]; what: string }[];
  pieces: NetPiece[];
}

export interface EdgeFile {
  polygon: [number, number][];
  stretches: { name: string; what: string; p: [number, number][] }[];
}

export interface EdgeInput {
  net: EdgeNetwork;
  edge: EdgeFile;
  offset: P2;
  lanes: LaneGrid;
  /** Height of the ground at a world point (the tiles' ground surfaces), or NaN where none is drawn. */
  groundY: (x: number, z: number) => number;
  /** Source of the backdrop pieces that are not built (the pilot builds its own). */
  pilotSrc: string;
  /** True for a built lane of a piece the design leaves open (status open or drive): no closure stands across it. */
  openLane?: (lane: number) => boolean;
  /**
   * Mouths of shut roads with no closure listed (edgechecks.ts openMouths, found on a first build of the layer): a
   * plain shut gate across each (ROAD_RULES.md 22.6: something stands at every road end).
   */
  mouthGates?: readonly { x: number; y: number; z: number; dir: [number, number]; widthM: number; piece: string; status: string; passes?: readonly string[] }[];
}

/** A barrier's kind from the words of `barrier` (final_network.json closures). */
export function barrierKind(text: string): BarrierKind {
  const t = text.toLowerCase();
  if (/bollard/.test(t)) return 'bollards';
  if (/\bboom\b/.test(t)) return 'boom';
  if (/grille/.test(t)) return 'grille';
  if (/sheets|barricade/.test(t)) return 'barricade';
  if (/steel door/.test(t)) return 'door';
  if (/the wall itself/.test(t)) return 'wall';
  return 'gate';
}

/** Access posts (P2-218): the post's side, and the clear gap between two posts that lets an auto (1.4 m wide) but not a car (1.9 m) through, and a two-wheeler (0.6 m) but not an auto (m). */
export const POST_M = 0.24;
export const AUTO_GAP_M = 1.6;
export const TWO_WHEELER_GAP_M = 1.0;

/** Where the posts of a row stand across a mouth w wide (offsets from its middle): centred, `gap` clear between two, one at each end. */
export function postStations(w: number, gap: number): number[] {
  const step = gap + POST_M;
  const n = Math.max(1, Math.floor((w - POST_M) / step) + 1);
  const span = (n - 1) * step;
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(-span / 2 + k * step);
  // the end gaps: a post at each wall end when the gap left there is wider than a post
  if ((w - span) / 2 > POST_M + 0.05) out.unshift(-w / 2 + POST_M / 2), out.push(w / 2 - POST_M / 2);
  return out.map((t) => Math.round(t * 1000) / 1000);
}

/** A barrier this tall stops a walker (the on-foot vault takes walls up to 1.3 m, game/characters/vault.gd). */
export const STOP_H = 2.2;
/** A closure stands this far into its arm at most when the data's spot is across another road (m). */
export const SLIDE_MAX_M = 24;
/** Posts and a boom stand up to this far in front of a closure's line (m). */
const FRONT_M = 1.2;
/** A side closure follows its arm this far in to stand across the arm's own lanes, past the junction's box (m). */
export const CLOSURE_SLIDE_M = 44;
const SLIDE_STEP_M = 2;
/** Lanes this near (m) in height to a barrier are on its level. */
const SAME_LEVEL_M = 2.5;
/** A lane whose direction is this close to the way in runs into the arm (the arm's own lanes); others cross it. */
const ALONG_DOT = 0.6;
/** A mouth strip whose edges lie within this of the built road's edges starts at its own width (m). */
const EDGE_MEET_M = 0.3;
const WALL_H: Record<string, number> = { fence: 3, wall: 2.2, rail: 2.2, works: 2.4, toll: 2.4, scrub: 2.2, forest: 2.2, bund: 2.2 };
const SEG_M = 20;
/** A side closure with no clear place on its arm stands at a mouth gate of rule 22.6 this near its spot (m). */
const PLACE_AT_MOUTH_M = 60;
/** A closed arm's mouth strip runs this far under the built road's surface where it lies on it (m). */
const UNDER_ROAD_M = 0.05;
/** Strips lie this far over the highest ground under them (m). */
export const STRIP_LIFT_M = 0.06;
/** A closure reaches this far past its arm's width on each side (m): an auto got round a 3.9 m gate on a 3.5 m gali. */
const CLOSURE_PAST_M = 1.2;
/** An exit's booth row reaches this far past the centre of its outer lanes (m). */
const EXIT_PAST_LANE_M = 6;

const r2 = (v: number): number => Math.round(v * 100) / 100;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const unit = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};
/** yaw so that local +X runs along (ax, az). */
const yawOf = (ax: number, az: number): number => Math.atan2(-az, ax);

export function buildEdgeLayer(inp: EdgeInput): EdgeLayer {
  const { net, edge, offset, lanes } = inp;
  const W = (q: readonly [number, number]): P2 => ({ x: q[0] * 1000 + offset.x, z: -q[1] * 1000 + offset.z });
  const ring = edge.polygon.map((q) => W(q));
  const out: EdgeLayer = { boxes: [], strips: [], labels: [], sites: [], noHeight: 0, noHeightAt: [] };
  const groundAt = (x: number, z: number): number => {
    const g = inp.groundY(x, z);
    if (Number.isFinite(g)) return g;
    const l = lanes.near(x, z, 40)[0];
    if (l) return l.y;
    out.noHeight++;
    if (out.noHeightAt.length < 12) out.noHeightAt.push([r2(x), r2(z)]);
    return NaN;
  };
  /** The height at a point on the level of `near` lanes (layer 0 unless a level is given). */
  const heightAt = (x: number, z: number, layer = 0): number => {
    const l = lanes.near(x, z, 6).find((h) => (lanes.lanes[h.lane]?.layer ?? 0) === layer);
    if (l) return l.y;
    const g = groundAt(x, z);
    return Number.isFinite(g) ? g : 0;
  };
  /** A strip's height at q: over the ground at its middle and both edges (a cross slope must not bury an edge). */
  const stripY = (q: P2, along: [number, number], w: number): number => {
    const ax = -along[1];
    const az = along[0];
    const ys = [inp.groundY(q.x, q.z), inp.groundY(q.x + (ax * w) / 2, q.z + (az * w) / 2), inp.groundY(q.x - (ax * w) / 2, q.z - (az * w) / 2)].filter((v) => Number.isFinite(v));
    return ys.length ? Math.max(...ys) + STRIP_LIFT_M : NaN;
  };
  const byId = new Map<string, NetPiece[]>();
  for (const p of net.pieces) {
    const k = p.id.replace(/~\d+$/, '');
    const list = byId.get(k) ?? [];
    list.push(p);
    byId.set(k, list);
  }
  const box = (b: Omit<EdgeBox, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'yaw'> & { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }): void => {
    out.boxes.push({ ...b, x: r3(b.x), y: r3(b.y), z: r3(b.z), w: r3(b.w), h: r3(b.h), d: r3(b.d), yaw: r3(b.yaw) });
  };
  /** Cross lanes of another road on the level of y that the segment of width w across c (way in dir) cuts. */
  // a lane that crosses the barrier's line, or runs within half its width of it (a barrier lying along a road it
  // should stand across: the closure's spot is the junction node on the middle of that road)
  // `strict` (a side closure): a lane of a road the design leaves open counts whatever its direction, and so does a
  // junction path. A shut lane that leaves a main road at a shallow angle has the road's lanes running along its own
  // way in, and a barrier across the lane's mouth then stands across the main road too; a barrier inside a junction's
  // box cuts the turns of the roads beside it and leaves the arm's own lanes open behind it.
  // strict 1: open lanes; strict 2: junction paths too.
  const crossLanes = (c: P2, dir: [number, number], w: number, y: number, strict = 0): LaneHit[] => {
    const ax = -dir[1];
    const az = dir[0];
    const cross = (h: LaneHit): boolean => Math.abs(h.y - y) < SAME_LEVEL_M && (Math.abs(h.dx * dir[0] + h.dz * dir[1]) < ALONG_DOT || (strict >= 1 && inp.openLane?.(h.lane) === true) || (strict >= 2 && lanes.lanes[h.lane]?.kind === 'path'));
    const hits = lanes.crossings(c.x - (ax * w) / 2, c.z - (az * w) / 2, c.x + (ax * w) / 2, c.z + (az * w) / 2).filter(cross);
    if (hits.length) return hits;
    for (let t = -w / 2; t <= w / 2 + 1e-6; t += 1) {
      for (const h of lanes.near(c.x + ax * t, c.z + az * t, 2.5)) {
        if (cross(h) && h.d < (lanes.lanes[h.lane]?.widthM ?? 3) / 2 + 0.3) return [h];
      }
    }
    return [];
  };
  /** Moves a barrier along its way in until no cross lane is under it. */
  /** The barrier at q stands across a built lane of a shut road that runs along its way in: the arm's own lanes. */
  const onArm = (q: P2, dir: [number, number], w: number, y: number): boolean => lanes.near(q.x, q.z, w / 2).some((h) => lanes.lanes[h.lane]?.kind === 'lane' && inp.openLane?.(h.lane) !== true && Math.abs(h.y - y) < SAME_LEVEL_M && Math.abs(h.dx * dir[0] + h.dz * dir[1]) >= ALONG_DOT);
  /** Moves a barrier along its track until no cross lane is under it. */
  const slide = (track: Track, w: number, strict = 0, least = w, maxM = SLIDE_MAX_M): { c: P2; y: number; off: number; clear: boolean; w: number; dir: [number, number] } => {
    const spots: { q: P2; dir: [number, number]; y: number; s: number }[] = [];
    for (let s = 0; s <= maxM; s += SLIDE_STEP_M) {
      const t = track(s);
      if (!t) break;
      spots.push({ ...t, y: heightAt(t.q.x, t.q.z), s });
    }
    const first = spots[0] ?? { q: { x: 0, z: 0 }, dir: [1, 0] as [number, number], y: 0, s: 0 };
    // a side closure shuts its own arm: where the arm is built (a pilot street) it stands across the arm's lanes,
    // past the junction's box (no junction path under it) and clear of every open lane; where it finds no such place
    // at its full width it stands at `least` (the arm's own width): a mouth squeezed between two open roads has no
    // room for the reach into the walls
    const built = strict > 0 && spots.some((p) => onArm(p.q, p.dir, w, p.y));
    const widths = least < w - 1e-6 ? [w, least] : [w];
    // first a place with no junction path under it (across the arm's lanes, else anywhere on its line), then one
    // clear of the open lanes only: a barrier on the paths of a junction cuts the turns of the roads that meet there
    for (let level = strict; level >= Math.min(strict, 1); level--) {
      for (const need of built ? [true, false] : [false]) {
        for (const ww of widths) {
          for (const p of spots) {
            if (need && !onArm(p.q, p.dir, ww, p.y)) continue;
            // the posts and the boom stand up to FRONT_M in front of the line: that strip is kept clear too
            const front = { x: p.q.x - p.dir[0] * FRONT_M, z: p.q.z - p.dir[1] * FRONT_M };
            if (crossLanes(p.q, p.dir, ww, p.y, level).length === 0 && (strict === 0 || crossLanes(front, p.dir, ww, p.y, level).length === 0)) return { c: p.q, y: p.y, off: p.s, clear: true, w: ww, dir: p.dir };
          }
        }
      }
    }
    // no clear place: the place the cross lanes alone give (the road it meets); for a side closure the place on its
    // line with the fewest open lanes under it, the deepest of those: listed as across a road
    if (strict === 0) {
      for (const p of spots) if (crossLanes(p.q, p.dir, w, p.y, 0).length === 0) return { c: p.q, y: p.y, off: p.s, clear: true, w, dir: p.dir };
      return { c: first.q, y: first.y, off: 0, clear: false, w, dir: first.dir };
    }
    let best = first;
    let fewest = Infinity;
    for (const p of spots) {
      const n = crossLanes(p.q, p.dir, least, p.y, 1).length;
      if (n <= fewest) {
        fewest = n;
        best = p;
      }
    }
    return { c: best.q, y: best.y, off: best.s, clear: false, w: least, dir: best.dir };
  };
  // offM: the distance from the listed place to what was built across the way (its line from wall to wall)
  const addSite = (s: Omit<EdgeSite, 'x' | 'y' | 'z' | 'offM' | 'widthM'> & { x: number; y: number; z: number; widthM: number }): number => {
    const ax = -s.dir[1];
    const az = s.dir[0];
    const along = (s.listed[0] - s.x) * s.dir[0] + (s.listed[1] - s.z) * s.dir[1];
    const across = Math.max(0, Math.abs((s.listed[0] - s.x) * ax + (s.listed[1] - s.z) * az) - s.widthM / 2);
    out.sites.push({ ...s, x: r2(s.x), y: r2(s.y), z: r2(s.z), widthM: r2(s.widthM), dir: [r3(s.dir[0]), r3(s.dir[1])], offM: r2(Math.hypot(along, across)), listed: [r2(s.listed[0]), r2(s.listed[1])] });
    return out.sites.length - 1;
  };

  /** The shapes of one barrier across a mouth: centre c on the level y, way in dir, w wall to wall. */
  const barrier = (kind: BarrierKind, c: P2, y: number, dir: [number, number], w: number, site: number): void => {
    const ax = -dir[1];
    const az = dir[0];
    const yaw = yawOf(ax, az);
    // the ground under both ends: the panel reaches down to the lower one
    const yl = Math.min(y, groundAt(c.x - (ax * w) / 2, c.z - (az * w) / 2), groundAt(c.x + (ax * w) / 2, c.z + (az * w) / 2));
    const foot = Math.min(y, Number.isFinite(yl) ? Math.max(yl, y - 1.5) : y) - 0.2;
    const lift = y - foot;
    const at = (t: number, k = 0): P2 => ({ x: c.x + ax * t + dir[0] * k, z: c.z + az * t + dir[1] * k });
    const posts = (h: number, mat: EdgeMat): void => {
      for (const t of [-w / 2, w / 2]) {
        const p = at(t);
        box({ ...p, y: foot, yaw, w: 0.4, h: h + lift, d: 0.4, mat, collide: true, site });
      }
    };
    if (kind === 'wall') {
      box({ ...c, y: foot, yaw, w: w + 0.4, h: 3 + lift, d: 0.45, mat: 'wall', collide: true, site });
      return;
    }
    if (kind === 'barricade') {
      box({ ...c, y: foot, yaw, w, h: STOP_H + lift, d: 0.25, mat: 'barricade', collide: true, site });
      for (const t of [-w / 2 + 0.6, w / 2 - 0.6]) box({ ...at(t, -0.5), y: foot, yaw, w: 0.2, h: 0.6 + lift, d: 0.9, mat: 'post', collide: true, site });
      return;
    }
    if (kind === 'bollards') {
      const n = Math.max(2, Math.ceil(w / 1.4) + 1);
      for (let i = 0; i < n; i++) box({ ...at(-w / 2 + 0.4 + ((w - 0.8) * i) / (n - 1), -1.2), y: foot, yaw, w: 0.24, h: 0.95 + lift, d: 0.24, mat: 'post', collide: true, site });
      box({ ...c, y: foot, yaw, w, h: STOP_H + lift, d: 0.12, mat: 'gate', collide: true, site });
      posts(STOP_H + 0.4, 'pillar');
      return;
    }
    if (kind === 'boom') {
      // the boom across the way in front, the shut gate behind it, the guard hut beside the post on the shut side
      box({ ...c, y: foot, yaw, w, h: STOP_H + lift, d: 0.12, mat: 'grille', collide: true, site });
      box({ ...at(0, -0.8), y: y + 0.95, yaw, w: w - 0.2, h: 0.12, d: 0.12, mat: 'bar', collide: false, site });
      box({ ...at(w / 2 - 0.3, -0.8), y: foot, yaw, w: 0.35, h: 1.05 + lift, d: 0.35, mat: 'post', collide: true, site });
      // the hut stands beside the post where no open lane and no junction path runs within 3.2 m of it (on a road
      // that passes the mouth it would stand in a lane: the grey drive hit one); with a lane on both sides there is none
      const side = [1, -1].find((sg) => {
        const hp = at(sg * (w / 2 + 1.2), 1.4);
        return !lanes.near(hp.x, hp.z, 3.2).some((h) => Math.abs(h.y - y) < SAME_LEVEL_M && (inp.openLane?.(h.lane) === true || lanes.lanes[h.lane]?.kind === 'path'));
      });
      if (side !== undefined) box({ ...at(side * (w / 2 + 1.2), 1.4), y: foot, yaw, w: 1.6, h: 2.5 + lift, d: 1.8, mat: 'booth', collide: true, site });
      posts(STOP_H + 0.3, 'pillar');
      return;
    }
    const mat: EdgeMat = kind === 'grille' ? 'grille' : 'gate';
    box({ ...c, y: foot, yaw, w, h: (kind === 'door' ? 3 : STOP_H) + lift, d: 0.12, mat, collide: true, site });
    posts((kind === 'door' ? 3 : STOP_H) + 0.4, 'pillar');
  };

  /**
   * A row of access posts across a mouth (P2-218): posts POST_M square every `gap` plus a post, centred, with a post at
   * each wall end, so no gap is wider than `gap` (a car is 1.9 m wide, an auto 1.4 m, a two-wheeler 0.6 m), and a
   * pillar at each end. A walker passes.
   */
  const accessPosts = (c: P2, y: number, dir: [number, number], w: number, gap: number, site: number): void => {
    const ax = -dir[1];
    const az = dir[0];
    const yaw = yawOf(ax, az);
    const yl = Math.min(y, groundAt(c.x - (ax * w) / 2, c.z - (az * w) / 2), groundAt(c.x + (ax * w) / 2, c.z + (az * w) / 2));
    const foot = Math.min(y, Number.isFinite(yl) ? Math.max(yl, y - 1.5) : y) - 0.2;
    const lift = y - foot;
    for (const t of postStations(w, gap)) box({ x: c.x + ax * t, y: foot, z: c.z + az * t, yaw, w: POST_M, h: 0.95 + lift, d: POST_M, mat: 'post', collide: true, site });
    for (const t of [-w / 2 - 0.3, w / 2 + 0.3]) box({ x: c.x + ax * t, y: foot, z: c.z + az * t, yaw, w: 0.4, h: 1.4 + lift, d: 0.4, mat: 'pillar', collide: true, site });
  };

  // the shut pieces of the network by their end points (P2-218): a closure that finds no clear place on its own line
  // follows the shut road it closes on from there (a short mouth piece, a median gap: straight on ran across the
  // open road beyond), or, on an arm the design leaves open, the shut road that meets it at the closure's end
  const keyOf = (q: P2): string => `${Math.round(q.x * 2)}_${Math.round(q.z * 2)}`;
  const shutAt = new Map<string, P2[][]>();
  for (const q of net.pieces) {
    if (q.status === 'open' || q.status === 'drive' || q.pts.length < 2) continue;
    const pts = q.pts.map(W);
    for (const line of [pts, [...pts].reverse()]) {
      const k = keyOf(line[0] as P2);
      const list = shutAt.get(k) ?? [];
      list.push(line);
      shutAt.set(k, list);
    }
  }
  /** The line on from its last point along the shut pieces that go on most nearly straight, to at least `need` m. */
  const shutChain = (line: readonly P2[], need: number): P2[] => {
    const out = [...line];
    let len = 0;
    for (let k = 0; k + 1 < out.length; k++) len += Math.hypot((out[k + 1] as P2).x - (out[k] as P2).x, (out[k + 1] as P2).z - (out[k] as P2).z);
    for (let guard = 0; guard < 12 && len < need && out.length >= 2; guard++) {
      const e = out[out.length - 1] as P2;
      const pv = out[out.length - 2] as P2;
      const d0 = unit(e.x - pv.x, e.z - pv.z);
      const back = out.length >= 2 ? (out[out.length - 2] as P2) : null;
      let best: P2[] | null = null;
      let bestDot = -2;
      for (const cand of shutAt.get(keyOf(e)) ?? []) {
        const n1 = cand[1] as P2;
        if (back && Math.hypot(n1.x - back.x, n1.z - back.z) < 0.5) continue;
        const d1 = unit(n1.x - e.x, n1.z - e.z);
        const dot = d0[0] * d1[0] + d0[1] * d1[1];
        if (dot > bestDot) {
          bestDot = dot;
          best = cand;
        }
      }
      if (!best || bestDot < -0.2) break;
      for (let k = 1; k < best.length; k++) {
        len += Math.hypot((best[k] as P2).x - (out[out.length - 1] as P2).x, (best[k] as P2).z - (out[out.length - 1] as P2).z);
        out.push(best[k] as P2);
      }
    }
    return out;
  };
  /** The shut roads that leave the point q (within 1 m of a piece end), each as its line from there. */
  const shutFrom = (q: P2): P2[][] => {
    const found: P2[][] = [];
    for (const [k, lines] of shutAt) {
      const [kx, kz] = k.split('_').map(Number) as [number, number];
      if (Math.abs(kx / 2 - q.x) < 1.5 && Math.abs(kz / 2 - q.z) < 1.5) found.push(...lines);
    }
    return found;
  };

  // -- side closures
  for (const [i, cl] of net.closures.entries()) {
    const p = W(cl.at);
    const arms = byId.get(cl.arm) ?? [];
    let best: { piece: NetPiece; d: number; dir: [number, number]; line: P2[] } | null = null;
    for (const piece of arms.length ? arms : net.pieces.filter((q) => q.pts.some((v) => Math.abs(v[0] * 1000 + offset.x - p.x) < 60 && Math.abs(-v[1] * 1000 + offset.z - p.z) < 60))) {
      const pts = piece.pts.map(W);
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k] as P2;
        const b = pts[k + 1] as P2;
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / L2));
        const d = Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t);
        if (best && best.d <= d) continue;
        // the way in runs from the arm's end nearer the closure into the arm
        const first = pts[0] as P2;
        const last = pts[pts.length - 1] as P2;
        const intoB = Math.hypot(p.x - first.x, p.z - first.z) <= Math.hypot(p.x - last.x, p.z - last.z);
        // the arm's line from the point nearest the closure onward, the way in
        const foot = { x: a.x + vx * t, z: a.z + vz * t };
        best = { piece, d, dir: intoB ? unit(vx, vz) : unit(-vx, -vz), line: intoB ? [foot, ...pts.slice(k + 1)] : [foot, ...pts.slice(0, k + 1).reverse()] };
      }
    }
    const kind = barrierKind(cl.barrier);
    // where the arm is itself a road the design leaves open (a lane that runs on into backdrop), the closure stands
    // past the arm's end: the way in points out of the arm
    const armOpen = best !== null && (best.piece.status === 'open' || best.piece.status === 'drive');
    const dir0: [number, number] = best ? (armOpen ? [-best.dir[0], -best.dir[1]] : best.dir) : [1, 0];
    // wall to wall: the built road can be wider than the design's width (footpaths, a pilot strip), so the ends
    // reach CLOSURE_PAST_M into the walls on each side
    const w0 = Math.max(cl.widthM ?? 0, best?.piece.widthM ?? 0, 3);
    // never across a lane of a road the design leaves open (ROAD_RULES.md 22.5: the closure spans its own mouth)
    // it follows its arm's own line from the junction (the listed spot), up to CLOSURE_SLIDE_M in
    let s = slide(best && !armOpen && best.d < 5 ? alongLine(best.line) : ray(p, dir0), w0 + 2 * CLOSURE_PAST_M, 2, w0 + 0.6, CLOSURE_SLIDE_M);
    // no clear place (P2-218): along the shut road it closes, on from its arm's line (a mouth piece of 8 m, a median
    // gap), or on an open arm the shut road that leaves the arm's end at the closure; the first clear place wins
    if (!s.clear && best) {
      const near = best.line[0] as P2;
      const tracks = armOpen ? [...shutFrom(Math.hypot(near.x - p.x, near.z - p.z) < 1.5 ? near : p), ...shutFrom(best.line[best.line.length - 1] as P2)].map((l) => shutChain(l, CLOSURE_SLIDE_M + 20)) : best.d < 5 ? [shutChain(best.line, CLOSURE_SLIDE_M + 20)] : [];
      for (const line of tracks) {
        const t = slide(alongLine(line), w0 + 2 * CLOSURE_PAST_M, 2, w0 + 0.6, CLOSURE_SLIDE_M);
        if (t.clear) {
          s = t;
          break;
        }
      }
    }
    const dir = s.dir;
    // wall to wall on the built arm: the line is moved and widened to span every lane of the arm's strip there (the
    // design's line can lie a lane's width off the built strip: a barrier centred on it left one lane open beside it)
    let w = s.w;
    if (s.clear) {
      const ax = -dir[1];
      const az = dir[0];
      const hits = lanes.near(s.c.x, s.c.z, 16).filter((h) => lanes.lanes[h.lane]?.kind === 'lane' && inp.openLane?.(h.lane) !== true && Math.abs(h.y - s.y) < SAME_LEVEL_M && Math.abs(h.dx * dir[0] + h.dz * dir[1]) >= ALONG_DOT && Math.abs((h.x - s.c.x) * dir[0] + (h.z - s.c.z) * dir[1]) < 2);
      const strip = (h: LaneHit): string => (/^(f?s\d+)\./.exec(lanes.lanes[h.lane]?.id ?? '') ?? [])[1] ?? '';
      const own = hits.find((h) => Math.abs((h.x - s.c.x) * ax + (h.z - s.c.z) * az) < s.w / 2);
      if (own && strip(own)) {
        let lo = Infinity;
        let hi = -Infinity;
        for (const h of hits) {
          if (strip(h) !== strip(own)) continue;
          const lat = (h.x - s.c.x) * ax + (h.z - s.c.z) * az;
          const half = (lanes.lanes[h.lane]?.widthM ?? 3) / 2;
          lo = Math.min(lo, lat - half);
          hi = Math.max(hi, lat + half);
        }
        const c2 = { x: s.c.x + (ax * (lo + hi)) / 2, z: s.c.z + (az * (lo + hi)) / 2 };
        const w2 = Math.max(hi - lo + 2 * CLOSURE_PAST_M, Math.min(w, hi - lo + 2 * CLOSURE_PAST_M));
        const moved = Math.abs((lo + hi) / 2) > 0.3 || Math.abs(w2 - w) > 0.3;
        for (const ww of moved ? [w2, hi - lo + 0.6] : []) {
          if (crossLanes(c2, dir, ww, s.y, 2).length === 0 || crossLanes(c2, dir, ww, s.y, 1).length === 0) {
            s.c = c2;
            w = ww;
            break;
          }
        }
      }
    }
    const set = best?.piece.status === 'set' || /opens (in|only)/.test(`${cl.kind} ${cl.barrier}`);
    const site = addSite({ id: `C${String(i + 1).padStart(4, '0')}`, kind: 'closure', name: cl.kind, barrier: kind, ...s.c, y: s.y, dir, widthM: w, listed: [p.x, p.z], set, stops: s.clear, clear: s.clear, arm: cl.arm, status: best?.piece.status ?? 'missing', ...(best ? (s.clear ? {} : { note: 'no place on its arm is clear of the lanes and turns of open roads: not built here (a barrier there would shut a road the design leaves open); where its arm has built lanes a gate of rule 22.6 shuts the mouth' }) : { note: 'its arm is not a piece of the network: turned east' }) });
    if (!s.clear) continue;
    barrier(kind, s.c, s.y, dir, w, site);
  }

  // -- mouths of shut roads the data lists no closure for: a plain shut gate across the shut lane, by rule 22.6; at
  // the mouth of a road the design leaves open but shuts to the car (or the auto), a row of access posts whose gap
  // lets the vehicles the road allows through (P2-218, rule 22.6)
  for (const [i, m] of (inp.mouthGates ?? []).entries()) {
    const c = { x: m.x, z: m.z };
    const passes = [...(m.passes ?? [])];
    if (passes.length) {
      const site = addSite({ id: `M${String(i + 1).padStart(4, '0')}`, kind: 'mouth', name: `access posts at the mouth of a road ${m.status}: ${passes.includes('auto') ? 'an auto and a two-wheeler pass' : 'a two-wheeler passes'} (rule 22.6)`, barrier: 'posts', ...c, y: m.y, dir: m.dir, widthM: m.widthM, listed: [m.x, m.z], set: false, stops: true, clear: true, passes, arm: m.piece, status: m.status });
      accessPosts(c, m.y, m.dir, m.widthM, passes.includes('auto') ? AUTO_GAP_M : TWO_WHEELER_GAP_M, site);
      continue;
    }
    // a side closure of the data that found no place on its arm clear of the open roads (acrossARoad) stands here
    // when this is the mouth of its arm, or the mouth nearest its spot (P2-218): its own barrier, at the place the
    // rule found, so the data's closure is built and the mouth is shut by it
    const unplaced = out.sites.findIndex((x) => x.kind === 'closure' && !x.clear && !x.note?.startsWith('placed') && (x.arm === m.piece.replace(/~\d+$/, '') || Math.hypot(x.listed[0] - m.x, x.listed[1] - m.z) < PLACE_AT_MOUTH_M));
    if (unplaced >= 0) {
      const cs = out.sites[unplaced] as EdgeSite;
      out.sites[unplaced] = { ...cs, x: r2(m.x), y: r2(m.y), z: r2(m.z), dir: [r3(m.dir[0]), r3(m.dir[1])], widthM: r2(m.widthM), offM: r2(Math.hypot(cs.listed[0] - m.x, cs.listed[1] - m.z)), stops: true, clear: true, note: `placed at the mouth of ${m.piece} that rule 22.6 found (no place on its arm was clear of the open roads)` };
      barrier(cs.barrier as BarrierKind, c, m.y, m.dir, m.widthM, unplaced);
      continue;
    }
    const site = addSite({ id: `M${String(i + 1).padStart(4, '0')}`, kind: 'mouth', name: `a shut gate at the mouth of a ${m.status} road with no closure listed (rule 22.6)`, barrier: 'gate', ...c, y: m.y, dir: m.dir, widthM: m.widthM, listed: [m.x, m.z], set: m.status === 'set', stops: true, clear: true, arm: m.piece, status: m.status });
    barrier('gate', c, m.y, m.dir, m.widthM, site);
  }

  // -- closed arms: a barricade in the 30 m mouth, the mouth as a shut stub, the reason above it
  for (const [i, a] of net.closedArms.entries()) {
    const j = W(a.junction);
    const m = W(a.mouth[1]);
    const dir = unit(m.x - j.x, m.z - j.z);
    let wid = 7;
    for (const piece of net.pieces) {
      const e0 = W(piece.pts[0] as [number, number]);
      const e1 = W(piece.pts[piece.pts.length - 1] as [number, number]);
      if (Math.hypot(e0.x - j.x, e0.z - j.z) < 15 || Math.hypot(e1.x - j.x, e1.z - j.z) < 15) wid = Math.max(wid, piece.widthM);
    }
    const w = Math.min(21, wid) + 1;
    const s = slide(ray(m, dir), w);
    const site = addSite({ id: `A${String(i + 1).padStart(2, '0')}`, kind: 'arm', name: a.name, barrier: 'barricade', ...s.c, y: s.y, dir, widthM: w, listed: [m.x, m.z], set: false, stops: true, clear: s.clear, note: a.how });
    barrier('barricade', s.c, s.y, dir, w, site);
    // the mouth as a strip on the ground from the junction to the barricade, one surface with the built road (P2-218,
    // A01 Pusa Road: a strip that began only where it was clear of every lane left a band of grass between the
    // junction's kerb and the mouth, and the player saw the road stop and start again). Where it lies on the built
    // junction it runs just under the road's own surface (the road draws over it), and it comes up to the ground
    // past the kerb; never under the ground
    const stub: number[] = [];
    for (let t = 0; t <= 30 + s.off + 0.3; t += 2) {
      const q = { x: j.x + dir[0] * t, z: j.z + dir[1] * t };
      const sy = stripY(q, dir, w - 1);
      if (!Number.isFinite(sy)) {
        if (stub.length >= 6) break;
        stub.length = 0;
        continue;
      }
      const road = lanes.near(q.x, q.z, 12).filter((h) => Math.abs(h.y - sy) < 3 && h.d < (lanes.lanes[h.lane]?.widthM ?? 3) / 2 + 0.2).map((h) => h.y);
      stub.push(r3(q.x), r3(road.length ? Math.min(sy, Math.min(...road) - UNDER_ROAD_M) : sy), r3(q.z));
    }
    if (stub.length >= 6) {
      // one surface with the built road it goes on from (ROAD_RULES.md 21.26): the mouth starts on the built
      // carriageway's own edges (the lanes that run along it at its start) and each edge moves to the mouth's own
      // width at 1 in 10, never as a step
      const ax = -dir[1];
      const az = dir[0];
      const p0 = { x: (stub[0] as number) - dir[0] * 3, z: (stub[2] as number) - dir[1] * 3 };
      let lo = Infinity;
      let hi = -Infinity;
      for (const h of lanes.near(p0.x, p0.z, 30)) {
        const l = lanes.lanes[h.lane];
        if (!l || l.kind !== 'lane' || Math.abs(h.y - (stub[1] as number)) > SAME_LEVEL_M || Math.abs(h.dx * dir[0] + h.dz * dir[1]) < ALONG_DOT) continue;
        if (Math.abs((h.x - p0.x) * dir[0] + (h.z - p0.z) * dir[1]) > 6) continue;
        const lat = (h.x - p0.x) * ax + (h.z - p0.z) * az;
        lo = Math.min(lo, lat - l.widthM / 2 - 0.3);
        hi = Math.max(hi, lat + l.widthM / 2 + 0.3);
      }
      const half = (w - 1) / 2;
      if (Number.isFinite(lo) && hi - lo > 2 && (Math.abs(lo + half) > EDGE_MEET_M || Math.abs(hi - half) > EDGE_MEET_M)) {
        const ws: number[] = [];
        const pts: number[] = [];
        const toward = (from: number, to: number, t: number): number => (Math.abs(to - from) <= t / 10 ? to : from + (Math.sign(to - from) * t) / 10);
        for (let k = 0; k < stub.length; k += 3) {
          const t = Math.hypot((stub[k] as number) - (stub[0] as number), (stub[k + 2] as number) - (stub[2] as number));
          const a = toward(lo, -half, t);
          const b = toward(hi, half, t);
          const c = (a + b) / 2;
          pts.push(r3((stub[k] as number) + ax * c), stub[k + 1] as number, r3((stub[k + 2] as number) + az * c));
          ws.push(r3(b - a));
        }
        out.strips.push({ site, mat: 'backdrop', widthM: w - 1, pts, ws });
      } else out.strips.push({ site, mat: 'backdrop', widthM: w - 1, pts: stub });
    }
    out.labels.push({ site, text: `${a.name}\nclosed: ${a.how}`, x: r2(s.c.x), y: r2(s.y + 3.6), z: r2(s.c.z) });
  }

  // -- the exits: a row of booths with shut barrier gates across every carriageway at the exit, on each level
  for (const x of net.exits) {
    const p = W(x.at);
    const near = lanes.near(p.x, p.z, 60).filter((h) => (lanes.lanes[h.lane]?.kind ?? 'lane') === 'lane');
    const n0 = near[0];
    const y0 = n0 ? n0.y : heightAt(p.x, p.z);
    // the road's direction, pointing out of the map (the way a player pushes)
    let dir: [number, number] = n0 ? [n0.dx, n0.dz] : [1, 0];
    // out of the map: the side of the nearest stretch of the edge line that is outside it
    const nOut = outwardAt(ring, p);
    if (dir[0] * nOut[0] + dir[1] * nOut[1] < 0) dir = [-dir[0], -dir[1]];
    const ax = -dir[1];
    const az = dir[0];
    // the carriageways cut on the line through the exit and on two lines 6 and 12 m inside it (lanes end at the exit)
    const offs: number[] = [];
    for (const k of [0, 6, 12]) {
      const q = { x: p.x - dir[0] * k, z: p.z - dir[1] * k };
      for (const h of lanes.crossings(q.x - ax * 70, q.z - az * 70, q.x + ax * 70, q.z + az * 70)) {
        if (Math.abs(h.y - y0) < 3 && (lanes.lanes[h.lane]?.kind ?? 'lane') === 'lane') offs.push((h.x - q.x) * ax + (h.z - q.z) * az);
      }
    }
    offs.sort((u, v) => u - v);
    // the carriageways next to the exit: the run of crossings round the nearest one with no gap over 14 m
    let lo = 0;
    let hi = 0;
    if (offs.length) {
      const k0 = offs.reduce((bi, v, k) => (Math.abs(v) < Math.abs(offs[bi] as number) ? k : bi), 0);
      let a0 = k0;
      let b0 = k0;
      while (a0 > 0 && (offs[a0] as number) - (offs[a0 - 1] as number) < 14) a0--;
      while (b0 + 1 < offs.length && (offs[b0 + 1] as number) - (offs[b0] as number) < 14) b0++;
      // past the outer lane centres: half a lane, the shoulder and the kerb
      lo = (offs[a0] as number) - EXIT_PAST_LANE_M;
      hi = (offs[b0] as number) + EXIT_PAST_LANE_M;
    } else {
      lo = -8;
      hi = 8;
    }
    const mid = { x: p.x + ax * ((lo + hi) / 2), z: p.z + az * ((lo + hi) / 2) };
    const span = hi - lo;
    const site = addSite({ id: x.id, kind: 'exit', name: x.name, barrier: 'booths', ...mid, y: y0, dir, widthM: span, listed: [p.x, p.z], set: false, stops: true, clear: true, note: x.road });
    const yaw = yawOf(ax, az);
    const n = Math.max(2, Math.round(span / 5.5) + 1);
    const step = span / (n - 1);
    for (let k = 0; k < n; k++) {
      const t = lo + step * k;
      box({ x: p.x + ax * t, y: y0 - 0.2, z: p.z + az * t, yaw, w: 1.5, h: 3.0, d: 3.6, mat: 'booth', collide: true, site });
      box({ x: p.x + ax * t, y: y0 + 3.0, z: p.z + az * t, yaw, w: 1.9, h: 0.25, d: 4.2, mat: 'marker', collide: false, site });
      if (k + 1 < n) {
        const tm = t + step / 2;
        box({ x: p.x + ax * tm, y: y0 - 0.2, z: p.z + az * tm, yaw, w: step - 1.5, h: STOP_H + 0.2, d: 0.12, mat: 'grille', collide: true, site });
        box({ x: p.x + ax * tm - dir[0] * 1.0, y: y0 + 1.0, z: p.z + az * tm - dir[1] * 1.0, yaw, w: step - 1.6, h: 0.12, d: 0.12, mat: 'bar', collide: false, site });
      }
    }
    out.labels.push({ site, text: `${x.id} ${x.name}\nthe border: turn back`, x: r2(mid.x), y: r2(y0 + 6), z: r2(mid.z) });
    if (x.uTurnLine) {
      const u = W(x.uTurnLine.at);
      const uy = heightAt(u.x, u.z);
      out.strips.push({ site, mat: 'uturn', widthM: 0.5, pts: [r3(u.x + ax * lo), r3(uy + 0.05), r3(u.z + az * lo), r3(u.x + ax * hi), r3(uy + 0.05), r3(u.z + az * hi)] });
      out.labels.push({ site, text: `${x.uTurnLine.id}: U-turn line`, x: r2(u.x + ax * (hi + 2)), y: r2(uy + 3), z: r2(u.z + az * (hi + 2)) });
    }
  }

  // -- the gates: an open gateway (two pillars beside the road, a lintel over it) and the name
  const shutSites = out.sites.filter((s) => s.kind === 'exit' || s.kind === 'arm');
  for (const [i, g] of net.gates.entries()) {
    const p = W(g.at);
    // a gate that is an exit or a closed arm (the list names them too) is that barrier: no gateway of its own
    const same = shutSites.find((s) => Math.hypot(s.listed[0] - p.x, s.listed[1] - p.z) < 60 || Math.hypot(s.x - p.x, s.z - p.z) < 60);
    if (same) {
      addSite({ id: `G${String(i + 1).padStart(2, '0')}`, kind: 'gate', name: g.name, barrier: 'gateway', ...p, y: same.y, dir: same.dir, widthM: 0, listed: [p.x, p.z], set: false, stops: false, clear: true, note: `${g.what}; built as ${same.id}`, at: same.id });
      continue;
    }
    const near = lanes.near(p.x, p.z, 30).filter((h) => (lanes.lanes[h.lane]?.layer ?? 0) === 0);
    const n0 = near[0];
    const y = n0 ? n0.y : heightAt(p.x, p.z);
    if (!n0) {
      const site = addSite({ id: `G${String(i + 1).padStart(2, '0')}`, kind: 'gate', name: g.name, barrier: 'gateway', ...p, y, dir: [1, 0], widthM: 3, listed: [p.x, p.z], set: false, stops: false, clear: true, note: g.what });
      box({ ...p, y: y - 0.2, yaw: 0, w: 3, h: 3.2, d: 3, mat: 'marker', collide: true, site });
      out.labels.push({ site, text: g.name, x: r2(p.x), y: r2(y + 5), z: r2(p.z) });
      continue;
    }
    const dir: [number, number] = [n0.dx, n0.dz];
    const ax = -dir[1];
    const az = dir[0];
    // the road under the gate: every lane on its level that the line across cuts within 25 m
    const offs = lanes.crossings(n0.x - ax * 25, n0.z - az * 25, n0.x + ax * 25, n0.z + az * 25).filter((h) => Math.abs(h.y - y) < SAME_LEVEL_M).map((h) => (h.x - n0.x) * ax + (h.z - n0.z) * az);
    const lo = Math.min(0, ...offs) - 3.5;
    const hi = Math.max(0, ...offs) + 3.5;
    const mid = { x: n0.x + ax * ((lo + hi) / 2), z: n0.z + az * ((lo + hi) / 2) };
    const site = addSite({ id: `G${String(i + 1).padStart(2, '0')}`, kind: 'gate', name: g.name, barrier: 'gateway', ...mid, y, dir, widthM: hi - lo, listed: [p.x, p.z], set: false, stops: false, clear: true, note: g.what });
    const yaw = yawOf(ax, az);
    for (const t of [lo - 0.6, hi + 0.6]) {
      const q = { x: n0.x + ax * t, z: n0.z + az * t };
      const on = lanes.near(q.x, q.z, 1.2).some((h) => Math.abs(h.y - y) < SAME_LEVEL_M);
      box({ ...q, y: y - 0.2, yaw, w: 1.0, h: 6.2, d: 1.0, mat: 'pillar', collide: !on, site });
    }
    if (hi - lo < 34) box({ ...mid, y: y + 5.6, yaw, w: hi - lo + 2.2, h: 0.8, d: 1.0, mat: 'pillar', collide: false, site });
    out.labels.push({ site, text: g.name, x: r2(mid.x), y: r2(y + 8), z: r2(mid.z) });
  }

  edgeLine(inp, ring, W, out, groundAt, box, addSite);
  backdropStrips(inp, ring, W, out, groundAt);
  return out;
}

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

type AddSite = (s: Omit<EdgeSite, 'x' | 'y' | 'z' | 'offM' | 'widthM'> & { x: number; y: number; z: number; widthM: number }) => number;

/** Push points on the edge wall for the game's push test: one every this many metres of the edge line, away from a gap. */
export const WALL_SAMPLE_M = 4000;

/** The map edge: a wall, fence or railing on the edge line with a gap only where a built road crosses it, a barrier across that road at the line. */
function edgeLine(inp: EdgeInput, ring: P2[], W: (q: readonly [number, number]) => P2, out: EdgeLayer, groundAt: (x: number, z: number) => number, box: (b: EdgeBox) => void, addSite: AddSite): void {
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
        if (!Number.isFinite(g0) && !Number.isFinite(g1)) continue;
        const y0 = Number.isFinite(g0) ? g0 : g1;
        const y1 = Number.isFinite(g1) ? g1 : g0;
        const lo = Math.min(y0, y1) - 0.4;
        const hiY = Math.max(y0, y1);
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
function backdropStrips(inp: EdgeInput, ring: P2[], W: (q: readonly [number, number]) => P2, out: EdgeLayer, groundAt: (x: number, z: number) => number): void {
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
