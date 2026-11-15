// Side by side sheet of an area pass (P2-021): each game view beside the dated reference photo it is matched to.
//   node harness/design/areas/area_sheet.mjs <area> --shots <folder> --pairs <name=photo title,...> [--out <file.jpg>]
// The photos are the 500 px thumbs of the board builder (harness/reports/areaphotos/, filled by build_boards_sheet.mjs;
// a worktree falls back to the main checkout's cache); titles and dates come from current_photos.json. Internal
// reference only: the sheet stays under harness/reports/ and is never shipped (decisions.md "Every area is built from
// real references"). A pair whose photo is not cached shows the game view alone with the photo's title.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const args = process.argv.slice(2);
const area = args[0];
const opt = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
if (!area || !opt('--shots') || !opt('--pairs')) {
  console.log('usage: node harness/design/areas/area_sheet.mjs <area> --shots <folder> --pairs "<shot>=<photo title>,..." [--out file.jpg]');
  process.exit(1);
}
const shots = path.resolve(opt('--shots'));
const out = path.resolve(opt('--out', path.join(root, 'harness/reports', `area_${area}.jpg`)));
const pairs = opt('--pairs').split(',').map((p) => p.split('='));
const photos = JSON.parse(fs.readFileSync(path.join(here, 'current_photos.json'), 'utf8'))[area] ?? [];
const caches = [path.join(root, 'harness/reports/areaphotos'), path.resolve(root, '../../harness/reports/areaphotos')].filter((d) => fs.existsSync(d));
const thumbOf = (title) => {
  const h = crypto.createHash('md5').update('File:' + title).digest('hex').slice(0, 16);
  for (const c of caches) for (const d of fs.readdirSync(c)) {
    const f = path.join(c, d, h + '.jpg');
    if (fs.existsSync(f)) return f;
  }
  return null;
};
const W = 780;
const H = 440;
const LABEL = 26;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (text, w) => Buffer.from(`<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="18" fill="#eee" font-family="Helvetica" font-size="15">${esc(text)}</text></svg>`);
const comps = [];
let row = 0;
for (const [shot, title] of pairs) {
  const top = row * (H + LABEL);
  const g = path.join(shots, `${shot}.png`);
  if (fs.existsSync(g)) comps.push({ input: await sharp(g).resize(W, H, { fit: 'cover' }).toBuffer(), left: 0, top: top + LABEL });
  comps.push({ input: label(`game: ${shot}`, W), left: 0, top });
  const meta = photos.find((p) => p.title === title);
  const t = thumbOf(title);
  if (t) comps.push({ input: await sharp(t).resize(W, H, { fit: 'cover' }).toBuffer(), left: W + 8, top: top + LABEL });
  comps.push({ input: label(`photo: ${title}${meta ? `, ${meta.date.slice(0, 10)} (${meta.basis}), ${meta.author}, ${meta.lic}` : ''}`, W), left: W + 8, top });
  row++;
}
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: W * 2 + 8, height: row * (H + LABEL), channels: 3, background: '#000' } }).composite(comps).jpeg({ quality: 82 }).toFile(out);
console.log(`area sheet: ${pairs.length} pairs -> ${path.relative(root, out)}`);
