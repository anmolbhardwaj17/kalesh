// P2-186 step 1: THE LAYOUT WARP. One map from a real position to its game position (and back) for everything
// outside the built pilot: roads, rail, Metro, water, land use, landmarks, and (later) the ground.
//
// Why: the signed layout (MAP_DESIGN.md decision 1) places blocks. It does not say where the ground between two
// blocks goes. The ground model's own warp (tools/extract_dem.mjs, inverse distance weighting) is good enough for
// a smoothed ground but it folds (390 of 48,289 cells have a negative area) and stretches up to 9.7 times, so it
// cannot carry roads. A harmonic (Laplace) field was tried and rejected: it piles the squeeze up against small
// rigid blocks and folds there (251 cells).
//
// The rule (a triangle mesh, the simplest map that cannot pile up):
//   1. RIGID, no shift: the built pilot (its outline) and every real point within 3.0 km of India Gate ("the core").
//   2. RIGID, one shift each: the footprint of every placed group (a far block with all its anchors, or one
//      hand-placed point). The shift is game minus real. A piece may also TURN (owner, 2026-11-16): it is then
//      turned by rotDeg about its pivot (a real point, which still lands at pivot + shift). Turning keeps the piece
//      true scale; it only changes which way its roads point, so they line up with the squeezed road beside it. A footprint is the convex hull round the group's real
//      anchor points plus a pad (0.25 km for a block, 0.12 km for a single point), shrunk where it would squeeze the
//      ground beside it below 0.15 of its real length.
//   3. The corners of all footprints, points along the core edge and a ring of far points on the frame box (each
//      with the distance-weighted mean shift of the groups, so the ground past the last block just carries on;
//      it is never drawn) are joined into one Delaunay
//      triangle mesh in real space. Inside a triangle the map is affine: the three corners move by their own
//      shifts and everything between moves in proportion. So each gap is squeezed EVENLY, a rigid footprint stays
//      rigid, and the map is one to one as long as no triangle flips (checked: the build fails if one does).
//   4. The map is continuous but bends at triangle edges. Lines carried through blended ground are therefore
//      re-drawn after the warp (ROAD_RULES.md "Blending"); nothing in blended ground is used as warped.
// Output: harness/design/map/roads/warp.json (points, triangles, controls: the bake reads it, nothing to re-derive).
// Run: node harness/design/map/tools/roads_warp.mjs   (writes warp.json and prints the checks)
import fs from 'node:fs';
import path from 'node:path';
import { mapDir } from './svg.mjs';
import { A, pos, BLOCKS as GROUPS, blockShift } from './world.mjs';

export const roadsDir = path.join(mapDir, 'roads');
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
export const PILOT = base.outline;
export function inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
export const CORE_R = 3.0;
export const inCore = (p) => Math.hypot(p[0], p[1]) <= CORE_R || inside(p, PILOT);
export const FRAME = { x0: -17.6, y0: -17.2, x1: 8.2, y1: 10.0 }; // real km, the frame box of roads_fetch_osm.mjs
const MIN_SCALE = 0.15; // a footprint is shrunk only where it squeezes the ground beside it harder than this

