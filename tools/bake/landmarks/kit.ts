// What the landmark parts kit needs from the bake (P2-007). The kit itself is procedural GDScript in the game
// (game/world/landmarks/, STYLE_BIBLE.md "Procedural vs file": stand-ins are procedural GDScript): domes, chhatris,
// arches, colonnades, minarets, shikharas and slabs, put together by one recipe per landmark. A landmark the kit
// builds leaves the tile massing (its body, its wall line and the parts the recipe rebuilds), and the landmark file
// gives the recipe its inputs in metres from the landmark's position (x east, z south, y up from its foot):
// - the footprint, the body rings, their main axis and the pad;
// - a fort's wall line as runs on the ground, open where a road passes (the same 20 m pieces as the massing);
// - the parts the kit rebuilds (a fort's gates: footprints tagged historic=city_gate);
// - the Connaught Place blocks as ring sectors (DELHI_WORLD.md "Area blueprints": the uniform two storey white
//   Georgian colonnade ring whatever OSM draws): the parts' angles and radii read as blocks, split where a radial
//   road crosses, kept off every road face.
// Pure.
import type { P2 } from '../geom.ts';
import { pointInRing, ringArea, ringCentroid } from '../geom.ts';
import { mainAxis } from './orient.ts';
import type { PlaceFootprint, Placement } from './place.ts';
import { partHeight, simplifyRing } from './massing.ts';
import { FORT_MARKER_OUT_M, fortInside, isFortWall } from './fortinterior.ts';

export type KitRecipe = 'india_gate' | 'canopy' | 'red_fort' | 'cp_circle' | 'jama_masjid' | 'war_memorial' | 'princely_house' | 'jain_temple' | 'gurudwara' | 'sunehri_masjid';

/** The landmarks the kit builds, by registry id (the pilot heroes, Jama Masjid as a signature, the India Gate canopy). */
export const KIT_RECIPES: Readonly<Record<string, KitRecipe>> = {
  india_gate: 'india_gate',
  netaji_subhash_chandra_bose_s_canopy_q113258441: 'canopy',
  red_fort: 'red_fort',
  cp_circle: 'cp_circle',
  jama_masjid: 'jama_masjid',
  // P2-021: the concentric rings of the National War Memorial in the C-Hexagon (layout study mismatch 5)
  national_war_memorial_q17747063: 'war_memorial',
  // P2-121: the princely houses round the C-Hexagon, named by the owner (landmark_list.json): one recipe builds each
  // on its own footprint (the butterfly plans of the map), with its dome over the hall and its portico on the front
  hyderabad_house: 'princely_house',
  baroda_house: 'princely_house',
  patiala_house: 'princely_house',
  jaipur_house: 'princely_house',
  bikaner_house: 'princely_house',
  // P2-275: the Digambar Jain Lal Mandir at the Chandni Chowk end of Netaji Subhash Marg (golden street plot M6): its
  // red temple with the shikhara spires, the front on the Chowk and the red railing on its plinth along the road
  sri_digambar_lal_jain_temple_way_265824666: 'jain_temple',
  // P2-371: Gurdwara Sis Ganj Sahib, the PD-02 anchor (blueprint pd02 plot S3): its front on the Chowk with the gold
  // domes, the steps, the counters and the Nishan Sahib, and the fountain chowk before it (plot K2), one kit
  gurdwara_sis_ganj_sahib_q5620491: 'gurudwara',
  // P2-624: the Sunehri Masjid of 1721 beside the gurudwara on the Chowk (a marker): its stand-in massing was a flat
  // khaki block at the near right of the first sight of Sis Ganj Sahib (p2371_domes_c7); its kit builds a front on the
  // Chowk: shops at the street, the prayer hall's arches over them and its three gilded domes
  shahi_sunehri_masjid_q16900897: 'sunehri_masjid',
};
/** (P2-371) The fountain chowk (Bhai Mati Das Chowk) the gurudwara's kit builds in the median before it: the centre
 * from the PD-02 study (blueprint pd02 plot K2, game km [0.254, 4.8027]) in the placement's block metres (x = km x *
 * 1000, z = -(km y * 1000); world metres add the block offset 621.6, 467.2: world 875.6, -4335.5), and the bearing of
 * the median there (the Chowk's centre line, 3.1 degrees south of east). */
export const FOUNTAIN_CHOWK = { x: 254, z: -4802.7, alongDeg: 93.1 } as const;
/** A marker this close to the War Memorial's centre (the eternal flame of Amar Jawan Jyoti) is built by its kit (m). */
const WAR_MEMORIAL_SHARED_M = 25;

export const kitRecipe = (id: string): KitRecipe | null => KIT_RECIPES[id] ?? null;

type XZ = [number, number];

export interface KitWallRun {
  /** Points of the wall line: x, ground y, z (m from the landmark's foot). */
  pts: [number, number, number][];
  /** Wall height above the ground at each point (m). */
  h: number[];
}

