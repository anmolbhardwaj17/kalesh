#!/usr/bin/env node
// Writes game/data/map_screen.json, the data of the map screen (P2-1070, GAMEPLAY_TRACK.md GP-7, section 5.4):
//   districts  the 12 districts of GAME.md "Districts and reasons to visit" with the 250 m tiles of their blocks
//              (harness/design/map/block_sheet.json: tile ids x_z from India Gate, so world = tile corner + the
//              pilot's pivot, the same pivot as game/data/grey_map.json), the tile centre mean as the label point,
//              the first act that needs a block (MAP_DESIGN.md "Build order by act") and the text keys of the name
//              and of the reason line an unopened district shows (game/data/translations/ui.csv)
//   landmarks  the ids of game/data/grey_fly_places.json the map draws (hero ones are labelled at every zoom)
// Draws only: the map data is signed and locked; this file reads the design and changes nothing in it.
// Pure function of its inputs: run twice, the same bytes. Rerun when block_sheet.json changes:
//   node tools/fixtures/gen_map_screen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHEET = path.join(ROOT, 'harness/design/map/block_sheet.json');
const GREY = path.join(ROOT, 'game/data/grey_map.json');
const OUT = path.join(ROOT, 'game/data/map_screen.json');
const TILE = 250;

// The order and act of GAME.md "Districts and reasons to visit" and MAP_DESIGN.md "Build order by act" (the act of
// the district's first walkable block).
const DISTRICTS = [
  ['PD', 1], ['ST', 1], ['CP', 1], ['IT', 1], ['RL', 1], ['KG', 2],
  ['JP', 2], ['SS', 2], ['HM', 3], ['AR', 3], ['GG', 2], ['RG', 3],
];
const HERO = ['lm_red_fort', 'lm_india_gate', 'lm_cp_central_park_flag', 'lm_jama_masjid', 'lm_rashtrapati_bhavan',
  'lm_humayun_s_tomb', 'lm_qutub_minar', 'lm_cyber_city_towers'];
const MORE = ['lm_kashmere_gate', 'lm_new_delhi_station', 'lm_old_delhi_station', 'lm_purana_qila', 'lm_raj_ghat',
  'lm_akshardham', 'lm_aiims', 'lm_terminal_3_and_the_control_tower', 'lm_hanuman_statue', 'lm_malcha_mahal',
  'lm_hauz_khas_madrasa_and_lake', 'lm_loha_pul', 'lm_fatehpuri_masjid'];

export function build(sheet, grey) {
  const [px, pz] = grey.pivot;
  const out = [];
  for (const [code, act] of DISTRICTS) {
    const tiles = new Set();
    for (const b of sheet.blocks) if (b.district === code) for (const t of b.tiles) tiles.add(t);
    const list = [...tiles].map((t) => t.split('_').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!list.length) throw new Error(`district ${code} has no tiles in block_sheet.json`);
    let sx = 0;
    let sz = 0;
    for (const [x, z] of list) { sx += (x + 0.5) * TILE; sz += (z + 0.5) * TILE; }
    out.push({
      code, act, name: `map_district_${code}`, reason: `map_closed_${code}`,
      label: [+(sx / list.length + px).toFixed(1), +(sz / list.length + pz).toFixed(1)],
      tiles: list,
    });
  }
  return {
    _doc: 'The map screen data (P2-1070), written by tools/fixtures/gen_map_screen.mjs from harness/design/map/block_sheet.json. districts: tiles are 250 m tile ids [x, z] from India Gate (world corner = tile * 250 + pivot), label a world point [x, z], name and reason text keys of game/data/translations/ui.csv, act the first act that needs a block. landmarks: ids of game/data/grey_fly_places.json; hero ones are labelled at every zoom.',
    pivot: [px, pz], tile: TILE, districts: out, landmarks: { hero: HERO, more: MORE },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = build(JSON.parse(fs.readFileSync(SHEET, 'utf8')), JSON.parse(fs.readFileSync(GREY, 'utf8')));
  const text = JSON.stringify(data, (k, v) => (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number') ? JSON.stringify(v) : v), 1)
    .replace(/"\[(-?[\d.]+),(-?[\d.]+)\]"/g, '[$1, $2]');
  fs.writeFileSync(OUT, `${text}\n`);
  console.log(`wrote ${path.relative(ROOT, OUT)}: ${data.districts.length} districts, ${data.districts.reduce((n, d) => n + d.tiles.length, 0)} tiles`);
}
