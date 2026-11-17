#!/usr/bin/env node
// The grey test's automatic checks in one command (P2-204, STAGE4_GREY_TEST.md "Automatic checks").
//   node harness/bin/greytest.mjs --checks [--reports <dir>] [--verify <file or dir>]... [--out <dir>] [--allow-stale]
// Runs every row of the STAGE4 table, in its order, on what the grey tasks already measured, and writes
// harness/reports/greytest/checks.json (each row with its result and the listed cells, stretches, crossings, legs or
// blocks) and dead_stretches.png (the runs over the limit on the map, with their lengths). Rows of the dropped
// layers (trains, level crossings, compass landmarks, sightlines, landmark placement: the grey test is roads only,
// owner 2026-11-16) are listed as deferred with their DEFERRED.md reason. Timing rows report; only end to end by car
// and the auto 20 percent point fail (owner 2026-11-17).
// Reads (none is rerun here): frame_bake.json, heights.json, edge_reach.json (npm run bake -- frame), drives.json
// (harness/bin/greydrives.mjs), the newest grey_structures result among harness/reports/history/*.json,
// harness/reports/latest.json and harness/reports/greytest/verify_*.json (verify --only grey_structures), the design
// (final_network.json, block_sheet.json, design_geo.mjs), harness/data/seam_baseline.json when present, the elevation
// solve of the frame and the pilot (data/frame, data/pilot_centre) for the water row.
// Exit code 1 when a row fails, or when a report is of another bake than game/world/tiles_frame (unless
// --allow-stale: then the rows are judged and the stale reports are named). Prints checks.json's content hash.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stage4Checks } from './greytestapi.mjs';
import { checkRows, deadStretches, blockSheetCheck, waterCheck, bridgeDecks, kmToBlock } from './greychecks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const opts = (k) => args.flatMap((a, i) => (a === k && args[i + 1] ? [args[i + 1]] : []));
if (args.includes('--help') || !args.includes('--checks')) {
  console.log('usage: node harness/bin/greytest.mjs --checks [--reports <dir>] [--verify <file or dir>]... [--out <dir>] [--allow-stale]');
  process.exit(args.includes('--help') ? 0 : 2);
}
const REPORTS = path.resolve(ROOT, opt('--reports', 'harness/reports/greytest'));
const OUT = path.resolve(ROOT, opt('--out', 'harness/reports/greytest'));
const allowStale = args.includes('--allow-stale');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const rel = (f) => path.relative(ROOT, f);

/** Deferred rows: the layers the roads-only grey test dropped (DEFERRED.md "Grey test extras"). */
const DEFERRED = {
  'Level crossings': 'deferred: the grey test is roads only (owner 2026-11-16); trains and the two level crossings come with the real build (DEFERRED.md "Grey test extras", P3-006)',
  Trains: 'deferred: the grey test is roads only (owner 2026-11-16); grey trains were cut (DEFERRED.md "Grey test extras", P3-006)',
  'Compass landmarks': 'deferred: the grey test is roads only; landmark stand-ins were cut (DEFERRED.md "Grey test extras"); the check comes with the landmark placement of the real build',
  Sightlines: 'deferred: the grey test is roads only; no landmark or building boxes stand in the grey world to block or clear a sightline (DEFERRED.md "Grey test extras")',
  Placement: 'deferred: the grey test is roads only; landmark placement is checked by the real bake (the pilot position tests still run in npm test)',
};

// the design
const design = await import(pathToFileURL(path.join(ROOT, 'harness', 'design', 'map', 'tools', 'design_geo.mjs')).href);
const network = readJson(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'final_network.json'));
const blocks = readJson(path.join(ROOT, 'harness', 'design', 'map', 'block_sheet.json'));
const expected = stage4Checks(fs.readFileSync(path.join(ROOT, 'harness', 'design', 'map', 'STAGE4_GREY_TEST.md'), 'utf8'));

