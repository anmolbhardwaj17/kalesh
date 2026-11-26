#!/usr/bin/env node
// The golden street placement report (P2-160): the zone placement report of PD-01 (P2-365, tools/plots/zone_report.mjs
// holds the logic; the zone's rings, places and rows are harness/data/zone_views.json "PD-01"). Kept so every scenario,
// brief and test that names it still works.
// usage: node tools/plots/golden_report.mjs [--json]   writes harness/reports/golden/PD-01_placement.json; exit 1 when a
// check fails, 2 on a wrong flag.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeRow, placementState, report as zoneReport, run, SLACK } from './zone_report.mjs';
import { loadZone } from './zone_views.mjs';

export { judgeRow, placementState, SLACK };
export const USAGE = 'usage: node tools/plots/golden_report.mjs [--json]   the placement report of PD-01 (tools/plots/zone_report.mjs --zone PD-01)';

/** The PD-01 record of zone_views.json, with its id. */
export function goldenZone() {
  const z = loadZone('PD-01');
  if (!z.ok) throw new Error(z.reason);
  return { id: z.id, ...z.zone };
}

/** The report of PD-01 (zone_report.mjs report with the PD-01 zone). */
export function report(inp) {
  return zoneReport({ zone: goldenZone(), ...inp });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
  const bad = args.filter((a) => a !== '--json');
  if (bad.length) { console.log(`unknown ${bad.join(' ')}\n${USAGE}`); process.exit(2); }
  process.exit(run('PD-01', { json: args.includes('--json') }));
}
