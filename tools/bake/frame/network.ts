// The frame graph (P2-191, harness/design/map/roads/GREY_TEST_BRIEF.md): the block graph of the whole map frame
// outside the built pilot, made from the final road map (harness/design/map/roads/final_network.json) in place of
// map data. Design km (x east, y north, from India Gate) become block metres (x east, z = -y, the pilot's own block
// frame): a multiplication only, no flip of an axis, no rotation.
//
// What is built: every piece that is not the baked pilot's own (src "baked pilot") with status open, drive, set or
// closed. Backdrop lanes are the next task. The pilot is not touched: a piece that lies inside the pilot outline is
// not built (listed with its reason), a piece that reaches the outline is cut there, and where the pilot's own road
// ends at the outline (a map edge node of the pilot graph) the frame road starts on that very point, in the pilot
// road's direction (a join). Chains of pieces through a node where nothing else meets become one edge, as the block
// graph does for map ways; a level change inside a chain is a piece of the edge with its layer and bridge flag.
// Divided roads are paired on geometry and on the centre lines of main_network.json. Pure.
import type { P2 } from '../geom.ts';
import { pointInRing, pointSegment, polylineLength, segmentCrossing } from '../geom.ts';
import type { EdgeAccess, Mode } from '../graph/access.ts';
import type { BlockGraph, EdgePiece, GraphEdge, GraphNode, GraphPair } from '../graph/build.ts';
import { classifyRoad } from '../graph/classify.ts';
import { PAIR_CLASSES, pairCarriageways } from '../graph/pairs.ts';
import type { PairEdge } from '../graph/pairs.ts';

export interface FramePiece {
  id: string;
  d: string;
  src: string;
  name: string;
  cls: string;
  pattern: string;
  kind: string;
  widthM: number;
  oneway: boolean;
  level: number;
  status: string;
  access: { car: boolean; auto: boolean; scooter: boolean; foot: boolean };
  a: number;
  b: number;
  km: number;
  pts: [number, number][];
  structure?: { kind: string; heightM: number; name?: string };
}

export interface FinalNetwork {
  pilotBake: string;
  nodes: [number, number][];
  pieces: FramePiece[];
}

export interface CentreLine {
  id: string;
  road: string;
  level: number;
  halfSpacingM: [number, number];
  pts: [number, number][];
}

/** The statuses this task builds (GREY_TEST_BRIEF.md section 4); backdrop lanes come with their closures. */
export const BUILT_STATUS: ReadonlySet<string> = new Set(['open', 'drive', 'set', 'closed']);
export const PILOT_SRC = 'baked pilot';
/** A frame road end this close to a pilot map edge node is that road going on (the stitch asked for 4 m; nodes are rounded to 1 m). */
export const JOIN_REACH_M = 6;
/** A vertex this far inside the pilot outline is inside it (design points are rounded to 1 m). */
const INSIDE_M = 1.5;
/** Lane width the design's wall to wall widths are whole multiples of (6.8, 10.2, 13.6, 20.4 m). */
const DESIGN_LANE_M = 3.4;
/** The line is thinned to this (m): design points sit on a 1 m lattice, which turns a straight road into a zigzag. */
const THIN_M = 0.6;
/** Design heights of levels with no structure record (GREY_TEST_BRIEF.md section 2). */
const LEVEL_HEIGHT: Readonly<Record<string, number>> = { '1': 7, '2': 14, '-1': -6 };
/** The Terminal 3 departures deck: the data says 7 by class default, the brief says 9. */
const T3_DECK_M = 9;

/** Speed kind to the road class a link takes its limits from. */
const LINK_CLASS: Readonly<Record<string, string>> = { express: 'motorway', fast: 'trunk', avenue: 'secondary', city: 'secondary', street: 'tertiary', lane: 'residential' };

export interface FrameJoin {
  /** Frame node id (kind map_edge) and the pilot map edge node it stands on. */
  node: string;
  pilotNode: string;
  pilotEdge: string;
  /** The frame edge that goes on from the pilot road, and the design piece it starts with. */
  edge: string;
  piece: string;
  /** Where the frame road starts: the pilot's road end (frame/heights.ts PilotAnchor), block metres. */
  x: number;
  z: number;
  /** Which kind of pilot end it starts on: strip, junction, outline (node: no anchor was given). */
  anchor: string;
  /** How far the design's own (rounded) point was from the pilot's road end. */
  designGapM: number;
}

export interface FrameDrop {
  id: string;
  src: string;
  status: string;
  km: number;
  reason: string;
}

export interface FrameGraph {
  graph: BlockGraph & { marks: Record<string, Record<string, string | number | boolean>> };
  joins: FrameJoin[];
  dropped: FrameDrop[];
  /** Per design piece that is built (its index in the file): the edge that holds it. */
  edgeOf: Map<number, string>;
  /** Pieces cut at the pilot outline where the pilot has no road end: built up to the outline, listed. */
  cutEnds: { piece: string; edge: string; x: number; z: number; why: string }[];
  /** Design height above (or under) the ground of every piece on a level, by its way key ("frame/<key>"). */
  targets: Map<string, number>;
  access: Map<string, EdgeAccess>;
  counts: {
    /** Stretches of a road below ground that another road passes over: roofed (a tunnel piece); the rest of the dip is an open ramp. */
    coveredStretches: number;
    piecesIn: number; built: number; edges: number; nodes: number; km: number; mergedNodes: number; pairs: number; pairsFromCentreLines: number;
    inByStatus: Record<string, number>; inBySrc: Record<string, number>; builtByStatus: Record<string, number>; builtBySrc: Record<string, number>;
  };
}

