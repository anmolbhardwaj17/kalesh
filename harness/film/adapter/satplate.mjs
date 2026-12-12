#!/usr/bin/env node
// Satellite plate (P2X-010): a sharp, north-up satellite still of a world rectangle at native size, aligned with the game.
//
//   node harness/film/adapter/satplate.mjs [make] [--rect x0,x1,y0,y1] [--margin 60] [--frame 1080x1920] [--push 0]
//        [--fov 40] [--zoom 19] [--min-zoom 18] [--name corridor] [--out <dir>] [--cache <dir>] [--offline]
//   node harness/film/adapter/satplate.mjs plan --plate <dir> [--file <plan.json>]
//   node harness/film/adapter/satplate.mjs overlay --plate <dir> --shot <png|jpg> --marks "A:px,py:gx,gy;B:..." [--max-pct 2]
//   node harness/film/adapter/satplate.mjs --help
//
// make     Esri World Imagery tiles at --zoom (19), or the best zoom down to --min-zoom (18) where no tile is the grey
//          "no data" tile, mosaicked and resampled pixel by pixel into the game projection (tools/geo/projection.ts, game
//          km: x east, y north of India Gate), north up. The plate is --rect (km, default the golden corridor) plus
//          --margin metres, grown about its middle to the --frame shape and at least the frame's pixels (and --push more
//          for a push-in), at the source's own metres per pixel: never above native size. Writes <out>/plate.png and
//          <out>/plate.json (source, zoom, fetch date, credit, metres per pixel, the box, and the camera key: the height
//          over the ground and the vertical fov at which the game's top view in the frame shape shows the same box).
//          Out: harness/reports/film/satplate/<name>/ (gitignored); raw tiles are cached under harness/reports/film/
//          satplate/cache/ and never committed. The tile service gets a generic User-Agent and nothing else.
// plan     a cutroom plan (one top-view shot at the plate's camera key, life off, noon) for `film.mjs scout --plan`.
// overlay  the alignment check: marks are the same road corner in plate pixels (px,py) and in the game still (gx,gy);
//          prints each offset in percent of the frame width, writes <plate>/overlay_<shot>.jpg (plate, game, a 50/50
//          blend and a close crop per mark) and exits 1 when any offset is over --max-pct.
// A wrong flag or command prints this usage and exits 2.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { worldToGeo } from '../../../tools/geo/projection.ts';
import { CORRIDOR_KM } from './shots.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const SOURCE = Object.freeze({
  name: 'Esri World Imagery',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  credit: 'Satellite: Esri World Imagery (Esri, Maxar, Earthstar Geographics, and the GIS User Community)',
});
/** The only header the tile service gets: a generic client name (no project or owner name). */
export const USER_AGENT = 'tile-client/1.0';
export const TILE = 256;
/** REELS.md "Shot rules": a satellite still is at least 1080 px wide for the shown area, zoom 18 to 19. */
export const MIN_WIDTH_PX = 1080;
export const MIN_ZOOM = 18;
export const MAX_SIDE_PX = 8192;
export const MAX_TILES = 1024;
/** The documented tile offset (zone_views.json _format) when the bake's game/world/tiles/index.json is missing. */
export const DEFAULT_OFFSET = Object.freeze([621.6, 467.2]);
const A = 6378137;
const E2 = (1 / 298.257223563) * (2 - 1 / 298.257223563);
const RAD = Math.PI / 180;

export class Refusal extends Error {}
const refuse = (msg) => { throw new Refusal(`satplate: ${msg}`); };

/** "x0,x1,y0,y1" (km) as numbers; refused unless four finite numbers with x0 < x1 and y0 < y1. */
export function parseRect(s) {
  const v = String(s).split(',').map((t) => Number(t.trim()));
  if (v.length !== 4 || !v.every(Number.isFinite)) refuse(`--rect ${s} is not four numbers x0,x1,y0,y1 (km)`);
  if (!(v[0] < v[1]) || !(v[2] < v[3])) refuse(`--rect ${s} needs x0 < x1 and y0 < y1`);
  return v;
}

