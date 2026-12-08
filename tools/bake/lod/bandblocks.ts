// The blocks of the backdrop band past the map's edge (P2-1020, ROAD_RULES.md section 19.3): the real OSM building
// footprints of the band (tools/bake/sources/ringbuildings.ts) carried into the game through the same warp as the band's
// ground (ring.ts extendedGameToReal, here its inverse), then
//   0 to SHELL_KM past the edge     merged low shells, one mesh per 250 m tile: the footprints rasterised on a BAND_SPEC
//                                   grid (farlod.ts Blocks, the same height field method as the far rings' shells)
//   SHELL_KM to CARD_KM             block massing: MASS_M cells where the footprints cover a share of the cell, one box
//                                   per merged rectangle, one mesh per 1 km cell
//   CARD_KM to MASS_END_KM          the same massing drawn as impostor cards (far_lod.gdshader `card`: each card turns to
//                                   the camera about its upright), one mesh for all of them
// A footprint with no height or levels takes its area type's height (AREA_TYPES, printed by build.ts). Grey blockout:
// every block in the mass shade 0.36 to 0.5 (decisions.md 2026-12-03) by area type. Pure: build.ts reads the files.
//
// Positions: game km (x east, y north) and world metres (x = km * 1000 + ox, z = -km * 1000 + oz). No mirror.

import { Blocks, Grid, colourBucket, emptyMesh, greedyRects, blockMesh, quad, roofRgb } from './farlod.ts';
import type { FarMesh, LevelSpec } from './farlod.ts';
import { inPolygon, lineDist, ringAt } from './ring.ts';
import type { RingPart } from './ring.ts';
import { toKm, toWorld } from './band.ts';
import type { Frame } from './band.ts';

type P2 = [number, number];
type V3 = [number, number, number];

export const SHELL_KM = 0.6;
export const CARD_KM = 1.5;
export const MASS_END_KM = 3.0;
/** The band shells' grid: coarser than the far rings' shells (2.5 m), so a 250 m tile stays a few thousand triangles. */
export const BAND_SPEC: LevelSpec = { blockM: 5, stepM: 3, groundM: 5, sinkM: 1, followM: 25 };
/** The massing's cells and its spec. */
export const MASS_M = 20;
export const MASS_SPEC: LevelSpec = { blockM: MASS_M, stepM: 3, groundM: MASS_M, sinkM: 1, followM: 100 };
/** A massing cell is built where footprints cover this share of it. */
export const MASS_SHARE = 0.05;
/** The footprints are sampled on this step (metres) when rasterised. */
export const SAMPLE_M = 1;
export const MASS_SAMPLE_M = 2;

/**
 * The area types of the band (from the OSM land use round a footprint): the height a footprint with no height tag takes
 * (Delhi's colonies are ground plus three builder floors, the markets a floor more, the sheds and cantonment low) and
 * the grey shade of its blocks.
 */
export const AREA_TYPES: Record<string, { h: number; shade: number; what: string }> = {
  residential: { h: 12, shade: 0.44, what: 'colonies: ground plus three builder floors' },
  commercial: { h: 15, shade: 0.48, what: 'markets and offices: a floor more' },
  industrial: { h: 9, shade: 0.4, what: 'sheds and works' },
  institutional: { h: 12, shade: 0.46, what: 'schools, hospitals, offices of the state' },
  military: { h: 8, shade: 0.38, what: 'cantonment barracks' },
  rural: { h: 6, shade: 0.37, what: 'farm houses and village edges in fields and woods' },
  other: { h: 10, shade: 0.42, what: 'no land use area says' },
};
export const AREA_TYPE_NAMES = Object.keys(AREA_TYPES);

