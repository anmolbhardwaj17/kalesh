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
import type { RailLine } from '../elevation/crossings.ts';
import { overheadHeights } from '../elevation/overhead.ts';
import { solveBlockElevation } from '../elevation/solve.ts';
import { readStructures } from '../elevation/structures.ts';
import { holdPilotGround, warpedGround } from '../frame/ground.ts';
import { checkJoins, pilotAnchors, stationTargets } from '../frame/heights.ts';
import type { PilotLaneData } from '../frame/heights.ts';
import type { DesignPiece } from '../frame/designreach.ts';
import type { JoinSpot } from '../frame/lanelinks.ts';
import { buildFrameGraph } from '../frame/network.ts';
import { growRing, ringNecks } from '../frame/outline.ts';
import type { CentreLine, FinalNetwork, FrameGraph } from '../frame/network.ts';
import { HEIGHT_LIMITS, cellSteps, heightsReport, minPlanRadius } from '../frame/heightsreport.ts';
import type { HeightException, HeightsReport } from '../frame/heightsreport.ts';
import { groundNoise, noisePoints } from '../groundnoise.ts';
import { pointInRing } from '../geom.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import type { P2 } from '../geom.ts';
import type { EdgeAccess } from '../graph/access.ts';
import type { BlockGraph, GraphEdge } from '../graph/build.ts';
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
import { checkEdgeSteps } from '../roads/edgesteps.ts';
import { checkLaneModel } from '../roads/lanechecks.ts';
import { buildLaneModel, giveWaySolved } from '../roads/network.ts';
import type { LaneBuild, LaneModelInput } from '../roads/network.ts';
import { CATALOGUE } from '../rules/catalogue.ts';
import type { LandmarkGround } from '../terrain/collect.ts';
import type { TileIndex } from '../tile/tilesout.ts';
import { decodeContent } from '../tile/codec.ts';
import type { TileContent } from '../tile/codec.ts';
import { writeElevation } from './elevationio.ts';
import { bakeFrameEdges } from './frameedges.ts';
import { writeFrameTiles } from './frametiles.ts';
import { padGeoBox, readGlo30File, readStageGround } from './ground.ts';
import { writeLanes } from './lanesio.ts';
import { runMeshStep, runTerrainStep } from './meshstage.ts';
import { loadSources } from './pinfile.ts';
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
/** The frame ground and the pilot ground may differ by this much where they meet (m). */
const SEAM_TOL_M = 0.02;

