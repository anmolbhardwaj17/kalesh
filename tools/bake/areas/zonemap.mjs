// The district zone map, the files side (P2-121). Reads the final map's district files (harness/design/map/roads/
// districts/<ID>.json), the district outlines (harness/design/map/tools/design_geo.mjs), the block sheet and the
// district bible (harness/data/districts.json `bible`); the pure code is tools/bake/areas/zonemap.ts.
//   node tools/bake/areas/zonemap.mjs            check only: the bible, the map against the design, speckle (exit 1 on a problem)
//   node tools/bake/areas/zonemap.mjs --write    also writes harness/data/areas/zone_map.json, the building_set lists of
//                                                the bible, the heat maps
//                                                (harness/design/map/zoning/*.png, copies under harness/reports/map/zoning/)
//                                                and harness/reports/map/zoning/summary.json
//   node tools/bake/areas/zonemap.mjs --before <rule_cells.json> [--out <png>]   draws an old rule grid the same way (the before picture)
// Run it after a change to the district files, the block sheet or the bible. Twice in a row it writes the same bytes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { geoToWorld } = await import('../../geo/projection.ts');
const { buildZoneMap, ZoneField, diffAgainstDesign, smallPatches, resolveSet } = await import('./zonemap.ts');
const { checkBible } = await import('./bible.ts');
const { SPECIES } = await import('../../vegetation/model.ts');
const { DISTRICTS } = await import('../../../harness/design/map/tools/design_geo.mjs');

const R = (...p) => path.join(ROOT, ...p);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const ORDER = ['PD', 'ST', 'CP', 'IT', 'RL', 'KG', 'JP', 'SS', 'HM', 'AR', 'GG', 'RG'];
const DISTRICTS_FILE = R('harness', 'data', 'districts.json');
const AREAS = R('harness', 'data', 'areas');

export function readInputs() {
  const districtsJson = readJson(DISTRICTS_FILE);
  const bible = districtsJson.bible;
  const design = ORDER.map((id) => {
    const d = readJson(R('harness', 'design', 'map', 'roads', 'districts', `${id}.json`));
    return { district: d.district, name: d.name, zones: d.zones, belts: d.belts };
  });
  const blocks = readJson(R('harness', 'design', 'map', 'block_sheet.json')).blocks;
  const kits = readJson(R('game', 'world', 'kits', 'kits.json'));
  const base = readJson(path.join(AREAS, 'archetypes', '_base.json'));
  const archetypes = new Map();
  for (const f of fs.readdirSync(path.join(AREAS, 'archetypes')).sort()) {
    if (!f.endsWith('.json') || f.startsWith('_')) continue;
    const a = readJson(path.join(AREAS, 'archetypes', f));
    const mix = a.buildings?.mix ?? base.buildings.mix;
    archetypes.set(f.replace('.json', ''), [...new Set(Object.keys(mix).map((t) => kits.types[t]))].sort());
  }
  // drawn area id to the kits its merged profile draws
  const areaKits = new Map();
  for (const f of fs.readdirSync(path.join(AREAS, 'profiles')).sort()) {
    const p = readJson(path.join(AREAS, 'profiles', f));
    const arch = readJson(path.join(AREAS, 'archetypes', `${p.archetype}.json`));
    const mix = p.buildings?.mix ?? arch.buildings?.mix ?? base.buildings.mix;
    areaKits.set(p.id, [...new Set(Object.keys(mix).map((t) => kits.types[t]))].sort());
  }
  const outlines = ORDER.map((id) => {
    const d = DISTRICTS.find((x) => x.id === id);
    return { id, name: d.name, poly: d.poly };
  });
  const boardFile = R('harness', 'data', 'target_board.json');
  const frames = fs.existsSync(boardFile) ? boardSlots(readJson(boardFile)) : undefined;
  return { bible, design, blocks, kits, archetypes, outlines, frames, districtsJson, areaKits };
}

/**
 * The bible's target frame slots the target board holds (P2-143 shape: `districts[]` street rows, each with
 * `lights.<day|dusk|night>.frames[]`). A slot `<district>.<light>.<nn>` is the nn-th street row of that district on the
 * board with frames in that light; the board's dusk is the bible's evening. Exported for the test.
 */
