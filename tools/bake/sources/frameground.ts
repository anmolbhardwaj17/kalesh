// The ground step of the one bake (P2-191, P2-243; moved out of framestage.ts to keep the driver short): the one
// ground on the real frame box, carried through the layout warp into game space, with the pilot's own ground model
// inside the pilot outline and a band round it (frame/ground.ts), so the heights signed in the pilot stay where they
// are and no step stands where the pilot's map data ends. The files side; called by framestage.ts.
import fs from 'node:fs';
import path from 'node:path';
import type { projector } from '../../geo/projection.ts';
import { holdPilotGround, warpedGround } from '../frame/ground.ts';
import { HEIGHT_LIMITS, cellSteps } from '../frame/heightsreport.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { pointInRing } from '../geom.ts';
import type { Box2, P2 } from '../geom.ts';
import { groundNoise, noisePoints } from '../groundnoise.ts';
import { ONE_GROUND, oneGround, oneGroundReach } from '../heights.ts';
import type { GroundModel } from '../heights.ts';
import type { GeoBox } from '../layout/outline.ts';
import type { StagePlan } from '../layout/stages.ts';
import { padGeoBox, readGlo30File, readStageGround } from './ground.ts';
import { loadSources } from './pinfile.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A stage box in block metres: its geo box's four corners projected round the block origin (main.ts boxMetres). */
function planBox(plan: StagePlan, proj: ReturnType<typeof projector>): Box2 {
  const b = plan.box;
  const pts = [proj.toWorld(b.north, b.west), proj.toWorld(b.north, b.east), proj.toWorld(b.south, b.west), proj.toWorld(b.south, b.east)];
  return { minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) };
}

export interface FrameGroundInput {
  root: string;
  /** design/warp.json */
  warpFile: string;
  proj: ReturnType<typeof projector>;
  offset: P2;
  /** The box of the frame outline, block metres. */
  box: Box2;
  /** The map edge, block metres. */
  mapEdge: readonly P2[];
  /** The pilot stage's plan and its outline in block metres. */
  pilotPlan: StagePlan;
  pilotOutline: readonly P2[];
  log: (line: string) => void;
}

export interface FrameGroundResult {
  ground: GroundModel;
  /** frame_bake.json `ground`. */
  record: Record<string, unknown>;
  /** heights.json `ground`. */
  heights: Record<string, unknown>;
  /** The one ground against the pilot's own ground model along the pilot outline (m). */
  seamM: number;
  samples: number;
  noise: { ok: boolean; detail: string };
}

export async function runFrameGround(s: FrameGroundInput): Promise<FrameGroundResult> {
  const { root, proj, offset, box, log } = s;
  // the one ground on the real frame box, then carried through the layout warp into game space
  const warpFile = JSON.parse(fs.readFileSync(s.warpFile, 'utf8')) as WarpFile & { frame: { x0: number; y0: number; x1: number; y1: number } };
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
  // the pilot's own ground, exactly as its stage made it (its stage plan, its box, the same reader)
  const pilotGround = await readStageGround(root, path.join(root, 'data', 'SOURCES.json'), s.pilotPlan, planBox(s.pilotPlan, proj), offset);
  const g = holdPilotGround(warped, pilotGround, s.pilotOutline);
  let seam = 0;
  let seamAt: P2 | null = null;
  let samples = 0;
  const ring = s.pilotOutline;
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
  const record = { method: g.method, cols: g.cols, rows: g.rows, cell: g.cell, minM: r2(g.stats.min), maxM: r2(g.stats.max), meanM: r2(g.stats.mean), cellsOutsideTheWarp: warped.outsideWarp, cellsOnThePilotGround: g.held, realGrid: { cols: real.cols, rows: real.rows, dropped: real.stats.dropped, holes: real.stats.holes }, seamWithThePilot: { samples, maxM: Math.round(seam * 1000) / 1000, at: seamAt } };
  log(`[ground] ${g.cols} x ${g.rows} cells of ${g.cell} m in game space, ${r2(g.stats.min)} to ${r2(g.stats.max)} m, ${warped.outsideWarp} cells outside the warp, ${g.held} on the pilot's own ground; the real grid ${real.cols} x ${real.rows} (${real.stats.dropped} cells left out, ${real.stats.holes} holes); against the pilot ground along the pilot outline: at most ${Math.round(seam * 1000) / 1000} m (${samples} points)`);
  // the ground against the one ground limits over the whole frame (P2-192): change in 25 m and 100 m with the
  // landform removed, and steps or seams between neighbouring 25 m cells
  const pts = noisePoints(s.mapEdge, 180);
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
  const steps = cellSteps(g, (x, z) => pointInRing({ x, z }, s.mapEdge as P2[]), offset, HEIGHT_LIMITS.ground.cellStepM);
  const heights = {
    _doc: 'The one ground of the whole map (game space, inside the map edge). noise: the change in 25 m and in 100 m with the landform over 200 m removed (tools/bake/groundnoise.ts, points every 180 m). cellSteps: how far a 25 m cell stands off the line between its two neighbours, doubled (a slope has none; a step or a seam of d metres shows as d), limit 0.3 m. seamWithThePilotM: the one ground against the pilot stage\'s own ground model along the pilot outline.',
    noise: { points: noise.n, in25M: noise.step25, in100M: noise.step100, limits: HEIGHT_LIMITS.ground, ok: noise.step25 <= HEIGHT_LIMITS.ground.in25M && noise.step100 <= HEIGHT_LIMITS.ground.in100M },
    noiseBySquareKm: { _doc: 'The same measure in every square kilometre of world space with 8 points or more (km: the square from km[0] to km[0] + 1 km east and km[1] to km[1] + 1 km south of the world origin). over: the squares over a limit, roughest first.', squares: kms.length, over: rough.length, list: rough.slice(0, 60) },
    cellSteps: { limitM: HEIGHT_LIMITS.ground.cellStepM, ...steps }, seamWithThePilotM: Math.round(seam * 1000) / 1000, rangeM: [r2(g.stats.min), r2(g.stats.max)],
  };
  log(`[ground] the map inside the map edge: ${noise.step25} m in 25 m, ${noise.step100} m in 100 m (${noise.n} points, limits ${HEIGHT_LIMITS.ground.in25M} and ${HEIGHT_LIMITS.ground.in100M}); cells off the line of their neighbours by over ${HEIGHT_LIMITS.ground.cellStepM} m: ${steps.over} of ${steps.cells} (worst ${steps.worstM} m)`);
  return {
    ground: g, record, heights, seamM: seam, samples,
    noise: { ok: noise.step25 <= HEIGHT_LIMITS.ground.in25M && noise.step100 <= HEIGHT_LIMITS.ground.in100M && steps.over === 0, detail: `the ground changes ${noise.step25} m in 25 m and ${noise.step100} m in 100 m, ${steps.over} cells step over ${HEIGHT_LIMITS.ground.cellStepM} m (worst ${steps.worstM} m)` },
  };
}
