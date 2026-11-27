// Area blueprints (P2-009, DELHI_WORLD.md "OSM is reference, not the final word"): for the places we know, an authored
// file harness/data/blueprints/<area>.json sets the blocks (outline, type, floors, roof, colour, ground floor) from
// photos and satellite, whatever OSM draws there. Precedence on any square metre: road, then landmark zone, then
// blueprint, then the generator on the repaired footprints. So a block is cut back to the road edge like any footprint,
// a block inside a landmark zone is left out (the landmark builds that ground), and every map footprint a block
// covers, or that lies inside a `clear` ring, leaves with a log line. Pure: the files are read by
// tools/bake/sources/areastage.ts.
//
// File (rings are [lon, lat] lists, like areas.geojson):
//   { "area": "<area id>", "evidence": "<sheet section, photo set>",
//     "clear": [ ring, ... ],                       optional: open ground (lawns, plazas) no building may stand on:
//                                                   map footprints with their centre or a corner inside leave, before
//                                                   the landmark placement (clearOpenGround) and again in the parcels
//     "clear_keep": [ "<footprint id>", ... ],      optional: map footprints that stay inside a clear ring (a hero
//                                                   landmark's own outline), each named in the evidence
//     "blocks": [ { "id": "A1", "ring": ring, "type": "<building type>", "floors": 2, "height_m": 12,
//                   "roof": "flat", "tint": "<palette word>", "ground_floor": "colonnade", "evidence": "..." } ] }
import type { P2 } from '../geom.ts';
import { pointInRing, ringArea } from '../geom.ts';
import { BUILDING_TYPES } from './schema.ts';

export interface BlueprintBlock {
  id: string;
  ring: [number, number][];
  type: string;
  floors: number;
  height_m?: number;
  roof?: string;
  tint?: string;
  ground_floor?: string;
  evidence: string;
}

export interface Blueprint {
  area: string;
  evidence: string;
  clear?: [number, number][][];
  /** Map footprints that stay inside a clear ring: the outline a landmark structure stands on. */
  clear_keep?: string[];
  /** Ground whose map footprints keep their outline but take the blueprint's style (P2-021: the precinct edge of
   * India Gate is Lutyens bungalows and low admin blocks, never the shop houses or flats of the rule cells): type by
   * share, floors from..to (a footprint with a height or levels tag keeps it), a colour word. `lots` (P2-433): the
   * lots the generator cuts in the ring's street rows take its style too (the generator restyles them after the infill;
   * without it a lot keeps its profile's height, so a four to six storey lot stood in the low market's ring).
   * `profile` (P2-370): the profile key the ring's buildings follow (`area:<id>` or `rule:<archetype>`, tag gen:profile),
   * so a front that the blend gave to a neighbouring rule (the old city bazaar behind the Chowk) takes the area's front
   * rules (a shop in every street bay, views.ts shopEvery) with the ring's style. */
  restyle?: { rings: [number, number][][]; types: Record<string, number>; floors: [number, number]; tints: string[]; evidence: string; lots?: boolean; profile?: string }[];
  blocks: BlueprintBlock[];
}

export interface BlueprintFootprint {
  id: string;
  source: string;
  ring: P2[];
  area: number;
  height: number | null;
  levels: number | null;
  tags: Record<string, string>;
}

export interface BlueprintLine {
  /** The block ("bp/<area>/<id>") or the map footprint the line is about. */
  id: string;
  blueprint: string;
  action: 'placed' | 'in_landmark_zone' | 'on_road' | 'replaced_footprint' | 'cleared';
  detail: string;
  x: number;
  z: number;
}

const ROOFS = ['flat', 'mumty', 'setback', 'crown', 'gable'];
const ringOk = (r: unknown): r is [number, number][] => Array.isArray(r) && r.length >= 3 && r.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number');