/** The area type of an OSM area by its tags ('' when it says nothing about the buildings in it). */
export function areaTypeOfTags(t: Record<string, string | undefined>): string {
  const l = t.landuse;
  if (l === 'residential') return 'residential';
  if (l === 'commercial' || l === 'retail') return 'commercial';
  if (l === 'industrial' || l === 'garages' || l === 'railway' || l === 'brownfield' || l === 'construction' || l === 'quarry') return 'industrial';
  if (l === 'institutional' || l === 'education' || l === 'religious' || l === 'cemetery') return 'institutional';
  if (l === 'military') return 'military';
  if (l === 'farmland' || l === 'farmyard' || l === 'orchard' || l === 'forest' || l === 'meadow' || l === 'grass' || l === 'plant_nursery' ||
    t.natural === 'wood' || t.natural === 'scrub' || t.natural === 'grassland') return 'rural';
  return '';
}

/** A footprint's height: its height tag, else its levels (3.2 m a floor and a 1 m parapet), else its area type's. */
export function footprintHeight(tags: { height?: string; levels?: string }, type: string): { h: number; from: 'height' | 'levels' | 'type' } {
  const h = Number.parseFloat(String(tags.height ?? '').replace(/m$/, '').trim());
  if (Number.isFinite(h) && h >= 2 && h <= 300) return { h, from: 'height' };
  const lv = Number.parseFloat(String(tags.levels ?? ''));
  if (Number.isFinite(lv) && lv >= 1 && lv <= 80) return { h: lv * 3.2 + 1, from: 'levels' };
  return { h: (AREA_TYPES[type] ?? (AREA_TYPES.other as { h: number })).h, from: 'type' };
}

/** A raster of area types over a box of real km (cell (i, j) covers x0 + i c .., y0 + j c ..; 0 is 'other', else the type's index plus 1). */
export class TypeGrid {
  readonly x0: number;
  readonly y0: number;
  readonly c: number;
  readonly nx: number;
  readonly ny: number;
  readonly v: Uint8Array;
  constructor(x0: number, y0: number, c: number, nx: number, ny: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.c = c;
    this.nx = nx;
    this.ny = ny;
    this.v = new Uint8Array(nx * ny);
  }
  /** Fills an area (even-odd over its rings) with a type; a later fill wins (fill the big areas first). */
  fill(rings: readonly (readonly P2[])[], type: string): void {
    const code = AREA_TYPE_NAMES.indexOf(type) + 1;
    if (code < 1) return;
    scanRings(rings, this.y0, this.c, this.ny, (j, xa, xb) => {
      const i0 = Math.max(0, Math.ceil((xa - this.x0) / this.c - 0.5)), i1 = Math.min(this.nx - 1, Math.floor((xb - this.x0) / this.c - 0.5));
      for (let i = i0; i <= i1; i++) this.v[j * this.nx + i] = code;
    });
  }
  at(p: readonly [number, number]): string {
    const i = Math.floor((p[0] - this.x0) / this.c), j = Math.floor((p[1] - this.y0) / this.c);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return 'other';
    const v = this.v[j * this.nx + i] as number;
    return v > 0 ? (AREA_TYPE_NAMES[v - 1] as string) : 'other';
  }
}

/** Calls fn(row, xa, xb) for every inside span of the rings (even-odd) on the rows y0 + (j + 0.5) c, j in 0..ny-1. */
export function scanRings(rings: readonly (readonly P2[])[], y0: number, c: number, ny: number, fn: (j: number, xa: number, xb: number) => void): void {
  let ymin = Infinity, ymax = -Infinity;
  for (const r of rings) for (const p of r) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
  const j0 = Math.max(0, Math.ceil((ymin - y0) / c - 0.5)), j1 = Math.min(ny - 1, Math.floor((ymax - y0) / c - 0.5));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const y = y0 + (j + 0.5) * c;
    xs.length = 0;
    for (const r of rings) {
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const a = r[i] as P2, b = r[k] as P2;
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let s = 0; s + 1 < xs.length; s += 2) fn(j, xs[s] as number, xs[s + 1] as number);
  }
}

