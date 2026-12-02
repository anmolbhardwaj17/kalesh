// The printed faces of the golden street props 16 to 30 (P2-156): the pictures of the `print_sign` slots of the new
// kinds (their IMAGES in game/world/props/kinds/<kind>.gd), drawn as SVG with the shaped sign fonts
// (tools/kits/signtext.mjs) and put in the faces folder by prop_faces.mjs `writeFaces`. Each reads as the real Delhi
// object does in the dated photos of its plan (asset_library.mjs plans PD-01): scripts by place (Hindi with English on
// civic boards), phone numbers, stickers pasted over, sun fade and dust in the lower part. 512 px a metre or more.
//   sign_post_face.png        512 x 768   the blue subway pointer, 0.6 x 0.9 m
//   electric_pole_posters.png 1280 x 384  five posters for a pole: coaching, room to let, plumber, a festival greeting,
//                                         packers and movers (0.22 x 0.36 m each)
//   electric_box_face.png     768 x 256   danger plate, the pillar's stencil, an electrician's sticker
//   dustbin_labels.png        512 x 1024  the twin bin's two front panels (0.3 x 0.3 m each): wet (green), dry (blue)
//   tea_stall_board.png       1024 x 512  the stall's tin board, 1.0 x 0.375 m, and the price on its tin front
//   stall_tarp_goods.png      1024 x 1024 the pavement stall's goods (P2-160 round 2): kinnow, onion and potato heaps,
//                                         the crate's slats, eight masala and namkeen packets (0.09 x 0.13 m each)
//   police_booth_face.png     1024 x 1024 the Delhi Police booth's tin board, three posters and the 112 sticker
//   bus_stop_face.png         2048 x 1024 the shelter's name board, two ad panels and the route list
//   billboard_flex.png        2112 x 1056 the torn flex left on the billboard: a faded jeweller's ad, 4.1 x 2.05 m
//   auto_stand_board_face.png 576 x 768  the TSR stand board of the M01 rank (P2-774), 0.75 x 1.0 m
//   subway_entry_face.png  1536 x 512   the subway shed's board, 2.16 x 0.71 m (P2-774): Delhi government, Hindi, SUBWAY
//   mast_door.png             256 x 704   the road mast's feeder box door (P2-430 round 2), 0.144 x 0.40 m: PWD's lamp
//                                         number stencilled, the danger mark, an electrician's sticker half torn
import { fitLine } from '../kits/signtext.mjs';

const WHITE = '#f3f1ea';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
/** Dust settled on the lower part and sun fade over the top: a soft overlay (the library print adds its own wear). */
const grime = (x, y, w, h, id, k = 0.4) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="${(k * 0.25).toFixed(2)}"/>`
  + `<stop offset="0.45" stop-color="#8a7a60" stop-opacity="0"/><stop offset="1" stop-color="#6e5d45" stop-opacity="${k.toFixed(2)}"/></linearGradient></defs>`
  + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`;
/** Scuffs and scratches: thin pale strokes by a fixed list. */
const scuffs = (list, col = '#c9c2b0', op = 0.5) => list.map(([x, y, l, a]) => `<rect x="${x}" y="${y}" width="${l}" height="3" rx="1.5" fill="${col}" opacity="${op}" transform="rotate(${a} ${x} ${y})"/>`).join('');
/** A torn edge along the bottom of a poster: a jagged polygon in the backing colour. */
const torn = (x, y, w, depth, col, seed = 3) => {
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  let d = `M ${x} ${y + depth}`;
  for (let i = 0; i <= 12; i++) d += ` L ${(x + (w * i) / 12).toFixed(1)} ${(y + r() * depth).toFixed(1)}`;
  return `<path d="${d} L ${x + w} ${y + depth} Z" fill="${col}"/>`;
};

/** The subway pointer (Street View of Netaji Subhash Marg, 2025-10): white border, four Hindi lines, the stair
 * pictogram, three English lines; a plumber's sticker on its lower left corner. */
export function signPostSvg({ w = 512, h = 768 } = {}) {
  const blue = '#1d4ea3';
  const hi = ['सुरक्षा हेतु सड़क पार', 'करने के लिए', 'भूमिगत पैदल', 'पारपथ का प्रयोग करें'];
  const en = ['To Safely Cross Road', 'Please Use', 'Subway'];
  const rows = hi.map((t, i) => fitLine('mukta', t, { x: w / 2, y: 92 + i * 58, maxW: 430, size: 52, attrs: `fill="${WHITE}"` }).svg);
  const enRows = en.map((t, i) => fitLine('mukta_b', t, { x: w / 2, y: 610 + i * 46, maxW: 420, size: 44, attrs: `fill="${WHITE}"` }).svg);
  // the pictogram: a white square, a black figure walking down a flight of stairs
  const px = 176; const py = 318; const ps = 160;
  const stairs = `M ${px + 12} ${py + 70} L ${px + 52} ${py + 70} L ${px + 52} ${py + 92} L ${px + 82} ${py + 92} L ${px + 82} ${py + 114} L ${px + 112} ${py + 114} L ${px + 112} ${py + 136} L ${px + 148} ${py + 136}`;
  const figure = `<circle cx="${px + 78}" cy="${py + 34}" r="11" fill="#151515"/>`
    + `<path d="M ${px + 76} ${py + 46} L ${px + 70} ${py + 78} L ${px + 58} ${py + 98} M ${px + 70} ${py + 78} L ${px + 86} ${py + 92} L ${px + 88} ${py + 112} M ${px + 75} ${py + 54} L ${px + 60} ${py + 70} M ${px + 75} ${py + 54} L ${px + 94} ${py + 66}" stroke="#151515" stroke-width="9" stroke-linecap="round" fill="none"/>`;
  const sticker = `<g transform="rotate(-7 52 690)"><rect x="18" y="668" width="128" height="60" fill="#f0d23c"/>`
    + fitLine('hind', 'प्लंबर', { x: 82, y: 694, maxW: 110, size: 26, attrs: 'fill="#b0201b"' }).svg
    + fitLine('oswald', '98110 47265', { x: 82, y: 720, maxW: 116, size: 22, attrs: 'fill="#171717"' }).svg + '</g>';
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${blue}"/>`
    + `<rect x="12" y="12" width="${w - 24}" height="${h - 24}" rx="22" fill="none" stroke="${WHITE}" stroke-width="8"/>`
    + rows.join('') + `<rect x="${px}" y="${py}" width="${ps}" height="${ps}" rx="8" fill="${WHITE}"/>`
    + `<path d="${stairs}" stroke="#151515" stroke-width="8" fill="none"/>` + figure + enRows.join('')
    + sticker + scuffs([[300, 520, 80, -12], [60, 300, 50, 20], [420, 700, 60, 5]]) + grime(0, 0, w, h, 'g1', 0.45));
}

/** Five posters for a pole, each 256 x 384: a coaching ad, a room to let, a plumber's notice, a political greeting
 * (round 2) and a packers and movers bill pasted over an older one; torn at the edges. */
