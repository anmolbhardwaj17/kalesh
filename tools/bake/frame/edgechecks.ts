// The checks of the grey world's edges (P2-193): what the built edge layer (edges.ts) does to the built lanes of the
// tile folder. Counts against the data, the place of each piece, barriers across a road they should not shut, the
// map edge (every road crossing the edge line is at an exit or a listed arm; nothing outside the edge is reached),
// and the reach of the car, auto and two-wheeler over the built lanes, held against the design's own reach
// (designreach.ts): once on the roads the design leaves open (the lane graph itself), once with the barriers as
// built. Road ends with nothing standing at them are bare stubs. Pure.
import type { P2 } from '../geom.ts';
import { pointInRing } from '../geom.ts';
import { DESIGN_MODE, designReach, designUsable } from './designreach.ts';
import type { DesignPiece } from './designreach.ts';
import { LaneGrid } from './edgelanes.ts';
import type { BuiltLane } from './edgelanes.ts';
import type { EdgeLayer, EdgeSite } from './edges.ts';
import { buildWalk, reachOf, stripOf } from './lanewalk.ts';
import type { Reach, Walk } from './lanewalk.ts';

export { strongParts } from './lanewalk.ts';

export const REACH_MODES = ['car', 'auto', 'two_wheeler'] as const;
export type ReachMode = (typeof REACH_MODES)[number];
/** A lane end this near a road end listed by hand is explained by it (m). */
export const LISTED_END_M = 40;
/** A lane end this near a site or a listed road end has something standing at it (m): a lane ends at the cut line of its junction, up to 29 m from the node the design lists, and a closure stands up to 44 m inside its arm. */
export const END_REACH_M = 45;
const TILE = 250;
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export interface ReachInput {
  layer: EdgeLayer;
  grid: LaneGrid;
  ring: P2[];
  offset: P2;
  blocks: { id: string; tiles: string[] }[];
  /** Listed road ends, world x and z. */
  roadEnds: P2[];
  /** The design: its junctions, its pieces, and the piece of every lane piece (designreach.ts lanePieceIndex). */
  design?: { nodes: unknown[]; pieces: DesignPiece[]; pieceOf: Int32Array; /** The design piece of every lane of another list (the lanes cut at the barriers: each part is the piece it lies on). */ pieceIndex?: (lanes: readonly BuiltLane[]) => Int32Array };
  /** Road ends listed by hand with their reason (roads/grey_repairs.json `roadEnds`), world x and z. */
  listedEnds?: readonly { x: number; z: number; reason: string }[];
  /** design: only the roads the design leaves open are walked and no barrier is read (the lane graph against the design). */
  roads?: 'design' | 'built';
}

const lenOf = (l: BuiltLane): number => {
  let s = 0;
  for (let i = 3; i < l.pts.length; i += 3) s += Math.hypot((l.pts[i] as number) - (l.pts[i - 3] as number), (l.pts[i + 2] as number) - (l.pts[i - 1] as number));
  return s;
};
const endOf = (l: BuiltLane): P2 => ({ x: l.pts[l.pts.length - 3] as number, z: l.pts[l.pts.length - 1] as number });
const startOf = (l: BuiltLane): P2 => ({ x: l.pts[0] as number, z: l.pts[2] as number });

/** The lanes a site's barrier shuts: every lane on its level that crosses its line. */
export function shutLanes(site: EdgeSite, grid: LaneGrid): number[] {
  const ax = -site.dir[1];
  const az = site.dir[0];
  const w = site.widthM / 2;
  return grid.crossings(site.x - ax * w, site.z - az * w, site.x + ax * w, site.z + az * w).filter((h) => Math.abs(h.y - site.y) < 3).map((h) => h.lane);
}

export interface CutLanes {
  lanes: BuiltLane[];
  /** Per lane of `lanes`: the lane of the uncut list it is a part of. */
  src: number[];
  /** Where a barrier cuts a lane: the point and the site. */
  cuts: { x: number; z: number; site: string }[];
}

/**
 * The lanes with every barrier's cut made: a lane piece that crosses the line of a site that stops (on its level) is
 * cut there in two. The part before the cut keeps what leads into the piece and has no way on; the part after it
 * keeps the way on and nothing leads into it (the other way round for the near end of a lane both ways). A vehicle
 * on either part is on that side of the barrier; nothing passes.
 */
export function cutAtBarriers(lanes: readonly BuiltLane[], grid: LaneGrid, sites: readonly EdgeSite[]): CutLanes {
  const hits = new Map<number, { seg: number; x: number; y: number; z: number; site: string }[]>();
  for (const s of sites) {
    if (!s.stops) continue;
    const ax = -s.dir[1];
    const az = s.dir[0];
    const w = s.widthM / 2;
    for (const h of grid.crossings(s.x - ax * w, s.z - az * w, s.x + ax * w, s.z + az * w)) {
      if (Math.abs(h.y - s.y) >= 3) continue;
      const list = hits.get(h.lane) ?? [];
      list.push({ seg: h.seg, x: h.x, y: h.y, z: h.z, site: s.id });
      hits.set(h.lane, list);
    }
  }
  const out: BuiltLane[] = [];
  const src: number[] = [];
  const cuts: CutLanes['cuts'] = [];
  lanes.forEach((l, i) => {
    const hs = hits.get(i);
    if (!hs) {
      out.push(l);
      src.push(i);
      return;
    }
    const along = (h: { seg: number; x: number; z: number }): number => h.seg + Math.min(0.999, Math.hypot(h.x - (l.pts[h.seg * 3] as number), h.z - (l.pts[h.seg * 3 + 2] as number)) / 1000);
    hs.sort((a, b) => along(a) - along(b));
    // two barriers at one place (two closures listed for one mouth) cut once: a sliver of lane between two cuts a
    // hand apart read as a way round both
    for (let k = hs.length - 1; k > 0; k--) {
      const a = hs[k - 1] as { x: number; z: number; site: string };
      const b = hs[k] as { x: number; z: number; site: string };
      if (Math.hypot(a.x - b.x, a.z - b.z) < 1) {
        cuts.push({ x: a.x, z: a.z, site: b.site });
        hs.splice(k, 1);
      }
    }
    let from = 0;
    let head: number[] = [];
    hs.forEach((h, k) => {
      const pts = [...head, ...l.pts.slice(from * 3, (h.seg + 1) * 3), h.x, h.y, h.z];
      // the sliver between two barriers a few metres apart (a closure and a gate at one mouth) is left out (P2-218):
      // the walk turned round on it onto the far side's lanes (a turn-round takes a lane that starts up to
      // lanewalk.ts SAME_END_M ahead), and no vehicle stands between two barriers
      let partM = 0;
      for (let q = 3; q + 2 < pts.length; q += 3) partM += Math.hypot((pts[q] as number) - (pts[q - 3] as number), (pts[q + 2] as number) - (pts[q - 1] as number));
      if (k > 0 && partM < SLIVER_M) {
        cuts.push({ x: h.x, z: h.z, site: h.site });
        head = [h.x, h.y, h.z];
        from = h.seg + 1;
        return;
      }
      out.push({ ...l, id: k === 0 ? l.id : `${l.id}|${k}`, part: l.part + k / 100, next: [], back: k === 0 ? l.back : [], pts });
      src.push(i);
      cuts.push({ x: h.x, z: h.z, site: h.site });
      head = [h.x, h.y, h.z];
      from = h.seg + 1;
    });
    out.push({ ...l, id: `${l.id}|${hs.length}`, part: l.part + hs.length / 100, back: [], pts: [...head, ...l.pts.slice(from * 3)] });
    src.push(i);
  });
  return { lanes: out, src, cuts };
}

