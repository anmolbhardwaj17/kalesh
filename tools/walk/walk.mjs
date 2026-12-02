// Walk shots (P2-135, system audit S8 and S17): pure logic. A seeded walk along the footpaths and roads of a zone, a stop
// every `step` metres, at each stop a seeded random heading and three camera poses (2, 15 and 60 m back from the stop),
// so no judge sees builder-picked shots. Plus the clone and pattern check on the placement data: identical plants or
// props in view (same mesh, scale and, for meshes with a front, rotation), props and plants in straight rows at a fixed
// spacing, staggered (zigzag) rows and parallel double rows. The image side (tools/walk/image.mjs) confirms the members
// are on screen. The CLI is harness/bin/walkshots.mjs; the readers of the tile, vegetation and plot files are io.mjs.
// World metres: x east, z south (north is -Z), y up; a compass heading h looks along (sin h, -cos h).
import { scanTriangle, scanPolygon } from '../plots/raster.ts';

/** Camera distances (m back from the stop) and how each pose stands: eye height over the ground at the camera, how far
 * past the stop it looks, the height over the stop's ground it looks at, and how far plants count as in view. */
export const POSES = {
  2: { eyeH: 1.65, ahead: 4, tH: 1.3, range: 60 },
  15: { eyeH: 4.5, ahead: 0, tH: 1.2, range: 90 },
  60: { eyeH: 22, ahead: 0, tH: 0.5, range: 160 },
};
export const DISTANCES = [2, 15, 60];
/** Headings a pose tries (posesOf), and the cap when all of the first TRIES are blocked. */
export const TRIES = 16;
export const TRIES_MORE = 48;
/** Vertical field of view of every walk shot (degrees) and the frame's aspect. */
export const FOV = 60;
export const ASPECT = 16 / 9;

/** Cell classes of the walk raster. Later ones win where surfaces overlap; BLOCK holds a top height. */
export const K = { NONE: 0, OPEN: 1, WATER: 2, WALK: 3, ROAD: 4, BLOCK: 5 };
export const MATERIAL_CLASS = {
  ground: K.OPEN, lawn: K.OPEN, bed: K.OPEN, moat: K.OPEN, plot: K.OPEN,
  water: K.WATER,
  footpath: K.WALK, walkway: K.WALK, chowk: K.WALK, kerb: K.WALK, planter: K.WALK, platform: K.WALK, forecourt: K.WALK, pad: K.WALK,
  road: K.ROAD, parking: K.ROAD, joint: K.ROAD, gore: K.ROAD, median: K.ROAD, marking: K.ROAD,
  building: K.BLOCK, wall: K.BLOCK, landmark: K.BLOCK, landmark_red: K.BLOCK, wallbase: K.BLOCK, barrier: K.BLOCK, pier: K.BLOCK, abutment: K.BLOCK, retaining: K.BLOCK,
};
/** A building footprint without roof triangles is taken this tall (m over its ground) for the line of sight. */
export const BLOCK_H = 12;
/** A road or footpath this far over the ground under it is a deck: the walk stays on the ground. */
const DECK_M = 4;

/** Limits of the clone and pattern check (set on the India Gate walk of 2026-11-18, the build of the owner's complaint
 * 2a7fc67 and the current build; harness/reports/walk/). */
export const LIMITS = {
  scaleTol: 0.06, // two plants of one mesh are the same size within 6 percent
  spreadTol: 0.08, // and the same crown spread (trees) within 8 percent
  yawTol: (8 * Math.PI) / 180, // props with a front: the same rotation within 8 degrees
  cloneMin: { tree: 5, bush: 8, prop: 4 }, // judged only with this many in view
  cloneShare: { tree: 0.5, bush: 0.6, prop: 0.5 }, // share of them with an identical twin in view
  seenMin: 2, // the image must show at least this many clone or pattern members
  rowMin: 8, // members of a straight row, a zigzag or one of a parallel pair
  rowGapCv: 0.25, // spacing spread (sd over mean) of a row at a fixed spacing
  rowStraight: 0.3, // lateral spread (m, after the line fit) of a straight row
  band: 1.6, // half width of the band a row is gathered in (m)
  levelGap: 0.5, // two lateral lines of a zigzag are at least this far apart (m)
  parallel: [0.8, 6], // offset of the two rows of a parallel pair (m)
  inView: 4, // members of a pattern that must be in view
};

/** mulberry32: a small seeded generator, [0, 1). */
export function rng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The world rectangle of a zone: its block tiles ("x_z", size m, x east and z south, block metres) plus the world offset
 * of the block frame (the tile index `offset`). Throws on a zone without tiles. */
