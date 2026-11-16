// The frame bake (P2-191, harness/design/map/roads/GREY_TEST_BRIEF.md): `npm run bake -- frame`. The whole map frame
// outside the built pilot, from the final road map (harness/design/map/roads/final_network.json) in place of map
// data, through the same lane model, elevation solve, road mesh, ground and tile writer as the pilot. The files side;
// the pure parts are tools/bake/frame/.
//
// The pilot is not built again and nothing of it is written: its repaired graph gives the outline and the road ends
// at it, its elevation file the height of every such end, its tile folder the tiles. The frame's own tiles go to
// the stage's tile folder (gitignored) together with the pilot's: a tile only the pilot has is copied byte for byte,
// a tile both have is merged (tools/bake/frame/merge.ts). Steps: ground (the one ground through the layout warp),
// graph, repair (only the rules that move carriageways and slips apart, with the lane model's feedback), lanes,
// elevation (design heights as targets, pilot road ends as ties), mesh, terrain, tiles. The report is
// harness/reports/greytest/frame_bake.json; an invariant that fails stops the bake before tiles are written.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { projector } from '../../geo/projection.ts';
import type { BakeArgs } from '../cli.ts';
import { checkElevation } from '../elevation/checks.ts';
import { elevationFile, elevationHash, elevationRecord } from '../elevation/elevout.ts';
import { elevationInput } from '../elevation/input.ts';
import { RAIL_EMBANKMENT_M } from '../elevation/limits.ts';
import { overheadHeights } from '../elevation/overhead.ts';
import { solveBlockElevation } from '../elevation/solve.ts';
import { readStructures } from '../elevation/structures.ts';
import { holdPilotGround, warpedGround } from '../frame/ground.ts';
import { checkJoins, pilotAnchors, stationTargets } from '../frame/heights.ts';
import type { PilotLaneData } from '../frame/heights.ts';
import { mergeTiles, renameFrameLanes } from '../frame/merge.ts';
import { buildFrameGraph } from '../frame/network.ts';
import type { CentreLine, FinalNetwork, FrameGraph } from '../frame/network.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import type { P2 } from '../geom.ts';
import type { EdgeAccess } from '../graph/access.ts';
import type { BlockGraph, GraphEdge } from '../graph/build.ts';
import { hashText } from '../graph/checks.ts';
import { ONE_GROUND, oneGround, oneGroundReach } from '../heights.ts';
import type { GroundModel } from '../heights.ts';
import type { GeoBox } from '../layout/outline.ts';
import { blockFrame } from '../layout/placement.ts';
import type { LayoutFile } from '../layout/placement.ts';
import { stagePlan } from '../layout/stages.ts';
import type { DistrictsWithStages, StageDef, StagePlan } from '../layout/stages.ts';
import { buildRuleEnv } from '../repair/env.ts';
import type { RepairedGraph } from '../repair/engine.ts';
import { repairWithLanes } from '../repair/feedback.ts';
import { gateItems } from '../report/gateitems.ts';
import { explainGates, gateInvariant, gateLog } from '../report/gates.ts';
import type { GateFile, GateReport } from '../report/gates.ts';
import { BakeStop } from '../report/health.ts';
import type { InvariantResult } from '../report/health.ts';
import { laneGraph, laneModelFile, laneModelHash, lanesLayer } from '../roads/laneout.ts';
import { checkLaneModel } from '../roads/lanechecks.ts';
import { buildLaneModel, giveWaySolved } from '../roads/network.ts';
import type { LaneBuild, LaneModelInput } from '../roads/network.ts';
import { CATALOGUE } from '../rules/catalogue.ts';
import type { LandmarkGround } from '../terrain/collect.ts';
import { decodeContent, encodeT1, tileBadVertices } from '../tile/codec.ts';
import { lanePieces } from '../tile/lanes.ts';
import { TILE_MARGIN_M, bakeTiles, bytesHash } from '../tile/write.ts';
import type { TileRecord } from '../tile/write.ts';
import type { TileIndex } from '../tile/tilesout.ts';
import { writeElevation } from './elevationio.ts';
import { bakeFrameEdges } from './frameedges.ts';
import { padGeoBox, readGlo30File, readStageGround } from './ground.ts';
import { writeLanes } from './lanesio.ts';
import { runMeshStep, runTerrainStep } from './meshstage.ts';
import { loadSources } from './pinfile.ts';

/** A stage of harness/data/districts.json that bakes the final road map round another stage's bake. */
export interface FrameStageDef extends StageDef {
  /** The final road map, repo-relative. */
  network: string;
  /** The stage whose bake stays as it is inside its outline (the pilot). */
  joins: string;
  /** Folder of the design files beside the network (warp.json, edge.json, main_network.json), repo-relative. */
  design: string;
  /** Where the bake hash of the written tile set goes, repo-relative. */
  tilesHash: string;
}

export const isFrameStage = (def: StageDef | undefined): def is FrameStageDef => def !== undefined && typeof (def as Partial<FrameStageDef>).network === 'string';

export interface FrameBakeOptions {
  root: string;
  log: (line: string) => void;
  /** Where frame_bake.json goes (default harness/reports/greytest under root). */
  reportDir?: string;
}

/** The lane rules that move a centre line off another road: the frame graph is the design's, nothing else is repaired. */
const FRAME_RULES = /^R-LANE-(03|05|06|FIT-01|FIT-02)$/;
/** The ground reaches this far past the map edge (m): the exits and the closed arms stand on ground. */
const EDGE_MARGIN_M = 150;
/** The frame ground and the pilot ground may differ by this much where they meet (m). */
const SEAM_TOL_M = 0.02;

const clock = (globalThis as unknown as { performance: { now(): number } }).performance;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const sha = (file: string): string => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A ring grown outward by `d` metres: every vertex moves along the mean of its two edge normals (the map edge is a smooth ring). */
export function growRing(ring: readonly P2[], d: number): P2[] {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    area += a.x * b.z - b.x * a.z;
  }
  const sign = area > 0 ? 1 : -1;
  return ring.map((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length] as P2;
    const b = ring[(i + 1) % ring.length] as P2;
    const n1 = norm(p.z - a.z, -(p.x - a.x));
    const n2 = norm(b.z - p.z, -(b.x - p.x));
    const m = norm(n1.x + n2.x, n1.z + n2.z);
    // a sharp corner would shoot out: the move is capped at twice the margin
    const k = Math.min(2, 1 / Math.max(0.5, m.x * n1.x + m.z * n1.z));
    return { x: Math.round((p.x + sign * m.x * d * k) * 1000) / 1000, z: Math.round((p.z + sign * m.z * d * k) * 1000) / 1000 };
  });
}
/** A stage box in block metres: its geo box's four corners projected round the block origin (main.ts boxMetres). */
function planBox(plan: StagePlan): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const proj = projector(plan.origin);
  const b = plan.box;
  const pts = [proj.toWorld(b.north, b.west), proj.toWorld(b.north, b.east), proj.toWorld(b.south, b.west), proj.toWorld(b.south, b.east)];
  return { minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) };
}

