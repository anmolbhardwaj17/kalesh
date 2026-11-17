// The tile set of the one bake (P2-243; the frame stage's tile folder): every tile of the whole map written once,
// by one tile writer (sources/tilestage.ts), from one lane model, one road mesh and one ground. No tile is copied
// from another bake and none is merged from two. Before the tiles are cut the lane links are mended by rule
// (frame/lanelinks.ts: links the wrong way, turn-backs where a divided road stops, joins listed by hand) and the
// design's access is applied (frame/openroads.ts: lanes the final road map leaves open are opened and the lines of
// bollards that shut them are taken out of the bollard mesh). The files side of tools/bake/frame/; called by
// framestage.ts.
import fs from 'node:fs';
import path from 'node:path';
import { lanePieceIndex } from '../frame/designreach.ts';
import type { DesignPiece } from '../frame/designreach.ts';
import { mendLinks } from '../frame/lanelinks.ts';
import type { LinkLane } from '../frame/lanelinks.ts';
import { accessFix, LINE_REACH_M, withoutBollardLines } from '../frame/openroads.ts';
import type { P2 } from '../geom.ts';
import type { Place } from '../layout/gate.ts';
import type { BarrierPlacement } from '../mesh/barriers.ts';
import type { RepairedGraph } from '../repair/engine.ts';
import type { InvariantResult } from '../report/health.ts';
import { laneGraph } from '../roads/laneout.ts';
import type { LaneBuild } from '../roads/network.ts';
import type { SourceMesh } from '../tile/cutter.ts';
import { lanePieces } from '../tile/lanes.ts';
import type { LanePiece } from '../tile/lanes.ts';
import type { Shell } from '../tile/shells.ts';
import type { TilesRecord } from '../tile/tilesout.ts';
import type { WorldPin } from '../tile/write.ts';
import type { FrameStageDef } from './framestage.ts';
import type { runMeshStep, runTerrainStep } from './meshstage.ts';
import { runTileStep } from './tilestage.ts';

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

export interface FrameTilesInput {
  root: string;
  def: FrameStageDef;
  stage: string;
  origin: { lat: number; lon: number };
  offset: P2;
  build: LaneBuild;
  meshed: { input: Awaited<ReturnType<typeof runMeshStep>>['input']; mesh: Awaited<ReturnType<typeof runMeshStep>>['mesh'] };
  ground: Awaited<ReturnType<typeof runTerrainStep>>['ground'];
  /** The one graph with the pilot outline as its outline: footprints, and where the pins of named places stand. */
  cityGraph: RepairedGraph;
  places: readonly Place[];
  /** The bake of the pilot stage whose 2D graph this bake was built from (the final road map names it). */
  pilotBake: string;
  landmarks?: { meshes: readonly SourceMesh[]; pins: readonly WorldPin[]; file: unknown };
  access?: { mesh: SourceMesh | null; placements: readonly BarrierPlacement[] };
  infra?: { meshes: readonly SourceMesh[]; file: unknown };
  generated?: { shells: readonly Shell[]; placements: ReadonlyMap<string, readonly { module: string; xforms: readonly number[]; data: readonly number[] }[]>; lines: number };
  log: (line: string) => void;
  /** The design, for the rules that need to know which roads it leaves open (the turn-back rule, the access). */
  design?: { pieces: DesignPiece[]; frameEdges: ReadonlyMap<string, readonly string[]> };
}

export interface FrameTilesRecord {
  dir: string;
  bakeHash: string;
  tiles: number;
  /** Tiles by how they were written: all by the one bake; none copied from another bake, none merged from two (P2-243). */
  frameOnly: number;
  merged: number;
  fromPilot: number;
  bytes: number;
  /** Lane links mended by rule over the whole tile set (tools/bake/frame/lanelinks.ts). */
  laneMend: { _doc: string; wrongWayLinksTurned: number; wrongWayLinksDropped: number; listedJoins: number; listedJoinPaths: number; turnBacksAdded: number; lanesChanged: number; designAccess: { _doc: string; lanesOpened: number; pathsOpened: number; byMode: Record<string, number>; bollardLinesAt: number; bollardTrianglesOut: number; barrierLinesOut: number; at: [number, number][] }; turned: string[][]; linkPaths: { id: string; from: string; to: string; at: string }[] };
  /** Ground lowered under another bake's roads: nothing, since one ground is cut to every road (kept for the reports that read it). */
  groundYield: { _doc: string; tiles: number; vertices: number; triangles: number; colliderVertices: number; maxDropM: number; left: number; list: string[] };
  stats: TilesRecord['stats'];
  shells: TilesRecord['shells'];
  colliders: TilesRecord['colliders'];
  deck: TilesRecord['deck'];
  ms: Record<string, number>;
  skipped: { id: string; reason: string }[];
  hashFile: string;
}

