// P2-215: THE REACH CHECK and THE ROAD END CHECK of the final road map (owner, 2026-11-16: everything inside the playable edge is reachable; no road ends
// without a visible reason; nothing inside the edge is skyline only). Rules: roads/ROAD_RULES.md section 22.
//   Reach: a 25 m grid of ground cells inside the edge. Every cell is a road and its frontage, open ground, water, ground behind a visible wall, or buildings.
//          Open ground must be reached from the road network on foot, by two-wheeler and by an off-road car. What is not reached must lie behind a named barrier.
//   Ends:  every place where a road a player can use stops, with what stands there.
// Reads roads/final_network.json, roads/ground.json (tools/roads_ground.mjs), roads/edge.json, roads/frame_layers.json, base/pilot_base.json, the district zones.
// Writes roads/reach_check.json, roads/road_ends.json, roads/reach_after.png (and roads/reach_before.png with --before).
// Run: node harness/design/map/tools/roads_reach.mjs <draft n> [--before <network file> [--zones <folder of the district files of that map>]]
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, save, reportDir } from './svg.mjs';
import { DISTRICTS, LANDMARKS, GAPS, GAPZONES } from './design_geo.mjs';
import { BLOCKS } from './design_play.mjs';
import { edgePolygon, AIRPORT } from './roads_edge_data.mjs';

const ver = process.argv[2] || '23';
const BEFORE = process.argv.includes('--before');
const netFile = BEFORE && process.argv[process.argv.indexOf('--before') + 1] && !process.argv[process.argv.indexOf('--before') + 1].startsWith('--') ? process.argv[process.argv.indexOf('--before') + 1] : path.join(mapDir, 'roads/final_network.json');
const R = (f) => JSON.parse(fs.readFileSync(path.join(mapDir, f), 'utf8'));
const F = JSON.parse(fs.readFileSync(netFile, 'utf8'));
const layers = R('roads/frame_layers.json'), base = R('base/pilot_base.json');
const GROUND = !BEFORE && fs.existsSync(path.join(mapDir, 'roads/ground.json')) ? R('roads/ground.json') : null;
const EDGEP = edgePolygon();
const r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const usable = (p) => p.status === 'open' || p.status === 'drive';

// ---------------------------------------------------------------- the grid
const CS = 0.025; // 25 m
const X0 = Math.floor(Math.min(...EDGEP.map((p) => p[0])) / CS) * CS - CS, Y0 = Math.floor(Math.min(...EDGEP.map((p) => p[1])) / CS) * CS - CS;
const NX = Math.ceil((Math.max(...EDGEP.map((p) => p[0])) - X0) / CS) + 2, NY = Math.ceil((Math.max(...EDGEP.map((p) => p[1])) - Y0) / CS) + 2;
const idx = (i, j) => j * NX + i; const cx = (i) => X0 + (i + 0.5) * CS, cy = (j) => Y0 + (j + 0.5) * CS;
const cellOf = (p) => [Math.floor((p[0] - X0) / CS), Math.floor((p[1] - Y0) / CS)];
/** Every cell whose centre lies in the polygon (scan lines; the even-odd rule, so holes of a self-crossing ring stay out). */
function fillPoly(poly, fn) { if (!poly || poly.length < 3) return; const ys = poly.map((p) => p[1]); const j0 = Math.max(0, Math.floor((Math.min(...ys) - Y0) / CS)), j1 = Math.min(NY - 1, Math.ceil((Math.max(...ys) - Y0) / CS));
  for (let j = j0; j <= j1; j++) { const y = cy(j); const xs = []; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [xa, ya] = poly[a], [xb, yb] = poly[b]; if ((ya > y) !== (yb > y)) xs.push(xa + ((y - ya) / (yb - ya)) * (xb - xa)); } xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] - X0) / CS - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[k + 1] - X0) / CS - 0.5)); for (let i = i0; i <= i1; i++) fn(i, j); } } }
const inEdge = new Uint8Array(NX * NY); fillPoly(EDGEP, (i, j) => { inEdge[idx(i, j)] = 1; });
const N_IN = inEdge.reduce((a, v) => a + v, 0);

// ---------------------------------------------------------------- what the ground is
// cover: what the map data shows on the ground (for the drawings and for ground no table names)
const WATER = new Uint8Array(NX * NY), GREEN = new Uint8Array(NX * NY), CLOSED = new Uint8Array(NX * NY); // GREEN: 1 wild (scrub, wood, forest, reserve), 2 a park, a garden, a lawn, 3 a golf course
for (const g of layers.water || []) fillPoly(g.p, (i, j) => { WATER[idx(i, j)] = 1; });
for (const g of base.water || []) for (const r of g.rings || []) fillPoly(r, (i, j) => { WATER[idx(i, j)] = 1; });
const PARKK = /^(park|garden|grass)$/; const greens = (layers.green || []).filter((g) => g.k !== 'military'); // parks first, wild green over them: a reserve drawn over a park is a reserve
for (const g of greens) if (PARKK.test(g.k)) fillPoly(g.p, (i, j) => { GREEN[idx(i, j)] = 2; });
for (const g of base.open || []) for (const r of g.rings || []) fillPoly(r, (i, j) => { GREEN[idx(i, j)] = /wood|grassland/.test(g.k) ? 1 : 2; });
for (const g of greens) if (g.k === 'golf_course') fillPoly(g.p, (i, j) => { GREEN[idx(i, j)] = 3; });
for (const g of greens) if (!PARKK.test(g.k) && g.k !== 'golf_course') fillPoly(g.p, (i, j) => { GREEN[idx(i, j)] = 1; });
for (const g of layers.closedLand || []) fillPoly(g.p, (i, j) => { CLOSED[idx(i, j)] = 1; });
fillPoly(AIRPORT.fence, (i, j) => { CLOSED[idx(i, j)] = 1; });

