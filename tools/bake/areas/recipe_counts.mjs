// The map scale kit recipe's reach (P2-959): every frame tile with masses (game/world/tiles_frame/masses/, masses.mjs)
// and the families it lays pieces for (game/data/kit_families.json, the rows game/world/kits/kit_recipe.gd reads):
// tiles by family (a tile counts for each family it has masses of, and once for its main family), the masses per
// family, each family's kit state and what lays its pieces (the stand-in code kits, or the made kit's set). A tile
// whose masses' family has no row would lay nothing: listed as unlaid (must be 0).
//   node tools/bake/areas/recipe_counts.mjs [--rows <kit rows json>]
import fs from 'node:fs';

const DIR = 'game/world/tiles_frame/masses/';
const at = process.argv.indexOf('--rows');
const rowsFile = at > 0 ? process.argv[at + 1] : 'game/data/kit_families.json';
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
if (!fs.existsSync(`${DIR}index.json`)) {
  console.error(`no ${DIR}index.json: run node tools/bake/areas/masses.mjs after a frame bake`);
  process.exit(1);
}
const idx = read(`${DIR}index.json`);
const rows = read(rowsFile).families;
const tilesBy = {};
const mainBy = {};
const massesBy = {};
let tiles = 0;
let masses = 0;
const unlaid = [];
for (const id of Object.keys(idx.tiles)) {
  const rec = read(`${DIR}${id}.json`);
  if (!rec.m.length) continue;
  tiles++;
  const c = {};
  for (const m of rec.m) {
    const f = idx.families[m[0]];
    c[f] = (c[f] ?? 0) + 1;
  }
  for (const [f, n] of Object.entries(c)) {
    tilesBy[f] = (tilesBy[f] ?? 0) + 1;
    massesBy[f] = (massesBy[f] ?? 0) + n;
    masses += n;
    if (!rows[f]) unlaid.push(`${id}:${f}`);
  }
  const main = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  mainBy[main] = (mainBy[main] ?? 0) + 1;
}
console.log(`kit recipe (${rowsFile}): ${tiles} built up frame tiles, ${masses} masses, unlaid ${unlaid.length}`);
console.log('family  tiles  main tiles  masses  state     laid by');
for (const f of Object.keys(rows)) {
  const r = rows[f];
  const by = r.state === 'made' ? `made set ${r.asset_set} (stand-in ${r.stand_in.join(', ')} for slots not made)` : `stand-in ${r.stand_in.join(', ')}`;
  console.log(`${f.padEnd(6)}  ${String(tilesBy[f] ?? 0).padStart(5)}  ${String(mainBy[f] ?? 0).padStart(10)}  ${String(massesBy[f] ?? 0).padStart(6)}  ${r.state.padEnd(8)}  ${by}`);
}
if (unlaid.length) {
  console.error(`unlaid: ${unlaid.slice(0, 20).join(' ')}`);
  process.exit(1);
}