/** "WxH" as [W, H]; refused below the shot rule's 1080 px width. */
export function parseFrame(s) {
  const m = /^(\d+)x(\d+)$/.exec(String(s));
  if (!m) refuse(`--frame ${s} is not WxH`);
  const f = [Number(m[1]), Number(m[2])];
  if (f[0] < MIN_WIDTH_PX) refuse(`--frame ${s}: a satellite still is at least ${MIN_WIDTH_PX} px wide for the shown area (REELS.md Shot rules)`);
  if (f[0] > MAX_SIDE_PX || f[1] > MAX_SIDE_PX || f[1] < 16) refuse(`--frame ${s} is out of range`);
  return f;
}

/** Global Web Mercator pixel of a point at zoom z (the tiles' grid: x east, y south, 256 px a tile). */
export function mercPx(lat, lon, z) {
  const n = TILE * 2 ** z;
  const s = Math.sin(lat * RAD);
  return { gx: ((lon + 180) / 360) * n, gy: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

/** Ground metres of one source pixel at zoom z: east-west (the larger side, the plate's metres per pixel) and the
 *  north-south share of it (Web Mercator is not conformal on the ellipsoid: about 0.5 % shorter here). */
export function nativeMpp(lat, z) {
  const s2 = Math.sin(lat * RAD) ** 2;
  const ew = ((2 * Math.PI * A) / (TILE * 2 ** z)) * Math.cos(lat * RAD) / Math.sqrt(1 - E2 * s2);
  return { mpp: ew, ns_ratio: (1 - E2) / (1 - E2 * s2) };
}

/** The plate's box: rect plus margin, grown about its middle to the frame shape, at least frame pixels, times 1 + push. */
export function plateFrame(rect, { margin = 60, frame = [1080, 1920], mpp, push = 0 }) {
  if (!(margin >= 0)) refuse(`--margin ${margin} must be 0 or more metres`);
  if (!(push >= 0 && push <= 0.5)) refuse(`--push ${push} must be 0 to 0.5`);
  const [x0, x1, y0, y1] = rect;
  const needW = (x1 - x0) * 1000 + 2 * margin;
  const needH = (y1 - y0) * 1000 + 2 * margin;
  const scale = Math.max(needW / (frame[0] * mpp), needH / (frame[1] * mpp), 1) * (1 + push);
  const width = Math.ceil(frame[0] * scale - 1e-9);
  const height = Math.ceil(frame[1] * scale - 1e-9);
  if (width > MAX_SIDE_PX || height > MAX_SIDE_PX) refuse(`the plate would be ${width}x${height} px (over ${MAX_SIDE_PX}): ask for a smaller rectangle`);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hw = (width * mpp) / 2000;
  const hh = (height * mpp) / 2000;
  return { center_km: [cx, cy], width, height, mpp, box_km: [cx - hw, cx + hw, cy - hh, cy + hh], need_m: [needW, needH] };
}

/** Lat and lon of a game km point (x east, y north of the origin; the projection's z is -y * 1000). */
export const geoOfKm = (xKm, yKm) => worldToGeo(xKm * 1000, -yKm * 1000);

/** The tiles under a km box at zoom z, one pixel of pad for the bilinear sample: {x0, x1, y0, y1, count}. */
export function tilesFor(box, z) {
  const pts = [[box[0], box[2]], [box[0], box[3]], [box[1], box[2]], [box[1], box[3]]].map(([x, y]) => { const g = geoOfKm(x, y); return mercPx(g.lat, g.lon, z); });
  const gx = pts.map((p) => p.gx);
  const gy = pts.map((p) => p.gy);
  const t = { x0: Math.floor((Math.min(...gx) - 2) / TILE), x1: Math.floor((Math.max(...gx) + 2) / TILE), y0: Math.floor((Math.min(...gy) - 2) / TILE), y1: Math.floor((Math.max(...gy) + 2) / TILE) };
  return { ...t, count: (t.x1 - t.x0 + 1) * (t.y1 - t.y0 + 1) };
}

/** True for the service's grey "map data not yet available" tile: small, flat and grey (sharp stats channels). */
export function isBlankTile(bytes, channels) {
  if (bytes > 6000 || !channels?.length) return false;
  const means = channels.slice(0, 3).map((c) => c.mean);
  return channels.slice(0, 3).every((c) => c.stdev < 8) && Math.max(...means) - Math.min(...means) < 3;
}

/** The camera key at which the game's top view in the frame shape shows the plate's box: straight down over its middle,
 *  height over the ground from the vertical fov (Godot keeps the height: fov is vertical). World = km * 1000 + offset. */
export function cameraKey(plate, { fov = 40, offset = DEFAULT_OFFSET } = {}) {
  if (!(fov >= 5 && fov <= 120)) refuse(`--fov ${fov} must be 5 to 120 degrees`);
  const groundH = plate.height * plate.mpp;
  const h = groundH / (2 * Math.tan((fov * RAD) / 2));
  const x = plate.center_km[0] * 1000 + offset[0];
  const z = -plate.center_km[1] * 1000 + offset[1];
  const r = (v) => Math.round(v * 1000) / 1000;
  return { t: 0, pos: [r(x), r(h), r(z)], look: [r(x), 0, r(z - 0.01)], fov, ground_rel: true, height_m: r(h), ground_m: [r(plate.width * plate.mpp), r(groundH)] };
}

/** Plate pixels from the mosaic: each pixel centre is a game km point, through the projection to lat and lon, to the
 *  zoom's Web Mercator pixel, sampled bilinearly. mosaic: {data (RGB), width, height, gx0, gy0} (global px of its corner). */
export function resample(mosaic, plate, z) {
  const { width: W, height: H, mpp, box_km: box } = plate;
  const out = Buffer.alloc(W * H * 3);
  let outside = 0;
  const md = mosaic.data;
  const mw = mosaic.width;
  for (let j = 0; j < H; j++) {
    const yKm = box[3] - ((j + 0.5) * mpp) / 1000;
    for (let i = 0; i < W; i++) {
      const g = geoOfKm(box[0] + ((i + 0.5) * mpp) / 1000, yKm);
      const m = mercPx(g.lat, g.lon, z);
      const u = m.gx - mosaic.gx0 - 0.5;
      const v = m.gy - mosaic.gy0 - 0.5;
      const iu = Math.floor(u);
      const iv = Math.floor(v);
      if (iu < 0 || iv < 0 || iu + 1 >= mw || iv + 1 >= mosaic.height) { outside++; continue; }
      const fu = u - iu;
      const fv = v - iv;
      const a = (iv * mw + iu) * 3;
      const b = a + mw * 3;
      const o = (j * W + i) * 3;
      for (let c = 0; c < 3; c++) {
        const top = md[a + c] * (1 - fu) + md[a + 3 + c] * fu;
        const bot = md[b + c] * (1 - fu) + md[b + 3 + c] * fu;
        out[o + c] = Math.round(top * (1 - fv) + bot * fv);
      }
    }
  }
  return { data: out, outside };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One tile: from the cache, else the service (three tries). {buf, blank, cached, file} or {error}. */
async function getTile(z, x, y, { cacheDir, offline, fetchFn }) {
  const dir = path.join(cacheDir, String(z), String(y));
  const file = path.join(dir, `${x}.jpg`);
  if (fs.existsSync(path.join(dir, `${x}.blank`))) return { blank: true, cached: true };
  if (fs.existsSync(file)) return { buf: fs.readFileSync(file), cached: true, file };
  if (offline) return { error: 'not cached (offline)' };
  const url = SOURCE.url.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x));
  let last = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchFn(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok) { last = `HTTP ${res.status}`; if (res.status === 404) break; await sleep(300 * (attempt + 1)); continue; }
      const stats = await sharp(buf).stats();
      fs.mkdirSync(dir, { recursive: true });
      if (isBlankTile(buf.length, stats.channels)) { fs.writeFileSync(path.join(dir, `${x}.blank`), ''); return { blank: true, cached: false }; }
      fs.writeFileSync(file, buf);
      return { buf, cached: false, file };
    } catch (e) {
      last = e.message;
      await sleep(300 * (attempt + 1));
    }
  }
  return { error: last || 'no answer' };
}

