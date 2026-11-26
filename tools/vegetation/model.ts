// Vegetation by area (P2-037): the species and the planting levels. Pure data and small helpers, shared by the
// placement (plan.ts), its driver (build.mjs) and the game, which reads the species table from the index the driver
// writes (game/data/vegetation/index.json).
//
// Species are the common Delhi street and park trees as they look in November (no gulmohar or amaltas flowers in
// that season; their crowns are green). Sizes are mature street trees from the area sheets (harness/design/areas/
// *.md "Trees and planting": neem and jamun 10 to 16 m, rain trees and peepal 15 to 20 m with wide crowns, ashoka a
// narrow dark column). `crown` is the crown radius, `spread` widens it sideways and `tall` stretches it up (the game's
// tree mesh is one crown deformed per instance), `leaf` and `bark` are sRGB colours, `dense` how closed the crown is.

export interface Species {
  id: string;
  /** Height range (m). */
  h: [number, number];
  /** Crown radius range (m). */
  crown: [number, number];
  spread: number;
  tall: number;
  leaf: string;
  /** A second leaf tone mixed in per clump (new growth, sun side). */
  leaf2: string;
  bark: string;
  dense: number;
  /** The game's crown build (game/world/vegetation/crowns.gd BUILDS, P2-436): broad (plant_meshes.gd), neem or arjun. */
  build?: 'broad' | 'neem' | 'arjun';
}

export const SPECIES: Species[] = [
  { id: 'neem', h: [10, 14], crown: [4.0, 5.5], spread: 1.0, tall: 0.95, leaf: '#4f6a2c', leaf2: '#6d8a3e', bark: '#4a3f36', dense: 0.8, build: 'neem' },
  { id: 'jamun', h: [11, 16], crown: [4.5, 6.0], spread: 0.95, tall: 1.1, leaf: '#33502a', leaf2: '#4c6a32', bark: '#5a5048', dense: 0.95 },
  { id: 'peepal', h: [13, 18], crown: [6.0, 8.0], spread: 1.2, tall: 0.95, leaf: '#55732f', leaf2: '#7a9446', bark: '#6f6a60', dense: 0.75 },
  { id: 'arjun', h: [15, 20], crown: [4.0, 5.5], spread: 0.75, tall: 1.3, leaf: '#4a6630', leaf2: '#647f3c', bark: '#b5ab98', dense: 0.7, build: 'arjun' },
  { id: 'rain_tree', h: [14, 19], crown: [8.0, 11.0], spread: 1.45, tall: 0.65, leaf: '#4a682c', leaf2: '#68853a', bark: '#4d4339', dense: 0.8 },
  { id: 'gulmohar', h: [8, 12], crown: [5.0, 7.0], spread: 1.4, tall: 0.6, leaf: '#5c7d30', leaf2: '#7e9a40', bark: '#5d5650', dense: 0.6 },
  { id: 'amaltas', h: [8, 11], crown: [3.5, 4.5], spread: 0.9, tall: 1.0, leaf: '#58772e', leaf2: '#7b9440', bark: '#6a6258', dense: 0.65 },
  { id: 'ashoka', h: [9, 14], crown: [1.8, 2.4], spread: 0.45, tall: 1.7, leaf: '#2f4a24', leaf2: '#40602c', bark: '#4e4640', dense: 1.0 },
  { id: 'babul', h: [6, 9], crown: [3.0, 4.0], spread: 1.2, tall: 0.7, leaf: '#4b5e2e', leaf2: '#5f7038', bark: '#3e3630', dense: 0.45 },
];
export const SPECIES_INDEX: Record<string, number> = Object.fromEntries(SPECIES.map((s, i) => [s.id, i]));

/** Names in the area data and OSM species and genus tags, to a species id. */
export function speciesOf(name: string | undefined | null): string | null {
  if (!name) return null;
  const n = name.toLowerCase();
  if (n.includes('neem') || n.includes('azadirachta')) return 'neem';
  if (n.includes('jamun') || n.includes('syzygium')) return 'jamun';
  if (n.includes('peepal') || n.includes('pipal') || n.includes('ficus')) return 'peepal';
  if (n.includes('arjun') || n.includes('terminalia')) return 'arjun';
  if (n.includes('rain') || n.includes('samanea') || n.includes('albizia')) return 'rain_tree';
  if (n.includes('gulmohar') || n.includes('delonix')) return 'gulmohar';
  if (n.includes('amaltas') || n.includes('cassia')) return 'amaltas';
  if (n.includes('ashoka') || n.includes('monoon') || n.includes('polyalthia') || n.includes('palm')) return 'ashoka';
  if (n.includes('babul') || n.includes('acacia') || n.includes('prosopis')) return 'babul';
  return null;
}

