// What stands on the pilot's map data in the one bake (P2-243): the steps the pilot stage runs on its own bake
// (tools/bake/main.ts), here on the one graph, the one road mesh and the one ground of the whole map. The lane inputs
// of the map data (lanes tags, crossings, signals, turn rules, hero roads, reference medians), who may use each road,
// bollards and gates, buildings off the road, landmark placement and massing, the area generator's parcels and
// buildings, walkways, and the infrastructure kits with the railway. Every step reads the pilot stage's plan (its
// landmark registry, its area data) and the pilot outline, and writes its report files under the one bake's own
// report folder, never the pilot stage's. The files side; called by framestage.ts.
import fs from 'node:fs';
import path from 'node:path';
import { projector } from '../../geo/projection.ts';
import { RAIL_EMBANKMENT_M } from '../elevation/limits.ts';
import type { OverheadResult } from '../elevation/overhead.ts';
import type { P2 } from '../geom.ts';
import type { EdgeAccess } from '../graph/access.ts';
import type { GraphEdge, GraphInput } from '../graph/build.ts';
import type { BarrierFeature } from '../graph/features.ts';
import type { GroundModel } from '../heights.ts';
import { buildInfra } from '../infra/build.ts';
import { platformSources } from '../infra/platforms.ts';
import { RoadProbe } from '../infra/probe.ts';
import { tunnelInvariant, tunnelVariants } from '../infra/tunnels.ts';
import type { Place } from '../layout/gate.ts';
import type { LayoutFile } from '../layout/placement.ts';
import { stagePlan } from '../layout/stages.ts';
import type { DistrictsWithStages, StageDef, StagePlan } from '../layout/stages.ts';
import { placeBarriers } from '../mesh/barriers.ts';
import type { BarrierPlacement } from '../mesh/barriers.ts';
import type { RoadMesh } from '../mesh/build.ts';
import type { MeshInput } from '../mesh/input.ts';
import type { RepairedGraph } from '../repair/engine.ts';
import type { InvariantResult } from '../report/health.ts';
import type { LaneBuild, LaneModelInput } from '../roads/network.ts';
import { walkingPaceSense } from '../roads/sense.mjs';
import { laneInputs } from '../sites.ts';
import type { Ground } from '../terrain/build.ts';
import type { LandmarkGround } from '../terrain/collect.ts';
import { walkwayGround } from '../terrain/walkways.ts';
import type { SourceMesh } from '../tile/cutter.ts';
import { GroundHeights } from '../tile/shells.ts';
import type { Shell } from '../tile/shells.ts';
import { runAccessStep } from './accessio.ts';
import { runCityStep, runClearGroundStep, runParcelStep } from './areastage.ts';
import type { AreaStep } from './areastage.ts';
import { readGraphInput } from './graphinput.ts';
import { roadFaceRings, runMassingStep, runPlaceStep } from './landmarkstage.ts';
import type { MassingStep, PlaceStep } from './landmarkstage.ts';
import { infraSkyline, readInfraRules, readMedianRefs, runClearStep } from './meshstage.ts';
import type { StepContext } from './meshstage.ts';
import { readRepairInput } from './repairio.ts';
import { readDesignedUnderpasses } from './underpasses.ts';

type Meshed = { input: MeshInput; mesh: RoadMesh };

/** The pilot stage as the one bake reads it: its plan, its map data and where its steps write. */
export interface CitySide {
  stage: string;
  plan: StagePlan;
  /** The step context of the pilot's own steps: the pilot plan, the block's offset. */
  ctx: StepContext;
  input: GraphInput;
  places: Place[];
  reportDir: string;
}

export function readCitySide(root: string, districts: DistrictsWithStages & LayoutFile, stage: string, def: StageDef, offset: P2, benchDir: string, reportDir: string, log: (line: string) => void, picturesDir: string = reportDir): CitySide {
  const plan = stagePlan(districts, stage, fs.readFileSync(path.join(root, 'harness', 'data', def.outline), 'utf8'));
  const placesFile = path.join(root, 'harness', 'data', 'districts', 'places.json');
  const places = fs.existsSync(placesFile) ? (JSON.parse(fs.readFileSync(placesFile, 'utf8')) as { places: Place[] }).places : [];
  fs.mkdirSync(reportDir, { recursive: true });
  return { stage, plan, ctx: { root, plan, offset, benchDir, quick: false, log, reportDir: picturesDir }, input: readGraphInput(root, plan), places, reportDir };
}