/** All tiles of a range at zoom z, six at a time; {tiles: Map "x,y" -> buf, files, missing: [why]}. */
async function getTiles(z, t, opts) {
  const jobs = [];
  for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) jobs.push([x, y]);
  const tiles = new Map();
  const files = [];
  const missing = [];
  let fetched = 0;
  for (let k = 0; k < jobs.length; k += 6) {
    const got = await Promise.all(jobs.slice(k, k + 6).map(([x, y]) => getTile(z, x, y, opts).then((r) => [x, y, r])));
    for (const [x, y, r] of got) {
      if (r.buf) { tiles.set(`${x},${y}`, r.buf); files.push(r.file); if (!r.cached) fetched++; }
      else missing.push(`${z}/${y}/${x} ${r.blank ? 'no data at this zoom' : r.error}`);
    }
    if (missing.length) break;
  }
  return { tiles, files, missing, fetched };
}

/** The mosaic of a tile range as RGB. */
async function mosaicOf(tiles, t) {
  const width = (t.x1 - t.x0 + 1) * TILE;
  const height = (t.y1 - t.y0 + 1) * TILE;
  const data = Buffer.alloc(width * height * 3);
  for (const [k, buf] of tiles) {
    const [x, y] = k.split(',').map(Number);
    const raw = await sharp(buf).removeAlpha().resize(TILE, TILE, { fit: 'fill' }).raw().toBuffer();
    const ox = (x - t.x0) * TILE;
    const oy = (y - t.y0) * TILE;
    for (let r = 0; r < TILE; r++) raw.copy(data, ((oy + r) * width + ox) * 3, r * TILE * 3, (r + 1) * TILE * 3);
  }
  return { data, width, height, gx0: t.x0 * TILE, gy0: t.y0 * TILE };
}