// Real positions read from OpenStreetMap (the frame_osm pin) for hand-placed points. A block group keeps its sketch origin.
const OSM_REAL = {
  malcha: [-4.72, -0.37, 'way 749743849 Malcha Mahal (the sketch had it 530 m too far east)'],
  gyarah: [-3.8, -0.4, 'where Sardar Patel Marg, Mother Teresa Crescent and Teen Murti Marg meet'],
  ridge_s: [-6.14, -1.76, 'south end of Vande Mataram Marg at Sardar Patel Marg'],
  ridge_crest: [-5.3, 0.26, 'Vande Mataram Marg, 2.2 km from its south end'],
  ridge_mid: [-4.84, 1.11, 'Vande Mataram Marg, 3.2 km from its south end'],
  ridge_n: [-3.38, 3.08, 'Vande Mataram Marg, 5.7 km from its south end'],
  statue: [-2.89, 3.48, 'node 6539894849 Jhandewalan station, beside the statue'],
};
// Sketch nodes that are not places (they would pin ground nothing needs pinned), and points the rule already places.
const SKIP = new Set(['bridge_e', 'tunnel_w', 'ring_pm', 'golf_x', 'tughlaq_x', 'akbar_end', 'janpath_kp', 'nizbr_w', 'malcha_x', 'rangrez', 'jln', 'hk_x', 'pushta_x', 'bela_gate', 'bela', 'ridge_s']); // ridge_s: the foot of the Ridge road is inside the Dhaula Kuan interchange footprint, which places it
// A block group whose pad is smaller than the default, with the reason.
const PAD = { laxmi: 0.12 }; // Pushta Road must stay on the river side of every Laxmi Nagar street
// Places the block sheet has placed that world.mjs has no anchor for: [id, real, game, source].
const EXTRA = [
  ['north', [-1.6, 7.0], [-1.6, 7.0], 'the Kashmere Gate strip is true scale up to the map edge (STAGE1 section 1)'], ['north', [0.6, 7.05], [0.6, 7.05], ''], ['north', [2.8, 7.0], [2.8, 7.0], ''],
  ['mah', [-10.3, -7.45], [-5.44, -3.77], 'NH-48 under the Mahipalpur flyover, to the design junction MAH in block AR-03 (moved about 400 m out along NH-48 on 2026-11-16, owner: the expressway bends gently). Its true-scale ground is the flyover footprint of interchange_footprints.json, so its own square is small', +(process.env.WARP_MAHPAD ?? 0.03)],
  ['udaan', [-10.5, -6.85], [-5.64, -3.17], 'the real hotel district (Udaan City, block AR-02), moved here by the owner on 2026-11-16. It keeps the shift of the Mehmaanpur junction and does not turn with it: turned, it would stand on the airport wall'],
  ['shivmurti', [-11.0, -8.39], [-5.62, -4.29], 'the Shiv Murti on NH-48 at Rangpuri, to its landmark position (moved 150 m out with Mehmaanpur on 2026-11-16, so the ground between the two is not squeezed below the limit)'],
];

