// The check of the bend rule (P2-239; harness/design/MAP_REPAIR.md "Bend the map where real geometry fights the game",
// owner 2026-11-17; harness/design/map/roads/ROAD_RULES.md 21.28; rules.json row rr_bent_map_listed).
// A bend is a move of the road map design made for the game: a slip moved, a side road shortened, a junction made
// simpler. Each one is declared on its entry of the repair table (harness/design/map/tools/roads_stitch_fixes.mjs,
// field `bend`: id, at in game km, what) and listed in harness/design/map/BENT_MAP.md with a before and an after eye
// level shot (tools/bake/report/eyeview.mjs). The check:
//   1. every bend has a BENT_MAP row with both shots, and the shot files are there;
//   2. every BENT_MAP row names a bend of the table (no row for a move that is not made);
//   3. no bend stands inside the outline of a famous place (harness/data/famous_places.json) unless the bend
//      carries the owner's words (`owner`);
//   4. a repair entry from T39 on that redraws a line (add, moveEnd, drop, set with p) carries `bend`, or `notBend`
//      with the reason it changes nothing a player would call a move.
// Run: node harness/bin/bentmap.mjs   (prints the problems, exit 1 when there are any). Tested: harness/bin/bentmap.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAP = path.join(ROOT, 'harness', 'design', 'map');
/** The first repair entry made under the bend rule: entries from here on must say whether they bend the map. */
export const FIRST_RULED_ENTRY = 39;
const IG = [28.612894, 77.229446];
/** Real km from India Gate (harness/design/map/tools/world.mjs ll). */
const ll = (lat, lon) => [(lon - IG[1]) * 97.74, (lat - IG[0]) * 110.86];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segDist = (p, a, b) => { const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1e-12; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)); return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); };
const lineDist = (p, pts) => { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i - 1], pts[i])); return pts.length === 1 ? dist(p, pts[0]) : d; };
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };

/** The bends of a repair table, one per id, with the entry that declares it. */
export function bendsOf(fixes) {
  return fixes.flatMap((F) => (F.bend || []).map((b) => ({ ...b, entry: F.id })));
}