/** A part of a lane between two barriers shorter than this is left out (m; lanewalk.ts SAME_END_M). */
export const SLIVER_M = 8;

/** A mouth of a shut road that no barrier stands across: where a gate goes (ROAD_RULES.md 22.6). */
export interface OpenMouth {
  /** The middle of the gate, MOUTH_IN_M inside the shut lane from where it is entered; the way in. */
  x: number;
  y: number;
  z: number;
  dir: [number, number];
  widthM: number;
  piece: string;
  status: string;
  lane: string;
  /**
   * The vehicles the barrier lets through (P2-218): access posts at the mouth of a road the design leaves open but
   * shuts to the vehicle that would get in (the posts' gap lets the vehicles the road allows through). Empty or
   * missing: a shut gate.
   */
  passes?: string[];
}

/** The part of a shut lane between its mouth and its barrier is at most this long (m); a longer part has its barrier at its far end. */
export const STUB_M = 50;
/** A one-way part of a shut road this short between a junction and the barrier across it is a dead end: a way on that leads only into it is no way on (m). */
export const DEAD_STUB_M = 30;
/** A gate stands this far inside the shut lane from the end it is entered at (m). */
export const MOUTH_IN_M = 3;

/**
 * The mouths of shut roads the barriers leave open: with the barriers of `layer` as built, every place where a
 * two-wheeler (the vehicle that may go furthest) passes from a lane of a road the design leaves open onto a lane of
 * a road it shuts (backdrop, set or closed), with the gate that would shut that mouth: across the lanes of the
 * shut lane's strip, MOUTH_IN_M inside it.
 */
export function openMouths(inp: ReachInput): OpenMouth[] {
  // a gate at one mouth can leave the road behind it reached through its next mouth: gates are added round by round
  // until a round finds none (a shut network has as many rounds as it has rings of mouths). First the roads the design
  // shuts (backdrop, set, closed) with the two-wheeler, the vehicle that may go furthest; then the roads it leaves open
  // but shuts to the car, then to the auto (P2-218): access posts there, whose gap lets the vehicles the road allows
  const all: OpenMouth[] = [];
  for (const [mode, byAccess] of [['two_wheeler', false], ['car', true], ['auto', true], ['two_wheeler', true]] as [ReachMode, boolean][]) {
    for (let round = 0; round < 12; round++) {
      const gates = all.map((m, k) => ({ id: `M${k}`, kind: 'mouth', name: '', barrier: m.passes?.length ? 'posts' : 'gate', x: m.x, y: m.y, z: m.z, dir: m.dir, widthM: m.widthM, listed: [m.x, m.z], offM: 0, set: false, stops: true, clear: true, ...(m.passes?.length ? { passes: m.passes } : {}) }) as EdgeSite);
      const found = mouthRound(inp, [...inp.layer.sites, ...gates], mode, byAccess);
      if (!found.length) break;
      all.push(...found);
    }
  }
  return all;
}

/** The vehicles a piece lets in (posts never let a car through: they stand where a road is shut to it). */
export function passesOf(p: DesignPiece): string[] {
  if (p.status !== 'open' && p.status !== 'drive') return [];
  const ok = REACH_MODES.filter((m) => m !== 'car' && designUsable(p, DESIGN_MODE[m] as string));
  // posts an auto passes let a two-wheeler through too
  return ok.includes('auto') && !ok.includes('two_wheeler') ? [...ok, 'two_wheeler'] : ok;
}

