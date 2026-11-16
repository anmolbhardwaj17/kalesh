// P2-186: the landmark and named-place check of the road map.
// Lists every landmark, block, invented name, Metro gate, rail station, level crossing, structure and edge closure
// of the map design (tools/design_geo.mjs, tools/design_play.mjs) and says whether the main road network reaches it:
// the nearest open or drive-through road, how far, and whether that road is joined to the built pilot.
// Where the frame OSM is on disk (data/frame/derived) it also compares the place with the map data: the real
// position the design implies (the game position carried back through the layout warp) against the OSM position.
// Writes roads/places_check.json. Exit code 1 if a place that must be reached is not.
// Since batch 2c a place also counts as reached when its district file (roads/districts/<ID>.json) reaches it by its own streets: reachedBy says so.
// Run: node harness/design/map/tools/roads_check_places.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir, dataRoot } from './svg.mjs';
import { roadsDir, gameToReal, PILOT, inside } from './roads_warp.mjs';
import { LANDMARKS, METRO, RAIL_STATIONS, PHATAKS, STRUCTS_OUT } from './design_geo.mjs';
import { EXITS, ARMS } from './roads_edge_data.mjs';
import { BLOCKS, NAMES } from './design_play.mjs';

const net = JSON.parse(fs.readFileSync(path.join(roadsDir, 'main_network.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));

// ---- which roads are joined to the pilot (union-find over junction ids; hand-drawn roads join by touching)
const par = new Map(); const find = (x) => { if (!par.has(x)) par.set(x, x); while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; const join = (a, b) => par.set(find(a), find(b));
const usable = net.roads.filter((r) => r.status !== 'closed');
for (const r of usable) { if (r.a && r.b) join(r.a, r.b); if (r.cut.includes('pilot')) join(r.a || r.id, 'PILOT'); }
const ends = []; for (const r of usable) if (r.a) { ends.push([r.pts[0], r.a]); ends.push([r.pts[r.pts.length - 1], r.b]); }
const cellOf = (p) => Math.floor(p[0] / 0.1) + '_' + Math.floor(p[1] / 0.1); const grid = new Map();
for (const r of usable) for (const p of r.pts) { const k = cellOf(p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([p, r]); }
const near = (p, lim) => { let best = null, bd = lim; const cx = Math.floor(p[0] / 0.1), cy = Math.floor(p[1] / 0.1), n = Math.ceil(lim / 0.1); for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) for (const [q, r] of grid.get(x + '_' + y) || []) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = r; } } return best ? [best, bd] : null; };
for (const r of usable) if (!r.a) { for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) { let best = null, bd = 0.04; for (const [q, n] of ends) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = n; } } if (best) join(r.id, best); else { const h = usable.filter((o) => o !== r && o.pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.03))[0]; if (h) join(r.id, h.a || h.id); } } }
const joined = (r) => find(r.a || r.id) === find('PILOT');
const pilotPts = base.roads.concat(base.minor).filter((r) => !r.x).flatMap((r) => r.p);
const pgrid = new Map(); for (const p of pilotPts) { const k = cellOf(p); if (!pgrid.has(k)) pgrid.set(k, []); pgrid.get(k).push(p); }
const nearPilot = (p, lim) => { let bd = lim; const cx = Math.floor(p[0] / 0.1), cy = Math.floor(p[1] / 0.1), n = Math.ceil(lim / 0.1); for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) for (const q of pgrid.get(x + '_' + y) || []) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) bd = d; } return bd < lim ? bd : null; };

// ---- the places
const places = [];
const add = (kind, id, name, nameKind, game, limM, must, extra = {}) => places.push({ kind, id, name, nameKind, game, limM, must, ...extra });
for (const [n, x, y, t] of LANDMARKS) add('landmark', n, n, 'real', [x, y], t === 'hero' ? 350 : 450, t !== 'sky', { tier: t, note: t === 'sky' ? 'skyline only: must not be reached' : '' });
for (const b of BLOCKS) add('block', b.id, b.name, b.nk, [b.r[0][0] + b.r[0][2] / 2, b.r[0][1] + b.r[0][3] / 2], b.tier === 'S' ? 300 : 150, true, { tier: b.tier, rects: b.r });
for (const [n, insp, kind, where] of NAMES) { const bid = (where.match(/[A-Z]{2}-[A-Z]?\d+/) || [])[0]; const b = BLOCKS.find((q) => q.id === bid); if (b) add('name', n, n, 'insp', [b.r[0][0] + b.r[0][2] / 2, b.r[0][1] + b.r[0][3] / 2], b.tier === 'S' ? 300 : 150, true, { inspiredBy: insp, what: kind, block: bid, rects: b.r }); else places.push({ kind: 'name', id: n, name: n, nameKind: 'insp', game: null, must: false, inspiredBy: insp, what: kind, note: 'no block of its own in the sheet (' + where + '): placed in step 2' }); }
for (const m of METRO) for (const [n, x, y, gate, realName] of m.st) add('metro', m.id + ':' + n, n + ' (' + m.name + ')', realName ? 'insp' : 'real', [x, y], 250, !!gate, { note: gate ? '' : 'scenery only, no gate' });
for (const [n, x, y, enter] of RAIL_STATIONS) add('rail station', n, n, 'real', [x, y], enter ? 250 : 500, !!enter, { note: enter ? '' : 'a halt seen from the road' });
for (const [n, x, y] of PHATAKS) add('level crossing', n, n, 'insp', [x, y], 200, true);
for (const [n, x, y, k] of STRUCTS_OUT) add('structure', n, n, 'real', [x, y], 400, !/Metro|Express|subway/.test(n), { what: k });
for (const e of EXITS) add('exit', e.id, `${e.id} ${e.name}`, 'real', e.at, 300, true, { how: e.road });
for (const [n, x, y, how] of ARMS) add('closed arm', n, n, 'real', [x, y], 600, true, { how });

