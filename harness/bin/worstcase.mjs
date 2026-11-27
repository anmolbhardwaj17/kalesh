#!/usr/bin/env node
// P2-508: the worst-case frame measurement (scaling review 2026-11-27, change 1). Logic in worstcase_lib.mjs (tested).
//   node harness/bin/worstcase.mjs route    writes harness/data/fixtures/stream_routes_pd01.json: the stream drives of
//                                           stream_200_pd01 and stream_140_pd01, cut from stream_routes.json's `across`
//                                           so they run through PD-01 (rerun after gen_stream_routes.mjs)
//   node harness/bin/worstcase.mjs report [--from <verify report>]  the table of measured numbers (worst_case_frame,
//                                           stream_200_pd01, stream_140_pd01) against the review's projection, written to
//                                           harness/reports/perf/worst_case/<stamp>.md and .json and printed. Default
//                                           source: harness/reports/latest.json. A loaded window prints "not judged".
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cliArgs, readJSON, writeJSON } from './lib.mjs';
import { compareRows, pd01Routes, renderReport, streamLine, worstWindow } from './worstcase_lib.mjs';

const USAGE = `node harness/bin/worstcase.mjs route | report [--from <verify report json>]
  route   writes harness/data/fixtures/stream_routes_pd01.json (the PD-01 drives cut from stream_routes.json)
  report  the measured against projected table from a verify report (default harness/reports/latest.json)`;

const args = cliArgs(process.argv.slice(2).filter((a, i) => !(i === 0 && !a.startsWith('-'))), ['from', 'help'], USAGE);
const cmd = process.argv[2];

if (cmd === 'route') {
  const src = path.join(ROOT, 'harness/data/fixtures/stream_routes.json');
  const fixture = readJSON(src);
  const r = pd01Routes(fixture);
  const out = { _doc: 'P2-508: the streaming drives through the golden street PD-01 (stream_200_pd01, stream_140_pd01), cut from stream_routes.json routes.across by harness/bin/worstcase.mjs route. pd01_200: a 60 s drive at 200 km/h that enters PD-01 at enterS; pd01_140: from 150 m before PD-01 to the end of the drive. Rerun after tools/fixtures/gen_stream_routes.mjs.', ...r };
  writeJSON(path.join(ROOT, 'harness/data/fixtures/stream_routes_pd01.json'), out);
  console.log(`stream_routes_pd01.json: bake ${r.bakeHash}, PD-01 at ${r.pd01EntryM} m; pd01_200 ${r.routes.pd01_200.lengthM} m from ${r.routes.pd01_200.fromM} m (PD-01 at ${r.routes.pd01_200.enterS} s); pd01_140 ${r.routes.pd01_140.lengthM} m from ${r.routes.pd01_140.fromM} m (PD-01 at ${r.routes.pd01_140.enterS} s)`);
} else if (cmd === 'report') {
  const from = path.resolve(ROOT, args.from || 'harness/reports/latest.json');
  if (!fs.existsSync(from)) { console.log(`no verify report at ${from}`); process.exit(2); }
  const rep = readJSON(from);
  const sc = rep.scenarios || {};
  const wc = sc.worst_case_frame || null;
  const rows = compareRows(wc);
  const w = worstWindow(wc?.summary);
  const streams = ['stream_200_pd01', 'stream_140_pd01'].map((n) => streamLine(n, sc[n] || null));
  const meta = { date: new Date().toISOString().slice(0, 16).replace('T', ' '), commit: rep.commit, source: path.relative(ROOT, from), load: w ? `${w.load} (worst window ${w.view}; loads ${JSON.stringify(wc.summary.loads || [])})` : null, limit: wc?.summary?.perfWindow?.limit ?? null, note: wc?.summary?.judged ? 'Quiet window: judged.' : 'Not a quiet window: every number is printed, none is judged until the daily quiet session reruns it (perfwindow.mjs --session worst_case_frame,stream_200_pd01,stream_140_pd01).' };
  const md = renderReport({ rows, split: w?.split || null, bySystem: w?.bySystem || null, processNodes: w?.processNodes || null, streams, meta });
  const dir = path.join(ROOT, 'harness/reports/perf/worst_case');
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
  fs.writeFileSync(`${base}.md`, md);
  writeJSON(`${base}.json`, { meta, rows, worst: w, streams });
  console.log(md);
  console.log(`written ${path.relative(ROOT, base)}.md and .json`);
} else {
  console.log(USAGE);
  process.exit(cmd ? 2 : 0);
}
