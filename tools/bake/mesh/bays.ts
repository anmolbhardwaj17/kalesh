// Kerbside lay-bys (P2-292, harness/data/street_bays.json): a stretch of a strip's edge lanes on one side (the kerb and
// the footpath beyond it) drawn at the carriageway's height as a parking surface, the stand of a rank of autos or taxis
// outside the moving lanes. A mesh-step surface like the paved streets (paved.ts): the lane model is not touched (no
// border, lane or centre line moves; graph, lanes, heights and access stay byte for byte), only the faces of those
// lanes between two stations change kind and height, and the kerb faces at the two ends come from the height step
// (solids.ts emitSteps). A bay is chosen by its graph edge, a range of metres along it and a side. Pure.
import type { LaneDef, Strip } from '../roads/model.ts';

export interface StreetBay {
  id: string;
  /** Graph edge the strips come from (Strip.edge). */
  edge: string;
  /** Metres along the edge (Station.s): the bay covers every station quad whose both ends lie in [fromS, toS]. */
  fromS: number;
  toS: number;
  /** The side of the station order whose edge lanes (outside the outermost carriageway lane) become the bay. */
  side: 'left' | 'right';
}

/** Strip index -> the bays on it: [fromS, toS, the lane indices]. */
export type BaySet = Map<number, { fromS: number; toS: number; lanes: number[] }[]>;

const EDGE_TYPES: ReadonlySet<LaneDef['type']> = new Set(['kerb', 'footpath']);

/** The bays of the file, or [] when it is missing or holds none. Problems with the file throw. */
export function parseBays(raw: unknown): StreetBay[] {
  if (raw === null || raw === undefined) return [];
  const list = (raw as { bays?: unknown }).bays;
  if (!Array.isArray(list)) throw new Error('street_bays.json: bays must be a list');
  return list.map((b: Record<string, unknown>, i: number) => {
    const where = `street_bays.json bays[${i}]`;
    if (typeof b.id !== 'string' || !b.id) throw new Error(`${where}: id must be a string`);
    if (typeof b.edge !== 'string' || !b.edge) throw new Error(`${where}: edge must be a graph edge name`);
    if (typeof b.fromS !== 'number' || typeof b.toS !== 'number' || !(b.toS - b.fromS >= 4)) throw new Error(`${where}: fromS and toS must be metres along the edge, at least 4 m apart`);
    if (b.side !== 'left' && b.side !== 'right') throw new Error(`${where}: side must be left or right`);
    return { id: b.id, edge: b.edge, fromS: b.fromS, toS: b.toS, side: b.side };
  });
}

/** The edge lanes of a strip on one side: the run of kerb and footpath lanes from that side in to the first other lane. */
export function edgeLanes(lanes: readonly LaneDef[], side: 'left' | 'right'): number[] {
  const out: number[] = [];
  const order = side === 'left' ? lanes.map((_, k) => k) : lanes.map((_, k) => lanes.length - 1 - k);
  for (const k of order) {
    if (!EDGE_TYPES.has((lanes[k] as LaneDef).type)) break;
    out.push(k);
  }
  return out;
}

/** The bays by strip, and per bay how many station quads it covers (a bay that covers none is a mistake: listed). */
export function baySet(strips: readonly Strip[], bays: readonly StreetBay[]): { set: BaySet; record: { id: string; strips: number; quads: number; m: number }[] } {
  const set: BaySet = new Map();
  const record = bays.map((b) => ({ id: b.id, strips: 0, quads: 0, m: 0 }));
  strips.forEach((s, si) => {
    bays.forEach((b, bi) => {
      if (s.edge !== b.edge) return;
      const lanes = edgeLanes(s.lanes, b.side);
      if (!lanes.length) return;
      let quads = 0;
      for (let i = 0; i + 1 < s.st.length; i++) {
        const p = s.st[i] as { s: number };
        const q = s.st[i + 1] as { s: number };
        if (inBay(b, p.s, q.s)) {
          quads++;
          (record[bi] as { m: number }).m += Math.abs(q.s - p.s);
        }
      }
      if (!quads) return;
      const r = record[bi] as { strips: number; quads: number };
      r.strips++;
      r.quads += quads;
      const list = set.get(si) ?? [];
      list.push({ fromS: b.fromS, toS: b.toS, lanes });
      set.set(si, list);
    });
  });
  return { set, record: record.map((r) => ({ ...r, m: Math.round(r.m) })) };
}

function inBay(b: { fromS: number; toS: number }, sa: number, sb: number): boolean {
  return Math.min(sa, sb) >= b.fromS - 1e-6 && Math.max(sa, sb) <= b.toS + 1e-6;
}

/** True when lane k of strip si between stations at sa and sb is part of a bay. */
export function inBaySet(set: BaySet | undefined, si: number, k: number, sa: number, sb: number): boolean {
  const list = set?.get(si);
  if (!list) return false;
  return list.some((b) => b.lanes.includes(k) && inBay(b, sa, sb));
}