/**
 * The lane model input of the one graph: the pilot's edges with the lane sense rule (ROAD_RULES.md 21.5, the same
 * call as the pilot stage) and the map data's lane inputs, the frame's edges as the design draws them.
 */
export function oneLaneInput(root: string, city: CitySide, graph: Pick<RepairedGraph, 'nodes' | 'edges' | 'marks'>, pilotEdges: ReadonlySet<string>): LaneModelInput {
  const proj = projector(city.plan.origin);
  const lin = laneInputs(city.input, city.plan, readRepairInput(root).heroSpecs, readMedianRefs(root, (lat, lon) => proj.toWorld(lat, lon)));
  const sensed = new Map((walkingPaceSense(graph.edges.filter((e) => pilotEdges.has(e.id))) as GraphEdge[]).map((e) => [e.id, e]));
  return { nodes: graph.nodes, edges: graph.edges.map((e) => sensed.get(e.id) ?? e), marks: graph.marks, ...lin };
}

/** Who may use each road: the map data's rules on the pilot's edges, the final road map on the frame's (given). */
export function oneAccess(root: string, city: CitySide, graph: RepairedGraph, pilotEdges: ReadonlySet<string>, frame: ReadonlyMap<string, EdgeAccess>): { access: Map<string, EdgeAccess>; record: unknown; barriers: BarrierFeature[] } {
  const proj = projector(city.plan.origin);
  const acc = runAccessStep(root, (lat, lon) => proj.toWorld(lat, lon), { edges: graph.edges.filter((e) => pilotEdges.has(e.id)), features: graph.features });
  const access = new Map(acc.access);
  for (const [id, a] of frame) access.set(id, a);
  const a = acc.record;
  city.ctx.log(`[access] modes by edges of the map data: ${Object.entries(a.byMode).map(([m, v]) => `${m} ${v.edges} (${v.km} km)`).join(', ')}; closed to cars ${a.carFree.edges} edges (${a.carFree.km} km), private ${a.private.edges}; ${frame.size} edges take the final road map's access`);
  return { access, record: acc.record, barriers: acc.barriers };
}

export interface MeshExtras {
  barriers: { placements: BarrierPlacement[]; mesh: SourceMesh | null };
  record: { barriers: unknown; buildings: unknown };
  invariants: InvariantResult[];
}

/** After the road mesh: bollards and gates where the access changes, and the buildings off the road faces. */
export function runMeshExtras(city: CitySide, build: LaneBuild, osm: readonly BarrierFeature[], meshed: Meshed, cityGraph: RepairedGraph): MeshExtras {
  const invariants: InvariantResult[] = [];
  const b = placeBarriers({ strips: build.strips, joints: build.joints, junctions: build.junctions, access: build.access ?? new Map(), osm });
  const dir = path.join(city.reportDir, 'access');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'barriers.json');
  fs.writeFileSync(file, JSON.stringify({ _doc: 'Bollards and gates where the access changes (P2-042, tools/bake/mesh/barriers.ts), of the one bake. x, z block metres (world = block + offset), y the road height, dir the road direction; posts are block metres.', offset: [city.ctx.offset.x, city.ctx.offset.z], placements: b.placements }, null, 1) + '\n');
  b.record.file = path.relative(city.ctx.root, file);
  const r = b.record;
  city.ctx.log(`[access] barriers: ${r.lines} lines, ${r.posts} posts (${r.triangles} triangles): ${Object.entries(r.bySource).map(([k, v]) => `${k} ${v}`).join(', ')}; widest gap of a car-stopping line ${r.maxGapM} m; missing ${r.missing.length}; OSM barrier nodes not placed (inside a junction) ${r.osmUnplaced.length}`);
  invariants.push({ id: 'ACCESS-01.barriers', ok: r.missing.length === 0 && r.maxGapM <= 1.3, detail: r.missing.length === 0 && r.maxGapM <= 1.3 ? `${r.lines} barrier lines, every closed way that meets a road open to cars has its bollards, widest gap ${r.maxGapM} m` : `${r.missing.length} closed ways with no barrier line (${r.missing.slice(0, 3).map((x) => `${x.edge} at ${x.at}`).join(', ')}), widest gap ${r.maxGapM} m (limit 1.3)` });
  const c = runClearStep(city.ctx, meshed, cityGraph, city.reportDir);
  invariants.push(...c.invariants);
  return { barriers: { placements: b.placements, mesh: b.mesh }, record: { barriers: b.record, buildings: c.rec }, invariants };
}

