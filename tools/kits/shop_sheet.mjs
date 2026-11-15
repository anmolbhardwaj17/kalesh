// P2-056: the shop front sheet. For each of the six shop front views of scenario city_shop_fronts (day) or
// city_shop_fronts_night, the area's dated photo board (harness/design/areas/<area>_board.jpg, dates and sources on the
// board and in current_photos.json) on the left and the game shot at 1.7 m on the right, one row per area.
//   node tools/kits/shop_sheet.mjs [--night] [--shots harness/reports/shots] [--out harness/reports/reality/shop_fronts.jpg]
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROWS = [
  ['shop_chandni_main', 'chandni_chowk_main', 'Chandni Chowk main road'],
  ['shop_gali', 'chandni_chowk_galis', 'Old Delhi gali'],
  ['shop_paharganj', 'paharganj_station', 'Paharganj Main Bazar'],
  ['shop_gbroad', 'gb_road_ajmeri_gate', 'GB Road'],
  ['shop_janpath', 'janpath', 'Janpath'],
  ['shop_cp', 'cp_outer_circle', 'Connaught Place'],
];
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const night = args.includes('--night');
const shots = opt('--shots', 'harness/reports/shots');
const out = opt('--out', `harness/reports/reality/shop_fronts${night ? '_night' : ''}.jpg`);
const H = 400;
const SHOT_W = Math.round(H * 16 / 9);
const BOARD_W = 620;

// The board's CURRENT photos only: the part above its red "earlier photos" bar (build_boards_sheet.mjs), so the dated
// current photos are large enough to read beside the shot.
async function currentPart(file) {
  const img = sharp(file);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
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
const LABEL = 28;

const rows = [];
for (const [shot, area, label] of ROWS) {
  const file = path.join(shots, `${shot}${night ? '_night' : ''}.png`);
  if (!fs.existsSync(file)) {
    console.log(`shop_sheet: missing ${file} (run verify --only city_shop_fronts${night ? '_night' : ''})`);
    process.exit(1);
  }
  const board = await currentPart(`harness/design/areas/${area}_board.jpg`);
  const game = await sharp(file).resize(SHOT_W, H).toBuffer();
  const text = Buffer.from(`<svg width="${BOARD_W + SHOT_W}" height="${LABEL}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#1a1a1a"/><text x="8" y="20" font-size="18" fill="#eee" font-family="Helvetica">${label}: dated photo board (left, harness/design/areas/${area}_board.jpg) and the game at 1.7 m${night ? ', night' : ''} (right)</text></svg>`);
  rows.push({ board, game, text });
}
const W = BOARD_W + SHOT_W;
const RH = H + LABEL;
const comps = [];
rows.forEach((r, i) => {
  comps.push({ input: r.text, left: 0, top: i * RH });
  comps.push({ input: r.board, left: 0, top: i * RH + LABEL });
  comps.push({ input: r.game, left: BOARD_W, top: i * RH + LABEL });
});
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: W, height: rows.length * RH, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 82 }).toFile(out);
console.log(`shop_sheet: ${out} (${W} x ${rows.length * RH})`);
