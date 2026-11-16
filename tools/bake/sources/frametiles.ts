// The tile set of the frame bake (P2-191, P2-193): the frame's own tiles, the pilot's tiles and the merged tiles along
// the pilot outline, written to the stage's tile folder. Before they are written the lane links of both bakes are
// mended by rule (frame/lanelinks.ts) and the design's access is applied (frame/openroads.ts). The pilot's own tile
// folder is never changed. The files side of tools/bake/frame/; called by framestage.ts.
import fs from 'node:fs';
import path from 'node:path';
import { lanePieceIndex } from '../frame/designreach.ts';
import type { DesignPiece } from '../frame/designreach.ts';
import { mendLinks, patchLaneLinks, readTileLanes } from '../frame/lanelinks.ts';
import type { JoinSpot, LinkChange, LinkLane } from '../frame/lanelinks.ts';
import { mergeTiles, renameFrameLanes } from '../frame/merge.ts';
import { accessFix, dropBollards, LINE_REACH_M } from '../frame/openroads.ts';
import type { P2 } from '../geom.ts';
import { hashText } from '../graph/checks.ts';
import { laneGraph } from '../roads/laneout.ts';
import type { LaneBuild } from '../roads/network.ts';
import { decodeContent, encodeT1, tileBadVertices } from '../tile/codec.ts';
import { snap } from '../tile/cutter.ts';
import { lanePieces } from '../tile/lanes.ts';
import type { LanePiece } from '../tile/lanes.ts';
import type { TileIndex } from '../tile/tilesout.ts';
import { TILE_MARGIN_M, bakeTiles, bytesHash } from '../tile/write.ts';
import type { TileRecord } from '../tile/write.ts';
import type { FrameStageDef } from './framestage.ts';
import type { runMeshStep, runTerrainStep } from './meshstage.ts';

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

