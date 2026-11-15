#!/usr/bin/env node
// Road width survey sheets (P2-046). For named roads, kerb to kerb widths are read from above: each sample point is a
// satellite crop (Esri World Imagery, zoom 19 tiles, about 0.24 m per pixel) turned so the road runs left to right, with a ruler
// across it in metres (0 on the baked reference line, plus to the left of the strip direction, which is up on the
// panel) and the baked carriageway edges drawn over the left part of the crop only, so the real kerbs stay visible on
// the right. Whoever measures reads the kerb on each side off the ruler and writes the readings into
// harness/data/road_widths.json (the survey file the bake reads, tools/bake/repair/widths.ts).
//
//   node tools/inspector/widthsheet.mjs points [--roads a,b,c] [--per 3]
//       sample points along each named road (lat and lon, so they survive a rebake): harness/reports/map/widths/points.json
//   node tools/inspector/widthsheet.mjs sheets [--rows 4] [--offline] [--only a,b] [--tag before]
//       the sheets harness/reports/map/widths/<tag>_<n>.png, one road per row
//   node tools/inspector/widthsheet.mjs topview --lat 28.632 --lon 77.219 [--half 110] --out <png> [--title t] [--lanes f --graph f --access-without id,...]
//       a north up top view: the satellite picture beside the same picture with the baked carriageways (by car access)
//   node tools/inspector/widthsheet.mjs compare --before <top view png> --after <top view png> --out <png> [--title t]
//       the picture, the baked roads before and after, side by side
//   node tools/inspector/widthsheet.mjs table [--before-lanes <lanes.json of the bake before>]
//       the table harness/reports/map/widths_P2-046.md: measured against baked, per point and per road, and every named road
//   node tools/inspector/widthsheet.mjs baked [--tag after]
//       the baked kerb to kerb width at every point, written to harness/reports/map/widths/baked_<tag>.json
//
// Reads data/pilot_centre/lanes.json (the lane model of the last pilot bake) and graph_repaired.json (origin, classes).
// Block metres: x east, z south (north is -Z).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { projector } from '../geo/projection.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'harness', 'reports', 'map', 'widths');
const SAT = path.join(OUT, 'sat');
const DATA = path.join(ROOT, 'data', 'pilot_centre');
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const has = (n) => args.includes(n);
const f1 = (v) => (Math.round(v * 10) / 10).toString();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The roads surveyed first (P2-046): the CP circles and radials, the roads round CP, the old city, Paharganj, the main roads. */
export const ROADS = [
  'Inner Circle', 'Middle Circle', 'Outer Circle',
  'Radial Road 1', 'Radial Road 2', 'Radial Road 3', 'Radial Road 4', 'Radial Road 5', 'Radial Road 6', 'Radial Road 7',
  'Janpath', 'Barakhamba Road', 'Kasturba Gandhi Marg', 'Sansad Marg', 'Baba Kharak Singh Marg', 'Panchkuian Road',
  'Chelmsford Road', 'Shaheed Bhagat Singh Marg', 'Connaught Lane', 'Tolstoy Marg',
  'Nai Sarak', 'Matia Mahal', 'Fasil Road', 'Chandni Chowk', 'Netaji Subhash Marg', 'Chawri Bazar', 'Sitaram Bazar Road',
  'Ballimaran', 'Chitli Qabar Bazar', 'Jama Masjid Road', 'Lal Kuan Bazar', 'Khari Baoli Road', 'Asaf Ali Road',
  'Shraddhanand Road', 'Urdu Bazaar Road', 'Haidar Quli', 'Dakhni Rai Street', 'Chel Puri', 'Tilak Gali',
  'Main Bazar Road', 'Chitragupta Road', 'Arakashan Road', 'Deshbandhu Gupta Road',
  'Bahadur Shah Zafar Marg', 'Vikas Marg', 'Deen Dayal Upadhyay Road', 'Jawaharlal Nehru Marg', 'Kartavya Path',
  'Tilak Marg', 'Ashoka Road', 'Mahatma Gandhi Marg', 'Bhagwan Das Road', 'Firoz Shah Road',
];

