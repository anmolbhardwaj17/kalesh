// The district style catalogue (P2-951): checks harness/data/areas/families.json against the zones and the palette,
// prints the zones and the drawn hectares per kit family (K1 to K9, open), and with --write stores the resolved
// `zones` and `counts` in families.json and writes the family sheets in harness/design/families/. Rerun after a zone,
// a set or a family row changes:
//   node tools/bake/areas/families.mjs [--write | --check]
// --check exits 1 when families.json's resolved table or a sheet is stale. The pure code is families.ts.
// (P2-959) --write also writes the game's kit rows, game/data/kit_families.json (kitGameRows).
import fs from 'node:fs';
const { FAMILY_IDS, KIT_GAME_FILE, OPEN, checkFamilies, countByFamily, kitGameRows, resolveZones } = await import('./families.ts');
const { ZoneField } = await import('./zonemap.ts');

const FILE = 'harness/data/areas/families.json';
const SHEETS = 'harness/design/families';
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const doc = read(FILE);
const zones = Object.values(read('harness/data/zones.json').districtZones).map((z) => ({ id: z.id, set: z.set, name: z.name }));
const palette = read('harness/data/areas/palette.json');
const zoneMap = read('harness/data/areas/zone_map.json');

const problems = checkFamilies(doc, zones, palette);
if (problems.length) {
  console.error(`families.json: ${problems.length} problems\n${problems.join('\n')}`);
  process.exit(1);
}
const resolved = resolveZones(doc, zones);
const counts = countByFamily(resolved);

// hectares as the design draws them (a block zone over its ground zone, before gaps are filled), 10 m cells
const field = new ZoneField(zoneMap);
const cellHa = (field.cellM * field.cellM) / 10000;
const cellsOf = new Map();
for (const i of field.drawn) if (i >= 0) cellsOf.set(i, (cellsOf.get(i) ?? 0) + 1);
const haOfZone = new Map(field.zones.map((z, i) => [z.id, (cellsOf.get(i) ?? 0) * cellHa]));
const ha = Object.fromEntries([...FAMILY_IDS, OPEN].map((k) => [k, 0]));
for (const [id, f] of Object.entries(resolved)) ha[f] += haOfZone.get(id) ?? 0;
for (const k of Object.keys(ha)) ha[k] = Math.round(ha[k]);
const built = zones.length - counts[OPEN];
const builtHa = FAMILY_IDS.reduce((a, k) => a + ha[k], 0);

console.log(`zones ${zones.length}: built up ${built}, open ${counts[OPEN]}; overrides ${Object.keys(doc.zoneFamily).length}`);
console.log('family  zones  drawn ha  share of built ha  name');
for (const k of [...FAMILY_IDS, OPEN]) {
  const share = k === OPEN ? '' : `${((100 * ha[k]) / builtHa).toFixed(1)}%`;
  console.log(`${k.padEnd(6)}  ${String(counts[k]).padStart(5)}  ${String(ha[k]).padStart(8)}  ${share.padStart(17)}  ${doc.families[k]?.name ?? 'open land, no building kit'}`);
}

// the resolved table and the sheets
const next = { ...doc, zones: resolved, counts, drawn_ha: ha };
const text = `${stringify(next)}\n`;
const sheets = new Map(FAMILY_IDS.map((k) => [`${SHEETS}/${doc.families[k].sheet.split('/').pop()}`, sheet(k)]));
sheets.set(`${SHEETS}/README.md`, readme());
// (P2-959) the game's copy of the kit rows (game/world/kits/kit_recipe.gd reads it)
sheets.set(KIT_GAME_FILE, `${stringify(kitGameRows(doc, palette))}\n`);
for (const k of FAMILY_IDS) if (!doc.families[k].sheet.startsWith(`${SHEETS}/`)) throw new Error(`${k}: sheet must live in ${SHEETS}`);
for (const k of FAMILY_IDS) {
  const b = doc.families[k].board;
  if (b && (!b.startsWith(`${SHEETS}/`) || !fs.existsSync(b))) throw new Error(`${k}: board ${b} must be a file in ${SHEETS}`);
}

