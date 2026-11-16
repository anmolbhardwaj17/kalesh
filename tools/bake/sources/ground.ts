// Reads the pinned height files of a stage into HeightGrids (P1-007): a window of the local GLO-30 tile (geotiff from
// the file; the bake's ground since P2-188) and the GEDTM30 window (JSON; comparison only). The ground rule is pure,
// in tools/bake/heights.ts.
import fs from 'node:fs';
import path from 'node:path';
import { projector } from '../../geo/projection.ts';
import type { Box2 } from '../geom.ts';
import type { HeightGrid } from '../ground.ts';
import { gedtmGrid, oneGroundReach, pickGround } from '../heights.ts';
import type { GedtmWindow, GroundModel } from '../heights.ts';
import type { GeoBox } from '../layout/outline.ts';
import type { StagePlan } from '../layout/stages.ts';
import { readWindow } from './net.ts';
import { loadSources } from './pinfile.ts';

/** Reads a window of a GLO-30 tile file (the default is readGlo30File; a test passes its own). */
export type GloReader = (file: string, box: GeoBox) => Promise<HeightGrid | null>;

export function readGedtmFile(file: string): HeightGrid | null {
  if (!fs.existsSync(file)) return null;
  return gedtmGrid(JSON.parse(fs.readFileSync(file, 'utf8')) as GedtmWindow);
}

export async function readGlo30File(file: string, box: GeoBox): Promise<HeightGrid | null> {
  if (!fs.existsSync(file)) return null;
  const geotiff = (await import('geotiff')) as unknown as {
    fromFile(p: string): Promise<{ getImage(): Promise<Parameters<typeof readWindow>[0]>; close?(): Promise<void> | void }>;
  };
  const tiff = await geotiff.fromFile(file);
  const w = await readWindow(await tiff.getImage(), box);
  await tiff.close?.();
  const data = Float32Array.from(w.values, (v) => (v === w.noData || !Number.isFinite(v) ? NaN : v * w.scale + w.offset));
  return { west: w.west, north: w.north, dLon: w.dLon, dLat: w.dLat, width: w.width, height: w.height, data, cellCentre: !w.pixelIsPoint };
}

/** A geographic box grown by `metres` on every side (the ground rule reads the source this far past the stage box). */
export function padGeoBox(box: GeoBox, metres: number): GeoBox {
  const dLat = metres / 110_860;
  const dLon = metres / (111_320 * Math.cos((((box.south + box.north) / 2) * Math.PI) / 180));
  return { south: box.south - dLat, north: box.north + dLat, west: box.west - dLon, east: box.east + dLon };
}

/**
 * The ground of a stage as the bake reads it (P2-188): the pinned GLO-30 tile, a window that reaches past the stage
 * box, through the one ground rule. `box` is the stage box in block metres, `offset` the block's world offset.
 */
export async function readStageGround(root: string, sourcesFile: string, plan: StagePlan, box: Box2, offset: { x: number; z: number }, read: GloReader = readGlo30File): Promise<GroundModel> {
  const pins = loadSources(sourcesFile);
  const src = plan.sources.find((x) => x.kind === 'glo30');
  const pin = src ? pins.files[src.id] : undefined;
  const glo30 = pin ? await read(path.resolve(root, pin.file), padGeoBox(plan.box, oneGroundReach())) : null;
  return pickGround({ glo30 }, projector(plan.origin), box, offset);
}
