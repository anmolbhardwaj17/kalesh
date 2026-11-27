#!/usr/bin/env node
// P2-469 criterion 8: the painted lanes of the road shader against the lane model at a place of the composite city.
// The road shader (game/render/shaders/road_b.gdshader) paints its lines from each lane face's UV (u 0..1 across the
// lane) and UV2 (the marking codes of its two borders: 0 none, 1 dashed lane line, 2 centre line, 3 edge line), so the
// lines a view shows are the baked lane faces. Along a cross-section through the place (perpendicular to the lane
// heading, +-halfM metres) this samples the drawn lane faces of the tile files every 5 cm (a run of one face's u is a
// painted lane; its border codes are its lines) and counts the lanes of the lane model (tile header `lanes`, kind lane,
// car modes) whose polylines cross the same section within 3 m of the place's height. It also reports any sample where
// a lane face lies over a median face (a line across a median).
//   node harness/bin/lanepaint.mjs [--places a,b,c] [--data harness/data/fixtures/city_rough_views.json] [--half 40]
// Prints one line per place: lanes painted, lanes in the model, lines by kind, over-median samples. Exit 1 on a count
// that differs or a line over a median.
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const DATA = arg('--data', 'harness/data/fixtures/city_rough_views.json');
const PLACES = arg('--places', 'ix_dhaula_kuan,lm_kashmere_gate,ix_nizamuddin,t3_fork').split(',');
const HALF = Number(arg('--half', '40'));
const STEP = 0.05;
const ROOT = 'game/world/';
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'tiles_city/index.json'), 'utf8'));
const byKey = new Map(index.tiles.map((t) => [`${t.x}_${t.z}`, t]));
const places = JSON.parse(fs.readFileSync(DATA, 'utf8')).places;
const cache = new Map();
// the road style grid (game/data/road_style.json and .bin): the paint level the shader reads at the place (lines draw
// over 0.12)
const grid = JSON.parse(fs.readFileSync('game/data/road_style.json', 'utf8'));
const gbin = fs.readFileSync(path.join('game/data', grid.file));
const paintAt = (x, z) => {
  const i = Math.floor((x - index.offset[0] - grid.x0) / grid.cell_m);
  const j = Math.floor((z - index.offset[1] - grid.z0) / grid.cell_m);
  if (i < 0 || j < 0 || i >= grid.w || j >= grid.h) return -1;
  return gbin[(j * grid.w + i) * 4 + 1] / 255;
};

function readTile(rec) {
  if (cache.has(rec.file)) return cache.get(rec.file);
  const b = fs.readFileSync(path.join(ROOT, rec.file));
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const n = b.readUInt32LE(8);
  const h = JSON.parse(b.slice(12, 12 + n).toString('latin1'));
  const base = 12 + n;
  const meshes = h.meshes.map((m) => ({
    material: m.material,
    pos: new Float32Array(ab, base + m.pos, m.vertices * 3),
    idx: new Uint32Array(ab, base + m.idx, m.indices),
    uv: m.uv !== undefined ? new Float32Array(ab, base + m.uv, m.vertices * 2) : null,
    uv2: m.uv2 !== undefined ? new Float32Array(ab, base + m.uv2, m.vertices * 2) : null,
  }));
  let lanes = [];
  if (h.lanes && h.lanes.list) {
    const pts = new Float32Array(ab, base + h.lanes.pts, h.lanes.points * 3);
    lanes = h.lanes.list.map((l) => {
      const p = [];
      for (let i = 0; i < l.count; i++) p.push([pts[(l.start + i) * 3], pts[(l.start + i) * 3 + 1], pts[(l.start + i) * 3 + 2]]);
      return { ...l, p };
    });
  }
  const t = { origin: h.origin, meshes, lanes };
  cache.set(rec.file, t);
  return t;
}

// barycentric hit of (x, z) in triangle a, b, c (xz): [w0, w1, w2] or null
function bary(x, z, ax, az, bx, bz, cx, cz) {
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return null;
  const w0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
  const w1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
  const w2 = 1 - w0 - w1;
  return w0 >= -1e-6 && w1 >= -1e-6 && w2 >= -1e-6 ? [w0, w1, w2] : null;
}