if (process.argv.includes('--write')) {
  fs.writeFileSync(FILE, text);
  fs.mkdirSync(SHEETS, { recursive: true });
  for (const [f, t] of sheets) fs.writeFileSync(f, t);
  console.log(`wrote ${FILE} and ${sheets.size} sheets in ${SHEETS}`);
} else if (process.argv.includes('--check')) {
  const stale = [];
  if (fs.readFileSync(FILE, 'utf8') !== text) stale.push(FILE);
  for (const [f, t] of sheets) if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t) stale.push(f);
  if (stale.length) {
    console.error(`stale, rerun with --write:\n${stale.join('\n')}`);
    process.exit(1);
  }
  console.log('families.json and the sheets are current');
}

/** JSON with one space indent; a short array or object of plain values stays on one line. */
function stringify(v, ind = '') {
  const flat = JSON.stringify(v);
  const plain = (x) => x === null || typeof x !== 'object' || (Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object'));
  if (v === null || typeof v !== 'object') return flat;
  const vals = Array.isArray(v) ? v : Object.values(v);
  if (flat.length + ind.length <= 150 && vals.every(plain)) return flat.replace(/,"/g, ', "').replace(/":/g, '": ').replace(/,(?=[-\d[])/g, ', ');
  const i2 = `${ind} `;
  if (Array.isArray(v)) return `[\n${v.map((x) => i2 + stringify(x, i2)).join(',\n')}\n${ind}]`;
  return `{\n${Object.entries(v).map(([k, x]) => `${i2}${JSON.stringify(k)}: ${stringify(x, i2)}`).join(',\n')}\n${ind}}`;
}

function zoneRows(k) {
  return zones.filter((z) => resolved[z.id] === k).map((z) => {
    const o = doc.zoneFamily[z.id];
    return `| ${z.id} | ${z.name} | ${z.set} | ${Math.round(haOfZone.get(z.id) ?? 0)} | ${o ? `override: ${o.why}` : 'by its set'} |`;
  });
}

function sheet(k) {
  const f = doc.families[k];
  const s = f.sizes;
  const r = (a) => (a[0] === a[1] ? `${a[0]}` : `${a[0]} to ${a[1]}`);
  const sets = Object.entries(doc.setFamily).filter(([, v]) => v === k).map(([set]) => set);
  return [
    `# ${k} ${f.name}`,
    '',
    `Written by \`node tools/bake/areas/families.mjs --write\` from \`harness/data/areas/families.json\` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.`,
    '',
    f.desc,
    '',
    `Kit: **${f.kit.state}**${f.kit.asset_set ? ` (asset set \`${f.kit.asset_set}\`)` : ''}. Until the kit is made, the code kits ${f.kit.stand_in.map((x) => `\`${x}\``).join(', ')} stand in as blockout. Tasks: ${f.kit.tasks.length ? f.kit.tasks.join(', ') : 'none yet (the family kit tasks come after K1 to K5)'}.`,
    '',
    `## Zones: ${counts[k]}, ${ha[k]} ha drawn`,
    '',
    `Building sets that map here: ${sets.length ? sets.map((x) => `\`${x}\``).join(', ') : 'none (by zone only)'}.`,
    '',
    '| Zone | Name | Set | ha | Why |',
    '|---|---|---|---|---|',
    ...zoneRows(k),
    '',
    '## Size sheet (common level)',
    '',
    '| Measure | Value |',
    '|---|---|',
    `| Floors (p10, p50, p90) | ${s.floors.p10}, ${s.floors.p50}, ${s.floors.p90} |`,
    `| Storey height | ${s.storey_m} m, ground storey ${s.ground_storey_m} m |`,
    `| Plot frontage | ${r(s.frontage_m)} m |`,
    `| Building depth | ${r(s.depth_m)} m |`,
    `| Setback from the road edge | ${r(s.setback_m)} m |`,
    `| Parapet | ${s.parapet_m} m |`,
    ...(s.wall_m ? [`| Wall height | ${r(s.wall_m)} m |`] : []),
    '',
    `Evidence: ${s.evidence}.`,
    '',
    '## The 8 pieces',
    '',
    '| Slot | Piece | What it is | Width m | Height m |',
    '|---|---|---|---|---|',
    ...f.pieces.map((p) => `| ${p.slot} | \`${p.id}\` | ${p.desc} | ${r(p.w_m)} | ${r(p.h_m)} |`),
    '',
    '## Colours',
    '',
    `Walls (share of fronts): ${Object.entries(f.colours.walls).map(([w, v]) => `${w} ${palette[w]} ${Math.round(v * 100)}%`).join(', ')}.`,
    `Trim: ${f.colours.trim.map((w) => `${w} ${palette[w]}`).join(', ')}.`,
    '',
    `Evidence: ${f.colours.evidence}. Words of \`harness/data/areas/palette.json\`; every channel 30 to 240 sRGB (the base colour rule).`,
    '',
    '## Roof',
    '',
    `\`${f.roof.type}\`: ${doc.roofTypes[f.roof.type]} Parts: ${f.roof.parts.join(', ')}.`,
    '',
    '## Sub-kits in the area refinement',
    '',
    ...f.sub_kits_later.map((x) => `- ${x}`),
    '',
    '## Photos',
    '',
    f.board
      ? `The dated Delhi photo board and the measured size sheet: [${f.board.split('/').pop()}](${f.board.split('/').pop()}) (hand written, not generated). The sizes and pieces above take its measured numbers.`
      : `The dated Delhi photo board and the measured size sheet are ${f.kit.tasks[0] ?? 'a later board task (none yet)'}; until then the evidence above is the zone area sheets in \`harness/design/areas/\`.`,
    '',
  ].join('\n');
}

