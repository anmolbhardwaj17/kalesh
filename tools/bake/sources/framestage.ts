// The one bake of the whole map (P2-191, P2-243, harness/design/map/roads/GREY_TEST_BRIEF.md): `npm run bake -- frame`.
// The final road map (harness/design/map/roads/final_network.json) outside the pilot and the pilot's repaired 2D
// graph inside it, as one graph (tools/bake/frame/onegraph.ts), through one lane model, one elevation solve, one road
// mesh, one ground and one tile writer. No tile is copied from another bake and none is merged from two: the join
// between a pilot bake and a frame bake is gone. The files side; the pure parts are tools/bake/frame/.
//
// The pilot stage (`npm run bake -- pilot`) gives this bake its 2D input only: its repaired graph (roads, footprints,
// water, rail and the other map features inside the pilot outline) and its map data files. What stands on that data
// (landmarks, buildings, walkways, bollards, the infrastructure kits with the railway) is built here on the one
// ground (sources/framecontent.ts). Steps: ground (the one ground through the layout warp, the pilot's own ground
// model inside its outline), graph (the frame graph), repair (the frame's roads moved off each other, then the one
// graph), lanes, elevation (design heights as targets), mesh, terrain, tiles. The report is
// harness/reports/greytest/frame_bake.json; an invariant that fails stops the bake before tiles are written.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { projector } from '../../geo/projection.ts';
import type { BakeArgs } from '../cli.ts';
import { checkElevation } from '../elevation/checks.ts';
import { elevationFile, elevationHash, elevationRecord } from '../elevation/elevout.ts';
import { elevationInput } from '../elevation/input.ts';
import { RAIL_EMBANKMENT_M, ROAD_OVER_ROAD_CENTRE_M, TUNNEL_COVER_M } from '../elevation/limits.ts';
import type { RailLine } from '../elevation/crossings.ts';
import { overheadHeights } from '../elevation/overhead.ts';
import { solveBlockElevation } from '../elevation/solve.ts';
import { readStructures } from '../elevation/structures.ts';
import { bridgeHeadTies, lowerDeckTargets, stationTargets } from '../frame/heights.ts';
import { UPPER_DECK_HALF_M } from '../elevation/crossings.ts';
import { railBridgeLevel, underpassOf } from '../elevation/railbridge.ts';
import type { DesignPiece } from '../frame/designreach.ts';
import { buildFrameGraph } from '../frame/network.ts';
import { growRing, ringNecks } from '../frame/outline.ts';
import type { CentreLine, FinalNetwork, FrameGraph } from '../frame/network.ts';
import { HEIGHT_LIMITS, heightsReport, minPlanRadius } from '../frame/heightsreport.ts';
import type { HeightException, HeightsReport } from '../frame/heightsreport.ts';
import { pointInRing } from '../geom.ts';
import { JOIN_REACH_M, fitJoins } from '../frame/joinfit.ts';
import { pilotView, uniteGraphs } from '../frame/onegraph.ts';
import type { OneGraph } from '../frame/onegraph.ts';
import { pilotHeightDiff, pilotLaneDiff } from '../frame/pilotdiff.ts';
import type { DiffExplanation, SignedPilot } from '../frame/pilotdiff.ts';
import type { P2 } from '../geom.ts';
import type { EdgeAccess } from '../graph/access.ts';
import type { BlockGraph, GraphEdge } from '../graph/build.ts';
import type { GroundModel } from '../heights.ts';
import type { GeoBox } from '../layout/outline.ts';
import { blockFrame } from '../layout/placement.ts';
import type { LayoutFile } from '../layout/placement.ts';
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
import { checkEdgeSteps } from '../roads/edgesteps.ts';
import { checkArmCrossings, checkLaneModel } from '../roads/lanechecks.ts';
import { buildLaneModel, giveWaySolved } from '../roads/network.ts';
import type { LaneBuild, LaneModelInput } from '../roads/network.ts';
import type { OverheadResult } from '../elevation/overhead.ts';
import { CATALOGUE } from '../rules/catalogue.ts';
import type { TileIndex } from '../tile/tilesout.ts';
import { writeElevation } from './elevationio.ts';
import { bakeFrameEdges } from './frameedges.ts';
import { writeFrameTiles } from './frametiles.ts';
import { oneAccess, oneLaneInput, readCitySide, runContentBuild, runContentGround, runContentMassing, runMeshExtras } from './framecontent.ts';
import { roadLock } from '../frame/roadlock.ts';
import type { RoadRecord } from '../frame/roadlock.ts';
import type { ContentGround, MeshExtras } from './framecontent.ts';
import { runFrameGround } from './frameground.ts';
import { writeLanes } from './lanesio.ts';
import { runMeshStep, runTerrainStep } from './meshstage.ts';
import { readRepairInput } from './repairio.ts';
import { readDesignedUnderpasses } from './underpasses.ts';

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
/** The frame outline keeps this far from itself (m): a narrower neck is a crack in the ground. */
const OUTLINE_NECK_M = 10;
/** The first phase of the height solve ends after this many rounds (elevation/multipliers.ts firstPhaseRounds): the pilot stage alone settles in 23. */
const FIRST_PHASE_ROUNDS = 120;
/** The frame ground and the pilot ground may differ by this much where they meet (m). */
const SEAM_TOL_M = 0.02;