export interface KitPart {
  id: string;
  ring: XZ[];
  /** Lowest and highest ground under the ring (m from the landmark's foot). */
  base: number;
  top: number;
  name: string | null;
  /** Its height above the ground (the part's data, else its class default), for a part built as a block. */
  height?: number;
  /** A fort's block: `rampart` (a barbican or an outwork, at least 8 m) or `lodge` (a low building of its own on the
   * open ground before the fort, the metro entry: its own height, clad in the fort's stone). */
  kind?: 'rampart' | 'lodge' | 'interior';
  /** An interior building (P2-364): its floors from the map, its building class, and the marker landmark it is
   * (Diwan-i-Aam, the Naubat Khana: placed on its own, built by the fort's kit), else null. */
  levels?: number | null;
  cls?: string | null;
  marker?: string | null;
}

export interface KitSector {
  /** Inner and outer radius (m) and the compass bearings it spans, clockwise from a0 to a1 (a1 > a0, may pass 360). */
  r0: number;
  r1: number;
  a0: number;
  a1: number;
  /** Lowest ground under it (m from the landmark's foot). */
  base: number;
  band: 'inner' | 'outer';
}

export interface KitInput {
  recipe: KitRecipe;
  footprint: XZ[] | null;
  body: XZ[][];
  /** Main axis of the body (else the footprint): compass bearing of the long side, its size and middle. */
  axis: { deg: number; lengthM: number; widthM: number; c: XZ } | null;
  pad: { ring: XZ[]; level: number } | null;
  walls: KitWallRun[];
  /** A fort's dry moat (moat.ts, P2-311 round 2): the band's rings (x, ground y at the bank's top, z; m from the
   * landmark's foot), the depth of its bed under that ground, its width, its outer bank's run and how much of the
   * registry's wall height stands under the ground outside (m, P2-440). The
   * recipe builds the coping on the bank's top and the revetment at the wall's foot. */
  moat?: { rings: [number, number, number][][]; depthM: number; widthM: number; bankM: number; sunkM: number };
  /** The gates of a fort (parts tagged historic=city_gate, and gate landmarks inside its zone). */
  gates: KitPart[];
  /** A fort's buildings near its gates (the barbican, the guard rooms): built as rampart blocks in its stone. */
  blocks: KitPart[];
  /** A fort's buildings inside its walls (P2-364, fortinterior.ts): each built as the real building it is. */
  interior?: KitPart[];
  sectors: KitSector[];
  /** A ring landmark (the War Memorial): the ground round its centre by radius, m from its foot (the median of 24
   * bearings, the lowest), so its rings sit on the ground the bake made. */
  rings?: { r: number; y: number; lo: number }[];
  /**
   * A princely house (P2-121): the middle of its hall (the point of the footprint farthest from its outline, where the
   * dome stands) and the radius of the circle that fits there, the compass bearing its entrance front faces (the
   * registry's front bearing, not snapped to the footprint's axis: a butterfly plan has no one axis) and how far the
   * front wall stands from the hall's middle along that bearing (m).
   */
  house?: { hall: XZ; hallR: number; frontDeg: number; frontM: number };
  /**
   * A temple on a street (P2-275, the Lal Mandir): every side of its body ring, m from its foot, with the distance
   * outward to the first road or paved street (m, sampled every metre to TEMPLE_STREET_M; -1 when none): the sides that
   * face a street get the front, the others are party walls.
   */
  temple?: { sides: { a: XZ; b: XZ; streetM: number }[] };
  /** (P2-371) The gurudwara's front bearing (the registry's, deg) and the fountain chowk before it: its centre (x,
   * ground y, z; m from the foot) and the bearing of the median it stands in. */
  gurudwara?: { frontDeg: number; fountain: [number, number, number]; alongDeg: number };
  /** (P2-624) The Sunehri Masjid's front bearing (deg): the registry's, else the Chowk's normal (its centre line's bearing less 90). */
  masjid?: { frontDeg: number };
}

/** The point inside a ring farthest from its outline (to `step` m) and its distance to the outline. */
export function hallOf(ring: readonly P2[], step = 0.5): { x: number; z: number; r: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of ring) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const edgeDist = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j] as P2;
      const b = ring[i] as P2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    }
    return best;
  };
  let best = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, r: -1 };
  let cell = Math.max(step, Math.max(maxX - minX, maxZ - minZ) / 40);
  let box = { minX, maxX, minZ, maxZ };
  // a coarse grid, then finer grids round the best point
  for (let pass = 0; pass < 6; pass++) {
    for (let x = box.minX; x <= box.maxX + 1e-9; x += cell) {
      for (let z = box.minZ; z <= box.maxZ + 1e-9; z += cell) {
        if (!pointInRing({ x, z }, ring)) continue;
        const r = edgeDist(x, z);
        if (r > best.r + 1e-9) best = { x, z, r };
      }
    }
    if (cell <= step) break;
    box = { minX: best.x - cell, maxX: best.x + cell, minZ: best.z - cell, maxZ: best.z + cell };
    cell = Math.max(step, cell / 4);
  }
  return best;
}