/** The bake's tile offset (game/world/tiles/index.json), else the documented one. */
export function offsetOf(root = ROOT) {
  const f = path.join(root, 'game', 'world', 'tiles', 'index.json');
  try { const o = JSON.parse(fs.readFileSync(f, 'utf8')).offset; if (Array.isArray(o) && o.length === 2) return { offset: o, from: 'game/world/tiles/index.json' }; } catch { /* no bake here */ }
  return { offset: [...DEFAULT_OFFSET], from: 'default (no game/world/tiles/index.json)' };
}

/**
 * Makes a plate. opts: rect (km), margin, frame, push, fov, zoom, minZoom, out, cacheDir, offline, fetchFn, offset, log.
 * Returns the sidecar record (also written as <out>/plate.json beside <out>/plate.png).
 */
export async function makePlate(opts) {
  const { rect = [...CORRIDOR_KM], margin = 60, frame = [1080, 1920], push = 0, fov = 40, zoom = 19, minZoom = MIN_ZOOM, out, cacheDir, offline = false, fetchFn = globalThis.fetch, log = () => {} } = opts;
  if (!out || !cacheDir) refuse('makePlate needs out and cacheDir');
  if (!(Number.isInteger(zoom) && Number.isInteger(minZoom) && zoom >= minZoom)) refuse(`--zoom ${zoom} and --min-zoom ${minZoom} must be whole numbers with zoom >= min-zoom`);
  if (minZoom < MIN_ZOOM) refuse(`--min-zoom ${minZoom}: below zoom ${MIN_ZOOM} the plate is blurry (REELS.md Shot rules: zoom 18 to 19)`);
  const offset = opts.offset ? { offset: opts.offset, from: 'given' } : offsetOf();
  const mid = geoOfKm((rect[0] + rect[1]) / 2, (rect[2] + rect[3]) / 2);
  const tried = [];
  for (let z = zoom; z >= minZoom; z--) {
    const { mpp, ns_ratio } = nativeMpp(mid.lat, z);
    const plate = plateFrame(rect, { margin, frame, mpp, push });
    const t = tilesFor(plate.box_km, z);
    if (t.count > MAX_TILES) refuse(`${t.count} tiles at zoom ${z} (over ${MAX_TILES}): ask for a smaller rectangle`);
    log(`zoom ${z}: ${plate.width}x${plate.height} px at ${mpp.toFixed(4)} m/px, ${t.count} tiles`);
    const got = await getTiles(z, t, { cacheDir, offline, fetchFn });
    if (got.missing.length) { tried.push(`zoom ${z}: ${got.missing[0]}`); log(`zoom ${z} refused: ${got.missing[0]}`); continue; }
    const mosaic = await mosaicOf(got.tiles, t);
    const r = resample(mosaic, plate, z);
    if (r.outside) refuse(`${r.outside} plate pixels fell outside the mosaic at zoom ${z} (a tile range bug)`);
    fs.mkdirSync(out, { recursive: true });
    await sharp(r.data, { raw: { width: plate.width, height: plate.height, channels: 3 } }).png({ compressionLevel: 6 }).toFile(path.join(out, 'plate.png'));
    const fetchedAt = new Date(Math.max(...got.files.map((f) => fs.statSync(f).mtimeMs)));
    const camera = cameraKey(plate, { fov, offset: offset.offset });
    const rec = {
      tool: 'satplate (P2X-010)', image: 'plate.png', source: SOURCE.name, source_url: SOURCE.url, credit: SOURCE.credit,
      zoom: z, fetched: fetchedAt.toISOString().slice(0, 10), fetched_now: got.fetched, tiles: { ...t },
      rect_km: rect, margin_m: margin, frame, push, center_km: plate.center_km.map((v) => Number(v.toFixed(6))),
      box_km: plate.box_km.map((v) => Number(v.toFixed(6))), width: plate.width, height: plate.height,
      mpp: Number(mpp.toFixed(6)), ns_ratio: Number(ns_ratio.toFixed(6)), native: true, north_up: true,
      shown_width_px: plate.width, shown_width_ok: plate.width >= MIN_WIDTH_PX,
      offset: offset.offset, offset_from: offset.from, camera, tried,
      note: 'Native size: one plate pixel is one source pixel east-west; north-south the source is resampled by ns_ratio (no upscale). The camera key gives the game top view in the frame shape that shows box_km edge to edge (pos y is metres over the ground, ground_rel).',
    };
    fs.writeFileSync(path.join(out, 'plate.json'), `${JSON.stringify(rec, null, 2)}\n`);
    return rec;
  }
  refuse(`no zoom from ${zoom} down to ${minZoom} has every tile: ${tried.join('; ')}`);
}