// --lanes and --graph read another bake's files (a copy kept from before a change) in place of the last pilot bake's
const lanesDoc = () => JSON.parse(fs.readFileSync(arg('--lanes') ? path.resolve(arg('--lanes')) : path.join(DATA, 'lanes.json'), 'utf8'));
const graphDoc = () => JSON.parse(fs.readFileSync(arg('--graph') ? path.resolve(arg('--graph')) : path.join(DATA, 'graph_repaired.json'), 'utf8'));

/** The kerb to kerb span of one station: the drive lanes and any parking or gore lane between or beside them, no kerb. */
export function carriageway(lanes, borders) {
  const drive = lanes.map((l, i) => (l.type === 'drive' ? i : -1)).filter((i) => i >= 0);
  if (!drive.length) return null;
  let a = drive[0];
  let b = drive[drive.length - 1];
  const open = (t) => t === 'parking' || t === 'gore';
  while (a > 0 && open(lanes[a - 1].type)) a--;
  while (b < lanes.length - 1 && open(lanes[b + 1].type)) b++;
  const left = borders[a];
  const right = borders[b + 1];
  const medians = lanes.slice(a, b + 1).filter((l) => l.type === 'median').reduce((s, l) => s + l.width, 0);
  return { left, right, width: Math.round((left - right) * 100) / 100, drive: drive.length, medians };
}

/** Stations of the named strips (kind road), each with its strip and the metres along the strip. */
function stationsOf(doc, name) {
  const out = [];
  for (const s of doc.strips) {
    if (s.name !== name || s.kind !== 'road') continue;
    let along = 0;
    s.st.forEach((st, k) => {
      if (k) along += Math.hypot(st[0] - s.st[k - 1][0], st[1] - s.st[k - 1][1]);
      out.push({ strip: s, k, along });
    });
  }
  return out;
}

/** The station of a named road nearest a point, and its kerb to kerb span. */
export function nearestStation(doc, name, x, z) {
  let best = null;
  for (const s of doc.strips) {
    if (s.name !== name || s.kind !== 'road') continue;
    for (const st of s.st) {
      const d = Math.hypot(st[0] - x, st[1] - z);
      if (!best || d < best.d) best = { d, s, st };
    }
  }
  if (!best) return null;
  const cw = carriageway(best.s.lanes, best.st.slice(7));
  return { d: best.d, strip: best.s.id, edge: best.s.edge, cls: best.s.cls, st: best.st, lanes: best.s.lanes, cw };
}

function points() {
  const doc = lanesDoc();
  const g = graphDoc();
  const proj = projector(g.origin);
  const roads = arg('--roads') ? arg('--roads').split(',') : ROADS;
  const per = Number(arg('--per', '3'));
  const out = [];
  for (const name of roads) {
    // usable stations: not within 12 m of a strip end, where the strip is a plain stretch of road
    const all = stationsOf(doc, name).filter(({ strip, along }) => {
      const total = strip.st.reduce((s, st, k) => (k ? s + Math.hypot(st[0] - strip.st[k - 1][0], st[1] - strip.st[k - 1][1]) : 0), 0);
      return along > 12 && along < total - 12;
    });
    if (!all.length) {
      console.log(`${name}: no usable station`);
      continue;
    }
    const n = name.includes('Circle') ? 5 : per;
    const picked = [];
    for (let i = 0; i < n; i++) {
      const at = Math.floor(((i + 0.5) / n) * all.length);
      const c = all[Math.min(all.length - 1, at)];
      // skip a point within 25 m of one already picked
      if (picked.some((p) => Math.hypot(p.st[0] - c.strip.st[c.k][0], p.st[1] - c.strip.st[c.k][1]) < 25)) continue;
      picked.push({ st: c.strip.st[c.k], strip: c.strip });
    }
    picked.forEach((p, i) => {
      const geo = proj.toGeo(p.st[0], p.st[1]);
      out.push({ id: `${name.replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()}_${i + 1}`, road: name, lat: Math.round(geo.lat * 1e7) / 1e7, lon: Math.round(geo.lon * 1e7) / 1e7 });
    });
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'points.json'), JSON.stringify({ _doc: 'Width survey sample points (P2-046, tools/inspector/widthsheet.mjs points).', points: out }, null, 1) + '\n');
  console.log(`${out.length} points of ${roads.length} roads: harness/reports/map/widths/points.json`);
}

