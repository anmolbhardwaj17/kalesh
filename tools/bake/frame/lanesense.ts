// Built lane direction against the design (P2-218, rule 21.5 and rules.json `rr_built_sense`): every design piece a
// vehicle may drive, with the sense of the lanes built for it. A two-way piece needs lanes both ways (a lane both
// ways, or lanes each way); a one-way piece only lanes that run from its a to its b. Before P2-218 the pilot lanes
// of 100 pieces were one-way from their OSM tags where the design had made them two-way (rule 21.5): a vehicle
// could leave such a lane and never enter it. Pure.
import type { P2 } from '../geom.ts';
import type { DesignPiece } from './designreach.ts';
import type { BuiltLane } from './edgelanes.ts';

/** Lane metres against the design's sense under this are a lane piece mapped across a piece's end, not a fault (m). */
export const SENSE_SLACK_M = 12;
/** The other carriageway of a pair lies within this of a lane (m). */
const PAIR_M = 30;

export interface SenseDiff {
  id: string;
  src: string;
  cls: string;
  pattern: string;
  design: 'two-way' | 'one-way';
  built: string;
  at: [number, number];
  withM: number;
  againstM: number;
  bothM: number;
}

export interface SenseResult {
  _doc: string;
  pieces: number;
  twoWay: number;
  oneWay: number;
  differ: number;
  differLaneM: number;
  /** A two-way piece built as one carriageway of a pair: the other carriageway beside it carries the other direction. */
  carriagewayOfAPair: number;
  list: SenseDiff[];
  pairList: { id: string; pattern: string; at: [number, number] }[];
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * lanes: the built lanes (world metres); pieceOf: the design piece of each (-1 none); offset: world metres of the
 * design's origin (design km: x east, y north).
 */
export function senseCheck(lanes: readonly BuiltLane[], pieces: readonly DesignPiece[], pieceOf: ArrayLike<number>, offset: P2, near: (x: number, z: number, r: number) => { lane: number; dx: number; dz: number }[]): SenseResult {
  const withM = new Float64Array(pieces.length);
  const againstM = new Float64Array(pieces.length);
  const bothM = new Float64Array(pieces.length);
  const seen = new Uint8Array(pieces.length);
  const firstAgainst = new Map<number, number>();
  const firstWith = new Map<number, number>();
  const mid = (l: BuiltLane): { x: number; z: number; dx: number; dz: number; len: number } => {
    const n = l.pts.length / 3;
    let len = 0;
    for (let k = 0; k + 1 < n; k++) len += Math.hypot((l.pts[k * 3 + 3] as number) - (l.pts[k * 3] as number), (l.pts[k * 3 + 5] as number) - (l.pts[k * 3 + 2] as number));
    let left = len / 2;
    for (let k = 0; k + 1 < n; k++) {
      const ax = l.pts[k * 3] as number, az = l.pts[k * 3 + 2] as number, bx = l.pts[k * 3 + 3] as number, bz = l.pts[k * 3 + 5] as number;
      const seg = Math.hypot(bx - ax, bz - az);
      if (seg < 1e-9) continue;
      if (left <= seg) return { x: ax + ((bx - ax) * left) / seg, z: az + ((bz - az) * left) / seg, dx: (bx - ax) / seg, dz: (bz - az) / seg, len };
      left -= seg;
    }
    return { x: l.pts[0] as number, z: l.pts[2] as number, dx: 0, dz: 0, len };
  };
  const mids = lanes.map((l) => (l.kind === 'lane' && l.pts.length >= 6 ? mid(l) : null));
  lanes.forEach((l, i) => {
    const pi = pieceOf[i] as number;
    const m = mids[i];
    const p = pieces[pi];
    if (!m || !p || (p.status !== 'open' && p.status !== 'drive') || m.len < 0.5) return;
    seen[pi] = 1;
    if (l.both) {
      bothM[pi] = (bothM[pi] as number) + m.len;
      return;
    }
    // the direction of the piece at the point of its line nearest the lane's middle
    let best = Infinity;
    let dot = 0;
    for (let k = 0; k + 1 < p.pts.length; k++) {
      const a = p.pts[k] as [number, number];
      const b = p.pts[k + 1] as [number, number];
      const ax = a[0] * 1000 + offset.x, az = -a[1] * 1000 + offset.z, bx = b[0] * 1000 + offset.x, bz = -b[1] * 1000 + offset.z;
      const seg = Math.hypot(bx - ax, bz - az);
      if (seg < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((m.x - ax) * (bx - ax) + (m.z - az) * (bz - az)) / (seg * seg)));
      const d = Math.hypot(ax + (bx - ax) * t - m.x, az + (bz - az) * t - m.z);
      if (d < best) {
        best = d;
        dot = ((bx - ax) * m.dx + (bz - az) * m.dz) / seg;
      }
    }
    if (Math.abs(dot) < 0.35) return;
    if (dot > 0) {
      withM[pi] = (withM[pi] as number) + m.len;
      if (!firstWith.has(pi)) firstWith.set(pi, i);
    } else {
      againstM[pi] = (againstM[pi] as number) + m.len;
      if (!firstAgainst.has(pi)) firstAgainst.set(pi, i);
    }
  });
  const list: SenseDiff[] = [];
  const pairList: SenseResult['pairList'] = [];
  let twoWay = 0;
  let oneWay = 0;
  let count = 0;
  let differLaneM = 0;
  pieces.forEach((p, pi) => {
    if (!seen[pi]) return;
    count++;
    const w = withM[pi] as number, a = againstM[pi] as number, b = bothM[pi] as number;
    const at = (i: number | undefined): [number, number] => (i === undefined || !mids[i] ? [r1(((p.pts[0] as [number, number])[0]) * 1000 + offset.x), r1(-((p.pts[0] as [number, number])[1]) * 1000 + offset.z)] : [r1((mids[i] as { x: number }).x), r1((mids[i] as { z: number }).z)]);
    const rec = (built: string, i: number | undefined): SenseDiff => ({ id: p.id, src: p.src, cls: p.cls ?? '', pattern: p.pattern ?? '', design: p.oneway ? 'one-way' : 'two-way', built, at: at(i), withM: r1(w), againstM: r1(a), bothM: r1(b) });
    if (p.oneway) {
      oneWay++;
      if (a + b > SENSE_SLACK_M && a + b > 0.25 * (w + a + b)) {
        list.push(rec(b > a ? 'a lane both ways' : 'lanes against its sense', firstAgainst.get(pi)));
        differLaneM += a + b;
      }
      return;
    }
    twoWay++;
    if (b > 0 || (w > 0 && a > 0) || w + a < SENSE_SLACK_M) return;
    // one sense only: a carriageway of a pair when a lane of another road beside it runs the other way
    const i = firstWith.get(pi) ?? firstAgainst.get(pi);
    const m = i === undefined ? null : mids[i];
    const paired = !!m && near(m.x, m.z, PAIR_M).some((h) => {
      const q = lanes[h.lane] as BuiltLane;
      const qp = pieces[pieceOf[h.lane] as number];
      return q.kind === 'lane' && !q.both && qp !== undefined && qp !== p && (qp.status === 'open' || qp.status === 'drive') && h.dx * m.dx + h.dz * m.dz < -0.8;
    });
    if (paired) pairList.push({ id: p.id, pattern: p.pattern ?? '', at: at(i) });
    else {
      list.push(rec('lanes one way only', i));
      differLaneM += w + a;
    }
  });
  list.sort((x, y) => y.withM + y.againstM + y.bothM - (x.withM + x.againstM + x.bothM));
  return {
    _doc: `Built lane direction against the design (tools/bake/frame/lanesense.ts, rule 21.5): every piece of final_network.json a vehicle may drive (open or drive) that has built lanes. A two-way piece needs a lane both ways or lanes each way; a one-way piece only lanes from its a to its b (${SENSE_SLACK_M} m of lane across a piece's end is slack). differ must be 0. carriagewayOfAPair: a two-way piece of the design built as one carriageway of a divided street, where the carriageway beside it carries the other direction (both directions are there; listed, not a fault).`,
    pieces: count, twoWay, oneWay, differ: list.length, differLaneM: r1(differLaneM), carriagewayOfAPair: pairList.length, list: list.slice(0, 200), pairList: pairList.slice(0, 80),
  };
}