export interface PilotSide {
  outline: readonly P2[];
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  /** Where the pilot's road really ends at each map edge node (frame/heights.ts pilotAnchors); absent: the node itself. */
  anchors?: ReadonlyMap<string, { x: number; z: number; out?: P2; kind: string }>;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000 + 0;
/** Design km (x east, y north from India Gate) to block metres (x east, z south): a multiplication, no flip, no turn. */
export const designToBlock = (q: readonly [number, number]): P2 => ({ x: r3(q[0] * 1000), z: r3(-q[1] * 1000) });
const toBlock = designToBlock;
const unit = (x: number, z: number): P2 => {
  const l = Math.hypot(x, z) || 1;
  return { x: Math.round((x / l) * 1e6) / 1e6 + 0, z: Math.round((z / l) * 1e6) / 1e6 + 0 };
};
const bump = (m: Record<string, number>, k: string): void => {
  m[k] = (m[k] ?? 0) + 1;
};

/** Distance from a point to a closed ring's line. */
function ringDistance(p: P2, ring: readonly P2[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) best = Math.min(best, pointSegment(p, ring[i] as P2, ring[(i + 1) % ring.length] as P2).d);
  return best;
}

/** Douglas-Peucker thinning that keeps both ends. */
export function thin(pts: readonly P2[], tol: number): P2[] {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop() as [number, number];
    let far = -1;
    let most = tol;
    for (let k = i + 1; k < j; k++) {
      const d = pointSegment(pts[k] as P2, pts[i] as P2, pts[j] as P2).d;
      if (d > most) {
        most = d;
        far = k;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([i, far], [far, j]);
    }
  }
  return pts.filter((_, i) => keep[i] === 1);
}

/** Lanes of a design width: whole design lanes; a two-way road of 5 m or more has two or an even count. */
export function designLanes(widthM: number, oneway: boolean): number {
  if (widthM < 5) return 1;
  const n = Math.max(1, Math.round(widthM / DESIGN_LANE_M));
  if (oneway) return n;
  return Math.max(2, n - (n % 2));
}

/** Who may use a piece (the design's access record) as lane graph modes. A closed deck is seen and never driven. */
export function pieceModes(p: Pick<FramePiece, 'access' | 'status'>): Mode[] {
  if (p.status === 'closed') return ['emergency'];
  const out: Mode[] = [];
  if (p.access.car) out.push('car');
  if (p.access.auto) out.push('auto');
  if (p.access.scooter) out.push('two_wheeler', 'cycle');
  if (p.access.foot) out.push('foot');
  out.push('emergency');
  return out;
}

interface Draft {
  /** Index of the piece in the file, and its unique key. */
  index: number;
  key: string;
  piece: FramePiece;
  pts: P2[];
  /** Node ids of the two ends. */
  a: string;
  b: string;
  cls: string;
  link: boolean;
  lanes: number;
  modes: string;
}

/** Cuts a line at the pilot outline: the part from its outside end up to the first crossing. Null when there is none. */
function cutAtOutline(pts: readonly P2[], ring: readonly P2[], fromEnd: boolean): { pts: P2[]; at: P2 } | null {
  const line = fromEnd ? pts.slice().reverse() : pts.slice();
  // walk from the inside end to the outside end: the last crossing is where the road leaves the pilot for good
  let last: { i: number; p: P2 } | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    let bestT = -1;
    let hit: P2 | null = null;
    for (let k = 0; k < ring.length; k++) {
      const c = segmentCrossing(line[i] as P2, line[i + 1] as P2, ring[k] as P2, ring[(k + 1) % ring.length] as P2);
      if (c && c.t > bestT) {
        bestT = c.t;
        hit = { x: r3(c.x), z: r3(c.z) };
      }
    }
    if (hit) last = { i, p: hit };
  }
  if (!last) return null;
  const out = [last.p, ...line.slice(last.i + 1)];
  return { pts: fromEnd ? out.reverse() : out, at: last.p };
}

/** Every point of `a` lies within DOUBLE_M of the line `b` (and `a` is not much longer): the same road drawn twice. */
const DOUBLE_M = 4;
export function isDouble(a: readonly P2[], b: readonly P2[]): boolean {
  if (polylineLength(a) > polylineLength(b) + 2 * DOUBLE_M) return false;
  const n = Math.max(2, Math.ceil(polylineLength(a) / 4));
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * (a.length - 1);
    const i = Math.min(a.length - 2, Math.floor(t));
    const p = a[i] as P2;
    const q = a[i + 1] as P2;
    const x = { x: p.x + (q.x - p.x) * (t - i), z: p.z + (q.z - p.z) * (t - i) };
    let d = Infinity;
    for (let j = 0; j + 1 < b.length; j++) d = Math.min(d, pointSegment(x, b[j] as P2, b[j + 1] as P2).d);
    if (d > DOUBLE_M) return false;
  }
  return true;
}

export interface FrameGraphInput {
  network: FinalNetwork;
  pilot: PilotSide;
  centreLines: readonly CentreLine[];
  /** The frame outline in block metres (the map edge, grown a little so the exits stand on ground). */
  outline: readonly P2[];
  origin: { lat: number; lon: number };
  block: string;
  stage: string;
}