/** The cutroom plan of the plate's matching top view (one still is enough: 2 s, life off, noon, haze 0.2: from 700 m up the
 *  game's full fog washes the ground out, and the check needs the road edges). */
export function planOf(rec, name = 'corridor') {
  const { t, pos, look, fov } = rec.camera;
  return {
    piece: `satplate_${name}`, line: 'the game top view that matches the satellite plate, for the alignment check',
    scout: { id: `satplate_${name}` }, shapes: [`${rec.frame[0]}x${rec.frame[1]}`],
    shots: [{
      id: 'top', why: 'the game top view at the plate camera key, laid over the plate', duration_s: 2, light: { time: 'noon' },
      lens: { focal_mm: Number((12 / Math.tan((fov * RAD) / 2)).toFixed(1)) }, move: { type: 'static' }, capture: { keys: [{ t, pos, look, fov }], ground_rel: true, haze: 0.2, life: 'off', subject: { kind: 'place', id: 'PD-01' } } }],
  };
}

/** "A:px,py:gx,gy;B:..." as [{label, plate: [x, y], game: [x, y]}]. */
export function parseMarks(s) {
  const marks = String(s).split(';').map((t) => t.trim()).filter(Boolean).map((t) => {
    const m = /^([\w-]+):(-?[\d.]+),(-?[\d.]+):(-?[\d.]+),(-?[\d.]+)$/.exec(t);
    if (!m) refuse(`mark "${t}" is not label:px,py:gx,gy`);
    return { label: m[1], plate: [Number(m[2]), Number(m[3])], game: [Number(m[4]), Number(m[5])] };
  });
  if (!marks.length) refuse('--marks names no mark');
  return marks;
}