export interface ContentGround {
  placed: PlaceStep | null;
  areaStep: AreaStep | null;
  landmarkZones: P2[][];
  /** Ground pieces the terrain takes besides the plain classes: landmark pads and forecourts, paved walkways. */
  pieces: LandmarkGround[];
  record: { landmarks: unknown; areas: unknown; walkways: unknown };
  invariants: InvariantResult[];
}

/** Before the ground: landmark placement, the area generator's parcels, and the walkways (the pilot stage's order). */
export async function runContentGround(city: CitySide, districts: LayoutFile, meshed: Meshed, cityGraph: RepairedGraph, model: GroundModel): Promise<ContentGround> {
  const invariants: InvariantResult[] = [];
  const cleared = runClearGroundStep(city.ctx, cityGraph) ?? [];
  const placed = await runPlaceStep(city.ctx, districts, meshed, cityGraph, (x, z) => model.at(x, z), city.input.elements, city.reportDir);
  if (placed) invariants.push(...placed.invariants);
  const landmarkZones = placed ? placed.result.placements.flatMap((p) => [p.zone?.ring, p.pad?.ring].filter((r): r is P2[] => r !== undefined && r.length >= 3)) : [];
  const areaStep = runParcelStep(city.ctx, meshed, cityGraph, landmarkZones, city.reportDir, cleared);
  const walk = walkwayGround({ walkways: cityGraph.features.walkways ?? [], roads: roadFaceRings(meshed), footprints: cityGraph.footprints.map((f) => f.ring), water: cityGraph.features.water.map((w) => w.rings), outline: cityGraph.outline });
  city.ctx.log(`[access] walkways: ${walk.record.ways} ways: ${walk.record.areaM2} m2 of paving in ${walk.record.pieces} pieces (${walk.record.holes} holes), ${walk.record.cutM2} m2 on roads, buildings and water left to them`);
  return { placed, areaStep, landmarkZones, pieces: [...(placed?.ground ?? []), ...walk.pieces], record: { landmarks: placed?.rec ?? null, areas: areaStep?.rec ?? null, walkways: walk.record }, invariants };
}

/** After the ground: the landmark massing on it. */
export function runContentMassing(city: CitySide, placed: PlaceStep | null, ground: Ground, model: GroundModel): MassingStep | null {
  return placed ? runMassingStep(city.ctx, placed, ground, new GroundHeights(ground), (x, z) => model.at(x, z)) : null;
}

export interface ContentBuild {
  infra: { meshes: SourceMesh[]; file: unknown };
  generated: { shells: Shell[]; placements: Map<string, { module: string; xforms: number[]; data: number[] }[]>; lines: number } | undefined;
  record: { infra: unknown; areas: unknown };
  invariants: InvariantResult[];
}

/**
 * Before the tiles: the infrastructure kits (flyovers, bridges, viaducts, the railway with its bridges, foot bridges,
 * tunnels) on the whole map's roads and rail, and the area generator's buildings on the built ground. `graph` is the
 * one graph (its rail holds the design's lines outside the pilot), `cityGraph` the same with the pilot outline.
 */