// the reports of the bake
const frame = readJson(path.join(REPORTS, 'frame_bake.json'));
const heights = readJson(path.join(REPORTS, 'heights.json'));
const edge = readJson(path.join(REPORTS, 'edge_reach.json'));
const drives = readJson(path.join(REPORTS, 'drives.json'));
const seamBaseline = readJson(path.join(ROOT, 'harness', 'data', 'seam_baseline.json'));
const structFixture = readJson(path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_structures.json'));
const tiles = readJson(path.join(ROOT, 'game', 'world', 'tiles_frame', 'index.json'));

/** The newest result of a scenario among verify reports: {scenario, file, at, commit} or null. */
function latestScenario(name, sources) {
  let best = null;
  for (const src of sources) {
    let files = [];
    try { files = fs.statSync(src).isDirectory() ? fs.readdirSync(src).filter((f) => f.endsWith('.json')).map((f) => path.join(src, f)) : [src]; } catch { continue; }
    for (const f of files) {
      if (path.dirname(f) === REPORTS && !/^verify_.*\.json$/.test(path.basename(f))) continue;
      const j = readJson(f);
      const list = Array.isArray(j?.scenarios) ? j.scenarios : j?.scenarios && typeof j.scenarios === 'object' ? Object.entries(j.scenarios).map(([k, v]) => ({ name: k, ...v })) : [];
      const s = list.find((x) => x && x.name === name);
      if (!s) continue;
      const at = j.finishedAt || j.startedAt || '';
      if (!best || at > best.at) best = { scenario: s, file: f, at, commit: j.commit || null };
    }
  }
  return best;
}
const verifySources = [...opts('--verify').map((v) => path.resolve(ROOT, v)), path.join(ROOT, 'harness', 'reports', 'history'), path.join(ROOT, 'harness', 'reports', 'latest.json'), REPORTS];
const structures = latestScenario('grey_structures', verifySources);

// the water row: the elevation solve of every stage, station by station
function stagesStations() {
  const out = [];
  let used = [];
  // one bake for the whole map (P2-243): the frame stage's files hold every road, the pilot's too
  for (const dir of ['frame']) {
    const el = readJson(path.join(ROOT, 'data', dir, 'elevation.json'));
    const ln = readJson(path.join(ROOT, 'data', dir, 'lanes.json'));
    if (!el || !ln) continue;
    used.push(`data/${dir}`);
    const deck = el.kinds.indexOf('deck');
    const byId = new Map(ln.strips.map((s) => [s.id, s]));
    for (const s of el.strips) {
      const l = byId.get(s.id);
      if (!l) continue;
      s.h.forEach((h, i) => { const st = l.st[i]; if (st) out.push({ id: `${dir === 'frame' ? '' : 'pilot:'}${s.id}`, x: st[0], z: st[1], h, deck: s.k[i] === deck || st[6] === 1 }); });
    }
  }
  return { stations: out, used };
}
const st = stagesStations();
const water = st.stations.length ? waterCheck(st.stations, design.FLOODPLAIN, design.HYDRO) : null;
if (water) water.stages = st.used;
const offset = readJson(path.join(REPORTS, 'lanes.json'))?.offset || [621.6, 467.2];
const decks = structFixture ? bridgeDecks(structFixture.structures, design.RIVER, offset) : null;
const dead = network ? deadStretches(network, design.BEATS, blocks?.blocks || []) : null;
const blockSheet = blocks ? blockSheetCheck(blocks.blocks) : null;

const rows = checkRows(expected, {
  frame, heights, edge, drives, structures: structures?.scenario || null, structuresFile: structures ? rel(structures.file) : null, structFixture, seamBaseline,
  dead, blockSheet, water, decks, deferred: DEFERRED,
});

// one bake: every report against the tiles
const tilesHash = tiles?.bakeHash || null;
const bakes = {
  tiles: tilesHash,
  'frame_bake.json': frame?.tiles?.bakeHash ?? null,
  'heights.json': heights?.bake?.frame ?? null,
  'edge_reach.json': edge?.bakeHash ?? null,
  'drives.json': drives?.fixtures ? [...new Set(Object.values(drives.fixtures).map((f) => f.bakeHash))].join(',') : null,
  'grey_structures.json (fixture of the structure drives)': structFixture?.bakeHash ?? null,
};
const stale = Object.entries(bakes).filter(([k, v]) => k !== 'tiles' && v && tilesHash && v !== tilesHash).map(([k, v]) => `${k} is bake ${v}`);
for (const r of rows) {
  const s = r.sources.filter((f) => stale.some((x) => f && x.startsWith(f)));
  if (s.length) r.stale = s;
}

// the dead stretches drawn on the map
const deadPng = path.join(OUT, 'dead_stretches.png');
async function drawDead() {
  if (!dead || !network) return null;
  const sharp = (await import('sharp')).default;
  const W = 1600;
  const all = network.pieces.filter((p) => p.status !== 'backdrop' && Array.isArray(p.pts));
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of all) for (const q of p.pts) { const [x, z] = kmToBlock(q); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const pad = 300; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  const s = W / (x1 - x0); const Hh = Math.round((z1 - z0) * s) + 90;
  const P = ([x, z]) => `${((x - x0) * s).toFixed(1)},${((z - z0) * s + 60).toFixed(1)}`;
  const line = (pts) => pts.map(P).join(' ');
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const wide = new Set(['express', 'fast', 'avenue', 'city']);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}"><rect width="100%" height="100%" fill="#f4f1ea"/>`;
  svg += `<polygon points="${line(design.MAP_EDGE.map(kmToBlock))}" fill="#ece7dc" stroke="#b9b2a3" stroke-width="1.5"/>`;
  for (const p of all) svg += `<polyline points="${line(p.pts.map(kmToBlock))}" fill="none" stroke="${wide.has(p.kind) && p.status === 'drive' ? '#9a9488' : '#cfc8ba'}" stroke-width="${wide.has(p.kind) ? 1.6 : 0.7}"/>`;
  for (const b of design.BEATS) { const [x, z] = kmToBlock([b[1], b[2]]); svg += `<circle cx="${((x - x0) * s).toFixed(1)}" cy="${((z - z0) * s + 60).toFixed(1)}" r="3.5" fill="#fff" stroke="#2e7d32" stroke-width="1.5"/>`; }
  // open fast runs by design in a calm blue, city street candidates in amber (owner 2026-11-17: fast runs are wanted)
  const COL = { fast: { line: '#4a86c8', text: '#1d4f86' }, candidate: { line: '#e0901c', text: '#7a4a05' } };
  for (const d of [...dead.fast, ...dead.candidates]) svg += `<polyline points="${line(d.pts)}" fill="none" stroke="${COL[d.list].line}" stroke-width="${d.list === 'fast' ? 4 : 5}" stroke-linecap="round" opacity="0.85"/>`;
  for (const d of [...dead.fast, ...dead.candidates]) {
    const m = d.pts[Math.floor(d.pts.length / 2)];
    const [px, py] = P(m).split(',').map(Number);
    svg += `<text x="${px + 7}" y="${py - 5}" font-family="Helvetica, Arial" font-size="${d.list === 'fast' ? 11 : 13}" font-weight="bold" fill="${COL[d.list].text}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(`${d.id} ${d.road || 'unnamed'} ${d.lengthM} m`)}</text>`;
  }
  svg += `<text x="16" y="28" font-family="Helvetica, Arial" font-size="20" font-weight="bold" fill="#222">Long runs with no beat: ${dead.fast.length} open fast runs by design (blue), ${dead.candidates.length} city street candidates for the district build (amber). A report, not a fault.</text>`;
  svg += `<text x="16" y="50" font-family="Helvetica, Arial" font-size="13" fill="#444">Over ${dead.limits.cityM} m in the city or ${dead.limits.expressM} m on an expressway, with id and length. Green rings: the corridor beats of design_geo.mjs BEATS. Dark grey: drive-through road of kind city and above. North is up.</text>`;
  svg += '</svg>';
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(deadPng.replace(/\.png$/, '.svg'), svg);
  await sharp(Buffer.from(svg)).png().toFile(deadPng);
  return rel(deadPng);
}
const drawn = await drawDead();

