// Annotated satellite top views for the area layout studies (P2-078, 2026-11-15).
// Usage: node harness/design/areas/build_layout_top.mjs [<area> ...] [--fetch-only] [--offline]
// Input: layout_top.json (per area: bbox [minLon, minLat, maxLon, maxLat], numbered labels at lat and lon, optional lines).
// Imagery: Esri World Imagery export (the same server the access judge uses, tools/inspector/accessjudge.mjs), cached
// under harness/reports/layout/sat/ (gitignored). The attribution is drawn on every sheet. Internal reference only.
// Writes harness/design/areas/<area>_layout_top.jpg: the picture with numbered pins (colour = kind), lines, a scale bar,
// a north arrow, and a legend panel on the right.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const here = path.dirname(new URL(import.meta.url).pathname);
const cache = path.join(here, '../../reports/layout/sat');
const spec = JSON.parse(fs.readFileSync(path.join(here, 'layout_top.json'), 'utf8'));
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const fetchOnly = args.includes('--fetch-only');
const offline = args.includes('--offline');

export const KINDS = {
  block: { c: '#ffffff', t: 'block or building' },
  shops: { c: '#ff9a2e', t: 'shops, ground floor' },
  offices: { c: '#5aa9ff', t: 'offices, upper floors' },
  homes: { c: '#c8a2ff', t: 'homes, upper floors' },
  parking: { c: '#ffe14a', t: 'parking' },
  park: { c: '#4fdc6a', t: 'park, lawn, trees' },
  footpath: { c: '#ff7ad1', t: 'footpath, colonnade, plaza' },
  vendors: { c: '#b47aff', t: 'kiosks, vendors, stands' },
  entrance: { c: '#ff4b4b', t: 'entrance, metro exit, gate' },
  underground: { c: '#38e0e0', t: 'underground (market, metro, subway)' },
  road: { c: '#bbbbbb', t: 'road, median, junction' },
  worship: { c: '#ffc04a', t: 'worship' },
  landmark: { c: '#ff5ae0', t: 'landmark, institution' },
  transit: { c: '#8cffd8', t: 'bus, auto, rail, station' },
};

const M_PER_DEG_LAT = 111132;
const mPerDegLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

/** Picture size: about 0.3 m per pixel or coarser, the long side at most 2048 px. */
function size(b) {
  const lat = (b[1] + b[3]) / 2;
  const w = (b[2] - b[0]) * mPerDegLon(lat);
  const h = (b[3] - b[1]) * M_PER_DEG_LAT;
  const mpp = Math.max(0.3, Math.max(w, h) / 2048);
  return { w: Math.round(w / mpp), h: Math.round(h / mpp), mpp, wm: w, hm: h };
}