/** Problems of one blueprint file; empty when it can be used. */
export function checkBlueprint(bp: Blueprint, file: string, areaIds: ReadonlySet<string>, palette: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  if (typeof bp.area !== 'string' || !areaIds.has(bp.area)) out.push(`${file}: area "${String(bp.area)}" is not a drawn area`);
  if (typeof bp.evidence !== 'string' || bp.evidence.length < 25) out.push(`${file}: needs an evidence line (sheet section, photo set)`);
  for (const r of bp.clear ?? []) if (!ringOk(r)) out.push(`${file}: a clear ring is not a list of [lon, lat]`);
  for (const rs of bp.restyle ?? []) {
    if (!Array.isArray(rs.rings) || !rs.rings.every(ringOk)) out.push(`${file}: a restyle ring is not a list of [lon, lat]`);
    if (!rs.types || !Object.keys(rs.types).length || !Object.keys(rs.types).every((t) => (BUILDING_TYPES as readonly string[]).includes(t))) out.push(`${file}: restyle types must be known building types`);
    if (!Array.isArray(rs.floors) || rs.floors.length !== 2 || !(rs.floors[0] >= 1 && rs.floors[1] >= rs.floors[0] && rs.floors[1] <= 60)) out.push(`${file}: restyle floors must be [from, to] in 1..60`);
    if (!Array.isArray(rs.tints) || !rs.tints.every((t) => t in palette)) out.push(`${file}: restyle tints must be palette words`);
    if (typeof rs.evidence !== 'string' || rs.evidence.length < 25) out.push(`${file}: a restyle needs an evidence line`);
    if (rs.lots !== undefined && typeof rs.lots !== 'boolean') out.push(`${file}: restyle lots must be true or false`);
    if (rs.profile !== undefined && !(typeof rs.profile === 'string' && /^(area|rule):[a-z0-9_]+$/.test(rs.profile))) out.push(`${file}: restyle profile must be "area:<id>" or "rule:<archetype>"`);
  }
  if (bp.clear_keep !== undefined && !(Array.isArray(bp.clear_keep) && bp.clear_keep.every((k) => typeof k === 'string' && k.length > 0))) out.push(`${file}: clear_keep must be a list of footprint ids`);
  if (!Array.isArray(bp.blocks)) return [...out, `${file}: blocks must be a list`];
  const seen = new Set<string>();
  for (const b of bp.blocks) {
    const at = `${file} block ${String(b.id)}`;
    if (typeof b.id !== 'string' || !/^[A-Za-z0-9_]+$/.test(b.id)) out.push(`${at}: id must be letters, digits and _`);
    else if (seen.has(b.id)) out.push(`${at}: id used twice`);
    seen.add(b.id);
    if (!ringOk(b.ring)) out.push(`${at}: ring is not a list of [lon, lat]`);
    if (!(BUILDING_TYPES as readonly string[]).includes(b.type)) out.push(`${at}: unknown building type "${b.type}"`);
    if (!Number.isInteger(b.floors) || b.floors < 1 || b.floors > 60) out.push(`${at}: floors must be a whole number from 1 to 60`);
    if (b.height_m !== undefined && !(b.height_m >= 2.2 && b.height_m <= 250)) out.push(`${at}: height_m must be 2.2 to 250`);
    if (b.roof !== undefined && !ROOFS.includes(b.roof)) out.push(`${at}: roof must be one of ${ROOFS.join(', ')}`);
    if (b.tint !== undefined && !(b.tint in palette)) out.push(`${at}: tint "${b.tint}" is not in palette.json`);
    if (typeof b.evidence !== 'string' || b.evidence.length < 25) out.push(`${at}: needs an evidence line`);
  }
  return out;
}

export interface BlueprintInput<F extends BlueprintFootprint> {
  footprints: readonly F[];
  blueprints: readonly Blueprint[];
  /** [lon, lat] to block metres. */
  project: (lon: number, lat: number) => P2;
  /** Is the point inside a landmark zone. */
  inZone: (x: number, z: number) => boolean;
  /** A block off the road faces: its parts (empty when nothing is left), as repair/clear.ts cuts a footprint. */
  offRoad: (f: BlueprintFootprint) => BlueprintFootprint[];
}

const centreOf = (ring: readonly P2[]): P2 => {
  let x = 0;
  let z = 0;
  for (const p of ring) {
    x += p.x;
    z += p.z;
  }
  return { x: x / ring.length, z: z / ring.length };
};
const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;

/** The clear rings of the blueprints in block metres, with the footprint ids that may stay inside them. */
export function clearRings(blueprints: readonly Blueprint[], project: (lon: number, lat: number) => P2): { area: string; ring: P2[]; keep: ReadonlySet<string> }[] {
  const out: { area: string; ring: P2[]; keep: ReadonlySet<string> }[] = [];
  for (const bp of blueprints) {
    const keep = new Set(bp.clear_keep ?? []);
    for (const r of bp.clear ?? []) out.push({ area: bp.area, ring: r.map(([lon, lat]) => project(lon, lat)), keep });
  }
  return out;
}

