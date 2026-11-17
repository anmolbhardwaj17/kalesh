#!/usr/bin/env node
// The photo sweep of the grey test (P2-204 criterion 5, owner 2026-11-16, trimmed 2026-11-17): every ramp, flyover
// end, tunnel mouth, closed arm and big junction of the grey world, shot from eye level and from above, one contact
// sheet per kind in harness/reports/greytest/sweep/.
//   node harness/bin/greysweep.mjs --sites    writes harness/data/fixtures/grey_sweep.json (the camera of each shot)
//   node harness/bin/verify.mjs --only grey_sweep --no-build    shoots them (scenario grey_sweep, script grey_sweep.js)
//   node harness/bin/greysweep.mjs --sheets   builds sweep/<kind>.jpg from harness/reports/shots/sweep_*.png
// Sites: ramps and flyover ends from the structure drives (harness/data/fixtures/grey_structures.json: the foot of
// each first climb of a raised structure, the landing at its far end), tunnel mouths (both ends of every structure
// below ground), the closed arms of final_network.json (the closure seen from the junction), the big junctions of
// the lane model (eight arms or more, the 40 biggest, data/frame and data/pilot_centre lanes.json). Sites of one kind within 50 m of
// each other are one site. World metres (x east, z south).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURE = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_sweep.json');
const SHOTS = path.join(ROOT, 'harness', 'reports', 'shots');
const OUT = path.join(ROOT, 'harness', 'reports', 'greytest', 'sweep');
const args = process.argv.slice(2);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r1 = (v) => Math.round(v * 10) / 10;
const BIG_ARMS = 8, BIG_MAX = 40;
export const KINDS = ['ramp', 'flyover_end', 'tunnel_mouth', 'closed_arm', 'big_junction'];
const LABEL = { ramp: 'Ramps', flyover_end: 'Flyover ends', tunnel_mouth: 'Tunnel mouths', closed_arm: 'Closed arms', big_junction: 'Big junctions' };

/** The point `m` metres along a route of [x, y, z] points, with the unit direction of travel there. */
export function along(points, m) {
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (s + L >= m || i === points.length - 1) {
      const t = L ? Math.max(0, Math.min(1, (m - s) / L)) : 0;
      return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dir: L ? [(b[0] - a[0]) / L, (b[2] - a[2]) / L] : [0, -1] };
    }
    s += L;
  }
  return { at: points[0], dir: [0, -1] };
}
const routeLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); return s; };

/**
 * A site: the spot (y null when the road height is not known: the script stands the player there and takes the
 * height it lands at) and the direction the eye camera looks. grey_sweep.js puts the eye camera 1.6 m over the road
 * 30 m back along -look, looking at the spot, and the top camera 70 m up, 35 m back, looking down at it.
 */
function site(kind, id, label, spot, look) {
  return { kind, id, label, at: [r1(spot[0]), spot[1] == null ? null : r1(spot[1]), r1(spot[2])], look: [Math.round(look[0] * 1000) / 1000, Math.round(look[1] * 1000) / 1000] };
}

