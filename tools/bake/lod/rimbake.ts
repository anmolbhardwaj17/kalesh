// The rim step of the far ring bake (P2-1021): takes the skyline marks (harness/data/landmark_list.json `skyline`),
// the rim's OSM objects, the GLO-30 tile and India Gate's registry place (all read by sources/rimsources.ts: the purity
// rule, only main.ts, sources/ and the driver entries touch files) and builds the rim (rim.ts) for
// tools/bake/lod/build.ts, which writes lod/rim.kfl and the index's `rim` entry.
import { geoToWorld, worldToGeo } from '../../geo/projection.ts';
import { sampleGrid } from '../ground.ts';
import { readGlo30File } from '../sources/ground.ts';
import { RIM_BOX, glo30File, indiaGateWorld, osmRef, readRimFeatures } from '../sources/rimsources.ts';
import type { RimModel, SkylineRow } from '../sources/rimsources.ts';
import { toKm, toWorld } from './band.ts';
import type { Frame } from './band.ts';
import { encodeKFL1 } from './farlod.ts';
import { MAX_TRIS, RIM_IN_KM, RIM_OUT_KM, buildRim, markPlace } from './rim.ts';
import type { SightLine } from './bandblocks.ts';
import type { RimMarkIn, RimOut } from './rim.ts';

type P2 = [number, number];

/** India Gate's Wikidata place (Q245347 P625, https://www.wikidata.org/wiki/Q245347): the real end of every bearing. */
export const INDIA_GATE_REAL = { lat: 28.612863888889, lon: 77.229305555556 };

export type { SkylineRow };

const realKm = (lat: number, lon: number): P2 => {
  const w = geoToWorld(lat, lon);
  return [w.x / 1000, -w.z / 1000];
};

/** The rim's marks of the skyline rows; a row drawn from a model (P2-1032) takes its mesh from `models` (read by
 * sources/rimsources.ts readRimModels). */
export function rimMarks(rows: readonly SkylineRow[], models: Readonly<Record<string, RimModel>> = {}): RimMarkIn[] {
  return rows.map((r) => ({ id: r.id, name: r.name, real: realKm(r.position.lat, r.position.lon), drawnBy: r.drawn_by, silhouette: r.silhouette, heightM: r.height_m, model: models[r.id] }));
}

/** True for a real km point inside a rim mark's silhouette circle: the band leaves its footprints to the rim. */
export function rimSkip(marks: readonly RimMarkIn[]): (real: P2) => boolean {
  const circles = marks.filter((k) => k.drawnBy !== 'infra' && k.silhouette).map((k) => ({ c: k.real, r: (k.silhouette?.withinM ?? 0) / 1000 + 0.02 }));
  return (p) => circles.some((q) => Math.hypot(p[0] - q.c[0], p[1] - q.c[1]) <= q.r);
}

/** (P2-1037) The sight corridors of the skyline rows (`sight`): each to its mark's place on the rim (markPlace, as the
 * rim puts it), aimed at the mark's foot (the map's level there, as placeModel stands it) plus aimM, as wide as the
 * mark's model or its silhouette circle. */
export function sightLines(b: { folder: string; frame: Frame; polygon: P2[]; r2g: (p: readonly [number, number]) => [number, number]; baseY: (x: number, z: number) => number }, marks: readonly RimMarkIn[], rows: readonly SkylineRow[]): SightLine[] {
  const ig = indiaGateWorld(b.folder);
  if (!ig) return [];
  const c = { frame: b.frame, polygon: b.polygon, igGame: toKm(b.frame, ig[0], ig[1]), igReal: realKm(INDIA_GATE_REAL.lat, INDIA_GATE_REAL.lon), r2g: b.r2g, groundY: b.baseY, baseY: b.baseY, floorY: 0, bandAt: () => false };
  const out: SightLine[] = [];
  for (const k of marks) {
    const row = rows.find((r) => r.id === k.id);
    if (!row?.sight || k.drawnBy !== 'rim') continue;
    const w = toWorld(b.frame, markPlace(c, k.real).g);
    let half = k.silhouette?.withinM ?? 20;
    if (k.model) for (let i = 0; i < k.model.pos.length / 3; i++) half = Math.max(half, Math.hypot(k.model.pos[i * 3] as number, k.model.pos[i * 3 + 2] as number));
    for (const s of row.sight) out.push({ id: `${k.id}:${s.view}`, eye: s.eye, aim: [w[0], b.baseY(w[0], w[1]) + s.aimM, w[1]], halfM: half });
  }
  return out;
}

export interface RimBakeIn {
  root: string;
  folder: string;
  frame: Frame;
  polygon: P2[];
  r2g: (p: readonly [number, number]) => [number, number];
  groundY: (x: number, z: number) => number;
  baseY: (x: number, z: number) => number;
  floorY: number;
  bandAt: (x: number, z: number) => boolean;
  marks: RimMarkIn[];
  rows: SkylineRow[];
}