/** How far a ring's outline stands from a point inside it along a compass bearing (the first crossing: the wall of the hall itself, not a wing beyond a forecourt; m). */
export function frontDistance(ring: readonly P2[], from: P2, bearingDeg: number): number {
  const a = (bearingDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dz = -Math.cos(a);
  let near = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[j] as P2;
    const q = ring[i] as P2;
    const ex = q.x - p.x;
    const ez = q.z - p.z;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p.x - from.x) * ez - (p.z - from.z) * ex) / den;
    const u = ((p.x - from.x) * dz - (p.z - from.z) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) near = Math.min(near, t);
  }
  return Number.isFinite(near) ? near : 0;
}

/** Radii the War Memorial's ground is read at (m): its rings, kerbs and walls (recipes/war_memorial.gd). */
export const WAR_MEMORIAL_RADII = [6, 10, 15, 21, 24.5, 30, 33, 38, 43, 48, 53.5, 58, 62.5, 68.5];

/** The ground round a point by radius: median and lowest of `n` bearings, m over y0. */
export function groundRings(cx: number, cz: number, radii: readonly number[], at: (x: number, z: number) => number, y0: number, n = 24): { r: number; y: number; lo: number }[] {
  return radii.map((r) => {
    const ys: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / n;
      const y = at(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
      if (Number.isFinite(y)) ys.push(y - y0);
    }
    ys.sort((a, b) => a - b);
    return { r, y: ys.length ? r2(ys[Math.floor(ys.length / 2)] as number) : 0, lo: ys.length ? r2(ys[0] as number) : 0 };
  });
}

export interface KitBuild {
  inputs: Map<string, KitInput>;
  /** Footprints the kit rebuilds: they leave the tile massing. */
  takenParts: Set<string>;
  /** Landmarks another landmark's kit builds (a fort's gate placed on its own): id to the builder's id. */
  builtBy: Map<string, string>;
  /** Parts nobody builds (P2-275): a fort's machine-learned footprints on the open ground before it (the seasonal
   * fair's rides and tents, temporary event sets), by landmark id. They stay taken, so no plain building stands there. */
  cleared: Map<string, string[]>;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** A fort's buildings this near a gate (m, centre to centre) are its barbican and guard rooms. */
const FORT_GATE_REACH_M = 110;
/** A fort's building outside its wall line and this near it (m) is part of the fortification (an outwork, a bastion). */
const FORT_OUTWORK_M = 70;

/** Whether a point lies outside a fort's wall line (further from the middle than the wall) and within FORT_OUTWORK_M of it. */
export function outsideWall(c: P2, p: Pick<Placement, 'x' | 'z' | 'walls'>): boolean {
  const w = wallSide(c, p);
  return w.outside && w.distM <= FORT_OUTWORK_M;
}

/** Whether a point lies outside a fort's wall line further than FORT_OUTWORK_M: the open ground before the fort. */
export function onOpenGround(c: P2, p: Pick<Placement, 'x' | 'z' | 'walls'>): boolean {
  const w = wallSide(c, p);
  return w.outside && w.distM > FORT_OUTWORK_M;
}

/** Sources of footprints found by a model on imagery (no survey, no tags): a tent or a fair ride reads as a building. */
const MACHINE_SOURCES = /^overture:(google|microsoft|esri)$/;

/** Whether a footprint is a machine-learned outline with nothing known of it (no height, levels, class or name). */
export function machineOnly(f: Pick<PlaceFootprint, 'source' | 'height' | 'levels' | 'tags'>): boolean {
  if (!f.source || !MACHINE_SOURCES.test(f.source)) return false;
  if (f.height !== null || f.levels !== null || f.tags['name']) return false;
  const cls = f.tags['building'];
  return cls === undefined || cls === 'yes';
}

/** The side of a fort's wall line a point lies on and its distance to the line (m). */
function wallSide(c: P2, p: Pick<Placement, 'x' | 'z' | 'walls'>): { outside: boolean; distM: number } {
  let best = Infinity;
  let foot: P2 | null = null;
  for (const w of p.walls) {
    const n = w.pts.length;
    for (let k = 0; k < (w.closed ? n : n - 1); k++) {
      const a = w.pts[k] as P2;
      const b = w.pts[(k + 1) % n] as P2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2));
      const q = { x: a.x + dx * t, z: a.z + dz * t };
      const d = Math.hypot(c.x - q.x, c.z - q.z);
      if (d < best) {
        best = d;
        foot = q;
      }
    }
  }
  if (!foot) return { outside: false, distM: Infinity };
  return { outside: Math.hypot(c.x - p.x, c.z - p.z) > Math.hypot(foot.x - p.x, foot.z - p.z), distM: best };
}
const WALL_PIECE_M = 20;
/** The ground outside a moat is read this far past its width (m), outward from the wall; the moat is looked for this
 * far out from the wall line (past the wall's foot, 4 m out, and the bank). */
const MOAT_REACH_M = 4;
const MOAT_PROBE_M = 6;
const MOAT_SLOPE_M = 1.5;

/** How far out from a temple's side the street is looked for (m). */
const TEMPLE_STREET_M = 45;

/**
 * The sides of a temple's ring (each at least 4 m) with the distance outward to the first road or paved street:
 * `ground` is NaN on a road face (a paved street is a road face too). Pure.
 */
