// The pilot's issue map on the current bake (P2-245): re-checks the pilot's R-STITCH-07 and R-ROAD-04 issues on the
// last one bake (frame/pilotrecheck.ts), writes the result into the pilot's health.json (`oneBakeRecheck`, and the
// counts: an end the one bake joined moves from `explained` to `joinedInOneBake`) and draws
// harness/reports/map/issues_pilot.png again, so its legend shows the counts of health.json. Runs at the end of every
// frame bake (main.ts) and by hand: `node tools/bake/sources/pilotissues.ts`. Applies only when the frame bake was
// made on this pilot bake (frame_bake.json network.pilotBake = health.json tiles bakeHash) or on a pilot bake with the
// same roads (the road lock of P2-121, harness/data/pilot_roads.json: a rebake of buildings keeps the road files);
// else the picture is drawn from the pilot alone. Idempotent: the counts come from issues.json every time, never from the last counts.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import type { FinalNetwork } from '../frame/network.ts';
import { ROAD_FILES, roadLock, type RoadRecord } from '../frame/roadlock.ts';
import { recheckOneway, recheckStitch, type DesignClosure, type OneBakeJoins, type OnewayRecheck, type PilotEdge, type StitchRecheck } from '../frame/pilotrecheck.ts';
import type { BlockGraph } from '../graph/build.ts';
import { blockFrame, type LayoutFile } from '../layout/placement.ts';
import { classifyIssues, issuesSvg, type OverrideOutcomeRecord } from '../repair/render.ts';
import type { Issue } from '../rules/types.ts';
import { writePicture } from './graphinput.ts';

export const PILOT_HEALTH = 'harness/reports/map/health.json';
export const PILOT_ISSUES = 'harness/reports/map/issues.json';
export const FRAME_REPORT = 'harness/reports/greytest/frame_bake.json';
export const NETWORK = 'harness/design/map/roads/final_network.json';

export interface PilotIssuesResult {
  applied: boolean;
  why: string;
  counts: Record<string, number>;
  stitch: StitchRecheck | null;
  oneway: OnewayRecheck | null;
  pictures: string[];
}

interface Health {
  stage?: string;
  block?: string;
  counts?: Record<string, unknown>;
  overrides?: { records?: OverrideOutcomeRecord[] };
  repair?: { files?: { graph?: string; picture?: string[] } };
  tiles?: { record?: { bakeHash?: string } };
  oneBakeRecheck?: unknown;
}

interface FrameReport {
  network?: { pilotBake?: string };
  tiles?: { bakeHash?: string };
  oneGraph?: { joins?: OneBakeJoins['joins']; joinFit?: { stubs?: OneBakeJoins['stubs']; merged?: OneBakeJoins['merged'] } };
}

const readJson = <T>(f: string): T => JSON.parse(fs.readFileSync(f, 'utf8')) as T;

/**
 * Whether a pilot bake with another tile hash still has the roads of the signed bake the frame bake was made on (the
 * road lock, P2-121: a rebake of buildings, plots or planting keeps the road files byte for byte). The road files
 * stand beside the repaired graph; access.json in the pilot's tile folder.
 */
function sameRoads(root: string, signed: string, bakeHash: string, graphRel: string): boolean {
  const recordFile = path.join(root, 'harness', 'data', 'pilot_roads.json');
  if (!fs.existsSync(recordFile)) return false;
  const dir = path.dirname(path.join(root, graphRel));
  const sha = (f: string): string => (fs.existsSync(f) ? createHash('sha256').update(fs.readFileSync(f)).digest('hex') : '');
  const files = Object.fromEntries(ROAD_FILES.map((f) => [f, sha(f === 'access.json' ? path.join(root, 'game', 'world', 'tiles', f) : path.join(dir, f))]));
  return roadLock(readJson<RoadRecord>(recordFile), signed, bakeHash, files).ok;
}