// apron (OFF, kept as a switch: WARP_APRON=1): control points beside a turned piece that keep its shift and do not turn. Tried on 2026-11-16 to stop the turn from
// pinching the ground toward Mehrauli (one triangle fell to 0.09). It cured the pinch and dragged NH-48 190 m east north of the piece. The cure in use is sqDeg below:
// the piece draws its squares along its own road.
const APRON_FRAC = +(process.env.WARP_APRON_FRAC ?? 0); // tried 0.5, 0.3, 0.25 and 0 with one to three points: only 0 (the apron holds the shift and does not turn) keeps every triangle at 0.15 or more without shrinking the Mehrauli block
// Pieces that turn as well as shift (owner, 2026-11-16: "true-scale pieces may turn as well as shift"). deg is counter-clockwise, seen with north up. The pivot is a real point and keeps its place.
const TURN = {
  mah: { deg: +(process.env.WARP_TURN_MAH ?? 25), pivot: [-10.297, -7.305], sqDeg: +(process.env.WARP_SQ ?? 30), apron: (process.env.WARP_APRON ?? '0') === '0' ? null : process.env.WARP_APRON_PTS ? JSON.parse(process.env.WARP_APRON_PTS) : [[-9.75, -7.5]], why: 'the real expressway runs through this junction 45 degrees west of south; the squeezed road on both sides runs about 20 degrees west of south. Turned 25 degrees, the flyover lines up with the road and NH-48 does not kink going in and coming out' },
};
/** Where a real point of a placed group lands: its shift, and its turn about the pivot if it has one. */
export const place = (g, p) => { if (!g.rot) return [p[0] + g.shift[0], p[1] + g.shift[1]]; const a = (g.rot.deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), dx = p[0] - g.rot.pivot[0], dy = p[1] - g.rot.pivot[1]; return [g.rot.pivot[0] + g.shift[0] + c * dx - s * dy, g.rot.pivot[1] + g.shift[1] + s * dx + c * dy]; };
/** The placed groups: { id, shift, pts: real anchor points, pad, src, rot }. */
export function groups(drop = new Set()) {
  const out = new Map();
  const add = (id, shift, p, pad, src) => { if (!out.has(id)) out.set(id, { id, shift, pts: [], pad, src }); out.get(id).pts.push(p); };
  for (const id of Object.keys(A)) {
    if (SKIP.has(id)) continue;
    const a = A[id]; const g = pos(id, 'new');
    if (OSM_REAL[id]) { const r = OSM_REAL[id]; add(id, [g[0] - r[0], g[1] - r[1]], [r[0], r[1]], 0.12, 'osm: ' + r[2]); continue; }
    if (a[3]) { add(id, [g[0] - a[0], g[1] - a[1]], [a[0], a[1]], 0.12, 'hand placed in the signed sketch'); continue; }
    if (a[2] === 'core') { if (!inCore([a[0], a[1]])) add(id, [0, 0], [a[0], a[1]], 0.12, 'true-scale place outside the 3 km circle'); continue; }
    if (GROUPS[a[2]]) add(a[2], blockShift(a[2], 'new'), [a[0], a[1]], PAD[a[2]] ?? 0.25, 'block group, placed by the distance rule on its true bearing' + (GROUPS[a[2]].hand ? ' (hand placed: ' + GROUPS[a[2]].why + ')' : ''));
  }
  { const g = out.get('airport'); if (g) g.pts.push([-13.75, -6.45]); } // the Terminal 3 forecourt and its ramp (block AR-01) belong to the airport block
  for (const [id, real, game, src, pad] of EXTRA) add(id, [game[0] - real[0], game[1] - real[1]], real, pad ?? 0.12, (id === 'north' ? '' : 'osm: ') + src);
  { const g = out.get('mah'); if (g) g.block = true; const u = out.get('udaan'); if (u) { u.block = true; if (process.env.WARP_UDAAN2) u.pts.push(JSON.parse(process.env.WARP_UDAAN2)); /* tried [-10.43, -7.0]: it folds against the turned piece, and the pads shrink until anchors miss by 36 m. Left out */ } } // both are true-scale blocks: the junction under the flyover, and the hotel district
  for (const [id, t] of Object.entries(TURN)) { const g = out.get(id); if (g && t.deg) { g.rot = { deg: t.deg, pivot: t.pivot }; g.sqDeg = t.sqDeg; g.src += `. Turned ${t.deg} degrees about its pivot: ${t.why}`;
    if (t.apron) t.apron.forEach((p, k) => out.set(`${id}:apron${k + 1}`, { id: `${id}:apron${k + 1}`, shift: g.shift, rot: { deg: t.deg * APRON_FRAC, pivot: t.pivot }, pts: [p], pad: 0.03, apron: true, src: `the apron of the turned piece ${id}: a control point beside it that keeps the shift and turns ${t.deg * APRON_FRAC} degrees, so the ground between the turn and the squeeze is not pinched. Not true-scale ground: roads through it are re-drawn` })); } }
  // every interchange in blended ground gets its own true-scale footprint (ROAD_RULES.md section 16, rule I1)
  const fpFile = path.join(roadsDir, 'interchange_footprints.json');
  if (fs.existsSync(fpFile)) for (const f of JSON.parse(fs.readFileSync(fpFile, 'utf8')).footprints) { if (/IIT flyover/.test(f.name) || drop.has(f.name)) continue; const shift = f.with === 'core' ? [0, 0] : f.with === 'own' ? f.ownShift : out.get(f.with).shift; const rot = f.with !== 'core' && f.with !== 'own' ? out.get(f.with).rot : null; const id = 'ix:' + f.name; out.set(id, { id, shift, ...(rot ? { rot, sqDeg: out.get(f.with).sqDeg } : {}), pts: f.realHull.filter((p) => !inCore(p) || f.with !== 'core'), pad: 0.06, block: true, ix: true, own: f.with === 'own', src: 'interchange footprint (rule I1), with the shift' + (rot ? ' and the turn' : '') + ' of: ' + f.with }); if (!out.get(id).pts.length) out.delete(id); }
  return [...out.values()];
}
function hull(points) { const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); }
/** The rigid footprint of a group: the convex hull of a square of side 2 x pad round each of its real anchor points. */
// A turned piece draws its squares along its own road (sqDeg, counter-clockwise from east), not along the map axes: a side that faces the squeeze square-on is pinched when the piece turns.
const footprint = (g) => { const a = ((g.sqDeg || 0) * Math.PI) / 180, c = Math.cos(a) * g.pad, s = Math.sin(a) * g.pad; return hull(g.pts.flatMap((p) => [[p[0] - c + s, p[1] - s - c], [p[0] + c + s, p[1] + s - c], [p[0] + c - s, p[1] + s + c], [p[0] - c - s, p[1] - s + c]])); };