export function templeSides(ring: readonly P2[], ground: (x: number, z: number) => number, loc: (q: P2) => XZ): { a: XZ; b: XZ; streetM: number }[] {
  const r = ring.length > 1 && Math.hypot((ring[0] as P2).x - (ring[ring.length - 1] as P2).x, (ring[0] as P2).z - (ring[ring.length - 1] as P2).z) < 0.05 ? ring.slice(0, -1) : ring.slice();
  const sign = ringArea(r) > 0 ? 1 : -1;
  const out: { a: XZ; b: XZ; streetM: number }[] = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i] as P2;
    const b = r[(i + 1) % r.length] as P2;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 4) continue;
    // outward normal (the same rule as Tris.prism's side faces)
    const nx = (sign * (b.z - a.z)) / len;
    const nz = (-sign * (b.x - a.x)) / len;
    let streetM = -1;
    for (let d = 1; d <= TEMPLE_STREET_M && streetM < 0; d++) {
      for (const t of [0.25, 0.5, 0.75]) {
        if (!Number.isFinite(ground(a.x + (b.x - a.x) * t + nx * d, a.z + (b.z - a.z) * t + nz * d))) {
          streetM = d;
          break;
        }
      }
    }
    out.push({ a: loc(a), b: loc(b), streetM });
  }
  return out;
}

/** The hall and the front of a princely house, m from the landmark's position. */
function houseOf(ring: readonly P2[], p: Pick<Placement, 'x' | 'z' | 'yawDeg' | 'frontBearingDeg'>): NonNullable<KitInput['house']> {
  const hall = hallOf(ring);
  const frontDeg = p.frontBearingDeg ?? p.yawDeg ?? 180;
  return { hall: [r2(hall.x - p.x), r2(hall.z - p.z)], hallR: r2(hall.r), frontDeg: r2(frontDeg), frontM: r2(frontDistance(ring, hall, frontDeg)) };
}

/** Compass bearing (0 north = -z, 90 east) of a point around an origin. */
export const compassOf = (dx: number, dz: number): number => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;

/**
 * The kit inputs of every placed landmark with a recipe. `ground` is the solved ground (NaN under a road), `fallback`
 * the ground model, `yOf` the foot of a landmark (its pad level, else the ground at its position).
 */