export function zoneRect(zone, { size = 250, offset = [0, 0] } = {}) {
  const tiles = (zone?.tiles || []).map((t) => String(t).split('_').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
  if (!tiles.length) throw new Error(`zone ${zone?.id ?? '?'} has no tiles`);
  const xs = tiles.map((t) => t[0]);
  const zs = tiles.map((t) => t[1]);
  return { x0: Math.min(...xs) * size + offset[0], z0: Math.min(...zs) * size + offset[1], x1: (Math.max(...xs) + 1) * size + offset[0], z1: (Math.max(...zs) + 1) * size + offset[1] };
}

/** Game tile ids ("x_z" of the world grid, size m) that overlap a rectangle grown by `margin`. */
export function tilesOver(rect, size = 250, margin = 0) {
  const out = [];
  for (let tx = Math.floor((rect.x0 - margin) / size); tx <= Math.floor((rect.x1 + margin - 1e-6) / size); tx++)
    for (let tz = Math.floor((rect.z0 - margin) / size); tz <= Math.floor((rect.z1 + margin - 1e-6) / size); tz++) out.push(`${tx}_${tz}`);
  return out;
}

/** Raster of a rectangle at 1 m: class, surface height of the ground classes, top height of blocks. tiles: [{origin,
 * meshes: [{material, pos (Float32Array, tile metres), idx}]}]; landmarks: the tile folder's landmarks with a kit. */
export function rasterize({ tiles, landmarks = [], rect, res = 1 }) {
  const grid = { x0: rect.x0, z0: rect.z0, res, w: Math.ceil((rect.x1 - rect.x0) / res), h: Math.ceil((rect.z1 - rect.z0) / res) };
  const N = grid.w * grid.h;
  const cls = new Uint8Array(N);
  const y = new Float32Array(N).fill(NaN);
  const top = new Float32Array(N).fill(-Infinity);
  const groundY = new Float32Array(N).fill(NaN);
  // the lowest deck (a road or footpath over 4 m above the ground) over a cell: no camera stands under one
  const deck = new Float32Array(N).fill(Infinity);
  const order = [K.OPEN, K.WATER, K.WALK, K.ROAD, K.BLOCK];
  for (const want of order) {
    for (const t of tiles) {
      const [ox, oy, oz] = t.origin;
      for (const m of t.meshes) {
        if (MATERIAL_CLASS[m.material] !== want) continue;
        const p = m.pos;
        const idx = m.idx;
        for (let q = 0; q + 2 < idx.length; q += 3) {
          const a = idx[q] * 3, b = idx[q + 1] * 3, c = idx[q + 2] * 3;
          const ax = p[a] + ox, ay = p[a + 1] + oy, az = p[a + 2] + oz;
          const bx = p[b] + ox, by = p[b + 1] + oy, bz = p[b + 2] + oz;
          const cx = p[c] + ox, cy = p[c + 1] + oy, cz = p[c + 2] + oz;
          if (want === K.BLOCK) {
            const hi = Math.max(ay, by, cy);
            const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
            const put = (cell) => { cls[cell] = K.BLOCK; if (hi > top[cell]) top[cell] = hi; };
            // a wall face stands upright: its plan is a line, drawn cell by cell
            if (Math.abs(det) < 1e-6) { lineCells(grid, [[ax, az], [bx, bz], [cx, cz]], put); continue; }
            scanTriangle(grid, ax, ay, az, bx, by, bz, cx, cy, cz, (cell) => put(cell));
            continue;
          }
          scanTriangle(grid, ax, ay, az, bx, by, bz, cx, cy, cz, (cell, yy) => {
            if (want === K.OPEN) { if (!(groundY[cell] <= yy)) groundY[cell] = yy; }
            else if (Number.isFinite(groundY[cell]) && yy > groundY[cell] + DECK_M) { if (yy < deck[cell]) deck[cell] = yy; return; }
            cls[cell] = want;
            y[cell] = yy;
          });
        }
      }
    }
  }
  for (const lm of landmarks) {
    const kit = lm.kit;
    if (!kit || !Array.isArray(lm.pos)) continue;
    const [lx, ly, lz] = lm.pos;
    const hi = ly + (Number(lm.height) || BLOCK_H);
    const rings = [kit.footprint, ...(kit.body || []), ...(kit.blocks || []).map((b) => b?.ring)].filter((r) => Array.isArray(r) && r.length > 2);
    for (const r of rings) scanPolygon(grid, r.map(([x, z]) => [lx + x, lz + z]), (cell) => { cls[cell] = K.BLOCK; if (hi > top[cell]) top[cell] = hi; });
  }
  // a footpath or road over 2.5 m under the open ground of its own cell runs under it (a foot underpass, a tunnel):
  // that ground is its roof
  for (let i = 0; i < N; i++) if ((cls[i] === K.WALK || cls[i] === K.ROAD) && groundY[i] > y[i] + 2.5 && groundY[i] < deck[i]) deck[i] = groundY[i];
  // a block's top: its tallest triangle, or BLOCK_H over the ground next to it when only the footprint is drawn
  for (let i = 0; i < N; i++) {
    if (cls[i] !== K.BLOCK) continue;
    const base = Number.isFinite(y[i]) ? y[i] : Number.isFinite(groundY[i]) ? groundY[i] : top[i];
    if (!(top[i] > base + 2.5)) top[i] = base + BLOCK_H;
  }
  return { grid, cls, y, top, deck };
}

/** Cells under the edges of a flat (upright) triangle's plan. */
function lineCells(g, pts, fn) {
  for (let e = 0; e < 3; e++) {
    const [x0, z0] = pts[e];
    const [x1, z1] = pts[(e + 1) % 3];
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(L / (g.res * 0.5)));
    for (let s = 0; s <= n; s++) {
      const c = cellAt(g, x0 + ((x1 - x0) * s) / n, z0 + ((z1 - z0) * s) / n);
      if (c >= 0) fn(c);
    }
  }
}