for (const p of places) {
  if (!p.game) continue;
  const rectDist = (q) => (p.rects ? Math.min(...p.rects.map((r) => Math.hypot(Math.max(r[0] - q[0], 0, q[0] - r[0] - r[2]), Math.max(r[1] - q[1], 0, q[1] - r[1] - r[3])))) : Math.hypot(q[0] - p.game[0], q[1] - p.game[1]));
  // nearest frame road (to the block rectangle or the point), and nearest baked pilot street
  let best = null, bd = 1e9; const span = (p.rects ? 0.6 : 0) + 1.2; const cx = Math.floor(p.game[0] / 0.1), cy = Math.floor(p.game[1] / 0.1), n = Math.ceil(span / 0.1);
  for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) for (const [q, r] of grid.get(x + '_' + y) || []) { const d = rectDist(q); if (d < bd || (d === bd && best && !joined(best) && joined(r))) { bd = d; best = r; } }
  const pd = inside(p.game, PILOT) || nearPilot(p.game, 0.6) != null ? (p.rects ? Math.min(...pilotPts.filter((q) => Math.abs(q[0] - p.game[0]) < 1 && Math.abs(q[1] - p.game[1]) < 1).map(rectDist), 1e9) : nearPilot(p.game, 1.2) ?? 1e9) : 1e9;
  if (pd <= bd) { p.road = { name: 'baked pilot street', distM: Math.round(pd * 1000), joined: true }; p.in = 'pilot'; }
  else if (best) { p.road = { id: best.id, name: best.name || best.osmName || '(unnamed ' + best.cls + ')', cls: best.cls, source: best.source, distM: Math.round(bd * 1000), joined: joined(best) }; p.in = 'frame'; }
  else p.road = null;
  p.reached = !!p.road && p.road.distM <= p.limM && p.road.joined;
  if (p.tier === 'sky') p.ok = !p.reached || p.road.distM > 150; else p.ok = !p.must || p.reached;
}

// ---- cross-check against the map data (only where the frame OSM is on disk)
const OSM_NAMES = { 'Rashtrapati Bhavan': /^Rashtrapati Bhavan$/, "Safdarjung's Tomb": /Safdarjung.?s? Tomb|Safdarjang.?s? Tomb/, "Humayun's Tomb": /^Humayun.?s Tomb$/, 'Nizamuddin Dargah': /Nizamuddin (Auliya )?Dargah|Dargah Hazrat Nizamuddin/, 'Qutub Minar': /^Qutu?b Minar$/, 'Malcha Mahal': /^Malcha Mahal$/, 'Hauz Khas madrasa and lake': /^Hauz Khas Complex$/, 'Loha Pul': /Old Iron Bridge|Loha Pul|Old Yamuna Bridge/, 'Purana Qila': /^Purana Qila$|^Old Fort$/, 'Lodhi tombs': /^Lodh?i Gardens?$/, 'AIIMS': /^AIIMS$|All India Institute of Medical Sciences$/, 'Akshardham (skyline)': /Akshardham( Temple| Mandir)?$/, 'Lotus Temple (skyline)': /^Lotus Temple$/, 'Bhuli Bhatiyari ka Mahal': /Bhuli Bhatiyari/, 'Purani Rangshala': /^Rabindra Rangshala$/, 'Raj Ghat': /^Raj ?Ghat$/, 'Kashmere Gate': /^Kashmere Gate$|^Kashmiri Gate$/, 'Hanuman statue': /^Jhandewalan$/, 'Dhaula Kuan': /^Dhaula Kuan$/, 'Terminal 3 and the control tower': /^Terminal 3$/, 'Cyber City towers': /^DLF Cyber City$/, 'India Gate': /^India Gate$/, 'Red Fort': /^Red Fort$|^Lal Qila$/, 'Jama Masjid': /^Jama Masjid$/, 'Jantar Mantar': /^Jantar Mantar$/, 'Agrasen ki Baoli': /Agrasen ki Bao?li/, 'Khooni Darwaza': /Khooni Darwaza/, 'Fatehpuri Masjid': /Fatehpuri (Masjid|Mosque)/ };
let osmChecked = 0;
if (fs.existsSync(path.join(dataRoot, 'data/frame/derived/places.geojsonseq'))) {
  const { readPlaces } = await import('./roads_osm.mjs'); const osm = readPlaces();
  for (const p of places) { const re = OSM_NAMES[p.name]; if (!re || !p.game) continue; const real = gameToReal(p.game) || p.game; let best = null, bd = 1e9; for (const o of osm) if (re.test(o.name)) { const d = Math.hypot(o.at[0] - real[0], o.at[1] - real[1]); if (d < bd) { bd = d; best = o; } }
    if (best && bd < 3) { p.osm = { id: best.id, name: best.name, real: best.at.map((v) => Math.round(v * 1000) / 1000), offM: Math.round(bd * 1000) }; osmChecked++; } }
}