/** Esri World Imagery tiles at zoom 19 (about 0.24 m per pixel here), cached; the export service blurs them. */
const Z = 19;
const WORLD_PX = 256 * 2 ** Z;
const gx = (lon) => ((lon + 180) / 360) * WORLD_PX;
const gy = (lat) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WORLD_PX;
};
const tiles = new Map();
async function tile(tx, ty, offline) {
  const key = `${ty}_${tx}`;
  if (tiles.has(key)) return tiles.get(key);
  const file = path.join(SAT, `z${Z}_${key}.jpg`);
  let buf = fs.existsSync(file) ? fs.readFileSync(file) : null;
  if (!buf && !offline) {
    for (let attempt = 0; attempt < 3 && !buf; attempt++) {
      try {
        const res = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Z}/${ty}/${tx}`, { headers: { 'user-agent': 'map-judge/1.0' }, signal: AbortSignal.timeout(30000) });
        const b = Buffer.from(await res.arrayBuffer());
        if (res.ok && b.length > 4000) {
          fs.mkdirSync(SAT, { recursive: true });
          fs.writeFileSync(file, b);
          buf = b;
        }
      } catch {
        // try again
      }
    }
  }
  const raw = buf ? (await sharp(buf).removeAlpha().resize(256, 256).raw().toBuffer()) : null;
  tiles.set(key, raw);
  return raw;
}

/** A sampler of the imagery around a box of world points: (lat, lon) to [r, g, b], bilinear. */
async function imagery(geos, offline) {
  const xs = geos.map((g) => gx(g.lon));
  const ys = geos.map((g) => gy(g.lat));
  const t0x = Math.floor((Math.min(...xs) - 2) / 256);
  const t1x = Math.floor((Math.max(...xs) + 2) / 256);
  const t0y = Math.floor((Math.min(...ys) - 2) / 256);
  const t1y = Math.floor((Math.max(...ys) + 2) / 256);
  const got = [];
  for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) got.push(tile(tx, ty, offline).then((raw) => [tx, ty, raw]));
  const map = new Map((await Promise.all(got)).map(([tx, ty, raw]) => [`${ty}_${tx}`, raw]));
  if ([...map.values()].every((r) => !r)) return null;
  const px = (X, Y, c) => {
    const raw = map.get(`${Math.floor(Y / 256)}_${Math.floor(X / 256)}`);
    if (!raw) return 60;
    return raw[((Y % 256) * 256 + (X % 256)) * 3 + c];
  };
  return (lat, lon, out) => {
    const sx = gx(lon) - 0.5;
    const sy = gy(lat) - 0.5;
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const fx = sx - x0;
    const fy = sy - y0;
    for (let c = 0; c < 3; c++) {
      const top = px(x0, y0, c) * (1 - fx) + px(x0 + 1, y0, c) * fx;
      const bot = px(x0, y0 + 1, c) * (1 - fx) + px(x0 + 1, y0 + 1, c) * fx;
      out[c] = Math.round(top * (1 - fy) + bot * fy);
    }
  };
}

const PX_M = 10;

/** One panel: the crop turned so the strip runs left to right, the ruler, the baked edges on the left part. */
async function panel(doc, proj, p, offline) {
  const w0 = proj.toWorld(p.lat, p.lon);
  const near = nearestStation(doc, p.road, w0.x, w0.z);
  if (!near) return null;
  const [x, z, nx, nz] = near.st;
  const tx = -nz;
  const tz = nx;
  const halfU = 20;
  const halfV = Math.max(16, Math.ceil((near.cw ? Math.max(Math.abs(near.cw.left), Math.abs(near.cw.right)) : 6) + 10));
  const W = 2 * halfU * PX_M;
  const H = 2 * halfV * PX_M;
  const corners = [[-halfU, -halfV], [halfU, -halfV], [-halfU, halfV], [halfU, halfV]].map(([u, v]) => proj.toGeo(x + u * tx + v * nx, z + u * tz + v * nz));
  const sample = await imagery(corners, offline);
  const img = Buffer.alloc(W * H * 3, 60);
  if (sample) {
    const rgb = [0, 0, 0];
    for (let j = 0; j < H; j++) {
      const v = halfV - (j + 0.5) / PX_M;
      for (let i = 0; i < W; i++) {
        const u = (i + 0.5) / PX_M - halfU;
        const geo = proj.toGeo(x + u * tx + v * nx, z + u * tz + v * nz);
        sample(geo.lat, geo.lon, rgb);
        img[(j * W + i) * 3] = rgb[0];
        img[(j * W + i) * 3 + 1] = rgb[1];
        img[(j * W + i) * 3 + 2] = rgb[2];
      }
    }
  }
  const V = (v) => f1((halfV - v) * PX_M);
  const U = (u) => f1((u + halfU) * PX_M);
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`];
  // baked edges, left part only (u -20 to -9)
  if (near.cw) {
    for (const v of [near.cw.left, near.cw.right]) svg.push(`<line x1="0" y1="${V(v)}" x2="${U(-9)}" y2="${V(v)}" stroke="#ffe600" stroke-width="2"/>`);
  }
  // other borders of the strip (kerbs, footpaths), thin, also left only
  for (const v of near.st.slice(7)) svg.push(`<line x1="0" y1="${V(v)}" x2="${U(-14)}" y2="${V(v)}" stroke="#00e5ff" stroke-width="1" stroke-opacity="0.8"/>`);
  // the ruler at u = 0 and a second one at u = 12
  for (const u0 of [0, 12]) {
    svg.push(`<line x1="${U(u0)}" y1="0" x2="${U(u0)}" y2="${H}" stroke="#fff" stroke-width="1" stroke-opacity="0.7"/>`);
    for (let v = -halfV; v <= halfV; v++) {
      const big = v % 5 === 0;
      const len = big ? 9 : 5;
      svg.push(`<line x1="${f1(Number(U(u0)) - len)}" y1="${V(v)}" x2="${f1(Number(U(u0)) + len)}" y2="${V(v)}" stroke="${v === 0 ? '#ff4040' : '#fff'}" stroke-width="${big ? 1.6 : 1}"/>`);
      if (big && u0 === 0) svg.push(`<text x="${f1(Number(U(u0)) + 11)}" y="${f1(Number(V(v)) + 4)}" font-family="Helvetica" font-size="11" fill="#fff" stroke="#000" stroke-width="0.5">${v}</text>`);
    }
  }
  svg.push('</svg>');
  const stretched = await sharp(img, { raw: { width: W, height: H, channels: 3 } }).normalise({ lower: 1, upper: 99 }).png().toBuffer();
  const body = await sharp(stretched).composite([{ input: Buffer.from(svg.join('')), left: 0, top: 0 }]).png().toBuffer();
  const cw = near.cw;
  const head = 34;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${head}"><rect width="100%" height="100%" fill="#222"/><text x="6" y="14" font-family="Helvetica" font-size="12" font-weight="bold" fill="#fff">${esc(p.id)}  ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</text><text x="6" y="29" font-family="Helvetica" font-size="11" fill="#ffd9a0">baked ${cw ? `${cw.width} m (${f1(cw.left)} to ${f1(cw.right)}), ${cw.drive} lanes` : 'no drive lane'} ${esc(near.cls)} ${esc(near.edge)}</text></svg>`;
  return sharp({ create: { width: W, height: H + head, channels: 3, background: '#222' } }).composite([{ input: Buffer.from(text), left: 0, top: 0 }, { input: body, left: 0, top: head }]).png().toBuffer().then((buf) => ({ buf, W, H: H + head }));
}

async function sheets() {
  const doc = lanesDoc();
  const g = graphDoc();
  const proj = projector(g.origin);
  const pts = JSON.parse(fs.readFileSync(path.join(OUT, 'points.json'), 'utf8')).points;
  const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
  const rowsPer = Number(arg('--rows', '4'));
  const tag = arg('--tag', 'before');
  const roads = [...new Set(pts.map((p) => p.road))].filter((r) => !only || only.has(r));
  const rows = [];
  // fetch with a few requests at a time
  const jobs = roads.flatMap((r) => pts.filter((p) => p.road === r));
  const made = new Map();
  for (let i = 0; i < jobs.length; i += 4) {
    const part = jobs.slice(i, i + 4);
    const res = await Promise.all(part.map((p) => panel(doc, proj, p, has('--offline'))));
    part.forEach((p, k) => made.set(p.id, res[k]));
  }
  for (const r of roads) rows.push(pts.filter((p) => p.road === r).map((p) => made.get(p.id)).filter(Boolean));
  let n = 0;
  for (let i = 0; i < rows.length; i += rowsPer) {
    const part = rows.slice(i, i + rowsPer).filter((r) => r.length);
    if (!part.length) continue;
    const width = Math.max(...part.map((r) => r.reduce((s, p) => s + p.W + 8, 0)));
    const height = part.reduce((s, r) => s + Math.max(...r.map((p) => p.H)) + 8, 0);
    const comp = [];
    let y = 0;
    for (const r of part) {
      let x = 0;
      for (const p of r) {
        comp.push({ input: p.buf, left: x, top: y });
        x += p.W + 8;
      }
      y += Math.max(...r.map((p) => p.H)) + 8;
    }
    n++;
    const file = path.join(OUT, `${tag}_${String(n).padStart(2, '0')}.png`);
    await sharp({ create: { width, height, channels: 3, background: '#111' } }).composite(comp).png().toFile(file);
    console.log(`${path.relative(ROOT, file)}: ${part.length} roads, ${width}x${height}`);
  }
}

function baked() {
  const doc = lanesDoc();
  const g = graphDoc();
  const proj = projector(g.origin);
  const pts = JSON.parse(fs.readFileSync(path.join(OUT, 'points.json'), 'utf8')).points;
  const out = {};
  for (const p of pts) {
    const w = proj.toWorld(p.lat, p.lon);
    const near = nearestStation(doc, p.road, w.x, w.z);
    out[p.id] = near?.cw ? { width: near.cw.width, lanes: near.cw.drive, edge: near.edge, cls: near.cls, d: Math.round(near.d * 10) / 10 } : null;
  }
  const tag = arg('--tag', 'after');
  fs.writeFileSync(path.join(OUT, `baked_${tag}.json`), JSON.stringify(out, null, 1) + '\n');
  console.log(`${Object.keys(out).length} points: harness/reports/map/widths/baked_${tag}.json`);
}

/**
 * A north up top view around a point: the satellite picture on the left, the same picture with the baked carriageways
 * over it on the right (green: open to cars, red: closed to cars, from the access step on the repaired graph).
 */
async function topview() {
  const lat = Number(arg('--lat'));
  const lon = Number(arg('--lon'));
  const half = Number(arg('--half', '110'));
  const title = arg('--title', '');
  const file = path.resolve(ROOT, arg('--out', 'harness/reports/map/widths/top.png'));
  const doc = lanesDoc();
  const g = graphDoc();
  const proj = projector(g.origin);
  const { runAccessStep } = await import('../bake/sources/accessio.ts');
  // --access-without <rule id,...>: the access as it was before those rules (a copy of access.json without them)
  let root = ROOT;
  const without = arg('--access-without') ? new Set(arg('--access-without').split(',')) : null;
  if (without) {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'widths-access-'));
    fs.mkdirSync(path.join(root, 'harness', 'data'), { recursive: true });
    fs.symlinkSync(path.join(ROOT, 'harness', 'data', 'areas'), path.join(root, 'harness', 'data', 'areas'));
    const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'access.json'), 'utf8'));
    file.rules = file.rules.filter((r) => !without.has(r.id));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'access.json'), JSON.stringify(file));
  }
  const access = runAccessStep(root, (a, b) => proj.toWorld(a, b), g).access;
  if (without) fs.rmSync(root, { recursive: true, force: true });
  const c = proj.toWorld(lat, lon);
  const S = 760;
  const k = S / (2 * half);
  const corners = [[-half, -half], [half, -half], [-half, half], [half, half]].map(([dx, dz]) => proj.toGeo(c.x + dx, c.z + dz));
  const sample = await imagery(corners, has('--offline'));
  const img = Buffer.alloc(S * S * 3, 60);
  if (sample) {
    const rgb = [0, 0, 0];
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const geo = proj.toGeo(c.x - half + (i + 0.5) / k, c.z - half + (j + 0.5) / k);
        sample(geo.lat, geo.lon, rgb);
        img.set(rgb, (j * S + i) * 3);
      }
    }
  }
  const X = (x) => f1((x - c.x + half) * k);
  const Y = (z) => f1((z - c.z + half) * k);
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">`];
  for (const s0 of doc.strips) {
    if (!s0.st.some((st) => Math.abs(st[0] - c.x) < half + 30 && Math.abs(st[1] - c.z) < half + 30)) continue;
    const left = [];
    const right = [];
    for (const st of s0.st) {
      const cw = carriageway(s0.lanes, st.slice(7));
      if (!cw) continue;
      left.push(`${X(st[0] + st[2] * cw.left)},${Y(st[1] + st[3] * cw.left)}`);
      right.push(`${X(st[0] + st[2] * cw.right)},${Y(st[1] + st[3] * cw.right)}`);
    }
    if (left.length < 2) continue;
    const a = access.get(s0.edge);
    const car = !a || a.modes.includes('car');
    const col = car ? '#2ecc71' : '#ff4d4f';
    svg.push(`<polygon points="${[...left, ...right.reverse()].join(' ')}" fill="${col}" fill-opacity="0.28" stroke="${col}" stroke-width="1.4"/>`);
  }
  svg.push(`<rect x="10" y="${S - 18}" width="${f1(20 * k)}" height="5" fill="#fff"/><text x="10" y="${S - 23}" font-family="Helvetica" font-size="12" fill="#fff" stroke="#000" stroke-width="0.4">20 m</text>`);
  svg.push('</svg>');
  const base = await sharp(img, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
  const over = await sharp(base).composite([{ input: Buffer.from(svg.join('')), left: 0, top: 0 }]).png().toBuffer();
  const head = 30;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * S + 10}" height="${head}"><rect width="100%" height="100%" fill="#222"/><text x="8" y="20" font-family="Helvetica" font-size="14" fill="#fff">${esc(title)}  Esri World Imagery (left), baked carriageways over it (right: green open to cars, red closed), ${2 * half} m across, north up</text></svg>`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: 2 * S + 10, height: S + head, channels: 3, background: '#222' } }).composite([{ input: Buffer.from(text), left: 0, top: 0 }, { input: base, left: 0, top: head }, { input: over, left: S + 10, top: head }]).png().toFile(file);
  console.log(path.relative(ROOT, file));
}

