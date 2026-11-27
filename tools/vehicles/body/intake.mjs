// The imported body intake (P2-335, harness/design/VEHICLE_PLATFORM.md section 6 "Source B"): a model file into a body
// pack the platform assembles like a code-built one (body_pack.gd, body_pack_check). The ten steps:
//  1. scale to metres from the real length, front to -Z, on the ground (build.mjs flatten); brand marks dropped as in
//     the vehicle build, plus the map's `erase` boxes;
//  2. every material a vehicle class, textures baked into the vertex colour (no atlas);
//  3. the parts map (bodies/<id>.parts.json, assign.mjs) names each triangle's part, cutting fused meshes;
//  4. hinges and mounts from the map or measured (measure.mjs);
//  5. the file's wheels removed (they only give the wheel centres): the platform's wheels go in the arches;
//  6. glass kept as the file's panes (each its own part), simplified; lamp covers become lens parts (vehicle_p_glass);
//  7. CUSTOM0 written per vertex (finish.mjs);
//  8. levels per part (lods.mjs; level 1 with locked borders), every open edge flanged, then one far proxy;
//  9. needs measured from the mesh; mass from the kind table unless the map gives it;
// 10. one .glb (nodes part_<id>_l0 to _l3 and far, the pack data in the scene extras), read by
//     game/vehicles/platform/pack_import.gd; the body file's needs and pack name are written too.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { weldCopies } from './weld.mjs';
import { attrsOf, CLASS, STRIDE, colourAndAtlas, compact, flattenForProbe, lampClass, paintTextures, positionsOf, stripHidden, WEIGHTS } from '../build.mjs';
import { assign, CORNER } from './assign.mjs';
import { emitterOf, lampRoles } from './lamps.mjs';
import { finishLevel } from './finish.mjs';
import { layerLock } from './layers.mjs';
import { keepSides } from './sides.mjs';
import { budgetOf, DROP, share, simplifyPart, touchLock } from './lods.mjs';
import { loadMap, rawPath } from './map.mjs';
import { archOf, boxOf, damageOf, hingeOf, slideOf, wheelsOf } from './measure.mjs';
import { colourOf, render, writePng } from './raster.mjs';
import { fitWheels, visualWheels } from './wheel.mjs';
import { writePack } from './write.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
export const PACK_DIR = path.join(ROOT, 'public/assets/vehicles/packs');
export const REPORT_DIR = path.join(ROOT, 'harness/reports/cars/import');
/** body_pack.gd CAR_TRIS: the whole body pack at level 0. */
export const CAR_TRIS = 28300;
const PRE_MAX = 400000;
const GLASS_COL = [0.0103, 0.0137, 0.0185];
const HEAD = new Set([CLASS.head, CLASS.amber]);

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Reads the raw file and runs steps 1 to 3: {map, flat, wheels, buckets, stats, credit}. */
export async function prepare(id, io) {
  const map = loadMap(id);
  const file = rawPath(map.source.file);
  if (!fs.existsSync(file)) throw new Error(`source_missing:${file}`);
  const doc = await io.read(file);
  await paintTextures(doc, map);
  const credit = doc.getRoot().getAsset().extras || {};
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')) await doc.transform(metalRough());
  const cfg = { id, kind: 'suv', length: map.source.length_m, rot: map.source.rot || [0, 0, 0], drop: map.drop.length ? map.drop.join('|') : undefined, classes: map.classes, erase: map.erase, atlas: false, noPlateGuess: !!map.noPlateGuess };
  const flat = await flattenForProbe(doc, cfg);
  fillMarks(flat.parts, map.fill || []);
  await colourAndAtlas(flat.parts, cfg);
  recolour(flat.parts, map.recolour || []);
  flat.wheelFit = map.wheels.fit ? fitWheels(flat.parts, new RegExp(map.wheels.nodes, 'i'), map.wheels.fit) : null;
  const wheels = wheelsOf(flat.parts, new RegExp(map.wheels.nodes, 'i'));
  const roles = Object.entries(map.roles || {}).map(([re, r]) => [new RegExp(re, 'i'), r]);
  const codeOf = (p) => {
    if (p.cls === 'lamp') p.cls = lampClass(p);
    return CLASS[p.cls] ?? CLASS.trim;
  };
  const roleOf = (p) => {
    if (!['head', 'tail', 'amber', 'lamp'].includes(p.cls)) return 0;
    for (const [re, r] of roles) if (re.test(p.label)) return r;
    return 0;
  };
  const { buckets, stats } = assign(flat.parts, map, codeOf, roleOf);
  return { map, flat, wheels, buckets, stats, credit };
}

/**
 * A part of the file painted a colour the real car does not have (the Baleno file's blue brake calipers): map
 * `recolour` [{parts, rgb, at?, size?}] (P2-450). Each vertex colour of the matching parts (label regex) becomes `rgb` (the
 * vertex colours' own scale) times its luminance over the part's mean, so the texture's shading stays.
 */
export function recolour(parts, rules) {
  for (const r of rules) {
    const re = new RegExp(r.parts, 'i');
    for (const p of parts) {
      if (!re.test(p.label) || !p.col) continue;
      const n = p.col.length / 4;
      const lum = (i) => 0.2126 * p.col[i * 4] + 0.7152 * p.col[i * 4 + 1] + 0.0722 * p.col[i * 4 + 2];
      // `at` and `size` (a box, metres of the fitted file): only the vertices inside, one flat colour (a mark the
      // file's texture draws on a cap: its vertex colours are a blotch of the mark)
      const inBox = (i) => !r.at || [0, 1, 2].every((a) => Math.abs(p.pos[i * 3 + a] - r.at[a]) <= r.size[a] / 2);
      let mean = 0;
      let cnt = 0;
      for (let i = 0; i < n; i++) if (inBox(i)) { mean += lum(i); cnt++; }
      mean = Math.max(1e-4, mean / Math.max(1, cnt));
      for (let i = 0; i < n; i++) {
        if (!inBox(i)) continue;
        const k = r.at ? 1 : Math.min(1.6, lum(i) / mean);
        for (let a = 0; a < 3; a++) p.col[i * 4 + a] = Math.min(1, r.rgb[a] * k);
      }
    }
  }
}

/**
 * A mark pressed into a panel (a maker's mark stamped into the tailgate) smoothed away: map `fill` [{at, size, parts,
 * ring_m}]. Each vertex of the matching parts inside the box takes the depth (z) the panel has at its height just
 * left and right of the box (the nearest vertices in a ring ring_m wide, within 6 mm of its height), blended across
 * by x, and the normal of the nearer side: a crease that runs across the car under the mark stays a crease. For marks
 * on a face that looks along z (the ends of the car).
 */