export function buildFrameGraph(input: FrameGraphInput): FrameGraph {
  const { network, pilot } = input;
  const ring = pilot.outline;
  const counts: FrameGraph['counts'] = { coveredStretches: 0, piecesIn: 0, built: 0, edges: 0, nodes: 0, km: 0, mergedNodes: 0, pairs: 0, pairsFromCentreLines: 0, inByStatus: {}, inBySrc: {}, builtByStatus: {}, builtBySrc: {} };
  const dropped: FrameDrop[] = [];
  const cutEnds: FrameGraph['cutEnds'] = [];

  // the pilot's road ends at its outline, each with the edge that ends there and the direction of travel out of the pilot
  const pilotEnds = pilot.nodes.filter((n) => n.kind === 'map_edge').map((n) => {
    const e = pilot.edges.find((x) => x.a === n.id || x.b === n.id) as GraphEdge;
    const anchor = pilot.anchors?.get(n.id);
    const out = anchor?.out ?? (e.b === n.id ? e.tb : { x: -e.ta.x, z: -e.ta.z });
    const at: P2 = anchor ? { x: anchor.x, z: anchor.z } : { x: n.x, z: n.z };
    return { node: n, edge: e, out, at, kind: anchor?.kind ?? 'node', way: (/^m(\d+)\./.exec(n.id) ?? [])[1] ?? '' };
  });
  const pilotNodes = new Set<number>();
  for (const p of network.pieces) if (p.src === PILOT_SRC) pilotNodes.add(p.a).add(p.b);

  // 1. the pieces this task builds, cut at the pilot outline
  const seen = new Map<string, number>();
  const drafts: Draft[] = [];
  /** Claims of a pilot road end by a frame piece end. */
  const claims: { draft: Draft; atStart: boolean; end: (typeof pilotEnds)[number]; gap: number; needed: boolean }[] = [];
  network.pieces.forEach((piece, index) => {
    if (piece.src === PILOT_SRC || !BUILT_STATUS.has(piece.status)) return;
    counts.piecesIn++;
    bump(counts.inByStatus, piece.status);
    bump(counts.inBySrc, piece.src);
    const n = seen.get(piece.id) ?? 0;
    seen.set(piece.id, n + 1);
    const key = n === 0 ? piece.id : `${piece.id}~${n}`;
    const drop = (reason: string): void => {
      dropped.push({ id: key, src: piece.src, status: piece.status, km: piece.km, reason });
    };
    let pts = piece.pts.map(toBlock);
    if (pts.length < 2) return drop('fewer than two points');
    const deep = pts.map((p) => pointInRing(p, ring as P2[]) && ringDistance(p, ring) > INSIDE_M);
    const nearEnds = (p: P2): { end: (typeof pilotEnds)[number]; gap: number }[] => {
      const out: { end: (typeof pilotEnds)[number]; gap: number }[] = [];
      for (const e of pilotEnds) {
        const d = Math.hypot(e.node.x - p.x, e.node.z - p.z);
        if (d < JOIN_REACH_M) out.push({ end: e, gap: d });
      }
      return out.sort((a, b) => a.gap - b.gap);
    };
    const nearEnd = (p: P2): { end: (typeof pilotEnds)[number]; gap: number } | null => nearEnds(p)[0] ?? null;
    const first = pts[0] as P2;
    const lastP = pts[pts.length - 1] as P2;
    // an end on a pilot node, inside the outline, or on the outline itself next to a pilot road end may be a join
    const joinA = pilotNodes.has(piece.a) || deep[0] || ringDistance(first, ring) <= JOIN_REACH_M ? nearEnd(first) : null;
    const joinB = pilotNodes.has(piece.b) || deep[deep.length - 1] || ringDistance(lastP, ring) <= JOIN_REACH_M ? nearEnd(lastP) : null;
    // an end on a pilot node away from the outline (or deep inside it) is inside the pilot
    const insideA = !joinA && (deep[0] === true || (pilotNodes.has(piece.a) && pointInRing(first, ring as P2[])));
    const insideB = !joinB && (deep[deep.length - 1] === true || (pilotNodes.has(piece.b) && pointInRing(lastP, ring as P2[])));
    const anyOutside = pts.some((p, i) => !deep[i] && !pointInRing(p, ring as P2[]) && ringDistance(p, ring) > INSIDE_M);
    if ((insideA || joinA) && (insideB || joinB) && !anyOutside) return drop('inside the pilot outline: it lies on a baked pilot road or needs a new junction in the baked lane model, and the pilot is not rebuilt in this task');
    if (!anyOutside && deep.some((d) => d)) return drop('inside the pilot outline: it needs a new junction in the baked lane model, and the pilot is not rebuilt in this task');
    let cutA: P2 | null = null;
    let cutB: P2 | null = null;
    if (insideA) {
      const c = cutAtOutline(pts, ring, false);
      if (!c || c.pts.length < 2) return drop('starts inside the pilot outline and never leaves it');
      pts = c.pts;
      cutA = c.at;
    }
    if (insideB) {
      const c = cutAtOutline(pts, ring, true);
      if (!c || c.pts.length < 2) return drop('ends inside the pilot outline and never leaves it');
      pts = c.pts;
      cutB = c.at;
    }
    if ((cutA || cutB) && polylineLength(pts) < 3) return drop('under 3 m is left outside the pilot outline');
    const cls = piece.cls === 'link' ? LINK_CLASS[piece.kind] ?? 'tertiary' : piece.cls;
    const d: Draft = { index, key, piece, pts, a: `f${piece.a}`, b: `f${piece.b}`, cls, link: piece.cls === 'link', lanes: designLanes(piece.widthM, piece.oneway), modes: pieceModes(piece).join(',') };
    // a cut end may land on a pilot road end too (the design ran a few metres into the pilot)
    const ja = joinA ?? (cutA ? nearEnd(cutA) : null);
    const jb = joinB ?? (cutB ? nearEnd(cutB) : null);
    // a claim is needed when the end is on a pilot node or inside the outline: without a join it must be cut there
    const needA = insideA || pilotNodes.has(piece.a) || deep[0] === true;
    const needB = insideB || pilotNodes.has(piece.b) || deep[deep.length - 1] === true;
    if (ja) for (const c of nearEnds(cutA ?? first)) claims.push({ draft: d, atStart: true, end: c.end, gap: c.gap, needed: needA });
    else if (cutA) {
      d.a = `fx.${key}.a`;
      cutEnds.push({ piece: key, edge: key, x: cutA.x, z: cutA.z, why: 'the design runs into the pilot here where the baked pilot has no road end at its outline: built up to the outline' });
    }
    if (jb) for (const c of nearEnds(cutB ?? lastP)) claims.push({ draft: d, atStart: false, end: c.end, gap: c.gap, needed: needB });
    else if (cutB) {
      d.b = `fx.${key}.b`;
      cutEnds.push({ piece: key, edge: key, x: cutB.x, z: cutB.z, why: 'the design runs into the pilot here where the baked pilot has no road end at its outline: built up to the outline' });
    }
    drafts.push(d);
  });

  // 2. one frame road per pilot road end: the same map way first, then the same class and direction, then the nearest
  const joinOf = new Map<string, { draft: Draft; atStart: boolean; end: (typeof pilotEnds)[number]; gap: number }>();
  const score = (c: (typeof claims)[number]): number => {
    const e = c.end.edge;
    let s = c.gap + (c.needed ? 0 : 50);
    if (c.end.way && c.draft.piece.id.replace(/^[a-z]+/i, '').startsWith(`${c.end.way}.`)) s -= 100;
    if (e.oneway === c.draft.piece.oneway) s -= 10;
    if (e.road.cls === c.draft.cls) s -= 5;
    return s;
  };
  const endTaken = new Set<string>();
  // how many built pieces end at each design node: a node that holds two or more is a frame junction or joint
  const nodeUse = new Map<string, number>();
  for (const d of drafts) for (const id of [d.a, d.b]) nodeUse.set(id, (nodeUse.get(id) ?? 0) + 1);
  const ordered = claims.slice().sort((p, q) => score(p) - score(q) || p.draft.index - q.draft.index || (p.end.node.id < q.end.node.id ? -1 : 1));
  for (const c of ordered) {
    const id = c.end.node.id;
    const endKey = `${c.draft.key}:${c.atStart ? 'a' : 'b'}`;
    // one frame road per pilot road end, one pilot road end per frame road end
    if (endTaken.has(endKey) || joinOf.has(id)) continue;
    // an end that only stands near a pilot road end may take it when nothing else of the frame meets there
    if (!c.needed && (nodeUse.get(c.atStart ? c.draft.a : c.draft.b) ?? 0) > 1) continue;
    endTaken.add(endKey);
    joinOf.set(id, c);
    const at = c.end.at;
    const pts = c.draft.pts;
    // the end moves onto the pilot's road end; design points within 4 m of it go (they would make a kink)
    if (c.atStart) {
      let k = 1;
      while (k < pts.length - 1 && Math.hypot((pts[k] as P2).x - at.x, (pts[k] as P2).z - at.z) < 4) k++;
      c.draft.pts = [at, ...pts.slice(k)];
      c.draft.a = `fj.${id}`;
    } else {
      let k = pts.length - 2;
      while (k > 0 && Math.hypot((pts[k] as P2).x - at.x, (pts[k] as P2).z - at.z) < 4) k--;
      c.draft.pts = [...pts.slice(0, k + 1), at];
      c.draft.b = `fj.${id}`;
    }
  }

  const doubles = new Set<Draft>();
  for (const c of ordered) {
    const endKey = `${c.draft.key}:${c.atStart ? 'a' : 'b'}`;
    if (endTaken.has(endKey) || doubles.has(c.draft)) continue;
    // an end on the outline that only stood near a pilot road end keeps its own node (a frame junction or joint)
    if (!c.needed) continue;
    endTaken.add(endKey);
    const taken = joinOf.get(c.end.node.id) as (typeof claims)[number];
    // the design drew the same road twice from this pilot road end (a main network piece over a frame data copy): one goes
    if (taken.draft !== c.draft && isDouble(c.draft.pts, taken.draft.pts)) {
      doubles.add(c.draft);
      dropped.push({ id: c.draft.key, src: c.draft.piece.src, status: c.draft.piece.status, km: c.draft.piece.km, reason: `a double road: it runs on the line of ${taken.draft.key}, which goes on from the same pilot road end (${taken.end.edge.id})` });
      continue;
    }
    const p = c.atStart ? (c.draft.pts[0] as P2) : (c.draft.pts[c.draft.pts.length - 1] as P2);
    if (c.atStart) c.draft.a = `fx.${c.draft.key}.a`;
    else c.draft.b = `fx.${c.draft.key}.b`;
    cutEnds.push({ piece: c.draft.key, edge: c.draft.key, x: p.x, z: p.z, why: `ends beside the join of ${taken.draft.key} with the pilot road ${taken.end.edge.id}: the pilot has one road end here` });
  }

  if (doubles.size) {
    const keep = drafts.filter((d) => !doubles.has(d));
    drafts.length = 0;
    drafts.push(...keep);
  }

  // 3. chains through a node where only two built pieces meet become one edge
  const endsAt = new Map<string, { d: Draft; atStart: boolean }[]>();
  const noteEnds = (): void => {
    endsAt.clear();
    for (const d of drafts) {
      for (const [id, atStart] of [[d.a, true], [d.b, false]] as [string, boolean][]) {
        const list = endsAt.get(id);
        if (list) list.push({ d, atStart });
        else endsAt.set(id, [{ d, atStart }]);
      }
    }
  };
  noteEnds();
  const same = (p: Draft, q: Draft): boolean => p.cls === q.cls && p.link === q.link && p.piece.oneway === q.piece.oneway && p.lanes === q.lanes && p.piece.widthM === q.piece.widthM && p.modes === q.modes && (p.piece.status === 'closed') === (q.piece.status === 'closed');
  interface Chain {
    parts: { d: Draft; reversed: boolean }[];
    a: string;
    b: string;
  }
  const used = new Set<Draft>();
  const chains: Chain[] = [];
  const through = (node: string, from: Draft): { d: Draft; atStart: boolean } | null => {
    if (node.startsWith('fj.') || node.startsWith('fx.')) return null;
    const list = endsAt.get(node) ?? [];
    if (list.length !== 2) return null;
    const other = list.find((e) => e.d !== from);
    if (!other || used.has(other.d) || !same(from, other.d)) return null;
    return other;
  };
  for (const d of drafts) {
    if (used.has(d)) continue;
    used.add(d);
    const parts: Chain['parts'] = [{ d, reversed: false }];
    let a = d.a;
    let b = d.b;
    // forward from b
    for (;;) {
      const tail = parts[parts.length - 1] as Chain['parts'][number];
      const nx = through(b, tail.d);
      if (!nx) break;
      // a one-way chain keeps its direction: the next piece must leave the node
      if (d.piece.oneway && !nx.atStart) break;
      used.add(nx.d);
      parts.push({ d: nx.d, reversed: !nx.atStart });
      b = nx.atStart ? nx.d.b : nx.d.a;
      if (b === a) break;
    }
    // backward from a
    for (;;) {
      if (a === b) break;
      const head = parts[0] as Chain['parts'][number];
      const nx = through(a, head.d);
      if (!nx) break;
      if (d.piece.oneway && nx.atStart) break;
      used.add(nx.d);
      parts.unshift({ d: nx.d, reversed: nx.atStart });
      a = nx.atStart ? nx.d.b : nx.d.a;
    }
    chains.push({ parts, a, b });
  }

  // 4. edges
  const edgeOf = new Map<number, string>();
  const targets = new Map<string, number>();
  const access = new Map<string, EdgeAccess>();
  const edges: GraphEdge[] = [];
  let km = 0;
  for (const c of chains) {
    const head = (c.parts.reduce((m, p) => (p.d.index < m.d.index ? p : m), c.parts[0] as Chain['parts'][number]) as Chain['parts'][number]).d;
    const id = head.key;
    const pts: P2[] = [];
    const pieces: EdgePiece[] = [];
    let s = 0;
    const names = new Map<string, number>();
    for (const part of c.parts) {
      const line = thin(part.reversed ? part.d.pts.slice().reverse() : part.d.pts, THIN_M);
      const len = polylineLength(line);
      const p = part.d.piece;
      const layer = p.level;
      const way = `frame/${part.d.key}`;
      pieces.push({ way, s0: r3(s), s1: r3(s + len), layer, bridge: layer > 0, tunnel: false });
      if (layer !== 0) {
        const t3 = p.d === 'AR' && p.pattern === 'forecourt road' && layer > 0;
        targets.set(way, t3 ? T3_DECK_M : p.structure?.heightM ?? LEVEL_HEIGHT[String(layer)] ?? 0);
      }
      s += len;
      for (const q of pts.length ? line.slice(1) : line) pts.push(q);
      if (p.name) names.set(p.name, (names.get(p.name) ?? 0) + len);
      edgeOf.set(part.d.index, id);
      counts.built++;
      bump(counts.builtByStatus, p.status);
      bump(counts.builtBySrc, p.src);
    }
    counts.mergedNodes += c.parts.length - 1;
    const len = polylineLength(pts);
    if (pieces.length) (pieces[pieces.length - 1] as EdgePiece).s1 = r3(len);
    km += len / 1000;
    const name = [...names].sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1))[0]?.[0] ?? '';
    const p0 = head.piece;
    const a = pts[0] as P2;
    const a1 = pts[1] as P2;
    const b = pts[pts.length - 1] as P2;
    const b1 = pts[pts.length - 2] as P2;
    edges.push({
      id, a: c.a, b: c.b, pts, len: r3(len), oneway: p0.oneway, name, ref: '', roundabout: false, ta: unit(a1.x - a.x, a1.z - a.z), tb: unit(b.x - b1.x, b.z - b1.z), pieces,
      road: classifyRoad(head.cls, head.link, p0.oneway ? 'one_way' : 'two_way', { lanes: String(head.lanes), width: String(p0.widthM) }), pairedWith: [],
    });
    access.set(id, { modes: head.modes.split(',') as Mode[], reason: 'rule', why: `the final road map: status ${p0.status}${p0.status === 'closed' ? ' (a deck seen and never driven)' : ''}`, rule: 'final_network' });
  }
  edges.sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  const covered = coverUnderpasses(edges);

  // 5. nodes: a join stands on the pilot's road end, every other node on its design point
  const nodeAt = new Map<string, P2>();
  const ends = new Map<string, number>();
  for (const e of edges) {
    for (const [id, p] of [[e.a, e.pts[0]], [e.b, e.pts[e.pts.length - 1]]] as [string, P2][]) {
      if (!nodeAt.has(id)) nodeAt.set(id, p);
      ends.set(id, (ends.get(id) ?? 0) + 1);
    }
  }
  const nodes: GraphNode[] = [...nodeAt].map(([id, p]) => {
    const n = ends.get(id) as number;
    return { id, x: p.x, z: p.z, kind: id.startsWith('fj.') ? 'map_edge' : n >= 3 ? 'junction' : n === 2 ? 'joint' : 'end', ends: n } as GraphNode;
  }).sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));

  // 6. tangents: two roads that run on into each other through a node share its direction; a join takes the pilot road's
  const byNode = new Map<string, { e: GraphEdge; atStart: boolean }[]>();
  for (const e of edges) {
    for (const [id, atStart] of [[e.a, true], [e.b, false]] as [string, boolean][]) {
      const list = byNode.get(id);
      if (list) list.push({ e, atStart });
      else byNode.set(id, [{ e, atStart }]);
    }
  }
  const joins: FrameJoin[] = [];
  for (const [id, list] of byNode) {
    if (id.startsWith('fj.')) {
      const j = joinOf.get(id.slice(3)) as NonNullable<ReturnType<typeof joinOf.get>>;
      const end = list[0] as { e: GraphEdge; atStart: boolean };
      if (end.atStart) end.e.ta = { x: j.end.out.x, z: j.end.out.z };
      else end.e.tb = { x: -j.end.out.x, z: -j.end.out.z };
      joins.push({ node: id, pilotNode: j.end.node.id, pilotEdge: j.end.edge.id, edge: end.e.id, piece: j.draft.key, x: j.end.at.x, z: j.end.at.z, anchor: j.end.kind, designGapM: Math.round(j.gap * 100) / 100 });
      continue;
    }
    if (list.length < 2) continue;
    // the direction of travel into the node along each end
    const towards = list.map((x) => (x.atStart ? { x: -x.e.ta.x, z: -x.e.ta.z } : x.e.tb));
    const cand: { i: number; j: number; dot: number }[] = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const p = list[i] as { e: GraphEdge; atStart: boolean };
        const q = list[j] as { e: GraphEdge; atStart: boolean };
        if (p.e === q.e) continue;
        if (p.e.oneway && q.e.oneway && p.atStart === q.atStart) continue;
        const tp = towards[i] as P2;
        const tq = towards[j] as P2;
        cand.push({ i, j, dot: -(tp.x * tq.x + tp.z * tq.z) });
      }
    }
    cand.sort((x, y) => y.dot - x.dot || x.i - y.i || x.j - y.j);
    const taken = new Set<number>();
    for (const c of cand) {
      if (c.dot < Math.cos(Math.PI / 4) || taken.has(c.i) || taken.has(c.j)) continue;
      taken.add(c.i);
      taken.add(c.j);
      const tp = towards[c.i] as P2;
      const tq = towards[c.j] as P2;
      // walking through the node from i's side to j's side
      const dir = unit(tp.x - tq.x, tp.z - tq.z);
      const p = list[c.i] as { e: GraphEdge; atStart: boolean };
      const q = list[c.j] as { e: GraphEdge; atStart: boolean };
      if (p.atStart) p.e.ta = { x: -dir.x, z: -dir.z };
      else p.e.tb = dir;
      if (q.atStart) q.e.ta = dir;
      else q.e.tb = { x: -dir.x, z: -dir.z };
    }
  }
  joins.sort((p, q) => (p.pilotNode < q.pilotNode ? -1 : p.pilotNode > q.pilotNode ? 1 : 0));

  // 7. the two carriageways of a divided road: on geometry and name, then on the centre lines of the main network
  const index = new Map(edges.map((e, i) => [e.id, i]));
  const pairEdges: PairEdge[] = edges.map((e, i) => ({
    index: i, pts: e.pts, len: e.len, cls: e.road.cls, name: e.name, ref: '', level: Math.max(0, ...e.pieces.map((p) => Math.abs(p.layer))),
    pairable: e.oneway && !e.road.link && PAIR_CLASSES.has(e.road.cls) && access.get(e.id)?.modes.length !== 1,
  }));
  const pairs = new Map<string, GraphPair>();
  const addPair = (i: number, j: number, name: string, matchedA: number, matchedB: number, gap: number, namesDiffer: boolean): boolean => {
    const ea = edges[Math.min(i, j)] as GraphEdge;
    const eb = edges[Math.max(i, j)] as GraphEdge;
    const [a, b] = ea.id < eb.id ? [ea, eb] : [eb, ea];
    const id = `${a.id}|${b.id}`;
    if (pairs.has(id)) return false;
    pairs.set(id, { id, a: a.id, b: b.id, name, matchedA: Math.round(matchedA * 10) / 10, matchedB: Math.round(matchedB * 10) / 10, gap: Math.round(gap * 10) / 10, namesDiffer });
    return true;
  };
  for (const r of pairCarriageways(pairEdges)) addPair(r.a, r.b, (edges[r.a] as GraphEdge).name || (edges[r.b] as GraphEdge).name, r.matchedA, r.matchedB, r.gap, r.namesDiffer);
  counts.pairsFromCentreLines = pairOnCentreLines(edges, pairEdges, input.centreLines, addPair);
  for (const p of pairs.values()) {
    const a = edges[index.get(p.a) as number] as GraphEdge;
    const b = edges[index.get(p.b) as number] as GraphEdge;
    a.pairedWith.push(b.id);
    b.pairedWith.push(a.id);
  }
  for (const e of edges) {
    if (!e.pairedWith.length) continue;
    e.pairedWith.sort();
    e.road = classifyRoad(e.road.cls, e.road.link, 'paired', { lanes: String(e.road.lanes), width: String(e.road.width) });
  }

  counts.coveredStretches = covered;
  counts.edges = edges.length;
  counts.nodes = nodes.length;
  counts.km = Math.round(km * 1000) / 1000;
  counts.pairs = pairs.size;
  const graph: FrameGraph['graph'] = {
    version: 1, block: input.block, stage: input.stage, origin: input.origin, outline: input.outline.map((p) => ({ x: r3(p.x), z: r3(p.z) })), nodes, edges,
    pairs: [...pairs.values()].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0)), footprints: [], footprintSources: {} as BlockGraph['footprintSources'], underground: [], undergroundMissing: [],
    features: { rail: [], stations: [], water: [], waterLines: [], open: [], footBridges: [], openRings: 0, walkways: [], barriers: [] },
    normalised: { snappedNodes: 0, duplicateWays: [], degenerateWays: 0, nicks: 0, excursions: 0, footways: 0 }, crossings: joins.map((j) => ({ x: j.x, z: j.z })), marks: {},
  };
  return { graph, joins, dropped, edgeOf, cutEnds, targets, access, counts };
}