const clock = (globalThis as unknown as { performance: { now(): number } }).performance;
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const sha = (file: string): string => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A stage box in block metres: its geo box's four corners projected round the block origin (main.ts boxMetres). */
function planBox(plan: StagePlan): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const proj = projector(plan.origin);
  const b = plan.box;
  const pts = [proj.toWorld(b.north, b.west), proj.toWorld(b.north, b.east), proj.toWorld(b.south, b.west), proj.toWorld(b.south, b.east)];
  return { minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) };
}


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
  // the pilot's heights file must be the bake its tiles came from (P2-192): a stale elevation.json (the test kit put an
  // older whole bake's stage files back on 2026-11-16) gives every join a height its pilot road does not have
  {
    const cache = new Map<string, TileContent | null>();
    const tileAt = (x: number, z: number): TileContent | null => {
      const id = `${Math.floor(x / 250)}_${Math.floor(z / 250)}`;
      if (!cache.has(id)) {
        const f = path.join(pilotTiles, `${id}.ktl`);
        cache.set(id, fs.existsSync(f) ? decodeContent(new Uint8Array(fs.readFileSync(f))) : null);
      }
      return cache.get(id) ?? null;
    };
    let tested = 0;
    let off = 0;
    let worst = 0;
    let worstAt = '';
    for (const a of anchors.values()) {
      if (a.kind !== 'strip') continue;
      const wx = a.x + offset.x;
      const wz = a.z + offset.z;
      let best = Infinity;
      let dy = 0;
      for (const [dx, dz] of [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3]] as const) {
        const t = tileAt(wx + dx, wz + dz);
        if (!t) continue;
        for (const l of t.lanes ?? []) {
          if (l.kind !== 'lane') continue;
          for (let i = 0; i + 2 < l.pts.length; i += 3) {
            const d = Math.hypot((l.pts[i] as number) + t.origin[0] - wx, (l.pts[i + 2] as number) + t.origin[2] - wz);
            if (d < best) {
              best = d;
              dy = (l.pts[i + 1] as number) + t.origin[1] - a.h;
            }
          }
        }
      }
      if (best > 4) continue;
      tested++;
      if (Math.abs(dy) > 0.25) off++;
      if (Math.abs(dy) > worst) {
        worst = Math.abs(dy);
        worstAt = a.node;
      }
    }
    const agree = tested > 0 && off === 0;
    check([{ id: 'FRAME-01.pilot_heights_agree', ok: agree, detail: agree ? `the ${def.joins} heights file gives every road end at the outline the height its tile has (${tested} ends, largest difference ${Math.round(worst * 1000) / 1000} m)` : `${off} of ${tested} ${def.joins} road ends at the outline stand at another height in elevation.json than in the tiles (worst ${Math.round(worst * 100) / 100} m at ${worstAt}): the stage files are not the bake the tiles came from; run \`npm run bake -- ${def.joins}\`` }]);
  }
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
  let rails: RailLine[] = [];
  let tightRoads: TightRoad[] = [];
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
      // the ground against the one ground limits over the whole frame (P2-192): change in 25 m and 100 m with the
      // landform removed, and steps or seams between neighbouring 25 m cells
      {
        const pts = noisePoints(mapEdge, 180);
        const noise = groundNoise((x, z) => g.at(x, z), pts);
        // the same measure per square kilometre: where the ground is rougher than the limits
        const byKm = new Map<string, P2[]>();
        for (const p of pts) {
          const key = `${Math.floor((p.x + offset.x) / 1000)}_${Math.floor((p.z + offset.z) / 1000)}`;
          const list = byKm.get(key);
          if (list) list.push(p);
          else byKm.set(key, [p]);
        }
        const kms: { km: [number, number]; points: number; in25M: number; in100M: number; meanHeightM: number }[] = [];
        for (const [key, list] of byKm) {
          if (list.length < 8) continue;
          const n = groundNoise((x, z) => g.at(x, z), list);
          const [kx, kz] = key.split('_').map(Number) as [number, number];
          kms.push({ km: [kx, kz], points: n.n, in25M: n.step25, in100M: n.step100, meanHeightM: Math.round((list.reduce((a, p) => a + g.at(p.x, p.z), 0) / list.length) * 10) / 10 });
        }
        const rough = kms.filter((k) => k.in25M > HEIGHT_LIMITS.ground.in25M || k.in100M > HEIGHT_LIMITS.ground.in100M).sort((a, b) => b.in25M - a.in25M || a.km[0] - b.km[0] || a.km[1] - b.km[1]);
        const steps = cellSteps(g, (x, z) => pointInRing({ x, z }, mapEdge), offset, HEIGHT_LIMITS.ground.cellStepM);
        heightsRec['ground'] = {
          _doc: 'The one ground of the whole frame (game space, inside the map edge). noise: the change in 25 m and in 100 m with the landform over 200 m removed (tools/bake/groundnoise.ts, points every 180 m). cellSteps: how far a 25 m cell stands off the line between its two neighbours, doubled (a slope has none; a step or a seam of d metres shows as d), limit 0.3 m. seamWithThePilotM: the frame ground against the pilot ground along the pilot outline.',
          noise: { points: noise.n, in25M: noise.step25, in100M: noise.step100, limits: HEIGHT_LIMITS.ground, ok: noise.step25 <= HEIGHT_LIMITS.ground.in25M && noise.step100 <= HEIGHT_LIMITS.ground.in100M },
          noiseBySquareKm: { _doc: 'The same measure in every square kilometre of world space with 8 points or more (km: the square from km[0] to km[0] + 1 km east and km[1] to km[1] + 1 km south of the world origin). over: the squares over a limit, roughest first.', squares: kms.length, over: rough.length, list: rough.slice(0, 60) },
          cellSteps: { limitM: HEIGHT_LIMITS.ground.cellStepM, ...steps }, seamWithThePilotM: Math.round(seam * 1000) / 1000, rangeM: [r2(g.stats.min), r2(g.stats.max)],
        };
        log(`[ground] the frame inside the map edge: ${noise.step25} m in 25 m, ${noise.step100} m in 100 m (${noise.n} points, limits ${HEIGHT_LIMITS.ground.in25M} and ${HEIGHT_LIMITS.ground.in100M}); cells off the line of their neighbours by over ${HEIGHT_LIMITS.ground.cellStepM} m: ${steps.over} of ${steps.cells} (worst ${steps.worstM} m)`);
        note('ground.noise', noise.step25 <= HEIGHT_LIMITS.ground.in25M && noise.step100 <= HEIGHT_LIMITS.ground.in100M && steps.over === 0, `the frame ground changes ${noise.step25} m in 25 m and ${noise.step100} m in 100 m, ${steps.over} cells step over ${HEIGHT_LIMITS.ground.cellStepM} m (worst ${steps.worstM} m)`, 'P2-192 heights.json ground');
      }
      check([{ id: 'FRAME-02.ground_seam', ok: seam <= SEAM_TOL_M, detail: `the frame ground and the pilot ground differ by at most ${Math.round(seam * 1000) / 1000} m along the pilot outline (${samples} points, limit ${SEAM_TOL_M} m)` }]);
    } else if (step === 'graph') {
      const main = readJson<{ centreLines: CentreLine[]; rail?: DesignRail[]; roads?: TightRoad[] }>(design('main_network.json'));
      tightRoads = (main.roads ?? []).filter((r) => r.radiusOk === false);
      // the railway lines of the design (P2-192): the solve keeps the clear heights at them, through railBridgeLevel
      rails = frameRails(main.rail ?? []);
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
      // road edges as one surface (owner 2026-11-16): no edge step over 0.3 m outside a 1 in 10 taper, no sliver under 0.5 m
      const es = checkEdgeSteps(build.strips, build.joints);
      const toWorld = <T extends { x: number; z: number }>(e: T): T => ({ ...e, x: r2(e.x + offset.x), z: r2(e.z + offset.z) });
      (report['lanes'] as Record<string, unknown>)['edgeSteps'] = { _doc: 'Road edges that read as one surface (tools/bake/roads/edgesteps.ts): steps: the carriageway edge moves sideways by more than 0.3 m faster than 1 in 10 along a strip, or the edges of two strips miss each other by more than 0.3 m at their joint; slivers: a lane under 0.5 m wide for more than 3 m that is not tapering to nothing. World metres. Must be 0, or each explained.', steps: es.steps, slivers: es.slivers, worstStepM: es.worstStepM, alongStrips: es.list.filter((x) => x.where === 'along').length, atJoints: es.list.filter((x) => x.where === 'joint').length, list: es.list.slice(0, 120).map(toWorld), sliverList: es.sliverList.slice(0, 60).map(toWorld) };
      note('lanes.edge_steps', es.steps + es.slivers === 0, `${es.steps} road edge steps over 0.3 m outside a 1 in 10 taper (${es.list.filter((x) => x.where === 'along').length} along strips, ${es.list.filter((x) => x.where === 'joint').length} at joints, worst ${es.worstStepM} m), ${es.slivers} slivers under 0.5 m`, 'P2-193 road step and sliver check; the lane model (frame_bake.json lanes.edgeSteps lists each)');
      note('lanes.zones', c.zones.withoutGoreOrNose + c.zones.endsOffCentreLine === 0, `${c.zones.withoutGoreOrNose} split zones without a gore or nose, ${c.zones.endsOffCentreLine} off a branch centre line`, 'grey test checks');
      note('lanes.widths', c.widths.tooNarrow === 0, `${c.widths.tooNarrow} lanes under their width limit`, 'grey test checks');
    } else if (step === 'elevation') {
      if (!fg || !repaired || !build || !ground) throw new Error('the elevation step needs the ground and the lanes step before it');
      const g = ground;
      const input = elevationInput(build, repaired, (x, z) => g.at(x, z));
      input.targets = stationTargets(build, fg.targets);
      input.rails = rails;
      input.underpasses = readDesignedUnderpasses(root, def.block);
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
      // junction cuts that cannot share a height until the road map is mended (height_exceptions.json, kind beside)
      const exFile0 = path.join(root, 'harness', 'data', 'height_exceptions.json');
      input.beside = { skip: (fs.existsSync(exFile0) ? readJson<{ exceptions: HeightException[] }>(exFile0).exceptions : []).filter((x) => x.kind === 'beside').flatMap((x) => x.strips) };
      const first = solveBlockElevation(input);
      const before = build.strips.map((s) => s.st.map((st) => st.h));
      const res = solveBlockElevation(input);
      let twoRuns = 0;
      build.strips.forEach((s, si) => s.st.forEach((st, i) => (twoRuns = Math.max(twoRuns, Math.abs(st.h - ((before[si] as number[])[i] as number))))));
      const c = checkElevation(build.strips, build.joints, input.junctions, res);
      const st = readStructures({ strips: build.strips, joints: build.joints, junctions: input.junctions, junctionHeights: res.junctionHeights, tunnels: res.tunnels, crossings: res.crossings, pairSamples: res.pairSamples, water: [], ties: input.ties ?? [], ground: input.ground });
      const over = overheadHeights({ strips: build.strips, junctions: input.junctions.map((j, ji) => ({ ...j, id: (build!.junctions[ji] as { id: string }).id })), junctionHeights: res.junctionHeights, rails, metro: [], footBridges: [], water: [], ground: input.ground, railEmbankment: RAIL_EMBANKMENT_M, underpasses: input.underpasses });
      const solvedTrims = giveWaySolved(build, st.kinds);
      if (solvedTrims.stations > 0) {
        const model = laneModelFile(build, def.block, args.target);
        lanesHash = laneModelHash(model);
        writeLanes(root, plan, reportDir, model, laneGraph(build, def.block, offset), lanesLayer(build, def.block, offset, origin));
      }
      const file = elevationFile(build.strips, build.junctions.map((j) => j.id), res, st, rails, def.block, args.target, lanesHash, over);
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
      // every stretch, climb, crossing and join with its number (P2-192)
      {
        const exFile = path.join(root, 'harness', 'data', 'height_exceptions.json');
        const exceptions = fs.existsSync(exFile) ? readJson<{ exceptions: HeightException[] }>(exFile).exceptions : [];
        heightsOk = heightsReport({ strips: build.strips, kinds: st.kinds, checks: c, joins, offset, exceptions });
        Object.assign(heightsRec, heightsOk, { rails: { lines: rails.length, bridges: rails.filter((x) => x.bridge).length, crossings: res.crossings.rails.length, levelCrossings: res.crossings.levelCrossings }, solve: { rounds: s.rounds, converged: s.converged, givenUp: res.unmet.length } });
        // FINAL_MAP.md section 8 item 6: the tight curves of the main network, each with its radius as drawn and as built
        const edgeOfPiece = new Map<string, { edge: string; s0: number; s1: number }>();
        for (const e of repaired.edges) for (const p of e.pieces) edgeOfPiece.set(p.way.replace(/^frame\//, ''), { edge: e.id, s0: p.s0, s1: p.s1 });
        heightsRec['tightCurves'] = {
          _doc: 'The pieces of the main network whose plan radius is under 0.9 of their class radius (main_network.json radiusOk false; FINAL_MAP.md section 8 item 6). designRadiusM: the centre line as drawn. builtRadiusM: the reference line of the built strip over the same stretch. None is redrawn by hand in this task: each is accepted with its measured radius, and the grey drives take every one that lies on their routes.',
          count: tightRoads.length,
          list: tightRoads.map((r) => {
            const at = edgeOfPiece.get(r.id);
            const radii = at ? build!.strips.filter((sp) => sp.edge === at.edge).map((sp) => minPlanRadius(sp.st, at.s0, at.s1)).filter((v): v is number => v !== null) : [];
            return { id: r.id, name: r.name || r.osmName || '', cls: r.cls, level: r.level, designRadiusM: r.minRadiusM, builtRadiusM: radii.length ? Math.min(...radii) : null, built: at !== undefined, accepted: true };
          }),
        };
        const h = heightsOk;
        log(`[heights] ${h.grade.stretches} stretches: ${h.grade.over.count} over the brief's grade limits (${h.grade.over.explained} explained); steepest main ${h.grade.byKind.main.steepestPct}, ramp ${h.grade.byKind.ramp.steepestPct}, lane ${h.grade.byKind.lane.steepestPct} percent; ${h.climbs.count} climbs of 2 m or more; clearances short ${h.clearance.short.count} (${h.clearance.short.explained} explained); joins over ${HEIGHT_LIMITS.joinStepM} m: ${h.joins.over} of ${h.joins.count}`);
      }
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
      (report['mesh'] as Record<string, unknown>)['junctionRoofs'] = m.mesh.structures.junctionRoofs;
      (report['mesh'] as Record<string, unknown>)['freeWalls'] = { _doc: 'Faces on the free edges of lowered and raised strips that the side walls passed over (tools/bake/mesh/freewalls.ts, P2-192): the ground stands at its own height beside such an edge, so without a face the player sees under the ground. Block metres in list.', ...m.mesh.structures.freeWalls };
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
      // where a frame road starts on a pilot road end, with the pilot junction that swallowed the end (lane links, P2-193)
      const spots: JoinSpot[] = fg.joins.map((j) => ({ x: j.x + offset.x, z: j.z + offset.z, junction: anchors.get(j.pilotNode)?.junction ?? null }));
      const design = { pieces: network.pieces as unknown as DesignPiece[], pilotStrips: readJson<{ strips: { edge: string }[] }>(pilotFiles[1] as string).strips.map((x) => x.edge), frameEdges: new Map(repaired.edges.map((e) => [e.id, e.pieces.map((p) => p.way.replace(/^frame\//, ''))])) };
      const res = writeFrameTiles({ root, def, stage: args.target, offset, build, meshed, ground: grounded, pilotTiles, pilotIndex, log, spots, design });
      report['tiles'] = res.record;
      const pilotShaAfter = Object.fromEntries(pilotFiles.map((f) => [path.basename(f), sha(f)]));
      const same = Object.keys(pilotShaBefore).every((k) => pilotShaBefore[k] === pilotShaAfter[k]);
      const pilotIndexAfter = readJson<TileIndex>(path.join(pilotTiles, 'index.json'));
      report['pilot'] = {
        stage: def.joins, bakeHash: pilotIndex.bakeHash, files: pilotShaAfter, filesUnchangedByThisBake: same, tileFolderUnchangedByThisBake: pilotIndexAfter.bakeHash === pilotIndex.bakeHash,
        tilesCopiedByteForByte: res.record.fromPilot - res.record.laneMend.pilotTilesWithANewHeader - res.record.laneMend.pilotTilesWithLinkPathsAdded, tilesWithMendedLaneLinksOnly: res.record.laneMend.pilotTilesWithANewHeader, tilesWithLinkPathsAdded: res.record.laneMend.pilotTilesWithLinkPathsAdded, tilesMergedWithFrameContent: res.record.merged, pilotLanesKeptInMergedTiles: res.pilotLanesKept, laneLinksAcrossTheOutline: res.record.laneLinks,
      };
      report['laneLinks'] = res.record.laneMend;
      check([
        { id: 'FRAME-13.pilot_untouched', ok: same && pilotIndexAfter.bakeHash === pilotIndex.bakeHash && res.pilotLanesKept, detail: `the ${def.joins} lane model, lane graph, heights and graph files have the same sha256 before and after, its tile folder is still bake ${pilotIndexAfter.bakeHash}; ${res.record.fromPilot - res.record.laneMend.pilotTilesWithANewHeader - res.record.laneMend.pilotTilesWithLinkPathsAdded} pilot tiles copied byte for byte, ${res.record.laneMend.pilotTilesWithANewHeader} with mended lane links in a new header and the same arrays, ${res.record.laneMend.pilotTilesWithLinkPathsAdded} written again with link paths added or bollard lines taken out, ${res.record.merged} merged with every pilot lane, mesh and collider kept` },
        { id: 'FRAME-14.tiles', ok: res.record.skipped.length === 0, detail: res.record.skipped.length === 0 ? `all ${res.record.tiles} tiles written (${res.record.frameOnly} frame, ${res.record.merged} merged, ${res.record.fromPilot} pilot); bake hash ${res.record.bakeHash}` : `${res.record.skipped.length} tiles skipped: ${res.record.skipped.slice(0, 3).map((x) => `${x.id} ${x.reason}`).join('; ')}` },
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
        _doc: 'Read from the built tiles and meshes. roadUnderGround: road faces over 5 cm under the ground with no roof (frame and pilot tiles, 4 m grid). tileSeams: ground seams between tiles. groundYield: ground lowered under the other bake\'s roads along the pilot outline. junctionRoofs: junctions under a tunnel roof. edgeSteps: road edge steps over 0.3 m outside a 1 in 10 taper.',
        roadUnderGround: under ?? null, groundGaps: gapsRec ? { _doc: 'Points of a 0.5 m grid inside the map edge with no drawn face or no collider face under them (tools/bake/frame/groundgaps.ts; gate FRAME-19.ground_gaps, must be 0).', points: gapsRec.points ?? null, sites: gapsRec.siteCount ?? null, areaM2: gapsRec.areaM2 ?? null, tileSquaresWithNoTile: gapsRec.missingTiles?.length ?? null, gridPointsInside: gapsRec.inside ?? null } : null, tileSeams: t?.gates?.seamMismatches ?? null, groundAboveRoad: t?.gates?.groundAboveRoad ?? null, groundGapMaxM: t?.gates?.groundGapMaxM ?? null,
        groundYield: tiles?.groundYield ?? null, junctionRoofs: m?.junctionRoofs ?? null, freeWalls: m?.freeWalls ? { wallEdges: m.freeWalls.wallEdges ?? null, fromSideWalls: m.freeWalls.fromSides ?? null, wallsAdded: m.freeWalls.lowered ?? null, fillFacesAdded: m.freeWalls.raised ?? null, onJunctions: m.freeWalls.onJunctions ?? null, addedM: m.freeWalls.addedM ?? null, highestStepM: m.freeWalls.maxStepM ?? null } : null, wallsInRoads: m?.walls?.conflicts ?? null, stackedRoads: m?.stacked?.pairs ?? null, edgeSteps: lanesRec?.edgeSteps ? { steps: lanesRec.edgeSteps.steps, slivers: lanesRec.edgeSteps.slivers, worstStepM: lanesRec.edgeSteps.worstStepM } : null,
      },
    };
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(path.join(reportDir, 'heights.json'), JSON.stringify(out, null, 1) + '\n');
    log(`[heights] ${path.relative(root, path.join(reportDir, 'heights.json'))}: ${out.ok ? 'ok' : 'open items'}`);
  }
  // no road face under the ground (P2-192, OWNER_EYE): the count over the written tiles, frame and pilot, is a gate
  if (report.steps.includes('tiles')) {
    const u = report['roadUnderGround'] as { points: number; tiles: number; list: { tile: string; points: number }[] } | undefined;
    const n = u?.points ?? -1;
    check([{ id: 'FRAME-18.road_under_ground', ok: n === 0, detail: n === 0 ? 'no road face of the tile set lies more than 0.05 m under the ground with no roof over it (4 m grid of every tile, frame and pilot)' : `${n} road points lie more than 0.05 m under the ground with no roof over them, in ${u?.tiles ?? 0} tiles (${(u?.list ?? []).slice(0, 6).map((t) => `${t.tile} ${t.points}`).join(', ')}): the ground was not cut or filled to the road` }]);
  }
  // no ground gap inside the map edge (P2-192, found by the fly pass of P2-200): the same read of the written tiles
  if (report.steps.includes('tiles')) {
    const g = report['groundGaps'] as { points: number; siteCount: number; areaM2: number; missingTiles: string[]; sites: { at: [number, number]; points: number; missing: string }[] } | undefined;
    const n = g ? g.points + g.missingTiles.length : -1;
    check([{ id: 'FRAME-19.ground_gaps', ok: n === 0, detail: n === 0 ? 'every point inside the map edge has a drawn face and a collider face under it (0.5 m grid of every tile, frame and pilot; faces within 0.05 m count)' : `${g?.points ?? '?'} grid points inside the map edge have no drawn face or no collider under them, in ${g?.siteCount ?? '?'} sites (${g?.areaM2 ?? '?'} m2; ${(g?.sites ?? []).slice(0, 6).map((s) => `${s.at[0]}, ${s.at[1]}: ${s.points} points, ${s.missing}`).join('; ')}), ${g?.missingTiles.length ?? '?'} tile squares with no tile` }]);
  }
  // see-through seams (P2-231, tile/seams.ts): the count over the written tiles may not pass the recorded count
  // (harness/data/seam_baseline.json; the target is 0, each mend lowers the file's number)
  if (report.steps.includes('tiles')) {
    const sm = report['seams'] as { pairs: number; siteCount: number; sites: { at: [number, number]; pairs: number; low: string; high: string; stepM: number }[] } | undefined;
    const baseFile = path.join(root, 'harness', 'data', 'seam_baseline.json');
    const base = fs.existsSync(baseFile) ? readJson<{ pairs: number; places: number }>(baseFile) : { pairs: 0, places: 0 };
    const n = sm?.pairs ?? -1;
    const ok = n >= 0 && n <= base.pairs && (sm?.siteCount ?? 0) <= base.places;
    check([{ id: 'FRAME-20.seams', ok, detail: ok ? (n === 0 ? 'no see-through seam in the tile set (0.25 m grid of the lowest surface of every tile, frame and pilot; steps of 0.3 m or more need a face between)' : `${n} seam pairs in ${sm?.siteCount} places, not over the recorded ${base.pairs} pairs in ${base.places} places (harness/data/seam_baseline.json; the target is 0)`) : `${n} seam pairs in ${sm?.siteCount ?? '?'} places, over the recorded ${base.pairs} pairs in ${base.places} places (${(sm?.sites ?? []).slice(0, 6).map((q) => `${q.at[0]}, ${q.at[1]}: ${q.pairs} pairs ${q.low} | ${q.high} ${q.stepM} m`).join('; ')}): a step of the surface has no face between its two sides` }]);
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
  return lines.filter((l) => l.pts.length >= 2).map((l, i) => ({
    id: `rail/${l.osmWay || i}`, name: l.name, pts: l.pts.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 })),
    layer: l.level === 'elevated' ? 1 : l.level === 'underground' ? -1 : 0, bridge: l.level === 'elevated', tunnel: l.level === 'underground',
  }));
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