export function buildKitInputs(placements: readonly Placement[], footprints: ReadonlyMap<string, PlaceFootprint>, ground: (x: number, z: number) => number, fallback: (x: number, z: number) => number, yOf: (p: Placement) => number): KitBuild {
  const inputs = new Map<string, KitInput>();
  const takenParts = new Set<string>();
  const builtBy = new Map<string, string>();
  const cleared = new Map<string, string[]>();
  const at = (x: number, z: number): number => {
    const y = ground(x, z);
    return Number.isFinite(y) ? y : fallback(x, z);
  };
  for (const p of placements) {
    const recipe = kitRecipe(p.id);
    if (!recipe || p.mode === 'point') continue;
    const y0 = yOf(p);
    const loc = (q: P2): XZ => [r2(q.x - p.x), r2(q.z - p.z)];
    const ring = (rg: readonly P2[]): XZ[] => simplifyRing(rg, 0.15).map(loc);
    const axisRing = p.body[0] ?? p.footprint;
    const ax = axisRing ? mainAxis(axisRing) : null;
    const parts = p.partIds.map((id) => footprints.get(id)).filter((f): f is PlaceFootprint => !!f);
    const partOf = (f: PlaceFootprint): KitPart => {
      let lo = Infinity;
      let hi = -Infinity;
      for (const q of f.ring) {
        const y = at(q.x, q.z);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
      return { id: f.id, ring: ring(f.ring), base: r2(lo - y0), top: r2(hi - y0), name: f.tags['name'] ?? null };
    };
    const gates = parts.filter((f) => f.tags['historic'] === 'city_gate').map(partOf);
    for (const g of gates) takenParts.add(g.id);
    if (recipe === 'red_fort' && p.zone) {
      // a gate of the fort placed as a landmark of its own (the Lahori Gate): the fort's kit builds it
      for (const q of placements) {
        if (q === p || q.mode !== 'structure' || q.shape !== 'gate' || !q.body[0] || kitRecipe(q.id)) continue;
        if (!pointInRing({ x: q.x, z: q.z }, p.zone.ring)) continue;
        const qy = q.pad ? q.pad.level : at(q.x, q.z);
        const g: KitPart = { id: q.id, ring: ring(q.body[0]), base: r2(qy - y0), top: r2(qy - y0), name: q.name };
        // the same gate as a part of the fort and as a landmark of its own: the landmark wins
        const qc = { x: q.x - p.x, z: q.z - p.z };
        const dup = gates.findIndex((o) => {
          const c = ringCentroid(o.ring.map(([x, z]) => ({ x, z })));
          return Math.hypot(c.x - qc.x, c.z - qc.z) < 40;
        });
        if (dup >= 0) gates.splice(dup, 1, g);
        else gates.push(g);
        builtBy.set(q.id, p.id);
      }
    }
    // the flame at the foot of the obelisk is a landmark of its own in the registry (Amar Jawan Jyoti): the memorial's kit builds it
    if (recipe === 'war_memorial') {
      for (const q of placements) if (q !== p && !kitRecipe(q.id) && Math.hypot(q.x - p.x, q.z - p.z) < WAR_MEMORIAL_SHARED_M) builtBy.set(q.id, p.id);
    }
    // a fort's buildings round its gates (the barbican in front of the Lahori Gate) are rampart, not plain prisms
    const blocks: KitPart[] = [];
    const interior: KitPart[] = [];
    if (recipe === 'red_fort') {
      const centres = gates.map((g) => ringCentroid(g.ring.map(([x, z]) => ({ x, z }))));
      // (P2-364) inside the outer wall line: the fort's own buildings, each built as the real one; the strips of the
      // wall itself (building=wall) are the rampart the kit builds
      const inside = fortInside(p.walls, { x: p.x, z: p.z }, centres.map((g) => ({ x: g.x + p.x, z: g.z + p.z })));
      for (const f of parts) {
        if (takenParts.has(f.id) || f.tags['historic'] === 'city_gate') continue;
        const c = ringCentroid(f.ring as P2[]);
        if (isFortWall(f.tags)) {
          takenParts.add(f.id);
          continue;
        }
        if (inside(c)) {
          interior.push({ ...partOf(f), height: r2(partHeight(f)), kind: 'interior', levels: f.levels, cls: f.tags['building'] ?? null, marker: null });
          takenParts.add(f.id);
          continue;
        }
        const nearGate = centres.some((g) => Math.hypot(c.x - p.x - g.x, c.z - p.z - g.z) < FORT_GATE_REACH_M);
        if (nearGate || outsideWall(c, p)) {
          blocks.push({ ...partOf(f), height: r2(partHeight(f)), kind: 'rampart' });
          takenParts.add(f.id);
          continue;
        }
        // (P2-364) neither out on the open ground nor an outwork: a building of the fort on its wall line (a kiosk on
        // the river wall), built with the interior; nothing of the fort stays a plain massing block
        if (!onOpenGround(c, p)) {
          interior.push({ ...partOf(f), height: r2(partHeight(f)), kind: 'interior', levels: f.levels, cls: f.tags['building'] ?? null, marker: null });
          takenParts.add(f.id);
          continue;
        }
        // the open ground before the fort (the Lal Qila ground by Netaji Subhash Marg, P2-275): no fort building
        // stands there (layout study red_fort_surroundings "Open space and trees", fact pd01_fort_side_open). The
        // footprints a model found on imagery are the seasonal fair and event sets: nothing is built. A building the
        // map knows (the metro entry) is a low lodge in the fort's stone, at its own height.
        if (machineOnly(f)) {
          const list = cleared.get(p.id) ?? [];
          list.push(f.id);
          cleared.set(p.id, list);
        } else blocks.push({ ...partOf(f), height: r2(partHeight(f)), kind: 'lodge' });
        takenParts.add(f.id);
      }
    }
    if (recipe === 'red_fort') {
      // (P2-364) the marker structures inside the walls (the Diwan-i-Aam, the Naubat Khana, the palaces on the river
      // side): the fort's kit builds them, so their stand-in massing leaves the tiles
      const centres = gates.map((g) => ringCentroid(g.ring.map(([x, z]) => ({ x: x + p.x, z: z + p.z }))));
      const inside = fortInside(p.walls, { x: p.x, z: p.z }, centres, -FORT_MARKER_OUT_M);
      for (const q of placements) {
        if (q === p || q.mode !== 'structure' || q.shape === 'gate' || !q.body[0] || kitRecipe(q.id) || builtBy.has(q.id)) continue;
        if (!inside({ x: q.x, z: q.z })) continue;
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of q.body[0]) {
          const y = at(v.x, v.z);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        interior.push({ id: q.id, ring: ring(q.body[0]), base: r2(lo - y0), top: r2(hi - y0), name: q.name, height: r2(q.heightM ?? q.massingHeightM), kind: 'interior', levels: null, cls: null, marker: q.id });
        builtBy.set(q.id, p.id);
      }
      interior.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
    let sectors: KitSector[] = [];
    if (recipe === 'cp_circle') {
      const res = cpSectors(p, parts, ground, at, y0);
      sectors = res.sectors;
      for (const id of res.used) takenParts.add(id);
    }
    inputs.set(p.id, {
      recipe,
      footprint: p.footprint ? ring(p.footprint) : null,
      body: p.body.map(ring),
      axis: ax ? { deg: r2(ax.axisDeg), lengthM: r2(ax.lengthM), widthM: r2(ax.widthM), c: loc(ax.centre) } : null,
      pad: p.pad ? { ring: ring(p.pad.ring), level: r2(p.pad.level - y0) } : null,
      walls: wallRuns(p, ground, y0),
      ...(p.moat ? { moat: { rings: p.moat.rings.map((r) => r.map((q): [number, number, number] => [r2(q.x - p.x), r2(ground(q.x, q.z) - y0), r2(q.z - p.z)])), depthM: p.moat.depthM, widthM: p.moat.widthM, bankM: p.moat.bankM, sunkM: p.moat.sunkM } } : {}),
      gates,
      blocks,
      ...(recipe === 'red_fort' ? { interior } : {}),
      sectors,
      ...(recipe === 'war_memorial' ? { rings: groundRings(p.x, p.z, WAR_MEMORIAL_RADII, at, y0) } : {}),
      ...(recipe === 'princely_house' && axisRing ? { house: houseOf(axisRing, p) } : {}),
      ...((recipe === 'jain_temple' || recipe === 'gurudwara') && axisRing ? { temple: { sides: templeSides(simplifyRing(axisRing, 0.15), ground, loc) } } : {}),
      ...(recipe === 'gurudwara'
        ? { gurudwara: { frontDeg: r2(p.frontBearingDeg ?? p.yawDeg ?? 0), fountain: [r2(FOUNTAIN_CHOWK.x - p.x), r2(at(FOUNTAIN_CHOWK.x, FOUNTAIN_CHOWK.z) - y0), r2(FOUNTAIN_CHOWK.z - p.z)] as [number, number, number], alongDeg: FOUNTAIN_CHOWK.alongDeg } }
        : {}),
      ...(recipe === 'sunehri_masjid' ? { masjid: { frontDeg: r2(p.frontBearingDeg ?? FOUNTAIN_CHOWK.alongDeg - 90) } } : {}),
    });
  }
  return { inputs, takenParts, builtBy, cleared };
}

/** A fort's wall line as runs on the solved ground: the 20 m pieces of the massing, a run ends where a road passes. */
export function wallRuns(p: Pick<Placement, 'walls' | 'x' | 'z'> & { moat?: Placement['moat'] }, ground: (x: number, z: number) => number, y0: number): KitWallRun[] {
  const runs: KitWallRun[] = [];
  // a wall that rises out of the moat's bed (moat.ts): the moat lies past its foot (probed MOAT_PROBE_M out), the wall
  // stands on the bed there and its height over the ground outside the moat (read MOAT_REACH_M past the band's width)
  // gets the drop to the bed added, so its crest runs on level with the wall beside it
  const moat = p.moat ?? null;
  const centre = { x: p.x, z: p.z };
  const inMoat = (q: P2): boolean => !!moat && moat.rings.some((r) => pointInRing(q, r));
  const foot = (q: P2, o: P2, gq: number): { y: number; drop: number } => {
    if (!moat) return { y: gq, drop: 0 };
    const pr = { x: q.x + o.x * MOAT_PROBE_M, z: q.z + o.z * MOAT_PROBE_M };
    if (!inMoat(pr)) return { y: gq, drop: 0 };
    // (the middle of a few points out on the bed: one may still be on the step down from the wall's footing, one in
    // the drain that runs along the moat's floor)
    const beds: number[] = [];
    for (const d of [MOAT_PROBE_M, MOAT_PROBE_M + 3, MOAT_PROBE_M + 6]) {
      const gb = ground(q.x + o.x * d, q.z + o.z * d);
      if (Number.isFinite(gb) && inMoat({ x: q.x + o.x * d, z: q.z + o.z * d })) beds.push(gb);
    }
    beds.sort((u, v) => u - v);
    const bed = Math.min(gq, beds.length ? (beds[Math.floor(beds.length / 2)] as number) : gq);
    const ref = ground(q.x + o.x * (moat.widthM + MOAT_REACH_M), q.z + o.z * (moat.widthM + MOAT_REACH_M));
    const y = Number.isFinite(bed) ? bed : gq;
    // (the ground outside may rise or fall a little, never by more than MOAT_SLOPE_M: a probe that lands in the moat
    // again or on a bank reads the moat's own depth)
    return { y, drop: Number.isFinite(ref) ? Math.max(moat.depthM - MOAT_SLOPE_M, Math.min(moat.depthM + MOAT_SLOPE_M, ref - y)) : moat.depthM };
  };
  for (const w of p.walls) {
    const n = w.pts.length;
    let cur: KitWallRun | null = null;
    const close = (): void => {
      if (cur && cur.pts.length >= 2) runs.push(cur);
      cur = null;
    };
    for (let k = 0; k < (w.closed ? n : n - 1); k++) {
      const a = w.pts[k] as P2;
      const b = w.pts[(k + 1) % n] as P2;
      const ha = w.heights[k] as number;
      const hb = w.heights[(k + 1) % n] as number;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(len / WALL_PIECE_M));
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const s: P2 = { x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0 };
        const e: P2 = { x: a.x + (b.x - a.x) * t1, z: a.z + (b.z - a.z) * t1 };
        const gs = ground(s.x, s.z);
        const ge = ground(e.x, e.z);
        const gm = ground((s.x + e.x) / 2, (s.z + e.z) / 2);
        if (!Number.isFinite(gs) || !Number.isFinite(ge) || !Number.isFinite(gm)) {
          close();
          continue;
        }
        let o = { x: (e.z - s.z) / (len / steps || 1), z: -(e.x - s.x) / (len / steps || 1) };
        if (o.x * ((s.x + e.x) / 2 - centre.x) + o.z * ((s.z + e.z) / 2 - centre.z) < 0) o = { x: -o.x, z: -o.z };
        const fs = foot(s, o, gs);
        const fe = foot(e, o, ge);
        const c: KitWallRun = cur ?? { pts: [[r2(s.x - p.x), r2(fs.y - y0), r2(s.z - p.z)]], h: [r2(ha + (hb - ha) * t0 + fs.drop)] };
        cur = c;
        c.pts.push([r2(e.x - p.x), r2(fe.y - y0), r2(e.z - p.z)]);
        c.h.push(r2(ha + (hb - ha) * t1 + fe.drop));
      }
    }
    close();
  }
  return runs;
}

