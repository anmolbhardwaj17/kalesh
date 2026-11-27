// The infrastructure records of the composite city's rim and framerim tiles (P2-468, tools/bake/sources/rimtiles.ts):
// a rim tile keeps the pilot tile's records as they are and takes the frame tile's records that stand off the pilot
// ground (the frame set's flyovers, rail and metro beyond the pilot outline); a framerim tile takes the frame records
// off its pilot neighbours' ground. A record stands off the pilot ground when at least half of its plan points do
// (a point on the region's edge counts as on the ground), so a flyover the two bakes both built is drawn once.

/** A tile's records by kind (infra.json "tiles" values, tools/bake/infra/build.ts). */
export type InfraRecs = Record<string, unknown[]>;
type Rec = Record<string, unknown>;
export type At = (x: number, z: number) => 'in' | 'out' | 'on';

/** The point layout of the `p` array per kind: values per point (x, y, z first; 2 for plan points x, z). */
const P_STRIDE: Record<string, number> = { edges: 7, twalls: 7, tracks: 5, metro: 4, soffits: 3, faces: 3, tlines: 3, tceils: 3, fobs: 2 };
/** Kinds whose `r` array holds plan points (x, z). */
const R_KINDS = new Set(['beams', 'platforms']);

/** The plan points (x, z world metres) of one record. */
export function recordPoints(kind: string, rec: Rec): [number, number][] {
  const out: [number, number][] = [];
  const nums = (v: unknown): number[] => (Array.isArray(v) ? (v as number[]) : []);
  if (typeof rec.x === 'number' && typeof rec.z === 'number') out.push([rec.x, rec.z]);
  for (const k of ['a', 'b']) {
    const v = nums(rec[k]);
    if (v.length === 2) out.push([v[0] as number, v[1] as number]);
    else if (v.length >= 3) out.push([v[0] as number, v[2] as number]);
  }
  const p = nums(rec.p);
  const ps = P_STRIDE[kind] ?? 3;
  if (ps === 2) for (let i = 0; i + 1 < p.length; i += 2) out.push([p[i] as number, p[i + 1] as number]);
  else for (let i = 0; i + 2 < p.length; i += ps) out.push([p[i] as number, p[i + 2] as number]);
  if (R_KINDS.has(kind)) {
    const r = nums(rec.r);
    for (let i = 0; i + 1 < r.length; i += 2) out.push([r[i] as number, r[i + 1] as number]);
  }
  return out;
}

/** True when at least half of the record's plan points lie off the pilot ground (a record with none is kept). */
export function offPilot(kind: string, rec: Rec, at: At): boolean {
  const pts = recordPoints(kind, rec);
  if (!pts.length) return true;
  let out = 0;
  for (const [x, z] of pts) if (at(x, z) === 'out') out++;
  return out * 2 >= pts.length;
}

/** The records of a rim or framerim tile: the pilot's (rim only) plus the frame's off the pilot ground. */
export function rimInfra(pilot: InfraRecs | undefined, frame: InfraRecs | undefined, at: At): { recs: InfraRecs; kept: number; dropped: number } {
  const recs: InfraRecs = {};
  for (const [k, list] of Object.entries(pilot ?? {})) if (Array.isArray(list) && list.length) recs[k] = [...list];
  let kept = 0, dropped = 0;
  for (const [k, list] of Object.entries(frame ?? {})) {
    if (!Array.isArray(list)) continue;
    for (const r of list) {
      if (offPilot(k, r as Rec, at)) {
        (recs[k] ??= []).push(r);
        kept++;
      } else dropped++;
    }
  }
  return { recs, kept, dropped };
}
