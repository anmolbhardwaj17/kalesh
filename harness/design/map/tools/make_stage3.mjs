// Stage 3: drive times (before and after), mission legs, map facts, the block sheet, and the mission maps.
// Run: node harness/design/map/tools/make_stage3.mjs [version tag]
import fs from 'node:fs';
import path from 'node:path';
import * as L from './layers.mjs';
import { save, INSP, REAL, wrap, mapDir, root, dataRoot } from './svg.mjs';
import { buildRouter } from './route.mjs';
import { A, vpos, SPEED } from './world.mjs';
import { ROADS, METRO, DISTRICTS, BEATS } from './design_geo.mjs';
import { BLOCKS, MISSIONS, TRIPS, NAMES } from './design_play.mjs';

const ver = process.argv[2] || 'v1';
const R = { old: buildRouter('old'), new: buildRouter('new') };
const FINAL_LINES = fs.existsSync(path.join(mapDir, 'roads/drive_lines.json')) ? JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/drive_lines.json'), 'utf8')).legs : null; // step 3: the legs measured on the final road map (tools/roads_times.mjs)
const r1 = (v) => Math.round(v * 10) / 10;
const trip = (a, b, lay) => Object.fromEntries(['auto', 'scooter', 'car'].map((v) => { const r = R[lay].route(a, b, v); return [v, r ? { km: r1(r.km), min: r1(r.min) } : null]; }));

const facts = { _doc: 'Made by tools/make_stage3.mjs. Road km and minutes from the baked pilot graph plus the design edges. Average speeds are in tools/world.mjs. One-way rules are ignored.', speeds: SPEED };
facts.trips = TRIPS.map(([a, b, label]) => ({ a, b, label, old: trip(a, b, 'old'), new: trip(a, b, 'new'), via: (R.new.route(a, b, 'car')?.names || []).filter((n) => n).slice(0, 8) }));
facts.missions = MISSIONS.map((m) => ({ id: m.id, act: m.act, lead: m.lead, title: m.title, blocks: m.blocks, note: m.note,
  legs: m.legs.map(([a, b, v, what]) => { const n = R.new.route(a, b, v), o = R.old.route(a, b, v); return { a, b, v, what, km: n ? r1(n.km) : null, min: n ? r1(n.min) : null, kmOld: o ? r1(o.km) : null, minOld: o ? r1(o.min) : null }; }) }));
// M01 main road against the gali
const main = R.new.route('jm_turn', 'ndls', 'auto', { noLanes: true, avoid: /Chawri|Lal Kuan|Jama Masjid Road|Sirkeen|Sitaram|Hauz Kazi|Bazar|Gali|Kucha|Chitli|Matia|Urdu|Kalan|Ganj|Phatak|Turkman/ });
facts.m01 = { gali: facts.missions[0].legs[1], main: main ? { km: r1(main.km), min: r1(main.min), names: main.names.slice(0, 6) } : null };
// tiers
const tiers = {}; const byD = {};
for (const b of BLOCKS) { const km2 = b.r.reduce((s, r) => s + r[2] * r[3], 0); tiers[b.tier] = (tiers[b.tier] || 0) + km2; byD[b.d] = byD[b.d] || { A: 0, S: 0, H: 0, blocks: 0 }; byD[b.d][b.tier] += km2; byD[b.d].blocks++; }
facts.tiers = tiers; facts.byDistrict = byD;
const polyArea = (p) => Math.abs(p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0) / 2);
facts.districtFrames = Object.fromEntries(DISTRICTS.map((d) => [d.id, r1(polyArea(d.poly))]));
// drive-through road km
const g = JSON.parse(fs.readFileSync(path.join(dataRoot, 'data/pilot_centre/graph_repaired.json'), 'utf8'));
let pilotMajor = 0, pilotAll = 0;
for (const e of g.edges) { const c = e.road?.cls; const w = e.road?.carriageway === 'paired' ? 0.5 : 1; pilotAll += e.len / 1000; if (['trunk', 'primary', 'secondary', 'tertiary'].includes(c)) pilotMajor += (e.len / 1000) * w; }
const len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
const out = {}; let outTotal = 0;
for (const r of ROADS) { if (['closed', 'lane', 'promenade'].includes(r.k)) continue; const l = len(r.p) * 1.06; out[r.n || '(link)'] = r1((out[r.n || '(link)'] || 0) + l); outTotal += l; }
facts.roads = { pilotStreetKmAll: r1(pilotAll), pilotMainCentrelineKm: r1(pilotMajor), outsideKm: r1(outTotal), outside: out, beats: BEATS.length };
facts.metro = { nodes: [...new Set(METRO.flatMap((l) => l.st.filter((s) => s[3]).map((s) => s[0])))].length + 0, lines: METRO.length };
facts.names = NAMES.length;
fs.writeFileSync(path.join(mapDir, 'base/facts.json'), JSON.stringify(facts, null, 1));
// block sheet draft (the play layer): one record per block with its tiles
const tilesOf = (b) => b.r.flatMap((r) => { const o = []; for (let x = r[0]; x < r[0] + r[2] - 1e-6; x += 0.25) for (let y = r[1]; y < r[1] + r[3] - 1e-6; y += 0.25) o.push(`${Math.round(x * 4)}_${Math.round(-(y + 0.25) * 4)}`); return o; });
fs.writeFileSync(path.join(mapDir, 'block_sheet.json'), JSON.stringify({ _doc: 'Draft block sheet of the map design (P2-185). One record per block. tiles are 250 m tile ids x_z in the recommended layout (x east, z south, from India Gate), as tile index floor(x/250)_floor(z/250). reach: A walk, S mission set, H drive-through hero strip. Every other tile on a kept road is B (drive-through); the rest is C (backdrop). state starts as blockout.',
  blocks: BLOCKS.map((b) => ({ id: b.id, district: b.d, name: b.name, nameKind: b.nk === 'insp' ? 'invented' : 'real', reach: b.tier, tiles: tilesOf(b), type: b.type, purpose: b.purpose, anchor: b.anchor, schedule: b.sched, interiors: b.interiors, uses: b.uses, state: 'blockout' })) }, null, 1));

