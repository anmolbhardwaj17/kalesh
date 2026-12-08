// The people area class grid (P2-960, W10 of the 2026-12-03 world plan): the archetype of the home zone of each 50 m
// cell of the district zone map, one byte a cell (index into the class list, 255 where the map has no zone). The
// game's people ring (game/ai/people_ring.gd) reads it to know how many walkers a footpath asks for. Written by
// write_peopleclass.mjs.

/** Anything that answers the home zone of a point of the bake frame (ZoneField does). */
export interface ZoneLookup {
  zoneAt(x: number, z: number): { archetype: string } | null;
}

export const NONE = 255;

export interface ClassGrid {
  x0: number;
  z0: number;
  cell_m: number;
  w: number;
  h: number;
  classes: string[];
  bytes: Uint8Array;
}

/** The grid over a box of the bake frame: each cell the index of its middle's home zone archetype in `classes`
 * (sorted, the archetypes met), NONE where no zone is. */
export function buildClassGrid(field: ZoneLookup, box: { x0: number; x1: number; z0: number; z1: number }, cellM = 50): ClassGrid {
  const x0 = Math.floor(box.x0 / cellM) * cellM;
  const z0 = Math.floor(box.z0 / cellM) * cellM;
  const w = Math.ceil((box.x1 - x0) / cellM);
  const h = Math.ceil((box.z1 - z0) / cellM);
  const names: (string | null)[] = new Array(w * h);
  const seen = new Set<string>();
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const z = field.zoneAt(x0 + (i + 0.5) * cellM, z0 + (j + 0.5) * cellM);
      names[j * w + i] = z ? z.archetype : null;
      if (z) seen.add(z.archetype);
    }
  }
  const classes = [...seen].sort();
  if (classes.length >= NONE) throw new Error(`${classes.length} archetypes do not fit a byte`);
  const index = new Map(classes.map((c, k) => [c, k]));
  const bytes = new Uint8Array(w * h);
  for (let k = 0; k < bytes.length; k++) {
    const n = names[k];
    bytes[k] = n == null ? NONE : (index.get(n) as number);
  }
  return { x0, z0, cell_m: cellM, w, h, classes, bytes };
}

/** The class name at a point of the bake frame, null outside the grid or where no zone is. */
export function classAt(g: ClassGrid, x: number, z: number): string | null {
  const i = Math.floor((x - g.x0) / g.cell_m);
  const j = Math.floor((z - g.z0) / g.cell_m);
  if (i < 0 || j < 0 || i >= g.w || j >= g.h) return null;
  const b = g.bytes[j * g.w + i] as number;
  return b === NONE ? null : (g.classes[b] as string);
}