// areas: every named piece of ground. Later entries win. kind: open, walled, city, water.
// From the district files (their zones, by the type each zone carries), then the ground table (roads/ground.json: the gaps between the districts and what P2-215 changed).
const AREA = new Int32Array(NX * NY).fill(-1); const areas = [];
const addArea = (a, rings) => { const n = areas.length; areas.push({ ...a, cells: 0 }); for (const r of rings) fillPoly(r, (i, j) => { AREA[idx(i, j)] = n; }); return n; };
/** What a district zone is, by the words of its type (the district tables). The first match wins. Before P2-215 (BEFORE): what the design said then. */
const ZONE_KIND_BEFORE = [[/behind (its|a|the) (white |high )?walls?|behind white walls|army land|airfield|airside|rail_land|golf course|the Estate/, 'walled'], [/forest|riverside|river land|\bpark\b|memorial lawns|heritage garden|open_land|ruins park|scrub|floodplain|ruins over water/, 'openNoEntry'], [/./, 'city']];
const zonesDir = process.argv.includes('--zones') ? process.argv[process.argv.indexOf('--zones') + 1] : null; // with --before: the district files of that older map (their zones)
const zoneFiles = ['PD', 'ST', 'CP', 'IT', 'KG', 'RL', 'SS', 'JP', 'RG', 'HM', 'AR', 'GG'].map((id) => (zonesDir ? JSON.parse(fs.readFileSync(path.join(zonesDir, id + '.json'), 'utf8')) : R(`roads/districts/${id}.json`)));
const zoneRule = (z, d) => { if (BEFORE) return { kind: ZONE_KIND_BEFORE.find(([re]) => re.test(z.type))[1] }; const o = (GROUND.zones || {})[d + ':' + z.id]; if (o) return o; const m = GROUND.zoneRules.find((q) => new RegExp(q.re).test(z.type)); return m || { kind: 'city' }; };
if (!BEFORE) for (const a of GROUND.areas) if (a.under) addArea({ ...a, src: 'ground table' }, a.rings);
for (const D of zoneFiles) for (const z of D.zones) { if (z.block && /^[A-Z]{2}-(\d+|H\d+)$/.test(z.block)) continue; /* a walkable block or a hero strip is its streets: no area */ const rule = zoneRule(z, D.district); addArea({ id: D.district + ':' + z.id, name: z.name || z.type, type: z.type, district: D.district, src: 'district zone', ...rule }, z.rings); }
if (BEFORE) { // the gaps between the districts, as Stage 1 drew them: forest, army land, compounds, airfields and farms. The rest is backdrop city
  const T = { forest: 'openNoEntry', defence: 'walled', compound: 'walled', airfield: 'walled', farm: 'walled' };
  GAPZONES.forEach((g, n) => { const before = AREA.slice(); const k = addArea({ id: 'gap' + n, name: 'gap zone: ' + g.t, src: 'Stage 1 gap zone', kind: T[g.t] }, [g.poly]); for (let c = 0; c < AREA.length; c++) if (AREA[c] === k && before[c] >= 0) AREA[c] = before[c]; /* a district zone wins over the sketch of a gap */ });
} else for (const a of GROUND.areas) if (!a.under) addArea({ ...a, src: 'ground table' }, a.rings);

// ---------------------------------------------------------------- the roads on the grid
// A road cell: its centre lies within half the width of the road plus 20 m of the line (the road, its footpath and the front of what stands beside it).
// Only pieces at ground level count: a deck is not the ground under it. An expressway and a ramp are sealed: a wall or a fence runs along them, and nothing leaves them but at a junction.
const MODES = ['foot', 'bike', 'car'];
const OFFROAD = /^(dirt track|forest track|farm track|forest road|farm lane|sector road|ghat road)$/; // an off-road car may use these whatever the access says of a city car
const can = { foot: (p) => usable(p), bike: (p) => usable(p) && (p.access.scooter || p.access.car || p.access.auto), car: (p) => usable(p) && (p.access.car || OFFROAD.test(p.pattern)) };
const sealed = (p) => p.level !== 0 || p.kind === 'express';
const ROAD = { foot: new Uint8Array(NX * NY), bike: new Uint8Array(NX * NY), car: new Uint8Array(NX * NY) }; // 1 a road cell that spreads, 2 a sealed road cell
const NEARNET = new Uint8Array(NX * NY); // any piece of the map at ground level within reach, usable or not (for "a lane is here, behind its gate")
function stamp(p, rad, fn) { for (let s = 1; s < p.pts.length; s++) { const a = p.pts[s - 1], b = p.pts[s]; const L = dist(a, b), n = Math.max(1, Math.ceil(L / 0.008)); for (let k = 0; k <= n; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; const [ci, cj] = cellOf(q); const m = Math.ceil(rad / CS); for (let j = cj - m; j <= cj + m; j++) for (let i = ci - m; i <= ci + m; i++) { if (i < 0 || j < 0 || i >= NX || j >= NY) continue; if (Math.hypot(cx(i) - q[0], cy(j) - q[1]) <= rad) fn(idx(i, j)); } } } }
for (const p of F.pieces) { const rad = (p.widthM || 6) / 2000 + 0.02; if (p.level === 0) stamp(p, rad, (c) => { NEARNET[c] = 1; });
  for (const m of MODES) if (can[m](p)) { const v = sealed(p) ? 2 : 1; if (p.level < 0) continue; /* a tunnel is not the ground above it */ if (p.level > 0) continue; stamp(p, rad, (c) => { if (ROAD[m][c] !== 1) ROAD[m][c] = v; }); } }