// ---- Delaunay (Bowyer-Watson), small n
function delaunay(pts) {
  const n = pts.length; const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys); const d = Math.max(maxx - minx, maxy - miny) * 20;
  const P = pts.concat([[minx - d, miny - d], [maxx + d, miny - d], [(minx + maxx) / 2, maxy + d]]);
  const circ = (a, b, c) => { const ax = P[a][0], ay = P[a][1], bx = P[b][0], by = P[b][1], cx = P[c][0], cy = P[c][1]; const dd = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / dd; const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / dd; return [ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2]; };
  let tris = [{ v: [n, n + 1, n + 2], c: circ(n, n + 1, n + 2) }];
  for (let i = 0; i < n; i++) {
    const bad = [], keep = [];
    for (const t of tris) ((P[i][0] - t.c[0]) ** 2 + (P[i][1] - t.c[1]) ** 2 < t.c[2] * (1 + 1e-12) ? bad : keep).push(t);
    const edges = new Map();
    for (const t of bad) for (let k = 0; k < 3; k++) { const a = t.v[k], b = t.v[(k + 1) % 3]; const key = a < b ? a + '_' + b : b + '_' + a; edges.set(key, edges.has(key) ? null : [a, b]); }
    tris = keep;
    for (const e of edges.values()) if (e) tris.push({ v: [e[0], e[1], i], c: circ(e[0], e[1], i) });
  }
  return tris.filter((t) => t.v.every((v) => v < n)).map((t) => { const [a, b, c] = t.v; const area = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[c][0] - P[a][0]) * (P[b][1] - P[a][1]); return area > 0 ? [a, b, c] : [a, c, b]; });
}
const affine = (R, G) => { // real triangle R to game triangle G: the linear part and its singular values
  const e1 = [R[1][0] - R[0][0], R[1][1] - R[0][1]], e2 = [R[2][0] - R[0][0], R[2][1] - R[0][1]], f1 = [G[1][0] - G[0][0], G[1][1] - G[0][1]], f2 = [G[2][0] - G[0][0], G[2][1] - G[0][1]];
  const det = e1[0] * e2[1] - e2[0] * e1[1]; const i11 = e2[1] / det, i12 = -e2[0] / det, i21 = -e1[1] / det, i22 = e1[0] / det;
  const j11 = f1[0] * i11 + f2[0] * i21, j12 = f1[0] * i12 + f2[0] * i22, j21 = f1[1] * i11 + f2[1] * i21, j22 = f1[1] * i12 + f2[1] * i22;
  const dj = j11 * j22 - j12 * j21; const s = j11 * j11 + j12 * j12 + j21 * j21 + j22 * j22; const disc = Math.sqrt(Math.max(0, s * s - 4 * dj * dj));
  return { det: dj, max: Math.sqrt((s + disc) / 2), min: Math.sqrt(Math.max(0, (s - disc) / 2)) * Math.sign(dj || 1) };
};

