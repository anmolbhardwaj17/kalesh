// Streets paved from wall to wall at one level (P2-159, harness/data/street_surfaces.json): which strips and junctions
// of the lane model are one paved surface with no carriageway and no kerb. The mesh draws their tops with the street's
// tile material and at the carriageway's height (kerb, footpath and band raise 0); medians and planters keep their top
// and kerb. Road lines, widths and access stay as the lane model and the access step made them. Pure.
import type { Strip } from '../roads/model.ts';

export interface PavedStreet {
  id: string;
  /** Graph edge names that match. */
  names: string[];
  /** Only edges the access step closes to cars (a car-free street; the car pieces of the same name stay a road). */
  carFree: boolean;
  /** Tile material of the paved tops. */
  material: string;
  /** Ground cover code name of the plots step for the open ground beside it. */
  cover: string;
}

export interface PavedSet {
  /** Strip index -> tile material. */
  strips: Map<number, string>;
  /** Junction index -> tile material. */
  junctions: Map<number, string>;
}

export interface PavedRecord {
  streets: { id: string; strips: number; junctions: number; m: number }[];
}

/** The streets of the file, or [] when it is missing or holds none. Problems with the file throw. */
export function parseStreets(raw: unknown): PavedStreet[] {
  if (raw === null || raw === undefined) return [];
  const list = (raw as { streets?: unknown }).streets;
  if (!Array.isArray(list)) throw new Error('street_surfaces.json: streets must be a list');
  return list.map((s: Record<string, unknown>, i: number) => {
    const where = `street_surfaces.json streets[${i}]`;
    if (typeof s.id !== 'string' || !s.id) throw new Error(`${where}: id must be a string`);
    if (!Array.isArray(s.names) || !s.names.every((n) => typeof n === 'string' && n.length > 0)) throw new Error(`${where}: names must be a list of street names`);
    if (typeof s.material !== 'string' || !/^[a-z_]+$/.test(s.material)) throw new Error(`${where}: material must be a tile material name`);
    if (typeof s.cover !== 'string' || !s.cover) throw new Error(`${where}: cover must be a cover name`);
    return { id: s.id, names: s.names as string[], carFree: s.carFree === true, material: s.material, cover: s.cover };
  });
}

/**
 * The paved strips and junctions. `carOpen(edge)` says whether the access step lets cars on a graph edge (true when it
 * does not know). A junction is paved when it has at least two paved arms and none of its arms is open to cars: the
 * mouth of the street on a car road stays that road's junction.
 */
export function pavedSet(strips: readonly Strip[], junctions: readonly { arms: readonly { strip: number }[] }[], streets: readonly PavedStreet[], carOpen: (edge: string) => boolean): { set: PavedSet; record: PavedRecord } {
  const set: PavedSet = { strips: new Map(), junctions: new Map() };
  const stats = new Map(streets.map((s) => [s.id, { id: s.id, strips: 0, junctions: 0, m: 0 }]));
  strips.forEach((s, si) => {
    const street = streets.find((t) => t.names.includes(s.name) && (!t.carFree || !carOpen(s.edge)));
    if (!street) return;
    set.strips.set(si, street.material);
    const st = stats.get(street.id) as { strips: number; m: number };
    st.strips++;
    const a = s.st[0];
    const b = s.st[s.st.length - 1];
    if (a && b) st.m += Math.abs(b.s - a.s);
  });
  junctions.forEach((j, ji) => {
    const paved = j.arms.map((a) => set.strips.get(a.strip));
    const mat = paved.find((m) => m !== undefined);
    if (!mat || paved.filter((m) => m !== undefined).length < 2) return;
    if (j.arms.some((a) => carOpen((strips[a.strip] as Strip).edge))) return;
    set.junctions.set(ji, mat);
    const street = streets.find((t) => t.material === mat);
    if (street) (stats.get(street.id) as { junctions: number }).junctions++;
  });
  return { set, record: { streets: [...stats.values()].map((s) => ({ ...s, m: Math.round(s.m) })) } };
}

/** The strips with the kerb and footpath lanes of every paved strip at the carriageway's height (a new list; the others shared). */
export function flushStrips(strips: readonly Strip[], set: PavedSet): Strip[] {
  return strips.map((s, si) => (set.strips.has(si) ? { ...s, lanes: s.lanes.map((l) => (l.type === 'kerb' || l.type === 'footpath' || l.type === 'parking' ? { ...l, raise: 0 } : l)) } : s));
}
