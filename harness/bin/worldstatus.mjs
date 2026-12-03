#!/usr/bin/env node
// The world status sheet (P2-956): writes harness/reports/world/status.json and status.md (one row per block of the
// block sheet against the 12 common level lines of the flow audit 2026-12-03 C.2, the family and the refinement list)
// and prints the four step-end numbers of C.8 in one line. Built from data only (worldstatus_lib.mjs header); rerun
// after a bake, a dressing pass, a traffic or people zone change, an asset lock or a district check. The dashboard's
// World page (/world) reads the file.
//   node harness/bin/worldstatus.mjs [--json] [--out <dir>] [--root <repo>]
const USAGE = `usage: node harness/bin/worldstatus.mjs [--json] [--out <dir>] [--root <repo>]
  writes <out>/status.json and status.md (default harness/reports/world/) and prints the block count and the four
  step-end numbers: assets locked on look-dev, code kinds inside 30 m of the fixed views, tiles with buildings,
  districts at common level
  --json  print the whole sheet as JSON instead of the summary
  --root  read the inputs from another checkout (default this one)`;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStatus, loadInputs, statusMarkdown } from './worldstatus_lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function main(argv) {
  const args = { json: false, out: null, root: ROOT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--root') args.root = path.resolve(argv[++i]);
    else if (a === '--help' || a === '-h') { console.log(USAGE); return 0; }
    else { console.error(`unknown argument ${a}\n${USAGE}`); return 2; }
  }
  const t0 = Date.now();
  const inp = await loadInputs(args.root);
  if (!inp.blocks.length) { console.error('no blocks: harness/design/map/block_sheet.json missing or empty'); return 1; }
  const s = buildStatus(inp);
  const generated = new Date().toISOString();
  const out = args.out ? path.resolve(args.out) : path.join(args.root, 'harness', 'reports', 'world');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'status.json'), `${JSON.stringify({ _doc: 'World status sheet (P2-956): node harness/bin/worldstatus.mjs, read by the dashboard World page. Do not edit: rerun.', generated, ...s })}\n`);
  fs.writeFileSync(path.join(out, 'status.md'), statusMarkdown(s, generated));
  if (args.json) { console.log(JSON.stringify(s, null, 1)); return 0; }
  const d = s.detail;
  console.log(`world status: ${s.blocks.length} blocks in ${s.districts.length} districts; ${d.blocksBuilt} with buildings, ${d.blocksBare} bare; tiles by set ${Object.entries(d.tilesBySet).map(([k, v]) => `${k} ${v}`).join(', ')} (${d.tilesOffFrame} off the frame set)`);
  console.log(`lines met (yes or n/a) of ${s.blocks.length} blocks: ${s.lines.map((l) => `${l.n} ${l.short.toLowerCase()} ${d.linesMet[l.n]}`).join(', ')}`);
  console.log(`library ${d.libraryKinds} kinds by maker: ${Object.entries(d.byMaker).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ')}; approved before look-dev ${d.approvedBeforeLookdev}; ${d.eyeViews} fixed eye views`);
  console.log(`wrote ${path.relative(args.root, path.join(out, 'status.json'))} and status.md in ${Date.now() - t0} ms`);
  console.log(s.numbersLine);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