/**
 * Pairs on the centre lines of main_network.json: two one-way edges of the centre line's level that run along it on
 * opposite sides, against each other, over the same stretch. Returns how many pairs it added.
 */
function pairOnCentreLines(edges: readonly GraphEdge[], cand: readonly PairEdge[], lines: readonly CentreLine[], add: (i: number, j: number, name: string, ma: number, mb: number, gap: number, differ: boolean) => boolean): number {
  let added = 0;
  for (const cl of lines) {
    const line = cl.pts.map(toBlock);
    if (line.length < 2) continue;
    const reach = cl.halfSpacingM[1] + 4;
    const cum: number[] = [0];
    for (let i = 1; i < line.length; i++) cum.push((cum[i - 1] as number) + Math.hypot((line[i] as P2).x - (line[i - 1] as P2).x, (line[i] as P2).z - (line[i - 1] as P2).z));
    const box = { minX: Math.min(...line.map((p) => p.x)) - reach, maxX: Math.max(...line.map((p) => p.x)) + reach, minZ: Math.min(...line.map((p) => p.z)) - reach, maxZ: Math.max(...line.map((p) => p.z)) + reach };
    /** Station along the centre line, signed side distance (left positive) and the line's direction there. */
    const project = (p: P2): { s: number; side: number; tx: number; tz: number } | null => {
      let best: { s: number; side: number; tx: number; tz: number } | null = null;
      let bd = reach;
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i] as P2;
        const b = line[i + 1] as P2;
        const h = pointSegment(p, a, b);
        if (h.d < bd) {
          const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          const tx = (b.x - a.x) / l;
          const tz = (b.z - a.z) / l;
          bd = h.d;
          // left of the direction of travel (x east, z south): the cross product, positive on the left
          best = { s: (cum[i] as number) + h.t * l, side: tz * (p.x - a.x) - tx * (p.z - a.z), tx, tz };
        }
      }
      return best;
    };
    const along: { i: number; s0: number; s1: number; side: number; len: number; dir: number }[] = [];
    for (const c of cand) {
      if (!c.pairable || c.level !== Math.abs(cl.level)) continue;
      if (!c.pts.some((p) => p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ)) continue;
      let on = 0;
      let side = 0;
      let s0 = Infinity;
      let s1 = -Infinity;
      let withLine = 0;
      const n = Math.max(2, Math.ceil(c.len / 8));
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * (c.pts.length - 1);
        const i = Math.min(c.pts.length - 2, Math.floor(t));
        const a = c.pts[i] as P2;
        const b = c.pts[i + 1] as P2;
        const p = { x: a.x + (b.x - a.x) * (t - i), z: a.z + (b.z - a.z) * (t - i) };
        const h = project(p);
        if (!h) continue;
        on++;
        side += h.side;
        s0 = Math.min(s0, h.s);
        s1 = Math.max(s1, h.s);
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        withLine += ((b.x - a.x) / l) * h.tx + ((b.z - a.z) / l) * h.tz;
      }
      if (on < 0.6 * (n + 1) || Math.abs(withLine) < 0.7 * on) continue;
      along.push({ i: c.index, s0, s1, side: side / on, len: c.len, dir: Math.sign(withLine) });
    }
    for (let p = 0; p < along.length; p++) {
      for (let q = p + 1; q < along.length; q++) {
        const a = along[p] as (typeof along)[number];
        const b = along[q] as (typeof along)[number];
        if (a.side * b.side >= 0 || a.dir === b.dir) continue;
        const over = Math.min(a.s1, b.s1) - Math.max(a.s0, b.s0);
        if (over < Math.min(40, 0.5 * Math.min(a.len, b.len))) continue;
        const ea = edges[a.i] as GraphEdge;
        const eb = edges[b.i] as GraphEdge;
        if (add(a.i, b.i, ea.name || eb.name || cl.road, over, over, Math.abs(a.side - b.side), ea.name !== eb.name)) added++;
      }
    }
  }
  return added;
}