/** Every site of the sweep from the structure fixture, the road map and the lane models. */
export function sweepSites({ structures, network, junctions, offset }) {
  const out = [];
  for (const s of structures) {
    if (!Array.isArray(s.points) || s.points.length < 2) continue;
    const L = routeLen(s.points);
    const start = s.runUpM ?? 0;
    const end = Math.min(L, start + (s.structureM ?? L - start));
    if (s.layer > 0) {
      const foot = s.climbs?.[0] ? start + s.climbs[0].fromM : start;
      const a = along(s.points, foot);
      out.push(site('ramp', s.id, `${s.id} ${s.label}`, a.at, a.dir));
      const b = along(s.points, end);
      // the landing seen from past it, looking back up the deck
      out.push(site('flyover_end', s.id, `${s.id} ${s.label}`, b.at, [-b.dir[0], -b.dir[1]]));
    } else if (s.layer < 0) {
      const a = along(s.points, start);
      out.push(site('tunnel_mouth', `${s.id}a`, `${s.id} ${s.label}, way in`, a.at, a.dir));
      const b = along(s.points, end);
      out.push(site('tunnel_mouth', `${s.id}b`, `${s.id} ${s.label}, way out`, b.at, [-b.dir[0], -b.dir[1]]));
    }
  }
  const W = ([x, y]) => [x * 1000 + offset[0], -y * 1000 + offset[1]];
  (network.closedArms || []).forEach((c, i) => {
    const j = W(c.junction);
    const m = c.mouth?.length ? W(c.mouth[c.mouth.length - 1]) : W(c.listedAt || c.junction);
    const L = Math.hypot(m[0] - j[0], m[1] - j[1]) || 1;
    const dir = [(m[0] - j[0]) / L, (m[1] - j[1]) / L];
    // the closure stands closureStandsM along the arm: the spot, seen from the junction side
    const d = c.closureStandsM ?? 20;
    out.push(site('closed_arm', `CA${String(i + 1).padStart(2, '0')}`, c.name, [j[0] + dir[0] * d, null, j[1] + dir[1] * d], dir));
  });
  // big junctions: eight arms or more (an arm is one carriageway end), the 40 with the most arms and turn paths
  const big = junctions.filter((j) => j.arms >= BIG_ARMS).sort((a, b) => b.arms - a.arms || b.paths - a.paths || String(a.id).localeCompare(String(b.id))).slice(0, BIG_MAX);
  for (const j of big) out.push(site('big_junction', j.id, `${j.id}, ${j.arms} arms`, [j.at[0] + offset[0], null, j.at[1] + offset[1]], [0.6, -0.8]));
  // one site per place and kind
  const kept = [];
  for (const s of out) if (!kept.some((k) => k.kind === s.kind && Math.hypot(k.at[0] - s.at[0], k.at[2] - s.at[2]) < 50)) kept.push(s);
  return kept;
}