/** Does a footprint stand on cleared ground: its centre or any corner inside the ring, or a corner of the ring inside it. */
export function onClearGround(ring: readonly P2[], clear: readonly P2[]): boolean {
  if (pointInRing(centreOf(ring), clear)) return true;
  for (const p of ring) if (pointInRing(p, clear)) return true;
  for (const p of clear) if (pointInRing(p, ring)) return true;
  return false;
}

/**
 * The open ground of the blueprints cleared before anything else reads the footprints (the landmark placement would
 * otherwise take a stray machine footprint on a lawn as a part of a park site): every map footprint on a clear ring
 * leaves with a log line, except the ids its blueprint keeps.
 */
export function clearOpenGround<F extends BlueprintFootprint>(footprints: readonly F[], blueprints: readonly Blueprint[], project: (lon: number, lat: number) => P2): { footprints: F[]; lines: BlueprintLine[] } {
  const rings = clearRings(blueprints, project);
  if (!rings.length) return { footprints: footprints.slice(), lines: [] };
  const out: F[] = [];
  const lines: BlueprintLine[] = [];
  for (const f of footprints) {
    const hit = rings.find((cl) => !cl.keep.has(f.id) && onClearGround(f.ring, cl.ring));
    if (!hit) {
      out.push(f);
      continue;
    }
    const c = centreOf(f.ring);
    lines.push({ id: f.id, blueprint: hit.area, action: 'cleared', detail: `on the open ground of blueprint ${hit.area} (${f.source}, ${Math.round(f.area)} m2): no building stands on a lawn, the map footprint leaves`, x: r2(c.x), z: r2(c.z) });
  }
  return { footprints: out, lines };
}

/** Footprints that stand on cleared ground (the check AREA-08): ids of every one, none expected. */
export function openGroundViolations(footprints: readonly { id: string; ring: readonly P2[] }[], blueprints: readonly Blueprint[], project: (lon: number, lat: number) => P2): string[] {
  const rings = clearRings(blueprints, project);
  const out: string[] = [];
  for (const f of footprints) if (f.ring.length >= 3 && rings.some((cl) => !cl.keep.has(f.id) && onClearGround(f.ring, cl.ring))) out.push(f.id);
  return out;
}

const hash01 = (s: string): number => {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return ((h >>> 0) % 100000) / 100000;
};

/**
 * The blueprints' restyle rings on the map footprints (P2-021): a footprint with its centre inside keeps its outline
 * and takes a type, a floor count and a colour word from the ring, seeded by its id (gen:type, gen:floors, gen:tint and
 * source "blueprint", so the plan follows them). One with a height or levels tag keeps its real height.
 */
export function restyleFootprints<F extends BlueprintFootprint>(footprints: readonly F[], blueprints: readonly Blueprint[], project: (lon: number, lat: number) => P2): { footprints: F[]; restyled: number } {
  const rings = blueprints.flatMap((bp) => (bp.restyle ?? []).map((rs) => ({ bp: bp.area, rs, rings: rs.rings.map((r) => r.map(([lon, lat]) => project(lon, lat))) })));
  if (!rings.length) return { footprints: footprints.slice(), restyled: 0 };
  let restyled = 0;
  const out = footprints.map((f) => {
    if (f.source === 'blueprint') return f;
    const c = centreOf(f.ring);
    const hit = rings.find((x) => x.rings.some((r) => pointInRing(c, r)));
    if (!hit) return f;
    restyled++;
    const u = hash01(f.id);
    let acc = 0;
    let type = Object.keys(hit.rs.types)[0] as string;
    const total = Object.values(hit.rs.types).reduce((a, b) => a + b, 0);
    for (const [t, w] of Object.entries(hit.rs.types)) {
      acc += w / total;
      if (u <= acc) {
        type = t;
        break;
      }
    }
    const [f0, f1] = hit.rs.floors;
    const tagged = f.height !== null || f.levels !== null;
    const floors = tagged ? (f.levels ?? Math.max(1, Math.round((f.height as number) / 3.2))) : f0 + Math.floor(hash01(`${f.id}:f`) * (f1 - f0 + 1));
    const tint = hit.rs.tints[Math.floor(hash01(`${f.id}:t`) * hit.rs.tints.length)] as string;
    const profile = hit.rs.profile ? { 'gen:profile': hit.rs.profile } : {};
    return { ...f, source: 'blueprint', tags: { ...f.tags, ...profile, 'gen:type': type, 'gen:floors': String(floors), 'gen:tint': tint, 'gen:tints': hit.rs.tints.join(' '), 'gen:blueprint': hit.bp, 'gen:restyle': '1' } };
  });
  return { footprints: out, restyled };
}