export function fillMarks(parts, fills) {
  for (const f of fills) {
    const re = new RegExp(f.parts, 'i');
    const lo = f.at.map((c, a) => c - f.size[a] / 2);
    const hi = f.at.map((c, a) => c + f.size[a] / 2);
    const ring = f.ring_m || 0.03;
    const side = [[], []];
    for (const p of parts) {
      if (!re.test(p.label)) continue;
      for (let i = 0; i < p.pos.length / 3; i++) {
        const x = p.pos[i * 3];
        const y = p.pos[i * 3 + 1];
        const z = p.pos[i * 3 + 2];
        if (y < lo[1] - 0.01 || y > hi[1] + 0.01 || z < lo[2] || z > hi[2]) continue;
        const n = [p.nrm[i * 3], p.nrm[i * 3 + 1], p.nrm[i * 3 + 2]];
        if (x < lo[0] && x >= lo[0] - ring) side[0].push([x, y, z, n]);
        if (x > hi[0] && x <= hi[0] + ring) side[1].push([x, y, z, n]);
      }
    }
    if (!side[0].length || !side[1].length) continue;
    const near = (list, x0, y) => {
      let best = null;
      let bd = Infinity;
      for (const q of list) {
        if (Math.abs(q[1] - y) > 0.006) continue;
        const d = Math.abs(q[0] - x0) + Math.abs(q[1] - y) * 4;
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    };
    for (const p of parts) {
      if (!re.test(p.label)) continue;
      for (let i = 0; i < p.pos.length / 3; i++) {
        const x = p.pos[i * 3];
        const y = p.pos[i * 3 + 1];
        const z = p.pos[i * 3 + 2];
        if (x < lo[0] || x > hi[0] || y < lo[1] || y > hi[1] || z < lo[2] || z > hi[2]) continue;
        const l = near(side[0], lo[0], y);
        const r = near(side[1], hi[0], y);
        if (!l || !r) continue;
        const t = Math.min(1, Math.max(0, (x - l[0]) / Math.max(1e-6, r[0] - l[0])));
        p.pos[i * 3 + 2] = l[2] + (r[2] - l[2]) * t;
        const n = t < 0.5 ? l[3] : r[3];
        for (let k = 0; k < 3; k++) p.nrm[i * 3 + k] = n[k];
      }
    }
  }
}

/** The parts preview: each part its own colour, side, top, front and rear, with the 0.1 m grid. */
export async function preview(id, buckets, tag = 'parts') {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const ids = [...buckets.keys()].sort();
  const tris = [];
  const legend = [];
  ids.forEach((pid, i) => {
    const col = colourOf(i);
    legend.push(`${pid}=${col.map((c) => Math.round(c * 255)).join(',')}`);
    const c = buckets.get(pid).corners;
    for (let k = 0; k < c.length; k += CORNER * 3) tris.push({ a: c.slice(k, k + 3), b: c.slice(k + CORNER, k + CORNER + 3), c: c.slice(k + CORNER * 2, k + CORNER * 2 + 3), col });
  });
  const files = [];
  for (const v of ['side', 'top', 'front', 'rear']) {
    const f = path.join(REPORT_DIR, `${id}_${tag}_${v}.png`);
    await writePng(render(tris, v, 200, true), f);
    files.push(f);
  }
  return { files, legend };
}

/** One buffer of all parts (STRIDE floats a vertex: build.mjs layout, slot 9 the lamp role, slot 13 the part index). */
export function mergeBuckets(order, buckets, raw = false) {
  const map = new Map();
  const v = [];
  const idx = [];
  const q = (x, s) => Math.round(x * s);
  // positions on a 1 mm grid from the start: points the file left a hair apart become one point, so the simplifier
  // sees closed seams instead of open borders (fewer slivers and flanges)
  const mm = raw ? (x) => x : (x) => Math.round(x * 1e3) / 1e3;
  order.forEach((pid, pi) => {
    const c = buckets.get(pid).corners;
    for (let k = 0; k < c.length; k += CORNER) {
      c[k] = mm(c[k]);
      c[k + 1] = mm(c[k + 1]);
      c[k + 2] = mm(c[k + 2]);
      const key = [q(c[k], 1e4), q(c[k + 1], 1e4), q(c[k + 2], 1e4), q(c[k + 3], 100), q(c[k + 4], 100), q(c[k + 5], 100), q(c[k + 6], 255), q(c[k + 7], 255), q(c[k + 8], 255), c[k + 9], c[k + 10], c[k + 11], pi].join(',');
      let j = map.get(key);
      if (j === undefined) {
        j = v.length / STRIDE;
        map.set(key, j);
        v.push(c[k], c[k + 1], c[k + 2], c[k + 3], c[k + 4], c[k + 5], c[k + 6], c[k + 7], c[k + 8], c[k + 11], 0, c[k + 9], 1, pi, c[k + 10]);
      }
      idx.push(j);
    }
  });
  const tri = [];
  for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) tri.push(idx[t], idx[t + 1], idx[t + 2]);
  const out = { v: Float32Array.from(v), idx: Uint32Array.from(tri) };
  windByNormals(out);
  return out;
}

/** Winds every triangle to agree with its vertex normals (a file can mix windings and hide it with double-sided
 * materials; its normals are what its author shaded with). The glTF convention: counter-clockwise from the front. */
export function windByNormals(m) {
  let flipped = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t] * STRIDE, m.idx[t + 1] * STRIDE, m.idx[t + 2] * STRIDE];
    const u = [m.v[b] - m.v[a], m.v[b + 1] - m.v[a + 1], m.v[b + 2] - m.v[a + 2]];
    const w = [m.v[c] - m.v[a], m.v[c + 1] - m.v[a + 1], m.v[c + 2] - m.v[a + 2]];
    const fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    let d = 0;
    for (const o of [a, b, c]) d += fn[0] * m.v[o + 3] + fn[1] * m.v[o + 4] + fn[2] * m.v[o + 5];
    if (d < 0) {
      const x = m.idx[t + 1];
      m.idx[t + 1] = m.idx[t + 2];
      m.idx[t + 2] = x;
      flipped++;
    }
  }
  return flipped;
}

const partOfTri = (m, idx, t) => m.v[idx[t * 3] * STRIDE + 13];
export function byPart(m, idx, n) {
  const out = Array.from({ length: n }, () => []);
  for (let t = 0; t < idx.length / 3; t++) out[partOfTri(m, idx, t)].push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  return out.map((a) => Uint32Array.from(a));
}