export async function refreshPilotIssueMap(root: string, log: (l: string) => void, files: { health?: string; issues?: string; frame?: string; network?: string } = {}): Promise<PilotIssuesResult> {
  const healthFile = path.join(root, files.health ?? PILOT_HEALTH);
  const issuesFile = path.join(root, files.issues ?? PILOT_ISSUES);
  const frameFile = path.join(root, files.frame ?? FRAME_REPORT);
  const health = readJson<Health>(healthFile);
  const issues = readJson<{ issues: Issue[] }>(issuesFile).issues;
  const graphRel = health.repair?.files?.graph;
  if (!health.counts || !graphRel) throw new Error(`${path.relative(root, healthFile)} has no repair step: bake the pilot first`);
  const graph = readJson<BlockGraph & { edges: PilotEdge[] }>(path.join(root, graphRel));
  const overrides = health.overrides?.records ?? [];
  // the pilot's own counts first: issues.json must be the bake of health.json
  const own = classifyIssues(issues, { overrides }).counts;
  const c = health.counts as Record<string, number>;
  const stale = ([['repairedAuto', own.auto], ['fixedByOverrides', own.fixedByHand], ['repairsSwitchedOff', own.keptByHand], ['leftOpen', own.open], ['highImpactOpen', own.highOpen], ['explained', own.explained - (c['joinedInOneBake'] ?? 0)]] as [string, number][]).filter(([k, v]) => c[k] !== v);
  if (stale.length) throw new Error(`${path.relative(root, issuesFile)} is not the bake of ${path.relative(root, healthFile)}: ${stale.map(([k, v]) => `${k} ${c[k]} there, ${v} in the issues`).join(', ')}`);
  const pilotBake = health.tiles?.record?.bakeHash ?? null;
  const frame = fs.existsSync(frameFile) ? readJson<FrameReport>(frameFile) : null;
  let why: string;
  let joinedIds: Set<string> | undefined;
  let stitch: StitchRecheck | null = null;
  let oneway: OnewayRecheck | null = null;
  if (!frame) why = `no frame bake report (${path.relative(root, frameFile)})`;
  else if (!pilotBake || (frame.network?.pilotBake !== pilotBake && !sameRoads(root, frame.network?.pilotBake ?? '', pilotBake, graphRel))) why = `the frame bake was made on pilot bake ${frame.network?.pilotBake ?? 'unknown'}, health.json is bake ${pilotBake ?? 'unknown'}`;
  else if (!frame.oneGraph?.joins) why = 'the frame bake report has no join record (oneGraph.joins)';
  else {
    why = `frame bake ${frame.tiles?.bakeHash ?? 'unknown'} on pilot bake ${pilotBake}`;
    const net = readJson<FinalNetwork & { closures?: DesignClosure[] }>(path.join(root, files.network ?? NETWORK));
    const joins: OneBakeJoins = { joins: frame.oneGraph.joins, stubs: frame.oneGraph.joinFit?.stubs ?? [], merged: frame.oneGraph.joinFit?.merged ?? [] };
    stitch = recheckStitch(issues, joins, graph.edges, net.pieces, net.closures ?? []);
    oneway = recheckOneway(issues, graph.edges, net.pieces);
    joinedIds = new Set(stitch.closed.map((x) => x.issue));
  }
  const after = classifyIssues(issues, { overrides, joined: joinedIds }).counts;
  const counts = { ...c, explained: after.explained, joinedInOneBake: after.joined };
  health.counts = counts;
  health.oneBakeRecheck = stitch && oneway
    ? {
      _doc: 'The pilot\'s issues re-checked on the last one bake (P2-245, tools/bake/frame/pilotrecheck.ts, written by tools/bake/sources/pilotissues.ts after each frame bake). stitch: every R-STITCH-07 road end at the pilot outline; an end a road of the final road map goes on from (a join, a stub taken onto its junction, or a merge with a join beside it) is closed and counted in counts.joinedInOneBake, not in explained; open lists the ends still dead ends, each a known spot with its place (world metres) and reason. oneway: every R-ROAD-04 one-way road held against the final road map\'s direction (ROAD_RULES.md 21.5): same, reversed, two-way in the design, not in the design.',
      frameBake: frame?.tiles?.bakeHash ?? null, pilotBake, stitch, oneway,
    }
    : { applied: false, why };
  fs.writeFileSync(healthFile, JSON.stringify(health, null, 2) + '\n');
  // issues.json is in world metres (repair/engine.ts issueRecords adds the block offset), the graph in block metres
  const districts = readJson<LayoutFile>(path.join(root, 'harness', 'data', 'districts.json'));
  const off = blockFrame(districts, health.block ?? 'centre').offset;
  const local = issues.map((i) => ({ ...i, x: i.x - off.x, z: i.z - off.z }));
  const pictures = await writePicture(root, 'harness/reports/map/issues_pilot.png', issuesSvg(graph, local, { overrides, joined: joinedIds }), 2400);
  const applied = !!stitch;
  log(`[issues] ${applied ? `R-STITCH-07 on the one bake (${why}): ${stitch?.checked} checked, ${stitch?.joined} joined and closed (${Object.entries(stitch?.byWay ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}), ${stitch?.open.length} still dead ends (known spots); R-ROAD-04: ${oneway?.roads} roads, ${oneway?.pieces} design pieces, ${oneway?.same} the same way, ${oneway?.reversed} reversed, ${oneway?.twoWayInDesign} two-way in the design, ${oneway?.notInDesign} not in it` : `pilot alone: ${why}`}`);
  log(`[issues] legend = health.json counts: repaired ${after.auto}, fixed by hand ${after.fixedByHand}, switched off ${after.keptByHand}, explained ${after.explained}, joined in the one bake ${after.joined}, left open ${after.open} (high impact ${after.highOpen}); wrote ${pictures.join(', ')}`);
  return { applied, why, counts, stitch, oneway, pictures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  try {
    const r = await refreshPilotIssueMap(root, (l) => console.log(l));
    for (const o of r.stitch?.open ?? []) console.log(`[issues]   known spot ${o.node} ${o.name} at world ${Math.round(o.x)}, ${Math.round(o.z)}: ${o.reason}`);
  } catch (e) {
    console.log(`[issues] failed: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  }
}