// walkable blocks and hero strips before P2-215: the whole tile counts as reached on foot (Stage 2: "walk")
const BLOCKCELL = new Uint8Array(NX * NY); for (const b of BLOCKS) if (b.tier === 'A') for (const r of b.r) fillPoly([[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]], (i, j) => { BLOCKCELL[idx(i, j)] = 1; });

// ---------------------------------------------------------------- classify and flood
// class of a cell for one mode: R road, O open ground (may be walked or driven over), W water, B behind a barrier (walled ground, buildings)
const RAILING = 'a park railing with turnstile gates: a walker goes in, a two-wheeler and a car do not';
const DEFAULT_PARK = { id: 'park green of the map data', name: 'small parks, gardens and lawns that no area names', kind: 'open', modes: { foot: true, bike: false, car: false }, modeBarrier: { bike: RAILING, car: RAILING } }, DEFAULT_GOLF = { id: 'golf greens of the map data', name: 'golf greens that no area names', kind: 'walled', barrier: 'the golf course wall' };
const DEFAULT_CLOSED = { id: 'closed land of the map data', name: 'army, air force and airport compounds that no area names', kind: 'walled', barrier: 'the boundary wall of the compound (army, air force or airport land in the map data)' };
const POCKET = { id: 'pockets of green', name: 'pockets of green under 10 ha with walls, buildings or water all round (a colony park, a back garden, a strip behind a farm wall)', kind: 'city', barrier: 'the walls and buildings round it: the green lies inside a block' }, SLIVER = { id: 'slivers', name: 'slivers of open ground under 0.4 ha cut off on the 25 m grid by a wall line or water', kind: 'city', barrier: 'the wall or the water beside it' };
const POCKETED = new Uint8Array(NX * NY); // 1 a pocket, 2 a sliver (set after the flood on foot)
const areaOf = (c) => (POCKETED[c] === 1 ? POCKET : POCKETED[c] === 2 ? SLIVER : AREA[c] >= 0 ? areas[AREA[c]] : BEFORE || WATER[c] ? null : CLOSED[c] ? DEFAULT_CLOSED : GREEN[c] === 2 ? DEFAULT_PARK : GREEN[c] === 3 ? DEFAULT_GOLF : null);
const kindOf = (c) => { if (WATER[c]) return 'water'; const a = areaOf(c); if (a) return a.kind; if (CLOSED[c]) return 'walled'; if (GREEN[c]) return BEFORE ? 'openNoEntry' : 'open'; return 'city'; };
const passable = (c, m) => { if (ROAD[m][c] === 1) return true; if (ROAD[m][c] === 2) return false; if (BEFORE) return false; const k = kindOf(c); if (k !== 'open') return false; const a = areaOf(c); return !a || !a.modes || a.modes[m] !== false; };
const reach = {}; const result = { modes: {} };
for (const m of MODES) { const seen = new Uint8Array(NX * NY); const q = []; for (let c = 0; c < seen.length; c++) if (inEdge[c] && ROAD[m][c]) { seen[c] = 1; if (ROAD[m][c] === 1) q.push(c); }
  while (q.length) { const c = q.pop(); const i = c % NX, j = (c - i) / NX; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const n = idx(a, b); if (seen[n] || !inEdge[n] || !passable(n, m)) continue; seen[n] = 1; q.push(n); } }
  if (BEFORE && m === 'foot') for (let c = 0; c < seen.length; c++) if (inEdge[c] && BLOCKCELL[c] && !WATER[c]) seen[c] = 1;
  reach[m] = seen; }

// Pockets (rule 22.4): open ground that nothing reaches on foot, in pieces. A piece of green that no area names, under 10 ha, with walls, buildings or water all round,
// lies inside a block: it is counted with the buildings. A piece of any open ground under 0.4 ha (6 cells) is a sliver of the grid at a wall line. Anything larger is a failure.
if (!BEFORE) { const seen = new Uint8Array(NX * NY); for (let c0 = 0; c0 < seen.length; c0++) { if (!inEdge[c0] || seen[c0] || reach.foot[c0] || kindOf(c0) !== 'open') continue; const comp = [c0]; seen[c0] = 1; for (let h = 0; h < comp.length; h++) { const c = comp[h], i = c % NX, j = (c - i) / NX; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const n = idx(a, b); if (seen[n] || !inEdge[n] || reach.foot[n] || kindOf(n) !== 'open') continue; seen[n] = 1; comp.push(n); } }
    const named = comp.some((c) => AREA[c] >= 0); if (comp.length <= 6) for (const c of comp) POCKETED[c] = 2; else if (!named && comp.length <= 160) for (const c of comp) POCKETED[c] = 1; } }