export function cellAt(g, x, z) {
  const i = Math.floor((x - g.x0) / g.res);
  const j = Math.floor((z - g.z0) / g.res);
  return i < 0 || j < 0 || i >= g.w || j >= g.h ? -1 : j * g.w + i;
}
const classAt = (r, x, z) => { const c = cellAt(r.grid, x, z); return c < 0 ? K.NONE : r.cls[c]; };
/** The surface height at a point: its own cell or the nearest ground cell within 3 m. */
export function surfaceAt(r, x, z) {
  for (let d = 0; d <= 3; d++) {
    for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      const c = cellAt(r.grid, x + dx, z + dz);
      if (c >= 0 && r.cls[c] !== K.BLOCK && Number.isFinite(r.y[c])) return r.y[c];
    }
  }
  return null;
}
const fwd = (h) => [Math.sin(h), -Math.cos(h)];
const WALKABLE = new Set([K.WALK, K.ROAD]);
/** A cell under a deck or a roof (an underpass): the walk does not stop there. */
const covered = (r, c) => !!r.deck && Number.isFinite(r.deck[c]) && r.deck[c] > (Number.isFinite(r.y[c]) ? r.y[c] : -Infinity) + 2;
const inRect = (rect, x, z) => x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1;
/** Inside the rectangle and, when `within` lists rectangles (a judge scope, P2-429), inside one of them too. */
export const inScope = (rect, within, x, z) => inRect(rect, x, z) && (!within || !within.length || within.some((w) => inRect(w, x, z)));

/** The walk: `stations` stops `step` m apart along footpaths and roads in the open (never under a deck or a roof)
 * inside the zone rectangle, from a seeded start,
 * keeping its direction where it can and turning where the path ends (a fresh seeded start when it is boxed in). Each
 * stop gets its own seeded shot heading. `within` (P2-429, judge.mjs --scope golden): rectangles the walk stays inside
 * as well (stops, start and every step); null keeps the whole rectangle, and then the walk is exactly what it was.
 * Returns {stops: [{i, x, z, y, cls, walkHeading, shotHeading, jump}], jumps}. */
export function walkStops(r, rect, { stations = 12, step = 10, seed = 1, start = null, within = null } = {}) {
  const rand = rng(seed);
  const cand = [];
  for (let j = 0; j < r.grid.h; j += 2) for (let i = 0; i < r.grid.w; i += 2) {
    const c = j * r.grid.w + i;
    const x = r.grid.x0 + (i + 0.5) * r.grid.res, z = r.grid.z0 + (j + 0.5) * r.grid.res;
    if (WALKABLE.has(r.cls[c]) && !covered(r, c) && inScope(rect, within, x, z)) cand.push([x, z, r.cls[c]]);
  }
  if (!cand.length) throw new Error(within?.length ? 'no footpath or road inside the scope rectangles (are the tiles baked?)' : 'no footpath or road in the zone (are the tiles baked?)');
  const foot = cand.filter((p) => p[2] === K.WALK);
  const pickStart = () => { const pool = foot.length && rand() < 0.7 ? foot : cand; const p = pool[Math.floor(rand() * pool.length)]; return [p[0], p[1]]; };
  const segOk = (x, z, h) => {
    const [fx, fz] = fwd(h);
    for (let s = 1; s <= step; s++) { const c = cellAt(r.grid, x + fx * s, z + fz * s); if (c < 0 || !WALKABLE.has(r.cls[c]) || covered(r, c)) return false; }
    return inScope(rect, within, x + fx * step, z + fz * step);
  };
  const stops = [];
  let pos = start ? [...start] : pickStart();
  if (start && !WALKABLE.has(classAt(r, pos[0], pos[1]))) throw new Error(`the start ${start.join(',')} is not on a footpath or road`);
  if (start && !inScope(rect, within, pos[0], pos[1])) throw new Error(`the start ${start.join(',')} is outside the scope rectangles`);
  let heading = rand() * Math.PI * 2;
  let jumps = 0;
  let jump = false;
  const far = (x, z) => stops.every((s) => Math.hypot(s.x - x, s.z - z) >= step * 0.6);
  for (let guard = 0; stops.length < stations && guard < stations * 60; guard++) {
    const push = () => stops.push({ i: stops.length, x: round2(pos[0]), z: round2(pos[1]), y: surfaceAt(r, pos[0], pos[1]), cls: classAt(r, pos[0], pos[1]) === K.WALK ? 'footpath' : 'road', walkHeading: round3(heading), shotHeading: round3(rand() * Math.PI * 2), jump });
    if (!stops.length) { push(); jump = false; }
    const turns = [0, ...[20, 45, 90, 135, 180].flatMap((d) => (rand() < 0.5 ? [d, -d] : [-d, d]))];
    let moved = false;
    for (const t of turns) {
      const h = heading + ((t + (rand() - 0.5) * 10) * Math.PI) / 180;
      if (!segOk(pos[0], pos[1], h)) continue;
      const [fx, fz] = fwd(h);
      const nx = pos[0] + fx * step, nz = pos[1] + fz * step;
      if (!far(nx, nz)) continue;
      pos = [nx, nz];
      heading = h;
      moved = true;
      break;
    }
    if (!moved) { pos = pickStart(); heading = rand() * Math.PI * 2; jumps++; jump = true; if (far(pos[0], pos[1])) { push(); jump = false; } continue; }
    push();
    jump = false;
  }
  return { stops, jumps };
}