const norm = (x: number, z: number): P2 => {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
};

/** The gate entries of the frame: harness/data/gate_explanations.json `frame`. */
export function readFrameGateFile(root: string): GateFile {
  const f = path.join(root, 'harness', 'data', 'gate_explanations.json');
  if (!fs.existsSync(f)) return { explanations: [], findings: [] };
  const j = readJson<{ frame?: Partial<GateFile> }>(f).frame ?? {};
  return { explanations: j.explanations ?? [], findings: j.findings ?? [] };
}

/** Who may use every edge of the repaired frame graph: the access of the design piece its first way is. */
export function frameAccess(edges: readonly GraphEdge[], fg: FrameGraph): Map<string, EdgeAccess> {
  const byWay = new Map<string, EdgeAccess>();
  for (const e of fg.graph.edges) {
    const a = fg.access.get(e.id);
    if (a) for (const p of e.pieces) byWay.set(p.way, a);
  }
  const out = new Map<string, EdgeAccess>();
  for (const e of edges) {
    const a = fg.access.get(e.id) ?? e.pieces.map((p) => byWay.get(p.way)).find((x) => x !== undefined);
    if (a) out.set(e.id, a);
  }
  return out;
}

export interface FrameReport {
  _doc: string;
  stage: string;
  network: { file: string; draft: string; pilotBake: string };
  steps: string[];
  ok: boolean;
  invariants: InvariantResult[];
  [key: string]: unknown;
}

