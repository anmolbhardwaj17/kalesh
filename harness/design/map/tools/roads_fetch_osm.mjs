// P2-186 step 1: OpenStreetMap for the WHOLE map frame (the pilot pins cover only the built centre).
// Source: the Geofabrik daily extract of India's northern zone (a dated file, so the pin is stable), cut to the
// frame box with osmium (strategy smart: ways and multipolygons that cross the box stay whole).
// Licence: ODbL 1.0, credit "© OpenStreetMap contributors" (extract by Geofabrik GmbH).
// Writes (all under the gitignored data/ folder, only the pin list is versioned):
//   data/frame/osm/<zone file>            the Geofabrik file as downloaded (kept so the box can be cut again)
//   data/frame/osm/frame.osm.pbf          the cut: every node, way and relation of the frame box
//   data/frame/derived/lines.opl          highway, railway and waterway ways with node ids and positions
//   data/frame/derived/areas.geojsonseq   water, green, land use, aeroway and military areas
//   data/frame/derived/places.geojsonseq  named places (landmarks, stations, markets, colonies)
// and pins frame_osm_zone and frame_osm in data/SOURCES.json.
// The derived files are not pinned: they are made again from frame.osm.pbf by this script (--derive).
// Needs osmium-tool on the PATH (brew install osmium-tool). No project or personal detail is sent: plain client name.
// Run: node harness/design/map/tools/roads_fetch_osm.mjs            (download if missing, cut, derive, pin)
//      node harness/design/map/tools/roads_fetch_osm.mjs --derive   (only make the derived files again)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dataRoot } from './svg.mjs';

export const ZONE = 'northern-zone-261114.osm.pbf';
export const ZONE_URL = 'https://download.geofabrik.de/asia/india/' + ZONE;
export const ZONE_MD5 = 'c38c9e381e92e94c735e4c77de116e56'; // from <ZONE_URL>.md5 on 2026-11-16
// The frame box in degrees: every real place the game frame shows (ISBT to MG Road, the airport to Laxmi Nagar)
// plus about 2 km of margin, so roads can be followed past the map edge to where they are closed.
export const FRAME_BOX = { south: 28.465, west: 77.055, north: 28.695, east: 77.305 };
const UA = 'map-bake-fetch/1.0';

const osmDir = path.join(dataRoot, 'data/frame/osm');
const derDir = path.join(dataRoot, 'data/frame/derived');
const zoneFile = path.join(osmDir, ZONE);
const frameFile = path.join(osmDir, 'frame.osm.pbf');
const hash = (file, alg) => { const h = crypto.createHash(alg); const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(1 << 22); let n; while ((n = fs.readSync(fd, buf, 0, buf.length)) > 0) h.update(buf.subarray(0, n)); fs.closeSync(fd); return h.digest('hex'); };
const osmium = (...args) => execFileSync('osmium', args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }).toString();