export interface FrameTilesInput {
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
  /** Where a frame road starts on a pilot road end, world metres (lane links across the outline). */
  spots?: readonly JoinSpot[];
  /** The design, for the rules that need to know which roads it leaves open (the turn-back rule). */
  design?: { pieces: DesignPiece[]; pilotStrips: readonly string[]; frameEdges: ReadonlyMap<string, readonly string[]> };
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
  /** Lane links mended by rule over the whole tile set (tools/bake/frame/lanelinks.ts). */
  laneMend: { _doc: string; wrongWayLinksTurned: number; wrongWayLinksDropped: number; joinsLinked: number; linkPathsAdded: number; listedJoins: number; listedJoinPaths: number; turnBacksAdded: number; lanesChanged: number; pilotTilesWithANewHeader: number; pilotTilesWithLinkPathsAdded: number; designAccess: { _doc: string; lanesOpened: number; pathsOpened: number; byMode: Record<string, number>; bollardLinesAt: number; bollardTrianglesOut: number; tilesWithBollardsOut: number; at: [number, number][] }; turned: string[][]; joined: [string, string, number][]; linkPaths: { id: string; from: string; to: string; at: string }[] };
  /** Ground lowered under the other bake's roads in merged tiles (P2-192, frame/groundyield.ts). */
  groundYield: { _doc: string; tiles: number; vertices: number; triangles: number; colliderVertices: number; maxDropM: number; left: number; list: string[] };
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

/** The changed links and modes of a tile's own lanes, set in place. */
function applyChanges(lanes: { id: string; next: string[]; back?: string[]; modes?: string[] }[], changed: ReadonlyMap<string, LinkChange>): void {
  for (const l of lanes) {
    const c = changed.get(l.id);
    if (!c) continue;
    l.next = c.next;
    if (c.back !== undefined && l.back !== undefined) l.back = c.back;
    if (c.modes) l.modes = c.modes;
  }
}

/** Writes the frame tile folder: the frame's own tiles, the pilot's tiles, and the merged tiles along the pilot outline. */
export function writeFrameTiles(s: FrameTilesInput): { record: FrameTilesRecord; pilotLanesKept: boolean } {
  const dir = path.join(s.root, s.def.tiles ?? path.join('game', 'world', 'tiles_frame'));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.ktl') || f === 'index.json') fs.rmSync(path.join(dir, f), { force: true });
  const lanes: LanePiece[] = renameFrameLanes(lanePieces(laneGraph(s.build, s.def.block, s.offset), s.meshed.input.strips, s.offset));
  // lane links mended by rule over both bakes' lanes (frame/lanelinks.ts): links the wrong way, joins with other lane
  // counts, link paths where a frame road starts on a pilot junction box. The pilot's own tile folder is not changed.
  const frameIds = new Set(lanes.map((l) => l.id));
  const pilotLanes: LinkLane[] = [];
  const tileOfLane = new Map(lanes.map((l) => [l.id, l.tile]));
  for (const prec of s.pilotIndex.tiles) {
    const own = readTileLanes(new Uint8Array(fs.readFileSync(path.join(s.pilotTiles, prec.file))));
    for (const l of own) tileOfLane.set(l.id, prec.id);
    pilotLanes.push(...own);
  }
  // which lanes the design leaves open to a car (the turn-back rule): the design piece of every lane piece
  const all = [...pilotLanes, ...lanes];
  let open: ((id: string) => boolean) | null = null;
  let designPieceOf: Int32Array | null = null;
  if (s.design) {
    const d = s.design;
    const pieceOf = lanePieceIndex(all.map((l) => ({ id: l.id, kind: l.kind, pts: l.pts as number[], layer: l.layer ?? 0 })) as never, d.pieces, { pilotStrips: d.pilotStrips, frameStrips: s.build.strips.map((x) => x.edge), frameEdges: d.frameEdges, offset: s.offset });
    const usable = new Set<string>();
    all.forEach((l, i) => {
      const p = d.pieces[pieceOf[i] as number];
      if (!p || ((p.status === 'open' || p.status === 'drive') && p.access?.['car'] !== false)) usable.add(l.id);
    });
    open = (id) => usable.has(id);
    designPieceOf = pieceOf;
  }
  // joins listed by hand, one per site (roads/grey_repairs.json): what no rule mends
  const repairsFile = path.join(s.root, s.def.design, 'grey_repairs.json');
  const listed = fs.existsSync(repairsFile) ? (readJson<{ joins?: { from: [number, number]; to: [number, number]; reason: string }[] }>(repairsFile).joins ?? []) : [];
  const mend = mendLinks(all, (l) => (frameIds.has(l.id) ? 'frame' : 'pilot'), s.spots ?? [], open, listed);
  if (mend.listedNotFound.length) throw new Error(`grey_repairs.json: ${mend.listedNotFound.length} listed joins found no lane: ${mend.listedNotFound.join('; ')}`);
  for (const l of lanes) {
    const c = mend.changed.get(l.id);
    if (!c) continue;
    l.next = c.next;
    if (c.back !== undefined && l.back !== undefined) l.back = c.back;
  }
  // a link path is filed with the lane it serves: in the frame's own tile where the frame draws that tile, else it is
  // added to the pilot's tile when the tile set is composed
  const frameTileIds = new Set(lanes.map((l) => l.tile));
  const extra = new Map<string, LanePiece[]>();
  for (const b of mend.bridges) {
    const tile = tileOfLane.get(b.with) as string;
    const piece: LanePiece = { id: b.id, kind: 'path', of: b.of, part: 0, cls: b.cls, widthM: b.widthM, layer: b.layer, next: [b.to], junction: b.junction, turn: b.id.startsWith('jt') ? 'turn_back' : b.id.startsWith('jr') ? 'listed' : 'join', stop: false, modes: b.modes, pts: b.pts, tile };
    if (frameTileIds.has(tile)) lanes.push(piece);
    else extra.set(tile, [...(extra.get(tile) ?? []), piece]);
  }
  // the design's access wins (frame/openroads.ts): lanes and junction paths the tiles shut to a vehicle on roads the
  // design leaves open to it are opened, and the lines of bollards that shut them are taken out
  const bridgeLanes: LinkLane[] = mend.bridges.map((b) => ({ id: b.id, of: b.of, part: 0, kind: 'path' as const, next: [b.to], pts: b.pts, modes: b.modes, junction: b.junction }));
  const linked: LinkLane[] = [...all.map((l) => {
    const c = mend.changed.get(l.id);
    return c ? { ...l, next: c.next, ...(c.back !== undefined && l.back !== undefined ? { back: c.back } : {}) } : l;
  }), ...bridgeLanes];
  const fix = s.design && designPieceOf
    ? accessFix(linked, (i, dm) => {
      const p = i < all.length ? s.design?.pieces[designPieceOf?.[i] as number] : undefined;
      return p ? (p.status === 'open' || p.status === 'drive') && p.access?.[dm] !== false : null;
    })
    : { modes: new Map<string, string[]>(), points: [] as [number, number][], opened: { lanes: 0, paths: 0, byMode: {} as Record<string, number> } };
  for (const l of lanes) {
    const m = fix.modes.get(l.id);
    if (m) l.modes = m as never;
  }
  for (const list of extra.values()) for (const l of list) {
    const m = fix.modes.get(l.id);
    if (m) l.modes = m as never;
  }
  // what changes in a pilot lane: its links (mend) and its modes (the access fix)
  const changed = new Map<string, LinkChange>();
  for (const l of pilotLanes) {
    const c = mend.changed.get(l.id);
    const m = fix.modes.get(l.id);
    if (c || m) changed.set(l.id, { next: c ? c.next : l.next, ...(c?.back !== undefined ? { back: c.back } : {}), ...(m ? { modes: m } : {}) });
  }
  const bollardTiles = new Set<string>();
  for (const p of fix.points) for (const dx of [-LINE_REACH_M, LINE_REACH_M]) for (const dz of [-LINE_REACH_M, LINE_REACH_M]) bollardTiles.add(`${Math.floor((p[0] + dx) / 250)}_${Math.floor((p[1] + dz) / 250)}`);
  let bollardTris = 0;
  let bollardTilesChanged = 0;
  let patched = 0;
  let withPaths = 0;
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
  const groundYield = { _doc: 'Merged tiles where the ground of one bake lay over a road face of the other (tools/bake/frame/groundyield.ts): the ground vertices lowered under the road, the largest drop, and the triangles it could not bring under (left: their corners are held by faces of their own bake, a kerb or a footpath beside the join). The gate is the count of roads under the ground (FRAME-18).', tiles: 0, vertices: 0, triangles: 0, colliderVertices: 0, maxDropM: 0, left: 0, list: [] as string[] };
  let pilotLanesKept = true;
  const pilotIds = new Set(s.pilotIndex.tiles.map((t) => t.id));
  for (const prec of s.pilotIndex.tiles) {
    const src = path.join(s.pilotTiles, prec.file);
    const fb = frameBytes.get(prec.id);
    const fc = fb ? decodeContent(fb) : null;
    // a cell the frame drew nothing in (inside the pilot outline the frame ground is cut away) keeps the pilot's file
    if (!fc || (fc.meshes.length === 0 && fc.colliders.length === 0 && (fc.lanes ?? []).length === 0 && (fc.pins ?? []).length === 0)) {
      // the pilot's tile as it is: a clone where the file system has them, else a copy; a tile with a mended lane
      // link gets a new header and the same arrays
      const more = extra.get(prec.id) ?? [];
      if (more.length || bollardTiles.has(prec.id)) {
        // link paths of the pilot's own junctions (a turn-back) and bollard lines taken out: the pilot tile decoded,
        // changed and written again, read back
        const pilot = decodeContent(new Uint8Array(fs.readFileSync(src)));
        const before = (pilot.lanes ?? []).length;
        const meshesBefore = pilot.meshes.filter((m) => m.material !== 'bollard').map((m) => m.pos.length);
        const collidersBefore = pilot.colliders.length;
        applyChanges(pilot.lanes ?? [], changed);
        const out = dropBollards(pilot, fix.points);
        if (more.length || out) {
          const [ox, oy, oz] = pilot.origin;
          const content = { ...pilot, lanes: [...(pilot.lanes ?? []), ...more.map(({ tile: _tile, pts, ...l }) => ({ ...l, pts: pts.map((v, i) => snap(v) - (i % 3 === 0 ? ox : i % 3 === 1 ? oy : oz)) }))] };
          const bytes = encodeT1(content);
          const back = decodeContent(bytes);
          const meshesAfter = back.meshes.filter((m) => m.material !== 'bollard').map((m) => m.pos.length);
          if ((back.lanes ?? []).length !== before + more.length || meshesAfter.length !== meshesBefore.length || meshesAfter.some((v, k) => v !== meshesBefore[k]) || back.colliders.length !== collidersBefore) pilotLanesKept = false;
          fs.writeFileSync(path.join(dir, prec.file), bytes);
          records.push({ ...prec, bytes: bytes.length, hash: bytesHash(bytes), lanes: before + more.length });
          withPaths++;
          if (out) {
            bollardTris += out;
            bollardTilesChanged++;
          }
          fromPilot++;
          continue;
        }
      }
      const fixed = (prec.lanes ?? 0) > 0 ? patchLaneLinks(new Uint8Array(fs.readFileSync(src)), changed) : null;
      if (fixed) {
        fs.writeFileSync(path.join(dir, prec.file), fixed);
        records.push({ ...prec, bytes: fixed.length, hash: bytesHash(fixed) });
        patched++;
      } else {
        fs.copyFileSync(src, path.join(dir, prec.file), fs.constants.COPYFILE_FICLONE);
        records.push(prec);
      }
      fromPilot++;
      continue;
    }
    const pilot = decodeContent(new Uint8Array(fs.readFileSync(src)));
    applyChanges(pilot.lanes ?? [], changed);
    const pilotMeshes = pilot.meshes.filter((x) => x.material !== 'bollard').length;
    const m = mergeTiles(pilot, fc);
    const outHere = bollardTiles.has(prec.id) ? dropBollards(m.content, fix.points) : 0;
    if (outHere) {
      bollardTris += outHere;
      bollardTilesChanged++;
    }
    const also = extra.get(prec.id);
    if (also) {
      const [ox, oy, oz] = m.content.origin;
      m.content.lanes = [...(m.content.lanes ?? []), ...also.map(({ tile: _tile, pts, ...l }) => ({ ...l, pts: pts.map((v, i) => snap(v) - (i % 3 === 0 ? ox : i % 3 === 1 ? oy : oz)) }))];
    }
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
    if (!kept || back.meshes.filter((x) => x.material !== 'bollard').length < pilotMeshes || back.colliders.length < pilot.colliders.length) pilotLanesKept = false;
    fs.writeFileSync(path.join(dir, prec.file), bytes);
    records.push(mergedRecord(prec, frameRecs.get(prec.id) as TileRecord, bytes, (m.content.lanes ?? []).length, (m.content.pins ?? []).length));
    links += m.links.length;
    merged++;
    for (const y of [m.yielded.pilotGround, m.yielded.frameGround]) {
      if (!y.vertices && !y.left) continue;
      groundYield.vertices += y.vertices;
      groundYield.triangles += y.triangles;
      groundYield.colliderVertices += y.colliderVertices;
      groundYield.maxDropM = Math.max(groundYield.maxDropM, y.maxDropM);
      groundYield.left += y.left;
      if (!groundYield.list.includes(prec.id)) groundYield.list.push(prec.id);
    }
  }
  for (const [id, bytes0] of frameBytes) {
    if (pilotIds.has(id)) continue;
    let rec = frameRecs.get(id) as TileRecord;
    let bytes = bytes0;
    if (bollardTiles.has(id)) {
      // the frame's own bollard lines across a road the design leaves open (the same rule of mesh/barriers.ts)
      const c = decodeContent(bytes0);
      const out = dropBollards(c, fix.points);
      if (out) {
        bytes = encodeT1(c);
        rec = { ...rec, bytes: bytes.length, hash: bytesHash(bytes) };
        bollardTris += out;
        bollardTilesChanged++;
      }
    }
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
  const endAt = (id: string): string => {
    const l = lanes.find((x) => x.id === id) ?? pilotLanes.find((x) => x.id === id);
    return l ? `${Math.round(l.pts[l.pts.length - 3] as number)}, ${Math.round(l.pts[l.pts.length - 1] as number)}` : '';
  };
  const laneMend: FrameTilesRecord['laneMend'] = {
    _doc: 'Lane links mended by rule when the tile set is written (tools/bake/frame/lanelinks.ts), over the lanes of the pilot tiles and the frame tiles together. turned: a link that named a lane arriving at its place (the one lane of a narrow street meeting a two-lane section) now names the lanes that leave there, [lane, wrong, right...]. joined: lanes linked across the pilot outline where the two bakes give the road other lane counts, [from, to, metres apart]. linkPaths: junction paths added where a frame road starts on a pilot junction box or some metres short of the pilot lanes (jx...), and turn-backs where a carriageway of a divided road reaches a junction with no way on for a car, or a carriageway leaves one with nothing open leading into it (jt..., ROAD_RULES.md 22.6). A pilot tile with a changed link is written with a new header and the same arrays; a pilot tile that gets a link path is written again with that lane added and read back; the pilot tile folder itself is not touched.',
    wrongWayLinksTurned: mend.turned.length, wrongWayLinksDropped: mend.dropped.length, joinsLinked: mend.joined.length, linkPathsAdded: mend.bridges.filter((b) => b.id.startsWith('jx')).length, listedJoins: listed.length, listedJoinPaths: mend.bridges.filter((b) => b.id.startsWith('jr')).length, turnBacksAdded: mend.bridges.filter((b) => b.id.startsWith('jt')).length, lanesChanged: mend.changed.size, pilotTilesWithANewHeader: patched, pilotTilesWithLinkPathsAdded: withPaths,
    designAccess: { _doc: 'The design\'s access wins in the frame tile set (tools/bake/frame/openroads.ts): lanes and junction paths the tiles shut to a car, an auto or a two-wheeler on roads the final road map leaves open to it are opened (their modes), and the lines of bollards of the bake that shut such a path to cars or autos are taken out of the tile, drawn and solid (at: the lane ends they stood at, world x and z).', lanesOpened: fix.opened.lanes, pathsOpened: fix.opened.paths, byMode: fix.opened.byMode, bollardLinesAt: fix.points.length, bollardTrianglesOut: bollardTris, tilesWithBollardsOut: bollardTilesChanged, at: fix.points },
    turned: mend.turned.slice(0, 400), joined: mend.joined, linkPaths: mend.bridges.map((b) => ({ id: b.id, from: b.from, to: b.to, at: endAt(b.from) })),
  };
  s.log(`[tiles] design access: ${fix.opened.lanes} lanes and ${fix.opened.paths} junction paths opened (${Object.entries(fix.opened.byMode).map(([k, v]) => `${k} ${v}`).join(', ')}); bollards taken out at ${fix.points.length} lane ends: ${bollardTris} triangles in ${bollardTilesChanged} tiles`);
  s.log(`[tiles] lane links: ${mend.turned.length} wrong-way links turned (${mend.dropped.length} dropped), ${mend.joined.length} lanes joined across the pilot outline, ${laneMend.linkPathsAdded} link paths at joins and ${laneMend.turnBacksAdded} turn-backs added; ${patched} pilot tiles got a new header, ${withPaths} were written again (a link path added or bollards out)`);
  const record: FrameTilesRecord = {
    dir: path.relative(s.root, dir), bakeHash, tiles: tiles.length, frameOnly, merged, fromPilot, bytes: total, laneLinks: links, laneMend, groundYield: { ...groundYield, tiles: groundYield.list.length },
    frameStats: { triangles: res.stats.triangles, colliderTriangles: res.stats.colliderTriangles, lanes: res.stats.lanes, maxOverhangM: res.stats.maxOverhangM }, skipped, hashFile,
  };
  s.log(`[tiles] ${tiles.length} tiles in ${record.dir}: ${frameOnly} frame, ${merged} merged along the pilot outline (${links} lane links across it), ${fromPilot} pilot tiles copied byte for byte; ${(total / 1048576).toFixed(1)} MB; ${skipped.length} skipped; bake hash ${bakeHash}`);
  return { record, pilotLanesKept };
}