/** The whole intake of one body id; answers the report (also printed by build.mjs). */
export async function buildBody(id, opts = {}) {
  const t0 = Date.now();
  await MeshoptSimplifier.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const { map, flat, wheels, buckets, stats, credit } = await prepare(id, io);
  const report = { id, source: map.source.file, rawTriangles: flat.rawTris, unmatched: stats.unmatched, cutTriangles: stats.cut };
  if (flat.wheelFit) report.wheelFit = flat.wheelFit;
  if (stats.unmatched) report.unmatchedLabels = Object.fromEntries([...stats.unmatchedLabels].slice(0, 20));
  if (opts.view) {
    const pv = await preview(id, buckets);
    report.view = pv.files;
    report.legend = pv.legend;
    return report;
  }
  const order = [...buckets.keys()].filter((p) => p !== 'drop').sort();
  // step 5: the file's own wheels drawn on the platform's wheel nodes (owner 2026-11-25), measured here
  const vis = visualWheels(flat, map, wheels, !!map.raw);
  // pack space: the origin on the ground under the front axle's centre
  const front = [(wheels.lf.centre[0] + wheels.rf.centre[0]) / 2, 0, (wheels.lf.centre[2] + wheels.rf.centre[2]) / 2];
  const toPack = (p) => [p[0] - front[0], p[1], p[2] - front[2]];
  // the file's points under 0.4 m in pack space (for the ground clearance, before the strip)
  const rawLow = [];
  for (const pid of order) {
    if (pid.startsWith('interior')) continue;
    const c = buckets.get(pid).corners;
    for (let k = 0; k < c.length; k += CORNER) if (c[k + 1] < 0.4) rawLow.push(toPack([c[k], c[k + 1], c[k + 2]]));
  }
  // a gentle pack (map `gentle`, P2-344 round 2: the player's car 200,000 to 300,000 triangles) keeps the file's 0.1 mm
  // grid as a raw pack does: trim layers a hair apart never snap onto each other
  const GENTLE = !map.raw && map.gentle ? map.gentle : null;
  behindGlass(map, buckets);
  if (map.lamp_mask) report.lampRoles = lampRoles(order, buckets, map);
  if (map.behind_glass) report.behindGlass = map.behind_glass.map((b) => `${b.part}: ${b.moved ?? 0}`);
  let m = mergeBuckets(order, buckets, !!map.raw || !!GENTLE);
  for (let i = 0; i < m.v.length; i += STRIDE) {
    m.v[i] -= front[0];
    m.v[i + 2] -= front[2];
  }
  report.welded = m.idx.length / 3;
  // a raw pack (map `raw`, owner 2026-11-26: the full file for one car on screen) keeps every triangle: no
  // pre-simplify, no hidden part strip, one level, no flanges
  const RAW = !!map.raw;
  // pre-simplify the whole car (parts never share a vertex, so their borders stay), then the hidden part strip
  // the file's own surface, for the side keeper (gentle.sides, P2-455)
  // P2-460: `gentle.normals: "surface"`: the file's own surface gives the normals (the authored ones wrinkle the fuel
  // flap and crease the quarter round it at 1 to 3 m)
  if (GENTLE && GENTLE.normals === 'surface') report.surfaceNormals = surfaceNormals(m, GENTLE.normal_deg ?? 50);
  // P2-460 round 2: `gentle.weld`: the copies of a point the file's normals split, one vertex again once the surface
  // gave them one normal (body/weld.mjs: the seams held the cut's vertices in rows and the panels rippled)
  if (GENTLE && GENTLE.normals === 'surface' && GENTLE.weld) report.weld = weldCopies(m);
  const mFile = GENTLE && GENTLE.sides ? m : null;
  if (GENTLE) {
    m = gentleCut(m, order, GENTLE);
    report.gentle = { first: m.idx.length / 3, layerLocked: m.layerLocked, fineTris: m.fineTris, cabin: m.cabinTris };
  } else if (!RAW && m.idx.length / 3 > PRE_MAX) {
    m.idx = simplifyPart(m, m.idx, PRE_MAX).idx;
    m = compact(m, m.idx);
  }
  report.preSimplified = m.idx.length / 3;
  const hinged = new Map();
  for (const pid of order) {
    const mk = map.parts[pid]?.mount;
    // a sliding door (P2-451) moves on its own like a hinged one: its hidden faces are judged in its own group
    if (mk && (mk.kind === 'hinge' || mk.kind === 'slide')) hinged.set(pid, order.indexOf(pid));
  }
  const topOf = (pid) => {
    let cur = pid;
    for (let k = 0; k < 6; k++) {
      if (hinged.has(cur)) return hinged.get(cur);
      const par = map.parts[cur]?.mount?.parent;
      if (!par) return -1;
      cur = par;
    }
    return -1;
  };
  const groupOfPart = order.map(topOf);
  const group = new Int32Array(m.idx.length / 3);
  for (let t = 0; t < group.length; t++) group[t] = groupOfPart[partOfTri(m, m.idx, t)];
  // P2-630: the driver's eye (gentle.cabin.eye, pack space: the pack's eye_driver mount) keeps what the cockpit view sees
  // (the cabin's triangles only: the panels' strip stays as it was, so the traffic levels cut from them do too)
  const eyes = GENTLE && GENTLE.cabin && GENTLE.cabin.eye ? [new THREE.Vector3(...GENTLE.cabin.eye)] : null;
  const eyeTris = eyes ? Uint8Array.from({ length: m.idx.length / 3 }, (_, t) => (order[partOfTri(m, m.idx, t)].startsWith('interior') ? 1 : 0)) : null;
  const hid = RAW || (GENTLE && GENTLE.strip === false) ? { idx: m.idx } : stripHidden(m, group, true, eyes, eyeTris);
  m = GENTLE ? compactLocked(m, hid.idx) : compact(m, hid.idx);
  report.visible = m.idx.length / 3;
  let lv0 = byPart(m, m.idx, order.length);
  // a gentle pack over its player level budget: a second cut, every part's open borders still locked
  if (GENTLE && report.visible > B0(map)) {
    lv0 = gentleShare(m, order, lv0, B0(map), GENTLE);
    report.gentle.second = lv0.reduce((s2, ix) => s2 + ix.length / 3, 0);
  }
  // P2-455 round 2: the sheet keeper (sides.mjs): the hidden face of each painted sheet and a dark layer under a skin go
  // deeper than the cut sank the skin's chord (the black slivers and specks); the levels below start from these points
  // VDUMP_SIDES=<file> (a debugging aid, P2-455): the file's buffer, the cut buffer and the player level's lists before
  // the side keeper, for tools that try it without the 5 minute build
  if (mFile && process.env.VDUMP_SIDES) {
    const v8 = await import('node:v8');
    fs.writeFileSync(process.env.VDUMP_SIDES, v8.serialize({ m0: { v: mFile.v, idx: mFile.idx }, m: { v: m.v, idx: m.idx }, lv0, order }));
    if (process.env.VDUMP_ONLY) throw new Error(`dumped to ${process.env.VDUMP_SIDES} (VDUMP_ONLY)`);
  }
  if (mFile) {
    const { moves, ...ks } = keepSides(mFile, m, lv0, order, { push: GENTLE.sides.push_m, sheet: GENTLE.sides.sheet_m, gap: GENTLE.sides.gap_m, skin: GENTLE.sides.skin_m });
    void moves;
    report.gentle.sides = ks;
  }
  // hinges from each part's visible triangles
  const ptsOf = (ix) => {
    const out = [];
    for (const v of new Set(ix)) out.push([m.v[v * STRIDE], m.v[v * STRIDE + 1], m.v[v * STRIDE + 2]]);
    return out;
  };
  const mounts = {};
  order.forEach((pid, pi) => {
    const own = map.parts[pid]?.mount;
    if (own && own.kind === 'hinge') mounts[pid] = hingeOf(ptsOf(lv0[pi]), { ...own, door: pid.startsWith('door') });
    else if (own && own.kind === 'slide') mounts[pid] = slideOf(ptsOf(lv0[pi]), own);
    else if (own) mounts[pid] = { ...own };
    else if (pid.startsWith('glass_screen')) mounts[pid] = { kind: 'bonded' };
    else if (pid.startsWith('bumper')) mounts[pid] = { kind: 'clips', count: 4 };
    else mounts[pid] = { kind: 'fixed' };
  });
  // levels: shares of each level's budget by part kind, simplified from the level before
  const B = map.budget;
  const weight = Object.fromEntries(order.map((p) => [p, budgetOf(p, map)]));
  // a part's level 0 cap: its kind's budget, scaled by the pack's (a player car of 80,000 triangles, 2026-11-26); the
  // interior is never scaled (cut hard: the panels, lamps, grille and wheels get the extra triangles)
  const partBudget = (pid) => Math.round(budgetOf(pid, map) * (pid.startsWith('interior') ? 1 : B.scale || 1));
  const levels = order.map(() => []);
  let prev = lv0;
  const isGlass = (pid) => pid.startsWith('glass_') || pid.startsWith('lens_');
  const levelTargets = [B.l0, B.l1, B.l2, B.l3];
  const finished = order.map(() => []);
  const custom = (pid, pi, level, idx) => {
    const dmg = damageOf(pid, map.parts[pid]?.damage);
    const noDent = isGlass(pid) || pid.startsWith('lamp') || pid.startsWith('interior');
    const mk = mounts[pid];
    const tail = pid.startsWith('lens_tail') || pid === 'lens_stop';
    return finishLevel(m, idx, {
      id: pi + 1, dent: noDent ? 0 : Math.min(1, dmg.dent_m / 0.12), noFlange: RAW, noEdge: RAW, snap: RAW || GENTLE ? 1e4 : 1e3,
      // a gentle player level keeps the file's own normals (its surface is the file's within a few mm)
      renormal: !RAW && !(GENTLE && level === 0 && /^(file|surface)$/.test(GENTLE.normals)), unify: !!(GENTLE && level === 0 && /^(file|surface)$/.test(GENTLE.normals)), noAo: !!(GENTLE && level === 0),
      // P2-455: every cut level winds its triangles to its normals again, and at the player level a corner normal a fold
      // left gets the face's (a copy of the vertex: the traffic levels, seen at 6 m or more, keep their vertex count)
      rewind: !RAW, corners: !RAW && level === 0 && !(GENTLE && GENTLE.corners === false), cornerCos: GENTLE && typeof GENTLE.corners === 'number' ? GENTLE.corners : undefined,
      hinge: mk.kind === 'hinge' ? { pivot: mk.pivot, axis: mk.axis } : null,
      roleOf: (v) => m.v[v * STRIDE + 9] % 64, cutOf: map.flange === 'cut' ? (v) => m.v[v * STRIDE + 9] >= 64 : null, flange_m: map.flange_m,
      classOf: (c) => (c === CLASS.glass ? (pid.startsWith('lens_') ? (tail ? CLASS.tail : CLASS.head) : 2) : c === CLASS.tyre ? CLASS.dark : c),
      colourOf: (c, col) => (c === CLASS.glass && !pid.startsWith('lens_') ? GLASS_COL : col),
    });
  };
  report.levels = [];
  let vlock = null;
  for (let L = 0; L < (RAW ? 1 : 4); L++) {
    const drop = DROP[L] || [];
    // level 1 locks where two parts' player level borders meet (the gaps the level must not open)
    if (L === 1) {
      // a gentle pack: the traffic levels start from a mid cut (gentle.mid, 60,000 by default, shared by part kind,
      // free borders), as round 1's player level was: the gentle level's exact borders would hold level 1 far over
      // its 15,000 through the touch lock
      if (GENTLE) {
        const live1 = order.filter((p) => !(DROP[1] || []).some((re) => re.test(p)));
        const av = Object.fromEntries(order.map((p, pi) => [p, prev[pi].length / 3]));
        const tg = share(live1, weight, av, GENTLE.mid ?? 60000);
        prev = prev.map((ix, pi) => (live1.includes(order[pi]) && ix.length ? simplifyPart(m, ix, Math.max(1, tg[order[pi]])).idx : ix));
        report.gentle.mid = prev.reduce((a, ix) => a + ix.length / 3, 0);
      }
      const tl = touchLock(m, prev);
      vlock = tl.lock;
      report.touchLocked = tl.count;
    }
    const live = order.filter((p) => !drop.some((re) => re.test(p)));
    const avail = Object.fromEntries(order.map((p, pi) => [p, prev[pi].length / 3]));
    // the flanges cost triangles too: shrink the share until the level fits (at most 4 passes)
    let total = levelTargets[L];
    const limit = L === 0 ? Math.min(B.car || CAR_TRIS, levelTargets[L] + 6000) : levelTargets[L];
    let out = null;
    for (let pass = 0; pass < 5; pass++) {
      const tgt = share(live, weight, avail, total);
      // level 1: a part keeps at least about as many triangles as it has locked border vertices, or the lock fails
      if (L === 1 && vlock) {
        order.forEach((pid, pi) => {
          if (!live.includes(pid)) return;
          let n = 0;
          for (const v of new Set(prev[pi])) n += vlock[v];
          tgt[pid] = Math.min(avail[pid], Math.max(tgt[pid], Math.ceil(n * 1.3) + 8));
        });
      }
      out = order.map((pid, pi) => {
        if (!live.includes(pid)) return { idx: new Uint32Array(0), fin: null };
        const s = RAW || (GENTLE && L === 0) ? { idx: prev[pi], locked: false } : simplifyPart(m, prev[pi], Math.max(1, Math.min(tgt[pid], partBudget(pid))), { lock: L === 1, far: L >= 2, vlock });
        const fin = custom(pid, pi, L, s.idx);
        return { idx: fin.kept, locked: s.locked, fin };
      });
      const sum = out.reduce((s, o) => s + (o.fin ? o.fin.idx.length / 3 : 0), 0);
      if (RAW || (GENTLE && L === 0) || sum <= limit) break;
      total = Math.floor(total * (limit / sum) * 0.98);
    }
    // a level never has more triangles than the one before (the pack check)
    out.forEach((o, pi) => {
      const before = L ? (finished[pi][L - 1]?.idx.length || 0) : Infinity;
      if (o.fin && o.fin.idx.length > before) {
        o.fin = finished[pi][L - 1];
        o.idx = prev[pi];
      }
      finished[pi][L] = o.fin;
      levels[pi][L] = o.fin;
    });
    prev = out.map((o, pi) => (o.fin ? o.idx : prev[pi]));
    // the hinges again from the player level as built (simplification can take the extreme point a hinge was put on),
    // and that level's CUSTOM0 with them
    if (L === 0) {
      order.forEach((pid, pi) => {
        const own = map.parts[pid]?.mount;
        if (!own || !['hinge', 'slide'].includes(own.kind) || !finished[pi][0]) return;
        mounts[pid] = own.kind === 'slide' ? slideOf(finished[pi][0].verts, own) : hingeOf(finished[pi][0].verts, { ...own, door: pid.startsWith('door') });
        const fin = custom(pid, pi, 0, prev[pi]);
        finished[pi][0] = fin;
        levels[pi][0] = fin;
      });
    }
    const tris = out.reduce((s, o) => s + (o.fin ? o.fin.idx.length / 3 : 0), 0);
    report.levels.push({ level: L, tris, rewound: out.reduce((s, o) => s + (o.fin ? o.fin.rewound || 0 : 0), 0), cornersFixed: out.reduce((s, o) => s + (o.fin ? o.fin.cornersFixed || 0 : 0), 0), flangeTris: out.reduce((s, o) => s + (o.fin ? o.fin.flangeTris : 0), 0), lockedParts: L === 1 ? out.filter((o) => o.locked).length : undefined, unlocked: L === 1 ? order.filter((p, pi) => out[pi].fin && !out[pi].locked) : undefined,
      parts: Object.fromEntries(order.map((pid, pi) => [pid, out[pi].fin ? [out[pi].fin.idx.length / 3, out[pi].fin.flangeTris] : [0, 0]])) });
  }
  // the far proxy: every part's level 3 (no interior, no lenses) collapsed to one small shell, part id 0
  const farIdx = [];
  order.forEach((pid, pi) => {
    if (DROP[3].some((re) => re.test(pid)) || isGlass(pid)) return;
    for (const v of prev[pi]) farIdx.push(v);
  });
  const farSimple = RAW ? { idx: new Uint32Array(0) } : simplifyPart(m, Uint32Array.from(farIdx), B.far, { far: true });
  const far = finishLevel(m, farSimple.idx, { id: 0, dent: 0, hinge: null, roleOf: () => 0, noFlange: true,
    classOf: (c) => (c === CLASS.glass ? 2 : c === CLASS.tyre ? CLASS.dark : c), colourOf: (c, col) => (c === CLASS.glass ? GLASS_COL : col) });
  report.far = far.idx.length / 3;
  // needs and mounts
  const needs = measureNeeds(map, order, levels, wheels, toPack, vis, rawLow);
  report.needs = needs.report;
  const packMounts = mountsOf(map, order, levels, needs, wheels, toPack, flat);
  const marks = marksOf(map, order, levels, toPack);
  if (marks.length) report.marks = marks;
  let paintSum = 0;
  let paintN = 0;
  levels.forEach((lv) => {
    const l0 = lv[0];
    if (!l0) return;
    l0.uv2s.forEach((u, j) => {
      if (u[0] === CLASS.paint) {
        paintSum += lum(l0.cols[j]);
        paintN++;
      }
    });
  });
  const parts = {};
  order.forEach((pid, pi) => {
    const mk = mounts[pid];
    parts[pid] = {
      idx: pi + 1, glass: isGlass(pid), mount: mk, damage: damageOf(pid, map.parts[pid]?.damage),
      budget: GENTLE ? Math.max(partBudget(pid), levels[pi][0] ? levels[pi][0].idx.length / 3 : 0) : partBudget(pid),
      hull: pid.startsWith('interior') || pid.startsWith('lens_') || pid.startsWith('mirror') ? '' : (pid === 'roof' || isGlass(pid) ? 'upper' : 'lower'),
    };
  });
  const author = String(credit.author || '').replace(/\s*\(https?:[^)]*\)/, '');
  const source = {
    kind: 'import', file: map.source.file, title: credit.title || '', author, url: credit.source || '',
    licence: map.source.licence || credit.license || '',
    credit: `Vehicle model "${credit.title || map.source.file}" by ${author || 'unknown'}${credit.source ? ` (${credit.source})` : ''}, changed: split into parts, simplified, repainted, badges and names removed`,
  };
  const data = {
    id: map.body || id, map: id, source, needs: needs.needs, order, parts, mounts: packMounts, belt_y: map.belt_y || 1.0, car_tris: B.car || CAR_TRIS, raw: RAW, ...(GENTLE ? { shadow_level: 1 } : {}), flange: map.flange || 'all', ...(map.glass_tint ? { glass_tint: map.glass_tint } : {}),
    paint_ref: paintN ? +(paintSum / paintN).toFixed(4) : 0.4, ...(marks.length ? { marks } : {}), ...(map.lamp_mask ? { lamp_mask: true } : {}),
    stats: { rawTriangles: flat.rawTris, visible: report.visible, levels: report.levels.map((l) => l.tris), far: report.far },
  };
  fs.mkdirSync(PACK_DIR, { recursive: true });
  const file = path.join(PACK_DIR, `${data.id}.glb`);
  if (vis) {
    data.wheels = {};
    for (const side of ['r', 'l']) {
      const w = vis[side];
      data.wheels[side] = { centre: toPack(w.centre).map((x) => +x.toFixed(4)), r: +w.r.toFixed(4), width: +w.width.toFixed(4),
        tris: w.levels.map((l) => l.idx.length / 3), caliperTris: w.caliper ? w.caliper.map((l) => l.idx.length / 3) : [] };
    }
    report.wheels = data.wheels;
  }
  const bytes = await writePack(data, levels, far, file, vis);
  report.file = path.relative(ROOT, file);
  report.bytes = bytes;
  report.parts = order.length;
  report.seconds = Math.round((Date.now() - t0) / 1000);
  report.data = data;
  return report;
}

