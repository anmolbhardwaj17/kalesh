#!/usr/bin/env node
// The camera jobs of the props test street (P2-155): every prop of game/data/props_street.json framed the way the
// reality sweep frames an object in the city (tools/reality/jobs.mjs views: front, three quarter, close at 1 to 3 m,
// and 2, 15 and 60 m at eye height), written to harness/data/props_street_jobs.json for the scenarios
// props_street_shots (day) and props_street_shots_night (harness/verify/scripts/props_street.js). The shots are named
// <id>__<view>[_night].png like the sweep's, so node harness/bin/reality.mjs sheet <id> puts them beside the photos.
//   node tools/assets/props_jobs.mjs [--check]   (--check: exit 1 when the jobs file is out of date)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { views, yawFacing, DAY_VIEWS, NIGHT_VIEWS } from '../reality/jobs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LAYOUT = path.join(ROOT, 'game', 'data', 'props_street.json');
export const JOBS = path.join(ROOT, 'harness', 'data', 'props_street_jobs.json');

/** The jobs of a layout (pure). Tall kinds look at their foot and the lower shaft in the close view (what a walker
 * sees at 1.5 to 3 m), the rest at their middle; an item's `closeLook` looks up at what it holds overhead instead,
 * its `close` sets the close view's distance from its middle. */
export function buildJobs(layout) {
  const top = layout.walk.top;
  const jobs = layout.items.map((it) => {
    const [w, h] = it.size;
    const facing = yawFacing((it.yaw * Math.PI) / 180);
    const o = { at: [it.at[0], top, it.at[1]], facing, size: [w, h], look: Math.min(h * 0.5, 1.6) };
    if (h > 2.4) Object.assign(o, { closeLook: 0.9, closeEye: 1.6 });
    if (typeof it.closeLook === 'number') Object.assign(o, { closeLook: it.closeLook, closeEye: 1.6 });
    // a wide item (the fence ring round its bed) names its close distance from its middle
    if (typeof it.close === 'number') o.close = it.close;
    const v = views(o);
    return { id: it.id, at: o.at, views: v.views };
  });
  return {
    _doc: 'Camera jobs of the props test street (P2-155), written by node tools/assets/props_jobs.mjs from game/data/props_street.json; do not edit by hand. Views as the reality sweep (tools/reality/jobs.mjs).',
    scene: 'props', dayViews: DAY_VIEWS, nightViews: NIGHT_VIEWS, jobs,
  };
}

export function main(argv) {
  const layout = JSON.parse(fs.readFileSync(LAYOUT, 'utf8'));
  const next = `${JSON.stringify(buildJobs(layout), null, 1)}\n`;
  if (argv.includes('--check')) {
    const now = fs.existsSync(JOBS) ? fs.readFileSync(JOBS, 'utf8') : '';
    if (now !== next) { console.log(`${path.relative(ROOT, JOBS)} is out of date: run node tools/assets/props_jobs.mjs`); return 1; }
    console.log('props street jobs up to date');
    return 0;
  }
  if (argv.some((a) => a !== '--check')) { console.log('usage: node tools/assets/props_jobs.mjs [--check]'); return 2; }
  fs.writeFileSync(JOBS, next);
  console.log(`${path.relative(ROOT, JOBS)}: ${layout.items.length} props`);
  return 0;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv.slice(2)));
}