/** Per road name: the kerb to kerb widths of its strips, weighted by length (metres of road at each width). */
function namedWidths(doc) {
  const out = new Map();
  for (const s0 of doc.strips) {
    if (!s0.name || s0.kind !== 'road') continue;
    const r = out.get(s0.name) ?? { len: 0, at: new Map() };
    for (let k = 1; k < s0.st.length; k++) {
      const cw = carriageway(s0.lanes, s0.st[k].slice(7));
      if (!cw) continue;
      const d = Math.hypot(s0.st[k][0] - s0.st[k - 1][0], s0.st[k][1] - s0.st[k - 1][1]);
      const w = Math.round(cw.width * 10) / 10;
      r.at.set(w, (r.at.get(w) ?? 0) + d);
      r.len += d;
    }
    out.set(s0.name, r);
  }
  return out;
}
const widthText = (r) => (r ? [...r.at].sort((a, b) => b[1] - a[1]).filter(([, l], i) => i === 0 || l >= 0.1 * r.len).slice(0, 3).map(([w, l]) => `${w} (${Math.round((100 * l) / r.len)}%)`).join(', ') : '-');

/** The table of measured against baked widths: harness/reports/map/widths_P2-046.md. */
function table() {
  const survey = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'road_widths.json'), 'utf8'));
  const before = JSON.parse(fs.readFileSync(path.join(OUT, 'baked_before.json'), 'utf8'));
  const doc = lanesDoc();
  const g = graphDoc();
  const proj = projector(g.origin);
  const after = (p, name) => {
    const w = proj.toWorld(p.lat, p.lon);
    return nearestStation(doc, name, w.x, w.z)?.cw?.width ?? null;
  };
  const pct = (b, m) => (b === null || b === undefined ? '-' : `${b > m ? '+' : ''}${Math.round((100 * (b - m)) / m)}%`);
  const L = ['# Road widths measured against the bake (P2-046)', '',
    `Measured kerb to kerb from Esri World Imagery (zoom 19 tiles, about 0.24 m a pixel, fetched 2026-11-15) on the ruler sheets of \`tools/inspector/widthsheet.mjs\` (harness/reports/map/widths/before_*.png). Baked: the lane model's carriageway (drive lanes plus parking or gore beside them, no kerb) at the station nearest the point, before and after this task. Each carriageway of a divided road is measured on its own. Data: \`harness/data/road_widths.json\`. Readings are good to about 1 m; trees hide the kerbs on most Lutyens roads.`, '',
    '## Fixed roads (applied by the repair layer)', '', '| Road | Point | Measured m | Baked before m | Baked after m | After vs measured |', '|---|---|---|---|---|---|'];
  const summary = [];
  for (const r of survey.roads) {
    const errs = [];
    for (const p of r.points) {
      const b = before[p.id]?.width ?? null;
      const a = after(p, r.name);
      if (a !== null) errs.push(Math.abs(a - p.width) / p.width);
      L.push(`| ${r.name} | ${p.id} | ${p.width} | ${b ?? '-'} | ${a ?? '-'} | ${pct(a, p.width)} |`);
    }
    const mean = r.points.reduce((s0, p) => s0 + p.width, 0) / r.points.length;
    const afterMean = r.points.map((p) => after(p, r.name)).filter((x) => x !== null);
    const am = afterMean.length ? afterMean.reduce((s0, x) => s0 + x, 0) / afterMean.length : null;
    summary.push(`| ${r.name}${r.near ? ' (one stretch)' : ''} | ${r.points.length} | ${f1(mean)} | ${r.width}${r.lanes ? ` (${r.lanes} lanes)` : ''} | ${am === null ? '-' : f1(am)} | ${am === null ? '-' : pct(am, mean)} | ${am !== null && Math.abs(am - mean) / mean <= 0.15 ? 'yes' : 'NO'} |`);
  }
  L.push('', '## Fixed roads, summary', '', '| Road | Points | Measured mean m | Survey width | Baked after mean m | After vs measured | Within 15% |', '|---|---|---|---|---|---|---|', ...summary);
  L.push('', '## Measured and not changed', '', '| Road | Point | Measured m | Baked m | Note |', '|---|---|---|---|---|');
  for (const c of survey.checked ?? []) for (const p of c.points) L.push(`| ${c.name} | ${p.id} | ${p.width} | ${after(p, c.name) ?? '-'} | ${c.note} |`);
  // every named road of the pilot: what the bake has now, and whether it was measured
  const beforeFile = arg('--before-lanes');
  const was = beforeFile ? namedWidths(JSON.parse(fs.readFileSync(path.resolve(beforeFile), 'utf8'))) : null;
  const now = namedWidths(doc);
  const measured = new Set([...survey.roads.map((r) => r.name), ...(survey.checked ?? []).map((c) => c.name)]);
  const tried = new Set(JSON.parse(fs.readFileSync(path.join(OUT, 'points.json'), 'utf8')).points.map((p) => p.road));
  L.push('', '## Every named pilot road', '', 'Baked kerb to kerb width by share of the road\'s length (largest first). Status: fixed (in road_widths.json), checked (measured, not changed), sheet only (on a ruler sheet, kerbs not read: hidden under trees, stalls, or the sheet was left for a follow-up), not measured (not on a sheet in this pass).', '',
    `| Road | Length m | Baked before m | Baked after m | Status |`, '|---|---|---|---|---|');
  for (const [name, r] of [...now].sort((a, b) => b[1].len - a[1].len)) {
    const st = survey.roads.some((x) => x.name === name) ? 'fixed' : measured.has(name) ? 'checked' : tried.has(name) ? 'sheet only' : 'not measured';
    L.push(`| ${name} | ${Math.round(r.len)} | ${was ? widthText(was.get(name)) : '-'} | ${widthText(r)} | ${st} |`);
  }
  const file = path.join(ROOT, 'harness', 'reports', 'map', 'widths_P2-046.md');
  fs.writeFileSync(file, L.join('\n') + '\n');
  console.log(`${path.relative(ROOT, file)}: ${survey.roads.length} fixed roads, ${now.size} named roads`);
}