/**
 * A road below ground (level -1) is an open ramp down to the stretch another road passes over; that stretch is
 * roofed. The design gives one level per piece, so the roofed stretches are found here: wherever another edge that
 * is not below ground crosses the piece's line, and wherever its line passes a node of other roads. Each stretch
 * becomes a tunnel piece of the edge (the elevation solve gives a tunnel its cover and the mesh its roof). Returns
 * the number of stretches.
 */
export function coverUnderpasses(edges: GraphEdge[]): number {
  let stretches = 0;
  const cum = (pts: readonly P2[]): number[] => {
    const out = [0];
    for (let i = 1; i < pts.length; i++) out.push((out[i - 1] as number) + Math.hypot((pts[i] as P2).x - (pts[i - 1] as P2).x, (pts[i] as P2).z - (pts[i - 1] as P2).z));
    return out;
  };
  const boxes = edges.map((e) => ({ minX: Math.min(...e.pts.map((p) => p.x)), maxX: Math.max(...e.pts.map((p) => p.x)), minZ: Math.min(...e.pts.map((p) => p.z)), maxZ: Math.max(...e.pts.map((p) => p.z)) }));
  edges.forEach((e, ei) => {
    if (!e.pieces.some((p) => p.layer < 0)) return;
    const ce = cum(e.pts);
    const be = boxes[ei] as (typeof boxes)[number];
    const cover: [number, number][] = [];
    edges.forEach((f, fi) => {
      if (fi === ei) return;
      const bf = boxes[fi] as (typeof boxes)[number];
      if (bf.minX > be.maxX + 20 || bf.maxX < be.minX - 20 || bf.minZ > be.maxZ + 20 || bf.maxZ < be.minZ - 20) return;
      const cf = cum(f.pts);
      const half = f.road.width / 2 + Math.max(f.road.footpath.left, f.road.footpath.right) + 5;
      for (let i = 0; i + 1 < e.pts.length; i++) {
        for (let j = 0; j + 1 < f.pts.length; j++) {
          const c = segmentCrossing(e.pts[i] as P2, e.pts[i + 1] as P2, f.pts[j] as P2, f.pts[j + 1] as P2);
          if (!c) continue;
          const sf = (cf[j] as number) + c.u * ((cf[j + 1] as number) - (cf[j] as number));
          const pf = f.pieces.find((q) => sf <= q.s1 + 1e-6) ?? (f.pieces[f.pieces.length - 1] as EdgePiece);
          if (pf.layer < 0) continue;
          const se = (ce[i] as number) + c.t * ((ce[i + 1] as number) - (ce[i] as number));
          // a road that shares this edge's end node meets it there: no crossing
          if ((f.a === e.a || f.b === e.a) && se < 12) continue;
          if ((f.a === e.b || f.b === e.b) && se > e.len - 12) continue;
          cover.push([se - half, se + half]);
        }
      }
      // a node of other roads on the line: the junction stands over it
      for (const [id, p] of [[f.a, f.pts[0]], [f.b, f.pts[f.pts.length - 1]]] as [string, P2][]) {
        if (id === e.a || id === e.b) continue;
        for (let i = 0; i + 1 < e.pts.length; i++) {
          const h = pointSegment(p, e.pts[i] as P2, e.pts[i + 1] as P2);
          if (h.d > 4) continue;
          const se = (ce[i] as number) + h.t * ((ce[i + 1] as number) - (ce[i] as number));
          cover.push([se - 14, se + 14]);
        }
      }
    });
    if (!cover.length) return;
    cover.sort((p, q) => p[0] - q[0]);
    const merged: [number, number][] = [];
    for (const c of cover) {
      const last = merged[merged.length - 1];
      if (last && c[0] <= last[1] + 6) last[1] = Math.max(last[1], c[1]);
      else merged.push([c[0], c[1]]);
    }
    const out: EdgePiece[] = [];
    for (const p of e.pieces) {
      if (p.layer >= 0) {
        out.push(p);
        continue;
      }
      let at = p.s0;
      for (const [c0, c1] of merged) {
        const a = Math.max(p.s0, c0);
        const b = Math.min(p.s1, c1);
        if (b - a < 2) continue;
        if (a - at > 1) out.push({ ...p, s0: r3(at), s1: r3(a), tunnel: false });
        else if (out.length && at > p.s0) (out[out.length - 1] as EdgePiece).s1 = r3(a);
        out.push({ ...p, s0: r3(a - at > 1 ? a : at), s1: r3(b), tunnel: true });
        stretches++;
        at = b;
      }
      if (at === p.s0) out.push({ ...p, tunnel: false });
      else if (p.s1 - at > 1) out.push({ ...p, s0: r3(at), s1: p.s1, tunnel: false });
      else (out[out.length - 1] as EdgePiece).s1 = p.s1;
    }
    e.pieces = out;
  });
  return stretches;
}