export function boardSlots(board) {
  const slots = new Set();
  const seen = {};
  for (const row of board.districts ?? []) {
    const d = row.district;
    seen[d] = (seen[d] ?? 0) + 1;
    const nn = String(seen[d]).padStart(2, '0');
    for (const [light, v] of Object.entries(row.lights ?? {})) {
      if ((v?.frames ?? []).length) slots.add(`${d}.${light === 'dusk' ? 'evening' : light}.${nn}`);
    }
  }
  return slots;
}

/** The building set list of every district: the sets its zones and blocks resolve to, in the bible's set order. */
function buildingSets(bible, design, blocks) {
  const out = {};
  for (const d of ORDER) {
    const used = new Set();
    for (const z of design.find((x) => x.district === d).zones) used.add(resolveSet(bible, z.type, `${d}/${z.id}`));
    for (const b of blocks.filter((x) => x.district === d)) used.add(resolveSet(bible, b.type, `${d}/${b.id}`));
    out[d] = bible.sets.map((s) => s.id).filter((s) => used.has(s));
  }
  return out;
}

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The heat map: every cell coloured by the building sets' weights, zone outlines, names, district outlines, a key. */
async function drawHeatMap(field, title, box, pxPerM, opts = {}) {
  const map = field.map;
  const c = field.cellM;
  const i0 = Math.floor((box.minX - field.x0) / c);
  const j0 = Math.floor((box.minZ - field.z0) / c);
  const w = Math.ceil((box.maxX - box.minX) / c);
  const h = Math.ceil((box.maxZ - box.minZ) / c);
  const rgb = Object.fromEntries(Object.entries(map.sets).map(([k, s]) => [k, hexRgb(s.colour)]));
  const img = Buffer.alloc(w * h * 4);
  const used = new Map();
  let belt = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = field.x0 + (i0 + i + 0.5) * c;
      const z = field.z0 + (j0 + j + 0.5) * c;
      const ws = field.weightsAt(x, z);
      const o = (j * w + i) * 4;
      if (!ws.length) { img[o] = 245; img[o + 1] = 243; img[o + 2] = 238; img[o + 3] = 255; continue; }
      let r = 0, g = 0, b = 0;
      for (const zw of ws) {
        const set = field.zones[zw.zone].set;
        const col = rgb[set];
        r += col[0] * zw.w; g += col[1] * zw.w; b += col[2] * zw.w;
        used.set(set, (used.get(set) ?? 0) + zw.w);
      }
      if (ws.length > 1) belt++;
      img[o] = Math.round(r); img[o + 1] = Math.round(g); img[o + 2] = Math.round(b); img[o + 3] = 255;
    }
  }
  const png = await sharp(img, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const W = Math.round((box.maxX - box.minX) * pxPerM);
  const H = Math.round((box.maxZ - box.minZ) * pxPerM);
  const keySets = map ? Object.keys(map.sets).filter((s) => used.has(s)) : [];
  const KEY_W = 360;
  const X = (x) => ((x - box.minX) * pxPerM).toFixed(1);
  const Y = (z) => ((z - box.minZ) * pxPerM).toFixed(1);
  const inBox = (p) => p[0] >= box.minX && p[0] <= box.maxX && p[1] >= box.minZ && p[1] <= box.maxZ;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W + KEY_W}" height="${H + 70}" font-family="Helvetica, Arial, sans-serif">`);
  parts.push(`<rect width="100%" height="100%" fill="#faf8f3"/>`);
  parts.push(`<text x="16" y="30" font-size="22" font-weight="700" fill="#222">${esc(title)}</text>`);
  parts.push(`<text x="16" y="52" font-size="13" fill="#555">${esc(opts.sub ?? '')}</text>`);
  parts.push(`<defs><clipPath id="mapclip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>`);
  parts.push(`<g transform="translate(0,70)" clip-path="url(#mapclip)">`);
  parts.push(`<image x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" style="image-rendering:pixelated" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`);
  if (opts.roads) for (const r of opts.roads) parts.push(`<polyline fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="${Math.max(0.6, r.width * pxPerM * 0.8).toFixed(1)}" points="${r.pts.map((p) => `${X(p.x)},${Y(p.z)}`).join(' ')}"/>`);
  if (!opts.cellsOnly) {
    for (const z of map.zones) {
      if (!z.rings.some((r) => r.some(inBox))) continue;
      for (const r of z.rings) parts.push(`<polygon fill="none" stroke="#3b3b3b" stroke-opacity="${z.block ? 0.75 : 0.4}" stroke-width="${z.block ? 1.1 : 0.7}" ${z.block ? 'stroke-dasharray="5 3"' : ''} points="${r.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>`);
    }
    for (const d of map.districts) if (d.ring.some(inBox)) parts.push(`<polygon fill="none" stroke="#111" stroke-width="2.4" stroke-linejoin="round" points="${d.ring.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>`);
    // names: at the middle of each zone's own cells
    const sum = new Map();
    for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
      const v = field.home[(j0 + j) * field.w + i0 + i];
      if (v === undefined || v < 0) continue;
      let s = sum.get(v); if (!s) sum.set(v, (s = [0, 0, 0]));
      s[0] += i; s[1] += j; s[2]++;
    }
    const fs0 = Math.max(9, Math.min(13, pxPerM * 42));
    for (const [v, s] of [...sum.entries()].sort((a, b) => a[0] - b[0])) {
      const z = field.zones[v];
      if (s[2] * 4 * c * c < 30000 || (opts.pilotOnly && !map.pilot.includes(z.district))) continue;
      const cx = (s[0] / s[2] + 0.5) * c * pxPerM, cy = (s[1] / s[2] + 0.5) * c * pxPerM;
      const label = z.name.length > 34 ? z.name.slice(0, 32) + '..' : z.name;
      parts.push(`<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" font-size="${fs0.toFixed(1)}" text-anchor="middle" fill="#111" stroke="#ffffff" stroke-width="2.6" stroke-opacity="0.8" paint-order="stroke" font-weight="${z.block ? 700 : 400}">${esc(label)}</text>`);
      parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + fs0 + 1).toFixed(1)}" font-size="${(fs0 - 2).toFixed(1)}" text-anchor="middle" fill="#333" stroke="#ffffff" stroke-width="2.2" stroke-opacity="0.8" paint-order="stroke">${esc(map.sets[z.set].name.split(' (')[0])}</text>`);
    }
    for (const d of map.districts) {
      if (!d.ring.some(inBox)) continue;
      const cx = d.ring.reduce((a, p) => a + p[0], 0) / d.ring.length, cz = d.ring.reduce((a, p) => a + p[1], 0) / d.ring.length;
      if (inBox([cx, cz])) parts.push(`<text x="${X(cx)}" y="${Y(cz)}" font-size="${Math.max(15, pxPerM * 90).toFixed(0)}" font-weight="700" text-anchor="middle" fill="#000" fill-opacity="0.28">${esc(d.name.toUpperCase())}</text>`);
    }
  }
  // scale bar and north
  const bar = 500 * pxPerM;
  parts.push(`<g transform="translate(16,${H - 22})"><rect x="0" y="0" width="${bar}" height="5" fill="#111"/><text x="${bar + 6}" y="7" font-size="12" fill="#111">500 m</text></g>`);
  parts.push(`<g transform="translate(${W - 30},34)"><polygon points="0,-18 7,6 0,1 -7,6" fill="#111"/><text x="0" y="22" font-size="12" text-anchor="middle" fill="#111">N</text></g>`);
  parts.push(`</g>`);
  // the key
  let ky = 96;
  parts.push(`<text x="${W + 18}" y="${ky - 12}" font-size="14" font-weight="700" fill="#222">${esc(opts.keyTitle ?? 'Building sets')}</text>`);
  for (const s of keySets) {
    parts.push(`<rect x="${W + 18}" y="${ky}" width="20" height="14" fill="${map.sets[s].colour}" stroke="#555" stroke-width="0.5"/><text x="${W + 46}" y="${ky + 11}" font-size="12" fill="#222">${esc(map.sets[s].name)}</text>`);
    ky += 21;
  }
  ky += 10;
  for (const line of opts.notes ?? []) { parts.push(`<text x="${W + 18}" y="${ky}" font-size="11.5" fill="#444">${esc(line)}</text>`); ky += 16; }
  parts.push('</svg>');
  return { svg: parts.join('\n'), beltShare: belt / (w * h), W: W + KEY_W, H: H + 70 };
}