/**
 * The parody marks (map `marks` [{id, cell, on, at: [x, y] in the map's frame, end: nose | tail, size: [w, h]}],
 * P2-344 round 2; `upright` true: no tilt): each stands 3 mm proud of the most outward surface of the player level under it (rays along z at
 * five points across its top and bottom edges, every part but glass), tilted to that surface's slope. Answers the
 * pack's `marks` (pack space) for pack_import.gd.
 */
export function marksOf(map, order, levels, toPack) {
  const out = [];
  const tris = [];
  order.forEach((pid, pi) => {
    const l0 = levels[pi][0];
    if (!l0 || pid.startsWith('glass_') || pid.startsWith('lens_') || pid.startsWith('interior')) return;
    for (let t = 0; t < l0.idx.length; t += 3) tris.push([l0.verts[l0.idx[t]], l0.verts[l0.idx[t + 1]], l0.verts[l0.idx[t + 2]]]);
  });
  // the most outward z (along want) at (x, y) over the triangles' xy footprint
  const zAt = (x, y, want) => {
    let best = NaN;
    for (const [a, b, c] of tris) {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
      const l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const z = l1 * a[2] + l2 * b[2] + l3 * c[2];
      if (Number.isNaN(best) || z * want > best * want) best = z;
    }
    return best;
  };
  for (const mk of map.marks || []) {
    if (mk.end === 'driver') {
      out.push(driverMark(mk, map, order, levels, toPack));
      continue;
    }
    const want = mk.end === 'nose' ? -1 : 1;
    const c = toPack([mk.at[0], mk.at[1], 0]);
    const [w, h] = mk.size;
    const edge = (y) => {
      let z = NaN;
      for (let k = 0; k < 5; k++) {
        const zz = zAt(c[0] + (w / 2) * (k / 2 - 1) * 0.95, y, want);
        if (!Number.isNaN(zz) && (Number.isNaN(z) || zz * want > z * want)) z = zz;
      }
      return z;
    };
    const zt = edge(c[1] + h / 2);
    const zb = edge(c[1] - h / 2);
    if (Number.isNaN(zt) || Number.isNaN(zb)) throw new Error(`mark_no_face:${mk.id}`);
    // `upright` (a mark on a grille whose slats and frame stand at different depths): no tilt, in front of both edges
    const tilt = mk.upright ? 0 : Math.atan2((zt - zb) * want, h);
    const thick = mk.thick ?? 0.002;
    const cz = (mk.upright ? (zt * want > zb * want ? zt : zb) : (zt + zb) / 2) + want * (0.003 + thick);
    const dir = [0, -Math.sin(tilt), want * Math.cos(tilt)];
    const l = Math.hypot(...dir);
    out.push({ id: mk.id, cell: mk.cell, on: mk.on, centre: [c[0], c[1], cz].map((x) => +x.toFixed(4)), dir: dir.map((x) => +(x / l).toFixed(4)), size: [w, h], thick, ...(mk.cell === 'plate' ? { kind: 'plate' } : {}) });
  }
  return out;
}

