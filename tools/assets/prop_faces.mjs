#!/usr/bin/env node
// The printed faces of the library props (P2-155): the pictures a kind's `print_sign` slot carries (its IMAGES in
// game/world/props/kinds/<kind>.gd), drawn as SVG with the shaped sign fonts (tools/kits/signtext.mjs: HarfBuzz, so
// Devanagari, Gurmukhi and Nastaliq come out right) and rasterised with sharp. The exporter (props_export.gd) puts them
// in the models; nothing here is committed in the game (the model carries the picture).
//   road_sign_face.png       1024 x 512: the blue four-script name board of Netaji Subhash Marg (Street View 02,
//                            2025-10): white border and the arrow outline at the pointed end, Hindi, English, Punjabi,
//                            Urdu lines in white
//   lal_qila_road_sign_face.png 1024 x 512: the same board naming the Red Fort (Lal Qila) in the four scripts (P2-310)
//   plot_barricade_panel.png 1024 x 240: the Delhi Police barricade sheet, yellow with black hazard stripes at the
//                            ends, "दिल्ली पुलिस" in red over "DELHI POLICE" in black
//   water_barrier_face.png   1024 x 80: the white sticker on the red water barrier's crown, DELHI TRAFFIC POLICE
//   shrub_leaves.png         1024 x 512 RGBA: the median shrub's leaf (one photographed CC0 leaf of Poly Haven
//                            shrub_02, cut out) and a cluster of them for its far cards
//   the faces of props 16 to 30 (P2-156): tools/assets/prop_faces_street.mjs
// Size: 512 px per metre or more on each (FIDELITY_BAR row 1, the intake's texel check).
//   node tools/assets/prop_faces.mjs <out dir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { fitLine } from '../kits/signtext.mjs';
import { STREET_FACES } from './prop_faces_street.mjs';

/** The road name board: its outline in picture px (the board is 1.8 by 0.9 m: 1024 by 512 px, the point on the left
 * from x 0 at mid height to x 171 at the top and bottom). */
