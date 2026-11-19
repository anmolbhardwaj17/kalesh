// Plan sheet of the golden street PD-01 (P2-158): the satellite of the corridor with the signed network, the blueprint
// plots, the stand, the bollard line, the sightlines and the fixed views drawn over it, beside the plot list and the
// photos the plots are drawn from.
// Usage: node harness/design/areas/golden_plan_sheet.mjs [--offline] [--help]   (a wrong flag prints this and exits 2)
// Input: harness/data/blueprints/chandni_chowk_main.json `golden` (plots in game km), red_fort_surroundings.json (the
// clear ring), harness/design/map/roads/final_network.json, harness/data/benchmark.json (the pd01_*_day views).
// Imagery: Esri World Imagery export, cached in harness/reports/layout/sat/ (gitignored; --offline uses the cache only).
// Writes harness/reports/golden/PD-01_plan.jpg (local only: it holds the owner's photos and Street View frames, which
// never enter git) and PD-01_plan_1600.jpg (the same at 1600 px for reading).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { geoToWorld, worldToGeo } from '../../../tools/geo/projection.ts';

const USAGE = 'usage: node harness/design/areas/golden_plan_sheet.mjs [--offline] [--help]';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(USAGE);
  process.exit(0);
}
const bad = args.filter((a) => a !== '--offline');
if (bad.length) {
  console.error(`unknown argument ${bad[0]}\n${USAGE}`);
  process.exit(2);
}
const offline = args.includes('--offline');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const R = (...p) => path.join(ROOT, ...p);
const readJ = (p) => JSON.parse(fs.readFileSync(R(p), 'utf8'));

// the map box in game km and the picture scale
const BOX = { x0: 0.6, y0: 4.6, x1: 0.8, y1: 4.83 };
const MPP = 0.3;
const SCALE = 1.5;

const geoOf = (kx, ky) => worldToGeo(kx * 1000, -ky * 1000);
const kmOf = (lon, lat) => { const w = geoToWorld(lat, lon); return [w.x / 1000, -w.z / 1000]; };