/** Builds the mesh: points { real, game, of } and triangles. Shrinks footprints until no triangle is under MIN_SCALE. */
export function build(drop = new Set()) {
  const gs = groups(drop); const log = [];
  for (let round = 0; round < 40; round++) {
    const pts = []; const push = (real, shift, of, game) => { if (pts.some((q) => Math.hypot(q.real[0] - real[0], q.real[1] - real[1]) < 0.03)) return; pts.push({ real, game: game || [real[0] + shift[0], real[1] + shift[1]], of }); };
    // the core edge: the 3 km circle where it is outside the pilot, the pilot outline where it is outside the circle
    for (let k = 0; k < 96; k++) { const a = (k / 96) * 2 * Math.PI; const p = [CORE_R * Math.cos(a), CORE_R * Math.sin(a)]; if (!inside(p, PILOT)) push(p, [0, 0], 'core'); }
    for (let i = 0; i < PILOT.length; i++) { const a = PILOT[i], b = PILOT[(i + 1) % PILOT.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const m = Math.max(1, Math.round(len / 0.2)); for (let k = 0; k < m; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]; if (Math.hypot(p[0], p[1]) > CORE_R) push(p, [0, 0], 'core'); } }
    // footprints: the hull corners, and extra points along sides longer than 0.8 km
    for (const g of gs) { const h = footprint(g); for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8)); for (let k = 0; k < m; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]; if (!inCore(p)) push(p, g.shift, g.id, place(g, p)); } } }
    // the far ring: points on the frame box, placed by the signed distance rule (never drawn, they keep the mesh whole)
    const ring = []; for (let x = FRAME.x0; x <= FRAME.x1 + 1e-9; x += (FRAME.x1 - FRAME.x0) / 10) ring.push([x, FRAME.y0], [x, FRAME.y1]); for (let y = FRAME.y0 + (FRAME.y1 - FRAME.y0) / 10; y < FRAME.y1 - 1e-9; y += (FRAME.y1 - FRAME.y0) / 10) ring.push([FRAME.x0, y], [FRAME.x1, y]);
    // a far point takes the distance-weighted mean shift of the placed groups and the core (weight 1 / d^3), so the
    // ground beyond the last block carries on with that block's shift and never fights it
    // The Mehmaanpur piece (the junction, its flyover footprint and Udaan City) is left out of this mean: a piece that turns has no one shift, and the airport and Cyber City
    // blocks beside it already set the ring there. (With it in, the east ring moved 10 m and a marginal pair of service roads at the Mother Dairy junction, 70 m apart, flipped
    // to a twin pair and crossed a carriageway. That pairing is at its limit and is listed for step 3.)
    const srcs = pts.filter((q) => !/^ix:Mehmaanpur|^udaan$|^mah$|^mah:/.test(q.of)).map((q) => [q.real, [q.game[0] - q.real[0], q.game[1] - q.real[1]]]);
    for (const p of ring) { let sx = 0, sy = 0, sw = 0; for (const [r, sh] of srcs) { const d = Math.hypot(p[0] - r[0], p[1] - r[1]); const w = 1 / (d * d * d); sx += sh[0] * w; sy += sh[1] * w; sw += w; } push(p, [sx / sw, sy / sw], 'rule'); }
    const tris = delaunay(pts.map((p) => p.real));
    // check every triangle; shrink the footprints that own the worst ones
    let worst = null; const shrink = new Set();
    for (const t of tris) { const s = affine(t.map((i) => pts[i].real), t.map((i) => pts[i].game)); const owners = new Set(t.map((i) => pts[i].of)); owners.delete('rule'); if (owners.size < 2) continue;
      if (s.min < MIN_SCALE) { for (const o of owners) if (o !== 'core') shrink.add(o); if (!worst || s.min < worst.min) worst = { min: s.min, at: t.map((i) => pts[i].real).reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]), owners: [...owners] }; } }
    const can = [...shrink].filter((id) => gs.find((g) => g.id === id).pad > 0.031);
    if (!worst || !can.length) return { pts, tris, gs, log, worst };
    for (const id of can) { const g = gs.find((q) => q.id === id); g.pad = Math.max(0.03, g.pad * 0.8); }
    log.push(`round ${round}: least scale ${worst.min.toFixed(2)} between ${worst.owners.join(', ')}; shrank ${can.join(', ')}`);
  }
  throw new Error('the footprints did not settle');
}