export function roadSignSvg({ w = 1024, h = 512, lines = ['नेताजी सुभाष मार्ग', 'Netaji Subhash Marg', 'ਨੇਤਾਜੀ ਸੁਭਾਸ਼ ਮਾਰਗ', 'نیتا جی سبھاش مارگ'] } = {}) {
  const k = w / 1.8;
  const tipX = 0.3 * k;
  const blue = '#1f4fa8';
  const outline = (inset) => {
    const i = inset;
    return `M ${(tipX + i * 0.6).toFixed(1)} ${i} L ${w - i} ${i} L ${w - i} ${h - i} L ${(tipX + i * 0.6).toFixed(1)} ${h - i} L ${(i * 1.4).toFixed(1)} ${h / 2} Z`;
  };
  // the white arrow head: a chevron inside the point, as the Delhi boards draw it
  const ax = tipX + 18;
  const arrow = `M ${ax + 96} ${h / 2 - 150} L ${ax - 70} ${h / 2} L ${ax + 96} ${h / 2 + 150} L ${ax + 96} ${h / 2 + 98} L ${ax - 4} ${h / 2} L ${ax + 96} ${h / 2 - 98} Z`;
  const x = (w + tipX + 120) / 2;
  const maxW = w - tipX - 170;
  const rows = [
    fitLine('mukta', lines[0], { x, y: 118, maxW, size: 96, attrs: 'fill="#f4f3ee"' }),
    fitLine('mukta_b', lines[1], { x, y: 228, maxW, size: 84, attrs: 'fill="#f4f3ee"' }),
    fitLine('gurmukhi', lines[2], { x, y: 338, maxW, size: 84, attrs: 'fill="#f4f3ee"' }),
    fitLine('nastaliq', lines[3], { x, y: 462, maxW, size: 66, attrs: 'fill="#f4f3ee"' }),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="${w}" height="${h}" fill="${blue}"/>`
    + `<path d="${outline(10)}" fill="none" stroke="#f4f3ee" stroke-width="9" stroke-linejoin="miter"/>`
    + `<path d="${arrow}" fill="#f4f3ee"/>`
    + rows.map((r) => r.svg).join('') + '</svg>';
}

/** The barricade sheet: 1024 by 240 px over 1.88 by 0.44 m. */
export function barricadeSvg({ w = 1024, h = 240 } = {}) {
  const stripe = (x0, x1) => {
    let s = '';
    for (let x = x0 - h; x < x1; x += 56) s += `<path d="M ${x} ${h} L ${x + 28} ${h} L ${x + 28 + h} 0 L ${x + h} 0 Z" fill="#141414"/>`;
    return `<g clip-path="url(#c${x0})"><clipPath id="c${x0}"><rect x="${x0}" y="0" width="${x1 - x0}" height="${h}"/></clipPath>${s}</g>`;
  };
  const top = fitLine('mukta', 'दिल्ली पुलिस', { x: w / 2, y: 98, maxW: 560, size: 88, attrs: 'fill="#b3261e"' });
  const bottom = fitLine('anton', 'DELHI POLICE', { x: w / 2, y: 206, maxW: 600, size: 96, attrs: 'fill="#161616"', track: 6 });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="${w}" height="${h}" fill="#e0aa22"/>` + stripe(0, 150) + stripe(w - 150, w)
    + `<rect x="150" y="0" width="6" height="${h}" fill="#141414"/><rect x="${w - 156}" y="0" width="6" height="${h}" fill="#141414"/>`
    + top.svg + bottom.svg + '</svg>';
}

/** The force's sticker on the red water barrier's crown: 1024 by 80 px over 0.38 by 0.03 m (P2-155 round 2: the
 * chevrons and the label panel are moulded in the plastic now). A white reflective strip, "DELHI TRAFFIC POLICE" in
 * red, sun-yellowed and scuffed, dirt in its edges. */
export function waterBarrierSvg({ w = 1024, h = 80 } = {}) {
  const text = fitLine('anton', 'DELHI TRAFFIC POLICE', { x: w / 2, y: 62, maxW: 900, size: 54, attrs: 'fill="#b8352b"', track: 6 });
  const scuffs = [[120, 20, 90, 5, -6], [520, 50, 140, 4, 3], [800, 14, 70, 4, -2], [300, 60, 60, 5, 9]]
    .map(([x, y, l, t, a]) => `<rect x="${x}" y="${y}" width="${l}" height="${t}" rx="2" fill="#a59c8a" opacity="0.45" transform="rotate(${a} ${x} ${y})"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + '<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a6a52" stop-opacity="0.35"/><stop offset="0.25" stop-color="#7a6a52" stop-opacity="0"/>'
    + '<stop offset="0.75" stop-color="#7a6a52" stop-opacity="0"/><stop offset="1" stop-color="#7a6a52" stop-opacity="0.45"/></linearGradient></defs>'
    + `<rect width="${w}" height="${h}" fill="#e6e0cf"/>` + text.svg + scuffs
    + `<rect width="${w}" height="${h}" fill="url(#d)"/></svg>`;
}

/** The Red Fort direction board (P2-310): the road board's face with the fort's name in the same four scripts. */
export const LAL_QILA_LINES = ['लाल क़िला', 'Red Fort', 'ਲਾਲ ਕਿਲਾ', 'لال قلعہ'];
export const lalQilaSignSvg = (o = {}) => roadSignSvg({ ...o, lines: LAL_QILA_LINES });

export const FACES = { 'road_sign_face.png': roadSignSvg, 'lal_qila_road_sign_face.png': lalQilaSignSvg,'plot_barricade_panel.png': barricadeSvg, 'water_barrier_face.png': waterBarrierSvg, ...STREET_FACES };

/** The leaf of the median shrub: one photographed leaf of Poly Haven shrub_02 (CC0, its colour image at 2k), cut
 * out along its edge (a pointed oval through the leaf's own outline). */
export const LEAF = { src: 'data/polyhaven/shrub_02/textures/shrub_02_diff_2k.jpg', crop: { left: 350, top: 600, width: 290, height: 1100 }, w: 116, h: 440,
  mask: 'M 54 6 C 30 100 16 230 24 330 C 33 398 64 426 80 436 C 97 420 108 332 104 250 C 99 150 77 62 54 6 Z' };

export const BARK = 'data/polyhaven/pachira_aquatica_01/textures/pachira_aquatica_01_bark_diff_2k.jpg';

/** The median shrub's leaf atlas (1024 by 512, RGBA): the leaf alone in the left quarter (u 0 to 0.25, tip at the
 * top) for the near level's leaves, and a cluster of 140 leaves, turned and sized by a fixed seed, in the rest
 * (u 0.25 to 1) for the far level's cards. Pure but for the image reads. */
export async function shrubLeaves(root) {
  const src = path.join(root, LEAF.src);
  if (!fs.existsSync(src)) throw new Error(`${LEAF.src} is missing: run node tools/assets/polyhaven_plants.mjs (it downloads shrub_02)`);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${LEAF.w}" height="${LEAF.h}"><path d="${LEAF.mask}" fill="#fff"/></svg>`);
  const leaf = await sharp(src).extract(LEAF.crop).resize(LEAF.w, LEAF.h).ensureAlpha()
    .composite([{ input: await sharp(mask).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer();
  const big = await sharp(leaf).resize(240, 480, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  let seed = 155;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const parts = [{ input: big, left: 8, top: 16 }];
  for (let i = 0; i < 140; i++) {
    const sc = 0.16 + rnd() * 0.12;
    const a = rnd() * 360;
    const w = Math.max(4, Math.round(LEAF.w * sc * 1.6));
    const h = Math.max(8, Math.round(LEAF.h * sc * 1.6));
    const shade = 0.75 + rnd() * 0.35;
    const img = await sharp(leaf).resize(w, h).modulate({ brightness: shade }).rotate(a, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    const m = await sharp(img).metadata();
    // inside an oval of the cluster area (centre 640, 256; radii 340 by 230)
    const r = Math.sqrt(rnd());
    const t = rnd() * Math.PI * 2;
    const cx = 640 + Math.cos(t) * r * 330;
    const cy = 262 + Math.sin(t) * r * 220;
    parts.push({ input: img, left: Math.round(Math.min(1024 - m.width, Math.max(256, cx - m.width / 2))), top: Math.round(Math.min(512 - m.height, Math.max(0, cy - m.height / 2))) });
  }
  return sharp({ create: { width: 1024, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png().toBuffer();
}

export async function writeFaces(dir, root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')) {
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const [name, make] of Object.entries(FACES)) {
    const file = path.join(dir, name);
    await sharp(Buffer.from(make())).png().toFile(file);
    out.push(file);
  }
  const leaves = path.join(dir, 'shrub_leaves.png');
  fs.writeFileSync(leaves, await shrubLeaves(root));
  out.push(leaves);
  // the shrub's stems: the bark of Poly Haven pachira_aquatica_01 (CC0), 256 px
  const bark = path.join(dir, 'shrub_bark.png');
  await sharp(path.join(root, BARK)).resize(256, 256).png().toFile(bark);
  out.push(bark);
  // (P2-747) the owner's own lettering on the tracer front's sign frame: decal_shutter_text_01 ("Shri Ram Hardware
  // Store" with a phone line, his delivery of 14 Nov; the market kit's atlas does not carry it, so the board is not
  // twice on the front), cropped to the lettering and painted on a green tin board, 4:1 as the frame's face
  const board = path.join(dir, 'facade_sign_owner.png');
  const letters = await sharp(path.join(root, 'public/assets/decals/decal_shutter_text_01.webp')).extract({ left: 10, top: 330, width: 1510, height: 400 }).resize(1180, 300, { fit: 'fill' }).png().toBuffer();
  await sharp({ create: { width: 1280, height: 320, channels: 4, background: { r: 33, g: 78, b: 60, alpha: 1 } } }).composite([{ input: letters, left: 50, top: 10 }]).png().toFile(board);
  out.push(board);
  return out;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  const dir = process.argv[2];
  if (!dir || dir.startsWith('--')) { console.log('usage: node tools/assets/prop_faces.mjs <out dir>'); process.exit(2); }
  writeFaces(dir).then((f) => { for (const x of f) console.log(x); }, (e) => { console.log(e.message); process.exit(1); });
}
