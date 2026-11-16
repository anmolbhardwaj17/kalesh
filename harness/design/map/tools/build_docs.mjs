// Fills the stage documents from templates and the design data, so tables and maps never disagree.
// Run after make_stage3.mjs: node harness/design/map/tools/build_docs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir, here } from './svg.mjs';
import { DISTRICTS, METRO, TIER, HEIGHTS, STRUCTS_OUT, GAPS, CLOSURES } from './design_geo.mjs';
import { groundAt, frameDem } from './layers.mjs';
import { BLOCKS, MISSIONS, NAMES, SCHED } from './design_play.mjs';

const facts = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/facts.json'), 'utf8'));
const f2 = (v) => (v ? v.toFixed(2) : '');
const km2 = (b) => b.r.reduce((s, r) => s + r[2] * r[3], 0);
const tierName = { A: 'Walk', S: 'Set', H: 'Strip' };
const firstAct = {};
for (const m of MISSIONS) for (const b of m.blocks) firstAct[b] = Math.min(firstAct[b] || 9, m.act);
const dAct = Object.fromEntries(DISTRICTS.map((d) => [d.id, d.act]));
// Blocks needed earlier or later than their first mission (hubs, heroes, city life): hand overrides.
const ACT_OV = { 'RL-01': 1, 'RL-02': 2, 'PD-02': 1, 'CP-04': 1, 'CP-06': 1, 'IT-05': 2, 'ST-03': 1, 'ST-05': 1, 'ST-04': 2, 'RL-04': 3, 'SS-02': 2, 'SS-04': 3, 'SS-05': 3, 'IT-04': 2, 'RL-H1': 1 };
const blockAct = (b) => ACT_OV[b.id] || firstAct[b.id] || dAct[b.d];
const T = {};

T.DISTRICT_TABLE = ['| # | District | What it is for | Walk km2 | Sets km2 | Strips km2 | Frame km2 | Dense blocks open in |', '|---|---|---|---|---|---|---|---|',
  ...DISTRICTS.map((d, i) => { const v = facts.byDistrict[d.id] || {}; return `| ${i + 1} | **${d.name}** | ${d.purpose} | ${f2(v.A)} | ${f2(v.S)} | ${f2(v.H)} | ${facts.districtFrames[d.id]} | Act ${d.act} |`; }),
  `| | **Total** | | **${f2(facts.tiers.A)}** | **${f2(facts.tiers.S)}** | **${f2(facts.tiers.H)}** | **${Object.values(facts.districtFrames).reduce((a, b) => a + b, 0).toFixed(1)}** | |`].join('\n');
T.DAYNIGHT_TABLE = ['| District | Day | Night |', '|---|---|---|', ...DISTRICTS.map((d) => `| ${d.name} | ${d.day} | ${d.night} |`)].join('\n');
T.SPINE_TABLE = ['| Road outside the pilot | Length in the game, km |', '|---|---|', ...Object.entries(facts.roads.outside).filter(([n]) => n !== '(link)').sort((a, b) => b[1] - a[1]).map(([n, l]) => `| ${n} | ${l} |`)].join('\n');
T.METRO_TABLE = ['| Line | Fast travel stations | Scenery only | How it runs |', '|---|---|---|---|',
  ...METRO.map((l) => `| ${l.name} | ${l.st.filter((s) => s[3]).map((s) => (s[4] ? `*${s[0]}* (real: ${s[4]})` : s[0])).join(', ')} | ${l.st.filter((s) => !s[3]).map((s) => s[0]).join(', ') || 'none'} | ${[...new Set(l.segs.map((s) => (s.s === 'e' ? 'elevated' : 'underground')))].join(', then ')} |`)].join('\n');