/** Offsets of the marks in percent of the frame width (each image's own width is its frame width). */
export function markOffsets(marks, plateSize, shotSize) {
  return marks.map((m) => {
    const dx = (m.game[0] / shotSize[0] - m.plate[0] / plateSize[0]) * 100;
    const dy = (m.game[1] / shotSize[0] - m.plate[1] / plateSize[0]) * 100;
    return { label: m.label, dx_pct: Number(dx.toFixed(3)), dy_pct: Number(dy.toFixed(3)), pct: Number(Math.hypot(dx, dy).toFixed(3)) };
  });
}

const svgMarks = (marks, sx, sy, gx, gy, r = 9) => marks.map((m) => {
  const [px, py] = [m.plate[0] * sx, m.plate[1] * sy];
  const [qx, qy] = [m.game[0] * gx, m.game[1] * gy];
  return `<circle cx="${px}" cy="${py}" r="${r}" fill="none" stroke="#00e676" stroke-width="2.5"/><path d="M ${qx - r} ${qy} h ${2 * r} M ${qx} ${qy - r} v ${2 * r}" stroke="#ff1744" stroke-width="2.5"/><text x="${px + r + 3}" y="${py - r}" font-family="Helvetica" font-size="15" font-weight="bold" fill="#fff" stroke="#000" stroke-width="0.6">${m.label}</text>`;
}).join('');