/** A merged angular interval of a band, in compass degrees (a1 > a0, may pass 360). */
interface Span {
  a0: number;
  a1: number;
  ids: string[];
  radii: number[];
}

/** Parts whose centre lies nearer the middle than this are not ring blocks (park kiosks, the metro entrances). */
const CP_MIN_R = 90;
/** A ring block is a part of at least this area (m2): the many small parts round them are kiosks and back sheds. */
const CP_SEED_M2 = 1000;
/** Two seeds of one block are this close in angle at most (deg); a radial road opens a wider gap. */
const CP_MERGE_DEG = 2.5;
/** A block narrower than this (deg) or shallower than CP_MIN_DEPTH_M is not built. */
const CP_MIN_SPAN_DEG = 3;
const CP_MIN_DEPTH_M = 8;
/** The kit keeps this far off a road face (m). */
const CP_ROAD_CLEAR_M = 1;
const STEP_DEG = 0.25;
/** A gap between two blocks wider than this (deg) is filled with a block (a radial road is narrower). */
const CP_FILL_GAP_DEG = 8;

/**
 * The Connaught Place blocks as ring sectors around the landmark's position (the middle of the rings). The large
 * parts are the blocks: split into the inner and the outer ring at the widest gap of their centre radii (the Middle
 * Circle), merged by angle into blocks. Within a block's angles and radii the sectors are the road free ground: the
 * radii no road crosses at any angle of the block (a service lane along the ring splits a block in two), then the
 * angles where that band meets no road (a radial road splits it), each pulled off the roads by CP_ROAD_CLEAR_M.
 */