const boxOfRings = (rings, pad) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const r of rings) for (const p of r) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
};

async function writePng(svg, files, width) {
  const buf = await sharp(Buffer.from(svg), { limitInputPixels: false, density: 72 }).resize({ width }).png({ compressionLevel: 9 }).toBuffer();
  for (const f of files) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); }
  return buf.length;
}

/** Footprints and OSM levels of the pilot bake inside the zones of each archetype: the evidence the zone archetypes cite. */
function footprintSummary(field) {
  const gf = R('data', 'pilot_centre', 'graph.json');
  if (!fs.existsSync(gf)) return null;
  const graph = readJson(gf);
  const pilot = new Set(field.map.pilot);
  const stat = {};
  const areas = field.areasHa();
  field.zones.forEach((z, i) => {
    if (!pilot.has(z.district)) return;
    const s = (stat[z.archetype] ??= { zones: 0, ha: 0, footprints: 0, m2: 0, areas: [], levels: [] });
    s.zones++; s.ha += areas[i];
  });
  for (const f of graph.footprints) {
    let cx = 0, cz = 0;
    for (const p of f.ring) { cx += p.x; cz += p.z; }
    cx /= f.ring.length; cz /= f.ring.length;
    const z = field.zoneAt(cx, cz);
    if (!z || !pilot.has(z.district)) continue;
    const s = stat[z.archetype];
    s.footprints++; s.m2 += f.area; s.areas.push(f.area);
    const lv = Number(f.levels ?? f.tags?.['building:levels']);
    if (lv > 0) s.levels.push(lv);
  }
  const q = (a, u) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(u * s.length))] : null; };
  const out = {};
  for (const k of Object.keys(stat).sort()) {
    const s = stat[k];
    out[k] = { zones_in_pilot: s.zones, ha: Math.round(s.ha), footprints: s.footprints, coverage: s.ha ? Math.round((s.m2 / (s.ha * 10000)) * 1000) / 1000 : 0, median_footprint_m2: s.areas.length ? Math.round(q(s.areas, 0.5) * 10) / 10 : null, p90_footprint_m2: s.areas.length ? Math.round(q(s.areas, 0.9)) : null, osm_levels_n: s.levels.length, osm_levels_p10: q(s.levels, 0.1), osm_levels_median: q(s.levels, 0.5), osm_levels_p90: q(s.levels, 0.9) };
  }
  return out;
}