T.METRO_NODES = String(facts.metro.nodes);
T.PILOT_MAIN_KM = String(facts.roads.pilotMainCentrelineKm); T.OUT_KM = String(facts.roads.outsideKm); T.PILOT_ALL_KM = String(facts.roads.pilotStreetKmAll);
T.WALK = f2(facts.tiers.A); T.SETS = f2(facts.tiers.S); T.STRIPS = f2(facts.tiers.H);
T.NSETS = String(BLOCKS.filter((b) => b.tier === 'S').length); T.NSTRIPS = String(BLOCKS.filter((b) => b.tier === 'H').length); T.FRAMES_TOTAL = Object.values(facts.districtFrames).reduce((a, b) => a + b, 0).toFixed(1);
T.NBLOCKS = String(BLOCKS.length); T.NWALK = String(BLOCKS.filter((b) => b.tier === 'A').length);
for (const d of DISTRICTS) {
  const rows = BLOCKS.filter((b) => b.d === d.id).map((b) => { const s = SCHED[b.sched];
    return `| ${b.id} | ${b.nk === 'insp' ? `*${b.name}*` : b.name} | ${tierName[b.tier]}, ${f2(km2(b))} | ${b.type} | ${b.purpose} | ${b.anchor} | ${b.tier === 'S' ? 'Closed until its mission' : `Dawn: ${s[0]}. Day: ${s[1]}. Evening: ${s[2]}. Late: ${s[3]}.`} | ${b.interiors} | ${b.uses} | ${blockAct(b)} |`; });
  T['BLOCKS_' + d.id] = ['| Block | Name | Tier, km2 | Building type | Purpose | Anchor | Day and night | Interiors | Used by | Act |', '|---|---|---|---|---|---|---|---|---|---|', ...rows].join('\n');
}
const veh = { auto: 'auto', scooter: 'scooter', car: 'car' };
T.MISSION_TABLE = ['| ID | Lead | Mission | Plays in (blocks) | Drives: start to end, vehicle, road km, minutes | Notes |', '|---|---|---|---|---|---|',
  ...facts.missions.map((m) => `| ${m.id} | ${m.lead} | ${m.title} | ${m.blocks.join(', ')} | ${m.legs.length ? m.legs.map((l) => `${l.what}: ${veh[l.v]}, ${l.km} km, ${l.min} min`).join('. ') : 'On foot or inside a set'} | ${m.note} |`)].join('\n');
const autoLegs = facts.missions.flatMap((m) => m.legs.filter((l) => l.v === 'auto').map((l) => ({ ...l, id: m.id })));
T.AUTO_LEGS = String(autoLegs.length); T.AUTO_MAX = String(Math.max(...autoLegs.map((l) => l.min))); T.AUTO_MAX_ID = autoLegs.sort((a, b) => b.min - a.min)[0].id;
T.AUTO_OVER_OLD = autoLegs.filter((l) => l.minOld > 5).map((l) => `${l.id} (${l.minOld})`).join(', ') || 'none';
const allLegs = facts.missions.flatMap((m) => m.legs.map((l) => ({ ...l, id: m.id })));
T.LEG_MAX_OTHER = allLegs.filter((l) => l.v !== 'auto').sort((a, b) => b.min - a.min).slice(0, 4).map((l) => `${l.id} ${l.what} (${l.v}, ${l.min} min)`).join('; ');
T.TRIPS_TABLE = ['| Trip | Before: km | Before: car | Before: auto | After: km | After: car | After: scooter | After: auto |', '|---|---|---|---|---|---|---|---|',
  ...facts.trips.map((t) => `| ${t.label} | ${t.old.car.km} | ${t.old.car.min} | ${t.old.auto.min} | ${t.new.car.km} | **${t.new.car.min}** | ${t.new.scooter.min} | ${t.new.auto.min} |`)].join('\n');