/** Runs the frame bake. Throws BakeStop after writing the report when an invariant fails. */
export async function bakeFrame(args: BakeArgs, opts: FrameBakeOptions, districts: DistrictsWithStages & LayoutFile, def: FrameStageDef): Promise<FrameReport> {
  const { root, log } = opts;
  if (args.tiles) throw new Error(`stage ${args.target}: the frame has no partial bake (--tiles)`);
  const t0 = clock.now();
  const reportDir = opts.reportDir ?? path.join(root, 'harness', 'reports', 'greytest');
  const reportFile = path.join(reportDir, 'frame_bake.json');
  const network = readJson<FinalNetwork & { draft: string }>(path.join(root, def.network));
  const report: FrameReport = {
    _doc: 'The frame bake (P2-191, tools/bake/sources/framestage.ts): the final road map outside the pilot baked into one drivable world. pieces: what went in and what was built, by status and source, with every piece that was not built and why. joins: every pilot road end a frame road starts on, with the distance in plan and in height (limits 0.05 m and 0.15 m). pilot: the proof that the pilot bake was not touched. gates: the gate counts with their items, each 0 or explained by harness/data/gate_explanations.json `frame`. Positions are block metres round India Gate (x east, z south; world = block + offset) unless a field says world.',
    stage: args.target, network: { file: def.network, draft: network.draft, pilotBake: network.pilotBake }, steps: [], ok: false, invariants: [],
  };
  const stepMs: Record<string, number> = {};
  const finish = (): void => {
    fs.mkdirSync(reportDir, { recursive: true });
    report.ok = report.invariants.every((r) => r.ok);
    fs.writeFileSync(path.join(reportDir, 'frame_timing.json'), JSON.stringify({ stage: args.target, totalMs: Math.round(clock.now() - t0), steps: stepMs }, null, 1) + '\n');
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 1) + '\n');
  };
  const check = (results: readonly InvariantResult[]): void => {
    for (const r of results) log(`[invariant] ${r.ok ? 'ok  ' : 'FAIL'} ${r.id}: ${r.detail}`);
    report.invariants.push(...results);
    const failed = results.filter((r) => !r.ok);
    if (failed.length) {
      finish();
      throw new BakeStop(failed);
    }
  };
  /** A check that is recorded and listed, and does not stop the bake (the grey test's later tasks own it). */
  const findings: { id: string; detail: string; owner: string }[] = [];
  report['findings'] = findings;
  const note = (id: string, ok: boolean, detail: string, owner: string): void => {
    log(`[check] ${ok ? 'ok  ' : 'open'} ${id}: ${detail}`);
    if (!ok) findings.push({ id, detail, owner });
  };

  // the pilot side: its graph (outline, road ends), its heights, its tiles
  const pilotDef = districts.stages?.[def.joins] as StageDef | undefined;
  if (!pilotDef || typeof pilotDef !== 'object') throw new Error(`stage ${args.target}: "joins" names no stage (${def.joins})`);
  const pilotDir = path.join(root, pilotDef.dataDir);
  const pilotTiles = path.join(root, pilotDef.tiles ?? path.join('game', 'world', 'tiles'));
  const pilotFiles = ['graph_repaired.json', 'lanes.json', 'lane_graph.json', 'elevation.json'].map((f) => path.join(pilotDir, f));
  const missing = [...pilotFiles, path.join(pilotTiles, 'index.json')].filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error(`stage ${args.target}: the ${def.joins} bake is not here (${missing.map((f) => path.relative(root, f)).join(', ')}): run \`npm run bake -- ${def.joins}\` first`);
  const pilotShaBefore = Object.fromEntries(pilotFiles.map((f) => [path.basename(f), sha(f)]));
  const pilotGraph = readJson<RepairedGraph>(pilotFiles[0] as string);
  const pilotIndex = readJson<TileIndex>(path.join(pilotTiles, 'index.json'));
  // where the pilot's roads really end at its outline (strip ends, junction boxes), with their solved heights
  const anchors = pilotAnchors(readPilotLaneData(pilotDir, pilotGraph), pilotGraph.nodes.filter((n) => n.kind === 'map_edge').map((n) => n.id));
  check([{ id: 'FRAME-01.pilot_bake', ok: pilotIndex.bakeHash === network.pilotBake, detail: pilotIndex.bakeHash === network.pilotBake ? `the ${def.joins} tiles are bake ${pilotIndex.bakeHash}, the bake the final road map was checked against` : `the ${def.joins} tiles are bake ${pilotIndex.bakeHash}; the final road map was checked against ${network.pilotBake}` }]);
  // the pilot's stage files must be one bake's: a repaired graph left by another run (a `--stage repair` bake with other
  // overrides, as the test kit made until P2-191) moves frame joins and the final road map's stitch reads it too
  {
    const edgeIds = new Set(pilotGraph.edges.map((e) => e.id));
    const laneModel = readJson<{ strips: { edge: string }[] }>(pilotFiles[1] as string);
    const strange = [...new Set(laneModel.strips.map((st) => st.edge).filter((id) => !id.startsWith('node/') && !edgeIds.has(id)))];
    check([{ id: 'FRAME-01.pilot_files_agree', ok: strange.length === 0, detail: strange.length === 0 ? `every road of the ${def.joins} lane model is an edge of its repaired graph (${laneModel.strips.length} strips, ${edgeIds.size} edges)` : `${strange.length} roads of the ${def.joins} lane model are not in its graph_repaired.json (${strange.slice(0, 4).join(', ')}): the file is not the whole bake's; run \`npm run bake -- ${def.joins}\` or put the whole bake's file back` }]);
  }
  const offset = blockFrame(districts, def.block).offset;
  const origin = (districts.blocks.find((b) => b.id === def.block) as { frameOrigin: { lat: number; lon: number } }).frameOrigin;
  const proj = projector(origin);
  const design = (f: string): string => path.join(root, def.design, f);
  const edge = readJson<{ polygon: [number, number][] }>(design('edge.json'));
  const mapEdge = edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 }));
  const outline = growRing(mapEdge, EDGE_MARGIN_M);
  const box = { minX: Math.min(...outline.map((p) => p.x)), maxX: Math.max(...outline.map((p) => p.x)), minZ: Math.min(...outline.map((p) => p.z)), maxZ: Math.max(...outline.map((p) => p.z)) };
  const coords = [...outline, outline[0] as P2].map((p) => {
    const g = proj.toGeo(p.x, p.z);
    return [g.lon, g.lat] as [number, number];
  });
  const geoBox: GeoBox = { south: Math.min(...coords.map((c) => c[1])), north: Math.max(...coords.map((c) => c[1])), west: Math.min(...coords.map((c) => c[0])), east: Math.max(...coords.map((c) => c[0])) };
  // the stage plan the shared steps read: the outline is the map edge in game space (block metres), written as the
  // block projection's degrees; it names no real place outside the pilot
  const plan: StagePlan = { id: args.target, def, origin, outline: { id: args.target, name: def.name, coords, properties: {} }, areaKm2: 0, box: geoBox, sources: [] };
  const ctx = { root, plan, offset, benchDir: path.join(def.dataDir, 'bench'), quick: false, log, sites: false };

  let ground: GroundModel | null = null;
  let fg: FrameGraph | null = null;
  let repaired: RepairedGraph | null = null;
  let build: LaneBuild | null = null;
  let lanesHash = '';
  let laneInput: LaneModelInput | null = null;
  let elevated: { junctionHeights: ArrayLike<number>; kinds: readonly ArrayLike<number>[] } | null = null;
  let meshed: Awaited<ReturnType<typeof runMeshStep>> | null = null;
  let grounded: Awaited<ReturnType<typeof runTerrainStep>>['ground'] | null = null;
  let laneChecks: ReturnType<typeof checkLaneModel> | null = null;
  let tStep = clock.now();
  const steps = args.steps.filter((s) => s !== 'sources');
  for (const step of steps) {
    if (report.steps.length) stepMs[report.steps[report.steps.length - 1] as string] = Math.round(clock.now() - tStep);
    tStep = clock.now();
    log(`[frame] step ${step}`);
    report.steps.push(step);
    if (step === 'ground') {
      // the one ground on the real frame box, then carried through the layout warp into game space
      const warpFile = readJson<WarpFile & { frame: { x0: number; y0: number; x1: number; y1: number } }>(design('warp.json'));
      const f = warpFile.frame;
      const realBox = { minX: f.x0 * 1000, maxX: f.x1 * 1000, minZ: -f.y1 * 1000, maxZ: -f.y0 * 1000 };
      const corners = [proj.toGeo(realBox.minX, realBox.minZ), proj.toGeo(realBox.maxX, realBox.minZ), proj.toGeo(realBox.minX, realBox.maxZ), proj.toGeo(realBox.maxX, realBox.maxZ)];
      const realGeo: GeoBox = { south: Math.min(...corners.map((c) => c.lat)), north: Math.max(...corners.map((c) => c.lat)), west: Math.min(...corners.map((c) => c.lon)), east: Math.max(...corners.map((c) => c.lon)) };
      const pins = loadSources(path.join(root, 'data', 'SOURCES.json'));
      const pin = pins.files['glo30'];
      if (!pin) throw new Error('the GLO-30 tile is not pinned in data/SOURCES.json (glo30)');
      const grid = await readGlo30File(path.resolve(root, pin.file), padGeoBox(realGeo, oneGroundReach()));
      if (!grid) throw new Error(`the GLO-30 tile is not there: ${pin.file}`);
      const real = oneGround(grid, proj, realBox, ONE_GROUND, offset);
      const warped = warpedGround(real, loadWarp(warpFile), { minX: box.minX - 400, maxX: box.maxX + 400, minZ: box.minZ - 400, maxZ: box.maxZ + 400 }, offset);
      // the pilot's own ground, exactly as its bake made it (its stage plan, its box, the same reader)
      const pilotPlan = stagePlan(districts, def.joins, fs.readFileSync(path.join(root, 'harness', 'data', pilotDef.outline), 'utf8'));
      const pilotGround = await readStageGround(root, path.join(root, 'data', 'SOURCES.json'), pilotPlan, planBox(pilotPlan), offset);
      const g = holdPilotGround(warped, pilotGround, pilotGraph.outline);
      ground = g;
      let seam = 0;
      let seamAt: P2 | null = null;
      let samples = 0;
      {
        const ring = pilotGraph.outline;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i] as P2;
          const b = ring[(i + 1) % ring.length] as P2;
          const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 10));
          for (let k = 0; k < n; k++) {
            const x = a.x + ((b.x - a.x) * k) / n;
            const z = a.z + ((b.z - a.z) * k) / n;
            const d = Math.abs(g.at(x, z) - pilotGround.at(x, z));
            samples++;
            if (d > seam) {
              seam = d;
              seamAt = { x: r2(x), z: r2(z) };
            }
          }
        }
      }
      report['ground'] = { method: g.method, cols: g.cols, rows: g.rows, cell: g.cell, minM: r2(g.stats.min), maxM: r2(g.stats.max), meanM: r2(g.stats.mean), cellsOutsideTheWarp: warped.outsideWarp, cellsOnThePilotGround: g.held, realGrid: { cols: real.cols, rows: real.rows, dropped: real.stats.dropped, holes: real.stats.holes }, seamWithThePilot: { samples, maxM: Math.round(seam * 1000) / 1000, at: seamAt, limitM: SEAM_TOL_M } };
      log(`[ground] ${g.cols} x ${g.rows} cells of ${g.cell} m in game space, ${r2(g.stats.min)} to ${r2(g.stats.max)} m, ${warped.outsideWarp} cells outside the warp, ${g.held} on the pilot's own ground; the real grid ${real.cols} x ${real.rows} (${real.stats.dropped} cells left out, ${real.stats.holes} holes); against the pilot ground along the pilot outline: at most ${Math.round(seam * 1000) / 1000} m (${samples} points)`);
      check([{ id: 'FRAME-02.ground_seam', ok: seam <= SEAM_TOL_M, detail: `the frame ground and the pilot ground differ by at most ${Math.round(seam * 1000) / 1000} m along the pilot outline (${samples} points, limit ${SEAM_TOL_M} m)` }]);
    } else if (step === 'graph') {
      const main = readJson<{ centreLines: CentreLine[] }>(design('main_network.json'));
      const g = buildFrameGraph({ network, pilot: { ...pilotGraph, anchors }, centreLines: main.centreLines, outline, origin, block: def.block, stage: args.target });
      fg = g;
      const dir = path.join(root, def.dataDir);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'graph.json'), JSON.stringify(g.graph));
      const c = g.counts;
      report['pieces'] = {
        in: { total: c.piecesIn, byStatus: c.inByStatus, bySource: c.inBySrc },
        built: { total: c.built, byStatus: c.builtByStatus, bySource: c.builtBySrc, edges: c.edges, nodes: c.nodes, km: c.km, nodesMergedIntoChains: c.mergedNodes, carriagewayPairs: c.pairs, pairsFromCentreLines: c.pairsFromCentreLines, roofedStretchesOfUnderpasses: c.coveredStretches },
        notBuilt: { total: g.dropped.length, list: g.dropped },
        cutAtThePilotOutline: g.cutEnds,
        backdropLeftForTheNextTask: network.pieces.filter((p) => p.status === 'backdrop' && p.src !== 'baked pilot').length,
      };
      log(`[graph] ${c.piecesIn} pieces of the final road map to build (${Object.entries(c.inByStatus).map(([k, v]) => `${k} ${v}`).join(', ')}): ${c.built} built in ${c.edges} edges (${c.km} km, ${c.mergedNodes} nodes merged into chains), ${g.dropped.length} not built, ${g.cutEnds.length} cut at the pilot outline; ${g.joins.length} joins with the pilot; ${c.pairs} carriageway pairs (${c.pairsFromCentreLines} from the centre lines); ${c.coveredStretches} roofed stretches of underpasses`);
      for (const d of g.dropped) log(`[graph]   not built: ${d.id} (${d.src}, ${d.status}, ${d.km} km): ${d.reason}`);
      check([{ id: 'FRAME-03.every_piece', ok: c.built + g.dropped.length === c.piecesIn, detail: `${c.built} built and ${g.dropped.length} listed with a reason, of ${c.piecesIn} pieces with status open, drive, set or closed outside the baked pilot` }]);
    } else if (step === 'repair') {
      if (!fg) throw new Error('the repair step needs the graph step before it');
      const rules = CATALOGUE.filter((r) => FRAME_RULES.test(r.id));
      const env = buildRuleEnv({ proj, offset, focus: [], ground: null, heightSource: null, heroSpecs: [], heroList: [], places: [], elements: [], graph: fg.graph, mapEdge: 'stage', roadWidths: [] });
      // a frame road that goes on from a pilot road starts on its end: that end is never shortened
      const fixedEnds = new Set(fg.joins.map((j) => j.node));
      const input = (g: Pick<BlockGraph, 'nodes' | 'edges'> & { marks?: RepairedGraph['marks'] }): LaneModelInput => ({ nodes: g.nodes, edges: g.edges, marks: g.marks ?? {}, wayLanes: new Map(), points: [], fixedEnds });
      const fb = repairWithLanes(fg.graph, env, { rules, overrides: { entries: [], project: (lat, lon) => proj.toWorld(lat, lon) } }, input);
      repaired = fb.res.graph;
      build = fb.build;
      laneInput = input(repaired);
      const s = fb.res.summary;
      // a join must stay on the pilot's road end, whatever moved
      let moved = 0;
      for (const j of fg.joins) {
        const n = repaired.nodes.find((x) => x.id === j.node);
        const e = repaired.edges.find((x) => x.a === j.node || x.b === j.node);
        const p = e ? (e.a === j.node ? e.pts[0] : e.pts[e.pts.length - 1]) : undefined;
        moved = Math.max(moved, n ? Math.hypot(n.x - j.x, n.z - j.z) : Infinity, p ? Math.hypot(p.x - j.x, p.z - j.z) : Infinity);
      }
      fs.writeFileSync(path.join(root, def.dataDir, 'graph_repaired.json'), JSON.stringify(repaired));
      report['repair'] = { rules: rules.map((r) => r.id), issues: s.total, repaired: s.auto, queued: s.queued, passes: s.passes, byRule: s.byRule.filter((r) => r.issues).map((r) => ({ rule: r.rule, issues: r.issues, repaired: r.auto, queued: r.queued })), laneFeedback: fb.rounds, joinsMovedM: moved };
      log(`[repair] ${rules.map((r) => r.id).join(', ')}: ${s.total} issues, ${s.auto} repaired, ${s.queued} queued in ${s.passes} passes; lane feedback ${fb.rounds.map((r, i) => `round ${i} ${r.overlapM2} m2 in ${r.pairs} pairs`).join(', ')}`);
      check([{ id: 'FRAME-04.joins_stay', ok: moved < 1e-6, detail: `no join moved off its pilot road end in the repair (largest move ${moved} m)` }]);
    } else if (step === 'lanes') {
      if (!fg || !repaired || !build || !laneInput) throw new Error('the lanes step needs the repair step before it');
      build.access = frameAccess(repaired.edges, fg);
      const model = laneModelFile(build, def.block, args.target);
      lanesHash = laneModelHash(model);
      const again = laneModelHash(laneModelFile(Object.assign(buildLaneModel(laneInput), { access: build.access }), def.block, args.target));
      const c = checkLaneModel(build, []);
      laneChecks = c;
      const files = writeLanes(root, plan, reportDir, model, laneGraph(build, def.block, offset), lanesLayer(build, def.block, offset, origin));
      const ends: Record<string, number> = {};
      for (const e of build.ends) ends[e.kind] = (ends[e.kind] ?? 0) + 1;
      report['lanes'] = {
        hash: lanesHash, files, strips: build.strips.length, junctions: build.junctions.length, rounds: build.rounds, ends,
        continuityBreaks: c.continuity.breaks, tapers: { count: c.tapers.tapers, outOfLimits: c.tapers.violations, unexplained: c.tapers.unexplained }, widthSteps: c.widthSteps.steps,
        zones: { count: c.zones.zones, withoutGoreOrNose: c.zones.withoutGoreOrNose, offCentreLine: c.zones.endsOffCentreLine }, wrongSide: c.trafficSide.wrongSide, tooNarrow: c.widths.tooNarrow, planOverlap: c.overlap ? { areaM2: c.overlap.areaM2, pairs: c.overlap.pairs } : null,
      };
      log(`[lanes] ${build.strips.length} strips, ${build.junctions.length} junctions in ${build.rounds} rounds; ends ${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(', ')}; continuity breaks ${c.continuity.breaks}, tapers out of limits ${c.tapers.violations} (${c.tapers.unexplained} not explained by the model), width steps ${c.widthSteps.steps}, strips on each other ${c.overlap?.areaM2 ?? 0} m2 in ${c.overlap?.pairs ?? 0} pairs; hash ${lanesHash}`);
      check([
        { id: 'FRAME-05.lanes_same_twice', ok: lanesHash === again, detail: lanesHash === again ? `the same lane model hash twice (${lanesHash})` : `two builds of one input differ: ${lanesHash} and ${again}` },
        { id: 'FRAME-06.left_hand', ok: c.trafficSide.wrongSide === 0, detail: `${c.trafficSide.wrongSide} two-way strips on the wrong side (Delhi keeps left)` },
      ]);
      note('lanes.zones', c.zones.withoutGoreOrNose + c.zones.endsOffCentreLine === 0, `${c.zones.withoutGoreOrNose} split zones without a gore or nose, ${c.zones.endsOffCentreLine} off a branch centre line`, 'grey test checks');
      note('lanes.widths', c.widths.tooNarrow === 0, `${c.widths.tooNarrow} lanes under their width limit`, 'grey test checks');
    } else if (step === 'elevation') {
      if (!fg || !repaired || !build || !ground) throw new Error('the elevation step needs the ground and the lanes step before it');
      const g = ground;
      const input = elevationInput(build, repaired, (x, z) => g.at(x, z));
      input.targets = stationTargets(build, fg.targets);
      const tieHeights = new Map<string, number>();
      const joinAt = new Map(fg.joins.map((j) => [j.node, j]));
      let noHeight = 0;
      for (const e of build.ends) {
        if (e.kind !== 'map_edge') continue;
        const j = joinAt.get(e.node);
        const h = j ? anchors.get(j.pilotNode)?.h ?? null : null;
        if (h === null) noHeight++;
        else tieHeights.set(`${e.strip}:${e.end}`, h);
      }
      input.tieHeights = tieHeights;
      const first = solveBlockElevation(input);
      const before = build.strips.map((s) => s.st.map((st) => st.h));
      const res = solveBlockElevation(input);
      let twoRuns = 0;
      build.strips.forEach((s, si) => s.st.forEach((st, i) => (twoRuns = Math.max(twoRuns, Math.abs(st.h - ((before[si] as number[])[i] as number))))));
      const c = checkElevation(build.strips, build.joints, input.junctions, res);
      const st = readStructures({ strips: build.strips, joints: build.joints, junctions: input.junctions, junctionHeights: res.junctionHeights, tunnels: res.tunnels, crossings: res.crossings, pairSamples: res.pairSamples, water: [], ties: input.ties ?? [], ground: input.ground });
      const over = overheadHeights({ strips: build.strips, junctions: input.junctions.map((j, ji) => ({ ...j, id: (build!.junctions[ji] as { id: string }).id })), junctionHeights: res.junctionHeights, rails: [], metro: [], footBridges: [], water: [], ground: input.ground, railEmbankment: RAIL_EMBANKMENT_M });
      const solvedTrims = giveWaySolved(build, st.kinds);
      if (solvedTrims.stations > 0) {
        const model = laneModelFile(build, def.block, args.target);
        lanesHash = laneModelHash(model);
        writeLanes(root, plan, reportDir, model, laneGraph(build, def.block, offset), lanesLayer(build, def.block, offset, origin));
      }
      const file = elevationFile(build.strips, build.junctions.map((j) => j.id), res, st, [], def.block, args.target, lanesHash, over);
      const hash = elevationHash(file);
      const heights = writeElevation(root, plan, file);
      const rec = elevationRecord(build.strips, res, c, st, offset, hash, twoRuns, { heights, pictures: [] }, over);
      elevated = { junctionHeights: res.junctionHeights, kinds: st.kinds };
      const joins = checkJoins(build, fg.joins, anchors);
      const bad = joins.filter((j) => !j.ok);
      const worstPlan = Math.max(0, ...joins.map((j) => (Number.isFinite(j.planM) ? j.planM : 0)));
      const worstH = Math.max(0, ...joins.map((j) => j.heightM ?? 0));
      const byAnchor: Record<string, number> = {};
      for (const j of joins) byAnchor[j.anchor] = (byAnchor[j.anchor] ?? 0) + 1;
      report['joins'] = { byAnchor, count: joins.length, ok: joins.length - bad.length, limits: { planM: 0.05, heightM: 0.15 }, worstPlanM: worstPlan, worstHeightM: worstH, list: joins };
      const s = first.report;
      // the design heights against what the solve gave: the tallest and deepest station of every structure target
      const targetStats = { stations: 0, meanOffM: 0, worstOffM: 0 };
      build.strips.forEach((sp, si) => sp.st.forEach((x, i) => {
        const t = input.targets?.[si]?.[i];
        if (t === undefined || !Number.isFinite(t)) return;
        const off = Math.abs(x.h - x.g - t);
        targetStats.stations++;
        targetStats.meanOffM += off;
        targetStats.worstOffM = Math.max(targetStats.worstOffM, off);
      }));
      targetStats.meanOffM = r2(targetStats.meanOffM / Math.max(1, targetStats.stations));
      targetStats.worstOffM = r2(targetStats.worstOffM);
      report['elevation'] = {
        hash, heights, solve: { rounds: s.rounds, converged: s.converged, unknowns: s.unknowns, ms: first.report.ms['total'] ?? 0, givenUp: res.unmet.length, twoRunsDifferM: twoRuns },
        designTargets: targetStats, structures: rec.structureCounts, structureM: rec.structureM, openEnds: rec.openEnds,
        steps: c.steps, grade: { violations: c.grade.violations, steepestPct: c.grade.steepestPct, steepest: c.grade.steepest }, curves: { violations: c.curves.violations }, clearance: c.clearance, ties: c.ties,
        solvedTrims, joinsWithoutAPilotHeight: noHeight,
      };
      log(`[elevation] solved in ${s.rounds} rounds (${s.converged ? 'converged' : 'NOT converged'}, ${s.unknowns} unknowns, ${first.report.ms['total'] ?? 0} ms), ${res.unmet.length} limits given up; ${targetStats.stations} stations with a design height: mean ${targetStats.meanOffM} m off it, worst ${targetStats.worstOffM} m; structures ${Object.entries(rec.structureCounts).map(([k, n]) => `${n} ${k}`).join(', ')}; grades over the class limit ${c.grade.violations} (steepest ${c.grade.steepestPct} percent), curves ${c.curves.violations}, clearances short ${c.clearance.violations}; largest step at a joint ${c.steps.maxMismatchM} m; two runs differ by ${twoRuns} m`);
      log(`[joins] ${joins.length} pilot road ends a frame road starts on: ${joins.length - bad.length} within 0.05 m in plan and 0.15 m in height (worst ${worstPlan} m in plan, ${worstH} m in height)`);
      for (const j of joins) log(`[joins]   ${j.pilotEdge} at ${j.pilotNode} to ${j.edge}: plan ${j.planM} m, height ${j.heightM ?? 'no pilot height'} m${j.ok ? '' : '  NOT MET'}`);
      check([
        { id: 'FRAME-07.joins', ok: bad.length === 0, detail: bad.length === 0 ? `each of the ${joins.length} pilot joins meets its frame road within 0.05 m in plan and 0.15 m in height (worst ${worstPlan} m and ${worstH} m)` : `${bad.length} of ${joins.length} joins are off: ${bad.slice(0, 4).map((j) => `${j.pilotNode} plan ${j.planM} m height ${j.heightM} m`).join('; ')}` },
        { id: 'FRAME-08.no_steps', ok: c.steps.maxMismatchM < 0.01, detail: `largest height mismatch where strips meet: ${c.steps.maxMismatchM} m (${c.steps.joints} joints)` },
        { id: 'FRAME-09.elevation_same_twice', ok: twoRuns <= 1e-6, detail: `two solves of the same lane model differ by at most ${twoRuns} m` },
      ]);
      note('elevation.solved', s.converged && res.unmet.length === 0, `the solve ${s.converged ? 'converged' : 'did not converge'} in ${s.rounds} rounds, ${res.unmet.length} limits given up${res.unmet.length ? `: ${res.unmet.slice(0, 6).map((u) => `${u.kind} ${r2(u.short)} m short on ${(build!.strips[u.strip] as { id: string }).id}`).join(', ')}` : ''}`, 'grey test checks (slope, clear height)');
      note('elevation.grades_and_curves', c.grade.violations + c.curves.violations === 0, `${c.grade.violations} grades over the class limit (steepest ${c.grade.steepestPct} percent on ${c.grade.steepest?.strip ?? 'none'}), ${c.curves.violations} vertical curves under the class limit`, 'grey test checks (slope)');
      note('elevation.clearances', c.clearance.violations === 0, `${c.clearance.violations} clearances short (least headroom over a road ${c.clearance.minRoadM} m)`, 'grey test checks (clear height)');
    } else if (step === 'mesh') {
      if (!build || !elevated) throw new Error('the mesh step needs the lanes and the elevation step before it');
      const m = await runMeshStep(ctx, build, elevated);
      meshed = m;
      report['mesh'] = { hash: m.rec.hash, counts: m.rec.counts, gates: m.rec.gates, overlap: m.checks.overlap, watertight: m.checks.watertight, ends: { stripEnds: m.checks.ends.stripEnds, joined: m.checks.ends.joined, explained: m.checks.ends.explained, unjoined: m.checks.ends.unjoined, floating: m.checks.ends.floating }, walls: { _doc: 'Walls clear of other roads (tools/bake/mesh/wallclear.ts): wall segments of the frame mesh (cut and tunnel side walls, deck and fill edges) that stand in, or hang within 2 m over, the face of another road; a gate, must be 0. capped: wall segments the rule stopped at a road surface or left out.', conflicts: m.checks.walls.conflicts, tested: m.checks.walls.tested, capped: m.mesh.structures.wallsCapped, list: m.checks.walls.list }, paths: { _doc: 'Connecting lane paths of the junctions against the road faces (tools/bake/mesh/checks.ts): the length that lies on no road face, and the junctions with the most. A junction where roads of two levels meet (ROAD_RULES.md 21.23) shows here when its surface does not carry its paths.', ...m.checks.paths } };
      const hard = new Set(['MESH-05.same_twice', 'MESH-06.walls_clear', 'MESH-07.stacked_roads']);
      const st = m.checks.stacked;
      const pieceName = (k: number): string => (build!.strips[k] as { id: string } | undefined)?.id ?? `junction ${(build!.junctions[k - build!.strips.length] as { id: string } | undefined)?.id ?? k}`;
      (report['mesh'] as Record<string, unknown>)['stacked'] = { _doc: 'Road faces of two pieces stacked 0.5 to 4 m over each other at one point (tools/bake/mesh/wallclear.ts checkStackedRoads): the upper one hangs in a car on the lower. A gate, must be 0 (MESH-07.stacked_roads; ROAD_RULES.md 21.24): a pair is a fault of the road map, mended in its repair table. World metres.', pairs: st.pairs, list: st.list.map((p) => ({ a: pieceName(p.a), b: pieceName(p.b), x: Math.round((p.x + offset.x) * 10) / 10, z: Math.round((p.z + offset.z) * 10) / 10, lowY: p.lowY, highY: p.highY })) };
      check(m.invariants.filter((r) => hard.has(r.id)).map((r) => ({ ...r, id: `FRAME-10.${r.id}` })));
      for (const r of m.invariants.filter((x) => !hard.has(x.id))) note(r.id, r.ok, r.detail, 'grey test checks');
    } else if (step === 'terrain') {
      if (!meshed || !repaired || !ground) throw new Error('the terrain step needs the ground, the repair and the mesh step before it');
      // the pilot's ground is the pilot's: the frame ground is cut along the pilot outline and its inside is not written
      const hole: LandmarkGround = { landmark: PILOT_HOLE, cls: 'forecourt', ring: pilotGraph.outline, material: PILOT_HOLE };
      const t = await runTerrainStep(ctx, meshed, repaired, ground, [hole]);
      grounded = t.ground;
      report['terrain'] = { hash: t.rec.hash, counts: t.rec.counts, gates: t.rec.gates, buildMs: t.rec.buildMs };
      const hard = new Set(['TERR-06.same_twice_in_time']);
      for (const r of t.invariants) {
        if (hard.has(r.id)) check([{ ...r, id: `FRAME-11.${r.id}`, ok: !/differ/.test(r.detail) || r.ok }]);
        else note(r.id, r.ok, r.detail, 'grey test checks');
      }
    } else if (step === 'tiles') {
      if (!fg || !build || !meshed || !grounded || !repaired || !laneChecks) throw new Error('the tiles step needs the lanes, mesh and terrain steps before it');
      // the gate counts: a pilot join is a road that goes on, not an open port
      const items = gateItems(repaired, build, laneChecks, meshed.checks);
      const gateReport: GateReport = explainGates(items, readFrameGateFile(root));
      report['gates'] = gateReport;
      for (const l of gateLog(gateReport)) log(`[gates] ${l}`);
      check([gateInvariant(gateReport)].map((r) => ({ ...r, id: 'FRAME-12.gates' })));
      const res = writeFrameTiles({ root, def, stage: args.target, offset, build, meshed, ground: grounded, pilotTiles, pilotIndex, log });
      report['tiles'] = res.record;
      const pilotShaAfter = Object.fromEntries(pilotFiles.map((f) => [path.basename(f), sha(f)]));
      const same = Object.keys(pilotShaBefore).every((k) => pilotShaBefore[k] === pilotShaAfter[k]);
      const pilotIndexAfter = readJson<TileIndex>(path.join(pilotTiles, 'index.json'));
      report['pilot'] = {
        stage: def.joins, bakeHash: pilotIndex.bakeHash, files: pilotShaAfter, filesUnchangedByThisBake: same, tileFolderUnchangedByThisBake: pilotIndexAfter.bakeHash === pilotIndex.bakeHash,
        tilesCopiedByteForByte: res.record.fromPilot, tilesMergedWithFrameContent: res.record.merged, pilotLanesKeptInMergedTiles: res.pilotLanesKept, laneLinksAcrossTheOutline: res.record.laneLinks,
      };
      check([
        { id: 'FRAME-13.pilot_untouched', ok: same && pilotIndexAfter.bakeHash === pilotIndex.bakeHash && res.pilotLanesKept, detail: `the ${def.joins} lane model, lane graph, heights and graph files have the same sha256 before and after, its tile folder is still bake ${pilotIndexAfter.bakeHash}; ${res.record.fromPilot} pilot tiles copied byte for byte, ${res.record.merged} merged with every pilot lane, mesh and collider kept` },
        { id: 'FRAME-14.tiles', ok: res.record.skipped.length === 0, detail: res.record.skipped.length === 0 ? `all ${res.record.tiles} tiles written (${res.record.frameOnly} frame, ${res.record.merged} merged, ${res.record.fromPilot} pilot); bake hash ${res.record.bakeHash}` : `${res.record.skipped.length} tiles skipped: ${res.record.skipped.slice(0, 3).map((x) => `${x.id} ${x.reason}`).join('; ')}` },
      ]);
    }
  }
  if (report.steps.length) stepMs[report.steps[report.steps.length - 1] as string] = Math.round(clock.now() - tStep);
  // the edge layer (P2-193) belongs to the tiles just written: closures, exits, gates, backdrop strips, the map edge
  if (report.steps.includes('tiles')) {
    const e = bakeFrameEdges(root, log);
    report['roadUnderGround'] = e.summary['roadUnderGround'];
  }
  finish();
  log(`[frame] whole bake in ${((clock.now() - t0) / 1000).toFixed(1)} s (${Object.entries(stepMs).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')} s); ${findings.length} open findings for the later grey test tasks; report ${path.relative(root, reportFile)}`);
  return report;
}