function mouthRound(inp: ReachInput, sites: readonly EdgeSite[], mode: ReachMode = 'two_wheeler', byAccess = false): OpenMouth[] {
  const d = inp.design;
  if (!d) return [];
  const dm = DESIGN_MODE[mode] as string;
  const cut = cutAtBarriers(inp.grid.lanes, inp.grid, sites.filter((s) => !(s.passes ?? []).includes(mode)));
  const lanes = cut.lanes;
  const walk = buildWalk(lanes);
  const len = lanes.map(lenOf);
  const outside = lanes.map((l) => !pointInRing(endOf(l), inp.ring) && !pointInRing(startOf(l), inp.ring));
  // what a vehicle can drive where nothing is built: a car goes wherever an auto goes (a line of the bake's bollards
  // stops both; a lane the tiles give the auto and not the car has nothing standing in it), so the car's mouths are
  // found on the lanes of either (P2-218: the auto let through a line of bollards the bake took out)
  const drives = (l: BuiltLane): boolean => l.modes.includes(mode) || (mode === 'car' && byAccess && l.modes.includes('auto'));
  const r = reachOf(walk, (i) => drives(lanes[i] as BuiltLane) && !outside[i], (i) => len[i] as number);
  const mapped = d.pieceIndex ? d.pieceIndex(lanes) : null;
  const pieceOf = (i: number): number => (mapped ? (mapped[i] as number) : d.pieceOf[cut.src[i] as number] ?? -1);
  // the roads the design shuts; with byAccess, the roads it leaves open but not to this vehicle
  const shut = (i: number): boolean => {
    const p = d.pieces[pieceOf(i)];
    if (p === undefined) return false;
    return byAccess ? !designUsable(p, dm) : p.status !== 'open' && p.status !== 'drive';
  };
  // the stub of a shut lane in front of its own barrier: a part of a cut lane no longer than STUB_M
  const isCut = (i: number): boolean => (cut.src[i - 1] === cut.src[i] || cut.src[i + 1] === cut.src[i]) && (len[i] as number) <= STUB_M;
  const grid = new LaneGrid(lanes);
  const out: OpenMouth[] = [];
  const seen = new Set<string>();
  lanes.forEach((l, i) => {
    // from any lane that is not of a shut road (an open road, a road open to another vehicle, a strip inside a split),
    // and from the stub of a shut lane in front of its own barrier (P2-218): a vehicle that turns round there can
    // leave it through the junction at its mouth into the next shut arm
    if (l.kind !== 'lane' || !r.inMain[i] || (shut(i) && !isCut(i))) return;
    for (const v of l.both ? [2 * i, 2 * i + 1] : [2 * i]) {
      for (let w of walk.links[v] as number[]) {
        // through the junction path to the lane it ends on
        for (let guard = 0; guard < 64 && (lanes[w >> 1] as BuiltLane).kind === 'path'; guard++) {
          const nx = (walk.links[w] as number[])[0];
          if (nx === undefined) break;
          w = nx;
        }
        const j = w >> 1;
        const L = lanes[j] as BuiltLane;
        if (L.kind !== 'lane' || !r.inMain[j] || !shut(j) || isCut(j)) continue;
        // MOUTH_IN_M along the lane from the end it is entered at
        const n = L.pts.length / 3;
        const back = (w & 1) === 1;
        const at = (k: number): [number, number, number] => [L.pts[k * 3] as number, L.pts[k * 3 + 1] as number, L.pts[k * 3 + 2] as number];
        let left = Math.min(MOUTH_IN_M, (len[j] as number) / 2);
        let p = at(back ? n - 1 : 0);
        let dir: [number, number] = [1, 0];
        for (let k = 0; k + 1 < n; k++) {
          const a = at(back ? n - 1 - k : k);
          const b = at(back ? n - 2 - k : k + 1);
          const seg = Math.hypot(b[0] - a[0], b[2] - a[2]);
          if (seg < 1e-6) continue;
          dir = [(b[0] - a[0]) / seg, (b[2] - a[2]) / seg];
          const t = Math.min(1, left / seg);
          p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          left -= seg;
          if (left <= 0) break;
        }
        // across the lanes of the shut lane's strip there
        const strip = stripOf(L);
        const ax = -dir[1];
        const az = dir[0];
        let lo = -L.widthM / 2;
        let hi = L.widthM / 2;
        for (const h of grid.near(p[0], p[2], 16)) {
          const q = lanes[h.lane] as BuiltLane;
          if (q.kind !== 'lane' || stripOf(q) !== strip || Math.abs(h.y - p[1]) > 3) continue;
          if (Math.abs((h.x - p[0]) * dir[0] + (h.z - p[2]) * dir[1]) > 2) continue;
          const lat = (h.x - p[0]) * ax + (h.z - p[2]) * az;
          lo = Math.min(lo, lat - q.widthM / 2);
          hi = Math.max(hi, lat + q.widthM / 2);
        }
        const c = (lo + hi) / 2;
        const key = `${strip ?? L.of}|${Math.round((p[0] + ax * c) / 6)}|${Math.round((p[2] + az * c) / 6)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const piece = d.pieces[pieceOf(j)] as DesignPiece;
        // a road shut to the two-wheeler gets a gate; one shut to the auto lets only a two-wheeler through
        const passes = byAccess && mode !== 'two_wheeler' ? passesOf(piece).filter((m) => m !== mode && (mode !== 'auto' || m === 'two_wheeler')) : [];
        out.push({ x: r3(p[0] + ax * c), y: r3(p[1]), z: r3(p[2] + az * c), dir: [r3(dir[0]), r3(dir[1])], widthM: r1(hi - lo + 1.2), piece: piece.id, status: byAccess ? `${piece.status}, not for the ${mode}` : piece.status, lane: (inp.grid.lanes[cut.src[j] as number] as BuiltLane).id, ...(passes.length ? { passes } : {}) });
      }
    }
  });
  return out.sort((a, b) => a.x - b.x || a.z - b.z || (a.lane < b.lane ? -1 : 1));
}

export const REACH_DOC = 'The reach of a car, an auto and a two-wheeler over the built lanes of the tile folder (tools/bake/frame/lanewalk.ts), held against the design\'s own reach (final_network.json: a piece is usable when its status is open or drive and its access allows the vehicle; the design\'s main part and its one-way stretches at exits and closed arms are worked out as its stitch does). Moves: lane links (next, back); a lane change between lanes of one strip that run the same way; a turn-round onto the lanes of the same strip that run back where no lane of a carriageway side has a way on, or where nothing leads into a lane (never across to another strip); a lane both ways is driven back; at an exit the booth row turns the vehicle back onto the lanes that leave it into the map. A junction path into a lane that is not in use is no way on. parts: strongly connected parts. main: the part with the most lane length. designMain: the pieces of the design\'s main part against the lanes built for them; notReached lists every such piece with a lane outside the main part (must be 0, or each explained): side trap (reached, no way back), never (leads in, never reached) or island, and why (what stands at the lane ends where the walk stops). byDesignOutside: the design\'s own one-way stretches at exits and closed arms. shutInTheDesign: lanes of pieces the design shuts (backdrop, set, closed, or not for this vehicle) that the walk reaches all the same (with the barriers as built: a way round a barrier). blocks: the blocks of the block sheet, reached when a lane of the main part runs through one of the block\'s tiles.';

interface ModeResult {
  rec: Record<string, unknown>;
  reach: Reach;
  use: (i: number) => boolean;
  /** What stands at the lane's way on (the cause words of the report). */
  fate: (i: number) => string;
  /** The design leaves the lane's road open to this vehicle (a lane with no road of its own counts as open). */
  open: (i: number) => boolean;
}

function modeReach(inp: ReachInput, walk: Walk, mode: ReachMode, len: readonly number[], cutEnd: (lane: number) => string | null, outside: readonly boolean[], turnBacks: readonly [number, number][] = [], farCut: readonly boolean[] = []): ModeResult {
  const lanes = walk.lanes;
  const dm = DESIGN_MODE[mode] as string;
  const d = inp.design;
  const dr = d ? designReach(d, dm) : null;
  const pieceOf = d?.pieceOf;
  const open = (i: number): boolean => !d || !pieceOf || (pieceOf[i] as number) < 0 || designUsable(d.pieces[pieceOf[i] as number] as DesignPiece, dm);
  const use = inp.roads === 'design'
    ? (i: number): boolean => (lanes[i] as BuiltLane).modes.includes(mode) && open(i)
    : (i: number): boolean => (lanes[i] as BuiltLane).modes.includes(mode) && !outside[i];
  // the stub of a shut one-way road between a junction and its barrier is a dead end: no way on leads into it
  // (for a vehicle on a lane of a road the design leaves open to it: the last metres of a shut road in front of its
  // own barrier keep their way on, or the walk would turn onto the part behind the barrier)
  const stub = (i: number, from: number): boolean => farCut[i] === true && (lanes[i] as BuiltLane).kind === 'lane' && !(lanes[i] as BuiltLane).both && (len[i] as number) <= DEAD_STUB_M && !open(i) && open(from) && pieceOf !== undefined && (pieceOf[from] as number) >= 0;
  const r = reachOf(walk, use, (i) => len[i] as number, turnBacks, stub);
  const km = (list: number[]): number => r1(list.reduce((n, i) => n + (len[i] as number), 0) / 1000);
  const used = lanes.map((_, i) => i).filter((i) => r.live(i));
  const inMain = used.filter((i) => r.inMain[i]);
  const sideOf = (i: number): string => ((r.side[i] as number) === 1 ? 'trap' : (r.side[i] as number) === 2 ? 'never' : 'island');
  const ids = new Map<string, number>();
  lanes.forEach((l, i) => ids.set(l.id, i));
  // why the walk stops at a lane end: what its links lead to
  const fate = (i: number): string => {
    const l = lanes[i] as BuiltLane;
    const seen = new Set<string>();
    for (const names of l.both ? [l.next, l.back] : [l.next]) {
      if (names.some((n) => n.startsWith(`${l.of}:`))) continue;
      if (!names.length && cutEnd(i)) {
        seen.add(`the barrier ${cutEnd(i) as string}`);
        continue;
      }
      if (!names.length) seen.add('no lane link at its end');
      for (const n of names) {
        const j = ids.get(n);
        if (j === undefined) {
          seen.add('a link to a lane the tiles do not hold');
          continue;
        }
        const q = lanes[j] as BuiltLane;
        const to = q.kind === 'path' ? (walk.pathTo[j] as number) : j;
        if (q.kind === 'path' && !q.modes.includes(mode)) seen.add(`a junction path shut to the ${mode} (a line of bollards of the bake across the junction)`);
        else if (to < 0) seen.add('a junction path that leads nowhere');
        else if (r.inMain[to]) seen.add('main');
        else if (!(lanes[to] as BuiltLane).modes.includes(mode)) seen.add(`a lane the tiles shut to the ${mode}`);
        else if (!open(to)) seen.add(`a road the design shuts (${(d?.pieces[pieceOf?.[to] as number] as DesignPiece | undefined)?.status ?? 'no status'})`);
        else seen.add('on');
      }
    }
    return [...seen].filter((s) => s !== 'on' && s !== 'main').sort().join('; ');
  };
  const rec: Record<string, unknown> = {
    lanes: used.length, parts: r.parts,
    turnRounds: { whereARoadEnds: r.turns.filter((t) => t.why === 'ends').length, ontoALaneNothingLeadsInto: r.turns.filter((t) => t.why === 'noWayIn').length, lanesBothWaysDrivenBack: r.reversed.length },
    main: { lanes: inMain.length, km: km(inMain), share: r3(inMain.length / Math.max(1, used.length)) },
    outsideMain: { lanes: used.length - inMain.length, km: km(used.filter((i) => !r.inMain[i])) },
  };
  if (d && dr && pieceOf) {
    const per = new Map<number, { lanes: number[]; out: number[] }>();
    let shutReached: number[] = [];
    lanes.forEach((l, i) => {
      if (l.kind !== 'lane') return;
      const pi = pieceOf[i] as number;
      if (pi < 0) return;
      const st = dr.state[pi] as number;
      if (st === 0) {
        if (r.inMain[i]) shutReached.push(i);
        return;
      }
      const g = per.get(pi) ?? { lanes: [], out: [] };
      g.lanes.push(i);
      if (!r.inMain[i]) g.out.push(i);
      per.set(pi, g);
    });
    const main = [...per.entries()].filter(([pi]) => dr.state[pi] === 1);
    const by = [...per.entries()].filter(([pi]) => dr.state[pi] === 2);
    const miss = main.filter(([, g]) => g.out.length).sort((a, b) => b[1].out.reduce((n, i) => n + (len[i] as number), 0) - a[1].out.reduce((n, i) => n + (len[i] as number), 0) || a[0] - b[0]);
    const whyOf = (g: { out: number[] }): string => {
      const all = new Set<string>();
      for (const i of g.out) for (const s of fate(i).split('; ')) if (s) all.add(s);
      return all.size ? [...all].sort().join('; ') : 'hangs on a road beside it that is not reached';
    };
    const notReached = miss.map(([pi, g]) => {
      const p = d.pieces[pi] as DesignPiece;
      const first = lanes[g.out[0] as number] as BuiltLane;
      return { id: p.id, src: p.src, cls: p.cls ?? '', oneway: p.oneway, km: p.km, laneKm: r3(g.out.reduce((n, i) => n + (len[i] as number), 0) / 1000), at: [r1(startOf(first).x), r1(startOf(first).z)], side: [...new Set(g.out.map(sideOf))].sort().join('+'), lanes: g.out.slice(0, 6).map((i) => (lanes[i] as BuiltLane).id), why: whyOf(g) };
    });
    const whys: Record<string, { pieces: number; laneKm: number }> = {};
    for (const n of notReached) {
      const w = (whys[n.why] ??= { pieces: 0, laneKm: 0 });
      w.pieces++;
      w.laneKm = r3(w.laneKm + n.laneKm);
    }
    // lanes of shut roads the walk reaches: with the barriers as built, a piece within reach of a site is its mouth
    const sitePts = inp.layer.sites.map((s) => ({ x: s.x, z: s.z }));
    if (inp.roads !== 'design') shutReached = shutReached.filter((i) => {
      const l = lanes[i] as BuiltLane;
      // the stub between a mouth and its barrier is reached by design: a part of a cut lane of at most STUB_M, or a
      // lane piece that lies within 60 m of a site all along
      if (cutEnd(i) !== null && (len[i] as number) <= STUB_M) return false;
      for (let k = 0; k < l.pts.length; k += 3) if (!sitePts.some((p) => Math.hypot(p.x - (l.pts[k] as number), p.z - (l.pts[k + 2] as number)) < 60)) return true;
      return false;
    });
    rec['design'] = { usableKm: r3(dr.km.usable), mainKm: r3(dr.km.main), parts: dr.parts, outsideKm: r3(dr.km.outside), outsidePieces: dr.outside.length };
    rec['designMain'] = {
      pieces: main.length, laneKm: km(main.flatMap(([, g]) => g.lanes)), reachedLaneKm: km(main.flatMap(([, g]) => g.lanes.filter((i) => r.inMain[i]))),
      notReached: { pieces: notReached.length, pieceKm: r3(notReached.reduce((n, x) => n + x.km, 0)), laneKm: r3(notReached.reduce((n, x) => n + x.laneKm, 0)), byWhy: whys, list: notReached },
    };
    rec['byDesignOutside'] = { pieces: by.length, pieceKm: r3(by.reduce((n, [pi]) => n + (d.pieces[pi] as DesignPiece).km, 0)), laneKm: km(by.flatMap(([, g]) => g.lanes)), laneKmInTheMainPart: km(by.flatMap(([, g]) => g.lanes.filter((i) => r.inMain[i]))) };
    // the mouths: where the walk goes from a lane of an open road onto a lane of a shut one (through a junction path
    // or a lane link); one line per shut piece entered
    const mouths = new Map<number, { from: string; into: string; piece: string; status: string; at: [number, number] }>();
    if (inp.roads !== 'design') lanes.forEach((l, i) => {
      if (l.kind !== 'lane' || !r.inMain[i]) return;
      const pi = pieceOf[i] as number;
      if (pi < 0 || (dr.state[pi] as number) === 0) return;
      for (let w of l.both ? [...(walk.links[2 * i] as number[]), ...(walk.links[2 * i + 1] as number[])] : (walk.links[2 * i] as number[])) {
        if (!r.live(w >> 1)) continue;
        // through the junction path to the lane it ends on (the piece the walk enters, not the first piece named)
        for (let guard = 0; guard < 64 && (lanes[w >> 1] as BuiltLane).kind === 'path'; guard++) {
          const nx = (walk.links[w] as number[])[0];
          if (nx === undefined) break;
          w = nx;
        }
        const j = w >> 1;
        if ((lanes[j] as BuiltLane).kind !== 'lane' || !r.inMain[j]) continue;
        const pj = pieceOf[j] as number;
        // the stub in front of its own barrier is not an open mouth
        if (pj < 0 || (dr.state[pj] as number) !== 0 || mouths.has(pj) || (cutEnd(j) !== null && (len[j] as number) <= STUB_M)) continue;
        const p = d.pieces[pj] as DesignPiece;
        const s = startOf(lanes[j] as BuiltLane);
        mouths.set(pj, { from: l.id, into: (lanes[j] as BuiltLane).id, piece: p.id, status: p.access?.[dm] === false && (p.status === 'open' || p.status === 'drive') ? `${p.status}, not for the ${mode}` : p.status, at: [r1(s.x), r1(s.z)] });
      }
    });
    const mouthList = [...mouths.values()];
    // where the walk got onto each listed shut lane (P2-218): the shortest way from a lane of a road that is not shut,
    // over the main part, back to the first shut lane on it (the open lane before it is the leak)
    const shutLane = (i: number): boolean => (lanes[i] as BuiltLane).kind === 'lane' && (pieceOf[i] as number) >= 0 && (dr.state[pieceOf[i] as number] as number) === 0;
    const pred = new Int32Array(2 * lanes.length).fill(-2);
    const queue: number[] = [];
    lanes.forEach((l, i) => {
      if (!r.inMain[i] || l.kind !== 'lane' || shutLane(i)) return;
      for (const v of [2 * i, 2 * i + 1]) {
        pred[v] = -1;
        queue.push(v);
      }
    });
    for (let q = 0; q < queue.length; q++) {
      const v = queue[q] as number;
      for (const w of (r.succ[v] ?? []) as number[]) {
        if ((pred[w] as number) !== -2 || !r.inMain[w >> 1]) continue;
        pred[w] = v;
        queue.push(w);
      }
    }
    const leakOf = (i: number): { from: string; into: string; at: [number, number]; way: string[] } | null => {
      let v = (pred[2 * i] as number) !== -2 ? 2 * i : 2 * i + 1;
      if ((pred[v] as number) === -2) return null;
      let first = v;
      const way: number[] = [v];
      for (let guard = 0; guard < 100000 && (pred[v] as number) >= 0; guard++) {
        const u = pred[v] as number;
        way.push(u);
        if (shutLane(v >> 1)) first = v;
        if (!shutLane(u >> 1) && (lanes[u >> 1] as BuiltLane).kind === 'lane') {
          const L = lanes[first >> 1] as BuiltLane;
          // the way from the open lane on, a few states: lane id, way (+ along, - back), length
          const tail = way.reverse().slice(0, 8).map((x) => `${(lanes[x >> 1] as BuiltLane).id}${x & 1 ? '-' : '+'}${Math.round(len[x >> 1] as number)}`);
          return { from: (lanes[u >> 1] as BuiltLane).id, into: L.id, at: [r1(startOf(L).x), r1(startOf(L).z)], way: tail };
        }
        v = u;
      }
      return null;
    };
    const byStatus: Record<string, number> = {};
    for (const m of mouthList) byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
    rec['shutInTheDesign'] = {
      reachedLanes: shutReached.length, reachedKm: km(shutReached), openMouths: { _doc: 'Where the walk goes from a lane of an open road onto a lane of a road the design shuts, with the barriers as built: no barrier stands across that mouth (a closure the data lacks, a closure that found no place in its arm, or a road the design shuts to this vehicle with nothing built to stop it).', count: mouthList.length, byStatus, list: mouthList.slice(0, 400) },
      list: shutReached.sort((a, b) => (len[b] as number) - (len[a] as number)).slice(0, 40).map((i) => ({ lane: (lanes[i] as BuiltLane).id, piece: (d.pieces[pieceOf[i] as number] as DesignPiece).id, status: (d.pieces[pieceOf[i] as number] as DesignPiece).status, at: [r1(startOf(lanes[i] as BuiltLane).x), r1(startOf(lanes[i] as BuiltLane).z)], m: r1(len[i] as number), leak: leakOf(i) })),
    };
  }
  // every lane part outside the main part, in groups that hang together, each with its cause: by design (a one-way
  // stretch at an exit or a closed arm), shut in the design (behind its barrier), or what stands at its lane ends
  if (d && dr && pieceOf) {
    const namers = new Map<number, number[]>();
    lanes.forEach((l, i) => {
      for (const n of l.both ? [...l.next, ...l.back] : l.next) {
        const j = ids.get(n);
        if (j === undefined) continue;
        const g = namers.get(j);
        if (g) g.push(i);
        else namers.set(j, [i]);
      }
    });
    // why nothing reaches a lane: what leads into it
    const inFate = (i: number): string => {
      const l = lanes[i] as BuiltLane;
      const seen = new Set<string>();
      const from = (namers.get(i) ?? []).filter((j) => (lanes[j] as BuiltLane).of !== l.of);
      if ((namers.get(i) ?? []).some((j) => (lanes[j] as BuiltLane).of === l.of)) return '';
      if (!from.length) seen.add(cutEnd(i) ? `the barrier ${cutEnd(i) as string}` : 'nothing leads into it');
      for (const j of from) {
        const q = lanes[j] as BuiltLane;
        if (q.kind === 'path' && !q.modes.includes(mode)) seen.add(`a junction path shut to the ${mode} (a line of bollards of the bake across the junction)`);
        else if (!q.modes.includes(mode)) seen.add(`a lane the tiles shut to the ${mode}`);
        else if (q.kind === 'lane' && !open(j)) seen.add(`a road the design shuts (${(d.pieces[pieceOf[j] as number] as DesignPiece | undefined)?.status ?? 'no status'})`);
        else if (!r.live(j)) seen.add('a junction path that leads from nowhere');
      }
      return [...seen].sort().join('; ');
    };
    const out = used.filter((i) => !r.inMain[i]);
    const root = new Map<number, number>();
    const find = (x: number): number => {
      let p = x;
      while ((root.get(p) ?? p) !== p) p = root.get(p) as number;
      root.set(x, p);
      return p;
    };
    for (const i of out) root.set(i, i);
    for (const i of out) for (const v of [2 * i, 2 * i + 1]) for (const w of r.succ[v] as number[]) {
      const j = w >> 1;
      if (j !== i && root.has(j)) root.set(find(i), find(j));
    }
    const groups = new Map<number, number[]>();
    for (const i of out) {
      const g = groups.get(find(i));
      if (g) g.push(i);
      else groups.set(find(i), [i]);
    }
    const list = [...groups.values()].map((g) => {
      const laneIdx = g.filter((i) => (lanes[i] as BuiltLane).kind === 'lane');
      const states = new Set(laneIdx.map((i) => ((pieceOf[i] as number) < 0 ? -1 : (dr.state[pieceOf[i] as number] as number))));
      const causes = new Set<string>();
      const frontier: { lane: string; at: [number, number]; end: string; why: string }[] = [];
      for (const i of laneIdx) {
        if (((pieceOf[i] as number) >= 0 ? (dr.state[pieceOf[i] as number] as number) : 1) !== 1) continue;
        const L = lanes[i] as BuiltLane;
        if ((r.side[i] as number) !== 2) {
          const f = fate(i);
          for (const s of f.split('; ')) if (s) causes.add(s);
          if (f) frontier.push({ lane: L.id, at: [r1(endOf(L).x), r1(endOf(L).z)], end: 'way on', why: f });
        }
        if ((r.side[i] as number) !== 1) {
          const f = inFate(i);
          for (const s of f.split('; ')) if (s) causes.add(s);
          if (f) frontier.push({ lane: L.id, at: [r1(startOf(L).x), r1(startOf(L).z)], end: 'way in', why: f });
        }
      }
      // beyond the booth row of an exit, the barricade of a closed arm or a grille on the edge line: by design; at a
      // road end listed by hand: explained there
      const siteKind = (c: string): string => inp.layer.sites.find((x) => `the barrier ${x.id}` === c)?.kind ?? '';
      const atBarrier = causes.size > 0 && [...causes].every((c) => ['exit', 'arm', 'edge'].includes(siteKind(c)));
      const listed = frontier.length > 0 ? frontier.map((f) => (inp.listedEnds ?? []).find((e) => Math.hypot(e.x - f.at[0], e.z - f.at[1]) < LISTED_END_M)) : [];
      const atListed = listed.length > 0 && listed.every((e) => e !== undefined);
      const kind = states.has(1) ? (atBarrier ? 'by design: beyond an exit\'s booth row, a closed arm\'s barricade or the edge' : atListed ? 'at a listed road end' : 'a road of the design\'s main part') : states.has(2) ? 'by design: a one-way stretch at an exit or a closed arm' : states.has(0) ? 'shut in the design, behind its barrier' : 'a strip or junction path with no road of its own';
      if (atListed && !atBarrier) for (const e of listed) if (e) causes.add(`listed: ${e.reason}`);
      const first = lanes[(laneIdx[0] ?? g[0]) as number] as BuiltLane;
      const piecesIn = [...new Set(laneIdx.map((i) => pieceOf[i] as number).filter((x) => x >= 0 && dr.state[x] === 1))].map((x) => (d.pieces[x] as DesignPiece).id);
      return { kind, cause: kind.startsWith('a road') ? ([...causes].sort().join('; ') || 'no cause found at its lane ends') : kind === 'at a listed road end' ? [...causes].filter((c) => c.startsWith('listed: ')).sort().join('; ') : '', lanes: g.length, km: r3(g.reduce((n, i) => n + (len[i] as number), 0) / 1000), at: [r1(startOf(first).x), r1(startOf(first).z)], pieces: piecesIn.slice(0, 8), first: first.id, frontier: frontier.slice(0, 12) };
    }).sort((a, b) => b.km - a.km);
    const byKind: Record<string, { groups: number; km: number }> = {};
    const byCause: Record<string, { groups: number; km: number }> = {};
    for (const g of list) {
      const k = (byKind[g.kind] ??= { groups: 0, km: 0 });
      k.groups++;
      k.km = r3(k.km + g.km);
      if (!g.cause || !g.kind.startsWith('a road')) continue;
      const c = (byCause[g.cause] ??= { groups: 0, km: 0 });
      c.groups++;
      c.km = r3(c.km + g.km);
    }
    rec['outsideMainByCause'] = { _doc: 'Every lane part outside the main part, in groups that hang together. kind: a road of the design\'s main part (a fault, with its cause: what stands at the lane ends of the group), by design (a one-way stretch at an exit or a closed arm), shut in the design (behind its barrier), or a strip or junction path with no road of its own. list: the groups that hold a road of the design\'s main part, longest first.', groups: list.length, byKind, byCause, faults: list.filter((g) => g.kind.startsWith('a road')).length, list: list.filter((g) => g.kind.startsWith('a road')), listedEnds: list.filter((g) => g.kind === 'at a listed road end') };
  }
  const tilesInMain = new Set<string>();
  for (const i of inMain) {
    const l = lanes[i] as BuiltLane;
    for (let k = 0; k < l.pts.length; k += 3) tilesInMain.add(`${Math.floor(((l.pts[k] as number) - inp.offset.x) / TILE)}_${Math.floor(((l.pts[k + 2] as number) - inp.offset.z) / TILE)}`);
  }
  const missed = inp.blocks.filter((b) => !b.tiles.some((t) => tilesInMain.has(t))).map((b) => b.id);
  // the design's own figure (P2-218): a block the design's main part for this vehicle runs through (its pieces, km
  // from India Gate, y north); a walk-only block (old city galis, Raj Ghat lawns), a mission set or a golf course has
  // no road this vehicle may use, and is reached on foot
  let byDesign: { reached: number; missed: string[] } | null = null;
  if (d && dr) {
    const designTiles = new Set<string>();
    d.pieces.forEach((p, pi) => {
      if ((dr.state[pi] as number) !== 1) return;
      for (let k = 0; k + 1 < p.pts.length; k++) {
        const a = p.pts[k] as [number, number];
        const b = p.pts[k + 1] as [number, number];
        const n = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) * 1000) / 20));
        for (let t = 0; t <= n; t++) designTiles.add(`${Math.floor(((a[0] + ((b[0] - a[0]) * t) / n) * 1000) / TILE)}_${Math.floor((-(a[1] + ((b[1] - a[1]) * t) / n) * 1000) / TILE)}`);
      }
    });
    const dMissed = inp.blocks.filter((b) => !b.tiles.some((t) => designTiles.has(t))).map((b) => b.id);
    byDesign = { reached: inp.blocks.length - dMissed.length, missed: dMissed };
  }
  rec['blocks'] = { all: inp.blocks.length, reached: inp.blocks.length - missed.length, missed, ...(byDesign ? { byDesign, missedNotByDesign: missed.filter((b) => !byDesign.missed.includes(b)) } : {}) };
  return { rec, reach: r, use, fate, open };
}

export function reachCheck(inp: ReachInput): Record<string, unknown> {
  const { layer, ring } = inp;
  const whole = { lanes: inp.grid.lanes as BuiltLane[], src: inp.grid.lanes.map((_, i) => i), cuts: [] as CutLanes['cuts'] };
  // with the barriers as built every lane is cut where a barrier stands across it; a row of access posts lets the
  // vehicles through that its site names in `passes` (the two-wheeler, and the auto where the gap is wide enough)
  const cutFor = (mode: ReachMode): CutLanes => (inp.roads === 'design' ? whole : cutAtBarriers(inp.grid.lanes, inp.grid, layer.sites.filter((s) => !(s.passes ?? []).includes(mode))));
  const res: Record<string, unknown> = { _doc: REACH_DOC, roads: inp.roads === 'design' ? 'the roads the design leaves open, no barrier read' : 'every built lane, cut where a barrier of the edge layer stands across it (a vehicle on either part is on that side of the barrier; access posts cut only for the vehicles they stop)' };
  const modes: Record<string, unknown> = {};
  let car: ModeResult | null = null;
  let cut: CutLanes = whole;
  let lanes: readonly BuiltLane[] = whole.lanes;
  interface Cut { cut: CutLanes; walk: Walk; grid: LaneGrid }
  const made = new Map<string, Cut>();
  const make = (mode: ReachMode): Cut => {
    // one cut per set of barriers: the modes that pass the same sites share it (access posts let some through)
    const key = inp.roads === 'design' ? 'design' : layer.sites.map((s, k) => ((s.passes ?? []).includes(mode) ? k : -1)).filter((k) => k >= 0).join(',');
    const had = made.get(key);
    if (had) return had;
    const c0 = cutFor(mode);
    const cur = { cut: c0, walk: buildWalk(c0.lanes), grid: inp.roads === 'design' ? inp.grid : new LaneGrid(c0.lanes) };
    made.set(key, cur);
    return cur;
  };
  for (const mode of REACH_MODES) {
    const cur: Cut = make(mode);
    const c: CutLanes = cur.cut;
    const g: LaneGrid = cur.grid;
    const walk: Walk = cur.walk;
    // a lane cut at a barrier lies on two design pieces as a rule (the open road and the shut one behind the closure):
    // every part is mapped again by its own place
    const design = inp.design ? { ...inp.design, pieceOf: inp.roads !== 'design' && inp.design.pieceIndex ? inp.design.pieceIndex(c.lanes) : Int32Array.from(c.src, (s) => inp.design?.pieceOf[s] ?? -1) } : undefined;
    // the far end of a lane part that a barrier cut: the site that stands there
    const cutSite = new Map<number, string>();
    const farCut: boolean[] = c.lanes.map(() => false);
    if (inp.roads !== 'design') c.lanes.forEach((l, i) => {
      // a part of a cut lane: the site at its far end, else at its near end
      if (!(c.src[i - 1] === c.src[i] || c.src[i + 1] === c.src[i])) return;
      const e = endOf(l);
      const s = startOf(l);
      const far = c.cuts.find((x) => Math.abs(x.x - e.x) < 0.01 && Math.abs(x.z - e.z) < 0.01);
      const q = far ?? c.cuts.find((x) => Math.abs(x.x - s.x) < 0.01 && Math.abs(x.z - s.z) < 0.01);
      if (q) cutSite.set(i, q.site);
      farCut[i] = far !== undefined;
    });
    const outside = c.lanes.map((l) => !pointInRing(endOf(l), ring) && !pointInRing(startOf(l), ring));
    // at an exit the player is turned back: from every lane the booth row stops onto every lane that leaves the row
    // into the map (the exit's U-turn line, its junction or its plaza carries the turn)
    const turnBacks: [number, number][] = [];
    if (inp.roads !== 'design') for (const s of layer.sites) {
      if (s.kind !== 'exit') continue;
      const at = c.cuts.filter((q) => q.site === s.id);
      const on = (p: P2): boolean => at.some((q) => Math.abs(q.x - p.x) < 0.01 && Math.abs(q.z - p.z) < 0.01);
      const arrive: number[] = [];
      const leave: number[] = [];
      c.lanes.forEach((l, i) => {
        if (l.kind !== 'lane' || l.both || l.pts.length < 6) return;
        const n = l.pts.length;
        if (on(endOf(l)) && ((l.pts[n - 3] as number) - (l.pts[n - 6] as number)) * s.dir[0] + ((l.pts[n - 1] as number) - (l.pts[n - 4] as number)) * s.dir[1] > 0) arrive.push(i);
        if (on(startOf(l)) && ((l.pts[3] as number) - (l.pts[0] as number)) * s.dir[0] + ((l.pts[5] as number) - (l.pts[2] as number)) * s.dir[1] < 0) leave.push(i);
      });
      for (const a of arrive) for (const b of leave) turnBacks.push([2 * a, 2 * b]);
    }
    const m = modeReach({ ...inp, grid: g, ...(design ? { design } : {}) }, walk, mode, c.lanes.map(lenOf), (i) => cutSite.get(i) ?? null, outside, turnBacks, farCut);
    if (mode === 'car') res['turnBacksAtExits'] = turnBacks.length;
    modes[mode] = m.rec;
    if (mode === 'car') {
      car = m;
      cut = c;
      lanes = c.lanes;
      res['lanesCutByABarrier'] = new Set(c.src.filter((s, k) => k > 0 && c.src[k - 1] === s)).size;
      res['wrongWayLinks'] = { count: walk.wrongWay.length, list: walk.wrongWay.slice(0, 20) };
    }
  }
  res['modes'] = modes;
  if (inp.roads === 'design' || !car) return res;
  // bare stubs: where a car turns round because the road ends, at no barrier, with no site and no listed road end
  // within 25 m
  const sitePts = layer.sites.map((s) => ({ x: s.x, z: s.z }));
  const stubs: { lane: string; at: [number, number]; cls: string; modes: string[]; why: string }[] = [];
  const seen = new Set<number>();
  let onShutRoads = 0;
  let atAccessLines = 0;
  const consider = (i: number, e: P2): void => {
    if (seen.has(i) || !car?.reach.inMain[i]) return;
    seen.add(i);
    // a dead end on a road the design shuts to the car is not a road end of the car's network: the car got there
    // through a mouth with no barrier (counted with the open mouths)
    if (!car.open(i)) {
      onShutRoads++;
      return;
    }
    // the way on is a junction path shut to the car: a line of bollards of the bake stands there
    if (car.fate(i).includes('a junction path shut to the car')) {
      atAccessLines++;
      return;
    }
    if (cut.cuts.some((c) => Math.hypot(c.x - e.x, c.z - e.z) < 12)) return;
    if (sitePts.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < END_REACH_M)) return;
    if (inp.roadEnds.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < END_REACH_M)) return;
    if ((inp.listedEnds ?? []).some((p) => Math.hypot(p.x - e.x, p.z - e.z) < LISTED_END_M)) return;
    const l = lanes[i] as BuiltLane;
    stubs.push({ lane: l.id, at: [r1(e.x), r1(e.z)], cls: l.cls, modes: l.modes, why: car?.fate(i) || 'the road ends: no lane link at its end' });
  };
  for (const t of car.reach.turns) if (t.why === 'ends') consider(t.from, { x: t.at[0], z: t.at[1] });
  for (const v of car.reach.reversed) {
    const l = lanes[v >> 1] as BuiltLane;
    consider(v >> 1, v & 1 ? startOf(l) : endOf(l));
  }
  // one stub per place: the lanes of one road end count once
  const places: typeof stubs = [];
  for (const s of stubs) if (!places.some((p) => Math.hypot(p.at[0] - s.at[0], p.at[1] - s.at[1]) < 20)) places.push(s);
  res['bareStubs'] = { _doc: `Places where a car turns round because a road the design leaves open to it ends, at no barrier of the edge layer, with no site (closure, gate, exit, closed arm, edge wall), no road end of road_ends.json and no road end listed by hand (grey_repairs.json) within ${END_REACH_M} m, and no line of bollards of the bake across its way on. Must be 0. deadEndsOnRoadsShutToTheCar: dead ends the car reaches on roads the design shuts to it (it got in through a mouth with no barrier: shutInTheDesign.openMouths). atAccessLines: dead ends where a line of bollards stands across the way on.`, count: places.length, deadEndsOnRoadsShutToTheCar: onShutRoads, atAccessLines, list: places.slice(0, 120) };
  return res;
}

/** The map edge check: every crossing of the edge line by a built road, what it belongs to, and the lanes outside the edge that the main network reaches. */
export function edgeCheck(layer: EdgeLayer): Record<string, unknown> {
  const edge = layer.sites.filter((s) => s.kind === 'edge');
  const leaks = edge.filter((s) => s.at === 'leak');
  const byAt: Record<string, number> = {};
  for (const s of edge) byAt[s.at ?? ''] = (byAt[s.at ?? ''] ?? 0) + 1;
  return {
    _doc: 'Every place a built lane crosses the map edge line (roads/edge.json polygon). Each gets a shut barrier on the line, on its own level; at: the exit or the closed arm it belongs to (within 400 m or 120 m), or leak.',
    crossings: edge.length, byAt, leaks: leaks.length, leakList: leaks.map((s) => ({ id: s.id, at: [s.x, s.z], y: s.y, note: s.note, stretch: s.name })),
    list: edge.map((s) => ({ id: s.id, at: s.at, x: s.x, y: s.y, z: s.z, widthM: s.widthM, note: s.note })),
  };
}