// ---------------------------------------------------------------- count, list the exceptions, find the failures
const km2 = (n) => r3(n * CS * CS);
const tally = (m) => { const t = { reached: 0, water: 0, walled: 0, buildings: 0, openNotReached: 0, noVehicle: 0 }; const ex = new Map(), fail = new Map();
  for (let c = 0; c < inEdge.length; c++) { if (!inEdge[c]) continue; if (reach[m][c]) { t.reached++; continue; } const k = kindOf(c); const a = areaOf(c);
    const key = k === 'water' ? 'water' : a ? a.id : CLOSED[c] ? 'closed land of the map data' : k === 'open' || k === 'openNoEntry' ? 'green of the map data' : 'buildings';
    const put = (map, extra) => { const e = map.get(key) || { area: key, name: k === 'water' ? 'the river, ponds and tanks' : a ? a.name : key, cells: 0, at: [r3(cx(c % NX)), r3(cy((c - (c % NX)) / NX))], ...extra }; e.cells++; map.set(key, e); };
    if (k === 'water') { t.water++; put(ex, { barrier: 'water' }); }
    else if (k === 'walled') { t.walled++; put(ex, { barrier: (a && a.barrier) || (CLOSED[c] ? 'a boundary wall (army or airport land of the map data)' : 'a wall') }); if (!BEFORE && a && !a.barrier) put(fail, { why: 'walled ground with no barrier named' }); }
    else if (k === 'city') { t.buildings++; put(ex, { barrier: (a && a.barrier) || 'buildings: the inside of a city block, between its streets' }); }
    else if (k === 'open' && a && a.modes && a.modes[m] === false) { t.noVehicle++; put(ex, { barrier: (a.modeBarrier && a.modeBarrier[m]) || a.barrier || null }); if (!((a.modeBarrier && a.modeBarrier[m]) || a.barrier)) put(fail, { why: 'open ground shut to this mode with no barrier named' }); }
    else { t.openNotReached++; put(fail, { why: BEFORE ? 'open ground no player could enter' : 'open ground that nothing reaches: no road, no track, no open ground beside it' }); } }
  return { t, ex: [...ex.values()].sort((p, q) => q.cells - p.cells), fail: [...fail.values()].sort((p, q) => q.cells - p.cells) }; };
for (const m of MODES) { const { t, ex, fail } = tally(m); result.modes[m] = { cells: N_IN, reached: t.reached, reachedKm2: km2(t.reached), behindWater: t.water, behindAWallOrFence: t.walled, behindBuildings: t.buildings, openGroundShutToThisMode: t.noVehicle, notReached: t.openNotReached + fail.filter((f) => !/nothing reaches|no player/.test(f.why)).reduce((a, f) => a + f.cells, 0), exceptions: ex.map((e) => ({ ...e, km2: km2(e.cells) })), failures: fail.map((e) => ({ ...e, km2: km2(e.cells) })) }; }

