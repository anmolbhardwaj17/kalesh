// The ground class grid of the whole map (P2-471): what the open ground is made of outside the pilot's plots cover
// image, by district zone (harness/data/areas/zone_map.json through ZoneField). One byte a 10 m cell, the class code
// below; the game reads it in the ground shader (game/world/plots/ground_cover.gdshader) and the far rings
// (game/world/lod/far_lod.gdshader) through game/world/plots/ground_class.gdshaderinc. No frame bake: the tiles keep
// their one `ground` surface and the shader looks the class up by world position.
// Belts: where ZoneField gives two zones a weight (a belt of the zone map), a cell takes one class drawn by a fixed
// hash with the classes' weights as odds, so a belt is a dither of the two covers whose share shifts across it; the
// shader's four-tap blend over a jittered lookup turns that into ragged soft patches, never a line.
import type { Zone, ZoneField } from './zonemap.ts';

/** The class codes (the byte of a cell). Keep in step with ground_class.gdshaderinc GC_*. */
export const GROUND_CLASSES = ['built', 'lawn', 'ridge', 'sand', 'dry_grass', 'airside', 'apron'] as const;
export type GroundClass = (typeof GROUND_CLASSES)[number];
export const GC = Object.fromEntries(GROUND_CLASSES.map((c, i) => [c, i])) as Record<GroundClass, number>;

/** The class of a building set (zone_map.json `set`); a set not listed is built ground (dusty earth, broken paving). */
export const SET_CLASS: Record<string, GroundClass> = {
  parks_and_gardens: 'lawn',
  ruins_park: 'lawn',
  ridge_forest: 'ridge',
  riverside: 'sand',
  open_ground: 'dry_grass',
};

/** A zone's own class, over its set's (the airfield: mown airside grass, the apron by the terminal). */
export const ZONE_CLASS: Record<string, GroundClass> = {
  'AR/Z-AIR': 'airside',
  'AR/AR-S1': 'apron',
};

export function classOfZone(z: Pick<Zone, 'id' | 'set'> | null): number {
  if (!z) return GC.built;
  const c = ZONE_CLASS[z.id] ?? SET_CLASS[z.set] ?? 'built';
  return GC[c];
}

/** A fixed hash of a cell to [0, 1). */
export function cellHash(i: number, j: number): number {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The class weights of a point (sum 1): the zones' weights of ZoneField summed by class. */
export function classWeights(field: ZoneField, x: number, z: number): number[] {
  const out = new Array<number>(GROUND_CLASSES.length).fill(0);
  const ws = field.weightsAt(x, z);
  if (!ws.length) {
    out[GC.built] = 1;
    return out;
  }
  for (const w of ws) {
    const k = classOfZone(field.zones[w.zone] as Zone);
    out[k] = (out[k] as number) + w.w;
  }
  return out;
}

/** One cell's class from its weights and a draw in [0, 1). */
export function pickClass(weights: readonly number[], draw: number): number {
  let best = 0;
  for (let k = 1; k < weights.length; k++) if ((weights[k] as number) > (weights[best] as number)) best = k;
  if ((weights[best] as number) >= 0.999) return best;
  let acc = 0;
  for (let k = 0; k < weights.length; k++) {
    acc += weights[k] as number;
    if (draw < acc) return k;
  }
  return best;
}

export interface GroundGrid {
  x0: number;
  z0: number;
  cell_m: number;
  w: number;
  h: number;
  bytes: Uint8Array;
}

/** The grid over a box of the bake frame (x east, z south), cells on the cell_m lattice. */
export function buildGroundGrid(field: ZoneField, box: { x0: number; x1: number; z0: number; z1: number }, cellM = 10): GroundGrid {
  const x0 = Math.floor(box.x0 / cellM) * cellM;
  const z0 = Math.floor(box.z0 / cellM) * cellM;
  const w = Math.ceil((box.x1 - x0) / cellM);
  const h = Math.ceil((box.z1 - z0) / cellM);
  const bytes = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const cz = z0 + (j + 0.5) * cellM;
    for (let i = 0; i < w; i++) {
      const cx = x0 + (i + 0.5) * cellM;
      // the hash on the absolute lattice, so a grid over another box draws the same cells
      bytes[j * w + i] = pickClass(classWeights(field, cx, cz), cellHash(Math.round(cx / cellM), Math.round(cz / cellM)));
    }
  }
  return { x0, z0, cell_m: cellM, w, h, bytes };
}

/** The class of the grid at a point of the bake frame (the cell it falls in), -1 outside. */
export function gridClassAt(g: Pick<GroundGrid, 'x0' | 'z0' | 'cell_m' | 'w' | 'h' | 'bytes'>, x: number, z: number): number {
  const i = Math.floor((x - g.x0) / g.cell_m);
  const j = Math.floor((z - g.z0) / g.cell_m);
  if (i < 0 || j < 0 || i >= g.w || j >= g.h) return -1;
  return g.bytes[j * g.w + i] as number;
}

/** Cells per class. */
export function classCounts(bytes: Uint8Array): Record<GroundClass, number> {
  const n = new Array<number>(GROUND_CLASSES.length).fill(0);
  for (const b of bytes) n[b] = (n[b] as number) + 1;
  return Object.fromEntries(GROUND_CLASSES.map((c, i) => [c, n[i]])) as Record<GroundClass, number>;
}
