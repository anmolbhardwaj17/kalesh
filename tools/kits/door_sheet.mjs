// P2-082: the door sheet. For each close range view of scenario city_doors_close (day) or city_doors_close_night, the
// area's dated photo board (harness/design/areas/<area>_board.jpg, its current photos only, dates and sources on the
// board) on the left and the game shot at 2 to 3 m on the right, one row per door kind, the "before" shot between them
// when --before <dir> is given.
//   node tools/kits/door_sheet.mjs [--night] [--shots harness/reports/shots] [--before <dir>] [--out harness/reports/reality/doors.jpg]
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROWS = [
  ['door_gali_haveli', 'chandni_chowk_galis', 'Old Delhi gali: haveli and plank doors'],
  ['door_bazaar', 'chandni_chowk_main', 'Chandni Chowk: plank door in a timber chaukhat'],
  ['door_hardware', 'gb_road_ajmeri_gate', 'GB Road: trade row door'],
  ['door_hotel', 'paharganj_station', 'Paharganj: hotel aluminium and glass door'],
  ['door_market', 'janpath', 'Janpath: steel stairwell door'],
  ['door_lutyens', 'india_gate_kartavya_path', 'Lutyens bungalow door'],
  ['door_office', 'ito', 'ITO: office glass door'],
  ['gate_hardware', 'gb_road_ajmeri_gate', 'GB Road: compound gate'],
  ['shutter_gali', 'chandni_chowk_galis', 'Gali shop: rolling shutter'],
  ['stall_market', 'janpath', 'Janpath: stall, awning and counter'],
  ['shop_hardware', 'gb_road_ajmeri_gate', 'GB Road: shop front, tin awning'],
];
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const night = args.includes('--night');
const shots = opt('--shots', 'harness/reports/shots');
const before = opt('--before', '');
const out = opt('--out', `harness/reports/reality/doors${night ? '_night' : ''}.jpg`);
const H = 300;
const SHOT_W = Math.round(H * 16 / 9);
const BOARD_W = 460;
const LABEL = 26;

// the board's current photos only: the part above its red "earlier photos" bar (build_boards_sheet.mjs)
async function currentPart(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  let cut = info.height;
  for (let y = 40; y < info.height; y++) {
    let red = 0;
    for (let x = 0; x < info.width; x += 4) {
      const o = (y * info.width + x) * info.channels;
      if (data[o] > 120 && data[o + 1] < 70 && data[o + 2] < 70) red++;
    }
    if (red > info.width / 4 * 0.5) { cut = y; break; }
  }
  return sharp(file).extract({ left: 0, top: 0, width: info.width, height: Math.max(40, cut - 2) })
    .resize(BOARD_W, H, { fit: 'contain', background: '#111' }).toBuffer();
}

const cols = before ? 2 : 1;
const W = BOARD_W + SHOT_W * cols;
const comps = [];
let row = 0;
for (const [shot, area, label] of ROWS) {
  const name = `${shot}${night ? '_night' : ''}.png`;
  const file = path.join(shots, name);
  if (!fs.existsSync(file)) {
    console.log(`door_sheet: missing ${file} (run verify --only city_doors_close${night ? '_night' : ''})`);
    process.exit(1);
  }
  const top = row * (H + LABEL);
  const text = `${label}: dated photo board (left, ${area}_board.jpg)${before ? ', before, after' : ', the game'} at 2 to 3 m${night ? ', night' : ''}`;
  comps.push({ input: Buffer.from(`<svg width="${W}" height="${LABEL}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#1a1a1a"/><text x="8" y="18" font-size="16" fill="#eee" font-family="Helvetica">${text}</text></svg>`), left: 0, top });
  comps.push({ input: await currentPart(`harness/design/areas/${area}_board.jpg`), left: 0, top: top + LABEL });
  let x = BOARD_W;
  if (before) {
    const bf = path.join(before, name);
    if (fs.existsSync(bf)) comps.push({ input: await sharp(bf).resize(SHOT_W, H).toBuffer(), left: x, top: top + LABEL });
    x += SHOT_W;
  }
  comps.push({ input: await sharp(file).resize(SHOT_W, H).toBuffer(), left: x, top: top + LABEL });
  row++;
}
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: W, height: row * (H + LABEL), channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 82 }).toFile(out);
console.log(`door_sheet: ${out} (${W} x ${row * (H + LABEL)})`);