/** The sample points of a footprint (world x, z rings): a `step` grid offset by `off`, plus its centroid, so a footprint
 * under a step still marks its cell. */
export function samplePoints(ring: readonly P2[], step: number, off: number, fn: (x: number, z: number) => void): number {
  let x0 = Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of ring) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const yb = Math.floor((z0 - off) / step) * step + off;
  let n = 0;
  scanRings([ring], yb, step, Math.ceil((z1 - yb) / step) + 1, (j, xa, xb) => {
    const z = yb + (j + 0.5) * step;
    const base = Math.floor((x0 - off) / step) * step + off;
    for (let i = Math.ceil((xa - base) / step - 0.5); base + (i + 0.5) * step <= xb; i++) { fn(base + (i + 0.5) * step, z); n++; }
  });
  if (n === 0) {
    const c = centroid(ring);
    fn(c[0], c[1]);
  }
  return n;
}

export function centroid(ring: readonly P2[]): P2 {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
    const p = ring[k] as P2, q = ring[i] as P2;
    const f = p[0] * q[1] - q[0] * p[1];
    a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
  }
  if (Math.abs(a) < 1e-12) {
    let sx = 0, sy = 0;
    for (const p of ring) { sx += p[0]; sy += p[1]; }
    return [sx / ring.length, sy / ring.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function ringArea(ring: readonly P2[]): number {
  let a = 0;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) a += (ring[k] as P2)[0] * (ring[i] as P2)[1] - (ring[i] as P2)[0] * (ring[k] as P2)[1];
  return Math.abs(a) / 2;
}

/**
 * Real km to game km everywhere: the warp where it has data, past it the inverse of extendedGameToReal (the game
 * point that the held shift carries onto the real one), by fixed point (the held shift changes slowly along the edge).
 */
export function extendedRealToGame(realToGame: (p: readonly [number, number]) => [number, number] | null, ext: (q: readonly [number, number]) => [number, number]): (p: readonly [number, number]) => [number, number] {
  return (p) => {
    const d = realToGame(p);
    if (d) return d;
    let q: [number, number] = [p[0], p[1]];
    for (let i = 0; i < 8; i++) {
      const r = ext(q);
      const nq: [number, number] = [q[0] + (p[0] - r[0]), q[1] + (p[1] - r[1])];
      const moved = Math.hypot(nq[0] - q[0], nq[1] - q[1]);
      q = nq;
      if (moved < 1e-5) break;
    }
    return q;
  };
}

/** How far a game km point lies past the edge polygon (km; negative inside). */
export function pastEdgeKm(p: P2, polygon: readonly P2[]): number {
  const closed = [...polygon, polygon[0] as P2];
  const d = lineDist(p, closed);
  return inPolygon(p, polygon) ? -d : d;
}

export type Zone = 'shell' | 'mass' | 'card';
export function zoneOf(pastKm: number): Zone | null {
  if (pastKm < 0) return null;
  if (pastKm < SHELL_KM) return 'shell';
  if (pastKm < CARD_KM) return 'mass';
  if (pastKm < MASS_END_KM) return 'card';
  return null;
}

/** One footprint in the game: world metres ring, its height, shade, zone and band part. */
export interface BandFootprint {
  ring: P2[];
  c: P2;
  h: number;
  from: 'height' | 'levels' | 'type';
  type: string;
  zone: Zone;
  part: number;
  areaM2: number;
}

export interface BandBlocksInput {
  frame: Frame;
  parts: RingPart[];
  polygon: P2[];
  map: Set<string>;
  size: number;
  cell: number;
  /** the band ground's height at a world point (the skirt's, build.ts skirtY) */
  groundY: (x: number, z: number) => number;
  /** (P2-1037) the sight corridors' cap (sightCap): the highest top a block may have at a world point */
  cap?: (x: number, z: number, half: number) => number;
}

/**
 * (P2-1037) A sight corridor to a skyline mark: from a named view's eye (world metres) to the mark's aim point (its
 * foot plus the part that must show), `halfM` the mark's half width there. A band block in the wedge between them
 * (half width SIGHT_PAD_M at the eye, halfM + SIGHT_PAD_M at the mark) stands no higher than SIGHT_PAD_M under the
 * line, so the mark shows over the band from that view; the band elsewhere is unchanged.
 */
export interface SightLine {
  id: string;
  eye: V3;
  aim: V3;
  halfM: number;
}
export const SIGHT_PAD_M = 6;

/** The highest top (world y) a block of half width `half` at (x, z) may have to keep every sight line clear. */
export function sightCap(lines: readonly SightLine[], x: number, z: number, half = 0): number {
  let cap = Infinity;
  for (const s of lines) {
    const dx = s.aim[0] - s.eye[0], dz = s.aim[2] - s.eye[2], l2 = dx * dx + dz * dz;
    const t = ((x - s.eye[0]) * dx + (z - s.eye[2]) * dz) / l2;
    if (t <= 0 || t >= 1) continue;
    const side = Math.abs((x - s.eye[0]) * dz - (z - s.eye[2]) * dx) / Math.sqrt(l2);
    if (side - half > s.halfM * t + SIGHT_PAD_M) continue;
    cap = Math.min(cap, s.eye[1] + (s.aim[1] - s.eye[1]) * t - SIGHT_PAD_M);
  }
  return cap;
}

/** The footprints of the band in the game: those outside the edge, off the map tiles, in the band and within MASS_END_KM. */
export function placeFootprints(b: BandBlocksInput, list: readonly { ring: P2[]; tags: { height?: string; levels?: string }; type: string }[], r2g: (p: readonly [number, number]) => [number, number], direct: (p: readonly [number, number]) => [number, number] | null, skip: (real: P2) => boolean = () => false): BandFootprint[] {
  const out: BandFootprint[] = [];
  for (const f of list) {
    const ck = centroid(f.ring);
    // (P2-1021) a rim mark's footprints: the rim draws them at the mark's bearing
    if (skip(ck)) continue;
    const cg = r2g(ck);
    const past = pastEdgeKm(cg, b.polygon);
    const zone = zoneOf(past);
    if (!zone) continue;
    const ra = ringAt(cg, b.parts, b.polygon);
    if (!ra.inside) continue;
    const cw = toWorld(b.frame, cg);
    if (b.map.has(`${Math.floor(cw[0] / b.size)}_${Math.floor(cw[1] / b.size)}`)) continue;
    // the vertices through the warp where it has data, else the centroid's shift (past the warp the shift is held)
    const sh: P2 = [cg[0] - ck[0], cg[1] - ck[1]];
    const ring = f.ring.map((p) => toWorld(b.frame, direct(p) ?? [p[0] + sh[0], p[1] + sh[1]]));
    const hh = footprintHeight(f.tags, f.type);
    out.push({ ring, c: cw, h: hh.h, from: hh.from, type: f.type, zone, part: ra.part, areaM2: ringArea(ring) });
  }
  return out;
}

const shadeBucket = (type: string): number => {
  const g = Math.round((AREA_TYPES[type] ?? (AREA_TYPES.other as { shade: number })).shade * 255);
  return colourBucket((g << 16) | (g << 8) | g);
};

/** The shells: per 250 m tile key a Blocks grid (the tile plus a margin: a footprint goes whole to its centroid's tile). */
export function shellBlocks(b: BandBlocksInput, fps: readonly BandFootprint[]): Map<string, Blocks> {
  const out = new Map<string, Blocks>();
  const margin = 60, s = b.size, g = BAND_SPEC.blockM;
  for (const f of fps) {
    if (f.zone !== 'shell') continue;
    const tx = Math.floor(f.c[0] / s), tz = Math.floor(f.c[1] / s), k = `${tx}_${tz}`;
    let bl = out.get(k);
    if (!bl) { bl = new Blocks(new Grid(tx * s - margin, tz * s - margin, g, (s + 2 * margin) / g, (s + 2 * margin) / g)); out.set(k, bl); }
    const foot = b.groundY(f.c[0], f.c[1]), bucket = shadeBucket(f.type), gr = bl.grid;
    samplePoints(f.ring, SAMPLE_M, 0, (x, z) => {
      const i = Math.floor((x - gr.x0) / g), j = Math.floor((z - gr.z0) / g);
      if (i < 0 || j < 0 || i >= gr.nx || j >= gr.nz) return;
      const q = j * gr.nx + i;
      // (P2-1037) a sight corridor lowers the block under its line, or leaves the ground open
      const top = Math.min(foot + f.h, b.cap ? b.cap(x, z, g) : Infinity);
      if (top <= foot + 1) return;
      if (top > (bl.top[q] as number)) { bl.top[q] = top; bl.bucket[q] = bucket; }
    });
  }
  return out;
}

/** The massing: per 1 km cell key, MASS_M cells of covered area, area times height and area times shade. */
export interface MassCells {
  per: number;
  cells: Map<string, { area: Float32Array; ah: Float32Array; as: Float32Array }>;
}

export function massCells(b: BandBlocksInput, fps: readonly BandFootprint[]): MassCells {
  const per = b.cell / MASS_M;
  const cells: MassCells['cells'] = new Map();
  const a = MASS_SAMPLE_M * MASS_SAMPLE_M;
  for (const f of fps) {
    if (f.zone === 'shell') continue;
    const shade = (AREA_TYPES[f.type] ?? (AREA_TYPES.other as { shade: number })).shade;
    samplePoints(f.ring, MASS_SAMPLE_M, 0, (x, z) => {
      const cx = Math.floor(x / b.cell), cz = Math.floor(z / b.cell), k = `${cx}_${cz}`;
      let c = cells.get(k);
      if (!c) { c = { area: new Float32Array(per * per), ah: new Float32Array(per * per), as: new Float32Array(per * per) }; cells.set(k, c); }
      const q = Math.floor((z - cz * b.cell) / MASS_M) * per + Math.floor((x - cx * b.cell) / MASS_M);
      c.area[q] = (c.area[q] as number) + a;
      c.ah[q] = (c.ah[q] as number) + a * f.h;
      c.as[q] = (c.as[q] as number) + a * shade;
    });
  }
  return { per, cells };
}

/** True when the massing cell at a world point is built (footprints cover MASS_SHARE of it). */
export function massBuilt(mc: MassCells, cell: number, x: number, z: number): boolean {
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const c = mc.cells.get(`${cx}_${cz}`);
  if (!c) return false;
  const q = Math.floor((z - cz * cell) / MASS_M) * mc.per + Math.floor((x - cx * cell) / MASS_M);
  return (c.area[q] as number) >= MASS_SHARE * MASS_M * MASS_M;
}

/** The massing of one 1 km cell as Blocks (the box zone or the card zone, by each cell centre's distance past the edge). */
export function massBlocks(b: BandBlocksInput, mc: MassCells, key: string, zone: 'mass' | 'card'): Blocks | null {
  const c = mc.cells.get(key);
  if (!c) return null;
  const [cx, cz] = key.split('_').map(Number) as [number, number];
  const bl = new Blocks(new Grid(cx * b.cell, cz * b.cell, MASS_M, mc.per, mc.per));
  let any = false;
  for (let j = 0; j < mc.per; j++) for (let i = 0; i < mc.per; i++) {
    const q = j * mc.per + i;
    const area = c.area[q] as number;
    if (area < MASS_SHARE * MASS_M * MASS_M) continue;
    const x = cx * b.cell + (i + 0.5) * MASS_M, z = cz * b.cell + (j + 0.5) * MASS_M;
    const z2 = zoneOf(pastEdgeKm(toKm(b.frame, x, z), b.polygon)) ?? 'card';
    if ((z2 === 'card') !== (zone === 'card')) continue;
    const h = (c.ah[q] as number) / area, sh = (c.as[q] as number) / area;
    const g = Math.round(sh * 255);
    const foot = b.groundY(x, z), top = Math.min(foot + h, b.cap ? b.cap(x, z, MASS_M * 0.71) : Infinity);
    if (top <= foot + 1) continue;
    bl.top[q] = top;
    bl.bucket[q] = colourBucket((g << 16) | (g << 8) | g);
    any = true;
  }
  return any ? bl : null;
}

/**
 * The impostor cards of a cell's card zone Blocks: one card per merged rectangle of one height and shade, its foot at
 * the ground under its middle (less the sink) and its top at the block's height. A card's four corners all stand on
 * its upright line (the middle); NORMAL.x carries the signed half width (far_ring.gd moves it to UV.x: the engine keeps normals unit length), which far_lod.gdshader's `card` mode turns
 * toward the camera (the normal it lights by is the way to the camera).
 */
export function cardMesh(m: FarMesh, bl: Blocks, groundY: (x: number, z: number) => number, origin: V3, spec: LevelSpec = MASS_SPEC, cap?: (x: number, z: number, half: number) => number): number {
  const g = bl.grid;
  const level = (k: number): number => {
    const t = bl.top[k] as number;
    return Number.isFinite(t) ? Math.max(1, Math.round(t / spec.stepM)) * 4096 + (bl.bucket[k] as number) : -1;
  };
  let n = 0;
  for (const r of greedyRects(g.nx, g.nz, level)) {
    let top = Math.floor(r.key / 4096) * spec.stepM;
    const bucket = r.key % 4096;
    const rgb: V3 = [(((bucket >> 8) & 15) << 4) | 8, (((bucket >> 4) & 15) << 4) | 8, ((bucket & 15) << 4) | 8];
    const x = g.x0 + (r.i + r.w / 2) * g.g, z = g.z0 + (r.j + r.h / 2) * g.g;
    const half = (((r.w + r.h) / 2) * g.g) / 2;
    const foot = groundY(x, z) - spec.sinkM;
    // (P2-1037) a card turns to the camera: its whole width counts in a sight corridor, its top is held under the line
    if (cap) top = Math.min(top, cap(x, z, half));
    if (top <= foot + 1) continue;
    const base = m.pos.length / 3;
    for (const [s, y] of [[-1, foot], [1, foot], [1, top], [-1, top]] as const) {
      m.pos.push(x - origin[0], y - origin[1], z - origin[2]);
      m.nrm.push(s * half, 0, 0);
      m.col.push(rgb[0], rgb[1], rgb[2], 255);
    }
    // seen from the camera the corners run left foot, right foot, right top, left top (counter-clockwise): the
    // triangles are wound the other way, the front clockwise (Godot)
    m.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    n++;
  }
  return n;
}

/** The coverage of the footprints' area (a SAMPLE grid off the raster's own) per band part and zone. */
export interface BlockCoverage {
  part: string;
  shellM2: number;
  shellPct: number;
  massM2: number;
  massPct: number;
}

export function blockCoverage(b: BandBlocksInput, fps: readonly BandFootprint[], shells: Map<string, Blocks>, mc: MassCells, partNames: readonly string[], step = 1.7, off = 0.37): BlockCoverage[] {
  const acc = partNames.map(() => ({ sn: 0, sc: 0, mn: 0, mcv: 0 }));
  const tot = { sn: 0, sc: 0, mn: 0, mcv: 0 };
  for (const f of fps) {
    const a = acc[f.part] as (typeof acc)[number];
    if (f.zone === 'shell') {
      const s = b.size;
      const bl = shells.get(`${Math.floor(f.c[0] / s)}_${Math.floor(f.c[1] / s)}`);
      samplePoints(f.ring, step, off, (x, z) => {
        let hit = false;
        if (bl) {
          const gr = bl.grid;
          const i = Math.floor((x - gr.x0) / gr.g), j = Math.floor((z - gr.z0) / gr.g);
          hit = i >= 0 && j >= 0 && i < gr.nx && j < gr.nz && Number.isFinite(bl.top[j * gr.nx + i] as number);
        }
        for (const t of [a, tot]) { t.sn++; if (hit) t.sc++; }
      });
    } else {
      samplePoints(f.ring, step, off, (x, z) => {
        const hit = massBuilt(mc, b.cell, x, z);
        for (const t of [a, tot]) { t.mn++; if (hit) t.mcv++; }
      });
    }
  }
  const area = step * step;
  const pct = (x: number, n: number): number => (n > 0 ? Math.round((1000 * x) / n) / 10 : 0);
  return [...partNames.map((p, i) => ({ part: p, t: acc[i] as typeof tot })), { part: 'all', t: tot }]
    .filter((r) => r.t.sn + r.t.mn > 0)
    .map(({ part, t }) => ({ part, shellM2: Math.round(t.sn * area), shellPct: pct(t.sc, t.sn), massM2: Math.round(t.mn * area), massPct: pct(t.mcv, t.mn) }));
}

/** A shell or massing Blocks grid as a far mesh: the far rings' block method, no ground (the band's ground is the skirt). */
export function bandBlockMesh(bl: Blocks, groundY: (x: number, z: number) => number, spec: LevelSpec, origin: V3): FarMesh {
  const m = emptyMesh();
  blockMesh(m, bl, groundY, spec, origin, 2.0);
  return m;
}

// ---- the bridges over the river past the edge (section 19.6: the far bank, sand bars and the next bridge)

/** Deck width by the way's class, metres; a way of no listed class is no deck (footbridges, tracks). */
export const DECK_WIDTH: Record<string, number> = {
  motorway: 22, trunk: 20, primary: 16, secondary: 12, tertiary: 10, motorway_link: 9, trunk_link: 9, primary_link: 9, rail: 10,
};
/** The deck's top over the band ground, its thickness, and a pier every PIER_M. */
export const DECK_TOP_M = 10;
export const DECK_THICK_M = 2.5;
export const PIER_M = 45;
/** A bridge way shorter than this is a culvert or a flyover joint, not a river bridge. */
export const DECK_MIN_M = 80;

/** One deck segment in world metres: its ends, width and the zone of its middle. */
export interface Deck {
  a: P2;
  b: P2;
  w: number;
  zone: Zone;
}

/**
 * The river bridges of the band: bridge ways (real km lines) DECK_MIN_M or longer that cross water or sand (`river`
 * at one of their points, real km), carried into the game as the footprints are, cut into segments; a segment goes
 * when its middle is in the band, off the map tiles and within MASS_END_KM.
 */
export function bridgeDecks(b: BandBlocksInput, list: readonly { line: P2[]; tags: { highway?: string; railway?: string } }[], r2g: (p: readonly [number, number]) => [number, number], river: (p: P2) => boolean): Deck[] {
  const out: Deck[] = [];
  for (const br of list) {
    const w = DECK_WIDTH[br.tags.railway === 'rail' ? 'rail' : (br.tags.highway ?? '')];
    if (!w || br.line.length < 2) continue;
    let len = 0;
    for (let i = 0; i + 1 < br.line.length; i++) len += Math.hypot((br.line[i + 1] as P2)[0] - (br.line[i] as P2)[0], (br.line[i + 1] as P2)[1] - (br.line[i] as P2)[1]) * 1000;
    if (len < DECK_MIN_M) continue;
    let wet = false;
    for (let i = 0; i + 1 < br.line.length && !wet; i++) {
      const p = br.line[i] as P2, q = br.line[i + 1] as P2;
      for (let t = 0; t <= 1 && !wet; t += 0.25) wet = river([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    if (!wet) continue;
    const g = br.line.map((p) => toWorld(b.frame, r2g(p)));
    for (let i = 0; i + 1 < g.length; i++) {
      const pa = g[i] as P2, pb = g[i + 1] as P2;
      const mid: P2 = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
      const km = toKm(b.frame, mid[0], mid[1]);
      const zone = zoneOf(pastEdgeKm(km, b.polygon));
      if (!zone || !ringAt(km, b.parts, b.polygon).inside) continue;
      if (b.map.has(`${Math.floor(mid[0] / b.size)}_${Math.floor(mid[1] / b.size)}`)) continue;
      out.push({ a: pa, b: pb, w, zone });
    }
  }
  return out;
}

/** Adds one deck segment to `m`: the slab (top, bottom, two sides; its ends meet the next segment) and its piers. */
export function deckMesh(m: FarMesh, d: Deck, groundY: (x: number, z: number) => number, origin: V3, rgb: V3): void {
  const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], l = Math.hypot(dx, dz);
  if (l < 0.5) return;
  const ux = dx / l, uz = dz / l, nx = -uz * (d.w / 2), nz = ux * (d.w / 2);
  const ya = groundY(d.a[0], d.a[1]) + DECK_TOP_M, yb = groundY(d.b[0], d.b[1]) + DECK_TOP_M;
  const P = (x: number, y: number, z: number): V3 => [x - origin[0], y - origin[1], z - origin[2]];
  const L: [P2, P2] = [[d.a[0] + nx, d.a[1] + nz], [d.b[0] + nx, d.b[1] + nz]];
  const R: [P2, P2] = [[d.a[0] - nx, d.a[1] - nz], [d.b[0] - nx, d.b[1] - nz]];
  const t = DECK_THICK_M;
  const up: V3 = [0, 1, 0], down: V3 = [0, -1, 0];
  const nl: V3 = [-uz, 0, ux], nr: V3 = [uz, 0, -ux];
  quad(m, [P(L[0][0], ya, L[0][1]), P(L[1][0], yb, L[1][1]), P(R[1][0], yb, R[1][1]), P(R[0][0], ya, R[0][1])], up, roofRgb(rgb));
  quad(m, [P(L[0][0], ya - t, L[0][1]), P(R[0][0], ya - t, R[0][1]), P(R[1][0], yb - t, R[1][1]), P(L[1][0], yb - t, L[1][1])], down, rgb);
  quad(m, [P(L[0][0], ya - t, L[0][1]), P(L[1][0], yb - t, L[1][1]), P(L[1][0], yb, L[1][1]), P(L[0][0], ya, L[0][1])], nl, rgb);
  quad(m, [P(R[0][0], ya - t, R[0][1]), P(R[0][0], ya, R[0][1]), P(R[1][0], yb, R[1][1]), P(R[1][0], yb - t, R[1][1])], nr, rgb);
  // piers on the segment's own PIER_M marks (from its start), a third of the deck wide, 3 m along
  for (let s = PIER_M / 2; s < l; s += PIER_M) {
    const cx = d.a[0] + ux * s, cz = d.a[1] + uz * s;
    const top = ya + ((yb - ya) * s) / l - t, foot = groundY(cx, cz) - 2;
    const hw = d.w / 6, hl = 1.5;
    const c = (sa: number, sw: number): P2 => [cx + ux * sa * hl - uz * sw * hw, cz + uz * sa * hl + ux * sw * hw];
    const k: P2[] = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
    const ns: V3[] = [[uz, 0, -ux], [ux, 0, uz], [-uz, 0, ux], [-ux, 0, -uz]];
    for (let e = 0; e < 4; e++) {
      const p = k[e] as P2, q = k[(e + 1) % 4] as P2;
      quad(m, [P(p[0], foot, p[1]), P(q[0], foot, q[1]), P(q[0], top, q[1]), P(p[0], top, p[1])], ns[e] as V3, rgb);
    }
  }
}