// ---- reading the mesh
let W = null;
export function loadWarp() {
  if (W) return W;
  const j = JSON.parse(fs.readFileSync(path.join(roadsDir, 'warp.json'), 'utf8'));
  const mk = (key) => { // a bucket grid over the triangles in one space (real or game)
    const T = j.triangles.map((t) => t.map((i) => j.points[i][key])); const cell = 0.5; const idx = new Map();
    T.forEach((t, k) => { const x0 = Math.floor(Math.min(t[0][0], t[1][0], t[2][0]) / cell), x1 = Math.floor(Math.max(t[0][0], t[1][0], t[2][0]) / cell), y0 = Math.floor(Math.min(t[0][1], t[1][1], t[2][1]) / cell), y1 = Math.floor(Math.max(t[0][1], t[1][1], t[2][1]) / cell); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key2 = x + '_' + y; if (!idx.has(key2)) idx.set(key2, []); idx.get(key2).push(k); } });
    return { T, cell, idx };
  };
  // zero-shift owners (the core and the true-scale places beyond the circle) and block groups (more than one anchor, or a block pad)
  const zero = new Set(['core']); const blocks = new Set(); for (const g of j.groups) { if (Math.hypot(g.shift[0], g.shift[1]) < 1e-6) zero.add(g.id); else if (g.block) blocks.add(g.id); }
  W = { j, real: mk('real'), game: mk('game'), zero, blocks };
  return W;
}
function bary(p, t) { const [a, b, c] = t; const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); const u = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / d, v = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / d; return [u, v, 1 - u - v]; }
function locate(p, S) { const list = S.idx.get(Math.floor(p[0] / S.cell) + '_' + Math.floor(p[1] / S.cell)); if (!list) return null; let best = null, bw = -1e9; for (const k of list) { const w = bary(p, S.T[k]); const m = Math.min(w[0], w[1], w[2]); if (m > bw) { bw = m; best = [k, w]; } if (m >= 0) break; } return bw > -1e-6 ? best : null; }
const through = (p, from, to) => { const hit = locate(p, from); if (!hit) return null; const [k, w] = hit; const t = to.T[k]; return [t[0][0] * w[0] + t[1][0] * w[1] + t[2][0] * w[2], t[0][1] * w[0] + t[1][1] * w[1] + t[2][1] * w[2]]; };
/** Real km to game km. Inside the pilot and the 3 km core the answer is the input. Null outside the frame box. */
export function realToGame(p) { if (inCore(p)) return [p[0], p[1]]; const w = loadWarp(); return through(p, w.real, w.game); }
/** Game km to real km. */
export function gameToReal(q) { if (inCore(q)) return [q[0], q[1]]; const w = loadWarp(); return through(q, w.game, w.real); }
/** Local scale of the warp at a real point: { max, min } stretch (1 = true scale). */
export function scaleAt(p) { if (inCore(p)) return { max: 1, min: 1, det: 1 }; const w = loadWarp(); const hit = locate(p, w.real); if (!hit) return null; return affine(w.real.T[hit[0]], w.game.T[hit[0]]); }
/** The kind of ground at a real point: 'core' (the pilot and the 3 km circle, no shift), 'block:<group>' (inside the rigid
 * footprint of a placed block, true scale), or 'blended'. The small footprint of a single hand-placed point counts as
 * blended: it fixes where a place lands, it does not make the roads through it rigid. */