const failing = rows.filter((r) => r.ok === false);
const body = {
  _doc: 'The automatic checks of the grey test (P2-204, node harness/bin/greytest.mjs --checks; STAGE4_GREY_TEST.md "Automatic checks"): every row in the order of the table, with result pass, fail, report (timing, never fails), deferred (a layer the roads-only grey test dropped) or missing (its report is not there), its parts, the listed items and the report files it read. bakes: the bake hash of the tiles and of each report; stale: reports of another bake. contentHash: sha256 of rows and bakes (the same inputs give the same hash).',
  ok: failing.length === 0 && (allowStale || stale.length === 0),
  bakes, stale,
  structuresRun: structures ? { file: rel(structures.file), at: structures.at, commit: structures.commit } : null,
  deadStretchMap: drawn,
  summary: { rows: rows.length, pass: rows.filter((r) => r.result === 'pass').length, fail: failing.length, report: rows.filter((r) => r.result === 'report').length, deferred: rows.filter((r) => r.result === 'deferred').length },
  checks: rows,
};
const contentHash = crypto.createHash('sha256').update(JSON.stringify({ rows, bakes })).digest('hex').slice(0, 14);
const out = { made: new Date().toISOString(), contentHash, ...body };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(out, null, 1) + '\n');

for (const r of rows) console.log(`${r.result.padEnd(8)} ${r.name.padEnd(18)} ${r.detail.slice(0, 220)}${r.stale ? `  [stale: ${r.stale.join(', ')}]` : ''}`);
console.log(`\n${body.summary.pass} pass, ${body.summary.fail} fail, ${body.summary.report} report only, ${body.summary.deferred} deferred of ${rows.length} rows; tiles bake ${tilesHash}${stale.length ? `; stale reports: ${stale.join('; ')}` : ''}`);
console.log(`wrote ${rel(path.join(OUT, 'checks.json'))} (content hash ${contentHash})${drawn ? ` and ${drawn}` : ''}`);
process.exit(body.ok ? 0 : 1);
