// The no-combat zones file (P2-1145, GAME.md "Civilians and violence" and the respect rule): every place of worship and
// memorial of the landmark registry inside the pilot outline, plus the places the task names. Never guessed: an outline
// is a registry footprint ring (OSM) projected to block metres of the centre block (India Gate origin, east +X, north
// -Z; world = block + the block offset). A place with no registry footprint goes to `missing`, never into `zones`.
//   node tools/combat/gen_no_combat_zones.mjs           write game/data/no_combat_zones.json
//   node tools/combat/gen_no_combat_zones.mjs --check   compare with the file on disk (exit 1 when they differ)
// Read by game/combat/combat_protect.gd. The pure build is buildZones(); the test is gen_no_combat_zones.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { geoToWorld } = await import('../geo/projection.ts');

export const OUT = 'game/data/no_combat_zones.json';

/** Places the task names (P2-1145): always listed, inside the pilot or not. `registry` null: no registry entry. */
export const NAMED = [
  { registry: 'jama_masjid', name: 'Jama Masjid and its steps', kind: 'worship' },
  { registry: 'sunehri_masjid_q16900896', name: 'Sunehri Masjid', kind: 'worship' },
  { registry: 'raj_ghat_q1210083', name: 'Raj Ghat', kind: 'memorial' },
  { registry: null, id: 'national_war_memorial', name: 'National War Memorial', kind: 'memorial' },
];

/**
 * The Jama Masjid steps (PD-08, quiet ground): the three flights are OSM ways (highway=steps), lines only, so the zone
 * is the convex hull of the registry ring and every node of the flights. Read from data/pilot_centre/osm.json
 * (osmBase 2026-11-11T16:24:25Z) on 2026-12-11; nodes 560825400 and 560825399 sit on the ring itself.
 */
export const STEPS = {
  jama_masjid: [
    { way: 'way/44141122', side: 'south', nodes: [[28.6501636, 77.2334859], [28.6501426, 77.2334892], [28.6498209, 77.2335262]] },
    { way: 'way/260320122', side: 'north', nodes: [[28.651455, 77.2334043], [28.651237, 77.233413]] },
    { way: 'way/295323610', side: 'east', nodes: [[28.6507385, 77.2341029], [28.6507716, 77.2344698]] },
  ],
};

const MEMORIAL = /memorial|cemetery|ghat|samadhi|tomb/i;
const r1 = (v) => Math.round(v * 10) / 10;

/** Ray cast point in polygon; ring of [x, y]. */
export function inside(ring, x, y) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Andrew's monotone chain; points [x, z]; counter-clockwise in x right, z down terms does not matter to the game. */
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const toBlock = ([lat, lon]) => {
  const w = geoToWorld(lat, lon);
  return [r1(w.x), r1(w.z)];
};

/** Shoelace area in square metres. */
export function area(ring) {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(s) / 2;
}

/**
 * The file from the registry entries and the pilot outline (a GeoJSON polygon ring of [lon, lat]).
 * entries: parsed harness/data/landmarks/*.json.
 */
export function buildZones(entries, pilotRing) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const picked = new Map();
  for (const e of entries) {
    const worship = !!e.worship;
    const memorial = MEMORIAL.test(`${e.type ?? ''} ${e.kind ?? ''}`);
    if (!worship && !memorial) continue;
    if (e.block !== 'centre' || !inside(pilotRing, e.lon, e.lat)) continue;
    picked.set(e.id, { id: e.id, name: e.name?.en ?? e.id, kind: worship ? 'worship' : 'memorial', why: 'registry, inside the pilot outline' });
  }
  for (const n of NAMED) {
    const id = n.registry ?? n.id;
    picked.set(id, { id, name: n.name, kind: n.kind, why: picked.has(id) ? 'registry, inside the pilot outline; named by the task' : 'named by the task' });
  }
  const zones = [];
  const missing = [];
  for (const p of [...picked.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const e = byId.get(p.id);
    const ring = e?.footprint?.ring;
    if (!e || !Array.isArray(ring) || ring.length < 3) {
      missing.push({ id: p.id, name: p.name, kind: p.kind, why: e ? `registry entry ${p.id} has no footprint outline` : 'no entry in the landmark registry' });
      continue;
    }
    let pts = ring.map(toBlock);
    const last = pts[pts.length - 1];
    if (pts.length > 3 && last[0] === pts[0][0] && last[1] === pts[0][1]) pts = pts.slice(0, -1);
    let source = `registry ${p.id}: footprint ${e.footprint.ref} (${e.footprint.source}, ${e.footprint.area_m2} m2)`;
    if (STEPS[p.id]) {
      pts = hull(pts.concat(STEPS[p.id].flatMap((s) => s.nodes.map(toBlock))));
      source += `; convex hull with the steps ${STEPS[p.id].map((s) => `${s.way} (${s.side})`).join(', ')}`;
    }
    zones.push({ id: p.id, name: p.name, kind: p.kind, block: 'centre', areaM2: Math.round(area(pts)), source, picked: p.why, outline: pts });
  }
  return {
    _doc: 'No-combat zones (P2-1145, GAME.md respect rule and "Civilians and violence"): no attack starts while the attacker or the target stands inside one (game/combat/combat_protect.gd). Built by tools/combat/gen_no_combat_zones.mjs from the landmark registry (harness/data/landmarks/): every place of worship and memorial inside the pilot outline (harness/data/districts/pilot_centre.geojson) plus the places the task names. outline: block metres of the block (centre: India Gate origin, east +X, north -Z; world = block + the block offset). missing: places with no registry outline, never guessed. Never edit by hand: build again.',
    version: 1,
    zones,
    missing,
  };
}

export function readInputs(root = ROOT) {
  const dir = path.join(root, 'harness/data/landmarks');
  const entries = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const pilot = JSON.parse(fs.readFileSync(path.join(root, 'harness/data/districts/pilot_centre.geojson'), 'utf8'));
  return { entries, pilotRing: pilot.features[0].geometry.coordinates[0] };
}

/** One zone per line keeps the diff readable. */
export function render(file) {
  const head = JSON.stringify({ _doc: file._doc, version: file.version }, null, 2).slice(0, -2);
  const zones = file.zones.map((z) => '    ' + JSON.stringify(z)).join(',\n');
  const missing = file.missing.map((m) => '    ' + JSON.stringify(m)).join(',\n');
  return `${head},\n  "zones": [\n${zones}\n  ],\n  "missing": [\n${missing}\n  ]\n}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { entries, pilotRing } = readInputs();
  const text = render(buildZones(entries, pilotRing));
  const out = path.join(ROOT, OUT);
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text;
    console.log(`[no_combat_zones] ${OUT} ${same ? 'matches the registry' : 'DIFFERS from the registry build'}`);
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(out, text);
  const f = JSON.parse(text);
  for (const z of f.zones) console.log(`[no_combat_zones] zone ${z.id} (${z.kind}): ${z.outline.length} points, ${z.areaM2} m2; ${z.picked}`);
  for (const m of f.missing) console.log(`[no_combat_zones] MISSING ${m.id}: ${m.why}`);
}
