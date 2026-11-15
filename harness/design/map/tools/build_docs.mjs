// Fills the stage documents from templates and the design data, so tables and maps never disagree.
// Run after make_stage3.mjs: node harness/design/map/tools/build_docs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir, here } from './svg.mjs';
import { DISTRICTS, METRO, TIER } from './design_geo.mjs';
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
