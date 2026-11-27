// Road surface style by area (P2-035): the table harness/data/road_style.json turned into a grid of cells over the
// pilot, one RGBA byte quad a cell, that the city road shader (game/render/shaders/road_b.gdshader) samples by world
// position. Channels: R wear, G paint, B kerb paint (kind * 64 + share * 63), A drains * 0.5 + yellow centre line * 0.5
// (A: bit 7 the yellow centre, the low 7 bits the drain share). Pure: the caller gives the area lookup.
import type { Resolved } from './profiles.ts';

// 'ceremonial' (P2-021, Kartavya Path today): no kerb paint, the kerb in red granite like the flush verge, a white
// dashed centre line and yellow edge lines (game/render/shaders/road_b.gdshader)
export const KERB_KINDS = ['plain', 'black_yellow', 'black_white', 'ceremonial'] as const;
export type KerbKind = (typeof KERB_KINDS)[number];

export interface RoadStyle {
  wear: number;
  paint: number;
  kerb: KerbKind;
  kerb_share: number;
  yellow_centre: boolean;
  drains: number;
}

export interface RoadStyleTable {
  cell_m: number;
  default: RoadStyle;
  archetypes: Record<string, Partial<RoadStyle>>;
  areas: Record<string, Partial<RoadStyle>>;
  /** The footway paver outside the plots cover image by archetype (P2-469); absent: grey everywhere. */
  footway?: { default: FootwayKind; archetypes: Record<string, FootwayKind> };
}

// The footway's plain paver outside the plots cover image (P2-469), its index the byte of the grid's footway layer
// (game/world/plots/ground_cover.gdshader `pave`): grey interlocking, red-brown interlocking, grey cement tiles, worn
// concrete with broken pavers.
export const FOOTWAY_KINDS = ['grey', 'red', 'tiles', 'worn'] as const;
export type FootwayKind = (typeof FOOTWAY_KINDS)[number];

/** The footway paver at a resolved place: its archetype's, else the table's default (grey without a table). */
export function footwayFor(t: RoadStyleTable, r: Resolved): FootwayKind {
  const fw = t.footway;
  if (!fw) return 'grey';
  return (r.archetype && fw.archetypes[r.archetype]) || fw.default;
}

/** Problems with the table (unknown kerb kinds, values out of 0..1). Empty when all is well. */
export function checkTable(t: RoadStyleTable): string[] {
  const out: string[] = [];
  const one = (where: string, s: Partial<RoadStyle>): void => {
    for (const k of ['wear', 'paint', 'kerb_share', 'drains'] as const) {
      const v = s[k];
      if (v !== undefined && !(v >= 0 && v <= 1)) out.push(`${where}.${k} = ${v} is not in 0..1`);
    }
    if (s.kerb !== undefined && !KERB_KINDS.includes(s.kerb)) out.push(`${where}.kerb = ${s.kerb} is not one of ${KERB_KINDS.join(', ')}`);
  };
  one('default', t.default);
  for (const [k, s] of Object.entries(t.archetypes)) one(`archetypes.${k}`, s);
  for (const [k, s] of Object.entries(t.areas)) one(`areas.${k}`, s);
  if (!(t.cell_m > 0)) out.push('cell_m must be over 0');
  if (t.footway) {
    for (const [k, v] of Object.entries({ default: t.footway.default, ...t.footway.archetypes })) if (!FOOTWAY_KINDS.includes(v)) out.push(`footway.${k} = ${v} is not one of ${FOOTWAY_KINDS.join(', ')}`);
  }
  return out;
}

/** The style at a resolved place: the area's own values over its archetype's over the default. */
export function styleFor(t: RoadStyleTable, r: Resolved): RoadStyle {
  const arch = r.archetype ? (t.archetypes[r.archetype] ?? {}) : {};
  const own = r.kind === 'area' ? (t.areas[r.id] ?? {}) : {};
  return { ...t.default, ...arch, ...own };
}

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

/** One cell's four bytes. */
export function encodeStyle(s: RoadStyle): [number, number, number, number] {
  const kind = KERB_KINDS.indexOf(s.kerb);
  return [byte(s.wear), byte(s.paint), Math.max(0, kind) * 64 + Math.round(Math.max(0, Math.min(1, s.kerb_share)) * 63), (s.yellow_centre ? 128 : 0) + Math.round(Math.max(0, Math.min(1, s.drains)) * 127)];
}

/** Back from four bytes (tests and the game's reading of the same layout). */
export function decodeStyle(b: readonly number[]): RoadStyle {
  const k = Math.floor((b[2] as number) / 64);
  return { wear: (b[0] as number) / 255, paint: (b[1] as number) / 255, kerb: KERB_KINDS[k] ?? 'plain', kerb_share: ((b[2] as number) % 64) / 63, yellow_centre: (b[3] as number) >= 128, drains: ((b[3] as number) % 128) / 127 };
}

export interface StyleGrid {
  /** Bake frame metres of the north-west corner of cell (0, 0) (x east, z south). */
  x0: number;
  z0: number;
  cell_m: number;
  w: number;
  h: number;
  /** RGBA, row by row from z0 (north) south, w * h * 4 bytes. */
  bytes: Uint8Array;
  /** The footway paver (FOOTWAY_KINDS index) of every cell, row by row as `bytes`, w * h bytes (P2-469). */
  pave: Uint8Array;
}

/** The grid over a box in bake frame metres, each cell styled at its centre. */
export function buildGrid(t: RoadStyleTable, at: (x: number, z: number) => Resolved, box: { x0: number; z0: number; x1: number; z1: number }): StyleGrid {
  const c = t.cell_m;
  const x0 = Math.floor(box.x0 / c) * c;
  const z0 = Math.floor(box.z0 / c) * c;
  const w = Math.max(1, Math.ceil((box.x1 - x0) / c));
  const h = Math.max(1, Math.ceil((box.z1 - z0) / c));
  const bytes = new Uint8Array(w * h * 4);
  const pave = new Uint8Array(w * h);
  const memo = new Map<string, [number, number, number, number]>();
  const memoPave = new Map<string, number>();
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const r = at(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c);
      const key = `${r.kind}:${r.id}:${r.archetype}`;
      let e = memo.get(key);
      if (!e) memo.set(key, (e = encodeStyle(styleFor(t, r))));
      bytes.set(e, (j * w + i) * 4);
      let p = memoPave.get(key);
      if (p === undefined) memoPave.set(key, (p = FOOTWAY_KINDS.indexOf(footwayFor(t, r))));
      pave[j * w + i] = p;
    }
  }
  return { x0, z0, cell_m: c, w, h, bytes, pave };
}