/** Writes the tile folder of the one bake. */
export function writeFrameTiles(s: FrameTilesInput): { record: FrameTilesRecord; invariants: InvariantResult[] } {
  const dir = s.def.tiles ?? path.join('game', 'world', 'tiles_frame');
  const lanes: LanePiece[] = lanePieces(laneGraph(s.build, s.def.block, s.offset), s.meshed.input.strips, s.offset);
  // which lanes the design leaves open to a car (the turn-back rule): the design piece of every lane piece
  let open: ((id: string) => boolean) | null = null;
  let designPieceOf: Int32Array | null = null;
  if (s.design) {
    const d = s.design;
    const pieceOf = lanePieceIndex(lanes.map((l) => ({ id: l.id, kind: l.kind, pts: l.pts as number[], layer: l.layer ?? 0 })) as never, d.pieces, { strips: s.build.strips.map((x) => x.edge), frameEdges: d.frameEdges, offset: s.offset });
    const usable = new Set<string>();
    lanes.forEach((l, i) => {
      const p = d.pieces[pieceOf[i] as number];
      if (!p || ((p.status === 'open' || p.status === 'drive') && p.access?.['car'] !== false)) usable.add(l.id);
    });
    open = (id) => usable.has(id);
    designPieceOf = pieceOf;
  }
  // joins listed by hand, one per site (roads/grey_repairs.json): what no rule mends
  const repairsFile = path.join(s.root, s.def.design, 'grey_repairs.json');
  const listed = fs.existsSync(repairsFile) ? (readJson<{ joins?: { from: [number, number]; to: [number, number]; reason: string }[] }>(repairsFile).joins ?? []) : [];
  const mend = mendLinks(lanes as unknown as LinkLane[], open, listed);
  if (mend.listedNotFound.length) throw new Error(`grey_repairs.json: ${mend.listedNotFound.length} listed joins found no lane: ${mend.listedNotFound.join('; ')}`);
  for (const l of lanes) {
    const c = mend.changed.get(l.id);
    if (!c) continue;
    l.next = c.next;
    if (c.back !== undefined && l.back !== undefined) l.back = c.back;
  }
  const count = lanes.length;
  // a link path is filed in the tile of the lane it serves
  const tileOfLane = new Map(lanes.map((l) => [l.id, l.tile]));
  for (const b of mend.bridges) {
    lanes.push({ id: b.id, kind: 'path', of: b.of, part: 0, cls: b.cls, widthM: b.widthM, layer: b.layer, next: [b.to], junction: b.junction, turn: b.id.startsWith('jt') ? 'turn_back' : b.id.startsWith('jr') ? 'listed' : 'join', stop: false, modes: b.modes, pts: b.pts, tile: tileOfLane.get(b.with) as string } as LanePiece);
  }
  // the design's access wins (frame/openroads.ts): lanes and junction paths shut to a vehicle on roads the design
  // leaves open to it are opened, and the lines of bollards that shut them are taken out
  const fix = s.design && designPieceOf
    ? accessFix(lanes as unknown as LinkLane[], (i, dm) => {
      const p = i < count ? s.design?.pieces[designPieceOf?.[i] as number] : undefined;
      return p ? (p.status === 'open' || p.status === 'drive') && p.access?.[dm] !== false : null;
    })
    : { modes: new Map<string, string[]>(), points: [] as [number, number][], opened: { lanes: 0, paths: 0, byMode: {} as Record<string, number> } };
  for (const l of lanes) {
    const m = fix.modes.get(l.id);
    if (m) l.modes = m as never;
  }
  const blockPoints = fix.points.map((p) => [p[0] - s.offset.x, p[1] - s.offset.z] as [number, number]);
  const bollards = s.access?.mesh ? withoutBollardLines({ ...s.access.mesh, pos: [...s.access.mesh.pos], nrm: [...s.access.mesh.nrm], idx: [...s.access.mesh.idx] }, blockPoints) : null;
  const placements = (s.access?.placements ?? []).filter((p) => !blockPoints.some((q) => p.posts.some((post) => Math.hypot(post[0] - q[0], post[1] - q[1]) < LINE_REACH_M)));
  const linesOut = (s.access?.placements.length ?? 0) - placements.length;
  const res = runTileStep({
    root: s.root, out: dir, stage: s.stage, block: s.def.block, origin: s.origin, offset: s.offset, outline: s.cityGraph.outline, lanes: s.build, meshed: s.meshed, ground: s.ground, repaired: s.cityGraph,
    places: s.places, only: null, log: s.log, lanePieces: lanes,
    ...(s.landmarks ? { landmarks: s.landmarks } : {}),
    ...(s.access ? { access: { meshes: bollards && bollards.mesh.idx.length ? [bollards.mesh as SourceMesh] : [], placements } } : {}),
    ...(s.infra ? { infra: s.infra } : {}),
    ...(s.generated ? { generated: s.generated } : {}),
  });
  const index = readJson<{ bakeHash: string; tiles: { id: string }[]; bytes: { total: number } }>(path.join(s.root, dir, 'index.json'));
  const hashFile = s.def.tilesHash;
  fs.writeFileSync(path.join(s.root, hashFile), JSON.stringify({ _doc: 'The bake hash of the frame tile set (the stage\'s tile folder, index.json bakeHash) that the repo expects: the whole map written by one bake (P2-243), with the pilot bake whose 2D graph it was built from. Written by a whole `npm run bake -- frame`.', stage: s.stage, bakeHash: index.bakeHash, pilotBake: s.pilotBake, tiles: index.tiles.length, bytes: index.bytes.total }, null, 1) + '\n');
  const endAt = (id: string): string => {
    const l = lanes.find((x) => x.id === id);
    return l ? `${Math.round(l.pts[l.pts.length - 3] as number)}, ${Math.round(l.pts[l.pts.length - 1] as number)}` : '';
  };
  const laneMend: FrameTilesRecord['laneMend'] = {
    _doc: 'Lane links mended by rule before the tiles are cut (tools/bake/frame/lanelinks.ts), over the lanes of the one lane model. turned: a link that named a lane arriving at its place (the one lane of a narrow street meeting a two-lane section) now names the lanes that leave there, [lane, wrong, right...]. linkPaths: turn-backs where a carriageway of a divided road reaches a junction with no way on for a car (jt...), and the joins listed by hand in roads/grey_repairs.json (jr...). There is no join between two bakes to mend (P2-243).',
    wrongWayLinksTurned: mend.turned.length, wrongWayLinksDropped: mend.dropped.length, listedJoins: listed.length, listedJoinPaths: mend.bridges.filter((b) => b.id.startsWith('jr')).length, turnBacksAdded: mend.bridges.filter((b) => b.id.startsWith('jt')).length, lanesChanged: mend.changed.size,
    designAccess: { _doc: 'The design\'s access wins (tools/bake/frame/openroads.ts): lanes and junction paths the lane model shuts to a car, an auto or a two-wheeler on roads the final road map leaves open to it are opened (their modes), and the lines of bollards that shut such a path to cars or autos are taken out of the bollard mesh before the tiles are cut, drawn and solid (at: the lane ends they stood at, world x and z).', lanesOpened: fix.opened.lanes, pathsOpened: fix.opened.paths, byMode: fix.opened.byMode, bollardLinesAt: fix.points.length, bollardTrianglesOut: bollards?.triangles ?? 0, barrierLinesOut: linesOut, at: fix.points },
    turned: mend.turned.slice(0, 400), linkPaths: mend.bridges.map((b) => ({ id: b.id, from: b.from, to: b.to, at: endAt(b.from) })),
  };
  s.log(`[tiles] design access: ${fix.opened.lanes} lanes and ${fix.opened.paths} junction paths opened (${Object.entries(fix.opened.byMode).map(([k, v]) => `${k} ${v}`).join(', ')}); bollards taken out at ${fix.points.length} lane ends: ${bollards?.triangles ?? 0} triangles of ${linesOut} lines`);
  s.log(`[tiles] lane links: ${mend.turned.length} wrong-way links turned (${mend.dropped.length} dropped), ${laneMend.turnBacksAdded} turn-backs and ${laneMend.listedJoinPaths} listed joins added`);
  const r = res.record;
  const record: FrameTilesRecord = {
    dir: r.dir, bakeHash: r.bakeHash, tiles: index.tiles.length, frameOnly: index.tiles.length, merged: 0, fromPilot: 0, bytes: index.bytes.total, laneMend,
    groundYield: { _doc: 'Ground of one bake lowered under the roads of another (tools/bake/frame/groundyield.ts until P2-243). The whole map is one bake now: one ground is cut to every road, no tile is merged, nothing yields.', tiles: 0, vertices: 0, triangles: 0, colliderVertices: 0, maxDropM: 0, left: 0, list: [] },
    stats: r.stats, shells: r.shells, colliders: r.colliders, deck: r.deck, ms: r.ms, skipped: r.skipped, hashFile,
  };
  s.log(`[tiles] ${record.tiles} tiles in ${record.dir}, every one written by this bake (0 copied, 0 merged); ${(record.bytes / 1048576).toFixed(1)} MB; ${record.skipped.length} skipped; bake hash ${record.bakeHash}`);
  return { record, invariants: res.invariants };
}