async function download() {
  if (fs.existsSync(zoneFile)) return;
  fs.mkdirSync(osmDir, { recursive: true });
  console.log('downloading', ZONE_URL);
  const res = await fetch(ZONE_URL, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${ZONE_URL}: HTTP ${res.status}`);
  const part = zoneFile + '.part'; const out = fs.createWriteStream(part);
  for await (const chunk of res.body) out.write(chunk);
  await new Promise((r) => out.end(r));
  fs.renameSync(part, zoneFile);
}

function cut() {
  const b = FRAME_BOX;
  osmium('extract', '-b', `${b.west},${b.south},${b.east},${b.north}`, '-s', 'smart', '--overwrite', '-o', frameFile, zoneFile);
}

export function derive() {
  fs.mkdirSync(derDir, { recursive: true });
  const tmp = (n) => path.join(derDir, n);
  // 1. lines: ways with node ids and node positions (OPL text, one object per line)
  osmium('tags-filter', frameFile, 'w/highway', 'w/railway', 'w/waterway', 'w/aerialway', '--overwrite', '-o', tmp('lines.osm.pbf'));
  osmium('add-locations-to-ways', tmp('lines.osm.pbf'), '--overwrite', '-o', tmp('lines_loc.osm.pbf'));
  osmium('cat', tmp('lines_loc.osm.pbf'), '-t', 'way', '-f', 'opl,locations_on_ways=true', '--overwrite', '-o', tmp('lines.opl'));
  // 2. areas: water, green, land use, airfield, military, as GeoJSON lines (multipolygons assembled by osmium)
  osmium('tags-filter', frameFile, 'nwr/natural=water,wood,scrub', 'nwr/waterway=riverbank,dock', 'nwr/landuse=forest,military,railway,cemetery,grass,meadow,farmland,reservoir,basin,recreation_ground',
    'nwr/leisure=park,garden,golf_course,stadium,pitch,nature_reserve,sports_centre', 'nwr/aeroway', 'nwr/military', 'nwr/boundary=forest,protected_area', '--overwrite', '-o', tmp('areas.osm.pbf'));
  osmium('export', tmp('areas.osm.pbf'), '--geometry-types=polygon', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', tmp('areas.geojsonseq'));
  // 3. named places: anything with a name that is a landmark, a station, a market, a colony or a public building
  osmium('tags-filter', frameFile, 'nwr/tourism', 'nwr/historic', 'nwr/railway=station,halt,level_crossing', 'nwr/public_transport=station', 'nwr/place', 'nwr/amenity=place_of_worship,hospital,marketplace,bus_station,police,university,college,courthouse,townhall,theatre,cinema,embassy,fuel',
    'nwr/shop=mall', 'nwr/leisure=park,garden,stadium,golf_course', 'nwr/aeroway=terminal,aerodrome', 'nwr/building=train_station,stadium,temple,mosque,church,government', 'nwr/man_made=tower,bridge', 'nwr/landuse=retail,commercial', 'nwr/bridge:name', 'nwr/junction=yes',
    '--overwrite', '-o', tmp('places.osm.pbf'));
  osmium('export', tmp('places.osm.pbf'), '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-u', 'type_id', '--overwrite', '-o', tmp('places.geojsonseq'));
  for (const n of ['lines.osm.pbf', 'lines_loc.osm.pbf', 'areas.osm.pbf', 'places.osm.pbf']) fs.rmSync(tmp(n), { force: true });
  for (const n of ['lines.opl', 'areas.geojsonseq', 'places.geojsonseq']) console.log('derived', n, (fs.statSync(tmp(n)).size / 1e6).toFixed(1), 'MB');
}

function pin() {
  const file = path.join(dataRoot, 'data/SOURCES.json');
  const src = JSON.parse(fs.readFileSync(file, 'utf8'));
  const info = osmium('fileinfo', '-e', frameFile);
  const num = (k) => Number((info.match(new RegExp(`Number of ${k}: (\\d+)`)) || [])[1] || 0);
  const zoneInfo = osmium('fileinfo', zoneFile);
  const osmBase = (zoneInfo.match(/osmosis_replication_timestamp=(\S+)/) || [])[1] || null;
  const today = new Date().toISOString().slice(0, 10);
  const common = { date: today, licence: 'ODbL 1.0', licenceUrl: 'https://www.openstreetmap.org/copyright', credit: '© OpenStreetMap contributors (extract by Geofabrik GmbH)', osmBase };
  src.files.frame_osm_zone = { file: 'data/frame/osm/' + ZONE, bytes: fs.statSync(zoneFile).size, sha256: hash(zoneFile, 'sha256'), ...common, url: ZONE_URL,
    remote: { md5: ZONE_MD5, md5Url: ZONE_URL + '.md5' },
    note: 'Geofabrik daily extract of India, northern zone, the dated file of 2026-11-14 (all of OSM for the zone). Kept only so the frame box can be cut again; the map design reads frame_osm. osmBase is the date of the OSM data' };
  src.files.frame_osm = { file: 'data/frame/osm/frame.osm.pbf', bytes: fs.statSync(frameFile).size, sha256: hash(frameFile, 'sha256'), ...common, url: ZONE_URL, box: FRAME_BOX, stage: 'frame_design',
    elements: { nodes: num('nodes'), ways: num('ways'), relations: num('relations') },
    note: `the whole map frame cut out of frame_osm_zone with osmium ${osmium('--version').split('\n')[0].replace('osmium version ', '')}: osmium extract -b ${FRAME_BOX.west},${FRAME_BOX.south},${FRAME_BOX.east},${FRAME_BOX.north} -s smart (ways and multipolygons that cross the box are kept whole). Read by the road map design (P2-186, harness/design/map/tools/roads_fetch_osm.mjs); the derived files in data/frame/derived are made from it by the same script and are not pinned` };
  fs.writeFileSync(file, JSON.stringify(src, null, 2) + '\n');
  console.log('pinned frame_osm_zone and frame_osm', src.files.frame_osm.sha256.slice(0, 12), src.files.frame_osm.elements);
}

if (process.argv[1] && process.argv[1].endsWith('roads_fetch_osm.mjs')) {
  if (!process.argv.includes('--derive')) {
    await download();
    const md5 = hash(zoneFile, 'md5');
    if (md5 !== ZONE_MD5) throw new Error(`md5 of ${ZONE} is ${md5}, Geofabrik says ${ZONE_MD5}`);
    console.log('zone file md5 ok');
    cut();
  }
  derive();
  if (!process.argv.includes('--derive')) pin();
}