// segment-segment crossing in xz: parameter along the first, or null
function cross(p0, p1, q0, q1) {
  const r = [p1[0] - p0[0], p1[1] - p0[1]];
  const s = [q1[0] - q0[0], q1[1] - q0[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((q0[0] - p0[0]) * s[1] - (q0[1] - p0[1]) * s[0]) / den;
  const u = ((q0[0] - p0[0]) * r[1] - (q0[1] - p0[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

let bad = 0;
for (const id of PLACES) {
  const pl = places.find((p) => p.id === id);
  if (!pl || !pl.lane) {
    console.log(`${id}: no place`);
    bad++;
    continue;
  }
  const [px, py, pz] = pl.lane.at;
  const h = pl.lane.heading;
  const f = [Math.sin(h), -Math.cos(h)];
  const side = [-f[1], f[0]];
  const a = [px - side[0] * HALF, pz - side[1] * HALF];
  const b = [px + side[0] * HALF, pz + side[1] * HALF];
  // the tiles the section touches
  const keys = new Set();
  for (let t = 0; t <= 1; t += 0.02) keys.add(`${Math.floor((a[0] + (b[0] - a[0]) * t) / 250)}_${Math.floor((a[1] + (b[1] - a[1]) * t) / 250)}`);
  const tiles = [...keys].map((k) => byKey.get(k)).filter(Boolean).map(readTile);
  // samples along the section: the lane face (road with a lane frame) under it at the place's level, and medians
  const samples = [];
  const n = Math.round((2 * HALF) / STEP);
  for (let i = 0; i <= n; i++) {
    const s = -HALF + i * STEP;
    const x = px + side[0] * s;
    const z = pz + side[1] * s;
    let lane = null;
    let median = false;
    for (const tl of tiles) {
      const [ox, oy, oz] = tl.origin;
      for (const m of tl.meshes) {
        if (m.material !== 'road' && m.material !== 'median') continue;
        for (let k = 0; k < m.idx.length; k += 3) {
          const i0 = m.idx[k], i1 = m.idx[k + 1], i2 = m.idx[k + 2];
          const y0 = m.pos[i0 * 3 + 1] + oy;
          if (Math.abs(y0 - py) > 3) continue;
          const w = bary(x - ox, z - oz, m.pos[i0 * 3], m.pos[i0 * 3 + 2], m.pos[i1 * 3], m.pos[i1 * 3 + 2], m.pos[i2 * 3], m.pos[i2 * 3 + 2]);
          if (!w) continue;
          if (m.material === 'median') {
            median = true;
            continue;
          }
          if (!m.uv) continue;
          const v = m.uv[i0 * 2 + 1] * w[0] + m.uv[i1 * 2 + 1] * w[1] + m.uv[i2 * 2 + 1] * w[2];
          const u = m.uv[i0 * 2] * w[0] + m.uv[i1 * 2] * w[1] + m.uv[i2 * 2] * w[2];
          const allZero = [i0, i1, i2].every((q) => m.uv[q * 2] === 0 && m.uv[q * 2 + 1] === 0);
          if (allZero) continue; // a junction face: no lane frame, no paint
          lane = { u, v, cl: Math.round(m.uv2[i0 * 2]), cr: Math.round(m.uv2[i0 * 2 + 1]) };
        }
      }
    }
    samples.push({ s, lane, median });
  }
  // runs of one lane face: u goes 0 to 1 (or 1 to 0) across a lane; a gap or a jump in u starts a new one
  const runs = [];
  let cur = null;
  for (const sm of samples) {
    const l = sm.lane;
    if (!l) {
      cur = null;
      continue;
    }
    if (cur && Math.abs(l.u - cur.lastU) < 0.2 && l.cl === cur.cl && l.cr === cur.cr) {
      cur.lastU = l.u;
      cur.to = sm.s;
    } else {
      cur = { from: sm.s, to: sm.s, lastU: l.u, firstU: l.u, cl: l.cl, cr: l.cr };
      runs.push(cur);
    }
  }
  const lanesPainted = runs.filter((r) => r.to - r.from > 1.5);
  const overMedian = samples.filter((sm) => sm.lane && sm.median).length;
  // the lane model: car lanes crossing the section at the place's level
  const model = new Set();
  for (const tl of tiles) {
    const [ox, oy, oz] = tl.origin;
    for (const l of tl.lanes) {
      if (l.kind !== 'lane' || !(l.modes || []).includes('car')) continue;
      for (let i = 0; i + 1 < l.p.length; i++) {
        const p0 = [l.p[i][0] + ox, l.p[i][2] + oz];
        const p1 = [l.p[i + 1][0] + ox, l.p[i + 1][2] + oz];
        if (cross(a, b, p0, p1) !== null && Math.abs(l.p[i][1] + oy - py) < 3) {
          model.add(l.id);
          break;
        }
      }
    }
  }
  const lines = { dashed: 0, centre: 0, edge: 0 };
  for (const r of lanesPainted) for (const c of [r.cl, r.cr]) {
    if (c === 1) lines.dashed += 0.5;
    else if (c === 2) lines.centre += 0.5;
    else if (c === 3) lines.edge += 0.5;
  }
  const paint = paintAt(px, pz);
  const ok = lanesPainted.length === model.size && overMedian === 0 && paint > 0.12;
  if (!ok) bad++;
  console.log(`${id}: lanes painted ${lanesPainted.length}, lane model ${model.size} (${[...model].join(' ')}); lines dashed ${lines.dashed}, centre ${lines.centre}, edge ${lines.edge} (border halves); lane faces over a median ${overMedian} samples; style paint ${paint.toFixed(2)}; widths ${lanesPainted.map((r) => (r.to - r.from).toFixed(1)).join(' ')} m; ${ok ? 'ok' : 'DIFFERS'}`);
}
process.exit(bad ? 1 : 0);