export function cpSectors(p: Pick<Placement, 'x' | 'z' | 'zone'>, parts: readonly PlaceFootprint[], ground: (x: number, z: number) => number, at: (x: number, z: number) => number, y0: number): { sectors: KitSector[]; used: string[] } {
  const all = parts
    .map((f) => {
      const c = ringCentroid(f.ring as P2[]);
      return { f, rc: Math.hypot(c.x - p.x, c.z - p.z), ac: compassOf(c.x - p.x, c.z - p.z), area: Math.abs(ringArea(f.ring as P2[])) };
    })
    .filter((c) => c.rc >= CP_MIN_R);
  const seeds = all.filter((c) => c.area >= CP_SEED_M2);
  if (seeds.length < 2) return { sectors: [], used: [] };
  const rs = seeds.map((c) => c.rc).sort((a, b) => a - b);
  let split = (rs[0] as number) + 1;
  let gap = -1;
  for (let i = 1; i < rs.length; i++) {
    const d = (rs[i] as number) - (rs[i - 1] as number);
    if (d > gap) {
      gap = d;
      split = ((rs[i] as number) + (rs[i - 1] as number)) / 2;
    }
  }
  const pt = (r: number, a: number): P2 => ({ x: p.x + r * Math.sin((a * Math.PI) / 180), z: p.z - r * Math.cos((a * Math.PI) / 180) });
  const road = (r: number, a: number): boolean => {
    const q = pt(r, a);
    return !Number.isFinite(ground(q.x, q.z));
  };
  const sectors: KitSector[] = [];
  const used: string[] = [];
  for (const band of ['inner', 'outer'] as const) {
    const inBand = (rc: number): boolean => (band === 'inner' ? rc < split : rc >= split);
    const spans: Span[] = seeds.filter((c) => inBand(c.rc)).map((c) => {
      let lo = Infinity;
      let hi = -Infinity;
      const radii: number[] = [];
      for (const q of c.f.ring) {
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const d = ((compassOf(dx, dz) - c.ac + 540) % 360) - 180;
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
        radii.push(Math.hypot(dx, dz));
      }
      let a0 = c.ac + lo;
      let a1 = c.ac + hi;
      while (a0 < 0) {
        a0 += 360;
        a1 += 360;
      }
      return { a0, a1, ids: [c.f.id], radii };
    });
    spans.sort((a, b) => a.a0 - b.a0);
    const merged: Span[] = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s.a0 <= last.a1 + CP_MERGE_DEG) {
        last.a1 = Math.max(last.a1, s.a1);
        last.ids.push(...s.ids);
        last.radii.push(...s.radii);
      } else merged.push({ ...s, ids: [...s.ids], radii: [...s.radii] });
    }
    if (merged.length > 1) {
      const first = merged[0] as Span;
      const last = merged[merged.length - 1] as Span;
      if (first.a0 + 360 <= last.a1 + CP_MERGE_DEG) {
        last.a1 = Math.max(last.a1, first.a1 + 360);
        last.ids.push(...first.ids);
        last.radii.push(...first.radii);
        merged.shift();
      }
    }
    // the ring is uniform whatever OSM draws (the owner's blueprint rule): where the map has no large part between
    // two blocks, a block of the band's depth fills the gap, and the road test below leaves the radial roads open
    if (merged.length) {
      const all = merged.flatMap((m) => m.radii).sort((a, b) => a - b);
      const q = (t: number): number => all[Math.min(all.length - 1, Math.max(0, Math.round(t * (all.length - 1))))] as number;
      const lo = q(0.05);
      const hi = q(0.95);
      const fill: Span[] = [];
      for (let i = 0; i < merged.length; i++) {
        const a = merged[i] as Span;
        const b = merged[(i + 1) % merged.length] as Span;
        const b0 = i + 1 < merged.length ? b.a0 : b.a0 + 360;
        if (b0 - a.a1 > CP_FILL_GAP_DEG) fill.push({ a0: a.a1 + STEP_DEG, a1: b0 - STEP_DEG, ids: [], radii: [lo, hi] });
      }
      merged.push(...fill);
    }
    for (const m of merged) {
      const sorted = m.radii.slice().sort((a, b) => a - b);
      const pick = (q: number): number => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] as number;
      const rLo = Math.floor(pick(0.03));
      const rHi = Math.ceil(pick(0.97));
      // first split the block where a road crosses its middle radius (a radial road or a lane through it), then in
      // each piece take the radii no road crosses at any of its angles, then the angles clear at all those radii
      const rmid = (rLo + rHi) / 2;
      for (const [b0, b1] of angleRuns(m.a0, m.a1, (a) => !road(rmid, a))) {
        if (b1 - b0 < CP_MIN_SPAN_DEG) continue;
        for (const [fr0, fr1] of radialRuns(rLo, rHi, (r) => {
          for (let a = b0 + 0.5; a <= b1 - 0.5 + 1e-9; a += STEP_DEG * 2) if (road(r, a)) return false;
          return true;
        })) {
          const r0 = fr0 + CP_ROAD_CLEAR_M;
          const r1 = fr1 - CP_ROAD_CLEAR_M;
          if (r1 - r0 < CP_MIN_DEPTH_M) continue;
          const rm = (r0 + r1) / 2;
          const clearDeg = (CP_ROAD_CLEAR_M / rm) * (180 / Math.PI);
          const clearAt = (a: number): boolean => {
            for (let r = r0 - CP_ROAD_CLEAR_M; r <= r1 + CP_ROAD_CLEAR_M + 1e-9; r += 1) if (road(r, a)) return false;
            return true;
          };
          for (const [x0, x1] of angleRuns(b0, b1, clearAt)) {
            const a0 = x0 + clearDeg;
            const a1 = x1 - clearDeg;
            if (a1 - a0 < CP_MIN_SPAN_DEG) continue;
            let base = Infinity;
            for (let a = a0; a <= a1 + 1e-9; a += 1) for (const r of [r0, rm, r1]) base = Math.min(base, at(pt(r, a).x, pt(r, a).z));
            sectors.push({ r0: r2(r0), r1: r2(r1), a0: r2(a0), a1: r2(a1), base: r2(base - y0), band });
          }
        }
      }
    }
  }
  // every part (seed or small) whose centre lies in a sector is rebuilt by the kit
  for (const c of all) {
    if (sectors.some((s) => c.rc >= s.r0 - 2 && c.rc <= s.r1 + 2 && angleIn(c.ac, s.a0 - 0.5, s.a1 + 0.5))) used.push(c.f.id);
  }
  return { sectors, used };
}