const trip = (a, b) => facts.trips.find((t) => t.a === a && t.b === b);
for (const [k, a, b] of [['E2E', 'isbt', 'hub'], ['E2E2', 'home', 'hub'], ['HOME_ITO', 'home', 'ito'], ['HOME_CP', 'home', 'cp_stand'], ['CP_T3', 'cp_stand', 't3']]) { const t = trip(a, b); T[k + '_OLD_CAR'] = String(t.old.car.min); T[k + '_NEW_CAR'] = String(t.new.car.min); T[k + '_OLD_AUTO'] = String(t.old.auto.min); T[k + '_NEW_AUTO'] = String(t.new.auto.min); T[k + '_NEW_KM'] = String(t.new.car.km); T[k + '_OLD_KM'] = String(t.old.car.km); }
T.M26_MIN = String(facts.missions.find((m) => m.id === 'M26').legs[0].min);
T.AVENUE_KM = String(Math.round(['Lodhi Road', 'Zakir Hussain Marg', 'Shahjahan Road', 'Max Mueller Marg', 'Subramania Bharti Marg', 'Prithviraj Road', 'Akbar Road', 'Safdarjung Road', 'Teen Murti Marg', 'South Avenue', 'Janpath'].reduce((a, n) => a + (facts.roads.outside[n] || 0), 0)));
T.M01_GALI = `${facts.m01.gali.km} km, ${facts.m01.gali.min} min`; T.M01_MAIN = `${facts.m01.main.km} km, ${facts.m01.main.min} min`;
T.NAMES_TABLE = ['| Invented name | Inspired by | Kind | Where |', '|---|---|---|---|', ...NAMES.map((n) => `| *${n[0]}* | ${n[1]} | ${n[2]} | ${n[3]} |`)].join('\n');
T.NNAMES = String(NAMES.length); T.NBEATS = String(facts.roads.beats);
T.ACT1_KM2 = BLOCKS.filter((b) => b.tier === 'A' && blockAct(b) === 1).reduce((a, b) => a + km2(b), 0).toFixed(1);
T.BUILD_ORDER = [1, 2, 3, 4, 5].map((a) => { const bs = BLOCKS.filter((b) => blockAct(b) === a); return `| Act ${a} | ${bs.filter((b) => b.tier === 'A').map((b) => b.id).join(', ') || 'none'} | ${bs.filter((b) => b.tier !== 'A').map((b) => b.id).join(', ') || 'none'} | ${f2(bs.filter((b) => b.tier === 'A').reduce((s, b) => s + km2(b), 0))} |`; }).join('\n');
T.BUILD_ORDER = '| Act | Walkable blocks first needed | Sets and strips first needed | New walkable km2 |\n|---|---|---|---|\n' + T.BUILD_ORDER;
const centreIds = new Set(['PD', 'ST', 'CP', 'IT', 'KG', 'JP']);
T.CENTRE_MISSIONS = String(MISSIONS.filter((m) => m.blocks.some((b) => centreIds.has(b.slice(0, 2)) || b === 'RL-01' || b === 'RL-02' || b === 'RL-H1')).length);
T.PILOT_MISSIONS = String(MISSIONS.filter((m) => m.blocks.every((b) => ['PD', 'ST', 'CP', 'IT'].includes(b.slice(0, 2)) || b === 'RL-01' || b === 'KG-S1')).length);
const typeCount = {}; for (const b of BLOCKS.filter((x) => x.tier === 'A')) { const k = /old_city/.test(b.type) ? 'old city' : /colonial/.test(b.type) ? 'colonial' : 'other'; typeCount[k] = (typeCount[k] || 0) + 1; }
T.OLDCITY_BLOCKS = String(typeCount['old city']); T.COLONIAL_BLOCKS = String(typeCount.colonial);

// ---- round 1: heights from real data, gaps, closures
const g = (p) => Math.round(groundAt(p));
T.DEM_SHIFT = String(Math.abs(frameDem.shiftM)); T.DEM_SPREAD = String(frameDem.spread80M); T.DEM_HALF = String(Math.round(frameDem.spread80M * 5) / 10);
const NZ = frameDem.noise; const nrow = (label, k) => `| ${label} | ${NZ[k].step25} | ${NZ[k].step100} | ${NZ[k].bump} |`;
T.NOISE_TABLE = ['| Ground | Height change in 25 m | Height change in 100 m | Bump height |', '|---|---|---|---|',
  nrow('**Before.** Built pilot, the raw 30 m model (what the earlier picture showed)', 'pilot_raw_today'), nrow('**Before.** Built pilot, as the bake uses it today (60 m smoothing)', 'pilot_bake_today'),
  nrow('**Before.** Old city only, as the bake uses it today', 'oldcity_bake_today'), nrow('**Before.** Rest of the pilot, as the bake uses it today', 'restpilot_bake_today'), nrow('**Before.** Outside the pilot (the earlier treatment)', 'outside_round1'),
  nrow('**After.** One ground model, built pilot', 'unified_pilot'), nrow('**After.** One ground model, old city only', 'oldcity_unified'), nrow('**After.** One ground model, outside the pilot', 'unified_outside')].join('\n');