export function groundKind(p) { if (inCore(p)) return 'core'; const w = loadWarp(); const hit = locate(p, w.real); if (!hit) return 'blended'; const owners = [...new Set(w.j.triangles[hit[0]].map((i) => w.j.points[i].of))];
  // true scale wherever the triangle only shifts the ground (no squeeze, no stretch): inside a block or an interchange footprint, between two of them that move together, and beside the core where nothing moves
  const s = affine(w.real.T[hit[0]], w.game.T[hit[0]]); if (!(s.min > 0.995 && s.max < 1.005)) return 'blended';
  if (owners.every((o) => o === 'core' || w.zero.has(o))) return 'core'; const b = owners.find((o) => w.blocks.has(o)); return b ? 'block:' + b : 'blended'; }
/** True where the warp is a pure shift (true scale). */
export function isRigid(p) { const s = scaleAt(p); return !!s && s.min > 0.985 && s.max < 1.015; }

if (process.argv[1] && process.argv[1].endsWith('roads_warp.mjs')) {
  // an interchange footprint the warp cannot hold (a fold, or ground beside it under the limit) is dropped and reported
  const drop = new Set(); let res;
  for (;;) { res = build(drop); const bad = res.tris.map((t) => ({ t, s: affine(t.map((i) => res.pts[i].real), t.map((i) => res.pts[i].game)) })).filter((q) => q.s.det <= 0 || q.s.min < MIN_SCALE);
    const owners = bad.flatMap((q) => q.t.map((i) => res.pts[i].of)).filter((o) => o.startsWith('ix:')); if (!owners.length) break;
    // one that only holds its own place goes before one that belongs to a block (AIIMS, Dhaula Kuan) or to the core
    const count = {}; for (const o of owners) count[o] = (count[o] || 0) + 1; const own = (o) => (res.gs.find((g) => g.id === o).own ? 1 : 0); const worstIx = Object.entries(count).sort((a, b) => own(b[0]) - own(a[0]) || b[1] - a[1])[0][0]; const why = bad.filter((q) => q.t.some((i) => res.pts[i].of === worstIx)).sort((a, b) => a.s.min - b.s.min)[0]; drop.add(worstIx.slice(3)); console.log('  DOES NOT FIT, dropped:', worstIx.slice(3), '| ground beside it would be squeezed to', why.s.min.toFixed(2), 'between', [...new Set(why.t.map((i) => res.pts[i].of))].join(' and ')); }
  const { pts, tris, gs, log, worst } = res;
  fs.mkdirSync(roadsDir, { recursive: true });
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const stats = tris.map((t) => ({ t, s: affine(t.map((i) => pts[i].real), t.map((i) => pts[i].game)), area: Math.abs((pts[t[1]].real[0] - pts[t[0]].real[0]) * (pts[t[2]].real[1] - pts[t[0]].real[1]) - (pts[t[2]].real[0] - pts[t[0]].real[0]) * (pts[t[1]].real[1] - pts[t[0]].real[1])) / 2 }));
  const out = { _doc: 'THE LAYOUT WARP of the Kalesh map (P2-186): a triangle mesh. Positions are km from India Gate, x east, y north (real: the bake projection tools/geo/projection.ts divided by 1000). A real point inside the pilot outline or within coreRadiusKm of India Gate keeps its position. Any other real point is found in a triangle of `triangles` (indices into `points`, by their `real` corners) and moves to the same barycentric position between the `game` corners. The inverse uses the same triangles by their game corners. `groups` lists the rigid footprints (true scale inside) with their shift; a group with rotDeg is also turned by that many degrees (counter-clockwise, north up) about its real `pivot`, and gameFootprint is where its footprint lands. Made by tools/roads_warp.mjs.',
    rule: { coreRadiusKm: CORE_R, blockPadKm: 0.25, pointPadKm: 0.12, leastScale: MIN_SCALE, farRing: 'points on the frame box with the mean shift of the groups weighted by 1 / d^3', method: 'Delaunay triangles in real space, affine inside each' },
    frame: FRAME, interchangeFootprintsThatDoNotFit: [...drop], groups: gs.map((g) => ({ id: g.id, block: !!GROUPS[g.id] || !!g.block, shift: g.shift.map(r4), ...(g.rot ? { rotDeg: g.rot.deg, pivot: g.rot.pivot } : {}), padKm: r4(g.pad), realFootprint: footprint(g).map((p) => p.map(r4)), gameFootprint: footprint(g).map((p) => place(g, p).map(r4)), source: g.src })), shrinkLog: log,
    points: pts.map((p) => ({ real: p.real.map(r4), game: p.game.map(r4), of: p.of })), triangles: tris };
  fs.writeFileSync(path.join(roadsDir, 'warp.json'), JSON.stringify(out));
  W = null;
  const flips = stats.filter((s) => s.s.det <= 0);
  const blended = stats.filter((s) => !(s.s.min > 0.985 && s.s.max < 1.015)); const tot = blended.reduce((a, s) => a + s.area, 0);
  const share = (lo, hi) => (blended.filter((s) => s.s.min >= lo && s.s.min < hi).reduce((a, s) => a + s.area, 0) / tot).toFixed(3);
  console.log('groups', gs.length, 'points', pts.length, 'triangles', tris.length, 'flipped', flips.length);
  for (const l of log) console.log('  ', l);
  console.log('least scale', Math.min(...stats.map((s) => s.s.min)).toFixed(2), 'largest stretch', Math.max(...stats.map((s) => s.s.max)).toFixed(2), worst ? 'still under the limit near real ' + worst.at.map((v) => v.toFixed(1)).join(',') + ' (' + worst.owners.join(', ') + ')' : '');
  console.log('blended ground by least scale (share of area): <0.2', share(-9, 0.2), '0.2-0.3', share(0.2, 0.3), '0.3-0.5', share(0.3, 0.5), '0.5-0.75', share(0.5, 0.75), '0.75-1', share(0.75, 9));
  for (const s of stats.filter((q) => q.s.max > 1.25).slice(0, 8)) console.log('  stretched', s.s.max.toFixed(2), 'near real', s.t.map((i) => pts[i].real).reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]).map((v) => v.toFixed(1)).join(','), [...new Set(s.t.map((i) => pts[i].of))].join(', '));
  let e = 0; for (const g of gs) for (const p of g.pts) { const q = realToGame(p); if (!q) { console.log('  outside the mesh:', g.id); continue; } const want = place(g, p); const e1 = Math.hypot(q[0] - want[0], q[1] - want[1]); if (e1 > 0.001) console.log('  anchor off by', (e1 * 1000).toFixed(1), 'm:', g.id, p.join(',')); e = Math.max(e, e1); const b = gameToReal(q); e = Math.max(e, Math.hypot(b[0] - p[0], b[1] - p[1])); }
  console.log('anchors land within', (e * 1000).toFixed(2), 'm, forward and back');
  for (const g of gs) console.log('  ', g.id.padEnd(12), 'shift', g.shift.map((v) => v.toFixed(2)).join(','), 'pad', g.pad.toFixed(2), 'anchors', g.pts.length, g.rot ? 'turned ' + g.rot.deg + ' deg' : '');
  if (flips.length) { console.error('FAIL: the warp folds'); process.exit(1); }
}