/** The material name of the frame ground inside the pilot outline: no tile holds it. */
export const PILOT_HOLE = 'pilot_hole';

/** The pilot's lane model, heights and graph as its bake wrote them, for the join anchors. */
export function readPilotLaneData(pilotDir: string, graph: RepairedGraph): PilotLaneData {
  const lanes = readJson<{ strips: PilotLaneData['strips']; junctions: PilotLaneData['junctions']; ends: PilotLaneData['ends'] }>(path.join(pilotDir, 'lanes.json'));
  const elev = readJson<{ strips: { h: number[] }[]; junctions: { id: string; h: number }[] }>(path.join(pilotDir, 'elevation.json'));
  return {
    strips: lanes.strips, junctions: lanes.junctions, ends: lanes.ends, stripHeights: elev.strips.map((x) => x.h),
    junctionHeights: new Map(elev.junctions.map((j) => [j.id, j.h])), graph: { nodes: graph.nodes, edges: graph.edges },
  };
}

interface FrameTilesInput {
  root: string;
  def: FrameStageDef;
  stage: string;
  offset: P2;
  build: LaneBuild;
  meshed: { input: Awaited<ReturnType<typeof runMeshStep>>['input']; mesh: Awaited<ReturnType<typeof runMeshStep>>['mesh'] };
  ground: Awaited<ReturnType<typeof runTerrainStep>>['ground'];
  pilotTiles: string;
  pilotIndex: TileIndex;
  log: (line: string) => void;
}