/** The footprints with the blueprint blocks in place of what they cover. */
export function applyBlueprints<F extends BlueprintFootprint>(input: BlueprintInput<F>): { footprints: (F | BlueprintFootprint)[]; lines: BlueprintLine[]; blocks: number; replaced: number } {
  const lines: BlueprintLine[] = [];
  const blocks: BlueprintFootprint[] = [];
  const clears = clearRings(input.blueprints, input.project);
  for (const bp of input.blueprints) {
    for (const b of bp.blocks) {
      const id = `bp/${bp.area}/${b.id}`;
      const ring = b.ring.map(([lon, lat]) => input.project(lon, lat)).map((p) => ({ x: r2(p.x), z: r2(p.z) }));
      if (ring.length > 1 && ring[0]!.x === ring[ring.length - 1]!.x && ring[0]!.z === ring[ring.length - 1]!.z) ring.pop();
      const c = centreOf(ring);
      if (input.inZone(c.x, c.z)) {
        lines.push({ id, blueprint: bp.area, action: 'in_landmark_zone', detail: 'inside a landmark zone: the landmark builds this ground, the block is left out', x: r2(c.x), z: r2(c.z) });
        continue;
      }
      const tags: Record<string, string> = { building: 'yes', 'gen:type': b.type, 'gen:floors': String(b.floors), 'gen:blueprint': bp.area };
      if (b.roof) tags['gen:roof'] = b.roof;
      if (b.tint) tags['gen:tint'] = b.tint;
      if (b.ground_floor) tags['gen:ground_floor'] = b.ground_floor;
      const whole: BlueprintFootprint = { id, source: 'blueprint', ring, area: r2(Math.abs(ringArea(ring))), height: b.height_m ?? null, levels: b.floors, tags };
      const parts = input.offRoad(whole);
      if (!parts.length) {
        lines.push({ id, blueprint: bp.area, action: 'on_road', detail: 'the whole block stands on a road: the road wins, nothing is placed', x: r2(c.x), z: r2(c.z) });
        continue;
      }
      for (const p of parts) {
        blocks.push({ ...p, source: 'blueprint', tags });
        const pc = centreOf(p.ring);
        lines.push({ id: p.id, blueprint: bp.area, action: 'placed', detail: parts.length > 1 || Math.abs(p.area - whole.area) > 0.5 ? `cut back to the road edge (${whole.area} m2 drawn, ${p.area} m2 placed)` : `${b.type}, ${b.floors} floors`, x: r2(pc.x), z: r2(pc.z) });
      }
    }
  }
  if (!blocks.length && !clears.length) return { footprints: input.footprints.slice(), lines, blocks: 0, replaced: 0 };
  // map footprints under a block or inside a clear ring leave
  const out: (F | BlueprintFootprint)[] = [];
  let replaced = 0;
  const boxes = blocks.map((b) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of b.ring) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    return { b, x0, x1, z0, z1 };
  });
  for (const f of input.footprints) {
    const c = centreOf(f.ring);
    let why = '';
    for (const cl of clears) if (!cl.keep.has(f.id) && onClearGround(f.ring, cl.ring)) why = `inside the cleared ground of blueprint ${cl.area}`;
    if (!why) {
      for (const { b, x0, x1, z0, z1 } of boxes) {
        // its centre under the block, or a third of its corners and edge middles
        let inside = 0;
        let total = 0;
        const test = (p: P2): void => {
          total++;
          if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1 && pointInRing(p, b.ring)) inside++;
        };
        for (let k = 0; k < f.ring.length; k++) {
          const p = f.ring[k] as P2;
          const q = f.ring[(k + 1) % f.ring.length] as P2;
          test(p);
          test({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 });
        }
        if ((c.x >= x0 && c.x <= x1 && c.z >= z0 && c.z <= z1 && pointInRing(c, b.ring)) || inside * 3 >= total) {
          why = `under blueprint block ${b.id}`;
          break;
        }
      }
    }
    if (why) {
      replaced++;
      lines.push({ id: f.id, blueprint: why.replace(/^.* /, ''), action: 'replaced_footprint', detail: `${why}: the blueprint is the decision, the map footprint leaves`, x: r2(c.x), z: r2(c.z) });
    } else out.push(f);
  }
  out.push(...blocks);
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { footprints: out, lines, blocks: blocks.length, replaced };
}