async function sheets() {
  const sharp = (await import('sharp')).default;
  const fx = readJson(FIXTURE);
  fs.mkdirSync(OUT, { recursive: true });
  const TW = 360, TH = 203, COLS = 4, LABH = 30;
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const made = [];
  // the bake the shots were taken on: the grey_sweep result of harness/reports/latest.json
  let bake = '?';
  try { const lt = readJson(path.join(ROOT, 'harness', 'reports', 'latest.json')); const sc = Array.isArray(lt.scenarios) ? lt.scenarios.find((x) => x.name === 'grey_sweep') : lt.scenarios?.grey_sweep; const line = (sc?.script?.log || []).find((l) => /frame bake/.test(l)); if (line) bake = /frame bake (\S+)/.exec(line)[1]; } catch { /* no run yet */ }
  for (const kind of KINDS) {
    const list = fx.sites.filter((s) => s.kind === kind);
    if (!list.length) continue;
    // one cell: the eye shot and the shot from above side by side
    const cellW = TW * 2 + 8, cellH = TH + LABH;
    const rows = Math.ceil(list.length / (COLS / 2));
    const per = COLS / 2;
    const W = per * cellW + (per + 1) * 10, H = rows * cellH + (rows + 1) * 10 + 50;
    const comp = [];
    let missing = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const cx = 10 + (i % per) * (cellW + 10), cy = 60 + Math.floor(i / per) * (cellH + 10);
      for (const [k, view] of [[0, 'eye'], [1, 'top']].map((x) => x)) {
        const f = path.join(SHOTS, `sweep_${s.kind}_${s.id}_${view}.png`);
        if (!fs.existsSync(f)) { missing++; continue; }
        comp.push({ input: await sharp(f).resize(TW, TH, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer(), left: cx + k * (TW + 8), top: cy });
      }
      const lab = `<svg xmlns="http://www.w3.org/2000/svg" width="${cellW}" height="${LABH}"><text x="2" y="20" font-family="Helvetica, Arial" font-size="15" fill="#111">${esc(`${s.id}: ${s.label}`.slice(0, 78))}</text></svg>`;
      comp.push({ input: Buffer.from(lab), left: cx, top: cy + TH });
    }
    const title = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="50"><text x="10" y="34" font-family="Helvetica, Arial" font-size="24" font-weight="bold" fill="#111">${esc(`${LABEL[kind]}: ${list.length} sites, eye level (left) and from above (right)${missing ? `, ${missing} shots missing` : ''}. frame bake ${bake}`)}</text></svg>`;
    comp.push({ input: Buffer.from(title), left: 0, top: 0 });
    const file = path.join(OUT, `${kind}.jpg`);
    await sharp({ create: { width: W, height: H, channels: 3, background: '#e9e6df' } }).composite(comp).jpeg({ quality: 82 }).toFile(file);
    made.push({ kind, sites: list.length, missing, file: path.relative(ROOT, file), size: [W, H] });
  }
  return made;
}

if (args.includes('--sites')) {
  const structures = readJson(path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_structures.json'));
  const network = readJson(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'final_network.json'));
  const junctions = [];
  let offset = null;
  for (const dir of ['frame', 'pilot_centre']) {
    const f = path.join(ROOT, 'data', dir, 'lanes.json');
    if (!fs.existsSync(f)) continue;
    const l = readJson(f);
    for (const j of l.junctions || []) junctions.push({ id: `${dir === 'frame' ? '' : 'pilot_'}${j.id}`, at: Array.isArray(j.centre) ? j.centre : [j.centre.x, j.centre.z], arms: (j.arms || []).length, paths: (j.paths || []).length });
  }
  const lanesReport = path.join(ROOT, 'harness', 'reports', 'greytest', 'lanes.json');
  offset = fs.existsSync(lanesReport) ? readJson(lanesReport).offset : [621.6, 467.2];
  const sites = sweepSites({ structures: structures.structures, network, junctions, offset });
  // a spot with no height (closed arms, junctions) takes the road height of the nearest station of the elevation
  // solve within 40 m (a teleport to y 0 left the camera under the ground at five closed arms)
  const grid = new Map();
  const key = (x, z) => `${Math.floor(x / 50)}_${Math.floor(z / 50)}`;
  for (const dir of ['frame', 'pilot_centre']) {
    const ef = path.join(ROOT, 'data', dir, 'elevation.json'), lf = path.join(ROOT, 'data', dir, 'lanes.json');
    if (!fs.existsSync(ef) || !fs.existsSync(lf)) continue;
    const el = readJson(ef), ln = readJson(lf);
    const byId = new Map(ln.strips.map((t) => [t.id, t]));
    for (const t of el.strips) {
      const l = byId.get(t.id);
      if (!l) continue;
      t.h.forEach((h, i) => { const st = l.st[i]; if (!st) return; const x = st[0] + offset[0], z = st[1] + offset[1]; const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z, h]); });
    }
  }
  for (const s of sites) {
    if (s.at[1] != null) continue;
    let best = null;
    // the nearest within 40 m, else within 150 m (a closed arm whose mouth is a backdrop lane of the edge layer)
    for (const [n, lim] of [[1, 40], [3, 150]]) {
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get(key(s.at[0] + i * 50, s.at[2] + j * 50)) || []) {
        const d = Math.hypot(q[0] - s.at[0], q[1] - s.at[2]);
        if (d <= lim && (!best || d < best.d)) best = { d, h: q[2] };
      }
      if (best) break;
    }
    if (best) s.at[1] = r1(best.h);
  }
  const by = Object.fromEntries(KINDS.map((k) => [k, sites.filter((s) => s.kind === k).length]));
  fs.writeFileSync(FIXTURE, JSON.stringify({ _doc: 'The photo sweep of the grey test (P2-204, harness/bin/greysweep.mjs --sites): one record per site with the eye level camera (1.6 m over the road, 30 m back, looking at the spot) and the camera from above (70 m up). World metres. Made from grey_structures.json, final_network.json closedArms and the big junctions (8 arms or more, the 40 biggest) of the lane models.', structuresBake: structures.bakeHash, offset, counts: by, sites }, null, 1) + '\n');
  console.log(`wrote ${path.relative(ROOT, FIXTURE)}: ${sites.length} sites (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')})`);
} else if (args.includes('--sheets')) {
  const made = await sheets();
  for (const m of made) console.log(`${m.kind}: ${m.sites} sites, ${m.missing} shots missing -> ${m.file} (${m.size.join('x')})`);
} else {
  console.log('usage: node harness/bin/greysweep.mjs --sites | --sheets');
  process.exit(2);
}