function readme() {
  const board = (f) => (f.board ? `[${f.board.split('/').pop()}](${f.board.split('/').pop()})` : f.kit.tasks[0] ? `see ${f.kit.tasks[0]}` : 'none yet');
  const lines = [...FAMILY_IDS, OPEN].map((k) => `| ${k} | ${k === OPEN ? 'open land, no building kit' : `[${doc.families[k].name}](${doc.families[k].sheet.split('/').pop()})`} | ${counts[k]} | ${ha[k]} | ${k === OPEN ? '' : doc.families[k].kit.state} | ${k === OPEN ? '' : board(doc.families[k])} |`);
  return [
    '# Kit families',
    '',
    `Written by \`node tools/bake/areas/families.mjs --write\` from \`harness/data/areas/families.json\` (P2-951). Do not edit by hand.`,
    '',
    `The common level of the whole map: each of the ${zones.length} district zones (harness/data/zones.json \`districtZones\`) has one kit family, or open. ${built} zones are built up, ${counts[OPEN]} are open land. A zone takes its building set's family unless families.json \`zoneFamily\` gives it its own, with the reason; ${Object.keys(doc.zoneFamily).length} zones do. Each family splits into exact local sub-kits in its area refinement. The plain masses (P2-475) take their heights from the family's size sheet; the map scale kit recipe (P2-959) takes the family's 8 pieces, with code kits standing in until the family's Blender kit is made.`,
    '',
    '| Family | Name | Zones | Drawn ha | Kit | Photo board |',
    '|---|---|---|---|---|---|',
    ...lines,
    '',
    'Drawn hectares are the zone areas as the design draws them on 10 m cells (a block zone over its ground zone, before gaps are filled).',
    '',
    'A photo board (`K<n>.md`, families.json `board`) is hand written: dated Delhi photos with licence and page, the measured size sheet and the pieces, most repeated first. Its photos are kept per piece in harness/data/reality_refs.json.',
    '',
  ].join('\n');
}