/**
 * A mark that faces the driver (P2-638, map `marks` with `end: "driver"` and `at3` [x, y, z] in the fitted file's metres):
 * a steering hub's cover over the relief an erased maker mark left in the hub plate. Its face looks along the area
 * weighted normal of the cabin's player level faces within the mark's reach that face the driver's eye (gentle.cabin.eye),
 * and it stands 3 mm proud of the most outward of them under its footprint (rays along that normal at nine points).
 * `l0_only` (P2-654): seen only from the cockpit, so the pack keeps it on the player level and the traffic levels
 * leave it out (its slab cost 12 triangles at level 2, 902 against the 900 budget).
 */
export function driverMark(mk, map, order, levels, toPack) {
  const eye = map.gentle?.cabin?.eye;
  if (!eye) throw new Error(`mark_no_eye:${mk.id}`);
  const c = toPack(mk.at3);
  const [w, h] = mk.size;
  const reach = Math.max(w, h) * 0.6;
  const tris = [];
  order.forEach((pid, pi) => {
    const l0 = levels[pi][0];
    if (!l0 || pid.startsWith('glass_') || pid.startsWith('lens_')) return;
    for (let t = 0; t < l0.idx.length; t += 3) {
      const a = l0.verts[l0.idx[t]];
      const b = l0.verts[l0.idx[t + 1]];
      const d = l0.verts[l0.idx[t + 2]];
      if ([a, b, d].some((v) => Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]) < reach * 2)) tris.push([a, b, d]);
    }
  });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => {
    const l = Math.hypot(...a) || 1;
    return a.map((x) => x / l);
  };
  const toEye = unit(sub(eye, c));
  const n = [0, 0, 0];
  for (const [a, b, d] of tris) {
    const m = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3];
    if (Math.hypot(...sub(m, c)) > reach) continue;
    const f = cross(sub(b, a), sub(d, a));
    // either winding: the side that faces the driver
    const s = dot(f, toEye) >= 0 ? 1 : -1;
    for (let k = 0; k < 3; k++) n[k] += f[k] * s;
  }
  const dir = Math.hypot(...n) > 1e-9 ? unit(n) : toEye;
  // the footprint's frame as plate.gd builds it: x across (UP x dir, negated), y up the face
  const xax = unit(cross([0, 1, 0], dir)).map((v) => -v);
  const yax = unit(cross(xax, dir));
  const hit = (o, d) => {
    let best = Infinity;
    for (const [a, b, e] of tris) {
      const e1 = sub(b, a);
      const e2 = sub(e, a);
      const p = cross(d, e2);
      const det = dot(e1, p);
      if (Math.abs(det) < 1e-12) continue;
      const tv = sub(o, a);
      const u = dot(tv, p) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(tv, e1);
      const v = dot(d, q) / det;
      if (v < 0 || u + v > 1) continue;
      const t = dot(e2, q) / det;
      if (t > 0 && t < best) best = t;
    }
    return best;
  };
  const back = dir.map((v) => -v);
  let top = -Infinity;
  for (const fx of [-0.45, 0, 0.45]) {
    for (const fy of [-0.45, 0, 0.45]) {
      const p = [0, 1, 2].map((k) => c[k] + xax[k] * w * fx + yax[k] * h * fy + dir[k] * 0.1);
      const t = hit(p, back);
      if (Number.isFinite(t)) top = Math.max(top, 0.1 - t);
    }
  }
  if (!Number.isFinite(top)) throw new Error(`mark_no_face:${mk.id}`);
  const thick = mk.thick ?? 0.002;
  const centre = [0, 1, 2].map((k) => c[k] + dir[k] * (top + 0.003 + thick));
  return { id: mk.id, cell: mk.cell, on: mk.on, centre: centre.map((x) => +x.toFixed(4)), dir: dir.map((x) => +x.toFixed(4)), size: [w, h], thick, l0_only: true };
}

/**
 * Map `behind_glass` (P2-455): [{part, glass, by_m, drop}]: the corners of `part` coloured red over green and blue (a
 * rear screen's heater lines) inside the box of the `glass` part (2 cm round it) move by_m (default 4 mm) behind the
 * glass, against its mean normal, or with `drop` their triangles go. The file's lines read as bright broken dashes over
 * the glass at 1 to 3 m (behind the glass as well: they are broken in the file), which no real rear screen shows.
 */