// ---------------------------------------------------------------- the road ends
// A road end: a node where a road a player can use stops. Either nothing else is there (a dead end), or what runs on is shut (a backdrop lane, a mission set, a closed deck).
// Each must have something a player can see standing on it: a closure object, a gate, an exit, a closed arm, a door or a court, a forecourt, the edge of a walkable block's water.
const at = new Map(); F.pieces.forEach((p) => { for (const n of [p.a, p.b]) { if (!at.has(n)) at.set(n, []); at.get(n).push(p); } });
const listed = []; for (const D of zoneFiles) { for (const e of D.streetEnds.haveliDoor || []) listed.push({ at: e.at, what: e.treatment }); for (const e of D.streetEnds.onward || []) listed.push({ at: e.at, what: e.how }); }
const endReasons = (GROUND && GROUND.endReasons) || [];
const nearest = (list, q, lim, f = (o) => o.at) => { let best = null, bd = lim; for (const o of list) { const d = dist(f(o), q); if (d < bd) { bd = d; best = o; } } return best; };
const ends = []; const noReason = [];
for (const [n, ps] of at) { const q = F.nodes[n]; const U = ps.filter(usable), N = ps.filter((p) => !usable(p)); if (!U.length) continue; const [ci, cj] = cellOf(q); if (ci < 0 || cj < 0 || ci >= NX || cj >= NY || !inEdge[idx(ci, cj)]) { if (!F.exits.some((x) => dist(x.at, q) < 0.35) && !F.closedArms.some((a) => dist(a.junction, q) < 0.12)) noReason.push({ at: q, road: U[0].name || U[0].pattern, why: 'a road end beyond the edge that is not an exit' }); continue; }
  const road = (p) => p.name || (p.realName ? '(' + p.realName + ')' : '') || p.pattern;
  if (U.length === 1 && !N.length) { const p = U[0]; let why = null, kind = null;
    const x = nearest(F.exits, q, 0.35); const er = nearest(endReasons, q, 0.03); const arm = F.closedArms.find((a) => dist(a.junction, q) < 0.05 || (a.mouth || []).some((m) => dist(m, q) < 0.03)); const g = nearest(F.gates, q, 0.03); const cl = nearest(F.closures, q, 0.012); const l = nearest(listed, q, 0.008);
    if (er) { kind = er.kind; why = er.what; } else if (x) { kind = 'exit'; why = `exit ${x.id} ${x.name}: a manned border`; } else if (arm) { kind = 'closed arm'; why = `closed arm: ${arm.name} (${arm.how})`; } else if (cl) { kind = 'closure'; why = cl.barrier || cl.kind; } else if (g) { kind = 'gate'; why = `${g.name}: ${g.what}`; } else if (l) { kind = 'door, court or forecourt'; why = l.what; }
    else if (p.ends) { kind = 'door, court or forecourt'; why = p.ends; } else if (p.src === 'added lane') { kind = 'door, court or forecourt'; why = 'the court, the akhada or the ghat this lane was added for (the district table names it)'; }
    (why ? ends : noReason).push({ at: q, district: p.d, road: road(p), pattern: p.pattern, id: p.id, type: 'dead end', kind, what: why || 'NOTHING: a road end with no visible reason' }); }
  else if (N.length) for (const np of N) { // a usable road meets a piece nobody may use: what stands in its mouth?
    const er = nearest(endReasons, q, 0.03); const cl = F.closures.find((c) => dist(c.at, q) < 0.012 && (!c.arm || c.arm === np.id)) || (BEFORE ? nearest(F.closures, q, 0.012) : null); const arm = F.closedArms.find((a) => dist(a.junction, q) < 0.06 || (a.mouth || []).some((m) => dist(m, q) < 0.03)); const g = nearest(F.gates, q, 0.03);
    let kind = null, why = null; if (cl) { kind = 'closure'; why = cl.barrier || cl.kind; } else if (arm) { kind = 'closed arm'; why = `closed arm: ${arm.name} (${arm.how})`; } else if (g) { kind = 'gate'; why = `${g.name}: ${g.what}`; } else if (er) { kind = er.kind; why = er.what; }
    (why ? ends : noReason).push({ at: q, district: np.d, road: road(np), pattern: np.pattern, id: np.id, status: np.status, type: 'a shut piece at a junction', kind, what: why || 'NOTHING: a shut piece with nothing standing in its mouth' }); } }
// a turn-back end: the two carriageways of a divided road meet and the road stops (Lok Kalyan Marg). The node has two one-way pieces of one road that run back beside each other
const along = (p, n, d) => { const pts = p.a === n ? p.pts : p.pts.slice().reverse(); let acc = 0; for (let i = 1; i < pts.length; i++) { const l = dist(pts[i], pts[i - 1]); if (acc + l >= d) { const t = (d - acc) / l; return [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])]; } acc += l; } return null; };
const walk = (n, p, d) => { // the point d km along the road from node n through piece p, running on through nodes of two usable pieces
  let cur = n, e = p, left = d; for (let g = 0; g < 12; g++) { if (e.km >= left) return along(e, cur, left); left -= e.km; const nx = e.a === cur ? e.b : e.a; const U = at.get(nx).filter(usable); if (U.length !== 2) return null; cur = nx; e = U[0] === e ? U[1] : U[0]; } return null; };
const turnBacks = []; const MAINK = /^(main road|street|ramp|u-turn gap|forest road)$/;
for (const [n, ps] of at) { const U = ps.filter(usable); if (U.length !== 2 || ps.length !== 2 || !U.every((p) => MAINK.test(p.pattern)) || !U.some((p) => p.oneway)) continue; const q = F.nodes[n]; const p1 = walk(n, U[0], 0.07), p2 = walk(n, U[1], 0.07); if (!p1 || !p2 || dist(p1, p2) > 0.03 || dist(p1, q) < 0.05 || turnBacks.some((t) => dist(t, q) < 0.06)) continue; turnBacks.push(q);
  const er = nearest(endReasons, q, 0.03), x = nearest(F.exits, q, 0.35), arm = F.closedArms.find((a) => dist(a.junction, q) < 0.08);
  const rec = { at: q, district: U[0].d, road: U[0].name || U[0].realName || U[0].pattern, pattern: U[0].pattern, id: U[0].id, type: 'a turn-back: the two carriageways meet and the road stops' };
  if (er) ends.push({ ...rec, kind: er.kind, what: er.what }); else if (x) ends.push({ ...rec, kind: 'exit', what: `exit ${x.id} ${x.name}` }); else if (arm) ends.push({ ...rec, kind: 'closed arm', what: `closed arm: ${arm.name} (${arm.how})` }); else noReason.push({ ...rec, what: 'NOTHING: a divided road that stops with no visible reason' }); }
const endKinds = {}; for (const e of ends) endKinds[e.type + ': ' + e.kind] = (endKinds[e.type + ': ' + e.kind] || 0) + 1;
// a closure must stop a walker too: its barrier spans the mouth (rule 22.5)
const weak = (F.closures || []).filter((c) => !BEFORE && !(c.barrier && c.stopsAWalker));

