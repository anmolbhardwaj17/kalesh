// The road lock of the pilot (P2-121; the map is signed and locked, decisions.md 2026-11-18): a rebake that changes
// buildings, plots or planting gives the pilot's tile set a new bake hash, but its roads must be the roads the final
// road map was checked against. harness/data/pilot_roads.json records them: the signed pilot bake, the hashes of its
// graph, repair, lane model, height solve and road mesh (health.json), and the sha256 of the three road files the
// frame bake reads (data/pilot_centre/graph_repaired.json, lanes.json, elevation.json) and of the tile folder's
// access.json (who may use each road). The frame bake accepts a pilot
// bake whose tile hash is the signed one, or whose road files are the record's (FRAME-01); `node tools/bake/frame/
// roadlock.mjs` compares the last pilot bake with the record. Pure.

export interface RoadRecord {
  _doc?: string;
  /** The pilot tile bake the final road map was checked against (final_network.json pilotBake). */
  signedBake: string;
  /** health.json hashes of that bake's road steps. */
  hashes: Record<string, string>;
  /** sha256 of that bake's road files, by file name. */
  files: Record<string, string>;
}

export const ROAD_STEPS = ['graph', 'repair', 'lanes', 'elevation', 'mesh'] as const;
/** The road files of data/pilot_centre/ and, last, the tile folder's access.json (who may use each road: the lane hash does not cover it). */
export const ROAD_FILES = ['graph_repaired.json', 'lanes.json', 'elevation.json', 'access.json'] as const;

export interface RoadLock {
  ok: boolean;
  /** How it holds: the same tile bake, the same road files, or not at all. */
  by: 'tile_bake' | 'road_files' | 'none';
  differ: string[];
  detail: string;
}

/**
 * Whether a pilot bake has the signed roads. `bakeHash`: its tile bake hash; `signed`: the bake the final road map
 * names; `files`: sha256 of its road files; `hashes`: its health.json step hashes when known (a file check alone is
 * enough for the frame bake; the step hashes say which step moved when it fails).
 */
export function roadLock(record: RoadRecord | null, signed: string, bakeHash: string, files: Readonly<Record<string, string>>, hashes?: Readonly<Record<string, string | undefined>>): RoadLock {
  if (bakeHash === signed) return { ok: true, by: 'tile_bake', differ: [], detail: `the pilot stage is bake ${bakeHash}, the bake the final road map was checked against` };
  if (!record) return { ok: false, by: 'none', differ: ['no road record'], detail: `the pilot stage is bake ${bakeHash}; the final road map was checked against ${signed}, and harness/data/pilot_roads.json is missing` };
  if (record.signedBake !== signed) return { ok: false, by: 'none', differ: ['signed bake'], detail: `the road record is of bake ${record.signedBake}; the final road map was checked against ${signed}` };
  const differ: string[] = [];
  for (const f of ROAD_FILES) if (!files[f] || files[f] !== record.files[f]) differ.push(f);
  if (hashes) for (const s of ROAD_STEPS) if (hashes[s] !== undefined && hashes[s] !== record.hashes[s]) differ.push(`${s} ${hashes[s]} (signed ${record.hashes[s]})`);
  if (differ.length) return { ok: false, by: 'none', differ, detail: `the pilot stage is bake ${bakeHash} and its roads are not the signed roads of bake ${signed}: ${differ.join(', ')} differ` };
  return { ok: true, by: 'road_files', differ: [], detail: `the pilot stage is bake ${bakeHash}: its buildings, plots or planting changed since bake ${signed}, the bake the final road map was checked against, and its road files (${ROAD_FILES.join(', ')}) are that bake's byte for byte: the same roads, the same access` };
}

/** Problems of the record itself. */
export function checkRoadRecord(r: RoadRecord | null): string[] {
  if (!r) return ['no record'];
  const out: string[] = [];
  if (!/^[0-9a-f]{14}$/.test(r.signedBake ?? '')) out.push('signedBake is not a bake hash');
  for (const s of ROAD_STEPS) if (!/^[0-9a-f]{14}$/.test(r.hashes?.[s] ?? '')) out.push(`hashes.${s} is not a step hash`);
  for (const f of ROAD_FILES) if (!/^[0-9a-f]{64}$/.test(r.files?.[f] ?? '')) out.push(`files.${f} is not a sha256`);
  return out;
}
