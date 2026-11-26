// The buildings of the golden corridor PD-01 and what its ten fixed views see of them (P2-433): one row per generated
// building near the corridor (its id, outline, type and kit, floors, height, where the height came from, the restyle
// ring that styled it), the buildings each fixed view has in frame within a reach, and the difference between two
// such lists (a footprint moved, added or gone, against a height, a type or a style changed). The bake writes the rows
// (tools/bake/sources/areastage.ts, harness/reports/map/areas/golden_buildings.json); the driver
// tools/bake/areas/golden_buildings.mjs reads them (or a generator dump) and prints the views and the diff.
// Pure: no files. Block metres in, world metres out (world = block + the bake's offset).
import type { P2 } from '../geom.ts';
import { ringCentroid } from '../geom.ts';
import type { BuildingPlan } from './plan.ts';

/** The box round the corridor the rows cover (world metres): the ten views' frames to 150 m and some margin. */
export const GOLDEN_BOX = { minX: 1080, maxX: 1560, minZ: -4620, maxZ: -4000 };

export interface GoldenRow {
  id: string;
  source: string;
  type: string;
  floors: number;
  heightM: number;
  from: string;
  /** The colour word asked for (a restyle ring's or a blueprint block's) and the wall colour built (#rrggbb). */
  tint: string | null;
  rgb: string;
  profile: string;
  restyle: string | null;
  worship: boolean;
  /** World metres: the centroid and the outline (to 0.01 m). */
  x: number;
  z: number;
  ring: [number, number][];
}

/** A fixed view: the camera on the ground at (x, z), its compass heading (-1 a top view) and its height (m). */
export interface GoldenPose {
  id: string;
  x: number;
  z: number;
  heading: number;
  h: number;
}

const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;

/** The rows inside GOLDEN_BOX, sorted by id. */
export function goldenRows(
  footprints: readonly { id: string; source: string; ring: readonly P2[]; tags: Readonly<Record<string, string>> }[],
  plans: ReadonlyMap<string, BuildingPlan>,
  offset: { x: number; z: number },
  box = GOLDEN_BOX,
): GoldenRow[] {
  const out: GoldenRow[] = [];
  for (const f of footprints) {
    const p = plans.get(f.id);
    if (!p) continue;
    const c = ringCentroid(f.ring);
    const x = c.x + offset.x;
    const z = c.z + offset.z;
    if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) continue;
    out.push({
      id: f.id, source: f.source, type: p.type, floors: p.floors, heightM: r2(p.height), from: p.from, tint: f.tags['gen:tint'] ?? null,
      rgb: `#${p.tint.toString(16).padStart(6, '0')}`, profile: p.profile,
      restyle: f.tags['gen:restyle'] ? (f.tags['gen:blueprint'] ?? 'blueprint') : null, worship: p.worship, x: r2(x), z: r2(z),
      ring: f.ring.map((q) => [r2(q.x + offset.x), r2(q.z + offset.z)] as [number, number]),
    });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Horizontal field of view of a fixed view (degrees): the game camera's 70 degree vertical at 16:9, rounded up. */
export const HFOV_DEG = 104;

/**
 * The rows a view has in frame within `reachM` (horizontal metres from the point under the camera to the nearest
 * corner of the outline): a street view takes an outline with a corner within half the field of view of its heading;
 * a top view takes every outline in reach (its frame is wider than the reach). Nearest first.
 */
export function inView(rows: readonly GoldenRow[], pose: GoldenPose, reachM = 150): { row: GoldenRow; distanceM: number }[] {
  const out: { row: GoldenRow; distanceM: number }[] = [];
  const half = (HFOV_DEG / 2) * (Math.PI / 180);
  const hx = Math.sin((pose.heading * Math.PI) / 180);
  const hz = -Math.cos((pose.heading * Math.PI) / 180);
  for (const row of rows) {
    let near = Infinity;
    let seen = pose.heading < 0;
    for (const [x, z] of row.ring) {
      const dx = x - pose.x;
      const dz = z - pose.z;
      const d = Math.hypot(dx, dz);
      near = Math.min(near, d);
      if (!seen && d > 0.5 && Math.acos(Math.max(-1, Math.min(1, (dx * hx + dz * hz) / d))) <= half) seen = true;
    }
    if (near <= reachM && seen) out.push({ row, distanceM: Math.round(near * 10) / 10 });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

export interface GoldenDiff {
  /** Outlines that moved (same id, a different ring), ids only in one list. */
  moved: string[];
  added: string[];
  removed: string[];
  /** Same outline, a different height, type or style: each with what changed. */
  restyled: { id: string; what: string[] }[];
  same: number;
}

/** Two row lists compared by id: footprints must stay where they are; heights, types and styles may change. */
export function diffRows(before: readonly GoldenRow[], after: readonly GoldenRow[]): GoldenDiff {
  const a = new Map(before.map((r) => [r.id, r]));
  const b = new Map(after.map((r) => [r.id, r]));
  const out: GoldenDiff = { moved: [], added: [], removed: [], restyled: [], same: 0 };
  for (const [id, r] of a) {
    const s = b.get(id);
    if (!s) {
      out.removed.push(id);
      continue;
    }
    if (JSON.stringify(r.ring) !== JSON.stringify(s.ring)) {
      out.moved.push(id);
      continue;
    }
    const what: string[] = [];
    if (r.floors !== s.floors || r.heightM !== s.heightM) what.push(`floors ${r.floors} to ${s.floors} (${r.heightM} to ${s.heightM} m)`);
    if (r.type !== s.type) what.push(`type ${r.type} to ${s.type}`);
    if (r.tint !== s.tint || r.rgb !== s.rgb) what.push(`tint ${r.tint ?? '-'} ${r.rgb} to ${s.tint ?? '-'} ${s.rgb}`);
    if (r.restyle !== s.restyle) what.push(`restyle ${r.restyle} to ${s.restyle}`);
    if (r.from !== s.from) what.push(`from ${r.from} to ${s.from}`);
    if (what.length) out.restyled.push({ id, what });
    else out.same++;
  }
  for (const id of b.keys()) if (!a.has(id)) out.added.push(id);
  return out;
}