/** Blocked samples on the line from a to b ([x, y, z]): cells whose block top is over the line, every 1 m, skipping the
 * last 1.5 m at the target (the stop itself may stand under a canopy or by a wall). */
export function sightBlocked(r, a, b) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
  let n = 0;
  for (let s = 0.5; s < L - 1.5; s += 1) {
    const t = s / L;
    const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, yy = a[1] + (b[1] - a[1]) * t;
    const c = cellAt(r.grid, x, z);
    if (c >= 0 && r.cls[c] === K.BLOCK && r.top[c] > yy) n++;
  }
  return n;
}

/** Trees in the way of a camera ([{x, y, z, h, r}], r the crown radius): line samples in the first 25 m from the camera
 * (the camera itself included) inside a crown (within 0.8 r of the trunk, between 0.35 h and h over its foot), or in
 * the first 8 m within 1.2 m of a trunk below the crown. A walk shot never looks out of a tree or into a trunk. */
export function treeBlocked(trees, a, b) {
  if (!trees.length) return 0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  let n = 0;
  for (let s = 0; s <= Math.min(25, L - 1.5); s += 1) {
    const t = s / L;
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
    for (const tr of trees) {
      const d = Math.hypot(x - tr.x, z - tr.z);
      const up = y - tr.y;
      if ((d < 0.8 * tr.r && up > 0.35 * tr.h && up < tr.h) || (s <= 8 && d < 1.2 && up >= 0 && up <= 0.35 * tr.h)) { n++; break; }
    }
  }
  return n;
}

/** Where the player waits for a camera at (cx, cz) looking along compass heading h: open ground, a footpath or a road,
 * not roofed, 5 to 20 m from the camera and at least 120 degrees off the view (out of any walk frame), straight behind
 * first. Null when there is no such spot. */
export function playerSpot(r, cx, cz, h) {
  for (const back of [14, 9, 20, 5]) {
    for (const off of [0, 30, -30, 60, -60]) {
      const a = h + Math.PI + (off * Math.PI) / 180;
      const [fx, fz] = fwd(a);
      const px = cx + fx * back, pz = cz + fz * back;
      const c = cellAt(r.grid, px, pz);
      if (c < 0 || covered(r, c)) continue;
      const k = r.cls[c];
      if (k === K.WALK || k === K.ROAD || k === K.OPEN) return [round2(px), 0, round2(pz)];
    }
  }
  return null;
}

/** The three poses of a stop. Each distance first tries the stop's shot heading, then seeded turns, until the camera
 * stands on open ground, a footpath or a road (water too above 2 m), not under a deck, inside the raster and sees the stop with nothing
 * built in between and no tree crown or trunk at the camera (trees: the placed trees, treeBlocked); else the least
 * blocked try (its `blocked` count says so). The player waits behind the camera (playerSpot); a heading with no spot
 * for it is not taken. */
