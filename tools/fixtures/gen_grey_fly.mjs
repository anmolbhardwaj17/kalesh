#!/usr/bin/env node
// Writes the grey drivable test's fly mode data (P2-200, GREY_TEST_BRIEF.md section 6) from the design files:
//   game/data/grey_fly_places.json  harness/design/map/roads/grey_fly_places.json (x, z in metres from India Gate)
//                                   shifted by the pilot's pivot (the centre block's offset of harness/data/districts.json,
//                                   the frame tiles' index offset), in the format of game/data/fly_places.json. The close
//                                   look spots of the dashboard's Grey test page (harness/data/greytest_page.json `spots`,
//                                   P2-206) come first, in their order, so each is a jump from the first two pages of M
//   game/ui/maps/grey_map.png       the design map harness/design/map/roads/roads_final_overview.png, scaled to MAP_W
//   game/data/grey_map.json         where a world point lands on that image (the overview's own frame from
//                                   harness/design/map/tools/roads_final_draw.mjs: view, scale and pads), for the map key
// Pure function of its inputs: run twice, the same bytes (the hashes are printed). Rerun after the overview is drawn
// again or grey_fly_places.json changes:
//   node tools/fixtures/gen_grey_fly.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROADS = path.join(ROOT, 'harness', 'design', 'map', 'roads');
const OUT_PLACES = path.join(ROOT, 'game', 'data', 'grey_fly_places.json');
const OUT_MAP = path.join(ROOT, 'game', 'ui', 'maps', 'grey_map.png');
const OUT_CAL = path.join(ROOT, 'game', 'data', 'grey_map.json');
/** Width of the game's copy of the map (px): 125 px a km, 8 m a pixel; the marker check allows 20 m. */
export const MAP_W = 1900;
/**
 * The frame of roads_final_overview.png, as roads_final_draw.mjs draws it: sheet('roads_final_overview', V, 250, ..., k 1.75)
 * with Canvas pads l 14, t 96 * min(1.4, k), r 14, b 150 * min(1.5, k), saved at min(W, 4200) px wide.
 * Pixel x = padL + (xKm - view[0]) * pxPerKm, y = padT + (view[3] - yKm) * pxPerKm (km from India Gate, y north).
 */
export const OVERVIEW = { view: [-9.55, -7.95, 5.55, 6.95], pxPerKm: 250, k: 1.75 };

export function overviewFrame(o = OVERVIEW) {
  const padL = 14;
  const padT = 96 * Math.min(1.4, o.k);
  const padB = 150 * Math.min(1.5, o.k);
  const mw = (o.view[2] - o.view[0]) * o.pxPerKm;
  const mh = (o.view[3] - o.view[1]) * o.pxPerKm;
  const W = Math.round(mw + padL + 14);
  const H = Math.round(mh + padT + padB);
  return { padL, padT, W, H };
}

/** The game place list: every design place shifted by the pivot, x and z rounded to 0.1 m. */
export function shiftPlaces(design, offset) {
  const r1 = (v) => Math.round(v * 10) / 10;
  return design.places.map((p) => ({ id: p.id, name: p.name, x: r1(p.x + offset.x), z: r1(p.z + offset.z), headingDeg: p.headingDeg ?? 0, heightM: p.heightM ?? 120 }));
}

/** The places with the ids of `first` moved to the front in that order, the rest in their own order (P2-206). */
export function spotsFirst(places, first = []) {
  const at = new Map(first.map((id, i) => [id, i]));
  const front = places.filter((p) => at.has(p.id)).sort((a, b) => at.get(a.id) - at.get(b.id));
  return [...front, ...places.filter((p) => !at.has(p.id))];
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 14);