async function satellite(id, b) {
  const s = size(b);
  const file = path.join(cache, `${id}_${b.map((v) => v.toFixed(5)).join('_')}.jpg`);
  if (fs.existsSync(file)) return { buf: fs.readFileSync(file), ...s };
  if (offline) throw new Error(`${id}: no cached imagery and --offline`);
  const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${b.join(',')}&bboxSR=4326&imageSR=3857&size=${s.w},${s.h}&format=jpg&f=image`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'map-judge/1.0' }, signal: AbortSignal.timeout(60000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (res.ok && buf.length > 5000) {
        fs.mkdirSync(cache, { recursive: true });
        fs.writeFileSync(file, buf);
        return { buf, ...s };
      }
    } catch {
      // try again
    }
  }
  throw new Error(`${id}: imagery fetch failed`);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Wrap text to a width in characters. */
function wrap(text, n) {
  const out = [];
  let line = '';
  for (const w of String(text).split(/\s+/)) {
    if ((line + ' ' + w).trim().length > n) {
      out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

async function build(id, a) {
  const b = a.bbox;
  const sat = await satellite(id, b);
  if (fetchOnly) return console.log(`${id}: ${sat.w}x${sat.h} px, ${sat.mpp.toFixed(2)} m/px, ${Math.round(sat.wm)} x ${Math.round(sat.hm)} m`);
  // the shown picture: long side 1200 px
  const k = 1200 / Math.max(sat.w, sat.h);
  const W = Math.round(sat.w * k);
  const H = Math.round(sat.h * k);
  const X = (lon) => ((lon - b[0]) / (b[2] - b[0])) * W;
  const Y = (lat) => ((b[3] - lat) / (b[3] - b[1])) * H;
  const svg = [];
  for (const l of a.lines || []) {
    const c = KINDS[l.kind]?.c || '#fff';
    const d = l.pts.map(([la, lo], i) => `${i ? 'L' : 'M'}${X(lo).toFixed(1)},${Y(la).toFixed(1)}`).join(' ') + (l.closed ? ' Z' : '');
    svg.push(`<path d="${d}" fill="${l.closed ? c : 'none'}" fill-opacity="${l.closed ? 0.18 : 0}" stroke="#000" stroke-opacity="0.6" stroke-width="5" stroke-dasharray="${l.dash ? '10 6' : ''}"/>`);
    svg.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-dasharray="${l.dash ? '10 6' : ''}"/>`);
  }
  for (const p of a.labels) {
    const c = KINDS[p.kind]?.c || '#fff';
    const x = X(p.lon);
    const y = Y(p.lat);
    svg.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="${c}" stroke="#000" stroke-width="2"/>`);
    svg.push(`<text x="${x.toFixed(1)}" y="${(y + 4.5).toFixed(1)}" font-family="Helvetica" font-weight="bold" font-size="${p.n >= 10 ? 11 : 13}" text-anchor="middle" fill="#000">${p.n}</text>`);
  }
  // scale bar and north arrow
  const mpx = sat.wm / W;
  const bar = [50, 100, 200, 250].reduce((best, m) => (m / mpx <= W * 0.22 ? m : best), 50);
  const bx = 16;
  const by = H - 22;
  svg.push(`<rect x="${bx - 6}" y="${by - 22}" width="${bar / mpx + 60}" height="34" fill="#000" fill-opacity="0.55"/>`);
  svg.push(`<rect x="${bx}" y="${by}" width="${(bar / mpx).toFixed(1)}" height="6" fill="#fff"/>`);
  svg.push(`<text x="${bx}" y="${by - 6}" font-family="Helvetica" font-size="13" fill="#fff">${bar} m</text>`);
  svg.push(`<g transform="translate(${W - 30},40)"><polygon points="0,-24 9,4 0,-2 -9,4" fill="#fff" stroke="#000"/><text x="0" y="20" font-family="Helvetica" font-weight="bold" font-size="14" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="0.6">N</text></g>`);
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg.join('')}</svg>`;
  const pic = await sharp(sat.buf).resize(W, H).composite([{ input: Buffer.from(overlay), left: 0, top: 0 }]).png().toBuffer();

  // legend panel
  const LW = 440;
  const lines = [];
  let y = 28;
  const T = (x, yy, s, size = 13, fill = '#eee', weight = 'normal') => lines.push(`<text x="${x}" y="${yy}" font-family="Helvetica" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`);
  for (const t of wrap(a.title, 44)) {
    T(12, y, t, 17, '#fff', 'bold');
    y += 21;
  }
  y += 4;
  for (const p of a.labels) {
    const c = KINDS[p.kind]?.c || '#fff';
    const w = wrap(p.text, 50);
    lines.push(`<circle cx="22" cy="${y - 4}" r="9" fill="${c}" stroke="#000"/>`);
    lines.push(`<text x="22" y="${y}" font-family="Helvetica" font-weight="bold" font-size="${p.n >= 10 ? 9 : 11}" text-anchor="middle" fill="#000">${p.n}</text>`);
    for (const [i, t] of w.entries()) T(38, y + i * 15, t, 12);
    y += Math.max(1, w.length) * 15 + 5;
  }
  if (a.lines?.length) {
    y += 4;
    for (const l of a.lines) {
      const c = KINDS[l.kind]?.c || '#fff';
      lines.push(`<line x1="12" y1="${y - 4}" x2="32" y2="${y - 4}" stroke="${c}" stroke-width="3" stroke-dasharray="${l.dash ? '6 3' : ''}"/>`);
      const w = wrap(l.text, 50);
      for (const [i, t] of w.entries()) T(38, y + i * 15, t, 12);
      y += Math.max(1, w.length) * 15 + 5;
    }
  }
  y += 8;
  T(12, y, 'Pin colours', 13, '#fff', 'bold');
  y += 18;
  const used = [...new Set([...a.labels.map((p) => p.kind), ...(a.lines || []).map((l) => l.kind)])];
  for (const kind of used) {
    lines.push(`<rect x="14" y="${y - 10}" width="12" height="12" fill="${KINDS[kind].c}" stroke="#000"/>`);
    T(34, y, KINDS[kind].t, 12);
    y += 16;
  }
  y += 8;
  for (const t of wrap(`Imagery: Esri World Imagery (Esri, Maxar, Earthstar Geographics, and the GIS User Community), fetched ${a.fetched || '2026-11-15'}; capture date not given by the service. North up. Internal reference only, not for the game.`, 58)) {
    T(12, y, t, 11, '#aaa');
    y += 14;
  }
  const PH = Math.max(H, y + 10);
  const legend = `<svg xmlns="http://www.w3.org/2000/svg" width="${LW}" height="${PH}"><rect width="100%" height="100%" fill="#1b1b1b"/>${lines.join('')}</svg>`;
  const out = path.join(here, `${id}_layout_top.jpg`);
  await sharp({ create: { width: W + LW, height: PH, channels: 3, background: '#1b1b1b' } })
    .composite([{ input: pic, left: 0, top: 0 }, { input: Buffer.from(legend), left: W, top: 0 }])
    .jpeg({ quality: 82 })
    .toFile(out);
  console.log(`${path.relative(process.cwd(), out)}: ${W + LW}x${PH}, ${a.labels.length} pins, ${(a.lines || []).length} lines`);
}

for (const [id, a] of Object.entries(spec.areas)) {
  if (only.length && !only.includes(id)) continue;
  await build(id, a);
}