export function posesOf(r, stop, { seed = 1, trees = [] } = {}) {
  const near = trees.filter((t) => Math.hypot(t.x - stop.x, t.z - stop.z) < 70);
  const rand = rng((Number(seed) * 7919 + stop.i * 104729) >>> 0);
  // the extra headings draw from their own stream, so the other distances' poses stay as they were
  const more = rng((Number(seed) * 15485863 + stop.i * 104729 + 1) >>> 0);
  const sy = stop.y ?? 0;
  const out = [];
  for (const d of DISTANCES) {
    const P = POSES[d];
    let best = null;
    // 16 seeded headings; when every one of them is blocked, 32 more (P2-308: judge review 2 v13, a 2 m camera 2 cells
    // into a subway shed whose 16 tries were all blocked, the frame 80 percent black). The first 16 are unchanged.
    for (let k = 0; k < TRIES_MORE; k++) {
      const h = k === 0 ? stop.shotHeading : stop.shotHeading + ((k < TRIES ? rand() : more()) - 0.5) * 2 * Math.PI;
      const [fx, fz] = fwd(h);
      // the extra tries also step the stop up to 3 m aside onto open ground (a stop on a road's edge against a shed:
      // every heading's sight line grazes the shed)
      let ox = stop.x, oz = stop.z;
      if (k >= TRIES) {
        ox += (more() - 0.5) * 6;
        oz += (more() - 0.5) * 6;
        const ks = classAt(r, ox, oz);
        if (!(ks === K.OPEN || ks === K.WALK || ks === K.ROAD)) continue;
      }
      const cx = ox - fx * d, cz = oz - fz * d;
      const k0 = classAt(r, cx, cz);
      const okCam = k0 === K.OPEN || k0 === K.WALK || k0 === K.ROAD || (d > 2 && k0 === K.WATER);
      if (!okCam) continue;
      const cg = surfaceAt(r, cx, cz) ?? sy;
      const cam = [cx, cg + P.eyeH, cz];
      const dc = cellAt(r.grid, cx, cz);
      // a deck over the camera (or within 1 m under it): the camera would stand under a flyover or inside its deck
      if (r.deck && dc >= 0 && Number.isFinite(r.deck[dc]) && r.deck[dc] > cam[1] - 1) continue;
      const tgt = [ox + fx * P.ahead, sy + P.tH, oz + fz * P.ahead];
      const blocked = sightBlocked(r, cam, tgt) + treeBlocked(near, cam, tgt);
      const player = playerSpot(r, cx, cz, h);
      // nowhere to put the player out of the frame: the vehicle would stand in the shot (or round the camera)
      if (!player) continue;
      const cand = { d, heading: round3(h), cam: cam.map(round2), target: tgt.map(round2), camGround: round2(cg), eyeH: P.eyeH, player, blocked, tries: k + 1 };
      if (!best || blocked < best.blocked) best = cand;
      if (blocked === 0) break;
      if (k === TRIES - 1 && !best) break;
    }
    // no allowed camera spot at all: stand at the stop and look along the walk
    if (!best) {
      const [fx, fz] = fwd(stop.walkHeading);
      best = { d, heading: stop.walkHeading, cam: [stop.x, sy + P.eyeH, stop.z].map(round2), target: [stop.x + fx * 10, sy + P.tH, stop.z + fz * 10].map(round2), camGround: round2(sy), eyeH: P.eyeH, player: playerSpot(r, stop.x, stop.z, stop.walkHeading) ?? [round2(stop.x - fx * 25), 0, round2(stop.z - fz * 25)], blocked: -1, tries: 16 };
    }
    out.push(best);
  }
  return out;
}

/** The job of a pose for harness/verify/scripts/benchmark_shots.js: the eye stands eyeH over the probed ground, the
 * target height is relative to that eye's ground (the probe and the raster agree within centimetres on the pilot). */
export function jobOf(key, pose, hour) {
  const rel = round2(pose.target[1] - pose.camGround - pose.eyeH);
  return { key, hour, ground: true, eyeH: pose.eyeH, pos: [pose.cam[0], 0, pose.cam[2]], target: [pose.target[0], rel, pose.target[2]], player: pose.player, pair: true, fov: FOV, settle: 2.5 };
}

/** Projection of a world point through a pinhole camera at `cam` looking at `target` (fov vertical, degrees): {u, v}
 * in [0, 1] from the top left, depth along the view, or null behind the camera. */
export function project(cam, target, p, fov = FOV, aspect = ASPECT) {
  const f = norm([target[0] - cam[0], target[1] - cam[1], target[2] - cam[2]]);
  let rt = norm(cross(f, [0, 1, 0]));
  if (!rt) rt = [1, 0, 0];
  const up = cross(rt, f);
  const d = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]];
  const z = dot(d, f);
  if (z <= 0.1) return null;
  const t = Math.tan((fov * Math.PI) / 360);
  const x = dot(d, rt) / (z * t * aspect);
  const y = dot(d, up) / (z * t);
  return { u: (x + 1) / 2, v: (1 - y) / 2, depth: z };
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-9 ? v.map((c) => c / l) : null; }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The placed items on screen from a pose: inside the frame, in front, within the pose's range. Each gets {u, v}. */
export function inView(items, pose) {
  const range = POSES[pose.d]?.range ?? 120;
  const out = [];
  for (const it of items) {
    if (Math.hypot(it.x - pose.cam[0], it.z - pose.cam[2]) > range + 5) continue;
    const pr = project(pose.cam, pose.target, [it.x, it.y + it.h * 0.5, it.z]);
    if (!pr || pr.depth > range || pr.u < 0 || pr.u > 1 || pr.v < 0 || pr.v > 1) continue;
    out.push({ ...it, u: pr.u, v: pr.v, depth: pr.depth });
  }
  return out;
}