export function behindGlass(map, buckets) {
  for (const bg of map.behind_glass || []) {
    const g = buckets.get(bg.glass);
    const b = buckets.get(bg.part);
    if (!g || !b) continue;
    const gc = g.corners;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    const n = [0, 0, 0];
    for (let k = 0; k < gc.length; k += CORNER) {
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], gc[k + a] - 0.02);
        hi[a] = Math.max(hi[a], gc[k + a] + 0.02);
        n[a] += gc[k + 3 + a];
      }
    }
    const l = Math.hypot(...n) || 1;
    const by = bg.by_m ?? 0.004;
    const c = b.corners;
    const hit = (k) => [0, 1, 2].every((a) => c[k + a] >= lo[a] && c[k + a] <= hi[a]) && c[k + 6] > 1.6 * c[k + 7] && c[k + 6] > 1.6 * c[k + 8] && c[k + 6] > 0.1;
    let moved = 0;
    if (bg.drop) {
      // `drop`: the lines' triangles go (all three corners red inside the box)
      const keep = [];
      for (let k = 0; k < c.length; k += CORNER * 3) {
        if (hit(k) && hit(k + CORNER) && hit(k + CORNER * 2)) {
          moved++;
          continue;
        }
        for (let j = 0; j < CORNER * 3; j++) keep.push(c[k + j]);
      }
      b.corners = keep;
    } else {
      for (let k = 0; k < c.length; k += CORNER) {
        if (!hit(k)) continue;
        for (let a = 0; a < 3; a++) c[k + a] -= (n[a] / l) * by;
        moved++;
      }
    }
    bg.moved = moved;
  }
}

/** The player level's body budget of a gentle pack: budget.l0. */
const B0 = (map) => map.budget.l0;

/**
 * The gentle first cut (P2-344 round 2, orchestrator 2026-11-26: the player's car 200,000 to 300,000 triangles, the
 * panels, window frames, pillars and trim layers locked so no shading break shows at 1 m): every part but the interior
 * is simplified with its open borders locked (each trim layer, frame and panel edge stays exactly where the file has
 * it) down to what an error of g.err (of the car's size, 0.001 about 5 mm) allows; the interior (the file's own cabin)
 * is cut to g.interior triangles with its borders free; g.part_err names a part's own error (P2-455: the tailgate, a
 * big gently curved panel whose glossy paint showed the 5 mm cut as creases). Answers the compacted buffer.
 */
export function gentleCut(m, order, g) {
  const parts = byPart(m, m.idx, order.length);
  const pos = positionsOf(m);
  const attrs = attrsOf(m);
  // the layer lock: a vertex with another surface within 8 mm along its normal stays put (layers never cross)
  const exterior = [];
  order.forEach((pid, pi) => {
    if (!pid.startsWith('interior')) for (const v of parts[pi]) exterior.push(v);
  });
  const ll = g.layers === false ? { lock: new Uint8Array(m.v.length / STRIDE), count: 0 } : layerLock(m, exterior, { reach: g.layer_m ?? 0.008 });
  const all = [];
  const fine = (g.fine || []).map((f) => ({ ...f, re: new RegExp(f.part) }));
  let fineTris = 0;
  let cabinTris = null;
  order.forEach((pid, pi) => {
    const cabin = pid.startsWith('interior');
    const err = g.part_err?.[pid] ?? g.err ?? 0.001;
    // a count over the part's own (the Sultan's cabin ahead of the split, 9,278 against max_ahead 40,000, P2-568) is the part's
    const cut = (ix, e, n = 0) => MeshoptSimplifier.simplifyWithAttributes(ix, pos, 3, attrs, 10, WEIGHTS, ll.lock, Math.min(n * 3, ix.length), e, ['LockBorder'])[0];
    if (cabin && g.cabin) {
      // P2-630 (gentle.cabin): the cockpit view sees the cabin at 0.3 to 1 m, where the old free-border cut to 10,000
      // left the dashboard, the wheel, the gauges and the headliner jagged. The cabin is cut as the panels are, open
      // borders locked: ahead of split_z (pack space, the driver's eye plus a little: the dashboard, the wheel, the
      // binnacle, the front headliner and door cards) at err, behind it (the seats and the rear cabin) at rear_err; the
      // split's edge is an open border of both halves, so no crack opens there
      const cc = g.cabin;
      const ix = parts[pi];
      const ahead = [];
      const behind = [];
      // cabin fine boxes (cabin.fine [{at, size, err}], pack space, P2-638): a trim the cabin's error pulls under the
      // body panel behind it (the Bichhoo's right A-pillar: the door's painted back face came through as black ticks
      // and a light streak) is cut apart at its own error, its edge locked on both sides as the panels' fine boxes
      const cf = cc.fine || [];
      const fineGroups = cf.map(() => []);
      for (let t = 0; t < ix.length; t += 3) {
        const c3 = [0, 1, 2].map((a) => (m.v[ix[t] * STRIDE + a] + m.v[ix[t + 1] * STRIDE + a] + m.v[ix[t + 2] * STRIDE + a]) / 3);
        const k = cf.findIndex((f) => [0, 1, 2].every((a) => Math.abs(c3[a] - f.at[a]) <= f.size[a] / 2));
        if (k >= 0) fineGroups[k].push(ix[t], ix[t + 1], ix[t + 2]);
        else (c3[2] < cc.split_z ? ahead : behind).push(ix[t], ix[t + 1], ix[t + 2]);
      }
      let cabinFine = 0;
      fineGroups.forEach((gr, k) => {
        if (!gr.length) return;
        const out = cut(Uint32Array.from(gr), cf[k].err ?? 0.0002);
        cabinFine += out.length / 3;
        for (const v of out) {
          all.push(v);
          ll.lock[v] = 1;
        }
        // the box's edge stays put in the halves' cuts too
        for (const v of gr) ll.lock[v] = 1;
      });
      // each half stops at its error or at its count (max_ahead, max_behind), whichever it meets first; the file's open
      // borders can hold a half far over its count (the Bichhoo's dashboard 79,000), so a half still over it is cut
      // again with its borders free but the split's edge and the layer locks held, never past max_err (about 1 cm at
      // 0.002: the old count-only cut had no error cap and drew the spikes)
      const shared = new Set(ahead);
      const lock2 = Uint8Array.from(ll.lock);
      for (const v of behind) if (shared.has(v)) lock2[v] = 1;
      // a cabin of many small loose pieces (the Tribe's) stalls over its count even then: the last step is the count
      // cut of the old path (simplifyPart), on what the bounded pass left, so the pack stays within its cap
      const fit = (ix, n, e) => {
        if (!n || ix.length / 3 <= n) return ix;
        const out = MeshoptSimplifier.simplifyWithAttributes(ix, pos, 3, attrs, 10, WEIGHTS, lock2, n * 3, e)[0];
        return out.length / 3 <= n * 1.1 ? out : simplifyPart(m, out, n).idx;
      };
      // the seats and the rear cabin, behind the driver and seen past the head rests only, may go coarser (rear_max_err)
      const a = ahead.length ? fit(cut(Uint32Array.from(ahead), cc.err ?? 0.0003, cc.max_ahead ?? 0), cc.max_ahead ?? 0, cc.max_err ?? 0.002) : [];
      const b = behind.length ? fit(cut(Uint32Array.from(behind), cc.rear_err ?? 0.001, cc.max_behind ?? 0), cc.max_behind ?? 0, cc.rear_max_err ?? cc.max_err ?? 0.002) : [];
      for (const v of a) all.push(v);
      for (const v of b) all.push(v);
      cabinTris = { file: ix.length / 3, ahead: [ahead.length / 3, a.length / 3], behind: [behind.length / 3, b.length / 3], ...(cf.length ? { fine: cabinFine } : {}) };
      return;
    }
    if (cabin) {
      for (const v of simplifyPart(m, parts[pi], g.interior ?? 25000).idx) all.push(v);
      return;
    }
    // fine boxes (gentle.fine, P2-460): a small shape the part's error erases (a door handle's recess, 1 cm deep, cut
    // at 5 mm to a pinched tent of long triangles) is cut apart at its own error; the box's edge is an open border of
    // both halves, so it stays exact on both sides (no crack), and the second cut leaves the box's vertices alone
    const mine = fine.filter((f) => f.re.test(pid));
    if (!mine.length) {
      for (const v of cut(parts[pi], err)) all.push(v);
      return;
    }
    const groups = mine.map(() => []);
    const rest = [];
    const ix = parts[pi];
    for (let t = 0; t < ix.length; t += 3) {
      const c = [0, 1, 2].map((a) => (m.v[ix[t] * STRIDE + a] + m.v[ix[t + 1] * STRIDE + a] + m.v[ix[t + 2] * STRIDE + a]) / 3);
      const k = mine.findIndex((f) => [0, 1, 2].every((a) => Math.abs(c[a] - f.at[a]) <= f.size[a] / 2));
      (k >= 0 ? groups[k] : rest).push(ix[t], ix[t + 1], ix[t + 2]);
    }
    for (const v of cut(Uint32Array.from(rest), err)) all.push(v);
    groups.forEach((gr, k) => {
      if (!gr.length) return;
      const out = cut(Uint32Array.from(gr), mine[k].err);
      fineTris += out.length / 3;
      for (const v of out) {
        all.push(v);
        ll.lock[v] = 1;
      }
    });
  });
  const out = compactLocked(m, Uint32Array.from(all), ll.lock);
  out.layerLocked = ll.count;
  out.fineTris = fineTris;
  out.cabinTris = cabinTris;
  return out;
}