export function polePostersSvg({ w = 1280, h = 384 } = {}) {
  const p1 = `<rect x="0" y="0" width="256" height="384" fill="#f4e04a"/><rect x="0" y="0" width="256" height="84" fill="#c4261d"/>`
    + fitLine('mukta', 'सफलता कोचिंग', { x: 128, y: 62, maxW: 230, size: 50, attrs: `fill="${WHITE}"` }).svg
    + fitLine('anton', 'IIT-JEE • NEET', { x: 128, y: 140, maxW: 230, size: 44, attrs: 'fill="#13306b"' }).svg
    + fitLine('mukta_b', '9वीं से 12वीं', { x: 128, y: 196, maxW: 220, size: 40, attrs: 'fill="#c4261d"' }).svg
    + fitLine('hind', 'नया बैच 1 दिसंबर से', { x: 128, y: 246, maxW: 230, size: 30, attrs: 'fill="#1a1a1a"' }).svg
    + fitLine('oswald', '98184 26530', { x: 128, y: 322, maxW: 220, size: 46, attrs: 'fill="#13306b"' }).svg + torn(0, 352, 256, 32, '#7f7c74', 5);
  const p2 = `<g transform="translate(256 0)"><rect x="0" y="0" width="256" height="384" fill="#f3efe4"/>`
    + fitLine('mukta', 'कमरा किराये पर', { x: 128, y: 70, maxW: 230, size: 48, attrs: 'fill="#16207a"' }).svg
    + fitLine('mukta_b', 'खाली है', { x: 128, y: 136, maxW: 200, size: 48, attrs: 'fill="#c4261d"' }).svg
    + fitLine('hind', '1 कमरा, रसोई, बाथरूम', { x: 128, y: 196, maxW: 230, size: 28, attrs: 'fill="#1a1a1a"' }).svg
    + fitLine('hind', 'कूचा घासीराम', { x: 128, y: 238, maxW: 230, size: 28, attrs: 'fill="#1a1a1a"' }).svg
    + fitLine('oswald', '97170 55302', { x: 128, y: 318, maxW: 220, size: 44, attrs: 'fill="#16207a"' }).svg + torn(0, 0, 256, 26, '#7f7c74', 9)
    + '<rect x="0" y="0" width="256" height="384" fill="#e8dcc0" opacity="0.25"/></g>';
  const p3 = `<g transform="translate(512 0)"><rect x="0" y="0" width="256" height="384" fill="#f7c9d6"/>`
    + fitLine('mukta', 'बिजली • पानी', { x: 128, y: 66, maxW: 230, size: 44, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('mukta', 'प्लंबर', { x: 128, y: 140, maxW: 220, size: 64, attrs: 'fill="#a81f2c"' }).svg
    + fitLine('hind', 'मोटर, टंकी, फिटिंग', { x: 128, y: 200, maxW: 230, size: 30, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('oswald', '99539 11846', { x: 128, y: 290, maxW: 220, size: 46, attrs: 'fill="#1b1b1b"' }).svg
    + torn(0, 340, 256, 44, '#7f7c74', 13) + '</g>';
  const p4 = `<g transform="translate(768 0)"><rect x="0" y="0" width="256" height="384" fill="#f2f0ea"/><rect x="0" y="0" width="256" height="70" fill="#f07c1a"/>`
    + `<rect x="0" y="314" width="256" height="70" fill="#1f7a3a"/><circle cx="128" cy="170" r="62" fill="#c9b79a"/><circle cx="128" cy="150" r="30" fill="#6e4c36"/>`
    + `<rect x="78" y="182" width="100" height="50" rx="20" fill="#f4f1e8"/>`
    + fitLine('mukta_b', 'हार्दिक शुभकामनाएँ', { x: 128, y: 50, maxW: 236, size: 38, attrs: `fill="${WHITE}"` }).svg
    + fitLine('mukta', 'छठ पूजा की', { x: 128, y: 272, maxW: 230, size: 34, attrs: 'fill="#b5201b"' }).svg
    + fitLine('hind', 'निवेदक: वार्ड 79', { x: 128, y: 360, maxW: 230, size: 28, attrs: `fill="${WHITE}"` }).svg
    + torn(0, 346, 256, 38, '#7f7c74', 17) + '<rect x="0" y="0" width="256" height="384" fill="#efe3c4" opacity="0.3"/></g>';
  const p5 = `<g transform="translate(1024 0)"><rect x="0" y="0" width="256" height="384" fill="#5d7fae"/>`
    + `<rect x="0" y="120" width="256" height="264" fill="#fff6b0"/>`
    + fitLine('anton', 'PACKERS', { x: 128, y: 58, maxW: 230, size: 52, attrs: `fill="${WHITE}"` }).svg
    + fitLine('anton', '& MOVERS', { x: 128, y: 108, maxW: 230, size: 40, attrs: 'fill="#ffd23a"' }).svg
    + fitLine('mukta_b', 'घर का सामान', { x: 128, y: 172, maxW: 230, size: 40, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('hind', 'दिल्ली से पूरे भारत', { x: 128, y: 222, maxW: 230, size: 30, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('oswald', '88000 41297', { x: 128, y: 300, maxW: 220, size: 46, attrs: 'fill="#b5201b"' }).svg
    + torn(0, 330, 256, 54, '#c7c0ae', 21) + '</g>';
  return svg(w, h, p1 + p2 + p3 + p4 + p5 + scuffs([[40, 260, 120, 8], [330, 120, 90, -6], [600, 230, 70, 14], [860, 300, 80, -9], [1100, 160, 100, 4]], '#ffffff', 0.35) + grime(0, 0, w, h, 'g2', 0.5));
}

/** The feeder pillar's face pieces (each 256 x 256): the danger plate, the stencil, an electrician's sticker. */
export function electricBoxSvg({ w = 768, h = 256 } = {}) {
  const skull = '<g transform="translate(128 106)"><circle cx="0" cy="-8" r="26" fill="#b5201b"/><rect x="-14" y="10" width="28" height="18" rx="4" fill="#b5201b"/>'
    + '<circle cx="-10" cy="-10" r="7" fill="#f2efe6"/><circle cx="10" cy="-10" r="7" fill="#f2efe6"/>'
    + '<path d="M -50 30 L 50 54 M -50 54 L 50 30" stroke="#b5201b" stroke-width="12" stroke-linecap="round"/></g>';
  const plate = `<rect x="6" y="6" width="244" height="244" rx="10" fill="#f2efe6" stroke="#b5201b" stroke-width="8"/>`
    + fitLine('mukta', 'खतरा', { x: 128, y: 64, maxW: 200, size: 56, attrs: 'fill="#b5201b"' }).svg + skull
    + fitLine('anton', 'DANGER', { x: 128, y: 212, maxW: 200, size: 40, attrs: 'fill="#b5201b"' }).svg
    + fitLine('hind', '440 वोल्ट', { x: 128, y: 240, maxW: 180, size: 26, attrs: 'fill="#1b1b1b"' }).svg;
  const sten = '<g transform="translate(256 0)"><rect width="256" height="256" fill="#6f7a74"/>'
    + fitLine('anton', 'FP-12', { x: 128, y: 120, maxW: 220, size: 96, attrs: 'fill="#e8e4d4" opacity="0.85"' }).svg
    + fitLine('mukta_b', 'फीडर पिलर 415 V', { x: 128, y: 196, maxW: 230, size: 40, attrs: 'fill="#e8e4d4" opacity="0.8"' }).svg + '</g>';
  const stick = '<g transform="translate(512 0)"><rect width="256" height="256" fill="#ffe34d"/><rect y="0" width="256" height="70" fill="#1e44a0"/>'
    + fitLine('mukta', 'बिजली मिस्त्री', { x: 128, y: 52, maxW: 230, size: 44, attrs: `fill="${WHITE}"` }).svg
    + fitLine('hind', 'वायरिंग • इन्वर्टर • मीटर', { x: 128, y: 120, maxW: 230, size: 28, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('oswald', '98731 60294', { x: 128, y: 196, maxW: 220, size: 50, attrs: 'fill="#b5201b"' }).svg + torn(0, 226, 256, 30, '#6f7a74', 21) + '</g>';
  return svg(w, h, plate + sten + stick + scuffs([[30, 150, 70, 10], [300, 60, 120, -4], [560, 140, 90, 6]]) + grime(0, 0, w, h, 'g3', 0.5));
}

/** The twin bin's front panels (each 512 x 512, a 0.3 by 0.3 m panel; "Delhi Purana Kila - bin", 2015, the yellow
 * Swachh Bharat panel of Delhi's moulded bins; owner 2026-11-20, Delhi only): the corporation's name, the spectacles,
 * the waste in Hindi and English on the bin's colour; wet on green, dry on blue. */
export function dustbinSvg({ w = 512, h = 1024 } = {}) {
  const panel = (y, col, hi, en) => `<rect x="0" y="${y}" width="${w}" height="512" fill="#f2d43c"/>`
    + `<path d="M 0 ${y} L 110 ${y} L 40 ${y + 512} L 0 ${y + 512} Z" fill="${col}"/>`
    + fitLine('mukta_b', 'दिल्ली नगर निगम', { x: 290, y: y + 70, maxW: 380, size: 52, attrs: 'fill="#1b1b1b"' }).svg
    + `<g transform="translate(290 ${y + 165})" fill="none" stroke="#1b1b1b" stroke-width="7"><circle cx="-62" cy="0" r="46"/><circle cx="62" cy="0" r="46"/>`
    + '<path d="M -16 -6 Q 0 -22 16 -6 M -108 -8 L -150 -30 M 108 -8 L 150 -30"/></g>'
    + fitLine('mukta', 'स्वच्छ', { x: 228, y: y + 178, maxW: 70, size: 30, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('mukta', 'भारत', { x: 352, y: y + 178, maxW: 70, size: 30, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('hind', 'एक कदम स्वच्छता की ओर', { x: 290, y: y + 250, maxW: 360, size: 34, attrs: 'fill="#3a3a3a"' }).svg
    + `<rect x="90" y="${y + 290}" width="400" height="190" rx="14" fill="${col}"/>`
    + fitLine('mukta_b', hi, { x: 290, y: y + 375, maxW: 360, size: 78, attrs: `fill="${WHITE}"` }).svg
    + fitLine('anton', en, { x: 290, y: y + 455, maxW: 340, size: 56, attrs: `fill="${WHITE}"`, track: 3 }).svg;
  return svg(w, h, panel(0, '#2e8a3e', 'गीला कचरा', 'WET WASTE') + panel(512, '#1f63b5', 'सूखा कचरा', 'DRY WASTE')
    + scuffs([[120, 120, 160, 4], [300, 500, 130, -5], [160, 760, 90, 9], [380, 930, 120, -3]], '#e7e2d4', 0.45) + grime(0, 0, w, 512, 'g4', 0.35) + grime(0, 512, w, 512, 'g4b', 0.35));
}

/** The tea stall's board: yellow tin, red name, the goods and the number (Old Delhi chai stalls, 2019 to 2026). */
export function teaBoardSvg({ w = 1024, h = 512 } = {}) {
  // (P2-160 round 2) soot climbing from the stove over the board's west end (the reader's right), and under the board
  // (y 384..512) the price painted by hand on the blue tin front of the counter, 1.0 x 0.25 m
  const soot = '<defs><radialGradient id="soot" cx="0.5" cy="1" r="0.9"><stop offset="0" stop-color="#140f0b" stop-opacity="0.85"/><stop offset="0.55" stop-color="#2a2018" stop-opacity="0.45"/><stop offset="1" stop-color="#2a2018" stop-opacity="0"/></radialGradient></defs>'
    + '<clipPath id="sootc"><rect width="1024" height="384"/></clipPath><g clip-path="url(#sootc)"><ellipse cx="850" cy="384" rx="210" ry="300" fill="url(#soot)"/><ellipse cx="900" cy="384" rx="90" ry="200" fill="url(#soot)"/></g>';
  const price = `<rect x="0" y="384" width="${w}" height="128" fill="#2f5f8c"/>`
    + fitLine('mukta_b', 'कड़क चाय ₹10', { x: 340, y: 470, maxW: 560, size: 86, attrs: 'fill="#f4efe0" opacity="0.9"' }).svg
    + fitLine('oswald', 'SPECIAL ₹15', { x: 820, y: 466, maxW: 300, size: 58, attrs: 'fill="#f0c531" opacity="0.9"' }).svg
    + '<rect x="0" y="490" width="1024" height="22" fill="#3a2a1a" opacity="0.35"/>' + scuffs([[80, 420, 120, 3], [600, 430, 90, -6], [900, 500, 70, 2]], '#cfd8e0', 0.45);
  return svg(w, h, price + `<rect width="${w}" height="384" fill="#f0c531"/><rect x="10" y="10" width="${w - 20}" height="364" fill="none" stroke="#b42318" stroke-width="10"/>`
    + fitLine('mukta', 'राजू टी स्टॉल', { x: w / 2, y: 150, maxW: 900, size: 140, attrs: 'fill="#b42318"', stroke: '#5a1008', strokePx: 6 }).svg
    + fitLine('mukta_b', 'चाय • कॉफ़ी • बिस्कुट • मठरी', { x: w / 2, y: 250, maxW: 880, size: 70, attrs: 'fill="#1d2f6b"' }).svg
    + fitLine('oswald', 'Mob. 98112 34567', { x: w / 2, y: 340, maxW: 600, size: 62, attrs: 'fill="#1b1b1b"' }).svg
    + scuffs([[120, 60, 140, 6], [700, 300, 160, -3], [420, 200, 80, 12]], '#fff7d6', 0.5)
    + '<rect x="0" y="0" width="1024" height="90" fill="#2b2118" opacity="0.18"/>' + grime(0, 0, w, 384, 'g5', 0.4) + soot);
}

/** A seeded heap of round produce in a cell: dark gaps between the pieces, each piece shaded from the top left with a
 * rim in shadow, sizes and tints drawn from the lists. `piece(x, y, r, tint, k)` draws one piece. */
const heapCell = (x0, y0, w, h, seed, rMin, rMax, gap, piece) => {
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  let out = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${gap}"/>`;
  const step = (rMin + rMax) * 0.92;
  let k = 0;
  for (let y = y0 - rMax * 0.5, row = 0; y < y0 + h + rMax; y += step * 0.86, row++) {
    for (let x = x0 - rMax + (row % 2) * step * 0.5; x < x0 + w + rMax; x += step) {
      const rr = rMin + r() * (rMax - rMin);
      out += piece(x + (r() - 0.5) * step * 0.3, y + (r() - 0.5) * step * 0.3, rr, r(), k++);
    }
  }
  return `<g><clipPath id="hc${seed}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#hc${seed})">${out}</g></g>`;
};

/** The pavement stall's goods (P2-160 round 2; critic: "the goods read as toy paper squares at 2 m"; the fruit and
 * vegetable stalls of Netaji Subhash Marg and Chandni Chowk, Street View 2025-10): a heap of kinnow (orange, dimpled,
 * a green stalk end here and there), a heap of red onions (papery pink to purple skins with streaks and dry tops), a
 * heap of potatoes (dusty brown, eyes), the slats of a wooden crate (rough boards, nail heads, a stencilled mark) and
 * eight sachet packets (masala and namkeen: printed film with a crimped silver seal top and bottom, a window, the
 * name in Hindi and a price). Laid out: kinnow 0..512 x 0..512, onion 512..1024 x 0..512, potato 0..512 x 512..768,
 * crate slats 0..512 x 768..1024, packets 512..1024 x 512..1024 (4 across, 2 down, 128 x 256 each). */
export function stallGoodsSvg({ w = 1024, h = 1024 } = {}) {
  const grad = `<defs>
    <radialGradient id="kin" cx="0.36" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffc36a"/><stop offset="0.45" stop-color="#f08a1c"/><stop offset="0.85" stop-color="#b9560c"/><stop offset="1" stop-color="#6e2f08"/></radialGradient>
    <radialGradient id="oni" cx="0.38" cy="0.3" r="0.78"><stop offset="0" stop-color="#e6a9b4"/><stop offset="0.4" stop-color="#b54a6a"/><stop offset="0.85" stop-color="#6e2240"/><stop offset="1" stop-color="#3a1020"/></radialGradient>
    <radialGradient id="pot" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="#d9b98a"/><stop offset="0.5" stop-color="#a8804e"/><stop offset="0.9" stop-color="#6b4a28"/><stop offset="1" stop-color="#3e2a16"/></radialGradient>
  </defs>`;
  const kinnow = heapCell(0, 0, 512, 512, 11, 30, 38, '#3a2410', (x, y, r, t) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#kin)"/>`
    + `<circle cx="${(x - r * 0.3).toFixed(1)}" cy="${(y - r * 0.35).toFixed(1)}" r="${(r * 0.18).toFixed(1)}" fill="#fff1c8" opacity="0.45"/>`
    + (t < 0.3 ? `<circle cx="${(x + r * 0.15).toFixed(1)}" cy="${(y - r * 0.1).toFixed(1)}" r="${(r * 0.1).toFixed(1)}" fill="#4f6b22"/>` : '')
    + (t > 0.9 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#8a9a2a" opacity="0.2"/>` : '')
    + `<path d="M ${(x + r * 0.95).toFixed(1)} ${(y - r * 0.2).toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(x - r * 0.3).toFixed(1)} ${(y + r * 0.95).toFixed(1)} A ${(r * 1.1).toFixed(1)} ${(r * 1.1).toFixed(1)} 0 0 0 ${(x + r * 0.95).toFixed(1)} ${(y - r * 0.2).toFixed(1)} Z" fill="#5a2406" opacity="0.45"/>`);
  const onion = heapCell(512, 0, 512, 512, 17, 26, 34, '#2a1410', (x, y, r, t) => {
    const a = (t * 70 - 35).toFixed(0);
    return `<g transform="rotate(${a} ${x.toFixed(1)} ${y.toFixed(1)})"><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * 0.88).toFixed(1)}" fill="url(#oni)"/>`
      + `<path d="M ${(x - r * 0.6).toFixed(1)} ${(y - r * 0.4).toFixed(1)} Q ${x.toFixed(1)} ${(y + r * 0.2).toFixed(1)} ${(x + r * 0.55).toFixed(1)} ${(y - r * 0.5).toFixed(1)}" stroke="#f3cfd2" stroke-width="1.6" fill="none" opacity="0.5"/>`
      + `<path d="M ${(x - r * 0.4).toFixed(1)} ${(y + r * 0.1).toFixed(1)} Q ${x.toFixed(1)} ${(y + r * 0.6).toFixed(1)} ${(x + r * 0.5).toFixed(1)} ${(y + r * 0.05).toFixed(1)}" stroke="#4a1428" stroke-width="1.4" fill="none" opacity="0.5"/>`
      + `<path d="M ${(x + r * 0.7).toFixed(1)} ${(y - r * 0.55).toFixed(1)} l ${(r * 0.18).toFixed(1)} ${(-r * 0.14).toFixed(1)}" stroke="#c9a77a" stroke-width="3" opacity="0.9"/>`
      + `<path d="M ${(x + r * 0.9).toFixed(1)} ${(y - r * 0.1).toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(x - r * 0.4).toFixed(1)} ${(y + r * 0.8).toFixed(1)} A ${(r * 1.1).toFixed(1)} ${(r * 1.1).toFixed(1)} 0 0 0 ${(x + r * 0.9).toFixed(1)} ${(y - r * 0.1).toFixed(1)} Z" fill="#200810" opacity="0.4"/>`
      + (t > 0.7 ? `<ellipse cx="${(x - r * 0.1).toFixed(1)}" cy="${(y + r * 0.2).toFixed(1)}" rx="${(r * 0.5).toFixed(1)}" ry="${(r * 0.3).toFixed(1)}" fill="#e8c9a8" opacity="0.5"/>` : '') + '</g>';
  });
  const potato = heapCell(0, 512, 512, 256, 23, 24, 34, '#2e2216', (x, y, r, t) => {
    const a = (t * 160).toFixed(0);
    return `<g transform="rotate(${a} ${x.toFixed(1)} ${y.toFixed(1)})"><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 1.15).toFixed(1)}" ry="${(r * 0.8).toFixed(1)}" fill="url(#pot)"/>`
      + `<circle cx="${(x + r * 0.3).toFixed(1)}" cy="${(y - r * 0.1).toFixed(1)}" r="2.2" fill="#4a3018"/><circle cx="${(x - r * 0.4).toFixed(1)}" cy="${(y + r * 0.2).toFixed(1)}" r="1.8" fill="#4a3018"/>`
      + `<ellipse cx="${x.toFixed(1)}" cy="${(y + r * 0.3).toFixed(1)}" rx="${(r * 0.9).toFixed(1)}" ry="${(r * 0.35).toFixed(1)}" fill="#8a7458" opacity="0.35"/></g>`;
  });
  // the crate's slats: three rough boards with dark gaps, grain, nail heads, a stencilled mark
  let crate = '<rect x="0" y="768" width="512" height="256" fill="#1e1610"/>';
  const boards = ['#9c7a52', '#a8875c', '#8f6f49'];
  for (let i = 0; i < 3; i++) {
    const y = 776 + i * 82;
    crate += `<rect x="0" y="${y}" width="512" height="68" fill="${boards[i]}"/>`;
    for (let g = 0; g < 7; g++) crate += `<rect x="0" y="${y + 6 + g * 9}" width="512" height="1.5" fill="#5e4428" opacity="${(0.25 + 0.1 * (g % 3)).toFixed(2)}"/>`;
    crate += `<circle cx="22" cy="${y + 34}" r="4" fill="#3a3a38"/><circle cx="490" cy="${y + 34}" r="4" fill="#3a3a38"/>`;
    crate += `<rect x="0" y="${y + 60}" width="512" height="8" fill="#4a3620" opacity="0.4"/>`;
  }
  crate += fitLine('oswald', 'NASIK  A-1', { x: 256, y: 878, maxW: 300, size: 54, attrs: 'fill="#2a2a6a" opacity="0.6"' }).svg
    + '<rect x="0" y="960" width="512" height="64" fill="#5a4a36" opacity="0.3"/>';
  // the packets: printed film, a window over the goods, the name, a price, the crimped seals
  const packs = [['#c8261d', '#f6c81e', 'गरम मसाला', '₹10'], ['#f2c21b', '#b8221a', 'नमकीन', '₹5'], ['#2f7d3a', '#f4efe0', 'चाट मसाला', '₹10'],
    ['#e8701a', '#ffffff', 'भुजिया', '₹5'], ['#1f4f9e', '#f6c81e', 'हल्दी', '₹10'], ['#7a1f5c', '#f4efe0', 'कसूरी मेथी', '₹10'],
    ['#d9a21a', '#7a1a10', 'मठरी', '₹5'], ['#b3261e', '#ffffff', 'लाल मिर्च', '₹10']];
  let packets = '';
  packs.forEach(([bg, fg, name, price], i) => {
    const x = 512 + (i % 4) * 128;
    const y = 512 + Math.floor(i / 4) * 256;
    packets += `<g><rect x="${x}" y="${y}" width="128" height="256" fill="${bg}"/>`
      + `<rect x="${x}" y="${y}" width="128" height="22" fill="#c9cccf"/><rect x="${x}" y="${y + 234}" width="128" height="22" fill="#c9cccf"/>`;
    for (let c = 0; c < 16; c++) packets += `<rect x="${x + c * 8}" y="${y}" width="3" height="22" fill="#8d9195"/><rect x="${x + c * 8}" y="${y + 234}" width="3" height="22" fill="#8d9195"/>`;
    packets += `<ellipse cx="${x + 64}" cy="${y + 150}" rx="40" ry="34" fill="${i % 2 ? '#e8b04a' : '#a8361c'}"/><ellipse cx="${x + 64}" cy="${y + 150}" rx="40" ry="34" fill="#ffffff" opacity="0.18"/>`
      + fitLine('mukta_b', name, { x: x + 64, y: y + 84, maxW: 112, size: 34, attrs: `fill="${fg}"` }).svg
      + fitLine('oswald', price, { x: x + 64, y: y + 220, maxW: 60, size: 26, attrs: `fill="${fg}"` }).svg
      + `<rect x="${x + 6}" y="${y + 24}" width="6" height="208" fill="#ffffff" opacity="0.22"/><rect x="${x + 116}" y="${y + 24}" width="6" height="208" fill="#000000" opacity="0.18"/></g>`;
  });
  return svg(w, h, grad + kinnow + onion + potato + crate + packets + grime(512, 512, 512, 512, 'g9', 0.22));
}

/** The Delhi Police booth's faces (owner 2026-11-20, rebuilt from the Ajmeri Gate photo), 1024 x 1024: the tin board
 * (1024 x 192, 1.48 x 0.26 m: the badge, दिल्ली पुलिस over DELHI POLICE, red and blue stripes), three posters (each 341 x
 * 384: a missing person notice, a tenant verification notice, a cyber fraud warning) and the 112 sticker (256 x 256). */
export function policeBoothSvg({ w = 1024, h = 1024 } = {}) {
  const blue = '#1b3d8f';
  const red = '#c4261d';
  const board = `<rect x="0" y="0" width="${w}" height="192" fill="#f1efe8"/><rect y="0" width="${w}" height="14" fill="${red}"/><rect y="178" width="${w}" height="14" fill="${blue}"/>`
    + `<circle cx="96" cy="96" r="66" fill="${blue}"/><circle cx="96" cy="96" r="50" fill="#e9c24a"/><path d="M 96 62 L 105 88 L 132 88 L 110 104 L 118 130 L 96 114 L 74 130 L 82 104 L 60 88 L 87 88 Z" fill="${red}"/>`
    + fitLine('mukta_b', 'दिल्ली पुलिस', { x: 580, y: 92, maxW: 760, size: 82, attrs: `fill="${red}"` }).svg
    + fitLine('anton', 'DELHI POLICE', { x: 580, y: 160, maxW: 700, size: 58, attrs: `fill="${blue}"`, track: 6 }).svg;
  const poster = (x, bg, lines, seed) => `<g transform="translate(${x} 192)"><rect width="341" height="384" fill="${bg}"/>`
    + lines.map(([font, t, y, size, col]) => fitLine(font, t, { x: 170, y, maxW: 310, size, attrs: `fill="${col}"` }).svg).join('')
    + torn(0, 340, 341, 44, '#7f7c74', seed) + '</g>';
  const p1 = poster(0, '#f4f1e6', [['mukta_b', 'गुमशुदा की तलाश', 60, 42, red], ['hind', 'नाम: राहुल, उम्र 14 वर्ष', 220, 28, '#1b1b1b'], ['hind', 'सूचना दें: थाना कमला मार्केट', 270, 26, '#1b1b1b'], ['oswald', '011-23233544', 320, 36, blue]], 31)
    + '<rect x="110" y="84" width="120" height="104" fill="#9a8f80"/><circle cx="170" cy="122" r="26" fill="#6e5a48"/>';
  const p2 = poster(341, '#fff3c4', [['mukta_b', 'किरायेदार सत्यापन', 70, 40, blue], ['hind', 'मकान मालिक ध्यान दें', 140, 30, '#1b1b1b'], ['hind', 'नौकर और किरायेदार का', 190, 28, '#1b1b1b'], ['hind', 'पुलिस सत्यापन ज़रूरी है', 236, 28, '#1b1b1b'], ['anton', 'DELHI POLICE', 300, 36, red]], 37);
  const p3 = poster(682, '#dbe6f4', [['anton', 'CYBER FRAUD?', 70, 44, red], ['mukta', 'OTP किसी को न बताएँ', 150, 34, '#1b1b1b'], ['oswald', 'DIAL 1930', 240, 64, blue], ['hind', 'साइबर हेल्पलाइन', 300, 30, '#1b1b1b']], 41);
  const sticker = `<g transform="translate(512 576)"><rect width="256" height="256" rx="18" fill="${red}"/><rect x="14" y="14" width="228" height="228" rx="12" fill="none" stroke="#f1efe8" stroke-width="6"/>`
    + fitLine('anton', '112', { x: 128, y: 150, maxW: 200, size: 120, attrs: 'fill="#f1efe8"' }).svg
    + fitLine('mukta_b', 'आपातकाल में डायल करें', { x: 128, y: 210, maxW: 210, size: 26, attrs: 'fill="#f1efe8"' }).svg + '</g>';
  return svg(w, h, board + p1 + p2 + p3 + sticker
    + scuffs([[150, 60, 200, 3], [600, 120, 160, -4], [300, 470, 120, 7], [560, 700, 90, 12]], '#ffffff', 0.35) + grime(0, 0, w, 192, 'g6', 0.4));
}

/** The DTC shelter: the name board (2048 x 300), an ad (576 x 724), the route list (524 x 724) and a second ad
 * (948 x 724). */
export function busStopSvg({ w = 2048, h = 1024 } = {}) {
  const green = '#1f6b45';
  const board = `<rect width="${w}" height="300" fill="${green}"/><rect x="14" y="14" width="${w - 28}" height="272" fill="none" stroke="${WHITE}" stroke-width="8"/>`
    + '<rect x="40" y="50" width="200" height="200" rx="20" fill="#f1efe8"/><path d="M 80 220 L 80 110 Q 80 80 110 80 L 170 80 Q 200 80 200 110 L 200 220 Z M 95 110 L 185 110 L 185 160 L 95 160 Z" fill="' + green + '" fill-rule="evenodd"/>'
    + '<circle cx="105" cy="200" r="10" fill="#f1efe8"/><circle cx="175" cy="200" r="10" fill="#f1efe8"/>'
    + fitLine('mukta', 'बस स्टॉप   चाँदनी चौक', { x: 1100, y: 140, maxW: 1600, size: 110, attrs: `fill="${WHITE}"` }).svg
    + fitLine('anton', 'BUS STOP   CHANDNI CHOWK', { x: 1100, y: 256, maxW: 1600, size: 96, attrs: `fill="${WHITE}"`, track: 8 }).svg;
  const ad1 = '<g transform="translate(0 300)"><rect width="576" height="724" fill="#0d4f8c"/><rect y="520" width="576" height="204" fill="#f3c623"/>'
    + '<circle cx="288" cy="250" r="150" fill="#ffffff" opacity="0.92"/><circle cx="288" cy="250" r="110" fill="#e43d30"/>'
    + fitLine('anton', 'SUPER SALE', { x: 288, y: 120, maxW: 520, size: 90, attrs: `fill="${WHITE}"` }).svg
    + fitLine('anton', '50%', { x: 288, y: 290, maxW: 200, size: 120, attrs: `fill="${WHITE}"` }).svg
    + fitLine('mukta', 'शादी का हर सामान', { x: 288, y: 470, maxW: 520, size: 60, attrs: `fill="${WHITE}"` }).svg
    + fitLine('mukta_b', 'कटरा नील, चाँदनी चौक', { x: 288, y: 600, maxW: 520, size: 58, attrs: 'fill="#0d4f8c"' }).svg
    + fitLine('oswald', '011 2327 4410', { x: 288, y: 682, maxW: 480, size: 56, attrs: 'fill="#1b1b1b"' }).svg + '</g>';
  const routes = ['19', '31', '116', '118', '201', '231', '415', '429'];
  const list = `<g transform="translate(576 300)"><rect width="524" height="724" fill="#f1efe8"/><rect width="524" height="110" fill="${green}"/>`
    + fitLine('mukta_b', 'रूट नं. / ROUTE NO.', { x: 262, y: 76, maxW: 480, size: 52, attrs: `fill="${WHITE}"` }).svg
    + routes.map((r, i) => `<rect x="${i % 2 ? 282 : 40}" y="${150 + Math.floor(i / 2) * 130}" width="200" height="100" rx="10" fill="${['#c4261d', green][i % 2]}"/>`
      + fitLine('anton', r, { x: (i % 2 ? 282 : 40) + 100, y: 232 + Math.floor(i / 2) * 130, maxW: 170, size: 80, attrs: `fill="${WHITE}"` }).svg).join('') + '</g>';
  const ad2 = '<g transform="translate(1100 300)"><rect width="948" height="724" fill="#f7f3ea"/><rect width="948" height="160" fill="#7a1fa2"/>'
    + fitLine('anton', 'GYAN COACHING', { x: 474, y: 118, maxW: 880, size: 100, attrs: `fill="${WHITE}"`, track: 4 }).svg
    + fitLine('mukta', 'प्रतियोगी परीक्षा की तैयारी', { x: 474, y: 280, maxW: 860, size: 80, attrs: 'fill="#7a1fa2"' }).svg
    + fitLine('anton', 'SSC  •  BANK  •  CUET', { x: 474, y: 400, maxW: 860, size: 86, attrs: 'fill="#1b1b1b"' }).svg
    + '<rect x="60" y="460" width="828" height="150" rx="20" fill="#f3c623"/>'
    + fitLine('mukta', 'डेमो क्लास फ्री', { x: 474, y: 565, maxW: 760, size: 90, attrs: 'fill="#b5201b"' }).svg
    + fitLine('oswald', '98101 77245  •  Daryaganj', { x: 474, y: 690, maxW: 860, size: 60, attrs: 'fill="#1b1b1b"' }).svg + '</g>';
  return svg(w, h, board + ad1 + list + ad2 + scuffs([[300, 900, 200, 4], [1400, 520, 260, -3], [700, 700, 120, 8], [1800, 960, 150, 2]], '#ffffff', 0.4)
    + grime(0, 300, w, 724, 'g7', 0.45) + grime(0, 0, w, 300, 'g8', 0.3));
}

/** The billboard's last flex (round 2, critic: "a flat smooth poster"): what is left laced to the frame, 4.1 by 2.05 m
 * at 500 px a metre. A jeweller's ad (Hindi and English, a necklace, the number), sun faded to off white with its reds
 * gone pink; rust run down from every lacing hook of the top chord, bird droppings under it, soot and dust in the lower
 * part, the eyelets along the top edge, a crease where it was folded. The geometry tears it (billboard_scaffold.gd). */
export function billboardFlexSvg({ w = 2048, h = 1024 } = {}) {
  let seed = 156;
  const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const red = '#c4706a';
  const gold = '#c9a75a';
  let body = `<rect width="${w}" height="${h}" fill="#e9e3d3"/><rect width="${w}" height="250" fill="${red}"/>`
    + `<rect y="250" width="${w}" height="14" fill="#d8b46a"/>`
    + fitLine('mukta_b', 'राजधानी ज्वैलर्स', { x: 1180, y: 190, maxW: 1500, size: 170, attrs: 'fill="#f4ecd8"' }).svg
    + fitLine('anton', 'RAJDHANI JEWELLERS', { x: 1260, y: 420, maxW: 1300, size: 120, attrs: 'fill="#7a3a3a"' }).svg
    + fitLine('mukta', 'शादी का सोना • हॉलमार्क गहने', { x: 1260, y: 560, maxW: 1300, size: 92, attrs: 'fill="#8a5a3a"' }).svg
    + fitLine('oswald', 'DARYAGANJ  •  98110 63417', { x: 1260, y: 720, maxW: 1300, size: 96, attrs: 'fill="#5a3a3a"' }).svg;
  // the necklace: a chain of beads in an arc, a pendant
  for (let k = 0; k <= 22; k++) {
    const a = Math.PI * (0.12 + 0.76 * (k / 22));
    const x = 320 + Math.cos(a) * 230; const y = 330 + Math.sin(a) * 260;
    body += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k % 2 ? 16 : 22}" fill="${gold}" stroke="#9a7a3a" stroke-width="4"/>`;
  }
  body += `<path d="M 320 600 L 270 680 L 320 790 L 370 680 Z" fill="#b5524c" stroke="${gold}" stroke-width="12"/>`;
  // sun fade: the top bleached most
  body += `<defs><linearGradient id="bf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.42"/><stop offset="0.6" stop-color="#ffffff" stop-opacity="0.18"/><stop offset="1" stop-color="#7a6a50" stop-opacity="0.3"/></linearGradient>`
    + '<linearGradient id="rs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6e3a1c" stop-opacity="0.75"/><stop offset="1" stop-color="#7a4a2a" stop-opacity="0"/></linearGradient></defs>'
    + `<rect width="${w}" height="${h}" fill="url(#bf)"/>`;
  // rust run from each lacing hook (every 0.5 m), eyelets along the top, bird droppings under the chord
  for (let k = 0; k < 9; k++) {
    const x = 60 + k * 248 + (r() - 0.5) * 40;
    const len = 160 + r() * 320;
    body += `<rect x="${(x - 5).toFixed(0)}" y="18" width="${(8 + r() * 10).toFixed(0)}" height="${len.toFixed(0)}" rx="5" fill="url(#rs)"/>`;
    body += `<circle cx="${x.toFixed(0)}" cy="22" r="11" fill="none" stroke="#6b6660" stroke-width="5"/>`;
  }
  for (let k = 0; k < 14; k++) {
    const x = r() * w; const y = 30 + r() * 90; const s = 6 + r() * 12;
    body += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(1)}" fill="#f4f2ea" opacity="0.9"/>`
      + `<rect x="${(x - 2).toFixed(0)}" y="${y.toFixed(0)}" width="4" height="${(20 + r() * 50).toFixed(0)}" fill="#e8e4d8" opacity="0.7"/>`;
  }
  // soot and road dust from below, a fold crease across
  body += `<rect y="${h * 0.55}" width="${w}" height="${h * 0.45}" fill="#5a5040" opacity="0.16"/>`
    + `<rect y="512" width="${w}" height="6" fill="#ffffff" opacity="0.35"/><rect y="518" width="${w}" height="4" fill="#6a5a48" opacity="0.25"/>`;
  // drawn on a 2048 x 1024 board, rasterised at 2112 x 1056 (515 px a metre across the 4.1 m)
  return svg(w, h, body + scuffs([[300, 900, 220, 3], [1500, 860, 160, -4], [900, 640, 120, 8], [1800, 300, 140, -2]], '#ffffff', 0.4))
    .replace(`width="${w}" height="${h}" viewBox`, `width="${Math.round(w * 1.03125)}" height="${Math.round(h * 1.03125)}" viewBox`);
}

/** (P2-348) The Chowk kiosk's stock, 1024 x 1024 (the critic at P2-313: plain coloured cuboids and octagon jars, no
 * print, label or lid). An Old Delhi paan and general kiosk as in the dated Chowk photos (2019 to 2026): biscuit, rusk,
 * tea, soap and toothpaste cartons, chips pillow packs on a string, sachet strips hanging from the lintel, toffee jars
 * on the ledge, soft drink and water bottles, the day's papers and a price card. Invented names in the trade's own
 * scripts (Hindi first, English on the packets that carry it), never a real brand. Laid out (px):
 *   box fronts      8 cells 128 x 192 at y 0..192
 *   pillow packs    8 cells 128 x 192 at y 192..384
 *   sachet strips   8 strips 64 x 512 at x 0..512, y 384..896 (8 sachets of 64 x 64 each)
 *   jar contents    4 cells 128 x 256 at x 512..1024, y 384..640
 *   bottle labels   4 cells 128 x 128 at x 512..1024, y 640..768
 *   papers, price   256 x 128 each at x 512..768 and 768..1024, y 768..896
 *   box sides       8 cells 128 x 128 at y 896..1024 (the same box's side print: small text, a barcode) */
export const KIOSK_BOXES = [['#f1c64a', '#b3221a', 'ग्लूकोज़', 'BISCUITS', '₹10'], ['#1d2f6b', '#f0e6d0', 'क्रीम', 'CREAM', '₹20'],
  ['#b3261e', '#f6d47a', 'रस्क', 'TOAST', '₹30'], ['#7a1416', '#e8c060', 'चाय पत्ती', 'STRONG', '₹50'], ['#1f7a3a', '#f4efe0', 'नीम साबुन', 'SOAP', '₹25'],
  ['#efeee8', '#c4261d', 'दंत मंजन', 'DANT', '₹15'], ['#5b2a7a', '#f2a03a', 'अगरबत्ती', 'ROSE', '₹10'], ['#e36a1a', '#fff3d0', 'नमकीन', 'MIXTURE', '₹20']];
export function kioskStockSvg({ w = 1024, h = 1024 } = {}) {
  let out = `<rect width="${w}" height="${h}" fill="#4a4038"/>`;
  // the box fronts: the name over a picture of the goods, a band, the price in a burst
  KIOSK_BOXES.forEach(([bg, fg, hi, en, price], i) => {
    const x = i * 128;
    out += `<g><rect x="${x}" y="0" width="128" height="192" fill="${bg}"/>`
      + `<rect x="${x}" y="120" width="128" height="26" fill="${fg}" opacity="0.85"/>`
      + fitLine('mukta_b', hi, { x: x + 64, y: 44, maxW: 112, size: 34, attrs: `fill="${fg}"` }).svg
      + fitLine('anton', en, { x: x + 64, y: 141, maxW: 104, size: 22, attrs: `fill="${bg}"`, track: 2 }).svg
      + (i % 3 === 0 ? `<ellipse cx="${x + 46}" cy="90" rx="30" ry="22" fill="#d9a560"/><ellipse cx="${x + 70}" cy="94" rx="30" ry="22" fill="#c98f48"/>`
        + `<circle cx="${x + 60}" cy="88" r="2.5" fill="#8a5a28"/><circle cx="${x + 76}" cy="96" r="2.5" fill="#8a5a28"/>`
        : i % 3 === 1 ? `<circle cx="${x + 64}" cy="88" r="28" fill="${fg}" opacity="0.9"/><circle cx="${x + 64}" cy="88" r="18" fill="${bg}" opacity="0.5"/>`
          : `<path d="M ${x + 22} 104 Q ${x + 64} 50 ${x + 106} 104 Z" fill="${fg}" opacity="0.8"/>`)
      + `<circle cx="${x + 104}" cy="172" r="17" fill="#f6d10e"/>` + fitLine('oswald', price, { x: x + 104, y: 179, maxW: 30, size: 18, attrs: 'fill="#b3141a"' }).svg
      + fitLine('hind', 'नेट वज़न 100 ग्राम', { x: x + 50, y: 178, maxW: 70, size: 11, attrs: `fill="${fg}"` }).svg + '</g>';
    // its side: the maker's address and the ingredients in small print, a barcode, the batch stamp
    const sy = 896;
    out += `<g><rect x="${x}" y="${sy}" width="128" height="128" fill="${bg}"/><rect x="${x + 8}" y="${sy + 10}" width="112" height="62" fill="#f4f1e8" opacity="0.92"/>`;
    for (let r = 0; r < 6; r++) out += `<rect x="${x + 14}" y="${sy + 16 + r * 9}" width="${60 + ((i * 7 + r * 13) % 40)}" height="4" fill="#3a3a3a" opacity="0.7"/>`;
    for (let b = 0; b < 22; b++) out += `<rect x="${x + 14 + b * 3.2}" y="${sy + 84}" width="${(b * 5 + i) % 3 === 0 ? 2.2 : 1.2}" height="26" fill="#111"/>`;
    out += fitLine('mukta_b', hi, { x: x + 100, y: sy + 104, maxW: 44, size: 16, attrs: `fill="${fg}"` }).svg + '</g>';
  });
  // the pillow packs: printed film, a chip picture, the name, a price, the crimped seals and the film's sheen
  const PACKS = [['#1e56b0', '#f6d10e', 'CHIPS', 'क्लासिक नमक', '₹10'], ['#2f8a3a', '#fff3d0', 'CHIPS', 'खट्टा मीठा', '₹10'], ['#ef7d14', '#3a1a08', 'मसाला मंच', 'MASALA', '₹20'],
    ['#f3c419', '#b3141a', 'भुजिया', 'NAMKEEN', '₹10'], ['#c8221c', '#f6d10e', 'चटपटा', 'CRUNCHO', '₹5'], ['#6b2a8a', '#f2e6ff', 'WAFERS', 'टमाटर', '₹10'],
    ['#138a8a', '#fff', 'PUFFS', 'मक्का', '₹5'], ['#c0247a', '#fff3d0', 'RINGS', 'चीज़', '₹10']];
  PACKS.forEach(([bg, fg, a, b, price], i) => {
    const x = i * 128;
    const y = 192;
    out += `<g><rect x="${x}" y="${y}" width="128" height="192" fill="${bg}"/>`
      + `<rect x="${x}" y="${y}" width="128" height="18" fill="#b9bcc0"/><rect x="${x}" y="${y + 174}" width="128" height="18" fill="#b9bcc0"/>`;
    for (let c = 0; c < 16; c++) out += `<rect x="${x + c * 8}" y="${y}" width="3" height="18" fill="#7d8186"/><rect x="${x + c * 8}" y="${y + 174}" width="3" height="18" fill="#7d8186"/>`;
    for (let k = 0; k < 5; k++) out += `<ellipse cx="${x + 34 + (k % 3) * 28}" cy="${y + 112 + Math.floor(k / 3) * 22 - (k % 2) * 6}" rx="22" ry="14" fill="#e9b94a" transform="rotate(${(k * 37) % 60 - 30} ${x + 34 + (k % 3) * 28} ${y + 112})"/>`;
    out += fitLine(/[a-z]/i.test(a) ? 'anton' : 'mukta_b', a, { x: x + 64, y: y + 62, maxW: 110, size: 36, attrs: `fill="${fg}"` }).svg
      + fitLine(/[a-z]/i.test(b) ? 'oswald' : 'mukta_b', b, { x: x + 64, y: y + 86, maxW: 104, size: 20, attrs: `fill="${fg}"` }).svg
      + fitLine('oswald', price, { x: x + 104, y: y + 166, maxW: 36, size: 20, attrs: `fill="${fg}"` }).svg
      + `<rect x="${x + 10}" y="${y + 18}" width="10" height="156" fill="#ffffff" opacity="0.28"/><rect x="${x + 110}" y="${y + 18}" width="8" height="156" fill="#000000" opacity="0.18"/></g>`;
  });
  // the sachet strips: eight sachets a strip joined by a perforation, crimped round each
  const SACHETS = [['#1a1a1a', '#e2b64a', 'शैम्पू', '₹2'], ['#d94a8a', '#fff', 'शैम्पू', '₹1'], ['#4a2a18', '#f0d8a8', 'कॉफ़ी', '₹2'], ['#2050c0', '#fff', 'WASHO', '₹2'],
    ['#2a7a3a', '#f4efe0', 'इलायची', '₹1'], ['#c42020', '#f6d10e', 'सौंफ', '₹1'], ['#e8b820', '#7a1416', 'तेल', '₹2'], ['#e07a20', '#fff', 'चाय', '₹3']];
  SACHETS.forEach(([bg, fg, name, price], i) => {
    const x = i * 64;
    for (let s = 0; s < 8; s++) {
      const y = 384 + s * 64;
      out += `<rect x="${x}" y="${y}" width="64" height="64" fill="${bg}"/><rect x="${x}" y="${y}" width="64" height="7" fill="${bg}" opacity="0.6"/>`;
      for (let c = 0; c < 8; c++) out += `<rect x="${x + c * 8 + 2}" y="${y}" width="2" height="6" fill="#000" opacity="0.3"/><rect x="${x + c * 8 + 2}" y="${y + 58}" width="2" height="6" fill="#000" opacity="0.3"/>`;
      out += `<rect x="${x}" y="${y + 63}" width="64" height="1.5" fill="#ffffff" opacity="0.5"/>`
        + fitLine(/[a-z]/i.test(name) ? 'anton' : 'mukta_b', name, { x: x + 32, y: y + 34, maxW: 54, size: 20, attrs: `fill="${fg}"` }).svg
        + fitLine('oswald', price, { x: x + 32, y: y + 54, maxW: 30, size: 13, attrs: `fill="${fg}"` }).svg
        + `<rect x="${x + 4}" y="${y + 8}" width="5" height="48" fill="#fff" opacity="0.2"/>`;
    }
  });
  // the jars' contents seen through the clear plastic: toffees in twists, orange balls, white mints, round biscuits
  let s = 7;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const JARS = [['#3a2a20', (x, y) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="7" fill="${['#d62a1e', '#f2c21b', '#2a6ad0', '#2f9a3a', '#f08a1c', '#e8e2d0'][Math.floor(r() * 6)]}"/>`
      + `<path d="M ${x - 11} ${y} l -6 -5 l 0 10 Z M ${x + 11} ${y} l 6 -5 l 0 10 Z" fill="#e0e0e0" opacity="0.8"/>`],
    ['#5a2a10', (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#f08a1c"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="#ffd9a0" opacity="0.7"/>`],
    ['#6a6458', (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#f2efe6"/><circle cx="${x}" cy="${y}" r="8" fill="none" stroke="#c8c2b0" stroke-width="1.5"/>`],
    ['#4a3018', (x, y) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="6" fill="#c9924a"/><ellipse cx="${x}" cy="${y - 2}" rx="13" ry="3" fill="#dcae6a"/>`]];
  JARS.forEach(([bg, piece], i) => {
    const x0 = 512 + i * 128;
    out += `<g><rect x="${x0}" y="384" width="128" height="256" fill="${bg}"/>`;
    for (let k = 0; k < 90; k++) out += piece(x0 + 8 + r() * 112, 400 + r() * 236);
    // the jar's clear wall: a bright streak, a soft milky film and a thread ring at the neck
    out += `<rect x="${x0}" y="384" width="128" height="256" fill="#dfe8ea" opacity="0.14"/><rect x="${x0 + 22}" y="396" width="10" height="236" fill="#ffffff" opacity="0.45"/>`
      + `<rect x="${x0 + 92}" y="396" width="5" height="236" fill="#ffffff" opacity="0.22"/><rect x="${x0}" y="384" width="128" height="10" fill="#cfd8da" opacity="0.6"/></g>`;
  });
  // the bottle labels: cola, orange, lemon soda and water
  const LABELS = [['#2a1408', '#c8221c', '#fff', 'COLA'], ['#f08a12', '#1e56b0', '#fff', 'ORANGE'], ['#c8d84a', '#2f8a3a', '#fff', 'नींबू सोडा'], ['#cfe0e8', '#1e56b0', '#fff', 'पानी']];
  LABELS.forEach(([liquid, band, fg, name], i) => {
    const x = 512 + i * 128;
    out += `<g><rect x="${x}" y="640" width="128" height="128" fill="${liquid}"/><rect x="${x}" y="676" width="128" height="52" fill="${band}"/>`
      + fitLine(/[a-z]/i.test(name) ? 'anton' : 'mukta_b', name, { x: x + 64, y: 712, maxW: 110, size: 28, attrs: `fill="${fg}"` }).svg
      + `<rect x="${x + 18}" y="640" width="8" height="128" fill="#ffffff" opacity="0.35"/></g>`;
  });
  // the day's papers folded in a stack (their edges and the top paper's masthead) and the hand written price card
  out += '<g><rect x="512" y="768" width="256" height="128" fill="#d9d4c4"/>';
  for (let k = 0; k < 14; k++) out += `<rect x="512" y="${808 + k * 6}" width="256" height="2" fill="#8a8678" opacity="0.6"/>`;
  out += '<rect x="512" y="768" width="256" height="40" fill="#eeeadc"/>' + fitLine('mukta_b', 'दैनिक समाचार', { x: 600, y: 800, maxW: 160, size: 30, attrs: 'fill="#1b1b1b"' }).svg
    + '<rect x="700" y="776" width="60" height="26" fill="#a8a294"/></g>'
    + '<g><rect x="768" y="768" width="256" height="128" fill="#f2efe4"/>'
    + fitLine('kalam', 'ठंडा पानी ₹20', { x: 896, y: 818, maxW: 230, size: 40, attrs: 'fill="#1b3d8f"' }).svg
    + fitLine('kalam', 'चिप्स ₹10  बिस्कुट ₹10', { x: 896, y: 870, maxW: 236, size: 30, attrs: 'fill="#b3141a"' }).svg + '</g>';
  return svg(w, h, out + grime(0, 0, 1024, 384, 'gk1', 0.18) + grime(512, 768, 512, 128, 'gk2', 0.3)
    + scuffs([[40, 60, 70, 4], [300, 140, 50, -6], [700, 30, 60, 3], [900, 120, 40, -8]], '#ffffff', 0.3));
}

/** The road mast's feeder box door (P2-430 round 2; owner Street View 01 of Netaji Subhash Marg, 2025-10, and the
 * Delhi road masts of the reference board): the door's gap and its hinge side, the lamp's number stencilled by the
 * PWD in white on a black band, a red danger mark with 440 V, an electrician's sticker torn half off, a chalked line. */
export function mastDoorSvg({ w = 256, h = 704 } = {}) {
  const grey = '#7c807c';
  const door = `<rect width="${w}" height="${h}" fill="${grey}"/>`
    + `<rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="6" fill="none" stroke="#3d403d" stroke-width="7"/>`
    + `<rect x="16" y="16" width="${w - 32}" height="${h - 32}" rx="4" fill="none" stroke="#a4a8a2" stroke-width="2" opacity="0.6"/>`
    // (the lock's boss is the model's own, at x 220 to 252, y 299 to 405: a worn ring round it)
    + '<ellipse cx="236" cy="352" rx="24" ry="62" fill="#5d605c" opacity="0.6"/>';
  const band = '<rect x="22" y="70" width="212" height="150" fill="#1d1d1c" opacity="0.9"/>'
    + fitLine('anton', 'PWD', { x: 128, y: 126, maxW: 180, size: 52, attrs: 'fill="#e9e6da" opacity="0.88"' }).svg
    + fitLine('anton', 'SL 27/14', { x: 128, y: 196, maxW: 196, size: 56, attrs: 'fill="#e9e6da" opacity="0.88"' }).svg;
  const danger = '<g transform="translate(112 290)"><path d="M 0 -48 L 50 40 L -50 40 Z" fill="#e2b21c" stroke="#b5201b" stroke-width="7" stroke-linejoin="round"/>'
    + '<path d="M 6 -26 L -10 6 L 4 6 L -6 32 L 14 -4 L 0 -4 L 10 -26 Z" fill="#1b1b1b"/></g>'
    + fitLine('mukta_b', 'खतरा 440 वोल्ट', { x: 110, y: 374, maxW: 168, size: 30, attrs: 'fill="#b5201b"' }).svg;
  const stick = '<g transform="translate(40 450) rotate(-3)"><rect width="176" height="150" fill="#f4ef8a"/><rect width="176" height="44" fill="#1e44a0"/>'
    + fitLine('mukta', 'बिजली मिस्त्री', { x: 88, y: 32, maxW: 160, size: 28, attrs: `fill="${WHITE}"` }).svg
    + fitLine('hind', 'वायरिंग • मोटर', { x: 88, y: 82, maxW: 160, size: 22, attrs: 'fill="#1b1b1b"' }).svg
    + fitLine('oswald', '98110 43', { x: 88, y: 128, maxW: 160, size: 30, attrs: 'fill="#b5201b"' }).svg
    + torn(0, 116, 176, 40, grey, 7) + '</g>';
  return svg(w, h, door + band + danger + stick + scuffs([[30, 250, 60, 8], [150, 420, 50, -12], [60, 640, 120, 3]], '#d8d6cc', 0.5)
    + '<path d="M 36 660 q 40 -8 90 4" stroke="#e6e4da" stroke-width="4" fill="none" opacity="0.5"/>' + grime(0, 0, w, h, 'gmd', 0.55));
}

/** The TSR stand board (P2-774): the Delhi Traffic Police board of an auto rank, white on blue in a white border:
 * the rank's name in Hindi and English, the traffic police line, the 1095 helpline; a rank number stencilled on later
 * in yellow, a sticker half torn at its foot. */
export function autoStandBoardSvg({ w = 576, h = 768 } = {}) {
  const blue = '#1d4ea3';
  const cx = w / 2;
  const head = fitLine('mukta_b', 'ऑटो रिक्शा स्टैंड', { x: cx, y: 116, maxW: 500, size: 66, attrs: `fill="${WHITE}"` }).svg;
  const en = fitLine('anton', 'TSR STAND', { x: cx, y: 262, maxW: 480, size: 118, attrs: `fill="${WHITE}"` }).svg;
  const cap = fitLine('mukta', 'क्षमता : 8 ऑटो', { x: cx, y: 350, maxW: 440, size: 46, attrs: `fill="${WHITE}"` }).svg;
  const band = `<rect x="28" y="388" width="${w - 56}" height="4" fill="${WHITE}" opacity="0.85"/>`;
  const police = fitLine('hind', 'यातायात पुलिस, दिल्ली', { x: cx, y: 452, maxW: 460, size: 40, attrs: `fill="${WHITE}"` }).svg
    + fitLine('mukta_b', 'Delhi Traffic Police', { x: cx, y: 504, maxW: 460, size: 40, attrs: `fill="${WHITE}"` }).svg;
  const help = `<rect x="118" y="540" width="${w - 236}" height="66" rx="10" fill="${WHITE}"/>`
    + fitLine('oswald', 'HELPLINE 1095', { x: cx, y: 588, maxW: 310, size: 44, attrs: `fill="${blue}"` }).svg;
  // the rank number painted on by hand in yellow, its brush strokes uneven, over the corner of the border
  const painted = `<g transform="rotate(-4 470 690)" opacity="0.9">` + fitLine('anton', 'TSR-07', { x: 470, y: 706, maxW: 150, size: 54, attrs: 'fill="#e3bf2e"' }).svg
    + `<path d="M 404 716 q 30 6 66 0 q 30 -5 64 2" stroke="#e3bf2e" stroke-width="4" fill="none" opacity="0.7"/></g>`;
  // two stickers pasted over the foot: a fare card half torn, a cooler repair sticker
  const s1 = `<g transform="rotate(5 80 660)"><rect x="22" y="626" width="128" height="64" fill="#f3efe4"/>`
    + fitLine('hind', 'किराया सूची', { x: 86, y: 652, maxW: 112, size: 24, attrs: 'fill="#b0201b"' }).svg
    + fitLine('oswald', '98731 20456', { x: 86, y: 680, maxW: 116, size: 20, attrs: 'fill="#171717"' }).svg
    + torn(22, 672, 128, 20, blue, 11) + '</g>';
  const s2 = `<g transform="rotate(-8 230 700)"><rect x="170" y="668" width="112" height="56" fill="#f2d33a"/><rect x="170" y="668" width="112" height="18" fill="#c4261d"/>`
    + fitLine('mukta_b', 'कूलर रिपेयर', { x: 226, y: 704, maxW: 100, size: 22, attrs: 'fill="#171717"' }).svg
    + fitLine('oswald', '99901 3', { x: 226, y: 720, maxW: 90, size: 16, attrs: 'fill="#171717"' }).svg + '</g>';
  // road dust thick on the lower third, a dried splash line and rain runs from the clamps
  const dust = `<defs><linearGradient id="gtsd" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#7a6a50" stop-opacity="0"/><stop offset="1" stop-color="#6b5a40" stop-opacity="0.6"/></linearGradient></defs>`
    + `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#gtsd)"/>`
    + `<path d="M 0 742 q 80 -16 150 -4 q 90 14 180 -6 q 120 -18 246 4 L 576 768 L 0 768 Z" fill="#5e5038" opacity="0.45"/>`
    + `<rect x="${cx - 70}" y="200" width="3" height="120" fill="#8a7a5c" opacity="0.35"/><rect x="${cx + 64}" y="210" width="3" height="90" fill="#8a7a5c" opacity="0.3"/>`;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${blue}"/>`
    + `<rect x="12" y="12" width="${w - 24}" height="${h - 24}" rx="22" fill="none" stroke="${WHITE}" stroke-width="8"/>`
    + head + en + cap + band + police + help + painted + s1 + s2
    + scuffs([[360, 170, 70, -10], [70, 410, 60, 14], [420, 560, 50, 6], [250, 300, 40, -20]]) + dust + grime(0, 0, w, h, 'gtsr', 0.45));
}

/** The subway shed's board (owner photo 01, Street View of Netaji Subhash Marg, October 2025): white on blue in a
 * white border, "दिल्ली सरकार" small at the top, "भूमिगत पैदल पार पथ" and SUBWAY big, the stair pictogram in a white
 * square at each end; the paint faded and dusty below. */
export function subwayEntrySvg({ w = 1536, h = 512 } = {}) {
  const blue = '#1f4fa8';
  const top = fitLine('hind', 'दिल्ली सरकार', { x: w / 2, y: 74, maxW: 400, size: 44, attrs: `fill="${WHITE}"` }).svg;
  const hi = fitLine('mukta_b', 'भूमिगत पैदल पार पथ', { x: w / 2, y: 236, maxW: 1000, size: 132, attrs: `fill="${WHITE}"` }).svg;
  const en = fitLine('anton', 'SUBWAY', { x: w / 2, y: 430, maxW: 760, size: 170, attrs: `fill="${WHITE}"` }).svg;
  const picto = (px, flip) => {
    const py = 150; const ps = 220;
    const sx = flip ? -1 : 1; const cx = px + ps / 2;
    const X = (v) => (cx + sx * (v - ps / 2)).toFixed(1);
    const stairs = `M ${X(18)} ${py + 96} L ${X(76)} ${py + 96} L ${X(76)} ${py + 126} L ${X(118)} ${py + 126} L ${X(118)} ${py + 156} L ${X(160)} ${py + 156} L ${X(160)} ${py + 186} L ${X(206)} ${py + 186}`;
    const fig = `<circle cx="${X(108)}" cy="${py + 46}" r="15" fill="#151515"/>`
      + `<path d="M ${X(106)} ${py + 62} L ${X(98)} ${py + 106} L ${X(80)} ${py + 134} M ${X(98)} ${py + 106} L ${X(120)} ${py + 126} L ${X(122)} ${py + 154} M ${X(104)} ${py + 74} L ${X(84)} ${py + 96} M ${X(104)} ${py + 74} L ${X(130)} ${py + 90}" stroke="#151515" stroke-width="11" stroke-linecap="round" fill="none"/>`;
    return `<rect x="${px}" y="${py}" width="${ps}" height="${ps}" rx="10" fill="${WHITE}"/><path d="${stairs}" stroke="#151515" stroke-width="11" fill="none"/>` + fig;
  };
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${blue}"/>`
    + `<rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="18" fill="none" stroke="${WHITE}" stroke-width="9"/>`
    + top + hi + en + picto(44, false) + picto(w - 264, true)
    + scuffs([[300, 470, 120, -4], [1100, 120, 90, 8], [700, 300, 60, -15]]) + grime(0, 0, w, h, 'gsub', 0.5));
}

export const STREET_FACES = {
  'mast_door.png': mastDoorSvg,
  'kiosk_stock.png': kioskStockSvg,
  'sign_post_face.png': signPostSvg,
  'auto_stand_board_face.png': autoStandBoardSvg,
  'subway_entry_face.png': subwayEntrySvg,
  'electric_pole_posters.png': polePostersSvg,
  'electric_box_face.png': electricBoxSvg,
  'dustbin_labels.png': dustbinSvg,
  'tea_stall_board.png': teaBoardSvg,
  'stall_tarp_goods.png': stallGoodsSvg,
  'police_booth_face.png': policeBoothSvg,
  'bus_stop_face.png': busStopSvg,
  'billboard_flex.png': billboardFlexSvg,
};