for (const [k, key] of [['RAW', 'pilot_raw_today'], ['BAKE', 'pilot_bake_today'], ['OLD', 'outside_round1'], ['UIN', 'unified_pilot'], ['UOUT', 'unified_outside'], ['PDB', 'oldcity_bake_today'], ['RESTB', 'restpilot_bake_today']]) { T['N_' + k + '_25'] = String(NZ[key].step25); T['N_' + k + '_100'] = String(NZ[key].step100); T['N_' + k + '_B'] = String(NZ[key].bump); }
T.SEAM_MAX = String(frameDem.seamMaxStepM); T.SEAM_MEAN = String(frameDem.seamMeanStepM); T.MAXSTEP = String(frameDem.maxStep25M); T.OVER6 = String(frameDem.cellsOver6pct); T.OVER6_PCT = (frameDem.cellsOver6pct / frameDem.cells * 100).toFixed(1); T.GCELLS = String(frameDem.cells);
T.FAB_MED = String(frameDem.fabdemCheck.medianM); T.FAB_SPREAD = String(frameDem.fabdemCheck.spread80M); T.GMIN = String(Math.round(frameDem.min)); T.GMAX = String(Math.round(frameDem.max));
const srcName = { gnd: 'one ground model', est: 'estimate' };
T.HEIGHT_TABLE = ['| Place | Ground height, m | Source |', '|---|---|---|', ...HEIGHTS.map(([n, x, y, h, src]) => [n, src === 'est' ? h : g([x, y]), src]).sort((a, b) => a[1] - b[1]).map(([n, h, src]) => `| ${n} | ${h} | ${srcName[src]} |`)].join('\n');
const METRO_H = [['Blue Line viaduct at the Hanuman statue', -2.4, 3.42, 'rail at +12 m*'], ['Blue Line over the river', 2.7, 1.0, 'rail at +9 m (measured at the pilot edge) to +14 m* over the water'], ['Blue Line at Laxmi Nagar station', 3.75, 1.92, 'platform at +10 m*'],
  ['Airport Express under the Ridge', -3.0, 0.5, 'tunnel at about -25 m*'], ['Airport Express over Dhaula Kuan', -4.72, -1.75, 'rail at +16 to +20 m*, above the road loops'], ['Airport Express at Terminal 3', -7.43, -3.4, 'platform at -15 m*'],
  ['Yellow Line at AIIMS', -1.5, -3.95, 'platform at -18 m*'], ['Yellow Line at Hauz Khas', -1.55, -4.75, 'platform at -18 m*'], ['Yellow Line at Qutub Minar station', -2.35, -5.75, 'platform at +12 m*'],
  ['Yellow Line viaduct on MG Road', -4.5, -6.2, 'rail at +10 to +12 m*'], ['Violet Line at Nawab Market', -0.3, -1.35, 'platform at -18 m*'], ['Pink Line at Nalini Nagar', -2.56, -3.25, 'platform at -20 m*'], ['Rapid Metro loop', -6.75, -6.05, 'rail at +10 m*']];
T.STRUCT_TABLE = ['| Structure | Ground, m | Above or below ground |', '|---|---|---|', ...STRUCTS_OUT.map(([n, x, y, k, note]) => `| ${n} | ${g([x, y])} | ${note}* |`), ...METRO_H.map(([n, x, y, note]) => `| ${n} | ${g([x, y])} | ${note} |`)].join('\n');
T.GAPS_TABLE = ['| # | On the map | Real places | What it is in the game | How it is closed | A missed chance? |', '|---|---|---|---|---|---|', ...GAPS.map((x) => `| ${x[0]} | ${x[1]} | ${x[4]} | ${x[5]} | ${x[6]} | ${x[7]} |`)].join('\n');
T.CLOSURES_TABLE = ['| Road | How it ends |', '|---|---|', ...CLOSURES.map((x) => `| ${x[0]} | ${x[3]} |`)].join('\n');
T.NGAPS = String(GAPS.length); T.NCLOSE = String(CLOSURES.length);
function inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
for (const d of DISTRICTS) { const vals = []; const xs = d.poly.map((p) => p[0]), ys = d.poly.map((p) => p[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.09) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.09) if (inside([x, y], d.poly)) { const h = groundAt([x, y]); if (h != null) vals.push(h); }
  vals.sort((a, b) => a - b); T['HR_' + d.id] = `${Math.round(vals[Math.floor(vals.length * 0.03)])} to ${Math.round(vals[Math.floor(vals.length * 0.97)])} m, middle ${Math.round(vals[Math.floor(vals.length / 2)])} m`; }