export async function bakeRim(b: RimBakeIn): Promise<{ bytes: Uint8Array; entry: Record<string, unknown>; rim: RimOut }> {
  const t0 = Date.now();
  const igw = indiaGateWorld(b.folder);
  if (!igw) throw new Error('rim: no India Gate in the landmarks of the tile folder');
  const { features } = readRimFeatures(b.root);
  const feats = features.map((f) => ({ ...f, osm: osmRef(f.id) }));
  const demFile = glo30File(b.root);
  const grid = demFile ? await readGlo30File(demFile, RIM_BOX) : null;
  const dem = grid
    ? (p: P2): number | null => {
      const g = worldToGeo(p[0] * 1000, -p[1] * 1000);
      return sampleGrid(grid, g.lat, g.lon);
    }
    : null;
  const ig = igw;
  // the node stands at the map's ground (not the floor): the landmarks' haze ramps with the camera's height over it
  const origin: [number, number, number] = [Math.round(ig[0]), Math.round(b.baseY(ig[0], ig[1])), Math.round(ig[1])];
  const rim = buildRim({
    frame: b.frame, polygon: b.polygon, igGame: toKm(b.frame, ig[0], ig[1]), igReal: realKm(INDIA_GATE_REAL.lat, INDIA_GATE_REAL.lon),
    r2g: b.r2g, groundY: b.groundY, baseY: b.baseY, floorY: b.floorY, bandAt: b.bandAt,
  }, feats, b.marks, dem, origin);
  const bytes = encodeKFL1(rim.mesh, origin);
  const marks = rim.marks.map((k) => {
    const row = b.rows.find((r) => r.id === k.id) as SkylineRow;
    const drawn = k.drawnBy === 'infra' ? (row.drawn_height_m ?? null) : k.drawnM;
    return {
      id: k.id, name: k.name, drawnBy: k.drawnBy, wikidata: row.ids.wikidata, osm: row.ids.osm,
      realBearing: Math.round(k.realBearing * 1000) / 1000, gameBearing: Math.round(k.gameBearing * 1000) / 1000, errDeg: Math.round(k.errDeg * 1000) / 1000,
      realKm: Math.round(k.realKm * 1000) / 1000, depthKm: Math.round(k.depthKm * 1000) / 1000,
      pos: [Math.round(k.pos[0] * 10) / 10, Math.round(k.pos[1] * 10) / 10], groundY: Math.round(k.groundY * 10) / 10, parts: k.parts, tris: k.tris,
      heightM: row.height_m, drawnM: drawn === null ? null : Math.round(drawn * 10) / 10, heightFrom: k.drawnBy === 'infra' ? (row.drawn_height_m !== undefined ? 'the infra kit' : 'none') : k.heightFrom,
      heightPct: row.height_m && drawn ? Math.round((1000 * Math.abs(drawn - row.height_m)) / row.height_m) / 10 : null,
    };
  });
  const entry = {
    _doc: 'P2-1021: the skyline rim past the band (tools/bake/lod/rim.ts): one mesh (rim.kfl, one draw call) on a cylinder rimInKm to rimOutKm past the edge: OSM towers 40 m or taller past the band at their real bearing from India Gate, the cited chimneys, the Aravalli ridge from the GLO-30 tile, the Yamuna running on through the warp, and the skyline marks of landmark_list.json skyline (marks: real and game bearing from India Gate, its registry place; drawnBy infra marks are drawn by the infra kit at pos).',
    bytes: bytes.length, tris: rim.tris, maxTris: MAX_TRIS, origin, rimInKm: RIM_IN_KM, rimOutKm: RIM_OUT_KM, indiaGate: [Math.round(ig[0] * 1000) / 1000, Math.round(ig[1] * 1000) / 1000],
    towers: rim.towers, chimneys: rim.chimneys, ridge: rim.ridge, river: { ...rim.river, km: Math.round(rim.river.km * 10) / 10 }, ground: rim.ground, marks,
  };
  console.log(`rim: ${rim.tris} triangles (${MAX_TRIS} max), ${(bytes.length / 1048576).toFixed(2)} MB; towers ${rim.towers.n} (${rim.towers.tris} triangles, tallest ${rim.towers.tallest.toFixed(0)} m, ${rim.towers.inBand} left to the band or map, ${rim.towers.masts.length} masts left out: ${rim.towers.masts.join(', ') || 'none'}); ground ${rim.ground.rays} rays (${rim.ground.tris} triangles) on the band's fall to ${rim.ground.toKm} km, the floor at ${rim.ground.floorKm} km; chimneys ${rim.chimneys.filter((c) => c.drawn).length} of ${rim.chimneys.length}; ridge ${rim.ridge.drawn} of ${rim.ridge.rays} rays, bearings ${rim.ridge.from} to ${rim.ridge.to}, relief up to ${rim.ridge.maxRelief.toFixed(0)} m (${rim.ridge.tris} triangles); river ${rim.river.segments} segments ${rim.river.km.toFixed(1)} km; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`rim ridge runs: ${rim.ridge.runs.map((r) => `${r.from} to ${r.to} deg up to ${r.maxRelief} m at ${r.peakKm} km`).join('; ')}`);
  for (const c of rim.chimneys) console.log(`rim chimney ${c.osm} ${c.name} ${c.h} m: ${c.drawn ? 'drawn' : 'not drawn'}, ${c.why}`);
  for (const k of marks) console.log(`rim mark ${k.id} (${k.drawnBy}): real bearing ${k.realBearing}, game bearing ${k.gameBearing}, error ${k.errDeg} deg; real ${k.realKm} km, ${k.depthKm} km past the edge; ${k.parts} parts, ${k.tris} triangles; height cited ${k.heightM ?? 'none'} m, drawn ${k.drawnM ?? 'none'} m (${k.heightFrom}), off ${k.heightPct ?? '-'}%`);
  return { bytes, entry, rim };
}