// ---- maps
const LEAD = { driver: '#d97706', cop: '#1d4ed8', fixer: '#be123c', all: '#111111' };
const leadCol = (l) => LEAD[l] || (l.includes('driver') && l.includes('fixer') ? '#be123c' : l.includes('cop') ? '#1d4ed8' : '#111');
async function missionMap(name, tag, view, s, title, sub, opts = {}) {
  const pad = { l: 20, t: 78, r: 20, b: 24 };
  const c = new L.Canvas(view, s, pad);
  c.textPx(20, 34, title, { size: 25, weight: 700, halo: false }); c.textPx(20, 58, sub, { size: 13.5, fill: '#444', halo: false });
  c.clipStart('m');
  L.drawGround(c); L.drawWater(c); L.drawDistricts(c, { fill: 0.07, w: 1.2 });
  L.drawRail(c); L.drawPilotRoads(c, { scale: opts.zoom ? 1.0 : 0.55, minor: !!opts.zoom, minorW: 0.6 }); L.drawOutRoads(c, { scale: opts.zoom ? 1.1 : 0.7 });
  L.drawMetro(c, { w: 1.6, stations: false }); L.drawEdge(c, { w: 1.8 });
  L.drawBlocks(c, { opacity: 0.3, stroke: 0.6 });
  // routes
  const starts = [];
  for (const m of MISSIONS) {
    const col = leadCol(m.lead);
    m.legs.forEach(([a, b, v], i) => {
      let r = R.new.route(a, b, v); const fl = FINAL_LINES && FINAL_LINES[m.id + '.' + (i + 1)]; if (fl && fl.length > 1) r = { line: fl }; /* step 3: the leg as it runs on the final road map */ if (!r || !c.anyIn(r.line, 0.3)) return;
      c.line(r.line, { stroke: '#fff', strokeWidth: 5.2, strokeLinejoin: 'round', strokeLinecap: 'round', opacity: 0.8 });
      c.line(r.line, { stroke: col, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: v === 'auto' ? 'none' : v === 'scooter' ? '8 3' : '2 3', opacity: 0.95 });
      const e = r.line[r.line.length - 1], p = r.line[Math.max(0, r.line.length - 3)]; const ang = Math.atan2(-(e[1] - p[1]), e[0] - p[0]); const X = c.X(e[0]), Y = c.Y(e[1]);
      c.add(`<path d="M${X},${Y} L${(X - 10 * Math.cos(ang - 0.45)).toFixed(1)},${(Y - 10 * Math.sin(ang - 0.45)).toFixed(1)} L${(X - 10 * Math.cos(ang + 0.45)).toFixed(1)},${(Y - 10 * Math.sin(ang + 0.45)).toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="0.8"/>`);
      if (i === 0) starts.push([m, r.line[0]]);
    });
  }
  // mission tags by block
  const byBlock = new Map();
  for (const m of MISSIONS) for (const b of m.blocks) { if (!byBlock.has(b)) byBlock.set(b, []); byBlock.get(b).push(m); }
  for (const b of BLOCKS) {
    const ms = byBlock.get(b.id); if (!ms) continue; const r = b.r[0]; if (!c.inView([r[0] + r[2] / 2, r[1] + r[3] / 2])) continue;
    const per = opts.zoom ? Math.max(2, Math.floor((r[2] * s) / 27)) : 3; let x0 = c.X(r[0]) + 3, y0 = c.Y(r[1] + r[3]) + 11;
    if (!opts.zoom) { x0 = c.X(r[0] + r[2]) + 3; y0 = c.Y(r[1] + r[3]) + 9; }
    ms.forEach((m, i) => c.textPx(x0 + (i % per) * 27, y0 + Math.floor(i / per) * 11.5, m.id.slice(1), { size: 10.5, weight: 700, fill: leadCol(m.lead), haloW: 2.6 }));
  }
  // start dots
  const placed = [];
  for (const [m, p] of starts) {
    if (!c.inView(p)) continue; let X = c.X(p[0]), Y = c.Y(p[1]); let k = 0;
    while (placed.some((q) => Math.hypot(q[0] - X, q[1] - Y) < 19) && k < 40) { k++; X = c.X(p[0]) + Math.cos(k * 1.3) * (8 + k * 2.2); Y = c.Y(p[1]) + Math.sin(k * 1.3) * (8 + k * 2.2); }
    placed.push([X, Y]);
    c.add(`<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="9.5" fill="${leadCol(m.lead)}" stroke="#fff" stroke-width="1.4"/>`); c.textPx(X, Y + 3.6, m.id.slice(1), { size: 10, weight: 700, fill: '#fff', anchor: 'middle', halo: false });
  }
  L.drawLandmarks(c, { heroOnly: true, names: opts.zoom ? true : false, size: 10.5 });
  if (!opts.zoom) L.districtLabels(c, { size: 13 });
  c.clipEnd();
  c.rectPx(pad.l, pad.t, c.mw, c.mh, { fill: 'none', stroke: '#bbb' });
  const lx = opts.legend ? opts.legend[0] : pad.l + 14, ly = opts.legend ? opts.legend[1] : pad.t + 14;
  c.rectPx(lx, ly, 380, 236, { fill: '#fffdf8', stroke: '#c9c2b2', rx: 6, opacity: 0.96 });
  let y = ly + 24; c.textPx(lx + 14, y, 'Missions M01 to M67', { size: 15, weight: 700, halo: false }); y += 22;
  for (const [k, n] of [['driver', 'Bittu, the driver leads'], ['cop', 'Meera, the cop leads'], ['fixer', 'Danny, the fixer leads'], ['all', 'Merged mission, all three']]) { c.add(`<circle cx="${lx + 22}" cy="${y - 4}" r="7" fill="${LEAD[k]}"/>`); c.textPx(lx + 38, y, n, { size: 12, halo: false }); y += 18; }
  y += 4; c.add(`<circle cx="${lx + 22}" cy="${y - 4}" r="9.5" fill="#555" stroke="#fff"/>`); c.textPx(lx + 22, y, '12', { size: 10, weight: 700, fill: '#fff', anchor: 'middle', halo: false }); c.textPx(lx + 38, y, 'Where a mission\'s first drive starts', { size: 12, halo: false }); y += 19;
  c.textPx(lx + 14, y, '12', { size: 11, weight: 700, fill: '#be123c', halo: false }); c.textPx(lx + 38, y, 'Number on a block: the mission plays there', { size: 12, halo: false }); y += 19;
  for (const [d, n] of [['none', 'Route by auto or e-rickshaw'], ['8 3', 'Route by scooter or bike'], ['2 3', 'Route by car, jeep or truck']]) { c.add(`<line x1="${lx + 12}" y1="${y - 4}" x2="${lx + 34}" y2="${y - 4}" stroke="#333" stroke-width="2.6" stroke-dasharray="${d}"/>`); c.textPx(lx + 38, y, n, { size: 12, halo: false }); y += 17; }
  L.scaleBar(c, pad.l + 24, c.H - pad.b - 22, opts.zoom ? 1 : 2); L.northArrow(c, c.W - 46, pad.t + 46);
  await save(c, name, tag);
}
await missionMap('missions_map', `stage3_missions_${ver}`, [-9.4, -7.8, 5.2, 7.2], 100, 'Kalesh: where every mission plays', 'All 67 missions on the recommended layout. Lines are the drives, routed on the road graph. Numbers on blocks show which missions use them.');
await missionMap('missions_map_centre', `stage3_missions_centre_${ver}`, [-2.6, -0.75, 4.55, 6.4], 210, 'Kalesh: missions in the centre (Acts 1, 4 and 5 live here)', `The built pilot, Kashmere Gate and Jamna paar. ${MISSIONS.filter((m) => m.blocks.some((b) => ['PD', 'ST', 'CP', 'IT', 'KG', 'JP'].includes(b.slice(0, 2)) || ['RL-01', 'RL-02', 'RL-H1'].includes(b))).length} of the 67 missions touch this frame.`, { zoom: true, legend: [1130, 1050] });
console.log(JSON.stringify({ tiers, roads: facts.roads, metro: facts.metro, m01: facts.m01 }, null, 1));
for (const t of facts.trips) console.log(t.label.padEnd(52), 'old car', t.old.car?.min, 'auto', t.old.auto?.min, '| new car', t.new.car?.min, 'auto', t.new.auto?.min, 'km', t.new.car?.km);
for (const m of facts.missions) for (const l of m.legs) if (l.v === 'auto' ? l.min > 5 : l.min > 6) console.log('LONG', m.id, l.a, l.b, l.v, l.km, l.min);