/** Items near a pose (within its range of the camera) for the pattern search: a row is found on the ground plan, then
 * judged by how many of its members are on screen. */
export const nearPose = (items, pose) => items.filter((it) => Math.hypot(it.x - pose.cam[0], it.z - pose.cam[2]) <= (POSES[pose.d]?.range ?? 120));

/** Identical twins among items of one class in view: same mesh key, scale within scaleTol, crown spread within
 * spreadTol (trees), and for meshes with a front (props) the same rotation within yawTol. Trees and shrubs are drawn
 * from meshes without a front (a crown turned about its trunk reads as the same plant: the owner's identical trees of
 * 2026-11-15 all stood at different yaws), so their rotation does not tell them apart. Returns {n, twins, share, meshes,
 * members (ids with a twin), top (the biggest mesh group with twins)}. */
export function cloneStats(items, L = LIMITS) {
  const groups = new Map();
  for (const it of items) { if (!groups.has(it.mesh)) groups.set(it.mesh, []); groups.get(it.mesh).push(it); }
  const members = new Set();
  let top = null;
  for (const [mesh, g] of groups) {
    g.sort((a, b) => a.scale - b.scale);
    let n = 0;
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length && g[j].scale <= g[i].scale * (1 + L.scaleTol); j++) {
        const a = g[i], b = g[j];
        if (a.spread != null && b.spread != null && Math.abs(a.spread / b.spread - 1) > L.spreadTol) continue;
        if (a.front && Math.abs(angDiff(a.yaw, b.yaw)) > L.yawTol) continue;
        if (!members.has(a.id)) { members.add(a.id); n++; }
        if (!members.has(b.id)) { members.add(b.id); n++; }
      }
    }
    if (n && (!top || n > top.n)) top = { mesh, n, of: g.length };
  }
  return { n: items.length, twins: members.size, share: items.length ? round3(members.size / items.length) : 0, meshes: groups.size, members, top };
}
export function angDiff(a, b) { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; }

/** Rows on the ground plan of one group of points [{id, x, z}]: from every point and each of its nearest neighbours a
 * line; the points within `band` of it, in order along it; the run through the seed whose gaps stay near their median.
 * A run of at least rowMin members at a fixed spacing (gap sd over mean under rowGapCv) is
 *   zigzag   when it sits on two or more lateral lines at least levelGap apart and steps between them at least twice
 *            (staggered planting, a hedge stepped on the placement grid);
 *   row      when it is straight (lateral spread after a line fit under rowStraight).
 * Then two rows or zigzags of the group that run parallel (under 6 degrees) at 0.8 to 6 m with half their length side by
 * side are a `parallel` pair (the owner's "two rows"). Overlapping finds keep the biggest. Returns [{kind, n, gap, dir,
 * ids, ...}]. */