// ---------------------------------------------------------------- skyline only: nothing inside the edge
const skyInside = LANDMARKS.filter((l) => l[3] === 'sky').map((l) => { const [i, j] = cellOf([l[1], l[2]]); const ins = i >= 0 && j >= 0 && i < NX && j < NY && !!inEdge[idx(i, j)]; const place = GROUND && (GROUND.places || []).find((p) => p.was === l[0]); return { name: l[0], at: [l[1], l[2]], insideTheEdge: ins, now: place ? place.name + ': ' + place.what : null }; });
// before P2-215 the places of the ground table that replaced a skyline landmark were that landmark
if (BEFORE && fs.existsSync(path.join(mapDir, 'roads/ground.json'))) for (const p of R('roads/ground.json').places || []) if (p.was && !skyInside.some((q) => q.name === p.was)) skyInside.push({ name: p.was, at: p.at, insideTheEdge: true, now: null });
const skyFail = skyInside.filter((s) => s.insideTheEdge && (BEFORE || !s.now));

// ---------------------------------------------------------------- write
const out = { _doc: `${BEFORE ? 'BEFORE P2-215 (the final road map of draft 21, with what Stage 1 said of each gap). ' : ''}The reach check of the Kalesh road map (P2-215; rules: roads/ROAD_RULES.md section 22). A grid of 25 m cells inside the map edge. reached: a road and its frontage, or open ground joined to a road. The rest lies behind water, a wall or a fence, or buildings: exceptions lists each such piece of ground with its barrier. failures must be empty. Game km, x east, y north. Made by tools/roads_reach.mjs.`,
  made: new Date().toISOString().slice(0, 10), draft: ver, cellM: 25, cellsInsideTheEdge: N_IN, km2InsideTheEdge: km2(N_IN), modes: result.modes,
  roadEnds: { all: ends.length + noReason.length, withAVisibleReason: ends.length, withNone: noReason.length, byKind: endKinds, none: noReason.slice(0, 400) }, closuresThatDoNotStopAWalker: BEFORE ? null : weak.length,
  skyline: { itemsInsideTheEdge: skyInside.filter((s) => s.insideTheEdge).length, stillSkylineOnly: skyFail.length, madeIntoPlaces: GROUND ? (GROUND.places || []).filter((p) => p.was).map((p) => ({ was: p.was, now: p.name, at: p.at })) : [], list: skyInside },
  pass: !BEFORE && MODES.every((m) => !result.modes[m].failures.length) && !noReason.length && !skyFail.length && !weak.length };
fs.writeFileSync(path.join(mapDir, BEFORE ? 'roads/reach_before.json' : 'roads/reach_check.json'), JSON.stringify(out, null, 1));
if (!BEFORE) fs.writeFileSync(path.join(mapDir, 'roads/road_ends.json'), JSON.stringify({ _doc: 'Every road end inside the edge of the Kalesh map, with what stands at it (P2-215; ROAD_RULES.md section 22, point 6). type: a dead end (the road stops), or a shut piece at a junction (a backdrop lane, a mission set, a closed deck leaves a road a player can use). Made by tools/roads_reach.mjs.', made: out.made, draft: ver, all: ends.length + noReason.length, withNone: noReason.length, byKind: endKinds, none: noReason, ends }));
for (const m of MODES) { const r = result.modes[m]; console.log(`${m}: reached ${r.reached} of ${N_IN} cells (${(100 * r.reached / N_IN).toFixed(1)}%, ${r.reachedKm2} km2) | water ${r.behindWater} | wall or fence ${r.behindAWallOrFence} | buildings ${r.behindBuildings} | open ground shut to it ${r.openGroundShutToThisMode} | FAILURES ${r.failures.length} areas, ${r.failures.reduce((a, f) => a + f.cells, 0)} cells`); for (const f of r.failures.slice(0, 40)) console.log('   FAIL', f.area, '|', f.name, '|', f.cells, 'cells', f.km2, 'km2 at', f.at.join(','), '|', f.why); }
console.log(`road ends ${ends.length + noReason.length} | with a visible reason ${ends.length} | with none ${noReason.length}`, JSON.stringify(endKinds)); for (const e of noReason.slice(0, 30)) console.log('   END', e.at.join(','), e.district || '', e.id || '', e.road, '|', e.type || e.why);
console.log('closures that do not stop a walker:', BEFORE ? 'not checked' : weak.length, '| skyline items inside the edge:', skyInside.filter((s) => s.insideTheEdge).map((s) => s.name).join('; ') || 'none', '| still skyline only:', skyFail.length);
console.log(out.pass ? 'REACH CHECK: PASS' : BEFORE ? 'BEFORE: counted' : 'REACH CHECK: FAIL');