/** The rows of BENT_MAP.md: the table lines whose first cell is a bend id (B and digits). */
export function parseBentMap(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (!/^B\d+$/.test(cells[0] || '')) continue;
    const shot = (c) => { const m = /\]\(([^)]+)\)/.exec(c || '') || /`([^`]+)`/.exec(c || ''); return m ? m[1] : (c || '').trim(); };
    rows.push({ id: cells[0], cells, before: shot(cells[cells.length - 2]), after: shot(cells[cells.length - 1]) });
  }
  return rows;
}

/** The outlines of the famous places in game km: { id, name, inside(p) }. */
export function famousOutlines(spec, { landmarks = [], pieces = [], toGame = (p) => p } = {}) {
  const out = [];
  const lmById = new Map(landmarks.map((l) => [l.id, l]));
  const lmPos = (l) => toGame(ll(l.lat, l.lon));
  for (const n of spec.named || []) {
    if (n.pts) { out.push({ id: n.id, name: n.name, inside: (p) => lineDist(p, n.pts) <= n.halfKm }); continue; }
    const c = n.centreOf ? (lmById.has(n.centreOf) ? lmPos(lmById.get(n.centreOf)) : null) : n.at;
    if (!c) throw new Error(`famous place ${n.id}: no landmark ${n.centreOf}`);
    out.push({ id: n.id, name: n.name, inside: (p) => dist(p, c) <= n.rKm });
  }
  const L = spec.landmarks || {};
  for (const l of landmarks) {
    if (L.skipFar !== false && l.far) continue;
    const ring = l.footprint?.ring?.map(([lat, lon]) => toGame(ll(lat, lon)));
    if (ring && ring.length >= 3 && ring.every(Boolean)) out.push({ id: 'landmark:' + l.id, name: l.name?.en || l.id, inside: (p) => inRing(p, ring) });
    else if (Number.isFinite(l.lat)) { const c = lmPos(l); if (c) out.push({ id: 'landmark:' + l.id, name: l.name?.en || l.id, inside: (p) => dist(p, c) <= (L.pointRadiusKm ?? 0.06) }); }
  }
  const S = spec.structures || {};
  const generic = new Set(S.genericNames || []);
  for (const pc of pieces) {
    const st = pc.structure;
    if (!st || generic.has(st.name || '') || !(S.kinds || []).includes(st.kind)) continue;
    const half = ((pc.widthM || 7) / 2 + (S.padM ?? 2)) / 1000;
    out.push({ id: 'structure:' + st.name + ':' + pc.id, name: st.name, inside: (p) => lineDist(p, pc.pts) <= half });
  }
  return out;
}

const REDRAWS = (op) => !!(op.add || op.moveEnd || op.drop || (op.set && op.to && op.to.p));

/**
 * The bend rule over a repair table and its BENT_MAP. fileExists(rel) says whether a shot file (relative to
 * harness/design/map/) is there. Returns the problems, each one line; none when the rule holds.
 */
export function checkBends({ fixes, bentText, outlines, fileExists }) {
  const problems = [];
  const bends = bendsOf(fixes);
  const rows = parseBentMap(bentText);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const seen = new Set();
  for (const b of bends) {
    if (seen.has(b.id)) problems.push(`bend ${b.id} (${b.entry}) is declared twice`);
    seen.add(b.id);
    if (!Array.isArray(b.at) || b.at.length !== 2 || !b.at.every(Number.isFinite)) problems.push(`bend ${b.id} (${b.entry}) has no position (at: [x, y] in game km)`);
    const r = rowById.get(b.id);
    if (!r) { problems.push(`bend ${b.id} (${b.entry}: ${b.what || ''}) has no row in BENT_MAP.md`); continue; }
    for (const k of ['before', 'after']) {
      if (!r[k] || !/\.(png|jpe?g)$/i.test(r[k])) problems.push(`BENT_MAP row ${b.id} names no ${k} shot`);
      else if (!fileExists(r[k])) problems.push(`BENT_MAP row ${b.id}: the ${k} shot ${r[k]} is not there`);
    }
    if (b.at && !b.owner) for (const o of outlines) if (o.inside(b.at)) problems.push(`bend ${b.id} (${b.entry}) stands inside the outline of a famous place: ${o.name} (${o.id}); a move there needs the owner's words on the bend`);
  }
  for (const r of rows) if (!seen.has(r.id)) problems.push(`BENT_MAP row ${r.id} names no bend of the repair table`);
  for (const F of fixes) {
    const n = Number(/^T(\d+)$/.exec(F.id || '')?.[1]);
    if (!(n >= FIRST_RULED_ENTRY)) continue;
    if (F.ops.some(REDRAWS) && !(F.bend && F.bend.length) && !F.notBend) problems.push(`repair ${F.id} redraws a line but declares no bend (or notBend with its reason)`);
  }
  return problems;
}

/** The check on the files of the repo. */
export async function checkRepo(root = ROOT) {
  const mapDir = path.join(root, 'harness', 'design', 'map');
  const { FIXES } = await import(pathToFileURL(path.join(mapDir, 'tools', 'roads_stitch_fixes.mjs')).href);
  const { realToGame } = await import(pathToFileURL(path.join(mapDir, 'tools', 'roads_warp.mjs')).href);
  const spec = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'famous_places.json'), 'utf8'));
  const lmDir = path.join(root, spec.landmarks.dir);
  const landmarks = fs.readdirSync(lmDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(lmDir, f), 'utf8')));
  const pieces = JSON.parse(fs.readFileSync(path.join(root, spec.structures.network), 'utf8')).pieces;
  const outlines = famousOutlines(spec, { landmarks, pieces, toGame: realToGame });
  const bentText = fs.readFileSync(path.join(mapDir, 'BENT_MAP.md'), 'utf8');
  return { problems: checkBends({ fixes: FIXES, bentText, outlines, fileExists: (rel) => fs.existsSync(path.join(mapDir, rel)) }), bends: bendsOf(FIXES).length, outlines: outlines.length };
}

if (process.argv[1] && process.argv[1].endsWith('bentmap.mjs')) {
  const r = await checkRepo(ROOT);
  console.log(`bend rule: ${r.bends} bends against ${r.outlines} famous outlines: ${r.problems.length ? r.problems.length + ' problems' : 'ok'}`);
  for (const p of r.problems) console.log('  ' + p);
  process.exit(r.problems.length ? 1 : 0);
}