/** zone_map.json as text: one zone and one belt to a line. */
function zoneMapText(map) {
  const lines = ['{'];
  const keys = Object.keys(map);
  keys.forEach((k, n) => {
    const last = n === keys.length - 1 ? '' : ',';
    const v = map[k];
    if (k === 'zones' || k === 'belts' || k === 'districtBelts' || k === 'districts') lines.push(` ${JSON.stringify(k)}: [\n${v.map((r) => '  ' + JSON.stringify(r)).join(',\n')}\n ]${last}`);
    else if (k === 'sets' || k === 'summary' || k === 'areas') lines.push(` ${JSON.stringify(k)}: {\n${Object.entries(v).map(([a, b]) => `  ${JSON.stringify(a)}: ${JSON.stringify(b)}`).join(',\n')}\n }${last}`);
    else lines.push(` ${JSON.stringify(k)}: ${JSON.stringify(v)}${last}`);
  });
  lines.push('}');
  return lines.join('\n') + '\n';
}

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 14);

async function before(file, out) {
  const cells = readJson(file);
  const c = cells.cell_m;
  const names = cells.archetypes;
  const COL = { open_land: '#cfd8dc', mixed_midrise: '#2a9d8f', institutional_offices: '#90a4ae', low_density_compounds: '#aed581', ridge_and_parks: '#66bb6a', old_city_dense: '#b5651d', water_and_wetland: '#64b5f6', rail_land: '#9e9e9e', commercial_midrise: '#b0bec5', industrial: '#6d4c41' };
  let minI = Infinity, maxI = -Infinity, minJ = Infinity, maxJ = -Infinity;
  for (const [i, j] of cells.rows) { minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j); }
  const w = maxI - minI + 1, h = maxJ - minJ + 1;
  const img = Buffer.alloc(w * h * 4, 255);
  const count = {};
  for (const [i, j, a] of cells.rows) {
    const col = hexRgb(COL[names[a]] ?? '#ff00ff');
    const o = ((j - minJ) * w + (i - minI)) * 4;
    img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2];
    count[names[a]] = (count[names[a]] ?? 0) + 1;
  }
  // speckle: connected patches of one archetype under 4 ha
  const grid = new Int16Array(w * h).fill(-1);
  for (const [i, j, a] of cells.rows) grid[(j - minJ) * w + (i - minI)] = a;
  const seen = new Uint8Array(w * h);
  let small = 0, patches = 0;
  for (let s = 0; s < grid.length; s++) {
    if (seen[s] || grid[s] < 0) continue;
    const st = [s]; seen[s] = 1; let n = 0;
    while (st.length) { const k = st.pop(); n++; const i = k % w, j = (k - i) / w; for (const [m, ok] of [[k - 1, i > 0], [k + 1, i < w - 1], [k - w, j > 0], [k + w, j < h - 1]]) if (ok && !seen[m] && grid[m] === grid[s]) { seen[m] = 1; st.push(m); } }
    patches++;
    if (n * c * c < 40000) small++;
  }
  const png = await sharp(img, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const px = 0.24, W = Math.round(w * c * px), H = Math.round(h * c * px);
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W + 360}" height="${H + 70}" font-family="Helvetica, Arial, sans-serif">`, '<rect width="100%" height="100%" fill="#faf8f3"/>',
    `<text x="16" y="30" font-size="22" font-weight="700" fill="#222">Before: the 100 m rule grid from OSM tags (pilot centre)</text>`,
    `<text x="16" y="52" font-size="13" fill="#555">${patches} patches, ${small} of them under 4 ha (speckle). No Lutyens, princely or Central Vista archetype.</text>`,
    `<image x="0" y="70" width="${W}" height="${H}" preserveAspectRatio="none" style="image-rendering:pixelated" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`];
  let ky = 96;
  for (const n of names) { parts.push(`<rect x="${W + 18}" y="${ky}" width="20" height="14" fill="${COL[n] ?? '#ff00ff'}" stroke="#555" stroke-width="0.5"/><text x="${W + 46}" y="${ky + 11}" font-size="12" fill="#222">${esc(n)} (${count[n] ?? 0} cells)</text>`); ky += 21; }
  parts.push('</svg>');
  const bytes = await writePng(parts.join('\n'), [out], 1600);
  console.log(`before picture: ${path.relative(ROOT, out)} (${bytes} bytes): ${patches} patches, ${small} under 4 ha`);
}

