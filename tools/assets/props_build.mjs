#!/usr/bin/env node
// The code kinds of the prop library through the intake (P2-155): builds every kind script of game/world/props/kinds/
// that has a build(lod) into a binary glTF (tools/assets/props_export.gd, headless Godot in the game project), then
// runs the asset intake (tools/assets/intake.mjs) on each, which writes game/assets/library/<kind>/ and the report
// harness/reports/intake/<kind>.json. The models are made by our own code, so the licence is the project's.
const USAGE = `usage: node tools/assets/props_build.mjs [--ids a,b] [--dry] [--keep]
  --ids   only these kinds (default: every code kind of game/world/props/prop_kinds.gd IDS)
  --dry   export and judge, but copy nothing into the library (intake --dry)
  --keep  keep the exported models in harness/reports/props_export/
  exit 0 every kind passed, 1 a kind was refused or the export failed, 2 usage`;
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import { resolveGodot } from '../../harness/bin/godot.mjs';
import { main as intake } from './intake.mjs';
import { writeFaces } from './prop_faces.mjs';
import { ensureImageSets } from './polyhaven_plants.mjs';
import { writeImportSettings, cleanKindDir } from './library_import.mjs';

export { importSettings, writeImportSettings } from './library_import.mjs';

const HERE = fs.realpathSync.native(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'harness', 'reports', 'props_export');
export const LICENCE = 'own code (project)';
/** Kinds whose code carries images of a CC0 library (the leaf and bark of the median shrub). */
export const LICENCES = { veg_median_shrub: 'own code (project); leaf and bark images CC0-1.0 (Poly Haven shrub_02 and pachira_aquatica_01)' };

/** The lines "EXPORT <id> <file> <tris>" of the exporter as [{id, file, tris}]. Pure. */
export function parseExport(text) {
  const out = [];
  for (const l of String(text).split('\n')) {
    const m = /^EXPORT (\S+) (\S+) (\[[\d,]*\])\s*$/.exec(l.trim());
    if (m) out.push({ id: m[1], file: m[2], tris: JSON.parse(m[3]) });
  }
  return out;
}

/** The intake source of a kind from its class: parametric kinds are code_parametric, the rest code_model. */
export function sourceFor(kind) {
  return kind?.class === 'parametric' ? 'code_parametric' : 'code_model';
}

export async function main(argv) {
  const args = parseArgs(argv, { booleans: ['dry', 'keep'] });
  const chk = checkCliArgs(args, ['ids', 'dry', 'keep'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  const ids = typeof args.ids === 'string' ? args.ids : '';
  const g = await resolveGodot({ allowDownload: true });
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const faces = path.join(OUT, 'faces');
  await ensureImageSets();
  await writeFaces(faces);
  const r = spawnSync(g.path, ['--headless', '--path', path.join(ROOT, 'game'), '-s', path.join(HERE, 'props_export.gd'), '--', OUT, ids, faces], { encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout || ''}${r.stderr || ''}`;
  const fail = /EXPORT_FAIL (.*)/.exec(text);
  const bad = text.split('\n').filter((l) => /SCRIPT ERROR|^ERROR: (?!.*(leaked|Pages in use))/.test(l));
  if (fail || !/EXPORT_DONE/.test(text) || bad.length) {
    console.log(`export failed: ${fail ? fail[1] : bad.join('\n') || 'no EXPORT_DONE line'}`);
    return 1;
  }
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8'));
  const rows = parseExport(text);
  let refused = 0;
  for (const row of rows) {
    const kind = lib.kinds.find((k) => k.id === row.id);
    console.log(`\n== ${row.id}: levels ${row.tris.join(' / ')} triangles`);
    const code = await intake([row.file, '--kind', row.id, '--licence', LICENCES[row.id] || LICENCE, '--source', sourceFor(kind), ...(args.dry ? ['--dry'] : [])]);
    if (code !== 0) refused++;
    else if (!args.dry) {
      cleanKindDir(path.join(ROOT, 'game', 'assets', 'library', row.id), row.id);
      writeImportSettings(path.join(ROOT, 'game', 'assets', 'library', row.id, `${row.id}.glb`));
    }
  }
  if (!args.keep) fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\n${rows.length - refused} of ${rows.length} kinds passed the intake${refused ? `; ${refused} refused` : ''}`);
  return refused ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(e.message); process.exit(1); });
}