// ---- district files (step 2): each lists its own places (blocks, names, landmarks, gates, Metro gates, places) against its streets
const districts = {}; { const dd = path.join(roadsDir, 'districts'); if (fs.existsSync(dd)) for (const f of fs.readdirSync(dd).filter((q) => q.endsWith('.json'))) { const d = JSON.parse(fs.readFileSync(path.join(dd, f), 'utf8')); districts[d.district] = { name: d.name, listed: d.places.length, notReached: d.places.filter((q) => !q.reached).map((q) => q.kind + ': ' + q.name), looseEnds: d.checks.streetEnds.endInNothing, oneNetwork: d.checks.oneNetwork };
  for (const p of places) { const row = d.places.find((q) => q.name === p.name || q.name.startsWith(p.id + ' ') || (p.kind === 'metro' && q.kind === 'metro gate' && q.name.startsWith(p.name.split(' (')[0] + ' ('))); if (row) p.district = { id: d.district, reached: row.reached, by: row.by }; } } }
// batch 2c: a place the main roads do not reach counts as reached when the streets of its district file reach it (a main road should not run into a tomb garden or a market lane)
for (const p of places) if (p.game && p.must && !p.reached && p.district && p.district.reached) { p.reached = true; p.reachedBy = 'the streets of district ' + p.district.id + ': ' + p.district.by; p.ok = true; }

// ---- report
const fails = places.filter((p) => p.game && !p.ok);
const byKind = {}; for (const p of places) { const k = byKind[p.kind] || (byKind[p.kind] = { all: 0, mustReach: 0, reached: 0, missing: [] }); k.all++; if (p.must && p.game) { k.mustReach++; if (p.reached) k.reached++; else k.missing.push(p.name); } }
const off = places.filter((p) => p.osm && p.osm.offM > 250).map((p) => ({ name: p.name, offM: p.osm.offM, osm: p.osm.name, note: p.kind === 'landmark' && /Rangshala|Hanuman/.test(p.name) ? 'placed by design, not at its real spot' : '' }));
const out = { _doc: 'Landmark and named-place check of the road map (P2-186). One row per place of the map design. road: the nearest open or drive-through road (to the block rectangle for a block), its distance and whether it is joined to the built pilot. reached: within limM and joined. osm: the nearest OpenStreetMap feature of that name and how far the design position is from it, in real metres. Made by tools/roads_check_places.mjs.', made: new Date().toISOString().slice(0, 10), summary: { places: places.length, districts, byKind, notReached: fails.map((p) => `${p.kind}: ${p.name}`), osmChecked, over250mFromMapData: off }, places };
fs.writeFileSync(path.join(roadsDir, 'places_check.json'), JSON.stringify(out, null, 1));
console.log('places', places.length); for (const [k, v] of Object.entries(byKind)) console.log(' ', k.padEnd(15), 'listed', String(v.all).padStart(3), ' must be reached', String(v.mustReach).padStart(3), ' reached', String(v.reached).padStart(3), v.missing.length ? ' MISSING: ' + v.missing.join('; ') : '');
console.log('checked against map data:', osmChecked, '| more than 250 m from the map data:', off.map((o) => `${o.name} ${o.offM} m${o.note ? ' (' + o.note + ')' : ''}`).join('; ') || 'none');
for (const [id, d] of Object.entries(districts)) console.log('district file', id, d.name + ':', 'places listed', d.listed, '| not reached', d.notReached.length, d.notReached.join('; '), '| street ends in nothing', d.looseEnds, '| one network', d.oneNetwork);
for (const p of fails) console.log('  NOT REACHED', p.kind, '|', p.name, '|', p.road ? `${p.road.name} at ${p.road.distM} m, joined ${p.road.joined}` : 'no road within range', p.tier === 'sky' ? '(skyline place is in reach)' : '');
process.exit(fails.length ? 1 : 0);
