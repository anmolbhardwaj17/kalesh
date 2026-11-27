#!/usr/bin/env node
// Baked libraries, the offline step (P2-509, docs/ARCHITECTURE.md "Baked libraries"): brings the store under
// game/world/baked/lib/ up to date for the city tiles, so the game reads the area kits' module surfaces, the landmark
// recipes and the infrastructure kits of each tile instead of building them in script at boot and tile prepare.
//   node tools/libs/bake.mjs                       every stale entry (a no-op in about 1.5 s when nothing changed)
//   node tools/libs/bake.mjs --only kits/bazaar    the dev path: that entry dropped and built again (also
//                                                  landmarks/<id>, infra/<tile>, or a whole library: kits, landmarks, infra)
//   node tools/libs/bake.mjs --check               lists the stale landmark and infra entries, builds nothing
//   node tools/libs/bake.mjs --tiles res://world/tiles/   another tile folder
//   node tools/libs/bake.mjs --no-city             leaves the composite city's infra alone
// P2-553: when the composite city is there (game/world/tiles_city/index.json, `npm run rimtiles`) and no other folder is
// named, the step also brings its own infra entries up to date (the 220 frame tiles' and the rim tiles' kits, --city), so
// the frame streams at speed with 0 infra builds in script.
// Runs game/world/baked/tools/bake_libs.gd headless. `npm run build` runs it after the import, so verify, shoot and
// lookproof boot on an up to date store. The files are gitignored (about 155 MB for the pilot); a game that finds an
// entry stale builds it in script and writes it back, so a missed step costs one slow boot, never a wrong look.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const CITY_RES = 'res://world/tiles_city/';

/**
 * The user args of the GDScript step from this tool's args. Pure. `city` (P2-553): the composite city is on disk, so
 * `--city=` is added unless the args name another folder (--tiles) or say --no-city.
 */
export function stepArgs(argv, { city = false } = {}) {
  const out = [];
  let noCity = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') out.push('--check');
    else if (a === '--no-city') noCity = true;
    else if (a === '--only' || a === '--tiles') out.push(`${a}=${argv[++i] ?? ''}`);
    else if (a.startsWith('--only=') || a.startsWith('--tiles=')) out.push(a);
    else throw new Error(`unknown argument ${a} (use --only <lib>[/<id>], --check, --tiles <res folder>, --no-city)`);
  }
  if (city && !noCity && !out.some((a) => a.startsWith('--tiles='))) out.push(`--city=${CITY_RES}`);
  return out;
}

/** True when the step's output says it failed: a script or engine error, or no closing line. Pure. */
export function failed(text, status) {
  return status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text) || !/^bake_libs: done in \d+ ms$/m.test(text);
}

function main() {
  let extra;
  const city = fs.existsSync(path.join(ROOT, 'game', 'world', 'tiles_city', 'index.json'));
  try { extra = stepArgs(process.argv.slice(2), { city }); } catch (e) { console.log(e.message); process.exit(2); }
  const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const r = spawnSync(bin, ['--headless', '--path', 'game', '-s', 'res://world/baked/tools/bake_libs.gd', '--quit-after', '2000000', ...(extra.length ? ['--', ...extra] : [])],
    { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout}\n${r.stderr}`;
  const bad = failed(text, r.status);
  console.log(text.split('\n').filter((l) => /^bake_libs/.test(l) || (bad && /ERROR|error|at:/.test(l))).join('\n'));
  if (bad) { console.log(`bake_libs: failed (exit ${r.status})`); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
