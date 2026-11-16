#!/usr/bin/env node
// Travel budget of a mission (P2-131; final map 2026-11-16, FINAL_MAP.md section 6, STAGE3_PLAY.md section 2, map audit M3).
// Every leg of a mission is timed on the lane graph and must sit inside the budget:
//   a normal leg is 3 minutes or less at the lead's average speed (a leg over that is a long leg and needs written dialogue),
//   an auto leg is never over 5, any other leg never over 6, and each act may have one journey of up to 10 minutes.
// The legs and their times are in harness/design/map/roads/drive_times.json (missionLegs), made by tools/roads_times.mjs and
// re-timed by the scripted driver of the grey test (P2-194, P2-195). A mission whose legs are not in that file fails.
//   node harness/bin/travel_budget.mjs M01 [M02 ...]     check missions (exit 1 on a problem)
//   node harness/bin/travel_budget.mjs --all             check every mission of the file
//   node harness/bin/travel_budget.mjs --times <file> --templates <file> ...   other data (tests, fixtures)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTemplates } from './accept_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

export const DEFAULT_BUDGET = { normalLegMin: 3, autoMaxMin: 5, otherMaxMin: 6, journeyMaxMin: 10, journeysPerAct: 1, journeys: { M12: 2, M35: 3, M50: 4 } };

/** The budget of the templates file, defaults filled. */
export function budgetOf(tpl) { return { ...DEFAULT_BUDGET, ...(tpl?.travel_budget || {}) }; }

/** The longest minutes a leg of this vehicle may take outside a journey. */
export const capFor = (vehicle, b) => (vehicle === 'auto' ? b.autoMaxMin : b.otherMaxMin);

/** The timed legs of a mission in a drive_times object: missionLegs rows, plus its foot and boat routes (timed elsewhere). */
export function legsOf(missionId, times) {
  const legs = (times?.missionLegs || []).filter((l) => l.mission === missionId);
  const other = [...(times?.onFootAndByBoat?.footRoutes || []), ...(times?.onFootAndByBoat?.boatLine ? [times.onFootAndByBoat.boatLine] : [])]
    .filter((r) => r && r.mission === missionId);
  return { legs, other };
}

/**
 * Checks one mission. `declared` is an optional list of legs the mission says it has ([{ leg, vehicle?, min? }]); when given,
 * every declared leg must be in drive_times.json (a declared min or vehicle overrides nothing: the file's number is judged).
 * Returns { ok, problems, long, legs }: problems are strings; long lists legs over the normal 3 minutes (they need dialogue).
 */
export function checkMission(missionId, times, { declared = null, budget = DEFAULT_BUDGET } = {}) {
  const problems = [];
  const { legs, other } = legsOf(missionId, times);
  if (!legs.length && !other.length) problems.push(`${missionId}: no legs timed in drive_times.json`);
  if (declared) {
    for (const d of declared) {
      const row = legs.find((l) => l.leg === d.leg);
      if (!row) problems.push(`${missionId} leg ${d.leg}: not in drive_times.json`);
    }
  }
  const journey = budget.journeys && budget.journeys[missionId];
  const long = [];
  for (const l of legs) {
    const cap = capFor(l.vehicle, budget);
    const min = Number(l.min);
    if (!Number.isFinite(min)) { problems.push(`${missionId} leg ${l.leg}: no time in drive_times.json`); continue; }
    if (journey && min <= budget.journeyMaxMin) { if (min > budget.normalLegMin) long.push({ leg: l.leg, vehicle: l.vehicle, min, journey: true }); continue; }
    const limit = journey ? budget.journeyMaxMin : cap;
    if (min > limit) { problems.push(`${missionId} leg ${l.leg} (${l.vehicle}): ${min} min is over the ${limit} min ${journey ? 'journey' : l.vehicle === 'auto' ? 'auto' : 'leg'} limit`); continue; }
    if (min > budget.normalLegMin) long.push({ leg: l.leg, vehicle: l.vehicle, min, journey: false });
  }
  return { ok: problems.length === 0, problems, long, legs: legs.length + other.length };
}

/** Journeys per act of a set of missions: [{ act, missions }] for acts over the journeysPerAct limit. */
export function journeyOverflow(missionIds, budget = DEFAULT_BUDGET) {
  const byAct = {};
  for (const m of missionIds) { const act = budget.journeys?.[m]; if (act) (byAct[act] ||= []).push(m); }
  return Object.entries(byAct).filter(([, ms]) => ms.length > budget.journeysPerAct).map(([act, missions]) => ({ act: Number(act), missions }));
}

/** The mission id a backlog task builds (its title starts with Mxx), or null. */
export const missionOfTask = (t) => (/^(M\d{2})\b/.exec(String(t?.title || '')) || [])[1] || null;

/** Mission tasks of a backlog that fail the budget: [{ id, mission, problems }]. */
export function checkTasks(backlog, times, budget = DEFAULT_BUDGET) {
  const out = [];
  for (const t of backlog.tasks || []) {
    const m = missionOfTask(t);
    if (!m || ['done', 'skipped'].includes(t.status)) continue;
    const r = checkMission(m, times, { budget });
    if (!r.ok) out.push({ id: t.id, mission: m, problems: r.problems });
  }
  return out;
}

export function loadTimes(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }

function main(argv) {
  const tpl = loadTemplates(arg(argv, '--templates') ? path.resolve(arg(argv, '--templates')) : undefined);
  const budget = budgetOf(tpl);
  const timesFile = arg(argv, '--times') ? path.resolve(arg(argv, '--times')) : path.join(ROOT, tpl?.travel_budget?.driveTimes || 'harness/design/map/roads/drive_times.json');
  const times = loadTimes(timesFile);
  const skip = new Set(['--times', '--templates']);
  const ids = argv.filter((a, i) => /^M\d{2}$/.test(a) && !skip.has(argv[i - 1]));
  const all = argv.includes('--all');
  const missions = all ? [...new Set((times.missionLegs || []).map((l) => l.mission))].sort() : ids;
  if (!missions.length) { console.log('usage: node harness/bin/travel_budget.mjs M01 [M02 ...] | --all [--times <file>] [--templates <file>]'); return 2; }
  let bad = 0;
  for (const m of missions) {
    const r = checkMission(m, times, { budget });
    if (!r.ok) bad++;
    console.log(`${m}: ${r.ok ? 'ok' : 'FAIL'}, ${r.legs} legs${r.long.length ? `, long legs (need dialogue): ${r.long.map((l) => `${l.leg} ${l.min} min${l.journey ? ' journey' : ''}`).join(', ')}` : ''}`);
    for (const p of r.problems) console.log(`  ${p}`);
  }
  const over = journeyOverflow(missions, budget);
  for (const o of over) { bad++; console.log(`act ${o.act}: ${o.missions.length} journeys (${o.missions.join(', ')}), only ${budget.journeysPerAct} allowed`); }
  console.log(`${missions.length} missions, ${bad} with problems`);
  return bad ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exit(main(process.argv.slice(2))); } catch (e) { console.log(`travel_budget.mjs: ${e.message}`); process.exit(1); }
}
