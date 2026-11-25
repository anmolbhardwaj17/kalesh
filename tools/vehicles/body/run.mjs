// `node tools/vehicles/build.mjs --body <id>` (P2-335): runs the intake (intake.mjs), prints the report, writes the
// body file's needs and pack name (game/data/vehicles/platform/bodies/<body>.json; its other keys are kept), the credit
// line body_<body> in game/data/credits.json and the report harness/reports/cars/import/<id>_report.json, and prints
// the pack's sha256 (two runs give the same hash).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildBody, REPORT_DIR } from './intake.mjs';
import { pretty, setTopKey } from './pretty.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const BODIES = path.join(ROOT, 'game/data/vehicles/platform/bodies');
const CREDITS = path.join(ROOT, 'game/data/credits.json');

export async function runBody(id, opts = {}) {
  let r;
  try {
    r = await buildBody(id, opts);
  } catch (e) {
    console.error(`body ${id}: FAILED ${e.message}`);
    if (process.env.VDEBUG) console.error(e.stack);
    return 1;
  }
  if (opts.view) {
    console.log(`body ${id}: preview ${r.view.join(' ')}`);
    console.log(`  legend ${r.legend.join('  ')}`);
    console.log(`  raw ${r.rawTriangles} triangles, unmatched ${r.unmatched}${r.unmatchedLabels ? ' ' + JSON.stringify(r.unmatchedLabels) : ''}, cut ${r.cutTriangles}`);
    return 0;
  }
  const data = r.data;
  delete r.data;
  // the body file: needs and pack (the hand-made keys of an existing file stay)
  const bf = path.join(BODIES, `${data.id}.json`);
  const body = fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : {
    _doc: `Body ${data.id} (P2-335): an imported model through the body intake (node tools/vehicles/build.mjs --body ${id}; parts map tools/vehicles/bodies/${id}.parts.json). The needs are measured from the file by the tool, which rewrites them.`,
    id: data.id, name: data.id, draw: 'import',
  };
  body.pack = data.id;
  body.pack_source = { kind: 'import', map: id, file: `public/assets/vehicles/packs/${data.id}.glb`, licence: data.source.licence, credit: data.source.credit };
  const doc = `The chassis fit's numbers, measured from the imported file by node tools/vehicles/build.mjs --body ${id} (P2-335), which rewrites this block: wheelbase and tracks from the file's wheel centres, sill_clearance_m the lowest point of the file's body between the axles inboard of the wheels, box_m the body without mirrors (width, top less the clearance, length), arch_radius_m the smallest circle fitted round the file's arches, arch_centre_up_m their median lift over the wheel centre, the tyre from the file's own wheel, drag area 0.45 times the frontal area drawn from the front. Mass and its centre from the parts map or the kind table.${fs.existsSync(bf) && body.sheet ? ' The dimension sheet with its sources is the sheet block; the code body\'s traced needs are in git history.' : ''}`;
  body.needs = { _doc: doc, ...data.needs };
  // an existing file keeps its own layout: only these three keys are rewritten
  let text = fs.existsSync(bf) ? fs.readFileSync(bf, 'utf8') : pretty(body) + '\n';
  for (const k of ['needs', 'pack', 'pack_source']) text = setTopKey(text, k, body[k]);
  JSON.parse(text);
  fs.writeFileSync(bf, text);
  // the credit line
  const cr = JSON.parse(fs.readFileSync(CREDITS, 'utf8'));
  const cid = `body_${data.id}`;
  cr.lines = cr.lines.filter((l) => l.id !== cid);
  cr.lines.push({ id: cid, text: `${data.source.credit}; in game as the body ${data.id}`, licence: data.source.licence, source: data.source.url, since: 'P2-335' });
  fs.writeFileSync(CREDITS, JSON.stringify(cr, null, 2) + '\n');
  const file = path.join(ROOT, r.file);
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  r.sha256 = sha;
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, `${id}_report.json`), JSON.stringify(r, null, 1));
  console.log(`body ${id}: raw ${r.rawTriangles} -> welded ${r.welded} -> pre ${r.preSimplified} -> visible ${r.visible}; ${r.parts} parts; levels ${r.levels.map((l) => `${l.tris} (${l.flangeTris} flange)`).join(' / ')}; far ${r.far}; unmatched ${r.unmatched}; cut ${r.cutTriangles}; ${Math.round(r.bytes / 1024)} KB; ${r.seconds} s`);
  console.log(`  needs ${JSON.stringify(data.needs)}`);
  console.log(`  measured ${JSON.stringify(r.needs)}`);
  console.log(`  pack ${r.file} sha256 ${sha}`);
  return 0;
}