export async function runContentBuild(city: CitySide, stage: string, meshed: Meshed, grounded: Ground, model: GroundModel, graph: RepairedGraph, cityGraph: RepairedGraph, overhead: OverheadResult | null, content: ContentGround): Promise<ContentBuild> {
  const { root, log } = city.ctx;
  const invariants: InvariantResult[] = [];
  const finalGround = new GroundHeights(grounded);
  const probe = new RoadProbe(meshed.mesh.fs, meshed.mesh.grid);
  const blockProj = projector(city.plan.origin);
  const infra = buildInfra({
    strips: meshed.input.strips, variants: meshed.input.variants ?? [], kit: meshed.mesh.structures.kit, piers: meshed.mesh.structures.piers,
    rails: graph.features.rail, viaducts: overhead?.viaducts ?? [], footBridges: graph.features.footBridges, footHeights: overhead?.footBridges ?? [],
    ground: (x, z) => finalGround.at(x, z), groundModel: (x, z) => model.at(x, z), roadAt: (x, z, near) => probe.roadAt(x, z, near),
    blocked: (x, z, r, below) => probe.blocked(x, z, r, below), railEmbankment: RAIL_EMBANKMENT_M, underpasses: readDesignedUnderpasses(root, city.plan.def.block), rules: readInfraRules(root),
    skyline: infraSkyline(root).map((k) => {
      const w = blockProj.toWorld(k.lat, k.lon);
      return { ...k, x: w.x, z: w.z };
    }),
    tunnels: {
      kinds: meshed.input.kinds, variants: tunnelVariants(meshed.input.strips, meshed.input.joints, meshed.input.kinds),
      walls: meshed.mesh.structures.kit.walls, ceilings: meshed.mesh.structures.kit.ceilings, headwalls: meshed.mesh.structures.headwalls,
    },
    platforms: platformSources(city.input.elements, (lat, lon) => {
      const w = blockProj.toWorld(lat, lon);
      return { x: w.x, z: w.z };
    }),
    offset: city.ctx.offset, stage, block: city.plan.def.block,
  });
  const ir = infra.record;
  log(`[infra] kits: ${Object.entries(ir.variants).map(([k, v]) => `${k} ${v}`).join(', ')}; ${Math.round(ir.edgesM)} m of deck and ramp sides, ${ir.piers} road piers; ${ir.tracksKm} km of track (${ir.railBridges} rail bridges, ${ir.embankmentM} m on approach embankments, ${ir.levelCrossingSamples} level crossing samples, ${ir.blockedRoadSamples} samples of embankment over a road), ${ir.masts} overhead line masts, ${ir.platforms} platforms (${ir.platformsSkipped} left out: no rail track beside them); ${ir.metroDecks} metro decks on ${ir.metroPiers} piers (${ir.metroPiersMoved} moved off a road, ${ir.metroPiersSkipped} left out); ${ir.footBridges} foot bridges on ${ir.footColumns} columns with ${ir.stairs} stairs; ${ir.tiles} tiles, ${ir.envelopeTriangles} collider triangles`);
  if (ir.tunnels) {
    const tr = ir.tunnels;
    log(`[tunnels] ${Object.entries(tr.variants).map(([k, v]) => `${k} ${v}`).join(', ')} strips; ${tr.roofedM} m roofed, ${tr.openWallM} m of open wall; ${tr.segments} roofed segments: least headroom ${tr.minHeadroomM.toFixed(2)} m, least cover ${tr.minCoverM.toFixed(2)} m; ${tr.portals.length} mouths, ${tr.drains} drains`);
    fs.writeFileSync(path.join(city.reportDir, 'portals.json'), JSON.stringify({ _doc: 'Every tunnel mouth of the one bake (P2-032, tools/bake/infra/tunnels.ts): name, kit variant, strip, the middle of the mouth at the road (world metres), the compass bearing it faces (out to the ramp), its width, and whether a road at grade lies over it.', stage, portals: tr.portals }, null, 1));
    // a ramp the road map draws under a road before it has reached its depth (a listed clearance exception) has no room for a cover
    const exFile = path.join(root, 'harness', 'data', 'height_exceptions.json');
    const listed = fs.existsSync(exFile) ? (JSON.parse(fs.readFileSync(exFile, 'utf8')) as { exceptions: { kind: string; strips: string[] }[] }).exceptions.filter((x) => x.kind === 'clearance').flatMap((x) => x.strips) : [];
    invariants.push(tunnelInvariant(tr, (strip) => listed.some((p) => (p.endsWith('*') ? strip.startsWith(p.slice(0, -1)) : p === strip))));
  }
  invariants.push({ id: 'INFRA-01.every_structure_has_a_kit', ok: ir.withoutKit.length === 0, detail: ir.withoutKit.length === 0 ? `every flyover, bridge, viaduct, rail stretch and foot bridge is built from a variant kit (${Object.keys(ir.variants).length} variants)` : `${ir.withoutKit.length} structure strips have no variant: ${ir.withoutKit.slice(0, 5).join(', ')}` });
  let generated: ContentBuild['generated'];
  let areas: unknown = content.areaStep?.rec ?? null;
  if (content.areaStep) {
    const g = await runCityStep(city.ctx, content.areaStep, (x, z) => finalGround.at(x, z), (x, z) => model.at(x, z), meshed, cityGraph, content.landmarkZones);
    areas = g.rec;
    invariants.push(...g.invariants);
    generated = { shells: g.city.shells, placements: new Map([...g.city.placements].map(([id, t]) => [id, t.list])), lines: g.city.lines.length };
  }
  return { infra: { meshes: infra.meshes, file: infra.file }, generated, record: { infra: ir, areas }, invariants };
}