T.RIDGE_KM = String(facts.trips.find((t) => t.a === 'statue' && t.b === 'ridge_s').new.car.km);
T.RIDGE_CAR = String(facts.trips.find((t) => t.a === 'statue' && t.b === 'ridge_s').new.car.min); T.RIDGE_AUTO = String(facts.trips.find((t) => t.a === 'statue' && t.b === 'ridge_s').new.auto.min);
T.M44_MIN = String(facts.missions.find((m) => m.id === 'M44').legs[0].min);
T.G_CREST = String(g([-3.85, 0.6])); T.G_RIDGE_N = String(g([-2.9, 2.75])); T.G_RIDGE_S = String(g([-4.3, -1.2])); T.G_MALCHA = String(g([-3.8, -0.2])); T.G_SPM = String(g([-4.25, -1.1])); T.G_STATUE = String(g([-2.4, 3.35]));
for (const [k, p2] of Object.entries({ JAMA: [0.3, 4.32], CHOWK: [-0.1, 4.82], REDFORT: [1.2, 4.6], ITO: [1.14, 1.7], CP: [-0.95, 2.05], PAHAR: [-1.6, 3.3], FLOOD: [2.3, 3.5], IG: [0, -0.12], NDLS: [-0.58, 3.3], YARD: [1.0, 5.25], ODS: [-0.18, 5.32], IDGAH: [-2.05, 4.9], AIIMS: [-1.48, -3.94], HK: [-2.43, -4.62], DK: [-4.72, -1.67], MAH: [-5.1, -3.5], AIRPORT: [-7.9, -3.6], CYBER: [-6.77, -6.44], BUND: [1.95, 3.1] })) T['G_' + k] = String(g(p2));
T.DROP_JAMA = String(g([0.3, 4.32]) - 201); T.RAISE = String(g([-2.75, 0.3]) - g([-1.9, 0.0])); T.RIDGE_CLIMB = String(g([-3.85, 0.6]) - g([-4.25, -1.1])); T.CREST_OVER_CP = String(g([-3.85, 0.6]) - g([-0.95, 2.05])); T.PAHAR_OVER_CP = String(g([-1.6, 3.3]) - g([-0.95, 2.05])); T.CP_OVER_ITO = String(g([-0.95, 2.05]) - g([1.14, 1.7])); T.PAHAR_OVER_NDLS = String(g([-1.6, 3.3]) - g([-0.58, 3.3])); T.ODS_OVER_YARD = String(g([-0.18, 5.32]) - g([1.0, 5.25]));
T.G_QUTUB = String(g([-2.35, -6.05])); T.G_LALKOT = String(g([-4.0, -5.2])); T.G_MG = String(g([-4.3, -6.45])); T.G_LAXMI = String(g([3.9, 1.5])); T.G_RAISINA = String(g([-2.75, 0.3])); T.G_VIJAY = String(g([-1.9, 0.0]));
// ---- P2-205: the times of the final road map (roads/drive_times.json, the numbers of FINAL_MAP.md section 6) in STAGE2_DISTRICTS.md and STAGE3_PLAY.md.
// New keys (F_...) only, so the other documents, which quote the design on purpose, do not change. tools/stage_times_check.mjs compares the two documents with section 6.
{ const DT = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/drive_times.json'), 'utf8'));
  const leg = (id, k) => DT.missionLegs.find((q) => q.mission === id && q.leg === k); const tripOf = (a, b) => DT.trips.find((t) => t.from === a && t.to === b); const loop = (n) => DT.loops.find((l) => l.name === n);
  const fob = DT.onFootAndByBoat || { footRoutes: [], boatLine: null }; const boat = fob.boatLine;
  T.F_MISSION_TABLE = ['| ID | Lead | Mission | Plays in (blocks) | On the final road map: each leg, vehicle, road km, minutes (the design in brackets) | Notes |', '|---|---|---|---|---|---|',
    ...MISSIONS.map((m) => { const parts = m.legs.map(([, , v, what], i) => { const f = leg(m.id, i + 1); return `${what}: ${veh[v]}, ${f.km} km, ${f.min} min (design ${f.designKm} km, ${f.designMin} min)`; });
      for (const f of fob.footRoutes.filter((q) => q.mission === m.id)) parts.push(`on foot, ${f.what}: ${f.km} km, ${f.min} min at a jog (${f.chaseMin} min at the chase pace)`);
      if (boat && boat.mission === m.id) parts.push(`by boat, ${boat.what}: ${boat.km} km, ${boat.min} min by the fisherman's boat (${boat.policeBoatMin} min by the police boat; design ${boat.designKm} km)`);
      return `| ${m.id} | ${m.lead} | ${m.title} | ${m.blocks.join(', ')} | ${parts.length ? parts.join('. ') : 'On foot or inside a set'} | ${m.note} |`; })].join('\n');
  const fact = (a, b) => facts.trips.find((t) => t.a === a && t.b === b);
  T.F_TRIPS_TABLE = ['| Trip | Signed: km | Signed: car | Signed: auto | Design: km | Design: car | Design: auto | **Final: km** | **Final: car** | **Final: scooter** | **Final: auto** |', '|---|---|---|---|---|---|---|---|---|---|---|',
    ...DT.trips.map((t) => { const o = fact(t.from, t.to); return `| ${t.label} | ${o.old.car.km} | ${o.old.car.min} | ${o.old.auto.min} | ${o.new.car.km} | ${o.new.car.min} | ${o.new.auto.min} | ${t.car.km} | **${t.car.min}** | ${t.scooter.min} | ${t.auto.min} |`; })].join('\n');
  const tg = DT.targets, e2e = tg.endToEndByCar.kashmereGateToCyberCity, e2e2 = tg.endToEndByCar.laxmiNagarToCyberCity, back = DT.tripsTheWayBack[0].car;
  T.F_E2E_CAR = String(e2e.min); T.F_E2E_KM = String(e2e.km); T.F_E2E2_CAR = String(e2e2.min); T.F_E2E_BACK = String(back.min);
  T.F_E2E_MET = tg.endToEndByCar.met ? 'Target met.' : `Over the target by ${Math.round((e2e.min - 15) * 10) / 10} min one way; the way back is ${back.min} min. Not a missing road: FINAL_MAP.md sections 6 and 9 (question 4) say why, and the grey test drives it.`;
  T.F_E2E_CELL = tg.endToEndByCar.met ? 'Yes' : `No, by ${Math.round((e2e.min - 15) * 10) / 10} min one way (the way back is ${back.min})`;
  const al = tg.autoMissionLegs; T.F_AUTO_LEGS = String(al.legs); T.F_AUTO_MAX = String(al.longest.min); T.F_AUTO_MAX_ID = `${al.longest.mission} leg ${al.longest.leg}`;
  T.F_AUTO_SUMMARY = al.met ? `**No auto mission leg is over 5 minutes.** There are ${al.legs} auto legs. The longest is ${al.longest.min} minutes (${al.longest.mission}). Target met.` : `**${al.over.length} of ${al.legs} auto mission legs are over 5 minutes on the final road map: ${al.over.join(', ')}.** The longest is ${al.longest.min} minutes (${al.longest.mission}). Neither is a road defect: FINAL_MAP.md section 6 gives each its cause, and section 9 (questions 2 and 3) its owner choice.`;
  T.F_AUTO_CELL = al.met ? 'Yes' : `No: ${al.over.join(', ')}`;
  const ito = tripOf('home', 'ito'), cp = tripOf('home', 'cp_stand'); T.F_HOME_ITO_AUTO = String(ito.auto.min); T.F_HOME_CP_AUTO = String(cp.auto.min);
  T.F_BITTU_CELL = ito.auto.min < 5 ? 'Yes to his first stand and by Metro. No for the empty drive to CP' : 'No: the ITO stand is over 5 minutes too';
  const cpito = tripOf('cp_stand', 'ito'), cprf = tripOf('cp_stand', 'redfort'); T.F_CPITO_KM = String(cpito.car.km); T.F_CPITO_AUTO = String(cpito.auto.min); T.F_CP_REDFORT_AUTO = String(cprf ? cprf.auto.min : '');
  T.F_M26_MIN = String(leg('M26', 1).min); T.F_M44_MIN = String(leg('M44', 1).min); T.F_M44_MIN2 = String(leg('M44', 2).min);
  const ridge = tripOf('statue', 'ridge_s'); T.F_RIDGE_KM = String(ridge.car.km); T.F_RIDGE_CAR = String(ridge.car.min); T.F_RIDGE_AUTO = String(ridge.auto.min);
  const g = DT.m01.gali, mr = DT.m01.mainRoad; T.F_M01_SHORTCUT = g.km === mr.km && g.min === mr.min ? `On the final road map the auto's fastest way from the hail to the station is ${g.km} km, ${g.min} min, the same held to the main roads: an auto does 18 km/h in a lane, so the gali, about 1 km shorter, is not faster (FINAL_MAP.md section 6). The gali stays the way on foot and by scooter, and the grey test drives both (M01)` : `${g.km} km, ${g.min} min by auto against ${mr.km} km, ${mr.min} min held to the main roads (M01)`;
  const LOOPROWS = [['CP Inner Circle', '0.8 km a lap, measured', 'Laps, the M55 scooter chase', ['CP Inner Circle, one lap']], ['CP Outer Circle with 8 radials', '2.0 km a lap, measured', 'The M02 chase. Eight ways out', ['CP Outer Circle, one lap']],
    ['India Gate hexagon', 'about 2.1 km', 'Night laps. Six ways out', ['India Gate hexagon, one lap']], ['Station over and under', 'about 3.5 km', 'The flyover over the tracks, back through the Minto Bridge underpass', ['Station over and under']],
    ['ITO figure of eight', 'about 5 km', 'Two flyovers, the bridge approach and the tunnel', ['ITO figure of eight']], ['Old city wall', 'about 7.4 km', 'Round the walled city. Four gates', ['Old city wall']],
    ['River loop, north', 'about 10 km', 'Vikas Marg bridge, Pushta Road, the Loha Pul, the Ring Road', ['River loop, north']], ['Airport loop', 'about 8 km', 'Dhaula Kuan, NH-48, the airport road and back', ['Airport loop']],
    ['The spine', 'about 23 km', 'Ring Road, Barapullah, the south arc, Sardar Patel Marg, the Central Vista', ['The spine']], ['The far loop', '19 or 24 km', 'Dhaula Kuan, (the airport), Cyber City, MG Road, Qutub, Hauz Khas, AIIMS', [['The far loop', 'without the airport'], ['The far loop with the airport', 'with the airport']]],
    ['**The Ridge run**', `${T.RIDGE_KM} km one way, about 11 km as a loop with Sardar Patel Marg, the Crescent and Panchkuian Road`, 'The dark road. No post, no signal. Three ends to barricade. A night time trial', [['The Ridge run, one way', 'one way'], ['The Ridge run as a loop', 'as a loop']]]];
  T.F_LOOP_TABLE = ['| Loop | Length in the design | On the final road map, by car | What it is for |', '|---|---|---|---|', ...LOOPROWS.map(([n, len, what, names]) => `| ${n} | ${len} | ${names.map((q) => { const [dn, lab] = Array.isArray(q) ? q : [q, '']; const l = loop(dn); return l ? `${lab ? lab + ': ' : ''}${l.km} km, ${l.min} min` : 'not measured'; }).join('; ')} | ${what} |`)].join('\n');
}
let missing = new Set();
for (const f of fs.readdirSync(path.join(here, 'templates'))) {
  let s = fs.readFileSync(path.join(here, 'templates', f), 'utf8');
  s = s.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => { if (T[k] == null) { missing.add(k); return m; } return T[k]; });
  if (/\u2014|\u2013/.test(s)) console.log('DASH in', f);
  fs.writeFileSync(path.join(mapDir, f), s);
  console.log('wrote', f, s.length);
}
if (missing.size) console.log('MISSING', [...missing]);
fs.writeFileSync(path.join(mapDir, 'base/doc_values.json'), JSON.stringify(Object.fromEntries(Object.entries(T).filter(([k, v]) => v.length < 60)), null, 1));