// ---------------------------------------------------------------- draw
const COL = { reached: '#f3ead2', road: '#8a7f6a', open: '#9fd08a', water: '#9fc5e8', walled: '#c9b8d9', city: '#d9d3c7', fail: '#e03131', shut: '#e8c36a' };
function sheet(name, view, pxPerKm, title, sub, k, tag, mode = 'foot') {
  const c = new Canvas(view, pxPerKm, { l: 14, t: 92 * k, r: 14, b: 215 * k }); c.textPx(14, 38 * k, title, { size: 26 * k, weight: 700, halo: false }); c.textPx(14, 66 * k, sub, { size: 13.5 * k, halo: false, fill: '#444' });
  c.clipStart('m' + name); c.rectKm(view[0], view[1], view[2] - view[0], view[3] - view[1], { fill: '#e9e6df' });
  // the cells, drawn as runs along each row
  const colOf = (cc) => { if (!inEdge[cc]) return null; const k2 = kindOf(cc); if (reach[mode][cc]) return ROAD[mode][cc] ? COL.reached : k2 === 'open' || k2 === 'openNoEntry' ? COL.open : COL.reached; if (k2 === 'water') return COL.water; if (k2 === 'walled') return COL.walled; if (k2 === 'city') return COL.city; const a = areaOf(cc); if (k2 === 'open' && a && a.modes && a.modes[mode] === false) return COL.shut; return COL.fail; };
  for (let j = 0; j < NY; j++) { let run = null; for (let i = 0; i <= NX; i++) { const col = i < NX ? colOf(idx(i, j)) : null; if (run && col !== run.col) { c.rectKm(X0 + run.i * CS, Y0 + j * CS, (i - run.i) * CS, CS, { fill: run.col, stroke: run.col, strokeWidth: 0.3 }); run = null; } if (col && !run) run = { i, col }; } }
  // the roads over it
  for (const e of F.pieces) { if (!c.anyIn(e.pts, 0.1)) continue; if (!usable(e)) { if (e.status === 'backdrop') c.line(e.pts, { stroke: '#b9b2a2', strokeWidth: 0.45 * k }); else c.line(e.pts, { stroke: '#8d6cab', strokeWidth: 0.9 * k, strokeDasharray: `${3 * k} ${3 * k}` }); continue; }
    const tr = /track|foot path|farm lane/.test(e.pattern); c.line(e.pts, { stroke: tr ? '#7a4a12' : e.kind === 'express' ? '#b23a48' : e.kind === 'fast' ? '#d9822b' : e.kind === 'lane' ? '#8a8475' : '#5d574b', strokeWidth: (tr ? 1.3 : e.kind === 'lane' ? 0.6 : e.kind === 'express' || e.kind === 'fast' ? 2.2 : 1.4) * k, ...(tr ? { strokeDasharray: `${4 * k} ${2.5 * k}` } : {}), ...(e.level > 0 ? { opacity: 0.55 } : {}) }); }
  if (GROUND) { for (const w of GROUND.walls || []) if (c.anyIn(w.pts, 0.1)) c.line(w.pts, { stroke: '#5b2a86', strokeWidth: 1.8 * k }); for (const g of GROUND.gates || []) if (c.inView(g.at)) c.rectPx(c.X(g.at[0]) - 3 * k, c.Y(g.at[1]) - 3 * k, 6 * k, 6 * k, { fill: '#fff', stroke: '#5b2a86', strokeWidth: 1.4 * k }); }
  c.poly(EDGEP, { fill: 'none', stroke: '#1d1d1b', strokeWidth: 2.4 * k }); c.clipEnd();
  // road ends with no reason, as red crosses; the ends with a reason as small dots on the close sheets
  for (const e of noReason) if (c.inView(e.at)) { const x = c.X(e.at[0]), y = c.Y(e.at[1]); c.add(`<path d="M${x - 5 * k} ${y - 5 * k}L${x + 5 * k} ${y + 5 * k}M${x - 5 * k} ${y + 5 * k}L${x + 5 * k} ${y - 5 * k}" stroke="#c00000" stroke-width="${2.2 * k}"/>`); }
  if (pxPerKm > 200) for (const e of ends) if (c.inView(e.at)) c.circle(e.at, 1.6 * k, { fill: e.type === 'dead end' ? '#0b5ed7' : '#555', opacity: 0.8 });
  const lab = (p, s, o = {}) => { if (c.inView(p)) c.label(p, s, { size: 11.5 * k, ...o }); };
  if (GROUND) { for (const p of GROUND.places || []) if (c.inView(p.at)) { c.circle(p.at, 3.4 * k, { fill: '#7a1fa2', stroke: '#fff', strokeWidth: 1 * k }); lab(p.at, p.name, { fill: '#5b1380', weight: 600, must: pxPerKm > 200 }); } for (const a of GROUND.areas) if (a.labelAt) lab(a.labelAt, a.name, { fill: a.kind === 'open' ? '#1f6b1f' : '#4b3a6b', italic: true, size: 12.5 * k, must: pxPerKm > 200 }); }
  else for (const g of GAPS) lab([g[2], g[3]], g[0] + ' ' + g[1], { fill: '#333', italic: true });
  for (const l of LANDMARKS) if (l[3] === 'hero' || l[3] === 'sky' || /Akshardham|Shiv Murti/.test(l[0])) lab([l[1], l[2]], l[0], { fill: l[3] === 'sky' ? '#c00000' : '#1d1d1b', weight: l[3] === 'sky' ? 700 : 500 });
  if (BEFORE) for (const q of skyInside) if (q.insideTheEdge) { c.circle(q.at, 3.2 * k, { fill: '#c00000' }); lab(q.at, q.name, { fill: '#c00000', weight: 700, must: true }); }
  for (const d of DISTRICTS) { const m = d.poly.reduce((a, p) => [a[0] + p[0] / d.poly.length, a[1] + p[1] / d.poly.length], [0, 0]); if (pxPerKm < 200) lab(m, d.name.toUpperCase(), { size: 10.5 * k, fill: '#6b6250', ls: 1 }); }
  // legend and the numbers
  let y0 = c.H - 158 * k; const r = result.modes[mode]; let x = 14;
  const key = (col, text) => { const w = (34 + text.length * 6.4) * k; if (x + w > c.W - 10) { x = 14; y0 += 20 * k; } c.rectPx(x, y0, 18 * k, 12 * k, { fill: col, stroke: '#777', strokeWidth: 0.5 }); c.textPx(x + 24 * k, y0 + 11 * k, text, { size: 12 * k, halo: false }); x += w; };
  key(COL.reached, 'Reached: a road and its frontage'); key(COL.open, 'Reached: open ground'); key(COL.city, 'Buildings, lanes behind gates'); key(COL.walled, 'Behind a visible wall or fence'); key(COL.water, 'Water'); if (!BEFORE) key(COL.shut, 'Open ground, this mode shut out by a barrier'); key(COL.fail, BEFORE ? 'Open ground nobody could enter' : 'FAIL: not reached, no barrier');
  const pct = (n) => (100 * n / N_IN).toFixed(1) + '%';
  const wrapTo = (t) => { const n = Math.max(60, Math.floor((c.W - 28) / (6.6 * k))); const out = []; let cur = ''; for (const w of t.split(' ')) { if ((cur + ' ' + w).length > n) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; } if (cur.trim()) out.push(cur.trim()); return out; };
  c.para(14, y0 + 36 * k, [`${N_IN} cells of 25 m inside the edge (${km2(N_IN)} km2). ${mode === 'foot' ? 'On foot' : mode === 'bike' ? 'By two-wheeler' : 'By off-road car'}: reached ${r.reached} (${pct(r.reached)}), behind buildings ${r.behindBuildings} (${pct(r.behindBuildings)}), behind a wall or fence ${r.behindAWallOrFence} (${pct(r.behindAWallOrFence)}), water ${r.behindWater} (${pct(r.behindWater)})${BEFORE ? '' : `, open ground shut to this mode ${r.openGroundShutToThisMode} (${pct(r.openGroundShutToThisMode)})`}, ${BEFORE ? 'open ground nobody could enter' : 'not reached with no barrier'} ${r.failures.reduce((a, f) => a + f.cells, 0)} (${pct(r.failures.reduce((a, f) => a + f.cells, 0))}).`,
    `Road ends: ${ends.length + noReason.length}. With a visible reason ${ends.length}. With none ${noReason.length}${noReason.length ? ' (red crosses)' : ''}. Skyline items inside the edge: ${skyInside.filter((s) => s.insideTheEdge).length}${BEFORE ? ' (' + skyInside.filter((s) => s.insideTheEdge).map((s) => s.name.replace(' (skyline)', '')).join(', ') + ')' : ', still skyline only ' + skyFail.length}.`,
    'Brown dashes: dirt and forest tracks, foot paths. Grey hairlines: backdrop lanes behind their gates. Violet dots: places of the ground table. Map data © OpenStreetMap contributors (ODbL). North is up.'].flatMap(wrapTo), { size: 12 * k, lh: 17 * k });
  return save(c, name, tag, { dir: path.join(mapDir, 'roads'), noSvg: true, width: Math.min(3200, Math.round(c.W * 1.4)) });
}
const whole = [X0 + CS, Y0 + CS, X0 + (NX - 1) * CS, Y0 + (NY - 1) * CS];
if (BEFORE) await sheet('reach_before', whole, 108, 'Kalesh: what a player could reach BEFORE (final road map, draft 21)', 'Red: open ground (forest, scrub, river land, parks) that no player could enter. Violet: land behind a wall. Grey: backdrop city. Cream: roads, their frontage and the walkable blocks. Red names: skyline items.', 1, 'reach_before_v' + ver);
else { await sheet('reach_after', whole, 108, 'Kalesh: what a player can reach now (P2-215, draft ' + ver + ')', 'Green: open ground a player can walk, ride and drive over. Cream: roads and frontage. Grey: buildings. Violet: behind a visible wall or fence. Red: a failure of the check (there must be none).', 1, 'reach_after_v' + ver);
  await sheet('reach_after_car', whole, 108, 'Kalesh: what an off-road car can reach now (P2-215, draft ' + ver + ')', 'As the sheet on foot. Yellow: open ground a walker enters and a car does not, with the barrier that stops it (a railing, steps, a ticket gate).', 1, 'reach_after_car_v' + ver, 'car');
  for (const [nm, v, px, t] of (GROUND.sheets || [])) await sheet('reach_' + nm, v, px, 'Reach, close: ' + t, 'Draft ' + ver + '. Green: open ground. Brown dashes: tracks. Violet: behind a wall. Blue dots: dead ends (reasons in roads/road_ends.json). Violet dots: places.', 1.25, 'reach_' + nm + '_v' + ver); }