const clock = (globalThis as unknown as { performance: { now(): number } }).performance;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const sha = (file: string): string => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** The gate entries of the one bake: the pilot stage's (harness/data/gate_explanations.json) and the frame's (its `frame` entry). */
export function readFrameGateFile(root: string): GateFile {
  const f = path.join(root, 'harness', 'data', 'gate_explanations.json');
  if (!fs.existsSync(f)) return { explanations: [], findings: [] };
  const all = readJson<Partial<GateFile> & { frame?: Partial<GateFile> }>(f);
  const j = all.frame ?? {};
  return { explanations: [...(all.explanations ?? []), ...(j.explanations ?? [])], findings: [...(all.findings ?? []), ...(j.findings ?? [])] };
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
    _doc: 'The one bake of the whole map (P2-191, P2-243, tools/bake/sources/framestage.ts): the final road map outside the pilot and the pilot stage\'s 2D graph inside it, one graph baked into one drivable world by one lane model, one height solve, one road mesh, one ground and one tile writer. pieces: what of the final road map went in and what was built, by status and source, with every piece that was not built and why. oneGraph: the two graphs as one, with the pilot road ends that are joints now. pilotHeights: the pilot roads\' heights against the signed pilot bake. oneBake: the proof that no tile is merged from two bakes or copied from another. gates: the gate counts with their items, each 0 or explained by harness/data/gate_explanations.json. Positions are block metres round India Gate (x east, z south; world = block + offset) unless a field says world.',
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

  // the pilot stage's 2D side: its repaired graph (roads, footprints, water, rail inside the pilot outline) and its
  // map data. Its lane model and heights are read only as the signed bake the one bake's heights are held against.
  const pilotDef = districts.stages?.[def.joins] as StageDef | undefined;
  if (!pilotDef || typeof pilotDef !== 'object') throw new Error(`stage ${args.target}: "joins" names no stage (${def.joins})`);
  const pilotDir = path.join(root, pilotDef.dataDir);
  const pilotTiles = path.join(root, pilotDef.tiles ?? path.join('game', 'world', 'tiles'));
  const pilotFiles = ['graph_repaired.json', 'lanes.json', 'elevation.json'].map((f) => path.join(pilotDir, f));
  const missing = [...pilotFiles, path.join(pilotTiles, 'index.json')].filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error(`stage ${args.target}: the ${def.joins} stage files are not here (${missing.map((f) => path.relative(root, f)).join(', ')}): run \`npm run bake -- ${def.joins}\` first`);
  const pilotShaBefore = Object.fromEntries(pilotFiles.map((f) => [path.basename(f), sha(f)]));
  const pilotGraph = readJson<RepairedGraph>(pilotFiles[0] as string);
  const pilotIndex = readJson<TileIndex>(path.join(pilotTiles, 'index.json'));
  // the roads must be the signed roads: the same tile bake, or (after a rebake of buildings, plots or planting,
  // P2-121) road files that are byte for byte the signed bake's (harness/data/pilot_roads.json)
  const roadFile = path.join(root, 'harness', 'data', 'pilot_roads.json');
  const accessFile = path.join(pilotTiles, 'access.json');
  const lock = roadLock(fs.existsSync(roadFile) ? readJson<RoadRecord>(roadFile) : null, network.pilotBake, pilotIndex.bakeHash, { ...pilotShaBefore, ...(fs.existsSync(accessFile) ? { 'access.json': sha(accessFile) } : {}) });
  check([{ id: 'FRAME-01.pilot_bake', ok: lock.ok, detail: lock.detail }]);
  // the pilot's stage files must be one bake's: a repaired graph left by another run (a `--stage repair` bake with other
  // overrides, as the test kit made until P2-191) is another road map than the one the final road map's stitch read
  const signed: SignedPilot = { strips: readJson<{ strips: SignedPilot['strips'] }>(pilotFiles[1] as string).strips, heights: readJson<{ strips: SignedPilot['heights'] }>(pilotFiles[2] as string).strips };
  {
    const edgeIds = new Set(pilotGraph.edges.map((e) => e.id));
    const strange = [...new Set(signed.strips.map((st) => st.edge).filter((id) => !id.startsWith('node/') && !edgeIds.has(id)))];
    check([{ id: 'FRAME-01.pilot_files_agree', ok: strange.length === 0 && signed.strips.length === signed.heights.length, detail: strange.length === 0 && signed.strips.length === signed.heights.length ? `every road of the ${def.joins} lane model is an edge of its repaired graph, and its heights follow it strip for strip (${signed.strips.length} strips, ${edgeIds.size} edges)` : `${strange.length} roads of the ${def.joins} lane model are not in its graph_repaired.json (${strange.slice(0, 4).join(', ')}), ${signed.heights.length} height rows for ${signed.strips.length} strips: the files are not one bake's; run \`npm run bake -- ${def.joins}\` or put the whole bake's files back` }]);
  }
  const offset = blockFrame(districts, def.block).offset;
  const origin = (districts.blocks.find((b) => b.id === def.block) as { frameOrigin: { lat: number; lon: number } }).frameOrigin;
  const proj = projector(origin);
  const design = (f: string): string => path.join(root, def.design, f);
  const edge = readJson<{ polygon: [number, number][] }>(design('edge.json'));
  const mapEdge = edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 }));
  const outline = growRing(mapEdge, EDGE_MARGIN_M);
  {
    // the ground is cut along this ring: where it doubles back on itself the ground has a crack (P2-192)
    const necks = ringNecks(outline, OUTLINE_NECK_M);
    check([{ id: 'FRAME-01.outline_simple', ok: necks.length === 0, detail: necks.length === 0 ? `the frame outline (the map edge grown by ${EDGE_MARGIN_M} m, ${outline.length} points) never crosses itself or comes within ${OUTLINE_NECK_M} m of itself` : `the frame outline crosses itself or comes within ${OUTLINE_NECK_M} m of itself at ${necks.length} places (block metres ${necks.slice(0, 5).map((k) => `${k.x}, ${k.z}: ${k.gapM} m`).join('; ')}): the ground would have a crack there` }]);
  }
  const box = { minX: Math.min(...outline.map((p) => p.x)), maxX: Math.max(...outline.map((p) => p.x)), minZ: Math.min(...outline.map((p) => p.z)), maxZ: Math.max(...outline.map((p) => p.z)) };
  const coords = [...outline, outline[0] as P2].map((p) => {
    const g = proj.toGeo(p.x, p.z);
    return [g.lon, g.lat] as [number, number];
  });
  const geoBox: GeoBox = { south: Math.min(...coords.map((c) => c[1])), north: Math.max(...coords.map((c) => c[1])), west: Math.min(...coords.map((c) => c[0])), east: Math.max(...coords.map((c) => c[0])) };
  // the stage plan the shared steps read: the outline is the map edge in game space (block metres), written as the
  // block projection's degrees; it names no real place outside the pilot
  const plan: StagePlan = { id: args.target, def, origin, outline: { id: args.target, name: def.name, coords, properties: {} }, areaKm2: 0, box: geoBox, sources: [] };
  const benchDir = path.join(def.dataDir, 'bench');
  // the shared steps' pictures (P2-256): harness/reports/map on the real bake as before, the test's own folder when it
  // passes a reportDir, so a test bake never redraws the real ones
  const ctx = { root, plan, offset, benchDir, quick: false, log, sites: false, reportDir: opts.reportDir ?? path.join(root, 'harness', 'reports', 'map') };
  // the pilot stage as the content steps read it (its plan, its map data); their report files go under the one bake's
  const city = readCitySide(root, districts, def.joins, pilotDef, offset, benchDir, path.join(reportDir, 'onebake'), log, ctx.reportDir);
  const heroes = readRepairInput(root).heroSpecs;

  let ground: GroundModel | null = null;
  let fg: FrameGraph | null = null;
  /** The one graph (frame/onegraph.ts) and the same graph with the pilot outline as its outline: the content steps change its footprints. */
  let one: OneGraph | null = null;
  let cityGraph: RepairedGraph | null = null;
  let frameEdgeKeys = new Map<string, string[]>();
  let build: LaneBuild | null = null;
  /** The pilot's own lane model (its graph alone): its strips and what its rounds settled; let go after the lanes step. */
  let alone: Pick<LaneBuild, 'strips' | 'settled'> | null = null;
  let lanesHash = '';
  let laneInput: LaneModelInput | null = null;
  let osmBarriers: Awaited<ReturnType<typeof oneAccess>>['barriers'] = [];
  let elevated: { junctionHeights: ArrayLike<number>; kinds: readonly ArrayLike<number>[] } | null = null;
  let overhead: OverheadResult | null = null;
  let meshed: Awaited<ReturnType<typeof runMeshStep>> | null = null;
  let extras: MeshExtras | null = null;
  let content: ContentGround | null = null;
  let landmarked: ReturnType<typeof runContentMassing> = null;
  let grounded: Awaited<ReturnType<typeof runTerrainStep>>['ground'] | null = null;
  let laneChecks: ReturnType<typeof checkLaneModel> | null = null;
  let rails: RailLine[] = [];
  let tightRoads: TightRoad[] = [];
  /** The one graph for the steps that read the whole map: the content steps' footprints, the frame outline. */
  const whole = (): RepairedGraph => ({ ...(cityGraph as RepairedGraph), outline: (one as OneGraph).graph.outline });
  // the heights report of the grey test (P2-192): harness/reports/greytest/heights.json
  const heightsRec: Record<string, unknown> = {};
  let heightsOk: HeightsReport | null = null;
  let tStep = clock.now();
  const steps = args.steps.filter((s) => s !== 'sources');
  for (const step of steps) {
    if (report.steps.length) stepMs[report.steps[report.steps.length - 1] as string] = Math.round(clock.now() - tStep);
    tStep = clock.now();
    log(`[frame] step ${step}`);
    report.steps.push(step);
    if (step === 'ground') {
      const g = await runFrameGround({ root, warpFile: design('warp.json'), proj, offset, box, mapEdge, pilotPlan: city.plan, pilotOutline: pilotGraph.outline, log });
      ground = g.ground;
      report['ground'] = { ...g.record, seamLimitM: SEAM_TOL_M };
      heightsRec['ground'] = g.heights;
      note('ground.noise', g.noise.ok, g.noise.detail, 'P2-192 heights.json ground');
      check([{ id: 'FRAME-02.ground_seam', ok: g.seamM <= SEAM_TOL_M, detail: `the one ground and the pilot stage's own ground model differ by at most ${Math.round(g.seamM * 1000) / 1000} m along the pilot outline (${g.samples} points, limit ${SEAM_TOL_M} m)` }]);
    } else if (step === 'graph') {
      const main = readJson<{ centreLines: CentreLine[]; rail?: DesignRail[]; roads?: TightRoad[] }>(design('main_network.json'));
      tightRoads = (main.roads ?? []).filter((r) => r.radiusOk === false);
      // the railway lines of the design outside the pilot (P2-192): one rail network with the pilot's own lines
      rails = frameRails(main.rail ?? []);
      // a frame road that goes on from a pilot road starts on the pilot's map edge node: a joint of the one graph
      const g = buildFrameGraph({ network, pilot: pilotGraph, centreLines: main.centreLines, outline, origin, block: def.block, stage: args.target });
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
      log(`[graph] ${c.piecesIn} pieces of the final road map to build (${Object.entries(c.inByStatus).map(([k, v]) => `${k} ${v}`).join(', ')}): ${c.built} built in ${c.edges} edges (${c.km} km, ${c.mergedNodes} nodes merged into chains), ${g.dropped.length} not built, ${g.cutEnds.length} cut at the pilot outline; ${g.joins.length} joins with the pilot's roads; ${c.pairs} carriageway pairs (${c.pairsFromCentreLines} from the centre lines); ${c.coveredStretches} roofed stretches of underpasses`);
      for (const d of g.dropped) log(`[graph]   not built: ${d.id} (${d.src}, ${d.status}, ${d.km} km): ${d.reason}`);
      check([{ id: 'FRAME-03.every_piece', ok: c.built + g.dropped.length === c.piecesIn, detail: `${c.built} built and ${g.dropped.length} listed with a reason, of ${c.piecesIn} pieces with status open, drive, set or closed outside the baked pilot` }]);
    } else if (step === 'repair') {
      if (!fg) throw new Error('the repair step needs the graph step before it');
      const rules = CATALOGUE.filter((r) => FRAME_RULES.test(r.id));
      const env = buildRuleEnv({ proj, offset, focus: [], ground: null, heightSource: null, heroSpecs: [], heroList: [], places: [], elements: [], graph: fg.graph, mapEdge: 'stage', roadWidths: [] });
      // a frame road that goes on from a pilot road starts on its end: that end is never moved or shortened
      const fixedEnds = new Set(fg.joins.map((j) => j.node));
      const input = (g: Pick<BlockGraph, 'nodes' | 'edges'> & { marks?: RepairedGraph['marks'] }): LaneModelInput => ({ nodes: g.nodes, edges: g.edges, marks: g.marks ?? {}, wayLanes: new Map(), points: [], fixedEnds });
      const fb = repairWithLanes(fg.graph, env, { rules, overrides: { entries: [], project: (lat, lon) => proj.toWorld(lat, lon) } }, input);
      const repaired = fb.res.graph;
      const s = fb.res.summary;
      // a join must stay on the pilot's road end, whatever moved
      let moved = 0;
      for (const j of fg.joins) {
        const n = repaired.nodes.find((x) => x.id === j.node);
        const e = repaired.edges.find((x) => x.a === j.node || x.b === j.node);
        const p = e ? (e.a === j.node ? e.pts[0] : e.pts[e.pts.length - 1]) : undefined;
        moved = Math.max(moved, n ? Math.hypot(n.x - j.x, n.z - j.z) : Infinity, p ? Math.hypot(p.x - j.x, p.z - j.z) : Infinity);
      }
      report['repair'] = { rules: rules.map((r) => r.id), issues: s.total, repaired: s.auto, queued: s.queued, passes: s.passes, byRule: s.byRule.filter((r) => r.issues).map((r) => ({ rule: r.rule, issues: r.issues, repaired: r.auto, queued: r.queued })), laneFeedback: fb.rounds, joinsMovedM: moved };
      log(`[repair] ${rules.map((r) => r.id).join(', ')} on the roads of the final road map: ${s.total} issues, ${s.auto} repaired, ${s.queued} queued in ${s.passes} passes; lane feedback ${fb.rounds.map((r, i) => `round ${i} ${r.overlapM2} m2 in ${r.pairs} pairs`).join(', ')}`);
      check([{ id: 'FRAME-04.joins_stay', ok: moved < 1e-6, detail: `no join moved off its pilot road end in the repair (largest move ${moved} m)` }]);
      // the one graph: the pilot's roads and the frame's, a join a plain joint
      // (a rail bridge line of a double-deck place is the upper deck: one level over the road deck of the same bridge,
      // which the design draws on level 1 too)
      const decks = readDesignedUnderpasses(root, def.block);
      rails = rails.map((r) => (r.bridge && underpassOf(r.pts, decks)?.upperDeckM !== undefined ? { ...r, layer: Math.max(r.layer, 2) } : r));
      const united = uniteGraphs(pilotGraph, repaired, fg.joins, rails.map((r) => ({ id: r.id, name: r.name ?? '', pts: r.pts, layer: r.layer, bridge: r.bridge, tunnel: r.tunnel })));
      // the joins fitted (frame/joinfit.ts): what neither repair could move while the road ends at the pilot outline
      // were held. The pilot's own lane model (its graph alone, the signed model) seeds every build of the one model.
      const pilotAlone = buildLaneModel(oneLaneInput(root, city, pilotGraph, united.pilotEdges));
      const seed = pilotAlone.settled;
      alone = { strips: pilotAlone.strips, ...(seed ? { settled: seed } : {}) };
      // the paths of one arriving arm never cross (P2-1157) on the frame's junctions; the pilot's own keep their plan
      const fit = fitJoins(united, (g) => buildLaneModel({ ...oneLaneInput(root, city, g, united.pilotEdges), ...(seed ? { settled: seed } : {}), armOrder: { keep: united.pilotEdges } }));
      one = fit.one;
      for (const m of fit.record.stubs) log(`[joins] the pilot road ${m.stub} at the join ${m.join} is a stub of ${m.lenM} m, shorter than a lane model edge: taken out, the road of the final road map ends on ${m.onto} (${m.arms} roads) at ${m.x}, ${m.z}`);
      for (const m of fit.record.merged) log(`[joins] ${m.kept} and ${m.gone} stood ${m.gapM} m apart: one junction node of ${m.arms} roads at ${m.x}, ${m.z}`);
      log(`[joins] lane surfaces on each other within ${JOIN_REACH_M} m of a join: ${fit.record.rounds.map((r, i) => `round ${i} ${r.overlapM2} m2 in ${r.pairs} pairs, ${r.moved} pairs moved apart`).join('; ')}; largest move of a centre line ${fit.record.maxShiftM} m, of a join ${fit.record.maxJoinMoveM} m; ${fit.record.edgesMoved.pilot} pilot roads and ${fit.record.edgesMoved.frame} roads of the final road map moved; ${fit.record.left.length} pairs left`);
      cityGraph = pilotView(one);
      frameEdgeKeys = new Map(repaired.edges.map((e) => [e.id, e.pieces.map((p) => p.way.replace(/^frame\//, ''))]));
      fs.writeFileSync(path.join(root, def.dataDir, 'graph_repaired.json'), JSON.stringify(one.graph));
      // which edges of the one graph are roads of the final road map, with their design pieces (the edge layer and the fixture generators read it)
      fs.writeFileSync(path.join(root, def.dataDir, 'frame_edges.json'), JSON.stringify({ _doc: 'The edges of the one graph that are roads of the final road map (tools/bake/sources/framestage.ts, P2-243), each with the keys of its design pieces ("<id>" or "<id>~<n>"); every other edge of data/frame/graph_repaired.json is a road of the pilot stage\'s map data. joined: the pilot road ends a road of the design goes on from.', edges: Object.fromEntries(frameEdgeKeys), joined: one.joined }) + '\n');
      report['oneGraph'] = { _doc: 'The one graph of the whole map (tools/bake/frame/onegraph.ts): the pilot stage\'s repaired 2D graph and the roads of the final road map outside it. joined: pilot road ends at the pilot outline that a road of the final road map goes on from, each a plain joint now. openPilotEnds: pilot road ends at the pilot outline that no road of the design goes on from (roads the design keeps as backdrop): dead ends, shut by the edge layer. joinFit: the joins fitted (frame/joinfit.ts).', nodes: one.graph.nodes.length, edges: one.graph.edges.length, pilotEdges: one.pilotEdges.size, frameEdges: one.frameEdges.size, joined: one.joined.length, openPilotEnds: one.openPilotEnds, railLines: one.graph.features.rail.length, joinFit: fit.record, joins: one.joined };
      log(`[graph] one graph: ${one.graph.nodes.length} nodes, ${one.graph.edges.length} edges (${one.pilotEdges.size} of the pilot's map data, ${one.frameEdges.size} of the final road map), ${one.joined.length} pilot road ends are joints now, ${one.openPilotEnds} pilot road ends at the pilot outline have no road of the design after them; ${one.graph.features.rail.length} rail lines (${rails.length} of the design outside the pilot)`);
    } else if (step === 'lanes') {
      if (!fg || !one || !cityGraph) throw new Error('the lanes step needs the repair step before it');
      // the pilot's own lane model (its graph alone, the signed model, built in the repair step): its rounds' settled
      // state seeds the one model, so a pilot road keeps its lanes and only the roads at the joins meet the design's
      if (!alone) throw new Error('the lanes step needs the repair step before it');
      laneInput = { ...oneLaneInput(root, city, one.graph, one.pilotEdges), ...(alone.settled ? { settled: alone.settled } : {}), armOrder: { keep: one.pilotEdges } };
      const b: LaneBuild = buildLaneModel(laneInput);
      build = b;
      const kept = pilotLaneDiff(alone.strips, b.strips, one.pilotEdges, one.joined, offset);
      alone = null;
      // who may use each road: the map data's rules inside the pilot, the final road map outside
      const acc = oneAccess(root, city, cityGraph, one.pilotEdges, frameAccess(one.graph.edges.filter((e) => (one as OneGraph).frameEdges.has(e.id)), fg));
      b.access = acc.access;
      osmBarriers = acc.barriers;
      report['access'] = acc.record;
      const model = laneModelFile(b, def.block, args.target);
      lanesHash = laneModelHash(model);
      const again = laneModelHash(laneModelFile(Object.assign(buildLaneModel(laneInput), { access: b.access }), def.block, args.target));
      const pilotEdges = one.pilotEdges;
      const c = checkLaneModel(b, heroes ?? [], true, (j) => j.arms.some((a) => !pilotEdges.has(a.edge)));
      laneChecks = c;
      const pilotArms = checkArmCrossings(b.junctions, (j) => j.arms.every((a) => pilotEdges.has(a.edge)));
      const files = writeLanes(root, plan, reportDir, model, laneGraph(b, def.block, offset), lanesLayer(b, def.block, offset, origin));
      const ends: Record<string, number> = {};
      for (const e of b.ends) ends[e.kind] = (ends[e.kind] ?? 0) + 1;
      const heroBad = c.hero.reduce((sum, h) => sum + h.mismatches, 0);
      report['lanes'] = {
        hash: lanesHash, files, strips: b.strips.length, junctions: b.junctions.length, rounds: b.rounds, ends,
        continuityBreaks: c.continuity.breaks, tapers: { count: c.tapers.tapers, outOfLimits: c.tapers.violations, unexplained: c.tapers.unexplained }, widthSteps: c.widthSteps.steps, heroMismatches: heroBad,
        zones: { count: c.zones.zones, withoutGoreOrNose: c.zones.withoutGoreOrNose, offCentreLine: c.zones.endsOffCentreLine }, wrongSide: c.trafficSide.wrongSide, tooNarrow: c.widths.tooNarrow, planOverlap: c.overlap ? { areaM2: c.overlap.areaM2, pairs: c.overlap.pairs } : null,
      };
      log(`[lanes] ${b.strips.length} strips, ${b.junctions.length} junctions in ${b.rounds} rounds; ends ${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(', ')}; continuity breaks ${c.continuity.breaks}, tapers out of limits ${c.tapers.violations} (${c.tapers.unexplained} not explained by the model), width steps ${c.widthSteps.steps}, hero mismatches ${heroBad}, strips on each other ${c.overlap?.areaM2 ?? 0} m2 in ${c.overlap?.pairs ?? 0} pairs; hash ${lanesHash}`);
      const ax = c.armCrossings;
      (report['lanes'] as Record<string, unknown>)['armCrossings'] = { _doc: 'Pairs of paths of one arriving arm that cross at a junction (P2-1157, tools/bake/roads/lanechecks.ts checkArmCrossings): over the junctions with a road of the final road map (the rule is on there, must be 0), and over the junctions of the pilot\'s roads alone (the rule is off there until the golden sign-off, a count only).', frame: { junctions: ax.junctions, pairs: ax.pairs, junctionsWith: ax.junctionsWith, list: ax.list }, pilotRoads: { junctions: pilotArms.junctions, pairs: pilotArms.pairs, junctionsWith: pilotArms.junctionsWith } };
      log(`[lanes] paths of one arm that cross: ${ax.pairs} pairs at ${ax.junctionsWith} of ${ax.junctions} junctions with a road of the final road map${ax.list.length ? ` (${ax.list.slice(0, 5).map((x) => `${x.junction} arm ${x.arm}: ${x.pairs}`).join(', ')})` : ''}; ${pilotArms.pairs} pairs at ${pilotArms.junctionsWith} of ${pilotArms.junctions} junctions of the pilot's roads alone (their plan kept)`);
      (report['lanes'] as Record<string, unknown>)['pilotRoads'] = kept;
      log(`[lanes] the pilot's roads against the pilot's own lane model: ${kept.same} of ${kept.strips} strips the same (lanes and stations to a millimetre), ${kept.changed} differ: ${Object.entries(kept.byDistance).map(([k, v]) => `${v} ${k} from a join`).join(', ')}`);
      check([
        { id: 'FRAME-05.pilot_lanes', ok: kept.farFromAJoin === 0, detail: kept.farFromAJoin === 0 ? `no pilot road farther than 400 m from a join differs from the pilot's own lane model (${kept.same} of ${kept.strips} strips the same, ${kept.changed} differ at the joins)` : `${kept.farFromAJoin} pilot strips farther than 400 m from every join differ from the pilot's own lane model: ${kept.list.filter((x) => x.joinM > 400).slice(0, 5).map((x) => `${x.strip} at ${x.x}, ${x.z} (${x.what})`).join('; ')}` },
        { id: 'FRAME-05.lanes_same_twice', ok: lanesHash === again, detail: lanesHash === again ? `the same lane model hash twice (${lanesHash})` : `two builds of one input differ: ${lanesHash} and ${again}` },
        { id: 'FRAME-06.left_hand', ok: c.trafficSide.wrongSide === 0, detail: `${c.trafficSide.wrongSide} two-way strips on the wrong side (Delhi keeps left)` },
      ]);
      // road edges as one surface (owner 2026-11-16): no edge step over 0.3 m outside a 1 in 10 taper, no sliver under 0.5 m
      const es = checkEdgeSteps(b.strips, b.joints);
      const toWorld = <T extends { x: number; z: number }>(e: T): T => ({ ...e, x: r2(e.x + offset.x), z: r2(e.z + offset.z) });
      (report['lanes'] as Record<string, unknown>)['edgeSteps'] = { _doc: 'Road edges that read as one surface (tools/bake/roads/edgesteps.ts): steps: the carriageway edge moves sideways by more than 0.3 m faster than 1 in 10 along a strip, or the edges of two strips miss each other by more than 0.3 m at their joint; slivers: a lane under 0.5 m wide for more than 3 m that is not tapering to nothing. World metres. Must be 0, or each explained.', steps: es.steps, slivers: es.slivers, worstStepM: es.worstStepM, alongStrips: es.list.filter((x) => x.where === 'along').length, atJoints: es.list.filter((x) => x.where === 'joint').length, list: es.list.slice(0, 120).map(toWorld), sliverList: es.sliverList.slice(0, 60).map(toWorld) };
      note('lanes.edge_steps', es.steps + es.slivers === 0, `${es.steps} road edge steps over 0.3 m outside a 1 in 10 taper (${es.list.filter((x) => x.where === 'along').length} along strips, ${es.list.filter((x) => x.where === 'joint').length} at joints, worst ${es.worstStepM} m), ${es.slivers} slivers under 0.5 m`, 'finish work (STAGE4 "Skeleton now, finish later": small steps); frame_bake.json lanes.edgeSteps lists each');
      // the paths of one arriving arm never cross (P2-1157): what is left is a mouth that lies across another exit's paths
      note('lanes.arm_paths', ax.pairs === 0, ax.pairs === 0 ? `no two paths of one arriving arm cross at any of ${ax.junctions} junctions with a road of the final road map` : `${ax.pairs} pairs of paths of one arriving arm cross at ${ax.junctionsWith} of ${ax.junctions} junctions with a road of the final road map: ${ax.list.slice(0, 6).map((x) => `${x.junction} arm ${x.arm} ${x.pairs} (paths ${x.sample.map((q) => q.join(' x ')).join(', ')})`).join('; ')}`, 'refine rows of P2-1157: no lane share or path shape clears them; frame_bake.json lanes.armCrossings lists each');
      note('lanes.continuity', c.continuity.breaks === 0, `${c.continuity.breaks} lanes end with nothing after them${c.continuity.breaks ? `: ${c.continuity.list.slice(0, 4).map((x) => `${x.strip} lane ${x.lane}`).join(', ')}` : ''}`, 'grey test checks');
      note('lanes.zones', c.zones.withoutGoreOrNose + c.zones.endsOffCentreLine === 0, `${c.zones.withoutGoreOrNose} split zones without a gore or nose, ${c.zones.endsOffCentreLine} off a branch centre line`, 'grey test checks');
      note('lanes.widths', c.widths.tooNarrow === 0 && c.widthSteps.steps === 0, `${c.widths.tooNarrow} lanes under their width limit, ${c.widthSteps.steps} width steps of more than 1 m within 5 m`, 'grey test checks');
      note('lanes.hero', heroBad === 0, `${heroBad} hero road spec mismatches`, 'the pilot\'s hero roads');
    } else if (step === 'elevation') {
      if (!fg || !one || !build || !ground) throw new Error('the elevation step needs the ground and the lanes step before it');
      const g = ground;
      const b = build;
      // the rail of the one graph: the pilot's lines and the design's outside it; the water of the pilot's map data
      const input = elevationInput(b, one.graph, (x, z) => g.at(x, z));
      const targets = stationTargets(b, fg.targets);
      input.targets = targets;
      const underpasses = readDesignedUnderpasses(root, def.block);
      input.underpasses = underpasses;
      // a double-deck bridge keeps its two decks side by side over each other: the road deck hangs under the rail top
      const lowerDeck = lowerDeckTargets(b.strips, targets, input.rails ?? [], (pts) => (underpassOf(pts, underpasses)?.upperDeckM !== undefined ? railBridgeLevel(pts, input.ground, RAIL_EMBANKMENT_M, underpasses) : null), input.ground, UPPER_DECK_HALF_M);
      // a pilot road that ended at the pilot outline on a bridge or in a tunnel keeps its structure's height at the join
      // (as a deck: 7.3 m over the ground under its end, or a tunnel under its cover, whatever water the end now stands
      // over: the signed pilot bake tied these ends on the pilot outline itself, at the water's edge)
      const heads = bridgeHeadTies(b.strips, input.tunnels, one.joined);
      input.ties = [...(input.ties ?? []), ...heads];
      input.tieHeights = new Map(heads.map((h) => {
        const st = (b.strips[h.strip] as LaneBuild['strips'][number]).st;
        const i = h.end === 'start' ? 0 : st.length - 1;
        const p = st[i] as { x: number; z: number };
        return [`${h.strip}:${h.end}`, input.ground(p.x, p.z) + (input.tunnels?.[h.strip]?.[i] === 1 ? -TUNNEL_COVER_M : ROAD_OVER_ROAD_CENTRE_M)];
      }));
      // junction cuts that cannot share a height until the road map is mended (height_exceptions.json, kind beside)
      const exFile = path.join(root, 'harness', 'data', 'height_exceptions.json');
      const exceptions = fs.existsSync(exFile) ? readJson<{ exceptions: HeightException[] }>(exFile).exceptions : [];
      input.beside = { skip: exceptions.filter((x) => x.kind === 'beside').flatMap((x) => x.strips) };
      // the whole map has limits that never settle (a ramp the design draws too short): the first phase ends after
      // FIRST_PHASE_ROUNDS whether it settled or not, so every deck gets its ceiling and every divided road its crossfall
      input.firstPhaseRounds = FIRST_PHASE_ROUNDS;
      const first = solveBlockElevation(input);
      const before = b.strips.map((s) => s.st.map((st) => st.h));
      const res = solveBlockElevation(input);
      let twoRuns = 0;
      b.strips.forEach((s, si) => s.st.forEach((st, i) => (twoRuns = Math.max(twoRuns, Math.abs(st.h - ((before[si] as number[])[i] as number))))));
      const c = checkElevation(b.strips, b.joints, input.junctions, res);
      const st = readStructures({ strips: b.strips, joints: b.joints, junctions: input.junctions, junctionHeights: res.junctionHeights, tunnels: res.tunnels, crossings: res.crossings, pairSamples: res.pairSamples, water: input.water ?? [], ties: input.ties ?? [], ground: input.ground });
      // metro viaducts and foot bridges of the pilot's map data stand over the solved roads (P1-035)
      const over = overheadHeights({
        strips: b.strips, junctions: input.junctions.map((j, ji) => ({ ...j, id: (b.junctions[ji] as { id: string }).id })), junctionHeights: res.junctionHeights, rails: input.rails ?? [],
        metro: one.graph.features.rail.filter((r) => r.kind === 'metro').map((r) => ({ id: r.id, name: r.name, pts: r.pts, layer: r.layer, bridge: r.bridge, tunnel: r.tunnel })),
        footBridges: one.graph.features.footBridges, water: input.water ?? [], ground: input.ground, railEmbankment: RAIL_EMBANKMENT_M, underpasses: input.underpasses,
      });
      overhead = over;
      const solvedTrims = giveWaySolved(b, st.kinds);
      if (solvedTrims.stations > 0) {
        const model = laneModelFile(b, def.block, args.target);
        lanesHash = laneModelHash(model);
        writeLanes(root, plan, reportDir, model, laneGraph(b, def.block, offset), lanesLayer(b, def.block, offset, origin));
      }
      const file = elevationFile(b.strips, b.junctions.map((j) => j.id), res, st, input.rails ?? [], def.block, args.target, lanesHash, over);
      const hash = elevationHash(file);
      const heights = writeElevation(root, plan, file);
      const rec = elevationRecord(b.strips, res, c, st, offset, hash, twoRuns, { heights, pictures: [] }, over);
      elevated = { junctionHeights: res.junctionHeights, kinds: st.kinds };
      const s = first.report;
      // the design heights against what the solve gave: the tallest and deepest station of every structure target
      const targetStats = { stations: 0, meanOffM: 0, worstOffM: 0 };
      b.strips.forEach((sp, si) => sp.st.forEach((x, i) => {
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
        steps: c.steps, grade: { violations: c.grade.violations, steepestPct: c.grade.steepestPct, steepest: c.grade.steepest }, curves: { violations: c.curves.violations }, clearance: c.clearance, ties: c.ties, solvedTrims, overhead: rec.overhead ?? null,
        bridgeHeadsAtJoins: { _doc: 'Joins where the road stands on a bridge or in a tunnel (tools/bake/frame/heights.ts bridgeHeadTies): the strip end keeps the tie of a structure cut at a map edge, so the structure stands at its height at its abutment.', count: heads.length, list: heads.map((h) => ({ strip: (b.strips[h.strip] as { id: string }).id, end: h.end })) }, lowerDeckStations: lowerDeck,
      };
      log(`[elevation] solved in ${s.rounds} rounds (${s.converged ? 'converged' : 'NOT converged'}, ${s.unknowns} unknowns, ${first.report.ms['total'] ?? 0} ms), ${res.unmet.length} limits given up; ${targetStats.stations} stations with a design height: mean ${targetStats.meanOffM} m off it, worst ${targetStats.worstOffM} m; structures ${Object.entries(rec.structureCounts).map(([k, n]) => `${n} ${k}`).join(', ')}; grades over the class limit ${c.grade.violations} (steepest ${c.grade.steepestPct} percent), curves ${c.curves.violations}, clearances short ${c.clearance.violations}; largest step at a joint ${c.steps.maxMismatchM} m; two runs differ by ${twoRuns} m`);
      check([
        { id: 'FRAME-08.no_steps', ok: c.steps.maxMismatchM < 0.01, detail: `largest height mismatch where strips meet: ${c.steps.maxMismatchM} m (${c.steps.joints} joints; the ${one.joined.length} joins of pilot roads with roads of the final road map are joints of the one lane model)` },
        { id: 'FRAME-09.elevation_same_twice', ok: twoRuns <= 1e-6, detail: `two solves of the same lane model differ by at most ${twoRuns} m` },
      ]);
      // the pilot's heights against the signed pilot bake (P2-243): every change over 0.5 m has its cause
      {
        const pe = one.pilotEdges;
        const exDiff = path.join(root, 'harness', 'data', 'pilot_height_changes.json');
        const diff = pilotHeightDiff(signed, b.strips.filter((sp) => pe.has(sp.edge) || (sp.edge.startsWith('node/') && sp.st.length > 0 && pointInRing(sp.st[Math.floor(sp.st.length / 2)] as P2, pilotGraph.outline))).map((sp) => ({ id: sp.id, edge: sp.edge, st: sp.st })), one.joined, offset, fs.existsSync(exDiff) ? readJson<{ explanations: DiffExplanation[] }>(exDiff).explanations : []);
        fs.mkdirSync(reportDir, { recursive: true });
        fs.writeFileSync(path.join(reportDir, 'pilot_height_diff.json'), JSON.stringify({ ...diff, signedBake: network.pilotBake }, null, 1) + '\n');
        const d = diff.stations;
        report['pilotHeights'] = { file: path.relative(root, path.join(reportDir, 'pilot_height_diff.json')), signedBake: network.pilotBake, strips: diff.strips, stations: d, overLimit: { limitM: diff.limitM, stations: diff.overLimit.stations, places: diff.overLimit.places, explained: diff.overLimit.explained, unexplained: diff.overLimit.unexplained }, planChanges: diff.planChanges.strips };
        log(`[pilot heights] against the signed pilot bake ${network.pilotBake}: ${diff.strips.sameStations} of ${diff.strips.now} pilot strips have the same stations (${diff.strips.otherStations} other stations, ${diff.strips.onlyNow} new, ${diff.strips.onlySigned} gone); ${d.compared} stations compared (${d.unmatched} unmatched): mean change ${d.meanAbsM} m, largest ${d.maxAbsM} m; ${Object.entries(d.bySize).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
        for (const p of diff.overLimit.list) log(`[pilot heights]   ${p.maxM} m at ${p.at[0]}, ${p.at[1]} (${p.stations} stations, ${p.worst.strip}: ${p.worst.signedM} to ${p.worst.nowM}): ${p.explainedBy ?? 'NOT EXPLAINED'}`);
        check([{ id: 'FRAME-07.pilot_heights', ok: diff.overLimit.unexplained === 0, detail: diff.overLimit.unexplained === 0 ? `every change of a pilot road's height over ${diff.limitM} m against the signed pilot bake has its cause (${diff.overLimit.places} places, ${diff.overLimit.stations} stations; ${d.compared} stations compared, mean change ${d.meanAbsM} m)` : `${diff.overLimit.unexplained} of ${diff.overLimit.places} places where a pilot road stands over ${diff.limitM} m off the signed pilot bake have no cause: ${diff.overLimit.list.filter((p) => p.explainedBy === null).slice(0, 5).map((p) => `${p.maxM} m at ${p.at[0]}, ${p.at[1]} (${p.worst.strip})`).join('; ')} (harness/reports/greytest/pilot_height_diff.json; explain each in harness/data/pilot_height_changes.json or mend it)` }]);
      }
      // every stretch, climb and crossing with its number (P2-192)
      {
        heightsOk = heightsReport({ strips: b.strips, kinds: st.kinds, checks: c, joins: [], offset, exceptions });
        Object.assign(heightsRec, heightsOk, { rails: { lines: (input.rails ?? []).length, bridges: (input.rails ?? []).filter((x) => x.bridge).length, crossings: res.crossings.rails.length, levelCrossings: res.crossings.levelCrossings }, solve: { rounds: s.rounds, converged: s.converged, givenUp: res.unmet.length } });
        // FINAL_MAP.md section 8 item 6: the tight curves of the main network, each with its radius as drawn and as built
        const edgeOfPiece = new Map<string, { edge: string; s0: number; s1: number }>();
        for (const e of one.graph.edges) for (const p of e.pieces) if (p.way.startsWith('frame/')) edgeOfPiece.set(p.way.replace(/^frame\//, ''), { edge: e.id, s0: p.s0, s1: p.s1 });
        heightsRec['tightCurves'] = {
          _doc: 'The pieces of the main network whose plan radius is under 0.9 of their class radius (main_network.json radiusOk false; FINAL_MAP.md section 8 item 6). designRadiusM: the centre line as drawn. builtRadiusM: the reference line of the built strip over the same stretch. None is redrawn by hand in this task: each is accepted with its measured radius, and the grey drives take every one that lies on their routes.',
          count: tightRoads.length,
          list: tightRoads.map((r) => {
            const at = edgeOfPiece.get(r.id);
            const radii = at ? b.strips.filter((sp) => sp.edge === at.edge).map((sp) => minPlanRadius(sp.st, at.s0, at.s1)).filter((v): v is number => v !== null) : [];
            return { id: r.id, name: r.name || r.osmName || '', cls: r.cls, level: r.level, designRadiusM: r.minRadiusM, builtRadiusM: radii.length ? Math.min(...radii) : null, built: at !== undefined, accepted: true };
          }),
        };
        const h = heightsOk;
        log(`[heights] ${h.grade.stretches} stretches: ${h.grade.over.count} over the brief's grade limits (${h.grade.over.explained} explained); steepest main ${h.grade.byKind.main.steepestPct}, ramp ${h.grade.byKind.ramp.steepestPct}, lane ${h.grade.byKind.lane.steepestPct} percent; ${h.climbs.count} climbs of 2 m or more; clearances short ${h.clearance.short.count} (${h.clearance.short.explained} explained)`);
      }
      // what the solve left open, and how much of it lies on the pilot's roads (the signed pilot bake had none)
      const onPilot = (name: string | undefined): boolean => name !== undefined && (one as OneGraph).pilotEdges.has((b.strips.find((sp) => sp.id === name) as { edge: string } | undefined)?.edge ?? '');
      const pilotFindings = c.findings.filter((x) => onPilot(x.strip));
      (report['elevation'] as Record<string, unknown>)['onPilotRoads'] = { _doc: 'Findings of the height checks on roads of the pilot\'s map data (the signed pilot bake had none).', count: pilotFindings.length, byKind: pilotFindings.reduce<Record<string, number>>((m, x) => ({ ...m, [x.kind]: (m[x.kind] ?? 0) + 1 }), {}), list: pilotFindings.slice(0, 60) };
      note('elevation.pilot_roads', pilotFindings.length === 0, `${pilotFindings.length} findings of the height checks on pilot roads${pilotFindings.length ? `: ${pilotFindings.slice(0, 6).map((x) => `${x.kind} ${x.strip} ${x.value} (${x.why})`).join('; ')}` : ''}`, 'P2-243: the signed pilot bake had none');
      note('elevation.solved', s.converged && res.unmet.length === 0, `the solve ${s.converged ? 'converged' : 'did not converge'} in ${s.rounds} rounds, ${res.unmet.length} limits given up${res.unmet.length ? `: ${res.unmet.slice(0, 6).map((u) => `${u.kind} ${r2(u.short)} m short on ${(b.strips[u.strip] as { id: string }).id}`).join(', ')}` : ''}`, 'grey test checks (slope, clear height)');
      note('elevation.grades_and_curves', c.grade.violations + c.curves.violations === 0, `${c.grade.violations} grades over the class limit (steepest ${c.grade.steepestPct} percent on ${c.grade.steepest?.strip ?? 'none'}), ${c.curves.violations} vertical curves under the class limit`, 'grey test checks (slope)');
      note('elevation.clearances', c.clearance.violations === 0, `${c.clearance.violations} clearances short (least headroom over a road ${c.clearance.minRoadM} m)`, 'grey test checks (clear height)');
    } else if (step === 'mesh') {
      if (!build || !elevated || !cityGraph) throw new Error('the mesh step needs the lanes and the elevation step before it');
      const m = await runMeshStep(ctx, build, elevated);
      meshed = m;
      report['mesh'] = { hash: m.rec.hash, counts: m.rec.counts, gates: m.rec.gates, overlap: m.checks.overlap, watertight: m.checks.watertight, ends: { stripEnds: m.checks.ends.stripEnds, joined: m.checks.ends.joined, explained: m.checks.ends.explained, unjoined: m.checks.ends.unjoined, floating: m.checks.ends.floating }, walls: { _doc: 'Walls clear of other roads (tools/bake/mesh/wallclear.ts): wall segments of the road mesh (cut and tunnel side walls, deck and fill edges) that stand in, or hang within 2 m over, the face of another road; a gate, must be 0. capped: wall segments the rule stopped at a road surface or left out.', conflicts: m.checks.walls.conflicts, tested: m.checks.walls.tested, capped: m.mesh.structures.wallsCapped, list: m.checks.walls.list }, paths: { _doc: 'Connecting lane paths of the junctions against the road faces (tools/bake/mesh/checks.ts): the length that lies on no road face, and the junctions with the most. A junction where roads of two levels meet (ROAD_RULES.md 21.23) shows here when its surface does not carry its paths.', ...m.checks.paths } };
      const hard = new Set(['MESH-05.same_twice', 'MESH-06.walls_clear', 'MESH-07.stacked_roads']);
      const st = m.checks.stacked;
      const b = build;
      const pieceName = (k: number): string => (b.strips[k] as { id: string } | undefined)?.id ?? `junction ${(b.junctions[k - b.strips.length] as { id: string } | undefined)?.id ?? k}`;
      (report['mesh'] as Record<string, unknown>)['junctionRoofs'] = m.mesh.structures.junctionRoofs;
      (report['mesh'] as Record<string, unknown>)['freeWalls'] = { _doc: 'Faces on the free edges of lowered and raised strips that the side walls passed over (tools/bake/mesh/freewalls.ts, P2-192): the ground stands at its own height beside such an edge, so without a face the player sees under the ground. Block metres in list.', ...m.mesh.structures.freeWalls };
      (report['mesh'] as Record<string, unknown>)['stacked'] = { _doc: 'Road faces of two pieces stacked 0.5 to 4 m over each other at one point (tools/bake/mesh/wallclear.ts checkStackedRoads): the upper one hangs in a car on the lower. A gate, must be 0 (MESH-07.stacked_roads; ROAD_RULES.md 21.24): a pair is a fault of the road map, mended in its repair table. World metres.', pairs: st.pairs, list: st.list.map((p) => ({ a: pieceName(p.a), b: pieceName(p.b), x: Math.round((p.x + offset.x) * 10) / 10, z: Math.round((p.z + offset.z) * 10) / 10, lowY: p.lowY, highY: p.highY })) };
      check(m.invariants.filter((r) => hard.has(r.id)).map((r) => ({ ...r, id: `FRAME-10.${r.id}` })));
      for (const r of m.invariants.filter((x) => !hard.has(x.id))) note(r.id, r.ok, r.detail, 'grey test checks');
      // bollards and gates where the access changes, and the buildings off the road faces just built (P2-042, P1-030)
      extras = runMeshExtras(city, b, osmBarriers, m, cityGraph);
      report['buildings'] = extras.record.buildings;
      const accRec = report['access'] as Record<string, unknown> | undefined;
      if (accRec) accRec['barriers'] = extras.record.barriers;
      check(extras.invariants.map((r) => ({ ...r, id: `FRAME-10.${r.id}` })));
    } else if (step === 'terrain') {
      if (!meshed || !one || !cityGraph || !ground) throw new Error('the terrain step needs the ground, the repair and the mesh step before it');
      // what stands on the pilot's map data first (the pilot stage's order): landmark pads and forecourts, the area
      // generator's parcels, the walkways; then one ground for the whole map, cut to every road
      content = await runContentGround(city, districts, meshed, cityGraph, ground);
      report['landmarks'] = content.record.landmarks;
      report['walkways'] = content.record.walkways;
      check(content.invariants.map((r) => ({ ...r, id: `FRAME-11.${r.id}` })));
      const t = await runTerrainStep(ctx, meshed, whole(), ground, content.pieces);
      grounded = t.ground;
      report['terrain'] = { hash: t.rec.hash, counts: t.rec.counts, gates: t.rec.gates, buildMs: t.rec.buildMs };
      const hard = new Set(['TERR-06.same_twice_in_time']);
      for (const r of t.invariants) {
        if (hard.has(r.id)) check([{ ...r, id: `FRAME-11.${r.id}`, ok: !/differ/.test(r.detail) || r.ok }]);
        else note(r.id, r.ok, r.detail, 'grey test checks');
      }
      landmarked = runContentMassing(city, content.placed, t.ground, ground);
      if (landmarked) check(landmarked.invariants.map((r) => ({ ...r, id: `FRAME-11.${r.id}` })));
    } else if (step === 'tiles') {
      if (!fg || !one || !cityGraph || !build || !meshed || !grounded || !ground || !laneChecks || !content) throw new Error('the tiles step needs the lanes, mesh and terrain steps before it');
      // the gate counts with their items: each 0 or explained (the pilot's entries and the frame's)
      const items = gateItems(one.graph, build, laneChecks, meshed.checks);
      const gateReport: GateReport = explainGates(items, readFrameGateFile(root));
      report['gates'] = gateReport;
      for (const l of gateLog(gateReport)) log(`[gates] ${l}`);
      check([gateInvariant(gateReport)].map((r) => ({ ...r, id: 'FRAME-12.gates' })));
      // the infrastructure kits with the railway, and the area generator's buildings, on the built ground
      const built = await runContentBuild(city, args.target, meshed, grounded, ground, one.graph, cityGraph, overhead, content);
      report['infra'] = built.record.infra;
      report['areas'] = built.record.areas;
      check(built.invariants.map((r) => ({ ...r, id: `FRAME-14.${r.id}` })));
      const res = writeFrameTiles({
        root, def, stage: args.target, origin, offset, build, meshed, ground: grounded, cityGraph, places: city.places, pilotBake: network.pilotBake, log,
        ...(landmarked ? { landmarks: { meshes: landmarked.meshes, pins: landmarked.pins, file: landmarked.file } } : {}),
        ...(extras ? { access: extras.barriers } : {}),
        infra: built.infra, ...(built.generated ? { generated: built.generated } : {}),
        design: { pieces: network.pieces as unknown as DesignPiece[], frameEdges: frameEdgeKeys },
      });
      report['tiles'] = res.record;
      report['laneLinks'] = res.record.laneMend;
      const pilotShaAfter = Object.fromEntries(pilotFiles.map((f) => [path.basename(f), sha(f)]));
      const same = Object.keys(pilotShaBefore).every((k) => pilotShaBefore[k] === pilotShaAfter[k]);
      report['oneBake'] = { _doc: 'One bake for the whole map (P2-243): every tile of the tile folder is written by this bake from one lane model, one height solve, one road mesh and one ground. tilesMerged and tilesCopied: tiles made from two bakes or taken from another bake; both 0. pilotStage: the stage whose 2D graph and map data fill the pilot outline, with the bake the final road map was checked against; its files are read, never written.', tiles: res.record.tiles, tilesMerged: res.record.merged, tilesCopied: res.record.fromPilot, pilotStage: { stage: def.joins, bakeHash: pilotIndex.bakeHash, files: pilotShaAfter, filesUnchangedByThisBake: same } };
      check([
        { id: 'FRAME-13.one_bake', ok: res.record.merged === 0 && res.record.fromPilot === 0 && same, detail: `all ${res.record.tiles} tiles are written by this bake: ${res.record.merged} merged from two bakes, ${res.record.fromPilot} copied from another bake; the ${def.joins} stage files it reads have the same sha256 before and after` },
        ...res.invariants.map((r) => ({ ...r, id: `FRAME-14.${r.id}` })),
      ]);
    }
  }
  if (report.steps.length) stepMs[report.steps[report.steps.length - 1] as string] = Math.round(clock.now() - tStep);
  // the edge layer (P2-193) belongs to the tiles just written: closures, exits, gates, backdrop strips, the map edge
  if (report.steps.includes('tiles')) {
    const e = bakeFrameEdges(root, log);
    report['roadUnderGround'] = e.summary['roadUnderGround'];
    report['groundGaps'] = e.summary['groundGaps'];
    report['seams'] = e.summary['seams'];
    report['edgeLeaks'] = e.summary['edgeLeaks'];
    // FINAL_MAP.md section 8 item 4: where a drawn ramp at ground level meets a small road (a lane mouth on a ramp foot):
    // a lane the design shuts has its closure there, an open one its junction
    {
      const SMALL = new Set(['residential', 'service', 'living_street', 'unclassified']);
      const byNode = new Map<number, typeof network.pieces>();
      for (const p of network.pieces) for (const k of [p.a, p.b]) {
        const list = byNode.get(k);
        if (list) list.push(p);
        else byNode.set(k, [p]);
      }
      const nodes = (network as unknown as { nodes: [number, number][] }).nodes;
      const feet: Record<string, unknown>[] = [];
      const seen = new Set<number>();
      for (const p of network.pieces) {
        const q = p as unknown as { id: string; src: string; pattern?: string; level: number; a: number; b: number };
        if (q.src === 'baked pilot' || q.level !== 0 || !/ramp/.test(q.pattern ?? '')) continue;
        for (const k of [q.a, q.b]) {
          const lanes = (byNode.get(k) ?? []).filter((o) => o !== p && SMALL.has((o as unknown as { cls: string }).cls)) as unknown as { id: string; cls: string; name: string; status: string }[];
          const at = nodes[k];
          if (!lanes.length || !at || seen.has(k)) continue;
          seen.add(k);
          const wx = at[0] * 1000 + offset.x;
          const wz = -at[1] * 1000 + offset.z;
          const site = e.layer.sites.map((s) => ({ s, d: Math.hypot(s.x - wx, s.z - wz) })).filter((o) => o.d < 30 && o.s.kind !== 'wall').sort((a, b) => a.d - b.d)[0];
          const jn = build ? build.junctions.map((j) => ({ j, d: Math.hypot(j.centre.x + offset.x - wx, j.centre.z + offset.z - wz) })).sort((a, b) => a.d - b.d)[0] : undefined;
          feet.push({ ramp: q.id, at: [r2(wx), r2(wz)], lanes: lanes.map((o) => `${o.id} (${o.cls}, ${o.status})`), closure: site ? { id: site.s.id, kind: site.s.kind, barrier: site.s.barrier, fromTheNodeM: Math.round(site.d * 10) / 10, stops: site.s.stops !== false } : null, nearestJunction: jn ? { id: jn.j.id, fromTheNodeM: Math.round(jn.d * 10) / 10, arms: jn.j.arms.length } : null });
        }
      }
      heightsRec['rampFeet'] = { _doc: 'Where a ramp drawn at ground level meets a small road at a node of the design (FINAL_MAP.md section 8 item 4: the Barapullah ramp feet at Sarai Kale Khan, the slips at Mehmaanpur). A lane the design shuts (backdrop) is closed at its mouth by the closure named here, so no junction is cut into the ramp; an open lane has its junction. World metres.', count: feet.length, list: feet };
    }
    // the lane graph of the tiles against the design's own reach (P2-193): a link the wrong way stops the bake; a
    // road the design reaches and the lanes do not is listed with what stands at its lane ends (edge_reach.json)
    type ModeRec = { parts: number; main: { km: number }; design: { parts: number; outsidePieces: number; outsideKm: number }; designMain: { pieces: number; notReached: { pieces: number; pieceKm: number; laneKm: number; byWhy: Record<string, { pieces: number; laneKm: number }> } }; byDesignOutside: { pieces: number; pieceKm: number }; shutInTheDesign: { reachedLanes: number; reachedKm: number; openMouths?: { count: number; byStatus: Record<string, number> } }; blocks: { all: number; reached: number }; outsideMainByCause?: { faults: number; byKind: Record<string, { groups: number; km: number }>; byCause: Record<string, { groups: number; km: number }> } };
    type ReachRec = { wrongWayLinks: { count: number; list: unknown[] }; modes: Record<string, ModeRec>; bareStubs?: { count: number } };
    const graph = e.summary['laneGraph'] as ReachRec;
    const built = e.summary['reach'] as ReachRec;
    const line = (r: ReachRec): string => Object.entries(r.modes).map(([m, v]) => `${m} ${v.designMain.notReached.pieces} of ${v.designMain.pieces} pieces (${v.designMain.notReached.pieceKm} km of road, ${v.designMain.notReached.laneKm} km of lanes)`).join(', ');
    const whys = (r: ReachRec): string => Object.entries(r.modes['car']?.designMain.notReached.byWhy ?? {}).sort((a, b) => b[1].laneKm - a[1].laneKm).slice(0, 4).map(([w, v]) => `${v.pieces} ${w}`).join(' | ');
    // a fault: a group of lanes outside the main part that holds a road of the design's main part and is neither beyond
    // an exit, a closed arm or the edge, nor at a road end listed by hand
    const none = (r: ReachRec): boolean => Object.values(r.modes).every((v) => (v.outsideMainByCause?.faults ?? v.designMain.notReached.pieces) === 0);
    const faults = (r: ReachRec): string => Object.entries(r.modes).map(([m, v]) => `${m} ${v.outsideMainByCause?.faults ?? '?'}`).join(', ');
    report['reach'] = {
      _doc: 'The reach of the built lanes against the design (harness/reports/greytest/edge_reach.json `laneGraph`: the roads the design leaves open, no barrier read; `reach`: every built lane with the barriers of the edge layer). design: the parts and the one-way stretches at exits and closed arms of final_network.json. notReached: pieces of the design\'s main part with a lane the walk does not reach.',
      laneGraph: Object.fromEntries(Object.entries(graph.modes).map(([m, v]) => [m, { design: v.design, faultGroups: v.outsideMainByCause?.faults ?? null, outsideByKind: v.outsideMainByCause?.byKind ?? null, mainKmOfLanes: v.main.km, designMainPieces: v.designMain.pieces, notReached: { pieces: v.designMain.notReached.pieces, pieceKm: v.designMain.notReached.pieceKm, laneKm: v.designMain.notReached.laneKm, byWhy: v.designMain.notReached.byWhy } }])),
      withBarriers: Object.fromEntries(Object.entries(built.modes).map(([m, v]) => [m, { design: v.design, faultGroups: v.outsideMainByCause?.faults ?? null, outsideByKind: v.outsideMainByCause?.byKind ?? null, mainKmOfLanes: v.main.km, notReached: { pieces: v.designMain.notReached.pieces, pieceKm: v.designMain.notReached.pieceKm, laneKm: v.designMain.notReached.laneKm, byWhy: v.designMain.notReached.byWhy }, byDesignOutside: v.byDesignOutside, shutInTheDesignReached: v.shutInTheDesign, blocks: v.blocks }])),
      bareStubs: built.bareStubs?.count ?? null,
    };
    check([{ id: 'FRAME-15.lane_links', ok: graph.wrongWayLinks.count === 0, detail: graph.wrongWayLinks.count === 0 ? 'no lane link of the tile set names a lane that arrives where the link stands (links the wrong way are turned when the tiles are written)' : `${graph.wrongWayLinks.count} lane links name a lane that arrives where the link stands: ${JSON.stringify(graph.wrongWayLinks.list.slice(0, 4))}` }]);
    note('FRAME-16.lane_graph_reach', none(graph), `the lane graph against the design, on the roads the design leaves open: ${Object.entries(graph.modes).map(([m, v]) => `${m} design ${v.design.parts} part and ${v.design.outsidePieces} one-way pieces by design`).join(', ')}; groups of lanes outside the main part that are faults (not by design, not at a listed road end): ${faults(graph)}; pieces of the design's main part with a lane not reached: ${line(graph)}${none(graph) ? '' : `; by cause (car): ${whys(graph)}`}`, 'P2-193 and the game\'s bake on the final road map (P2-213): edge_reach.json laneGraph lists every piece with its cause');
    const mouthsOf = (m: string): string => `${m} ${built.modes[m]?.shutInTheDesign.openMouths?.count ?? 0} (${Object.entries(built.modes[m]?.shutInTheDesign.openMouths?.byStatus ?? {}).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'})`;
    const gates = ((e.summary['counts'] as { mouthGates?: { built: number } }).mouthGates?.built ?? 0);
    (report['reach'] as Record<string, unknown>)['mouthGatesAdded'] = gates;
    note('FRAME-17.reach_with_barriers', none(built) && (built.bareStubs?.count ?? 0) === 0 && Object.values(built.modes).every((v) => (v.shutInTheDesign.openMouths?.count ?? 0) === 0), `with the barriers as built (${gates} gates added at mouths of shut roads with no closure listed): fault groups ${faults(built)}; not reached ${line(built)}; ${built.bareStubs?.count ?? 0} bare stubs; mouths of shut roads with no barrier across them: ${mouthsOf('car')}, ${mouthsOf('auto')}, ${mouthsOf('two_wheeler')}; lanes of such roads reached: car ${built.modes['car']?.shutInTheDesign.reachedKm ?? 0} km, auto ${built.modes['auto']?.shutInTheDesign.reachedKm ?? 0} km, two-wheeler ${built.modes['two_wheeler']?.shutInTheDesign.reachedKm ?? 0} km`, 'P2-193, P2-218: edge_reach.json reach');
    // a road the design shuts to a vehicle has something at its mouth that stops that vehicle (P2-218, ROAD_RULES.md
    // 22.6: a gate, or access posts that let the vehicles it allows through)
    const open = Object.entries(built.modes).filter(([, v]) => (v.shutInTheDesign.openMouths?.count ?? 0) > 0);
    check([{ id: 'FRAME-21.shut_mouths', ok: open.length === 0, detail: open.length === 0 ? 'every mouth where a car, an auto or a two-wheeler passes onto a road the design shuts to it has a gate or access posts across it' : `mouths with nothing across them: ${mouthsOf('car')}, ${mouthsOf('auto')}, ${mouthsOf('two_wheeler')}` }]);
    // the built lanes run the way the design says (P2-218, ROAD_RULES.md 21.5: one rule, tools/bake/roads/sense.mjs)
    const sense = e.summary['direction'] as { differ: number; pieces: number; carriagewayOfAPair: number; list: { id: string; built: string; design: string }[] };
    check([{ id: 'FRAME-22.built_sense', ok: sense.differ === 0, detail: sense.differ === 0 ? `the lanes of all ${sense.pieces} drivable pieces of the design run the way the design says (${sense.carriagewayOfAPair} two-way pieces are one carriageway of a pair)` : `${sense.differ} of ${sense.pieces} drivable pieces have lanes that differ from the design's direction: ${sense.list.slice(0, 6).map((q) => `${q.id} ${q.design}, built ${q.built}`).join('; ')}` }]);
  }
  if (heightsOk) {
    const t = report['terrain'] as { gates?: { seamMismatches?: number; groundAboveRoad?: number; groundGapMaxM?: number } } | undefined;
    const tiles = report['tiles'] as { bakeHash?: string; groundYield?: unknown } | undefined;
    const m = report['mesh'] as { junctionRoofs?: unknown; freeWalls?: { lowered?: number; raised?: number; onJunctions?: number; addedM?: number; maxStepM?: number; wallEdges?: number; fromSides?: number }; walls?: { conflicts?: number }; stacked?: { pairs?: number } } | undefined;
    const under = report['roadUnderGround'] as { points?: number } | undefined;
    const gapsRec = report['groundGaps'] as { points?: number; siteCount?: number; areaM2?: number; missingTiles?: string[]; cellM?: number; inside?: number } | undefined;
    const lanesRec = report['lanes'] as { edgeSteps?: { steps: number; slivers: number; worstStepM: number } } | undefined;
    const out = {
      _doc: 'Heights of the grey test (P2-192, tools/bake/frame/heightsreport.ts, written by npm run bake -- frame): every stretch of the frame lane model against the brief\'s grade limits (main roads 6 percent, ramps 8, lanes 12), every climb of 2 m or more, the crossings of two levels (5.5 m over a road, 6.5 over rail, 5 in a tunnel), the joins with the pilot (0.15 m), the ground (0.22 m in 25 m, 0.8 m in 100 m, no step over 0.3 m between cells), and the gates that read the built tiles: roads under the ground, walls in roads, stacked roads, tile seams. An item with `exception` is explained in harness/data/height_exceptions.json; ok is false while one is open. World metres.',
      bake: { frame: tiles?.bakeHash ?? null, pilot: network.pilotBake, draft: network.draft }, limits: HEIGHT_LIMITS,
      ok: heightsOk.ok && (under?.points ?? 1) === 0 && (gapsRec?.points ?? 1) === 0 && (gapsRec?.missingTiles?.length ?? 1) === 0,
      ...heightsRec,
      built: {
        _doc: 'Read from the built tiles and meshes. roadUnderGround: road faces over 5 cm under the ground with no roof (4 m grid of every tile). tileSeams: ground seams between tiles. groundYield: ground lowered under another bake\'s roads (nothing since P2-243: one bake). junctionRoofs: junctions under a tunnel roof. edgeSteps: road edge steps over 0.3 m outside a 1 in 10 taper.',
        roadUnderGround: under ?? null, groundGaps: gapsRec ? { _doc: 'Points of a 0.5 m grid inside the map edge with no drawn face or no collider face under them (tools/bake/frame/groundgaps.ts; gate FRAME-19.ground_gaps, must be 0).', points: gapsRec.points ?? null, sites: gapsRec.siteCount ?? null, areaM2: gapsRec.areaM2 ?? null, tileSquaresWithNoTile: gapsRec.missingTiles?.length ?? null, gridPointsInside: gapsRec.inside ?? null } : null, tileSeams: t?.gates?.seamMismatches ?? null, groundAboveRoad: t?.gates?.groundAboveRoad ?? null, groundGapMaxM: t?.gates?.groundGapMaxM ?? null,
        groundYield: tiles?.groundYield ?? null, junctionRoofs: m?.junctionRoofs ?? null, freeWalls: m?.freeWalls ? { wallEdges: m.freeWalls.wallEdges ?? null, fromSideWalls: m.freeWalls.fromSides ?? null, wallsAdded: m.freeWalls.lowered ?? null, fillFacesAdded: m.freeWalls.raised ?? null, onJunctions: m.freeWalls.onJunctions ?? null, addedM: m.freeWalls.addedM ?? null, highestStepM: m.freeWalls.maxStepM ?? null } : null, wallsInRoads: m?.walls?.conflicts ?? null, stackedRoads: m?.stacked?.pairs ?? null, edgeSteps: lanesRec?.edgeSteps ? { steps: lanesRec.edgeSteps.steps, slivers: lanesRec.edgeSteps.slivers, worstStepM: lanesRec.edgeSteps.worstStepM } : null,
      },
    };
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(path.join(reportDir, 'heights.json'), JSON.stringify(out, null, 1) + '\n');
    log(`[heights] ${path.relative(root, path.join(reportDir, 'heights.json'))}: ${out.ok ? 'ok' : 'open items'}`);
  }
  // no road face under the ground (P2-192, OWNER_EYE): the count over the written tiles is a gate
  if (report.steps.includes('tiles')) {
    const u = report['roadUnderGround'] as { points: number; tiles: number; list: { tile: string; points: number }[] } | undefined;
    const n = u?.points ?? -1;
    check([{ id: 'FRAME-18.road_under_ground', ok: n === 0, detail: n === 0 ? 'no road face of the tile set lies more than 0.05 m under the ground with no roof over it (4 m grid of every tile)' : `${n} road points lie more than 0.05 m under the ground with no roof over them, in ${u?.tiles ?? 0} tiles (${(u?.list ?? []).slice(0, 6).map((t) => `${t.tile} ${t.points}`).join(', ')}): the ground was not cut or filled to the road` }]);
  }
  // no ground gap inside the map edge (P2-192, found by the fly pass of P2-200): the same read of the written tiles
  if (report.steps.includes('tiles')) {
    const g = report['groundGaps'] as { points: number; siteCount: number; areaM2: number; missingTiles: string[]; sites: { at: [number, number]; points: number; missing: string }[] } | undefined;
    const n = g ? g.points + g.missingTiles.length : -1;
    check([{ id: 'FRAME-19.ground_gaps', ok: n === 0, detail: n === 0 ? 'every point inside the map edge has a drawn face and a collider face under it (0.5 m grid of every tile; faces within 0.05 m count)' : `${g?.points ?? '?'} grid points inside the map edge have no drawn face or no collider under them, in ${g?.siteCount ?? '?'} sites (${g?.areaM2 ?? '?'} m2; ${(g?.sites ?? []).slice(0, 6).map((s) => `${s.at[0]}, ${s.at[1]}: ${s.points} points, ${s.missing}`).join('; ')}), ${g?.missingTiles.length ?? '?'} tile squares with no tile` }]);
  }
  // see-through seams (P2-231, tile/seams.ts): the count over the written tiles may not pass the recorded count
  // (harness/data/seam_baseline.json; the target is 0, each mend lowers the file's number)
  if (report.steps.includes('tiles')) {
    const sm = report['seams'] as { pairs: number; siteCount: number; sites: { at: [number, number]; pairs: number; low: string; high: string; stepM: number }[] } | undefined;
    const baseFile = path.join(root, 'harness', 'data', 'seam_baseline.json');
    const base = fs.existsSync(baseFile) ? readJson<{ pairs: number; places: number }>(baseFile) : { pairs: 0, places: 0 };
    const n = sm?.pairs ?? -1;
    const ok = n >= 0 && n <= base.pairs && (sm?.siteCount ?? 0) <= base.places;
    check([{ id: 'FRAME-20.seams', ok, detail: ok ? (n === 0 ? 'no see-through seam in the tile set (0.25 m grid of the lowest surface of every tile; steps of 0.3 m or more need a face between)' : `${n} seam pairs in ${sm?.siteCount} places, not over the recorded ${base.pairs} pairs in ${base.places} places (harness/data/seam_baseline.json; the target is 0)`) : `${n} seam pairs in ${sm?.siteCount ?? '?'} places, over the recorded ${base.pairs} pairs in ${base.places} places (${(sm?.sites ?? []).slice(0, 6).map((q) => `${q.at[0]}, ${q.at[1]}: ${q.pairs} pairs ${q.low} | ${q.high} ${q.stepM} m`).join('; ')}): a step of the surface has no face between its two sides` }]);
  }
  // no way off the world (P2-241, frame/edgewall.ts): every point of the map edge line a car stands on has a wall or
  // a barrier of the edge layer across it
  if (report.steps.includes('tiles')) {
    const l = report['edgeLeaks'] as { open: number; drivable: number; openM: number; placeCount: number; places: { from: [number, number]; lenM: number }[] } | undefined;
    const n = l?.open ?? -1;
    check([{ id: 'FRAME-23.edge_leaks', ok: n === 0, detail: n === 0 ? `every one of the ${l?.drivable ?? 0} drivable points of the map edge line (2 m apart) has a wall or a barrier across it` : `${n} drivable points of the map edge line (${l?.openM ?? '?'} m in ${l?.placeCount ?? '?'} places: ${(l?.places ?? []).slice(0, 6).map((p) => `${p.from[0]}, ${p.from[1]} ${p.lenM} m`).join('; ')}) have no wall or barrier across them: a car drives off the world there` }]);
  }
  finish();
  log(`[frame] whole bake in ${((clock.now() - t0) / 1000).toFixed(1)} s (${Object.entries(stepMs).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')} s); ${findings.length} open findings for the later grey test tasks; report ${path.relative(root, reportFile)}`);
  return report;
}

/** A road of the main network with its plan radius check (main_network.json `roads`). */
interface TightRoad {
  id: string;
  name: string;
  osmName?: string;
  cls: string;
  level: number;
  minRadiusM: number;
  radiusOk: boolean;
}

/** A railway line of the design (main_network.json `rail`): km from India Gate, x east, y north. */
export interface DesignRail {
  name: string;
  osmWay: string;
  level: 'ground' | 'elevated' | 'underground';
  pts: [number, number][];
}

/** The design's railway lines as the elevation solve reads them (block metres): elevated is a bridge, underground a tunnel. */
export function frameRails(lines: readonly DesignRail[]): RailLine[] {
  const seen = new Map<string, number>();
  return lines.filter((l) => l.pts.length >= 2).map((l, i) => {
    // one id per line: a way the design holds in several pieces gets "#<part>" (as the pilot's own rail lines do)
    const base = `rail/${l.osmWay || i}`;
    const k = seen.get(base) ?? 0;
    seen.set(base, k + 1);
    return {
    id: k === 0 ? base : `${base}#${k}`, name: l.name, pts: l.pts.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 })),
    layer: l.level === 'elevated' ? 1 : l.level === 'underground' ? -1 : 0, bridge: l.level === 'elevated', tunnel: l.level === 'underground',
    };
  });
}