export async function run(argv) {
  if (argv.includes('--before')) {
    const file = argv[argv.indexOf('--before') + 1];
    const out = argv.includes('--out') ? path.resolve(argv[argv.indexOf('--out') + 1]) : R('harness', 'reports', 'map', 'zoning', 'before_rule_grid_pilot.png');
    await before(path.resolve(file), out);
    return 0;
  }
  const write = argv.includes('--write');
  const inp = readInputs();
  const { bible, design, blocks } = inp;
  const sets = buildingSets(bible, design, blocks);
  if (write) for (const d of ORDER) bible.districts[d].building_set = sets[d];
  const designTypes = design.flatMap((d) => d.zones.map((z) => [d.district, z.id, z.type]));
  const problems = checkBible(bible, blocks, designTypes, inp.archetypes, Object.keys(inp.kits.kits), SPECIES.map((s) => s.id), inp.frames, inp.areaKits);
  for (const d of ORDER) if (JSON.stringify(bible.districts[d].building_set) !== JSON.stringify(sets[d])) problems.push(`district ${d}: building_set is ${JSON.stringify(bible.districts[d].building_set)}, its zones and blocks resolve to ${JSON.stringify(sets[d])} (run zonemap.mjs --write)`);
  const built = buildZoneMap({ districts: design, outlines: inp.outlines, bible });
  problems.push(...built.problems);
  const map = built.map;
  const field = new ZoneField(map);
  const zoneFile = path.join(AREAS, 'zone_map.json');
  const prev = fs.existsSync(zoneFile) ? readJson(zoneFile) : null;
  map.summary = footprintSummary(field) ?? prev?.summary ?? {};
  const text = zoneMapText(map);
  const diff = diffAgainstDesign(field, design, 25);
  const patches = smallPatches(field, bible.min_zone_ha);
  const pilot = new Set(bible.pilot);
  const areas = field.areasHa();
  const pilotZones = map.zones.filter((z) => pilot.has(z.district));
  console.log(`zone map: ${map.zones.length} zones of ${design.length} districts (${pilotZones.length} in the pilot's six), ${map.belts.length} belts inside districts (${map.belts.filter((b) => b.widthM > 0).length} with a width: ${[...new Set(map.belts.map((b) => b.widthM))].sort((a, b) => a - b).join(', ')} m), ${map.districtBelts.length} district belts; ${Object.keys(map.sets).length} building sets, ${new Set(map.zones.map((z) => z.archetype)).size} archetypes on the map`);
  console.log(`raster: ${field.w} x ${field.h} cells of ${field.cellM} m; ${field.filled.cells} cells in no zone took the nearest one (farthest ${field.filled.maxM} m); ${field.merges.length} patches of one set under ${bible.min_zone_ha} ha merged into a neighbour (${field.merges.reduce((a, m) => a + m.ha, 0).toFixed(1)} ha)`);
  for (const m of field.merges.filter((x) => pilot.has(x.zone.split('/')[0]))) console.log(`  merged: ${m.ha} ha of ${m.zone} (${m.set}) into ${m.into} at ${m.x}, ${m.z}`);
  console.log(`speckle (acceptance 1): ${patches.length} patches of one building set under ${bible.min_zone_ha} ha in the pilot districts${patches.length ? ': ' + patches.slice(0, 8).map((p) => `${p.zone} ${p.set} ${p.ha} ha at ${p.x}, ${p.z}`).join('; ') : ''}`);
  console.log(`against the district files (acceptance 8, tolerance ${diff.toleranceM} m): ${diff.cells} cells of ${diff.cellM} m compared in PD, ST, CP, IT, RL, KG; ${diff.offCells} cells (${diff.offHa} ha) are another zone than the design draws, farther than ${diff.toleranceM} m inside it (farthest ${diff.maxOffM} m; merged slivers ${diff.byReason.sliver}, other ${diff.byReason.gap}); belts: ${diff.belts.same} of ${diff.belts.design} the same width${diff.belts.differ.length ? ` (${diff.belts.differ.slice(0, 5).join('; ')})` : ''}; on the belt lines ${diff.beltLine.samples} points sampled, the two zones' weights differ by ${diff.beltLine.maxDiff} at most (${diff.beltLine.off} over the tolerance)`);
  for (const p of problems.slice(0, 40)) console.log(`PROBLEM ${p}`);
  // the merged slivers are a difference to the design made on purpose (no patch under 4 ha) and are printed; any other is a problem
  const ok = problems.length === 0 && patches.length === 0 && diff.byReason.gap === 0 && diff.belts.differ.length === 0 && diff.beltLine.off === 0;
  console.log(`zone_map.json ${sha(text)} (${text.length} bytes)${prev ? `; on disk ${sha(fs.readFileSync(zoneFile, 'utf8'))}` : ''}`);
  if (write) {
    fs.writeFileSync(zoneFile, text);
    // the bible's building_set lists
    const raw = fs.readFileSync(DISTRICTS_FILE, 'utf8');
    const at = raw.indexOf(',\n  "bible": ');
    if (at < 0) throw new Error('districts.json: no bible');
    const body = JSON.stringify(bible, null, 2).split('\n').map((l, i) => (i ? '  ' + l : l)).join('\n');
    const next = raw.slice(0, at) + ',\n  "bible": ' + body + '\n}\n';
    if (next !== raw) fs.writeFileSync(DISTRICTS_FILE, next);
    // pictures
    const roadsFile = R('data', 'pilot_centre', 'graph_repaired.json');
    const roads = fs.existsSync(roadsFile) ? readJson(roadsFile).edges.filter((e) => ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(e.road?.cls)).map((e) => ({ pts: e.pts, width: e.road.width })) : null;
    const pilotRings = map.districts.filter((d) => d.pilot).map((d) => d.ring);
    const rep = R('harness', 'reports', 'map', 'zoning');
    const des = R('harness', 'design', 'map', 'zoning');
    const notes = ['Colours blend across a belt: the weights of two', 'building sets shift over 100 to 250 m.', 'Dashed outline: a block of the block sheet.', 'Thin outline: a ground zone. Thick: a district.', 'A hard colour edge is a seam with a visible reason', '(a wall, a rail line, the river) or one set on both sides.'];
    const a = await drawHeatMap(field, 'Kalesh zoning: which buildings belong where (the pilot, six districts)', boxOfRings(pilotRings, 250), 0.26, { sub: `${pilotZones.length} zones, ${map.belts.filter((b) => b.widthM > 0 && pilot.has(b.a.split('/')[0])).length} belts with a width, no patch of one set under ${bible.min_zone_ha} ha. North up, 1 px about 4 m. Zones and belts: the district files of the final map.`, roads, pilotOnly: true, notes });
    const b1 = await writePng(a.svg, [path.join(rep, 'heatmap_pilot.png'), path.join(des, 'heatmap_pilot.png')], 1800);
    const ig = await drawHeatMap(field, 'Zoning round India Gate and the Lutyens edge', { minX: -2700, maxX: 1300, minZ: -1500, maxZ: 1100 }, 0.42, { sub: 'Princely houses round the hexagon, the vista as lawn, government blocks at Raisina, Central Vista offices to the north, bungalows to the south.', roads, notes });
    const b3 = await writePng(ig.svg, [path.join(rep, 'heatmap_india_gate.png'), path.join(des, 'heatmap_india_gate.png')], 1800);
    const all = await drawHeatMap(field, 'Kalesh zoning: the twelve districts', boxOfRings(map.districts.map((d) => d.ring), 300), 0.105, { sub: `${map.zones.length} zones on the twelve districts and 82 blocks. The six districts outside the pilot are data until their act.`, notes });
    const b2 = await writePng(all.svg, [path.join(rep, 'heatmap_all.png'), path.join(des, 'heatmap_all.png')], 1800);
    fs.mkdirSync(rep, { recursive: true });
    const setRows = Object.entries(map.sets).map(([id, s]) => ({ id, name: s.name, archetype: s.archetype, strays: s.strays, kits: s.kits, landmarks: s.landmarks, colour: s.colour, zones: map.zones.filter((z) => z.set === id).length, pilotHa: Math.round(map.zones.reduce((sum, z, i) => sum + (z.set === id && pilot.has(z.district) ? areas[i] : 0), 0)) }));
    fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify({
      _doc: 'The district zone map check of the last `node tools/bake/areas/zonemap.mjs --write` (P2-121): counts, the speckle check, the difference to the district files of the pilot, the merged slivers, the building sets with their area in the pilot. The dashboard page /zoning reads it.',
      ok, zoneMap: sha(text), zones: map.zones.length, pilotZones: pilotZones.length, belts: map.belts.length, beltsWithWidth: map.belts.filter((x) => x.widthM > 0).length, districtBelts: map.districtBelts.length,
      filled: field.filled, merges: field.merges, speckle: { minHa: bible.min_zone_ha, patches }, diff, problems, sets: setRows,
      zoneRows: map.zones.map((z, i) => ({ id: z.id, district: z.district, block: z.block, name: z.name, type: z.type, set: z.set, archetype: z.archetype, ha: areas[i] })),
      pictures: { pilot: 'harness/design/map/zoning/heatmap_pilot.png', indiaGate: 'harness/design/map/zoning/heatmap_india_gate.png', all: 'harness/design/map/zoning/heatmap_all.png' }, beltShare: Math.round(a.beltShare * 1000) / 1000,
    }, null, 1) + '\n');
    console.log(`written: harness/data/areas/zone_map.json, the bible's building sets; pictures heatmap_pilot.png (${b1} bytes), heatmap_india_gate.png (${b3}), heatmap_all.png (${b2}) in harness/design/map/zoning/ and harness/reports/map/zoning/; ${Math.round(a.beltShare * 100)} percent of the pilot picture lies in a belt`);
  } else if (prev && sha(fs.readFileSync(zoneFile, 'utf8')) !== sha(text)) {
    console.log('PROBLEM harness/data/areas/zone_map.json is not what the district files and the bible give: run node tools/bake/areas/zonemap.mjs --write');
    return 1;
  }
  console.log(ok ? 'zone map ok' : 'zone map: PROBLEMS');
  return ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await run(process.argv.slice(2)));