async function satellite() {
  const sw = geoOf(BOX.x0, BOX.y0);
  const ne = geoOf(BOX.x1, BOX.y1);
  const b = [sw.lon, sw.lat, ne.lon, ne.lat];
  const w = Math.round(((BOX.x1 - BOX.x0) * 1000) / MPP);
  const h = Math.round(((BOX.y1 - BOX.y0) * 1000) / MPP);
  const dir = R('harness', 'reports', 'layout', 'sat');
  const file = path.join(dir, `golden_pd01_${b.map((v) => v.toFixed(5)).join('_')}.jpg`);
  if (fs.existsSync(file)) return { buf: fs.readFileSync(file), w, h };
  if (offline) throw new Error('no cached imagery and --offline');
  const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${b.join(',')}&bboxSR=4326&imageSR=3857&size=${w},${h}&format=jpg&f=image`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'map-judge/1.0' }, signal: AbortSignal.timeout(60000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (res.ok && buf.length > 5000) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, buf);
        return { buf, w, h };
      }
    } catch {
      // try again
    }
  }
  throw new Error('imagery fetch failed (the export refuses finer than about 0.3 m a pixel)');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function wrap(text, n) {
  const out = [];
  let line = '';
  for (const w of String(text).split(/\s+/)) {
    if ((line + ' ' + w).trim().length > n) {
      if (line) out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

const SIDE = { market: '#ff9a2e', chowk: '#ff5ae0', crossing: '#ffffff', median: '#4fdc6a', fort: '#5aa9ff' };

async function main() {
  const golden = readJ('harness/data/blueprints/chandni_chowk_main.json');
  const fort = readJ('harness/data/blueprints/red_fort_surroundings.json');
  const net = readJ('harness/design/map/roads/final_network.json');
  const board = readJ('harness/data/benchmark.json');
  const g = golden.golden;
  const sat = await satellite();
  const W = Math.round(sat.w * SCALE);
  const H = Math.round(sat.h * SCALE);
  const X = (kx) => ((kx - BOX.x0) / (BOX.x1 - BOX.x0)) * W;
  const Y = (ky) => ((BOX.y1 - ky) / (BOX.y1 - BOX.y0)) * H;
  const ppm = W / ((BOX.x1 - BOX.x0) * 1000);
  const inBox = ([x, y]) => x >= BOX.x0 && x <= BOX.x1 && y >= BOX.y0 && y <= BOX.y1;
  const d = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const svg = [];
  // corridor and Chowk mouth
  const c = g.corridor;
  svg.push(`<rect x="${X(c.x[0])}" y="${Y(c.y[1])}" width="${X(c.x[1]) - X(c.x[0])}" height="${Y(c.y[0]) - Y(c.y[1])}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="12 6"/>`);
  const cm = c.chowkMouth;
  svg.push(`<rect x="${X(cm.x[0])}" y="${Y(cm.y[1])}" width="${X(cm.x[1]) - X(cm.x[0])}" height="${Y(cm.y[0]) - Y(cm.y[1])}" fill="none" stroke="#ff5ae0" stroke-width="2" stroke-dasharray="12 6"/>`);
  // the blueprint's bake rings: restyle (orange), clear (green)
  for (const rs of golden.restyle || []) for (const r of rs.rings) svg.push(`<path d="${d(r.map(([lo, la]) => kmOf(lo, la)))} Z" fill="#ff9a2e" fill-opacity="0.18" stroke="#ff9a2e" stroke-width="2"/>`);
  for (const r of fort.clear || []) svg.push(`<path d="${d(r.map(([lo, la]) => kmOf(lo, la)))} Z" fill="#4fdc6a" fill-opacity="0.18" stroke="#4fdc6a" stroke-width="2"/>`);
  // the signed network: red car roads, orange auto lanes, green walking streets
  for (const p of net.pieces) {
    if (!p.pts.some(inBox)) continue;
    const col = p.access?.car ? '#ff3b3b' : p.access?.auto ? '#ffaa00' : '#3cff6a';
    svg.push(`<path d="${d(p.pts)}" fill="none" stroke="${col}" stroke-opacity="0.3" stroke-width="${((p.widthM || 4) * ppm).toFixed(1)}"/><path d="${d(p.pts)}" fill="none" stroke="${col}" stroke-width="1.5"/>`);
  }
  // sightline bands
  for (const s of g.sightlines) {
    const m = s.band.match(/\[([\d.]+), ([\d.]+)\].*?\[([\d.]+), ([\d.]+)\]/);
    if (!m) continue;
    svg.push(`<path d="${d([[+m[1], +m[2]], [+m[3], +m[4]]])}" fill="none" stroke="#38e0e0" stroke-width="2" stroke-dasharray="4 4"/>`);
  }
  // plots
  for (const p of g.plots) {
    if (!p.x || !p.y) continue;
    const col = SIDE[p.side] || '#fff';
    const x0 = X(Math.max(p.x[0], BOX.x0));
    const x1 = X(Math.min(p.x[1], BOX.x1));
    svg.push(`<rect x="${x0.toFixed(1)}" y="${Y(p.y[1]).toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${(Y(p.y[0]) - Y(p.y[1])).toFixed(1)}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="4"/>`);
    svg.push(`<rect x="${x0.toFixed(1)}" y="${Y(p.y[1]).toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${(Y(p.y[0]) - Y(p.y[1])).toFixed(1)}" fill="none" stroke="${col}" stroke-width="2"/>`);
    const lx = x1 - 30;
    const ly = Y(p.y[1]) + 18;
    svg.push(`<rect x="${lx - 2}" y="${ly - 14}" width="30" height="18" fill="#000" fill-opacity="0.7"/><text x="${lx + 13}" y="${ly}" font-family="Helvetica" font-weight="bold" font-size="14" text-anchor="middle" fill="${col}">${esc(p.id)}</text>`);
  }
  // the stand and the bollard line
  const st = g.stand;
  svg.push(`<path d="${d([[st.kerbX[0], st.y[0]], [st.kerbX[1], st.y[1]]])}" stroke="#ffe14a" stroke-width="7" fill="none"/>`);
  svg.push(`<circle cx="${X(st.start.km[0])}" cy="${Y(st.start.km[1])}" r="6" fill="#ffe14a" stroke="#000" stroke-width="2"/><text x="${X(st.start.km[0]) + 10}" y="${Y(st.start.km[1]) + 4}" font-family="Helvetica" font-weight="bold" font-size="13" fill="#ffe14a" stroke="#000" stroke-width="0.5">M01 start</text>`);
  svg.push(`<path d="${d([[0.704, 4.767], [0.704, 4.792]])}" stroke="#ff5ae0" stroke-width="4" stroke-dasharray="3 3" fill="none"/>`);
  // the fixed views: a dot and a 40 m arrow
  for (const v of board.views.filter((x) => /^pd01_.*_day$/.test(x.id))) {
    const [ex, ez] = v.pose.eye;
    const kx = (ex - 621.6) / 1000;
    const ky = -(ez - 467.2) / 1000;
    if (v.pose.h > 100) continue;
    const tx = (v.pose.target[0] - 621.6) / 1000;
    const ty = -(v.pose.target[1] - 467.2) / 1000;
    svg.push(`<line x1="${X(kx)}" y1="${Y(ky)}" x2="${X(tx)}" y2="${Y(ty)}" stroke="#fff" stroke-width="2"/><circle cx="${X(kx)}" cy="${Y(ky)}" r="4" fill="#fff" stroke="#000"/>`);
    svg.push(`<text x="${X(kx) + 6}" y="${Y(ky) - 6}" font-family="Helvetica" font-size="11" fill="#fff" stroke="#000" stroke-width="0.4">${esc(v.id.replace(/^pd01_|_day$/g, ''))}</text>`);
  }
  // scale bar and north
  svg.push(`<rect x="10" y="${H - 40}" width="${50 * ppm + 70}" height="32" fill="#000" fill-opacity="0.6"/><rect x="18" y="${H - 18}" width="${50 * ppm}" height="6" fill="#fff"/><text x="18" y="${H - 24}" font-family="Helvetica" font-size="13" fill="#fff">50 m</text>`);
  svg.push(`<g transform="translate(${W - 30},40)"><polygon points="0,-24 9,4 0,-2 -9,4" fill="#fff" stroke="#000"/><text x="0" y="20" font-family="Helvetica" font-weight="bold" font-size="14" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="0.6">N</text></g>`);
  const map = await sharp(sat.buf).resize(W, H).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg.join('')}</svg>`), left: 0, top: 0 }]).png().toBuffer();

  // the plot list
  const LW = 520;
  const L = [];
  let y = 30;
  const T = (x, yy, s, size = 13, fill = '#eee', weight = 'normal') => L.push(`<text x="${x}" y="${yy}" font-family="Helvetica" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`);
  for (const t of wrap('Golden street PD-01, the Red Fort crossing: plan sheet (P2-158)', 48)) { T(12, y, t, 18, '#fff', 'bold'); y += 23; }
  for (const t of wrap('Satellite (Esri World Imagery, capture date not given, 0.3 m a pixel) with the signed network (red: cars, orange: autos and two-wheelers, green: walking street, band = width), the blueprint plots (orange market, pink Chowk, white crossing, green median, blue fort), the restyle rings (orange fill) and the clear ring (green fill), the M01 stand (yellow), the bollard line (pink dashes), the sightlines (cyan) and the fixed views (white arrows, 40 m). The map is the signed network; the satellite shows the real road about 10 m west at the north end: the signed roads win.', 70)) { T(12, y, t, 12, '#bbb'); y += 15; }
  y += 8;
  for (const p of g.plots) {
    const col = SIDE[p.side] || '#fff';
    L.push(`<rect x="12" y="${y - 12}" width="30" height="16" fill="#000" stroke="${col}"/>`);
    T(15, y, p.id, 12, col, 'bold');
    const w = wrap(`${p.what} (y ${p.y[0].toFixed(3)} to ${p.y[1].toFixed(3)})`, 66);
    for (const [i, t] of w.entries()) T(50, y + i * 15, t, 12);
    y += Math.max(1, w.length) * 15 + 6;
  }
  y += 6;
  T(12, y, 'Section (west to east), game against photos', 13, '#fff', 'bold');
  y += 18;
  for (const r of g.section.rows) {
    const w = wrap(`${r.part}: ${r.game}`, 70);
    for (const [i, t] of w.entries()) T(12, y + i * 14, t, 11, '#ddd');
    y += w.length * 14 + 3;
  }
  const PH = Math.max(H, y + 20);
  const legend = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${LW}" height="${PH}"><rect width="100%" height="100%" fill="#1b1b1b"/>${L.join('')}</svg>`);

  // the photos, two columns
  const photos = [
    ['harness/design/reference/owner/netaji_subhash_marg/01_streetview_2025-10_160.jpg', 'SV01 Oct 2025: southbound, median wall left, east kerb, subway (F1, D1)'],
    ['harness/design/reference/owner/netaji_subhash_marg/02_streetview_2025-10_161.jpg', 'SV02 Oct 2025: Jain Lal Mandir railing, four-script sign (M6)'],
    ['harness/design/reference/owner/netaji_subhash_marg/03_streetview_2025-10_162.jpg', 'SV03 Oct 2025: Old Lajpat Rai Market, parking, bollards (M2)'],
    ['harness/design/reference/owner/netaji_subhash_marg/04_streetview_2025-10_163.jpg', 'SV04 Oct 2025: tarp stalls under the huge tree (M3)'],
    ['harness/design/reference/owner/netaji_subhash_marg/05_streetview_2025-10_164.jpg', 'SV05 Oct 2025: old fronts, shrine front, billboard frame (M5)'],
    ['harness/design/reference/owner/netaji_subhash_marg/06_streetview_2025-10_165.jpg', 'SV06 Oct 2025: the median, the fort side walk and fence (D1, F3)'],
    ['harness/design/reference/owner/chandni_chowk_main/06_2026-11-18_156.jpg', 'owner 06 (2026-11-18): the Chowk east to the fort (C3)'],
    ['harness/design/reference/owner/chandni_chowk_main/07_2026-11-18_157.jpg', 'owner 07 (2026-11-18): bollards, jaali, planters (C3, C4)'],
    ['harness/design/target/PD-01/day_p1_lal-qila-from-chandni-chowk.jpg', 'target day_p1 (2024-11-06): the fort from the crossing (X1)'],
    ['harness/design/target/PD-01/day_p2_lahori-gate-forecourt.jpg', 'target day_p2 (2023-11-29): the Lahori Gate forecourt (F4)'],
  ];
  const TW = 440;
  const TH = Math.floor((PH - 10) / 5) - 24;
  const comps = [];
  let missing = 0;
  for (const [i, [f, cap]] of photos.entries()) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const left = W + LW + 10 + col * (TW + 10);
    const top = 6 + row * (TH + 24);
    if (fs.existsSync(R(f))) comps.push({ input: await sharp(R(f)).resize(TW, TH, { fit: 'cover' }).jpeg().toBuffer(), left, top });
    else missing++;
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="20"><rect width="100%" height="100%" fill="#1b1b1b"/><text x="2" y="14" font-family="Helvetica" font-size="12" fill="#ddd">${esc(cap)}${fs.existsSync(R(f)) ? '' : ' (not on this machine)'}</text></svg>`), left, top: top + TH + 2 });
  }
  const OW = W + LW + 20 + 2 * TW + 10;
  const out = R('harness', 'reports', 'golden');
  fs.mkdirSync(out, { recursive: true });
  const full = path.join(out, 'PD-01_plan.jpg');
  await sharp({ create: { width: OW, height: PH, channels: 3, background: '#1b1b1b' } })
    .composite([{ input: map, left: 0, top: 0 }, { input: legend, left: W, top: 0 }, ...comps])
    .jpeg({ quality: 84 })
    .toFile(full);
  const small = path.join(out, 'PD-01_plan_1600.jpg');
  await sharp(full).resize(1600).jpeg({ quality: 84 }).toFile(small);
  console.log(`${path.relative(ROOT, full)}: ${OW}x${PH}, ${g.plots.length} plots, ${photos.length - missing} of ${photos.length} photos; ${path.relative(ROOT, small)}`);
}

await main();