export function findPatterns(points, L = LIMITS) {
  if (points.length < L.rowMin) return [];
  const cell = 6;
  const hash = new Map();
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  points.forEach((p, i) => { const k = key(p.x, p.z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(i); });
  const near = (p, r) => {
    const out = [];
    const n = Math.ceil(r / cell);
    const ci = Math.floor(p.x / cell), cj = Math.floor(p.z / cell);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) for (const i of hash.get(`${ci + di},${cj + dj}`) || []) out.push(i);
    return out;
  };
  const found = [];
  const seen = new Set();
  const covered = new Set();
  const byId = new Map(points.map((p) => [p.id, p]));
  for (let a = 0; a < points.length; a++) {
    // a point already in a found row seeds nothing new (its rows were found from a neighbour)
    if (covered.has(a)) continue;
    const pa = points[a];
    const pool = near(pa, 80);
    const nb = near(pa, 12).filter((i) => i !== a).map((i) => [i, Math.hypot(points[i].x - pa.x, points[i].z - pa.z)]).filter(([, d]) => d >= 0.5 && d <= 12).sort((x, y) => x[1] - y[1]).slice(0, 6);
    for (const [b] of nb) {
      const pb = points[b];
      let ux = pb.x - pa.x, uz = pb.z - pa.z;
      const ul = Math.hypot(ux, uz);
      ux /= ul; uz /= ul;
      // one direction per seed and 2 degrees
      const dk = `${a}:${Math.round(((Math.atan2(uz, ux) + Math.PI) % Math.PI) * 90 / Math.PI)}`;
      if (seen.has(dk)) continue;
      seen.add(dk);
      const band = [];
      for (const i of pool) {
        const p = points[i];
        const dx = p.x - pa.x, dz = p.z - pa.z;
        const along = dx * ux + dz * uz;
        const lat = -dx * uz + dz * ux;
        if (Math.abs(lat) <= L.band && Math.abs(along) <= 80) band.push({ i, along, lat });
      }
      band.sort((x, y) => x.along - y.along);
      const run = runThrough(band, band.findIndex((m) => m.i === a));
      if (run.length < L.rowMin) continue;
      const pat = classify(run, L);
      if (pat) { found.push({ ...pat, dir: [round3(ux), round3(uz)], ids: run.map((m) => points[m.i].id), at: [round2(pa.x), round2(pa.z)] }); for (const m of run) covered.add(m.i); }
    }
  }
  const kept = dedupe(found);
  // parallel pairs
  const pairs = [];
  for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) {
    const A = kept[i], B = kept[j];
    const cos = Math.abs(A.dir[0] * B.dir[0] + A.dir[1] * B.dir[1]);
    if (cos < Math.cos((6 * Math.PI) / 180)) continue;
    const pts = (P) => P.ids.map((id) => byId.get(id));
    const pa = pts(A), pb = pts(B);
    const [ux, uz] = A.dir;
    const al = (p) => (p.x - pa[0].x) * ux + (p.z - pa[0].z) * uz;
    const la = (p) => -(p.x - pa[0].x) * uz + (p.z - pa[0].z) * ux;
    const offs = pb.map(la).reduce((s, v) => s + v, 0) / pb.length - pa.map(la).reduce((s, v) => s + v, 0) / pa.length;
    if (Math.abs(offs) < L.parallel[0] || Math.abs(offs) > L.parallel[1]) continue;
    const ra = [Math.min(...pa.map(al)), Math.max(...pa.map(al))], rb = [Math.min(...pb.map(al)), Math.max(...pb.map(al))];
    const ov = Math.min(ra[1], rb[1]) - Math.max(ra[0], rb[0]);
    if (ov < 0.5 * Math.min(ra[1] - ra[0], rb[1] - rb[0])) continue;
    pairs.push({ kind: 'parallel', n: A.n + B.n, gap: A.gap, offset: round2(Math.abs(offs)), dir: A.dir, ids: [...A.ids, ...B.ids], at: A.at, rows: [A.kind, B.kind] });
  }
  return [...kept, ...dedupe(pairs)];
}

/** The longest run of consecutive band members through index s whose gaps are 0.3 to 14 m and within 40 percent of the
 * run's median gap. */
function runThrough(band, s) {
  if (s < 0) return [];
  let lo = s, hi = s;
  while (lo > 0 && band[lo].along - band[lo - 1].along >= 0.3 && band[lo].along - band[lo - 1].along <= 14) lo--;
  while (hi < band.length - 1 && band[hi + 1].along - band[hi].along >= 0.3 && band[hi + 1].along - band[hi].along <= 14) hi++;
  let run = band.slice(lo, hi + 1);
  if (run.length < 3) return run;
  const gaps = run.slice(1).map((m, k) => m.along - run[k].along).sort((x, y) => x - y);
  const med = gaps[Math.floor(gaps.length / 2)];
  // cut at irregular gaps, keep the piece with the seed
  const at = run.findIndex((m) => m === band[s]);
  let a = at, b = at;
  const okGap = (g) => g >= med * 0.6 && g <= med * 1.4;
  while (a > 0 && okGap(run[a].along - run[a - 1].along)) a--;
  while (b < run.length - 1 && okGap(run[b + 1].along - run[b].along)) b++;
  run = run.slice(a, b + 1);
  return run;
}

function classify(run, L) {
  const gaps = run.slice(1).map((m, k) => m.along - run[k].along);
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length);
  const cv = mean > 0 ? sd / mean : 1;
  if (cv > L.rowGapCv) return null;
  // lateral lines: the raw offsets from the seed line, clustered where they are levelGap apart
  const lats = run.map((m) => m.lat);
  const sorted = [...lats].sort((x, y) => x - y);
  const levels = [[sorted[0]]];
  for (let k = 1; k < sorted.length; k++) { if (sorted[k] - sorted[k - 1] >= L.levelGap) levels.push([]); levels.at(-1).push(sorted[k]); }
  const big = levels.filter((l) => l.length >= 2);
  const levelOf = (v) => levels.findIndex((l) => l.includes(v));
  let switches = 0;
  for (let k = 1; k < run.length; k++) if (levelOf(lats[k]) !== levelOf(lats[k - 1])) switches++;
  const base = { n: run.length, gap: round2(mean), gapCv: round3(cv) };
  if (big.length >= 2 && switches >= 2 && sorted.at(-1) - sorted[0] <= 3.2) return { kind: 'zigzag', ...base, levels: big.length, switches };
  // straight: lateral spread after a least squares line
  const n = run.length;
  const mx = run.reduce((s, m) => s + m.along, 0) / n, my = lats.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (const m of run) { sxx += (m.along - mx) ** 2; sxy += (m.along - mx) * (m.lat - my); }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const res = run.map((m) => m.lat - my - slope * (m.along - mx));
  const rsd = Math.sqrt(res.reduce((s, v) => s + v * v, 0) / n);
  if (rsd <= L.rowStraight) return { kind: 'row', ...base, straight: round3(rsd) };
  return null;
}