/**
 * The normals of the file's own surface (P2-460, map `gentle.normals: "surface"`): every vertex takes the area weighted
 * mean of the file's faces round its point (welded at 0.1 mm within its part) that face within `deg` of its own normal,
 * so the file's hard edges stay hard. Why: the file's authored normals are uneven on some panels (the fuel flap reads
 * wrinkled and the quarter round it creased in a smooth shade of the full file, though its faces are flat and smooth);
 * the dense surface (1.3 M triangles) is the panel's true shape, and the gentle cut keeps its vertices. In place;
 * answers the vertices changed.
 */
export function surfaceNormals(m, deg = 50) {
  const n = m.v.length / STRIDE;
  const id = new Map();
  const kid = new Int32Array(n);
  for (let j = 0; j < n; j++) {
    const o = j * STRIDE;
    const k = `${Math.round(m.v[o] * 1e4)},${Math.round(m.v[o + 1] * 1e4)},${Math.round(m.v[o + 2] * 1e4)},${m.v[o + 13]}`;
    if (!id.has(k)) id.set(k, id.size);
    kid[j] = id.get(k);
  }
  const T = m.idx.length / 3;
  const fn = new Float64Array(T * 3);
  const count = new Int32Array(id.size + 1);
  for (let t = 0; t < T; t++) {
    const a = m.idx[t * 3] * STRIDE, b = m.idx[t * 3 + 1] * STRIDE, c = m.idx[t * 3 + 2] * STRIDE;
    const u = [m.v[b] - m.v[a], m.v[b + 1] - m.v[a + 1], m.v[b + 2] - m.v[a + 2]];
    const w = [m.v[c] - m.v[a], m.v[c + 1] - m.v[a + 1], m.v[c + 2] - m.v[a + 2]];
    fn[t * 3] = u[1] * w[2] - u[2] * w[1];
    fn[t * 3 + 1] = u[2] * w[0] - u[0] * w[2];
    fn[t * 3 + 2] = u[0] * w[1] - u[1] * w[0];
    for (let k = 0; k < 3; k++) count[kid[m.idx[t * 3 + k]] + 1]++;
  }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
  const list = new Int32Array(count[count.length - 1]);
  const fill = count.slice(0, -1);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) list[fill[kid[m.idx[t * 3 + k]]]++] = t;
  const cos = Math.cos((deg * Math.PI) / 180);
  let changed = 0;
  for (let j = 0; j < n; j++) {
    const o = j * STRIDE;
    const n0 = [m.v[o + 3], m.v[o + 4], m.v[o + 5]];
    const s = [0, 0, 0];
    for (let q = count[kid[j]]; q < count[kid[j] + 1]; q++) {
      const t = list[q];
      const f = [fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]];
      const l = Math.hypot(...f) || 1;
      if ((f[0] * n0[0] + f[1] * n0[1] + f[2] * n0[2]) / l < cos) continue;
      s[0] += f[0];
      s[1] += f[1];
      s[2] += f[2];
    }
    const l = Math.hypot(...s);
    if (l < 1e-15) continue;
    m.v[o + 3] = s[0] / l;
    m.v[o + 4] = s[1] / l;
    m.v[o + 5] = s[2] / l;
    changed++;
  }
  return changed;
}

/** compact() that carries a per vertex lock (m.lock or `lock`) to the new vertex order. */
export function compactLocked(m, idx, lock = m.lock) {
  const out = compact(m, idx);
  if (!lock) return out;
  const nl = new Uint8Array(out.v.length / STRIDE);
  for (let i = 0; i < idx.length; i++) if (idx[i] < lock.length && lock[idx[i]]) nl[out.idx[i]] = 1;
  out.lock = nl;
  return out;
}

/** The gentle second cut: `total` shared over the parts by their size, borders locked, the error at most g.max_err. */
export function gentleShare(m, order, parts, total, g) {
  // the cabin is never cut here: its triangles come off the total first (P2-630), so the panels share the rest; or
  // g.shell names the panels' total (P2-630 round 2: the Bichhoo's and the Tribe's panels as before the cabin cut, as
  // the old share gave them, total times panels over panels plus the old 9,000 cabin: the traffic levels are cut from
  // these panels, and level 1's shell keeps its joints)
  const cabinOf = order.reduce((s, p, pi) => s + (p.startsWith('interior') ? parts[pi].length / 3 : 0), 0);
  const ids = order.filter((p, pi) => parts[pi].length && !p.startsWith('interior'));
  const avail = Object.fromEntries(order.map((p, pi) => [p, parts[pi].length / 3]));
  const tgt = share(ids, avail, avail, g.shell ?? Math.max(0, total - cabinOf));
  const pos = positionsOf(m);
  const attrs = attrsOf(m);
  return parts.map((idx, pi) => {
    const pid = order[pi];
    if (!idx.length || pid.startsWith('interior') || tgt[pid] >= avail[pid]) return idx;
    // a part with its own first cut error (gentle.part_err, P2-455) is cut no further than that
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 10, WEIGHTS, m.lock || null, tgt[pid] * 3, g.part_err?.[pid] ?? g.max_err ?? 0.003, ['LockBorder']);
    return out;
  });
}

/** Step 9: the needs block (body_needs.gd) measured from the parts; numbers the map gives win. */
function measureNeeds(map, order, levels, wheels, toPack, vis, rawLow) {
  const W = Object.fromEntries(Object.entries(wheels).map(([k, w]) => [k, { ...w, centre: toPack(w.centre) }]));
  const wb = ((W.lr.centre[2] + W.rr.centre[2]) - (W.lf.centre[2] + W.rf.centre[2])) / 2;
  const tf = W.rf.centre[0] - W.lf.centre[0];
  const tr = W.rr.centre[0] - W.lr.centre[0];
  const body = [];
  const sides = [];
  order.forEach((pid, pi) => {
    const l0 = levels[pi][0];
    if (!l0 || pid.startsWith('interior')) return;
    for (const p of l0.verts) {
      body.push(p);
      if (!pid.startsWith('mirror')) sides.push(p);
    }
  });
  const [lo, hi] = boxOf(body);
  const [slo, shi] = boxOf(sides);
  // the lowest point of the file's body between the axles, inboard of the wheels (before the hidden part strip, which
  // takes the underside away): the ground clearance the chassis fit checks
  let clear = Infinity;
  for (const p of rawLow) if (p[2] > 0.5 && p[2] < wb - 0.5 && Math.abs(p[0]) < tf / 2 - 0.15) clear = Math.min(clear, p[1]);
  if (!Number.isFinite(clear)) for (const p of body) if (p[2] > 0.5 && p[2] < wb - 0.5) clear = Math.min(clear, p[1]);
  const archPts = body.filter((p) => p[1] > 0.2);
  const arches = Object.fromEntries(Object.entries(W).map(([k, w]) => [k, archOf(archPts, w)]));
  const archR = Math.min(...Object.values(arches).map((a) => a.r));
  // the circle fits differ by a few cm from arch to arch (liners and lips are not round): the median lift
  const ups = Object.values(arches).map((a) => a.up).sort((a, b) => a - b);
  const archUp = (ups[1] + ups[2]) / 2;
  const tyreR = Object.values(W).reduce((s, w) => s + w.r, 0) / 4;
  // the frontal area: the front view drawn at 100 px a metre
  const tris = [];
  for (let i = 0; i + 2 < body.length; i += 3) tris.push({ a: body[i], b: body[i + 1], c: body[i + 2], col: [1, 1, 1] });
  const fa = frontArea(order, levels);
  const width = shi[0] - slo[0];
  const own = map.needs || {};
  const r3 = (x) => +x.toFixed(3);
  const needs = {
    wheelbase_m: r3(wb), track_front_m: r3(tf), track_rear_m: r3(tr), sill_clearance_m: r3(clear),
    mass_kg: own.mass_kg ?? 950, mass_centre: own.mass_centre ?? { height_m: 0.95, behind_front_axle_m: r3(wb * 0.5) },
    box_m: [r3(width), r3(hi[1] - clear), r3(hi[2] - lo[2])], drag_area_m2: r3(own.cd ? own.cd * fa : 0.45 * fa),
    arch_radius_m: r3(archR), arch_centre_up_m: r3(Math.max(0.001, archUp)), tyre_radius_m: r3(own.tyre_radius_m ?? tyreR),
    tyre_width_m: r3(own.tyre_width_m ?? (vis ? (vis.r.width + vis.l.width) / 2 : Math.min(...Object.values(W).map((w) => w.width)))),
    front_overhang_m: r3(-lo[2]), rear_overhang_m: r3(hi[2] - wb),
  };
  if (own.engine) needs.engine = own.engine;
  if (map.mounts.exhaust) needs.exhaust_exit_m = [r3(map.mounts.exhaust[0]), r3(map.mounts.exhaust[1]), r3(map.mounts.exhaust_out ?? 0.02)];
  const report = {
    lengthM: r3(hi[2] - lo[2]), widthM: r3(width), widthMirrorsM: r3(hi[0] - lo[0]), heightM: r3(hi[1]), frontOverhangM: r3(-lo[2]),
    rearOverhangM: r3(hi[2] - wb), frontalAreaM2: r3(fa), arches: Object.fromEntries(Object.entries(arches).map(([k, a]) => [k, { r: r3(a.r), up: r3(a.up), along: r3(a.along ?? 0), points: a.points }])),
    wheels: Object.fromEntries(Object.entries(W).map(([k, w]) => [k, { centre: w.centre.map(r3), r: r3(w.r), width: r3(w.width) }])),
  };
  void tris;
  return { needs, report, arches, W, lo, hi };
}