/** Runs of bearings from a0 to a1 (STEP_DEG apart) where `ok` holds: [first, last] of each. */
function angleRuns(a0: number, a1: number, ok: (a: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let s0: number | null = null;
  for (let a = a0; a <= a1 + 1e-9; a += STEP_DEG) {
    const good = ok(a);
    if (good && s0 === null) s0 = a;
    if ((!good || a + STEP_DEG > a1 + 1e-9) && s0 !== null) {
      runs.push([s0, good ? a : a - STEP_DEG]);
      s0 = null;
    }
  }
  return runs;
}

/** Runs of whole metres from r0 to r1 where `ok` holds. */
function radialRuns(r0: number, r1: number, ok: (r: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let s0: number | null = null;
  for (let r = r0; r <= r1; r += 1) {
    const good = ok(r);
    if (good && s0 === null) s0 = r;
    if ((!good || r === r1) && s0 !== null) {
      runs.push([s0, good ? r : r - 1]);
      s0 = null;
    }
  }
  return runs;
}

/** Whether compass bearing a lies in [a0, a1] (a1 > a0, possibly past 360). */
export function angleIn(a: number, a0: number, a1: number): boolean {
  let x = a;
  while (x < a0) x += 360;
  while (x - 360 >= a0) x -= 360;
  return x <= a1;
}