export interface FrameTilesRecord {
  dir: string;
  bakeHash: string;
  tiles: number;
  frameOnly: number;
  merged: number;
  fromPilot: number;
  bytes: number;
  laneLinks: number;
  frameStats: { triangles: number; colliderTriangles: number; lanes: number; maxOverhangM: number };
  skipped: { id: string; reason: string }[];
  hashFile: string;
}

/** The record of a merged tile, from its bytes and its two halves' records. */
function mergedRecord(pilot: TileRecord, frame: TileRecord, bytes: Uint8Array, lanes: number, pins: number): TileRecord {
  return {
    ...pilot, bytes: bytes.length, hash: bytesHash(bytes), meshes: pilot.meshes + frame.meshes, materials: [...pilot.materials, ...frame.materials], vertices: pilot.vertices + frame.vertices, triangles: pilot.triangles + frame.triangles,
    colliderTriangles: pilot.colliderTriangles + frame.colliderTriangles, chunks: pilot.chunks + frame.chunks, largestChunk: Math.max(pilot.largestChunk, frame.largestChunk), lanes, pins, overhangM: Math.max(pilot.overhangM, frame.overhangM),
  };
}

/** Writes the frame tile folder: the frame's own tiles, the pilot's tiles, and the merged tiles along the pilot outline. */
export function writeFrameTiles(s: FrameTilesInput): { record: FrameTilesRecord; pilotLanesKept: boolean } {
  const dir = path.join(s.root, s.def.tiles ?? path.join('game', 'world', 'tiles_frame'));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.ktl') || f === 'index.json') fs.rmSync(path.join(dir, f), { force: true });
  const lanes = renameFrameLanes(lanePieces(laneGraph(s.build, s.def.block, s.offset), s.meshed.input.strips, s.offset));
  // the frame ground inside the pilot outline is not a tile's (terrain/build.ts leaves out a material it does not know)
  const frameBytes = new Map<string, Uint8Array>();
  const frameRecs = new Map<string, TileRecord>();
  const res = bakeTiles({ block: s.def.block, offset: s.offset, road: [...s.meshed.mesh.sink.meshes.values()], ground: s.ground.tiles, shells: [], lanes, pins: [], only: null }, (rec, bytes) => {
    frameBytes.set(rec.id, bytes);
    frameRecs.set(rec.id, rec);
  });
  const records: TileRecord[] = [];
  const skipped = res.skipped.slice();
  let merged = 0;
  let fromPilot = 0;
  let frameOnly = 0;
  let links = 0;
  let pilotLanesKept = true;
  const pilotIds = new Set(s.pilotIndex.tiles.map((t) => t.id));
  for (const prec of s.pilotIndex.tiles) {
    const src = path.join(s.pilotTiles, prec.file);
    const fb = frameBytes.get(prec.id);
    const fc = fb ? decodeContent(fb) : null;
    // a cell the frame drew nothing in (inside the pilot outline the frame ground is cut away) keeps the pilot's file
    if (!fc || (fc.meshes.length === 0 && fc.colliders.length === 0 && (fc.lanes ?? []).length === 0 && (fc.pins ?? []).length === 0)) {
      // the pilot's tile as it is: a clone where the file system has them, else a copy
      fs.copyFileSync(src, path.join(dir, prec.file), fs.constants.COPYFILE_FICLONE);
      records.push(prec);
      fromPilot++;
      continue;
    }
    const pilot = decodeContent(new Uint8Array(fs.readFileSync(src)));
    const m = mergeTiles(pilot, fc);
    const bad = tileBadVertices(m.content, TILE_MARGIN_M);
    if (bad.length) {
      skipped.push({ id: prec.id, reason: `merged tile: ${bad.length} arrays with a vertex outside the tile plus ${TILE_MARGIN_M} m` });
      continue;
    }
    const bytes = encodeT1(m.content);
    // read back: every pilot lane is there with its points, and nothing of the pilot's meshes or colliders is gone
    const back = decodeContent(bytes);
    const pl = pilot.lanes ?? [];
    const kept = pl.every((l, i) => {
      const b = (back.lanes ?? [])[i];
      return b !== undefined && b.id === l.id && b.pts.length === l.pts.length && b.pts.every((v, k) => v === l.pts[k]) && l.next.every((n) => b.next.includes(n));
    });
    if (!kept || back.meshes.length < pilot.meshes.length || back.colliders.length < pilot.colliders.length) pilotLanesKept = false;
    fs.writeFileSync(path.join(dir, prec.file), bytes);
    records.push(mergedRecord(prec, frameRecs.get(prec.id) as TileRecord, bytes, (m.content.lanes ?? []).length, (m.content.pins ?? []).length));
    links += m.links.length;
    merged++;
  }
  for (const [id, bytes] of frameBytes) {
    if (pilotIds.has(id)) continue;
    const rec = frameRecs.get(id) as TileRecord;
    fs.writeFileSync(path.join(dir, rec.file), bytes);
    records.push(rec);
    frameOnly++;
  }
  const tiles = records.sort((p, q) => p.z - q.z || p.x - q.x);
  const total = tiles.reduce((n, r) => n + r.bytes, 0);
  const largest = tiles.reduce<{ id: string; bytes: number } | null>((a, r) => (!a || r.bytes > a.bytes ? { id: r.id, bytes: r.bytes } : a), null);
  const bakeHash = hashText(tiles.map((r) => `${r.id}:${r.hash}`).join('\n'));
  const index = {
    version: 1,
    _doc: 'Index of the KTL1 tiles of the frame bake (tools/bake/sources/framestage.ts, P2-191): the whole map frame on the one 250 m world grid. A tile inside the pilot is the pilot bake\'s own file, byte for byte (`pilot` names that bake); a tile the pilot outline runs through holds the pilot\'s content and the frame\'s; every other tile is the frame\'s. Same fields as the index of a stage bake (tools/bake/tile/tilesout.ts). No landmarks, infrastructure kits, plots or access file: the grey world draws the tiles\' own plain shapes.',
    stage: s.stage, block: s.def.block, size: 250, margin: TILE_MARGIN_M, bakeHash, offset: [s.offset.x, s.offset.z],
    pilot: { stage: s.def.joins, bakeHash: s.pilotIndex.bakeHash, tilesCopied: fromPilot, tilesMerged: merged },
    bytes: { total, average: tiles.length ? Math.round(total / tiles.length) : 0, largest },
    blocks: [{ id: s.def.block, tiles: tiles.length, bytes: total }],
    tiles, skipped,
  };
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1) + '\n');
  const hashFile = s.def.tilesHash;
  fs.writeFileSync(path.join(s.root, hashFile), JSON.stringify({ _doc: 'The bake hash of the frame tile set (the stage\'s tile folder, index.json bakeHash) that the repo expects, with the pilot bake it holds. Written by a whole `npm run bake -- frame`.', stage: s.stage, bakeHash, pilotBake: s.pilotIndex.bakeHash, tiles: tiles.length, bytes: total }, null, 1) + '\n');
  const record: FrameTilesRecord = {
    dir: path.relative(s.root, dir), bakeHash, tiles: tiles.length, frameOnly, merged, fromPilot, bytes: total, laneLinks: links,
    frameStats: { triangles: res.stats.triangles, colliderTriangles: res.stats.colliderTriangles, lanes: res.stats.lanes, maxOverhangM: res.stats.maxOverhangM }, skipped, hashFile,
  };
  s.log(`[tiles] ${tiles.length} tiles in ${record.dir}: ${frameOnly} frame, ${merged} merged along the pilot outline (${links} lane links across it), ${fromPilot} pilot tiles copied byte for byte; ${(total / 1048576).toFixed(1)} MB; ${skipped.length} skipped; bake hash ${bakeHash}`);
  return { record, pilotLanesKept };
}