/** Bushes and ground plants (the game's bush mesh, coloured and sized per kind). `flower` is the bloom colour or ''. */
export interface Bush {
  id: string;
  /** Height range (m) and width over height. */
  h: [number, number];
  wide: number;
  leaf: string;
  flower: string;
  /** Share of the bush surface in flower. */
  bloom: number;
}

export const BUSHES: Bush[] = [
  { id: 'oleander', h: [1.4, 2.2], wide: 0.9, leaf: '#3f5a2a', flower: '#e37aa0', bloom: 0.25 },
  { id: 'bougainvillea', h: [1.2, 2.0], wide: 1.2, leaf: '#456229', flower: '#c8287a', bloom: 0.55 },
  { id: 'hibiscus', h: [1.0, 1.6], wide: 1.0, leaf: '#3b5a26', flower: '#d8332e', bloom: 0.18 },
  { id: 'karonda', h: [0.9, 1.6], wide: 1.3, leaf: '#4a5a2c', flower: '', bloom: 0 },
  { id: 'hedge', h: [0.65, 0.8], wide: 1.0, leaf: '#4a6a2c', flower: '', bloom: 0 },
  { id: 'marigold', h: [0.35, 0.5], wide: 1.4, leaf: '#4f6a2c', flower: '#f08c12', bloom: 0.7 },
];
export const BUSH_INDEX: Record<string, number> = Object.fromEntries(BUSHES.map((b, i) => [b.id, i]));

/** The greenery levels of the area data, as numbers. */
export const LEVELS: Record<string, number> = { none: 0, rare: 1, low: 2, medium: 3, high: 4, very_high: 5 };

export interface Greenery {
  street_trees: number;
  lawns: number;
  planters: number;
  species: string[];
}

/** Greenery of an archetype or profile: the base, then the archetype, then the profile (later keys win). */
export function mergeGreenery(...parts: (Record<string, unknown> | undefined | null)[]): Greenery {
  const g: Record<string, unknown> = {};
  for (const p of parts) if (p) Object.assign(g, p);
  const lv = (k: string) => LEVELS[String(g[k] ?? 'none')] ?? 0;
  const species = (Array.isArray(g.species) ? g.species : []).map((s) => speciesOf(String(s))).filter((s): s is string => !!s);
  // the base names only neem: an area that names no species of its own gets the common Delhi street mix
  const own = species.length > 1 || (species.length === 1 && species[0] !== 'neem');
  return { street_trees: lv('street_trees'), lawns: lv('lawns'), planters: lv('planters'), species: own ? species : DELHI_MIX };
}

/** The street trees of an area that names none (most common first). */
export const DELHI_MIX = ['neem', 'jamun', 'peepal', 'arjun', 'gulmohar', 'amaltas'];

/** Avenue spacing along a road edge (m) per street tree level; 0 = none. */
export const AVENUE_M = [0, 48, 26, 15, 10, 8];
/** Very high lawns (P2-021, the ceremonial avenue): their avenue rows stand this far from a carriageway (m), behind a strip of lawn. */
export const OPEN_AVENUE_M: [number, number] = [16, 17.5];
/** Trees per square metre of free open ground per street tree level (gardens, compounds, verges). */
export const FILL_PER_M2 = [0, 1 / 9000, 1 / 2600, 1 / 900, 1 / 320, 1 / 220];
/** Trees per square metre inside lawns per lawn level (the middle of a big lawn stays open, plan.ts). */
export const LAWN_PER_M2 = [0, 1 / 4000, 1 / 2400, 1 / 1400, 1 / 900, 1 / 700];

/** A deterministic hash of two integers and a seed to [0, 1). */
export function hash01(a: number, b: number, seed: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