/** The overlay sheet: plate, game still and a 50/50 blend at one scale, then a close crop of each mark. Returns the file. */
export async function overlaySheet({ plateFile, shotFile, marks, out }) {
  const pm = await sharp(plateFile).metadata();
  const sm = await sharp(shotFile).metadata();
  const PW = 520;
  const PH = Math.round((PW * pm.height) / pm.width);
  const plate = await sharp(plateFile).removeAlpha().resize(PW, PH).raw().toBuffer();
  const shot = await sharp(shotFile).removeAlpha().resize(PW, PH, { fit: 'fill' }).raw().toBuffer();
  const blend = Buffer.alloc(plate.length);
  for (let i = 0; i < plate.length; i++) blend[i] = (plate[i] + shot[i]) >> 1;
  const sx = PW / pm.width;
  const gx = PW / sm.width;
  const gy = PH / sm.height;
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}">${svgMarks(marks, sx, sx, gx, gy)}</svg>`);
  const panel = (buf) => sharp(buf, { raw: { width: PW, height: PH, channels: 3 } }).composite([{ input: svg }]).png().toBuffer();
  const C = 260;
  const half = Math.round(80 * (pm.width / 1080));
  const crops = [];
  const shotAtPlate = await sharp(shotFile).resize(pm.width, pm.height, { fit: 'fill' }).png().toBuffer();
  for (const m of marks) {
    const cx = Math.round(m.plate[0]);
    const cy = Math.round(m.plate[1]);
    const box = { left: Math.max(0, cx - half), top: Math.max(0, cy - half), width: 2 * half, height: 2 * half };
    box.left = Math.min(box.left, pm.width - box.width);
    box.top = Math.min(box.top, pm.height - box.height);
    const k = C / box.width;
    const loc = { ...m, plate: [m.plate[0] - box.left, m.plate[1] - box.top], game: [m.game[0] * (pm.width / sm.width) - box.left, m.game[1] * (pm.height / sm.height) - box.top] };
    const mk = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${C}" height="${C}">${svgMarks([loc], k, k, k, k, 12)}</svg>`);
    const a = await sharp(plateFile).extract(box).resize(C, C).composite([{ input: mk }]).png().toBuffer();
    // one resize per sharp pipeline: the still at plate size first, then the crop
    const g = await sharp(shotAtPlate).extract(box).resize(C, C).composite([{ input: mk }]).png().toBuffer();
    crops.push(a, g);
  }
  const gap = 8;
  const W = 3 * PW + 4 * gap;
  const rows = Math.ceil(crops.length / 6);
  const H = PH + 2 * gap + rows * (C + gap) + 30;
  const comp = [
    { input: await panel(plate), left: gap, top: gap + 30 },
    { input: await panel(shot), left: 2 * gap + PW, top: gap + 30 },
    { input: await panel(blend), left: 3 * gap + 2 * PW, top: gap + 30 },
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="30"><text x="${gap}" y="21" font-family="Helvetica" font-size="17" fill="#fff">satellite plate (green rings) | game top view (red crosses) | 50/50 blend | close crops: plate, game per mark</text></svg>`), left: 0, top: 0 },
  ];
  crops.forEach((c, i) => comp.push({ input: c, left: gap + (i % 6) * (C + gap), top: PH + 2 * gap + 30 + Math.floor(i / 6) * (C + gap) }));
  await sharp({ create: { width: W, height: H, channels: 3, background: '#16181c' } }).composite(comp).jpeg({ quality: 88 }).toFile(out);
  return out;
}

export function usage() {
  const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const end = lines.findIndex((l, i) => i > 0 && !l.startsWith('//'));
  return lines.slice(1, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
}

const FLAGS = {
  make: { rect: 1, margin: 1, frame: 1, push: 1, fov: 1, zoom: 1, 'min-zoom': 1, name: 1, out: 1, cache: 1, offline: 0 },
  plan: { plate: 1, file: 1 },
  overlay: { plate: 1, shot: 1, marks: 1, 'max-pct': 1 },
};

/** argv as {cmd, o}; a wrong command or flag throws Refusal with code 2. */
export function parseArgs(argv) {
  const cmd = argv[0] && !argv[0].startsWith('-') ? argv[0] : 'make';
  const rest = argv[0] && !argv[0].startsWith('-') ? argv.slice(1) : argv;
  const spec = FLAGS[cmd];
  const bad = (msg) => { const e = new Refusal(`satplate: ${msg}`); e.code = 2; throw e; };
  if (!spec) bad(`unknown command ${cmd}`);
  const o = {};
  for (let i = 0; i < rest.length; i++) {
    const m = /^--([\w-]+)$/.exec(rest[i]);
    if (!m || !(m[1] in spec)) bad(`unknown flag ${rest[i]} for ${cmd}`);
    if (spec[m[1]]) { if (i + 1 >= rest.length) bad(`--${m[1]} needs a value`); o[m[1]] = rest[++i]; } else o[m[1]] = true;
  }
  return { cmd, o };
}

const num = (o, k, d) => { if (o[k] === undefined) return d; const v = Number(o[k]); if (!Number.isFinite(v)) refuse(`--${k} ${o[k]} is not a number`); return v; };

export async function main(argv, { log = console.log, err = console.error } = {}) {
  if (argv.includes('--help') || argv.includes('-h')) { log(usage()); return 0; }
  let p;
  try { p = parseArgs(argv); } catch (e) { err(`${e.message}\n\n${usage()}`); return e.code || 2; }
  const { cmd, o } = p;
  try {
    if (cmd === 'make') {
      const name = o.name || 'corridor';
      const out = path.resolve(o.out || path.join(ROOT, 'harness', 'reports', 'film', 'satplate', name));
      const cacheDir = path.resolve(o.cache || path.join(ROOT, 'harness', 'reports', 'film', 'satplate', 'cache'));
      const rec = await makePlate({
        rect: o.rect ? parseRect(o.rect) : [...CORRIDOR_KM], margin: num(o, 'margin', 60), frame: parseFrame(o.frame || '1080x1920'),
        push: num(o, 'push', 0), fov: num(o, 'fov', 40), zoom: num(o, 'zoom', 19), minZoom: num(o, 'min-zoom', MIN_ZOOM), out, cacheDir, offline: !!o.offline,
        log: (s) => log(`satplate: ${s}`),
      });
      log(`satplate: ${path.join(out, 'plate.png')}: ${rec.width}x${rec.height} px at ${rec.mpp} m/px (${(rec.width * rec.mpp).toFixed(1)} x ${(rec.height * rec.mpp).toFixed(1)} m), zoom ${rec.zoom}, fetched ${rec.fetched} (${rec.fetched_now} tiles now), shown width ${rec.shown_width_px} px ${rec.shown_width_ok ? '>=' : '<'} ${MIN_WIDTH_PX}`);
      log(`satplate: box km x ${rec.box_km[0].toFixed(4)} to ${rec.box_km[1].toFixed(4)}, y ${rec.box_km[2].toFixed(4)} to ${rec.box_km[3].toFixed(4)}; camera key pos ${rec.camera.pos.join(', ')} (height ${rec.camera.height_m} m over the ground), fov ${rec.camera.fov} vertical, frame ${rec.frame.join('x')}`);
      log(`satplate: credit "${rec.credit}"`);
      return 0;
    }
    if (!o.plate) refuse(`${cmd} needs --plate <dir>`);
    const dir = path.resolve(o.plate);
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'plate.json'), 'utf8'));
    if (cmd === 'plan') {
      const file = path.resolve(o.file || path.join(dir, 'plan.json'));
      fs.writeFileSync(file, `${JSON.stringify(planOf(rec, path.basename(dir)), null, 2)}\n`);
      log(`satplate: plan ${file}: node harness/bin/film.mjs scout --plan ${path.relative(ROOT, file)}`);
      return 0;
    }
    if (!o.shot || !o.marks) refuse('overlay needs --shot and --marks');
    const marks = parseMarks(o.marks);
    const sm = await sharp(path.resolve(o.shot)).metadata();
    const offs = markOffsets(marks, [rec.width, rec.height], [sm.width, sm.height]);
    const max = num(o, 'max-pct', 2);
    for (const r of offs) log(`satplate: mark ${r.label}: dx ${r.dx_pct.toFixed(2)} %, dy ${r.dy_pct.toFixed(2)} %, offset ${r.pct.toFixed(2)} % of the frame width (${((r.pct / 100) * sm.width).toFixed(1)} px of ${sm.width}, ${((r.pct / 100) * rec.width * rec.mpp).toFixed(1)} m)`);
    const sheet = await overlaySheet({ plateFile: path.join(dir, rec.image), shotFile: path.resolve(o.shot), marks, out: path.join(dir, `overlay_${path.basename(o.shot).replace(/\.\w+$/, '')}.jpg`) });
    const worst = Math.max(...offs.map((r) => r.pct));
    log(`satplate: worst ${worst.toFixed(2)} % (limit ${max} %): ${worst <= max ? 'aligned' : 'NOT aligned'}; sheet ${sheet}`);
    return worst <= max ? 0 : 1;
  } catch (e) {
    if (e instanceof Refusal) { err(e.message); return 1; }
    throw e;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