/** Three panels from two top views of the same place: the picture, the baked roads before, the baked roads after. */
async function compare() {
  const before = path.resolve(arg('--before'));
  const after = path.resolve(arg('--after'));
  const out = path.resolve(ROOT, arg('--out'));
  const mb = await sharp(before).metadata();
  const S = (mb.width - 10) / 2;
  const head = 30;
  const H = mb.height - head;
  const part = (f, left) => sharp(f).extract({ left, top: head, width: S, height: H }).toBuffer();
  const W = 3 * S + 20;
  const lab = (x, t) => `<text x="${x + 8}" y="${head + 22}" font-family="Helvetica" font-size="16" font-weight="bold" fill="#fff" stroke="#000" stroke-width="0.6">${t}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + head}"><text x="8" y="20" font-family="Helvetica" font-size="14" fill="#fff">${esc(arg('--title', ''))}</text>${lab(0, 'Esri World Imagery')}${lab(S + 10, 'Before')}${lab(2 * S + 20, 'After')}</svg>`;
  await sharp({ create: { width: W, height: H + head, channels: 3, background: '#222' } })
    .composite([{ input: await part(before, 0), left: 0, top: head }, { input: await part(before, S + 10), left: S + 10, top: head }, { input: await part(after, S + 10), left: 2 * S + 20, top: head }, { input: Buffer.from(svg), left: 0, top: 0 }])
    .png().toFile(out);
  console.log(path.relative(ROOT, out));
}

const cmd = args[0];
if (cmd === 'points') points();
else if (cmd === 'sheets') await sheets();
else if (cmd === 'baked') baked();
else if (cmd === 'topview') await topview();
else if (cmd === 'table') table();
else if (cmd === 'compare') await compare();
else if (cmd) {
  console.log('usage: widthsheet.mjs points | sheets | baked');
  process.exit(1);
}