async function main() {
  const design = JSON.parse(fs.readFileSync(path.join(ROADS, 'grey_fly_places.json'), 'utf8'));
  const districts = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'districts.json'), 'utf8'));
  const centre = districts.blocks.find((b) => b.id === 'centre');
  if (!centre) throw new Error('harness/data/districts.json has no centre block');
  const offset = centre.offset;
  const page = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'greytest_page.json'), 'utf8'));
  const spots = (page.spots || []).map((s) => s.id);
  const places = spotsFirst(shiftPlaces(design, offset), spots);
  const missing = spots.filter((id) => !places.some((p) => p.id === id));
  if (missing.length) throw new Error(`harness/data/greytest_page.json spots not in the design places: ${missing.join(', ')}`);
  const ids = new Set();
  for (const p of places) {
    if (ids.has(p.id)) throw new Error(`duplicate place id ${p.id}`);
    ids.add(p.id);
  }
  const placesOut = {
    _doc: `Places of fly mode in the grey drivable test (P2-200, key M), made by tools/fixtures/gen_grey_fly.mjs from harness/design/map/roads/grey_fly_places.json: x, z in game world metres (the design's metres from India Gate plus the pilot's pivot ${offset.x}, ${offset.z}), headingDeg (0 north), heightM above the ground. The grey world (--grey) lists these instead of game/data/fly_places.json and shows them as labels while flying. The close look spots of harness/data/greytest_page.json come first (P2-206).`,
    pivot: [offset.x, offset.z],
    places,
  };
  const placesText = JSON.stringify(placesOut, null, 1) + '\n';
  fs.writeFileSync(OUT_PLACES, placesText);

  const src = path.join(ROADS, 'roads_final_overview.png');
  const meta = await sharp(src).metadata();
  const f = overviewFrame();
  if (meta.width !== f.W || meta.height !== f.H) throw new Error(`roads_final_overview.png is ${meta.width} x ${meta.height}, the frame of roads_final_draw.mjs gives ${f.W} x ${f.H}: update OVERVIEW`);
  const height = Math.round((f.H * MAP_W) / f.W);
  fs.mkdirSync(path.dirname(OUT_MAP), { recursive: true });
  const png = await sharp(src).resize({ width: MAP_W, height, fit: 'fill' }).png({ compressionLevel: 9, palette: false }).toBuffer();
  fs.writeFileSync(OUT_MAP, png);
  const sx = MAP_W / f.W;
  const sy = height / f.H;
  const cal = {
    _doc: 'Where a world point lands on game/ui/maps/grey_map.png (the design map roads_final_overview.png scaled), made by tools/fixtures/gen_grey_fly.mjs. km from India Gate: xKm = (worldX - pivot[0]) / 1000, yKm = -(worldZ - pivot[1]) / 1000; pixel u = padL + (xKm - view[0]) * pxPerKmX, v = padT + (view[3] - yKm) * pxPerKmY.',
    image: 'res://ui/maps/grey_map.png',
    imageSha: sha(png),
    source: 'harness/design/map/roads/roads_final_overview.png',
    sourceSha: sha(fs.readFileSync(src)),
    width: MAP_W,
    height,
    view: OVERVIEW.view,
    pxPerKmX: Math.round(OVERVIEW.pxPerKm * sx * 1e6) / 1e6,
    pxPerKmY: Math.round(OVERVIEW.pxPerKm * sy * 1e6) / 1e6,
    padL: Math.round(f.padL * sx * 1e4) / 1e4,
    padT: Math.round(f.padT * sy * 1e4) / 1e4,
    pivot: [offset.x, offset.z],
  };
  const calText = JSON.stringify(cal, null, 1) + '\n';
  fs.writeFileSync(OUT_CAL, calText);
  console.log(`${path.relative(ROOT, OUT_PLACES)}: ${places.length} places, pivot ${offset.x}, ${offset.z}, sha ${sha(placesText)}`);
  console.log(`${path.relative(ROOT, OUT_MAP)}: ${MAP_W} x ${height} from ${f.W} x ${f.H}, sha ${cal.imageSha}; ${path.relative(ROOT, OUT_CAL)} sha ${sha(calText)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