/** Keep the biggest of finds that share half their members (zigzag before row on a tie). */
function dedupe(list) {
  const rank = { parallel: 3, zigzag: 2, row: 1 };
  const sorted = [...list].sort((a, b) => b.n - a.n || rank[b.kind] - rank[a.kind]);
  const out = [];
  for (const p of sorted) {
    const s = new Set(p.ids);
    if (out.some((q) => { let k = 0; for (const id of q.ids) if (s.has(id)) k++; return k >= 0.5 * Math.min(s.size, q.ids.length); })) continue;
    out.push(p);
  }
  return out;
}

/** The clone and pattern check of one pose: items are the placement records near the zone ({id, cls tree|bush|prop,
 * mesh, x, y, z, h, scale, spread, yaw, front}); seen(ids) (optional) counts the members the image shows (image.mjs).
 * Tree rows are reported as avenues and never flagged (Lutyens avenues are planted in rows: WORLD_LOGIC.md); rows,
 * zigzags and parallel pairs of shrubs and props are. Returns {clone: {ok, ...per class}, pattern: {ok, finds}}. */
export function cloneCheck(items, pose, { seen = null, L = LIMITS } = {}) {
  const vis = inView(items, pose);
  const visIds = new Set(vis.map((v) => v.id));
  const per = {};
  const bad = [];
  for (const c of ['tree', 'bush', 'prop']) {
    const s = cloneStats(vis.filter((v) => v.cls === c), L);
    const sn = seen ? seen(vis.filter((v) => s.members.has(v.id))) : null;
    const over = s.n >= L.cloneMin[c] && s.share >= L.cloneShare[c];
    const flag = over && (sn == null || sn >= L.seenMin);
    per[c] = { n: s.n, twins: s.twins, share: s.share, meshes: s.meshes, top: s.top, seen: sn, flag };
    if (flag) bad.push(`${s.twins} of ${s.n} ${c === 'bush' ? 'shrubs' : `${c}s`} have an identical twin in view${s.top ? ` (${s.top.mesh}: ${s.top.n})` : ''}`);
  }
  const near = nearPose(items, pose);
  const finds = [];
  const groups = { tree: near.filter((v) => v.cls === 'tree'), bush: near.filter((v) => v.cls === 'bush') };
  for (const [k, g] of Object.entries(near.filter((v) => v.cls === 'prop').reduce((m, v) => { (m[v.kind] ||= []).push(v); return m; }, {}))) groups[`prop:${k}`] = g;
  for (const [g, pts] of Object.entries(groups)) {
    for (const p of findPatterns(pts, L)) {
      const inv = p.ids.filter((id) => visIds.has(id));
      if (inv.length < L.inView) continue;
      const sn = seen ? seen(vis.filter((v) => p.ids.includes(v.id))) : null;
      const avenue = g === 'tree' && p.kind === 'row';
      const flag = !avenue && (sn == null || sn >= L.seenMin);
      finds.push({ group: g, kind: avenue ? 'avenue' : p.kind, n: p.n, inView: inv.length, gap: p.gap, offset: p.offset ?? null, at: p.at, seen: sn, flag });
    }
  }
  finds.sort((a, b) => Number(b.flag) - Number(a.flag) || b.inView - a.inView);
  const pf = finds.filter((f) => f.flag);
  return {
    clone: { check: 'clone', ok: !bad.length, value: per.tree.share, note: bad.length ? bad.join('; ') : `no clones over the limit (${per.tree.n} trees, ${per.bush.n} shrubs, ${per.prop.n} props in view)`, per },
    pattern: { check: 'pattern', ok: !pf.length, value: pf.length, note: pf.length ? pf.slice(0, 3).map((f) => `${f.kind} of ${f.n} ${f.group.replace('prop:', '')} at ${f.gap} m${f.offset ? `, ${f.offset} m apart` : ''} (${f.inView} in view)`).join('; ') : `no rows or zigzags of shrubs or props in view${finds.length ? ` (${finds.length} tree avenues or hidden)` : ''}`, finds: finds.slice(0, 8) },
  };
}

const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;