function frontArea(order, levels) {
  const tris = [];
  order.forEach((pid, pi) => {
    const l0 = levels[pi][0];
    if (!l0 || pid.startsWith('interior')) return;
    for (let t = 0; t < l0.idx.length; t += 3) tris.push({ a: l0.verts[l0.idx[t]], b: l0.verts[l0.idx[t + 1]], c: l0.verts[l0.idx[t + 2]], col: [1, 1, 1] });
  });
  return render(tris, 'front', 100).area;
}

/** The mounts every body gives (body_pack.gd REQUIRED_MOUNTS), pack space; the map's own win. */
function mountsOf(map, order, levels, nd, wheels, toPack, flat) {
  const { needs, arches, W, lo, hi } = nd;
  const wb = needs.wheelbase_m;
  const box = (pid) => {
    const i = order.indexOf(pid);
    return i >= 0 && levels[i][0] ? boxOf(levels[i][0].verts) : null;
  };
  const mid = (b) => [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2];
  const P = (v) => toPack(v);
  const m = {};
  // an arch is where the file's own wheel sat (the body was drawn round it), lifted by the needs' arch_centre_up_m
  for (const [k, n] of [['lf', 'arch_fl'], ['rf', 'arch_fr'], ['lr', 'arch_rl'], ['rr', 'arch_rr']]) {
    const c = W[k].centre;
    m[n] = { pos: [c[0], c[1] + needs.arch_centre_up_m, c[2]], fit: arches[k].centre };
  }
  const own = map.mounts || {};
  const at = (k, def) => (Array.isArray(own[k]) ? P(own[k]) : def);
  m.frame_f = { pos: at('frame_f', [0, 0.4, 0.25]) };
  m.frame_r = { pos: at('frame_r', [0, 0.4, wb - 0.3]) };
  const F = [0, 0, -1];
  const Bk = [0, 0, 1];
  for (const s of ['seat_driver', 'seat_front', 'seat_rear_l', 'seat_rear_c', 'seat_rear_r']) m[s] = { pos: at(s, [0, 0.6, wb * 0.4]), dir: F };
  // the steering wheel: the centre of the file's wheel nodes (map `steering`), else in front of the driver's seat
  let sw = null;
  // P2-638: the map's own wheel centre (mounts.steering_wheel, file metres) when the `steering` nodes are not the wheel
  if (Array.isArray(own.steering_wheel)) sw = P(own.steering_wheel);
  else if (map.steering) {
    const re = new RegExp(map.steering, 'i');
    const pts = [];
    for (const p of flat.parts) if (re.test(p.label)) for (let i = 0; i < p.pos.length; i += 3) pts.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]);
    if (pts.length) sw = P(mid(boxOf(pts)));
  }
  if (!sw) sw = [m.seat_driver.pos[0], m.seat_driver.pos[1] + 0.5, m.seat_driver.pos[2] - 0.45];
  m.steering_wheel = { pos: sw, dir: Bk };
  m.eye_driver = { pos: [sw[0], sw[1] + 0.22, sw[2] + 0.5], dir: F };
  const lamp = (pid, front) => {
    const lit = map.lamp_mask ? emitterOf(levels[order.indexOf(pid)]?.[0], front ? 1 : 3, front) : null;
    if (lit) return lit;
    const b = box(pid);
    if (!b) return null;
    const c = mid(b);
    return [c[0], c[1], front ? b[0][2] : b[1][2]];
  };
  m.lamp_head_l = { pos: lamp('lamp_head_l', true) || [-0.6, 0.9, lo[2]], dir: F, colour: [1.0, 0.95, 0.85] };
  m.lamp_head_r = { pos: lamp('lamp_head_r', true) || [0.6, 0.9, lo[2]], dir: F, colour: [1.0, 0.95, 0.85] };
  m.lamp_tail_l = { pos: lamp('lamp_tail_l', false) || [-0.7, 1.0, hi[2]], dir: Bk, colour: [1.0, 0.08, 0.04] };
  m.lamp_tail_r = { pos: lamp('lamp_tail_r', false) || [0.7, 1.0, hi[2]], dir: Bk, colour: [1.0, 0.08, 0.04] };
  m.plate_f = { pos: at('plate_f', [0, 0.5, lo[2] - 0.01]), dir: F };
  m.plate_r = { pos: at('plate_r', [0, 0.9, hi[2] + 0.01]), dir: Bk };
  m.exhaust = { pos: at('exhaust', [0.45, 0.3, hi[2]]), dir: Bk };
  m.fuel_filler = { pos: at('fuel_filler', [-needs.box_m[0] / 2, 1.0, wb + 0.4]), dir: [-1, 0, 0] };
  m.tow_f = { pos: [0, 0.35, lo[2] - 0.01] };
  m.tow_r = { pos: [0, 0.38, hi[2] + 0.01] };
  m.roof_rack = { pos: [0, hi[1] + 0.05, wb * 0.5 + 0.25] };
  m.bull_bar = { pos: [0, 0.6, lo[2] - 0.04] };
  m.camera = { pos: [0, hi[1] - 0.4, wb * 0.5], dir: F };
  const belt = map.belt_y || 1.0;
  for (const d of ['door_fl', 'door_fr', 'door_rl', 'door_rr']) {
    const b = box(d);
    if (!b) continue;
    const left = d.endsWith('l');
    m[`handle_${d}`] = { pos: [left ? b[0][0] : b[1][0], belt - 0.08, b[1][2] - 0.16], dir: left ? [-1, 0, 0] : [1, 0, 0] };
  }
  // camera hints for the car bay's close views: 1 m off the left doors' shut line, 1.4 m off the front left arch
  const dl = box('door_rl');
  if (dl) {
    const shut = [dl[0][0], 0.95, dl[0][2]];
    m.view_bay_gap_door = { pos: [shut[0] - 0.97, shut[1] + 0.22, shut[2] + 0.12], at: shut, fov: 40 };
  }
  const af = m.arch_fl.pos;
  m.view_bay_wheel_fl = { pos: [af[0] - 1.35, af[1] + 0.25, af[2] + 0.55], at: [af[0] - 0.1, af[1] + 0.03, af[2]], fov: 50 };
  return m;
}
