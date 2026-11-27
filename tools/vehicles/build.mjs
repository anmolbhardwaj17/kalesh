#!/usr/bin/env node
// Vehicle build (P2-054): the owner's raw vehicle models (assets_inbox/vehicles_raw, CC-BY, 8k to 2M triangles, up to
// 78 materials) into game-ready .glb files, one model at a time (the machine load rule).
//   node tools/vehicles/build.mjs [ids]            build into assets_inbox/vehicles_built/<card>.glb (gitignored)
//   node tools/vehicles/build.mjs --credits         also write the CC-BY lines of the kept models to game/data/credits.json
//   --no-build                                      skip the build (ingest or credits from the last build)
//   node tools/vehicles/build.mjs --ingest [ids]   then hand each kept build to harness/bin/ingest.mjs under its card
//                                                  id (public/assets/models/<card>.glb and the manifest)
// Steps per model (tools/vehicles/models.json has the per model settings):
//  1. Flatten every triangle into metres: the rot that stands it up front to -Z, scaled to its real length, centred,
//     wheels on y 0. Parts named like badges, logos, emblems, lettering, shadow planes and engines are dropped; a small
//     part named after a real brand is dropped too, and so are small loose chrome or trim pieces on the front and back
//     faces near the middle (badges and lettering made as geometry); a plate-sized card at either end is blanked.
//  2. Every material becomes one class (paint, trim, dark, metal, interior, head, tail and amber lamps, plate, glass,
//     tyre). A texture whose UVs stay inside 0..1 goes into one atlas (1K, 2K for the player and big models); the
//     others are baked into the vertex colour. So the game draws a vehicle with two materials (body, glass).
//  3. Weld, a first simplify for very heavy models, then the hidden part strip: rays from 40 directions (none from
//     well under the car) against the opaque triangles (glass does not block); a triangle no ray escapes from is
//     dropped (engine bay, underside, inner tyre faces, fine interior behind panels). The same rays give each vertex
//     an ambient occlusion value (depth in the stylised shading).
//  4. Wheels found as ground-touching round parts (or the tyre class), split out with a pivot at the axle centre.
//  5. LODs over one vertex buffer (meshoptimizer with normal, colour, uv and class weights): LOD0 (player 25k,
//     traffic 12k), LOD1 3k (the parked mesh), LOD2 900, a far proxy of about 250 (permissive with a raised error
//     cap, sloppy only as the last step; P2-096).
//  6. Written as nodes (COLOR_0 holds sRGB encoded colour: Godot keeps vertex colour in 8 bits, where linear darks band) body (LOD0 without wheels), lod0..lod2, far, wheel_<i>, all sharing one vertex buffer; the
//     scene extras carry the parody name, kind, wheels, paint reference, stats and the CC-BY credit.
// Prints a table row per model and writes tools/vehicles/stats.json.
//
// Body mode (P2-335, harness/design/VEHICLE_PLATFORM.md section 6 "Source B"): a model file into a platform body pack.
//   node tools/vehicles/build.mjs --body <id>          the parts map tools/vehicles/bodies/<id>.parts.json -> the pack
//                                                     public/assets/vehicles/packs/<body>.glb, the body file's needs and
//                                                     pack name, the credit line body_<id> in game/data/credits.json;
//                                                     prints the report and the pack's sha256
//   node tools/vehicles/build.mjs --body <id> --view   only the parts preview (each part its colour, 0.1 m grid) in
//                                                     harness/reports/cars/import/<id>_parts_{side,top,front,rear}.png
//   node tools/vehicles/build.mjs --help              this usage; a flag it does not know prints it and exits 1
// The steps are in tools/vehicles/body/intake.mjs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BUILT_DIR, MODELS, RAW_DIR } from './models.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const STATS = path.join(ROOT, 'tools/vehicles/stats.json');

export const CLASS = { paint: 0, trim: 1, dark: 2, metal: 3, interior: 4, head: 5, tail: 6, amber: 7, plate: 8, glass: 9, tyre: 10 };
export const BUDGET = { player: [25000, 3000, 900, 250], traffic: [12000, 3000, 900, 250] };
const PRE_MAX = 220000;
const BRANDS = /maruti|suzuki|toyota|honda|ford|mahindra|renault|tata|ola\b|enfield|bajaj|hyundai|ashok|leyland|force|hindustan|logo|badge|emblem|letter|insignia|nameplate|brand/i;
const DROP = /shadow|ground|floor|backdrop|engine|motor_block|exhaust_inner|underbody_detail/i;

/** The class of a material from its name, colour and alpha, before position rules (lamps get head/tail later). */
export function classify(name, color, alphaMode, metallic, overrides = {}) {
  for (const [re, cls] of Object.entries(overrides)) if (new RegExp(re, 'i').test(name)) return cls;
  const n = name.toLowerCase();
  if (/glass|window|windshield|windscreen|wind_shield|screen|glas\b|visor/.test(n)) return 'glass';
  if (alphaMode === 'BLEND' && color[3] < 0.6) return 'glass';
  if (/plate|licen|number/.test(n)) return 'plate';
  if (/light|lamp|head_?l|tail|indicator|blinker|reflector|\bled\b|drl|turn_?sig/.test(n)) return 'lamp';
  if (/tyre|tire|rubber|tread/.test(n)) return 'tyre';
  if (/(^|[^a-z])(rims?|hubs?)([^a-z]|$)|alloy|chrome|metal|steel|silver|exhaust|spoke/.test(n)) return 'metal';
  if (/seat|dash|interior|steer|carpet|roof_?liner|inner|door_?in|cabin|gear|pedal|console|fabric|leather/.test(n)) return 'interior';
  if (/primary|paint|body|carpaint|car_paint|bodywork|panel/.test(n)) return 'paint';
  if (metallic > 0.6) return 'metal';
  const lum = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  if (lum < 0.03) return 'dark';
  return 'trim';
}

const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lin2srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function eulerMatrix(rot) {
  const e = new THREE.Euler(...rot.map((d) => (d * Math.PI) / 180), 'XYZ');
  return new THREE.Matrix4().makeRotationFromEuler(e);
}

async function decode(tex, maxPx) {
  const img = tex.getImage();
  const s = sharp(Buffer.from(img)).ensureAlpha();
  const meta = await s.metadata();
  const f = Math.min(1, maxPx / Math.max(meta.width, meta.height));
  const w = Math.max(1, Math.round(meta.width * f));
  const h = Math.max(1, Math.round(meta.height * f));
  const data = await sharp(Buffer.from(img)).ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  return { w, h, data, srcW: meta.width, srcH: meta.height };
}

function sample(t, u, v) {
  const x = Math.min(t.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * t.w)));
  const y = Math.min(t.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * t.h)));
  const o = (y * t.w + x) * 4;
  return [t.data[o] / 255, t.data[o + 1] / 255, t.data[o + 2] / 255, t.data[o + 3] / 255];
}

function uvTransform(info) {
  const tt = info && info.getExtension('KHR_texture_transform');
  if (!tt) return null;
  const [ox, oy] = tt.getOffset();
  const [sx, sy] = tt.getScale();
  const r = tt.getRotation();
  const c = Math.cos(r);
  const s = Math.sin(r);
  return (u, v) => [c * sx * u + s * sy * v + ox, -s * sx * u + c * sy * v + oy];
}

/** Step 1 and 2: every triangle of the scene in metres with its class, colour and uv. */
async function flatten(doc, cfg) {
  const root = doc.getRoot();
  const drop = cfg.drop ? new RegExp(cfg.drop, 'i') : null;
  const keep = cfg.keep ? new RegExp(cfg.keep, 'i') : null;
  const R = eulerMatrix(cfg.rot || [0, 0, 0]);
  const parts = [];
  let rawTris = 0;
  const texCache = new Map();
  let rawTexBytes = 0;
  for (const t of root.listTextures()) {
    const sz = t.getSize();
    if (sz) rawTexBytes += sz[0] * sz[1] * 4 * 1.33;
  }
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    M.premultiply(R);
    const N = new THREE.Matrix3().getNormalMatrix(M);
    const flip = M.determinant() < 0;
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pa = prim.getAttribute('POSITION');
      if (!pa) continue;
      const idxA = prim.getIndices();
      const nTri = idxA ? idxA.getCount() / 3 : pa.getCount() / 3;
      rawTris += nTri;
      const mat = prim.getMaterial();
      const mname = mat ? mat.getName() : '';
      const label = `${node.getName()}|${mesh.getName()}|${mname}`;
      if (keep && !keep.test(label)) continue;
      if (DROP.test(label) || (drop && drop.test(label))) continue;
      const color = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
      let cls = classify(`${mname} ${node.getName()} ${mesh.getName()}`, color, mat ? mat.getAlphaMode() : 'OPAQUE', mat ? mat.getMetallicFactor() : 0, cfg.classes || {});
      const info = mat ? mat.getBaseColorTextureInfo() : null;
      const tex = mat ? mat.getBaseColorTexture() : null;
      // paint only by the material's own name (a node called "bodyshell" holds grilles and trims too)
      if (cls === 'paint' && !/primary|paint|body|carpaint|car_paint|bodywork|panel/i.test(mname) && !(cfg.classes && Object.keys(cfg.classes).some((re) => new RegExp(re, 'i').test(mname))))
        cls = classify(mname, color, mat ? mat.getAlphaMode() : 'OPAQUE', mat ? mat.getMetallicFactor() : 0, {});
      if (cls === 'paint' && !/primary|paint|body|carpaint|car_paint|bodywork|panel/i.test(mname) && !(cfg.classes && Object.keys(cfg.classes).some((re) => new RegExp(re, 'i').test(mname)))) cls = 'trim';
      // a textured material is metal only by its name: exporters often leave metallic at 1 on painted textures
      if (cls === 'metal' && tex && !/(^|[^a-z])(rims?|hubs?)([^a-z]|$)|alloy|chrome|metal|steel|silver|exhaust|spoke/i.test(`${mname} ${node.getName()}`) && !(cfg.classes && Object.keys(cfg.classes).some((re) => new RegExp(re, 'i').test(mname)))) cls = 'trim';
      const uvA = prim.getAttribute(`TEXCOORD_${info ? info.getTexCoord() : 0}`);
      const xf = uvTransform(info);
      const na = prim.getAttribute('NORMAL');
      const vc = prim.getAttribute('COLOR_0');
      const nv = pa.getCount();
      const pos = new Float32Array(nv * 3);
      const nrm = new Float32Array(nv * 3);
      const uv = new Float32Array(nv * 2);
      const col = new Float32Array(nv * 4);
      const v = new THREE.Vector3();
      const e = [0, 0, 0, 0];
      for (let i = 0; i < nv; i++) {
        pa.getElement(i, e);
        v.set(e[0], e[1], e[2]).applyMatrix4(M);
        pos.set([v.x, v.y, v.z], i * 3);
        if (na) {
          na.getElement(i, e);
          v.set(e[0], e[1], e[2]).applyMatrix3(N).normalize();
          nrm.set([v.x, v.y, v.z], i * 3);
        }
        if (uvA) {
          uvA.getElement(i, e);
          const [u, w] = xf ? xf(e[0], e[1]) : [e[0], e[1]];
          uv[i * 2] = u;
          uv[i * 2 + 1] = w;
        }
        const c = [color[0], color[1], color[2], color[3]];
        if (vc) {
          vc.getElement(i, e);
          c[0] *= e[0];
          c[1] *= e[1];
          c[2] *= e[2];
        }
        col.set(c, i * 4);
      }
      let idx;
      if (idxA) idx = Uint32Array.from(idxA.getArray());
      else idx = Uint32Array.from({ length: nv }, (_, i) => i);
      if (flip) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      if (!na) computeNormals(pos, idx, nrm);
      let small = false;
      parts.push({ label, mname, cls, tex, pos, nrm, uv, col, idx, hasUv: !!uvA, small, double: mat ? mat.getDoubleSided() : false, alpha: mat ? mat.getAlphaMode() : 'OPAQUE' });
    }
  }
  // fit: real length along Z, centred on x and z, standing on y 0
  const box = new THREE.Box3();
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) box.expandByPoint(new THREE.Vector3(p.pos[i], p.pos[i + 1], p.pos[i + 2]));
  const size = box.getSize(new THREE.Vector3());
  const f = cfg.length / size.z;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  for (const p of parts) {
    for (let i = 0; i < p.pos.length; i += 3) {
      p.pos[i] = (p.pos[i] - cx) * f;
      p.pos[i + 1] = (p.pos[i + 1] - box.min.y) * f;
      p.pos[i + 2] = (p.pos[i + 2] - cz) * f;
    }
    // a small part named after a real brand is a badge
    const pb = new THREE.Box3();
    for (let i = 0; i < p.pos.length; i += 3) pb.expandByPoint(new THREE.Vector3(p.pos[i], p.pos[i + 1], p.pos[i + 2]));
    const ps = pb.getSize(new THREE.Vector3());
    p.small = Math.max(ps.x, ps.y, ps.z) < 0.45;
    p.box = pb;
    // badges that are part of a bigger piece: the triangles inside a box from models.json `erase` go
    for (const e of cfg.erase || []) {
      if (e.parts && !new RegExp(e.parts, 'i').test(p.label)) continue;
      // `pieces` (P2-344 round 2): only whole connected pieces of the mesh whose box centre is inside and whose longest
      // side is at most `max_m` go (the badge's own mesh); the panel or trim under it stays as the file has it
      if (e.pieces) {
        p.idx = erasePieces(p, e);
        continue;
      }
      const keep = [];
      for (let i = 0; i < p.idx.length; i += 3) {
        let inside = true;
        for (let a = 0; a < 3 && inside; a++) {
          const c = (p.pos[p.idx[i] * 3 + a] + p.pos[p.idx[i + 1] * 3 + a] + p.pos[p.idx[i + 2] * 3 + a]) / 3;
          inside = Math.abs(c - e.at[a]) <= e.size[a] / 2;
        }
        if (!inside) keep.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
      }
      p.idx = Uint32Array.from(keep);
    }
    // a number plate by its shape: a thin plate-sized card at either end (its text and format are real: blanked)
    const pc = pb.getCenter(new THREE.Vector3());
    if (!cfg.noPlateGuess && p.cls !== 'glass' && ps.x > 0.15 && ps.x < 0.62 && ps.y > 0.07 && ps.y < 0.24 && ps.z < 0.08 && Math.abs(pc.z) > cfg.length * 0.4 && Math.abs(pc.x) < 0.2) p.cls = 'plate';
  }
  const kept = parts.filter((p) => !(p.small && BRANDS.test(p.label)) && !/logo|badge|emblem|letter|insignia|nameplate/i.test(p.label));
  const dims = [size.x * f, size.y * f, size.z * f];
  if (dims[0] > dims[2]) console.log(`  warning: ${cfg.id} is wider (${dims[0].toFixed(2)}) than long (${dims[2].toFixed(2)}): check rot`);
  return { parts: kept, dropped: parts.length - kept.length, rawTris, dims, rawTexBytes, texCache };
}

/** The triangles of a flattened part less its connected pieces (vertices welded at 0.1 mm) whose box centre is inside
 * the erase box {at, size} and whose longest side is at most max_m (default 0.17 m). */
export function erasePieces(p, e) {
  const n = p.pos.length / 3;
  const par = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (par[i] !== i) {
      par[i] = par[par[i]];
      i = par[i];
    }
    return i;
  };
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
    if (seen.has(k)) par[find(i)] = find(seen.get(k));
    else seen.set(k, i);
  }
  for (let t = 0; t < p.idx.length; t += 3) {
    const a = find(p.idx[t]);
    par[find(p.idx[t + 1])] = a;
    par[find(p.idx[t + 2])] = a;
  }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let a = 0; a < 3; a++) {
      b[a] = Math.min(b[a], p.pos[i * 3 + a]);
      b[a + 3] = Math.max(b[a + 3], p.pos[i * 3 + a]);
    }
  }
  const max = e.max_m ?? 0.17;
  const gone = new Set();
  for (const [r, b] of box) {
    let inside = true;
    for (let a = 0; a < 3 && inside; a++) inside = Math.abs((b[a] + b[a + 3]) / 2 - e.at[a]) <= e.size[a] / 2;
    if (inside && Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) <= max) gone.add(r);
  }
  const keep = [];
  for (let t = 0; t < p.idx.length; t += 3) if (!gone.has(find(p.idx[t]))) keep.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
  return Uint32Array.from(keep);
}

function computeNormals(pos, idx, nrm) {
  nrm.fill(0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    a.fromArray(pos, idx[i] * 3);
    b.fromArray(pos, idx[i + 1] * 3);
    c.fromArray(pos, idx[i + 2] * 3);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    for (const k of [idx[i], idx[i + 1], idx[i + 2]]) {
      nrm[k * 3] += n.x;
      nrm[k * 3 + 1] += n.y;
      nrm[k * 3 + 2] += n.z;
    }
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= l;
    nrm[i + 1] /= l;
    nrm[i + 2] /= l;
  }
}

/** Step 2: atlas cells for textures whose uvs stay in 0..1 (one cell per texture and colour factor, the factor baked
 * into the cell); every vertex also gets its colour in COLOR (linear here): the factor times the texture blurred around
 * its uv, so LOD1 and beyond (and the shader past about 20 m) draw from vertex colour alone. Textures that tile
 * (uvs outside 0..1) are baked into the vertex colour only. */
export async function colourAndAtlas(parts, cfg) {
  const texId = new Map();
  const keyOf = (p) => {
    if (!texId.has(p.tex)) texId.set(p.tex, texId.size);
    const f = [0, 1, 2].map((k) => (p.col[k] ?? 1).toFixed(3)).join(',');
    return `${texId.get(p.tex)}|${f}`;
  };
  const atlasOk = new Map();
  // parts whose texture carries a real logo or lettering: one flat colour, the texture's mean (models.json `flat`)
  const flatRe = cfg.flat ? new RegExp(cfg.flat, 'i') : null;
  for (const p of parts) p.flat = !!(flatRe && flatRe.test(p.label));
  for (const p of parts) {
    if (!p.tex || !p.hasUv || p.cls === 'glass' || p.cls === 'plate' || p.flat) continue;
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of p.uv) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    const inside = lo >= -0.02 && hi <= 1.02 && cfg.atlas !== false;
    p.cellKey = keyOf(p);
    const cur = atlasOk.get(p.cellKey) || { inside: true, area: 0, tex: p.tex, factor: [p.col[0], p.col[1], p.col[2]] };
    cur.inside = cur.inside && inside;
    // the surface the texture covers in square metres (a big painted panel can be a handful of triangles)
    for (let i = 0; i < p.idx.length; i += 3) {
      const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3];
      const ux = p.pos[b] - p.pos[a], uy = p.pos[b + 1] - p.pos[a + 1], uz = p.pos[b + 2] - p.pos[a + 2];
      const vx = p.pos[c] - p.pos[a], vy = p.pos[c + 1] - p.pos[a + 1], vz = p.pos[c + 2] - p.pos[a + 2];
      cur.area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
    atlasOk.set(p.cellKey, cur);
  }
  const cells = [...atlasOk.entries()].filter(([, v]) => v.inside).sort((a, b) => b[1].area - a[1].area).slice(0, 35);
  const decoded = new Map();
  const dec = async (t, px) => {
    const k = `${texId.get(t)}@${px}`;
    if (!decoded.has(k)) decoded.set(k, await decode(t, px));
    return decoded.get(k);
  };
  let atlas = null;
  if (cells.length) {
    const keys = new Set(cells.map(([k]) => k));
    const needWhite = parts.some((p) => !keys.has(p.cellKey) && p.cls !== 'glass');
    const n = cells.length + (needWhite ? 1 : 0); // cell 0 is white (untextured parts)
    const g = Math.ceil(Math.sqrt(n));
    let size = cfg.atlasPx || (cfg.role === 'player' || cells.length > 9 ? 2048 : 1024);
    let maxSide = 64;
    for (const [, c] of cells) maxSide = Math.max(maxSide, ...(c.tex.getSize() || [1024, 1024]));
    while (size > 512 && size / 2 >= g * maxSide) size /= 2;
    const cell = Math.floor(size / g);
    const pad = Math.max(2, Math.floor(cell / 64));
    const data = Buffer.alloc(size * size * 4, 255);
    const place = new Map();
    for (let i = 0; i < cells.length; i++) {
      const [key, c] = cells[i];
      const ci = i + (needWhite ? 1 : 0);
      const x0 = (ci % g) * cell;
      const y0 = Math.floor(ci / g) * cell;
      const inner = cell - pad * 2;
      const d = await sharp(Buffer.from(c.tex.getImage())).ensureAlpha().resize(inner, inner, { fit: 'fill' }).raw().toBuffer();
      const lut = [0, 1, 2].map((k) => Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * Math.min(1, lin2srgb(srgb2lin(v / 255) * c.factor[k])))));
      // copy with an edge bleed into the padding, the colour factor baked in
      for (let y = -pad; y < inner + pad; y++) {
        const sy = Math.min(inner - 1, Math.max(0, y));
        for (let x = -pad; x < inner + pad; x++) {
          const sx = Math.min(inner - 1, Math.max(0, x));
          const so = (sy * inner + sx) * 4;
          const dO = ((y0 + pad + y) * size + (x0 + pad + x)) * 4;
          data[dO] = lut[0][d[so]];
          data[dO + 1] = lut[1][d[so + 1]];
          data[dO + 2] = lut[2][d[so + 2]];
          data[dO + 3] = d[so + 3];
        }
      }
      place.set(key, { u0: (x0 + pad) / size, v0: (y0 + pad) / size, s: inner / size });
    }
    const white = { u: (cell * 0.5) / size, v: (cell * 0.5) / size };
    atlas = { size, data, place, white, cells: cells.length };
  }
  for (const p of parts) {
    const nv = p.pos.length / 3;
    p.auv = new Float32Array(nv * 2);
    const cell = atlas && p.cellKey ? atlas.place.get(p.cellKey) : null;
    p.textured = !!cell;
    // a see-through texture (a truck's lattice over its painted boards): cut out by its alpha, and no occluder in the
    // hidden part strip, so what shows through the holes stays
    p.cut = false;
    if (cell && p.alpha !== 'OPAQUE') {
      const lo = await dec(p.tex, 64);
      for (let i = 3; i < lo.data.length; i += 4) if (lo.data[i] < 128) { p.cut = true; break; }
      if (p.cut) atlas.cut = true;
    }
    // the colour around each vertex's uv: a blurred copy for atlas parts, a finer one for baked-only parts
    const src = p.tex && p.hasUv && p.cls !== 'glass' && p.cls !== 'plate' ? await dec(p.tex, cell ? 48 : 512) : null;
    for (let i = 0; i < nv; i++) {
      let r = p.col[i * 4];
      let g2 = p.col[i * 4 + 1];
      let b = p.col[i * 4 + 2];
      if (cell) {
        p.auv[i * 2] = cell.u0 + Math.min(1, Math.max(0, p.uv[i * 2])) * cell.s;
        p.auv[i * 2 + 1] = cell.v0 + Math.min(1, Math.max(0, p.uv[i * 2 + 1])) * cell.s;
      } else if (atlas) {
        p.auv[i * 2] = atlas.white.u;
        p.auv[i * 2 + 1] = atlas.white.v;
      }
      if (src) {
        const t = sample(src, p.uv[i * 2], p.uv[i * 2 + 1]);
        r *= srgb2lin(t[0]);
        g2 *= srgb2lin(t[1]);
        b *= srgb2lin(t[2]);
      }
      if (p.cls === 'plate') {
        const yellow = ['auto', 'bus', 'truck', 'pickup'].includes(cfg.kind);
        [r, g2, b] = yellow ? [0.82, 0.62, 0.05] : [0.86, 0.86, 0.84];
      }
      p.col[i * 4] = r;
      p.col[i * 4 + 1] = g2;
      p.col[i * 4 + 2] = b;
    }
    if (p.flat) {
      const mean = [0, 0, 0];
      for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) mean[k] += p.col[i * 4 + k] / nv;
      for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) p.col[i * 4 + k] = mean[k];
    }
  }
  return atlas;
}

/** Lamps by where they sit and their colour: red (or the back) is a tail lamp, orange an indicator, the rest head. */
export function lampClass(p) {
  let r = 0;
  let g = 0;
  let b = 0;
  const nv = p.pos.length / 3;
  for (let i = 0; i < nv; i++) {
    r += p.col[i * 4];
    g += p.col[i * 4 + 1];
    b += p.col[i * 4 + 2];
  }
  r /= nv;
  g /= nv;
  b /= nv;
  const cz = (p.box.min.z + p.box.max.z) / 2;
  if (r > 0.25 && r > g * 2.2 && r > b * 2.2) return 'tail';
  if (r > 0.3 && g > 0.08 && r > g * 1.5 && b < g * 0.6) return 'amber';
  if (/tail|rear|back|brake|stop/i.test(p.label)) return 'tail';
  return cz > 0.3 ? 'tail' : 'head';
}

// vertex layout after merging: pos 3, nrm 3, col 3 (linear), auv 2, cls 1, ao 1, wheel 1 (-1 none), double-sided 1
export const STRIDE = 15;

/** Step 3: one welded vertex buffer for all parts. */
function merge(parts) {
  const map = new Map();
  const verts = [];
  const tris = [];
  const q = (x, s) => Math.round(x * s);
  for (const p of parts) {
    if (p.cls === 'lamp') p.cls = lampClass(p);
    const code = CLASS[p.cls] + (p.textured ? 16 : 0) + (p.cut ? 32 : 0);
    const nv = p.pos.length / 3;
    const remap = new Int32Array(nv);
    for (let i = 0; i < nv; i++) {
      const k = [q(p.pos[i * 3], 1e4), q(p.pos[i * 3 + 1], 1e4), q(p.pos[i * 3 + 2], 1e4), q(p.nrm[i * 3], 100), q(p.nrm[i * 3 + 1], 100), q(p.nrm[i * 3 + 2], 100), q(p.col[i * 4], 255), q(p.col[i * 4 + 1], 255), q(p.col[i * 4 + 2], 255), q(p.auv[i * 2], 1e4), q(p.auv[i * 2 + 1], 1e4), code, p.double ? 1 : 0].join(',');
      let id = map.get(k);
      if (id === undefined) {
        id = verts.length / STRIDE;
        map.set(k, id);
        verts.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2], p.nrm[i * 3], p.nrm[i * 3 + 1], p.nrm[i * 3 + 2], p.col[i * 4], p.col[i * 4 + 1], p.col[i * 4 + 2], p.auv[i * 2], p.auv[i * 2 + 1], code, 1, -1, p.double ? 1 : 0);
      }
      remap[i] = id;
    }
    for (let i = 0; i < p.idx.length; i += 3) {
      const a = remap[p.idx[i]];
      const b = remap[p.idx[i + 1]];
      const c = remap[p.idx[i + 2]];
      if (a !== b && b !== c && a !== c) tris.push(a, b, c);
    }
  }
  return { v: Float32Array.from(verts), idx: Uint32Array.from(tris) };
}

/** Badges and lettering made as geometry: small separate pieces (under 0.25 m) of chrome, trim or dark parts on the
 * front or back face near the middle (within 0.45 m of the centre line, 0.25 m of the vehicle's end, over 0.3 m up).
 * Answers the triangles kept and how many pieces went. Lamps, plates and glass are never touched. */
function stripBadges(m, cfg) {
  if (cfg.keepBadges) return { idx: m.idx, n: 0 };
  const pos = positionsOf(m);
  const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
  const nt = m.idx.length / 3;
  const parent = Int32Array.from({ length: m.v.length / STRIDE }, (_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let t = 0; t < nt; t++) {
    const r0 = find(remap[m.idx[t * 3]]);
    for (const k of [1, 2]) {
      const r = find(remap[m.idx[t * 3 + k]]);
      if (r !== r0) parent[r] = r0;
    }
  }
  let zmin = Infinity;
  let zmax = -Infinity;
  for (let i = 2; i < pos.length; i += 3) {
    zmin = Math.min(zmin, pos[i]);
    zmax = Math.max(zmax, pos[i]);
  }
  const box = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(remap[m.idx[t * 3]]);
    let b = box.get(r);
    if (!b) box.set(r, (b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], ok: true }));
    const cls = m.v[m.idx[t * 3] * STRIDE + 11] % 16;
    if (![CLASS.metal, CLASS.trim, CLASS.dark].includes(cls)) b.ok = false;
    for (const k of [0, 1, 2]) {
      const o = m.idx[t * 3 + k] * 3;
      for (let a = 0; a < 3; a++) {
        b.lo[a] = Math.min(b.lo[a], pos[o + a]);
        b.hi[a] = Math.max(b.hi[a], pos[o + a]);
      }
    }
  }
  const drop = new Set();
  for (const [r, b] of box) {
    const size = Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]);
    const cx = (b.lo[0] + b.hi[0]) / 2;
    const atEnd = b.lo[2] < zmin + 0.25 || b.hi[2] > zmax - 0.25;
    if (b.ok && size < 0.25 && Math.abs(cx) < 0.45 && b.lo[1] > 0.3 && atEnd) drop.add(r);
  }
  const out = [];
  for (let t = 0; t < nt; t++) if (!drop.has(find(remap[m.idx[t * 3]]))) out.push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]);
  return { idx: Uint32Array.from(out), n: drop.size };
}

export function positionsOf(m) {
  const n = m.v.length / STRIDE;
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([m.v[i * STRIDE], m.v[i * STRIDE + 1], m.v[i * STRIDE + 2]], i * 3);
  return p;
}

export function attrsOf(m) {
  const n = m.v.length / STRIDE;
  const a = new Float32Array(n * 10);
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    a.set([m.v[o + 3], m.v[o + 4], m.v[o + 5], m.v[o + 6], m.v[o + 7], m.v[o + 8], m.v[o + 9], m.v[o + 10], m.v[o + 11], m.v[o + 13] + 1], i * 10);
  }
  return a;
}
// normals, colour, atlas uv, class, wheel id
export const WEIGHTS = [0.25, 0.25, 0.25, 0.6, 0.6, 0.6, 2.0, 2.0, 1.0, 1.0];
// past LOD0 the uv is not drawn: colour and class carry the look
export const WEIGHTS_FAR = [0.25, 0.25, 0.25, 1.0, 1.0, 1.0, 0, 0, 1.0, 1.0];

/** Simplify to at most `target` triangles, raising the error cap until it fits; sloppy as the last step. */
function simplify(m, idx, target, sloppy = false, permissive = false) {
  if (idx.length / 3 <= target) return idx;
  const pos = positionsOf(m);
  if (sloppy) {
    const [out] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target * 3, 1.0);
    return out;
  }
  const attrs = attrsOf(m);
  let out = idx;
  // keep uv seams first; past LOD0 (vertex colour only) or when seams block the budget, collapse across them. Small
  // parts are pruned only while the error stays under 4 percent of the size (a hubcap is about 8 percent of a car)
  const steps = permissive ? [[true, 0.01, true], [true, 0.02, true], [true, 0.04, true], [true, 0.08, false], [true, 0.15, false], [true, 0.3, false]]
    : [[false, 0.003, true], [false, 0.006, true], [false, 0.012, true], [false, 0.025, true], [false, 0.04, true], [true, 0.012, true], [true, 0.025, true], [true, 0.04, true], [true, 0.07, false], [true, 0.12, false], [true, 0.25, false]];
  for (const [perm, err, prune] of steps) {
    const flags = [...(prune ? ['Prune'] : []), ...(perm ? ['Permissive'] : [])];
    [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 10, permissive ? WEIGHTS_FAR : WEIGHTS, null, target * 3, err, flags);
    if (out.length / 3 <= target) return out;
  }
  const [s] = MeshoptSimplifier.simplifySloppy(out, pos, 3, null, target * 3, 1.0);
  return s;
}

/** Total length of the open edges (used by one triangle) of an index list: holes a far proxy shows the ground through. */
export function openEdgeLength(pos, idx) {
  // vertices are keyed by position (1 mm): a uv or normal seam splits vertices but is no hole
  const vk = (i) => `${Math.round(pos[i * 3] * 1000)},${Math.round(pos[i * 3 + 1] * 1000)},${Math.round(pos[i * 3 + 2] * 1000)}`;
  const count = new Map();
  const ends = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = idx[i + k];
      const b = idx[i + ((k + 1) % 3)];
      const ka = vk(a);
      const kb = vk(b);
      if (ka === kb) continue;
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      count.set(key, (count.get(key) || 0) + 1);
      ends.set(key, [a, b]);
    }
  }
  let len = 0;
  for (const [key, n] of count) {
    if (n !== 1) continue;
    const [a, b] = ends.get(key);
    len += Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  }
  return len;
}

/**
 * The far proxy (P2-096): a permissive collapse of LOD2 (keeps the shape, can open holes where parts were separate) and
 * the sloppy clustering (closed but shard-like; its flipped faces draw lit past 13 m in vehicle_b.gdshader); the one
 * with less open edge length wins, so the ground never shows through a far car.
 */
function farProxy(m, lod2, target) {
  const pos = positionsOf(m);
  const a = simplify(m, lod2, target, false, true);
  const b = simplify(m, lod2, target, true);
  const la = openEdgeLength(pos, a);
  const lb = openEdgeLength(pos, b);
  m.farPick = la <= lb ? `permissive (open ${la.toFixed(1)} m vs ${lb.toFixed(1)} m)` : `sloppy (open ${lb.toFixed(1)} m vs ${la.toFixed(1)} m)`;
  return la <= lb ? a : b;
}

export function compact(m, idx) {
  const used = new Int32Array(m.v.length / STRIDE).fill(-1);
  const verts = [];
  const out = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    let id = used[idx[i]];
    if (id < 0) {
      id = verts.length / STRIDE;
      used[idx[i]] = id;
      for (let k = 0; k < STRIDE; k++) verts.push(m.v[idx[i] * STRIDE + k]);
    }
    out[i] = id;
  }
  return { v: Float32Array.from(verts), idx: out };
}

/** 40 directions on the sphere, none far below the horizon (the camera never looks up from under a car). */
function directions() {
  const out = [];
  const n = 64;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = i * 2.399963;
    if (y < -0.3) continue;
    out.push(new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r));
  }
  return out;
}

/** Step 3: drop triangles no ray escapes from; ambient occlusion per vertex from the same rays. With `group` (one
 * value per triangle, the body intake P2-335: -1 for the body, g >= 0 for a part that opens) a triangle of group g is
 * tested against group g's opaque triangles alone (a door as if it were off the car: its inner card stays) and a body
 * triangle against the body's (what a shut door hides, the aperture and the shut faces, stays for the open door).
 * `eyes` (P2-630, the body intake's cockpit view): points inside the car; a triangle no outside ray reaches is kept
 * when one of them sees its face (the gauge faces, the wheel's hub and the binnacle's hood face the driver behind the
 * seats, and no ray from outside the car reaches them). `eyeTris` (one byte a triangle) limits that to the marked
 * triangles (the cabin's: the panels keep what the outside rays alone keep, so the traffic levels cut from them stay). */
export function stripHidden(m, group = null, noFlip = false, eyes = null, eyeTris = null) {
  const cls = (i) => m.v[i * STRIDE + 11];
  const nt = m.idx.length / 3;
  const positions = positionsOf(m);
  const bvhs = new Map();
  const bvhOf = (g) => {
    if (bvhs.has(g)) return bvhs.get(g);
    const opaque = [];
    for (let t = 0; t < nt; t++) {
      if (group && group[t] !== g) continue;
      if (cls(m.idx[t * 3]) !== CLASS.glass && cls(m.idx[t * 3]) < 32) opaque.push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(opaque.length ? opaque : [0, 0, 0]), 1));
    const b = new MeshBVH(geo);
    bvhs.set(g, b);
    return b;
  };
  let bvh = bvhOf(group ? -1 : 0);
  const dirs = directions();
  const ray = new THREE.Ray();
  const EPS = 0.004;
  const escapes = (p, d) => {
    ray.origin.copy(p).addScaledVector(d, EPS);
    ray.direction.copy(d);
    return !bvh.raycastFirst(ray, THREE.DoubleSide, 0, 50);
  };
  const keep = [];
  const n0 = m.v.length / STRIDE;
  const extra = [];
  const flipOf = new Map();
  const ao = [];
  const aoW = [];
  const addAo = (i, o, w) => {
    ao[i] = (ao[i] || 0) + o * w;
    aoW[i] = (aoW[i] || 0) + w;
  };
  // the flipped twin of a vertex (normal negated), for the back face of a double-sided part
  const flip = (i) => {
    let j = flipOf.get(i);
    if (j === undefined) {
      j = n0 + extra.length / STRIDE;
      const o = i * STRIDE;
      for (let k = 0; k < STRIDE; k++) extra.push(k >= 3 && k <= 5 ? -m.v[o + k] : m.v[o + k]);
      flipOf.set(i, j);
    }
    return j;
  };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const s = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  let rays = 0;
  let flipped = 0;
  const occlusion = (cen, side) => {
    let open = 0;
    let tot = 0;
    for (const d of dirs) {
      const w = d.dot(nrm) * side;
      if (w <= 0) continue;
      tot += w;
      rays++;
      if (escapes(s.copy(cen).addScaledVector(nrm, side * EPS), d)) open += w;
    }
    return tot > 0 ? open / tot : 1;
  };
  for (let t = 0; t < nt; t++) {
    const i0 = m.idx[t * 3];
    const i1 = m.idx[t * 3 + 1];
    const i2 = m.idx[t * 3 + 2];
    if (group) bvh = bvhOf(group[t]);
    a.fromArray(m.v, i0 * STRIDE);
    b.fromArray(m.v, i1 * STRIDE);
    c.fromArray(m.v, i2 * STRIDE);
    const cen = a.clone().add(b).add(c).divideScalar(3);
    nrm.copy(b).sub(a).cross(c.clone().sub(a));
    const area = nrm.length() * 0.5;
    nrm.normalize();
    const ds = m.v[i0 * STRIDE + 14] > 0.5;
    const samples = [cen, a.clone().lerp(cen, 0.3), b.clone().lerp(cen, 0.3), c.clone().lerp(cen, 0.3)];
    // which side of the face (its winding) is seen from outside: the front, the back or both
    let front = false;
    let back = false;
    for (const p of samples) {
      for (const d of dirs) {
        const dd = d.dot(nrm);
        if (dd >= 0 ? front : back) continue;
        if (dd < 0 && ds && p !== cen) continue;
        rays++;
        if (escapes(p, d)) {
          if (dd >= 0) front = true;
          else back = true;
        }
        if (front && (back || !ds)) break;
      }
      if (front && (back || !ds)) break;
    }
    // P2-630: the driver's eye sees the face (its front, or the back of a double-sided face) with nothing opaque between
    if (!front && !back && eyes && (!eyeTris || eyeTris[t])) {
      for (const e of eyes) {
        for (const p of samples) {
          const toEye = e.clone().sub(p);
          const dist = toEye.length();
          toEye.divideScalar(dist || 1);
          const dd = toEye.dot(nrm);
          if (dd < 0 && !ds) continue;
          rays++;
          ray.origin.copy(p).addScaledVector(toEye, EPS);
          ray.direction.copy(toEye);
          if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, Math.max(0, dist - EPS * 2))) {
            if (dd >= 0) front = true;
            else back = true;
            break;
          }
        }
        if (front || back) break;
      }
    }
    if (!front && !back) continue;
    if (!ds || front || !back) {
      keep.push(i0, i1, i2);
      const o = occlusion(cen, 1);
      for (const i of [i0, i1, i2]) addAo(i, o, area);
    }
    // noFlip (the body intake): a double-sided triangle is kept once, never with a flipped twin on the same spot (the
    // twin and the face fight once the levels move them apart: dark shards on a panel); its back draws dark
    if (noFlip && ds && back && !front) {
      keep.push(i0, i1, i2);
      continue;
    }
    if (ds && back && !noFlip) {
      const f0 = flip(i0);
      const f1 = flip(i1);
      const f2 = flip(i2);
      keep.push(f0, f2, f1);
      flipped++;
      const o = occlusion(cen, -1);
      for (const i of [f0, f1, f2]) addAo(i, o, area);
    }
  }
  if (extra.length) {
    const v = new Float32Array(m.v.length + extra.length);
    v.set(m.v);
    v.set(extra, m.v.length);
    m.v = v;
  }
  for (let i = 0; i < m.v.length / STRIDE; i++) m.v[i * STRIDE + 12] = aoW[i] > 0 ? ao[i] / aoW[i] : 1;
  return { idx: Uint32Array.from(keep), rays, flipped };
}

/** Step 4: wheels as ground-touching round connected parts, merged with what sits inside them (rim, hub, disc). */
function findWheels(m, cfg) {
  if (cfg.wheelAt) return wheelsAt(m, cfg);
  const pos = positionsOf(m);
  const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
  const nt = m.idx.length / 3;
  const parent = Int32Array.from({ length: m.v.length / STRIDE }, (_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let t = 0; t < nt; t++) {
    const r0 = find(remap[m.idx[t * 3]]);
    for (const k of [1, 2]) {
      const r = find(remap[m.idx[t * 3 + k]]);
      if (r !== r0) parent[r] = r0;
    }
  }
  const comps = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(remap[m.idx[t * 3]]);
    let c = comps.get(r);
    if (!c) comps.set(r, (c = { tris: [], box: new THREE.Box3(), tyre: 0 }));
    c.tris.push(t);
    for (const k of [0, 1, 2]) {
      const i = m.idx[t * 3 + k];
      c.box.expandByPoint(new THREE.Vector3(m.v[i * STRIDE], m.v[i * STRIDE + 1], m.v[i * STRIDE + 2]));
    }
    if (m.v[m.idx[t * 3] * STRIDE + 11] % 16 === CLASS.tyre) c.tyre++;
  }
  const [W, H, L] = [cfg.dims[0], cfg.dims[1], cfg.dims[2]];
  const rMax = (cfg.kind === 'bus' || cfg.kind === 'truck' ? 0.65 : 0.45) * (cfg.wheelScale || 1);
  const cands = [];
  for (const c of comps.values()) {
    const s = c.box.getSize(new THREE.Vector3());
    const ctr = c.box.getCenter(new THREE.Vector3());
    const r = (s.y + s.z) / 4;
    const round = Math.abs(s.y - s.z) < 0.25 * Math.max(s.y, s.z);
    const onGround = c.box.min.y < 0.06;
    const thin = s.x < Math.max(s.y, s.z) * 0.9;
    if (process.env.VDEBUG && c.box.min.y < 0.1 && s.y > 0.15) console.log(`   comp tris ${c.tris.length} ctr ${ctr.toArray().map((x) => x.toFixed(2))} size ${s.toArray().map((x) => x.toFixed(2))}`);
    if (onGround && round && thin && r > 0.12 && r < rMax && s.y < H * 0.7) cands.push({ ...c, ctr, r, s });
  }
  // one wheel per distinct axle position (x side, z)
  cands.sort((a, b) => b.r - a.r);
  const wheels = [];
  for (const c of cands) {
    const w = wheels.find((x) => x.ctr.distanceTo(c.ctr) < x.r * 0.8);
    if (w) continue;
    wheels.push({ ctr: c.ctr.clone(), r: c.r, width: c.s.x, comps: [] });
  }
  if (cfg.wheels && wheels.length > cfg.wheels) wheels.length = cfg.wheels;
  if (!wheels.length || (cfg.wheels && wheels.length < cfg.wheels)) return { wheels: [], comps: 0 };
  // every component inside a wheel's cylinder belongs to it
  let n = 0;
  for (const c of comps.values()) {
    const cc = c.box.getCenter(new THREE.Vector3());
    const s = c.box.getSize(new THREE.Vector3());
    for (let wi = 0; wi < wheels.length; wi++) {
      const w = wheels[wi];
      const dyz = Math.hypot(cc.y - w.ctr.y, cc.z - w.ctr.z);
      if (dyz + Math.max(s.y, s.z) * 0.5 <= w.r * 1.08 && Math.abs(cc.x - w.ctr.x) <= w.width * 0.5 + 0.06) {
        for (const t of c.tris) for (const k of [0, 1, 2]) m.v[m.idx[t * 3 + k] * STRIDE + 13] = wi;
        n++;
        break;
      }
    }
  }
  return { wheels, comps: n, W, L };
}

/** Wheels of a welded single mesh from the model settings ([x, y, z, r, width] each): the triangles inside each
 * wheel's cylinder. */
function wheelsAt(m, cfg) {
  const wheels = cfg.wheelAt.map(([x, y, z, r, w]) => ({ ctr: new THREE.Vector3(x, y, z), r, width: w }));
  let n = 0;
  const inside = (i, w) => {
    const o = i * STRIDE;
    return Math.hypot(m.v[o + 1] - w.ctr.y, m.v[o + 2] - w.ctr.z) <= w.r * 1.04 && Math.abs(m.v[o] - w.ctr.x) <= w.width * 0.5 + 0.015;
  };
  for (let t = 0; t < m.idx.length / 3; t++) {
    for (let wi = 0; wi < wheels.length; wi++) {
      if ([0, 1, 2].every((k) => inside(m.idx[t * 3 + k], wheels[wi]))) {
        for (const k of [0, 1, 2]) m.v[m.idx[t * 3 + k] * STRIDE + 13] = wi;
        n++;
        break;
      }
    }
  }
  return { wheels, comps: n };
}

function triCount(m, idx, pred) {
  let n = 0;
  for (let t = 0; t < idx.length / 3; t++) if (pred(m.v[idx[t * 3] * STRIDE + 11], m.v[idx[t * 3] * STRIDE + 13])) n++;
  return n;
}

function split(m, idx, pred) {
  const out = [];
  for (let t = 0; t < idx.length / 3; t++) {
    // a triangle's class and wheel by its first vertex (simplification keeps attribute seams)
    const o = idx[t * 3] * STRIDE;
    if (pred(m.v[o + 11], m.v[o + 13])) out.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  }
  return Uint32Array.from(out);
}

/** Step 6: the game-ready document. */
async function write(m, lods, wheels, atlas, meta, file) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const n = m.v.length / STRIDE;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 4);
  const U = new Float32Array(n * 2);
  const U2 = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    P.set([m.v[o], m.v[o + 1], m.v[o + 2]], i * 3);
    const l = Math.hypot(m.v[o + 3], m.v[o + 4], m.v[o + 5]) || 1;
    N.set([m.v[o + 3] / l, m.v[o + 4] / l, m.v[o + 5] / l], i * 3);
    C.set([lin2srgb(m.v[o + 6]), lin2srgb(m.v[o + 7]), lin2srgb(m.v[o + 8]), 1], i * 4);
    U.set([m.v[o + 9], m.v[o + 10]], i * 2);
    U2.set([m.v[o + 11], m.v[o + 12]], i * 2);
  }
  const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const attrs = { POSITION: acc(P, 'VEC3'), NORMAL: acc(N, 'VEC3'), COLOR_0: acc(C, 'VEC4'), TEXCOORD_0: acc(U, 'VEC2'), TEXCOORD_1: acc(U2, 'VEC2') };
  const body = doc.createMaterial('veh_body').setRoughnessFactor(0.6).setMetallicFactor(0);
  if (atlas) {
    const png = atlas.alpha;
    const enc = sharp(atlas.data, { raw: { width: atlas.size, height: atlas.size, channels: 4 } });
    const img = png ? await enc.png().toBuffer() : await enc.removeAlpha().jpeg({ quality: 88 }).toBuffer();
    const tex = doc.createTexture('veh_atlas').setImage(img).setMimeType(png ? 'image/png' : 'image/jpeg');
    body.setBaseColorTexture(tex);
    if (png) body.setAlphaMode('MASK').setAlphaCutoff(0.5);
  }
  const glass = doc.createMaterial('veh_glass').setBaseColorFactor([0.1, 0.12, 0.14, 0.5]).setAlphaMode('BLEND').setRoughnessFactor(0.05);
  const scene = doc.createScene('vehicle');
  const isGlass = (c) => c === CLASS.glass;
  const meshOf = (name, idx) => {
    const mesh = doc.createMesh(name);
    for (const [mat, pick] of [[body, (c) => !isGlass(c)], [glass, isGlass]]) {
      const sub = split(m, idx, (c) => pick(c));
      if (!sub.length) continue;
      const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc(sub, 'SCALAR'));
      for (const [k, a] of Object.entries(attrs)) prim.setAttribute(k, a);
      mesh.addPrimitive(prim);
    }
    return mesh;
  };
  for (const [name, idx] of Object.entries(lods)) scene.addChild(doc.createNode(name).setMesh(meshOf(name, idx)));
  // wheels: their own small meshes, vertices relative to the axle centre
  wheels.forEach((w, wi) => {
    const sub = split(m, lods.lod0, (_c, wh) => wh === wi);
    if (!sub.length) return;
    const local = compact(m, sub);
    const k = local.v.length / STRIDE;
    for (let i = 0; i < k; i++) {
      local.v[i * STRIDE] -= w.ctr.x;
      local.v[i * STRIDE + 1] -= w.ctr.y;
      local.v[i * STRIDE + 2] -= w.ctr.z;
    }
    const lp = new Float32Array(k * 3);
    const ln = new Float32Array(k * 3);
    const lc = new Float32Array(k * 4);
    const lu = new Float32Array(k * 2);
    const lu2 = new Float32Array(k * 2);
    for (let i = 0; i < k; i++) {
      const o = i * STRIDE;
      lp.set([local.v[o], local.v[o + 1], local.v[o + 2]], i * 3);
      const l = Math.hypot(local.v[o + 3], local.v[o + 4], local.v[o + 5]) || 1;
      ln.set([local.v[o + 3] / l, local.v[o + 4] / l, local.v[o + 5] / l], i * 3);
      lc.set([lin2srgb(local.v[o + 6]), lin2srgb(local.v[o + 7]), lin2srgb(local.v[o + 8]), 1], i * 4);
      lu.set([local.v[o + 9], local.v[o + 10]], i * 2);
      lu2.set([local.v[o + 11], local.v[o + 12]], i * 2);
    }
    const prim = doc.createPrimitive().setMaterial(body).setIndices(acc(local.idx, 'SCALAR'))
      .setAttribute('POSITION', acc(lp, 'VEC3')).setAttribute('NORMAL', acc(ln, 'VEC3')).setAttribute('COLOR_0', acc(lc, 'VEC4'))
      .setAttribute('TEXCOORD_0', acc(lu, 'VEC2')).setAttribute('TEXCOORD_1', acc(lu2, 'VEC2'));
    const mesh = doc.createMesh(`wheel_${wi}`).addPrimitive(prim);
    scene.addChild(doc.createNode(`wheel_${wi}`).setMesh(mesh).setTranslation([w.ctr.x, w.ctr.y, w.ctr.z]));
  });
  scene.setExtras({ kalesh: meta });
  doc.getRoot().setDefaultScene(scene);
  doc.getRoot().getAsset().extras = { ...meta.credit };
  doc.getRoot().getAsset().generator = 'kalesh tools/vehicles/build.mjs';
  const bin = await new NodeIO().writeBinary(doc);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bin);
  return bin.length;
}

/**
 * Paints rectangles of a raw texture flat (models.json `texPaint`, P2-096): real lettering or a plate format baked into
 * a scanned texture. Each entry {tex: texture index, rect: [x0, y0, x1, y1] in the texture's own pixels, fill:
 * "mean" (the rectangle's mean colour) or "#rrggbb"}. Changes the in-memory document only.
 */
export async function paintTextures(doc, cfg) {
  const textures = doc.getRoot().listTextures();
  const by = new Map();
  for (const e of cfg.texPaint || []) {
    if (!by.has(e.tex)) by.set(e.tex, []);
    by.get(e.tex).push(e);
  }
  for (const [ti, list] of by) {
    const t = textures[ti];
    if (!t) continue;
    const { data, info } = await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const e of list) {
      const [x0, y0, x1, y1] = e.rect.map((v) => Math.round(v));
      let fill = null;
      if (typeof e.fill === 'string' && e.fill.startsWith('#')) fill = [1, 3, 5].map((k) => parseInt(e.fill.slice(k, k + 2), 16));
      else {
        const sum = [0, 0, 0];
        let n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const o = (y * info.width + x) * 4;
          for (let c = 0; c < 3; c++) sum[c] += data[o + c];
          n++;
        }
        fill = sum.map((v) => Math.round(v / Math.max(1, n)));
      }
      for (let y = Math.max(0, y0); y < Math.min(info.height, y1); y++) for (let x = Math.max(0, x0); x < Math.min(info.width, x1); x++) {
        const o = (y * info.width + x) * 4;
        for (let c = 0; c < 3; c++) data[o + c] = fill[c];
      }
    }
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType('image/png');
  }
}

async function buildOne(cfg, io) {
  const t0 = Date.now();
  const doc = await io.read(path.join(RAW_DIR, cfg.file));
  await paintTextures(doc, cfg);
  const credit = doc.getRoot().getAsset().extras || {};
  // spec/gloss materials (an older Sketchfab export) to metal/rough, so the base colour texture is where we read it
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')) await doc.transform(metalRough());
  const flat = await flatten(doc, cfg);
  cfg.dims = flat.dims;
  const atlas = await colourAndAtlas(flat.parts, cfg);
  if (atlas) {
    let alpha = false;
    for (let i = 3; i < atlas.data.length; i += 4) if (atlas.data[i] < 128) { alpha = true; break; }
    atlas.alpha = alpha && (cfg.cutout === true || atlas.cut === true);
  }
  let m = merge(flat.parts);
  flat.parts.length = 0;
  const badges = stripBadges(m, cfg);
  m.idx = badges.idx;
  const welded = m.idx.length / 3;
  if (welded > PRE_MAX) {
    m.idx = simplify(m, m.idx, PRE_MAX);
    m = compact(m, m.idx);
  }
  const pre = m.idx.length / 3;
  const hid = stripHidden(m);
  m = compact(m, hid.idx);
  const visible = m.idx.length / 3;
  const wf = cfg.role === 'player' || cfg.splitWheels ? findWheels(m, cfg) : { wheels: [], comps: 0 };
  const budget = BUDGET[cfg.role] || BUDGET.traffic;
  const lod0 = simplify(m, m.idx, cfg.lod0 || budget[0]);
  m = compact(m, lod0);
  const lods = { lod0: m.idx };
  lods.lod1 = simplify(m, lods.lod0, budget[1], false, true);
  lods.lod2 = simplify(m, lods.lod1, budget[2], false, true);
  // the far proxy (P2-096): the permissive collapse or the sloppy clustering, whichever leaves less open edge
  lods.far = farProxy(m, lods.lod2, budget[3]);
  if (wf.wheels.length) lods.body = split(m, lods.lod0, (_c, w) => w < 0);
  // paint reference: the mean linear luminance of the paint class (the shader repaints relative to it)
  let pl = 0;
  let pn = 0;
  for (let i = 0; i < m.v.length / STRIDE; i++) {
    const o = i * STRIDE;
    if (m.v[o + 11] % 16 !== CLASS.paint) continue;
    pl += 0.2126 * m.v[o + 6] + 0.7152 * m.v[o + 7] + 0.0722 * m.v[o + 8];
    pn++;
  }
  const tri = (k) => lods[k].length / 3;
  const stats = {
    rawTriangles: flat.rawTris, badges: badges.n, welded, preSimplified: pre, visible, lod0: tri('lod0'), lod1: tri('lod1'), lod2: tri('lod2'), far: tri('far'),
    body: lods.body ? tri('body') : tri('lod0'), wheels: wf.wheels.length, glass: triCount(m, lods.lod0, (c) => c === CLASS.glass),
    paint: triCount(m, lods.lod0, (c) => c % 16 === CLASS.paint), atlasPx: atlas ? atlas.size : 0, atlasCells: atlas ? atlas.cells : 0,
    rawTextureMB: +(flat.rawTexBytes / 1048576).toFixed(1), gameTextureMB: atlas ? +((atlas.size * atlas.size * 1.33) / 1048576).toFixed(1) : 0,
    credit: { author: credit.author || '', title: credit.title || '', source: credit.source || '', license: credit.license || '' },
    vertices: m.v.length / STRIDE, farPick: m.farPick || '', rays: hid.rays, flipped: hid.flipped, dims: flat.dims.map((x) => +x.toFixed(2)), droppedParts: flat.dropped, seconds: Math.round((Date.now() - t0) / 1000),
  };
  const meta = {
    id: cfg.id, card: cfg.card, kind: cfg.kind, role: cfg.role, parody: cfg.parody, length: cfg.length, dims: stats.dims,
    paintRef: pn ? pl / pn : 0, wheels: wf.wheels.map((w) => ({ pos: [w.ctr.x, w.ctr.y, w.ctr.z].map((x) => +x.toFixed(4)), r: +w.r.toFixed(4), width: +w.width.toFixed(4) })),
    credit: { author: credit.author || '', title: credit.title || '', source: credit.source || '', license: credit.license || '' }, stats,
  };
  const file = path.join(BUILT_DIR, `${cfg.card}.glb`);
  stats.fileKB = Math.round((await write(m, lods, wf.wheels, atlas, meta, file)) / 1024);
  return stats;
}

/** CC-BY credit lines of the kept models (status build) into game/data/credits.json (one line per model, `veh_<id>`),
 * from each raw file's asset.extras as copied into the build. */
export function credits() {
  const file = path.join(ROOT, 'game/data/credits.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.lines = data.lines.filter((l) => !String(l.id).startsWith('veh_'));
  const stats = fs.existsSync(STATS) ? JSON.parse(fs.readFileSync(STATS, 'utf8')) : {};
  for (const m of MODELS.filter((x) => x.status === 'build')) {
    const c = (stats[m.id] && stats[m.id].credit) || {};
    const author = String(c.author || '').replace(/\s*\(https?:[^)]*\)/, '');
    data.lines.push({
      id: `veh_${m.id}`,
      text: `Vehicle model "${c.title}" by ${author} (Sketchfab), changed: simplified, repainted, badges and names removed; in game as the ${m.parody.make} ${m.parody.model}`,
      licence: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
      source: c.source,
      since: 'P2-054',
    });
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  console.log(`credits: ${data.lines.filter((l) => String(l.id).startsWith('veh_')).length} vehicle lines in game/data/credits.json`);
}

const FLAGS = ['--credits', '--no-build', '--ingest', '--compress', '--body', '--view', '--help'];
const USAGE = `usage: node tools/vehicles/build.mjs [ids] [--credits] [--no-build] [--ingest] [--compress]
       node tools/vehicles/build.mjs --body <id> [--view]   (a model file into a platform body pack, P2-335)
       node tools/vehicles/build.mjs --help`;

async function main() {
  const args = process.argv.slice(2);
  const bad = args.filter((a) => a.startsWith('-') && !FLAGS.includes(a));
  if (args.includes('--help') || bad.length) {
    if (bad.length) console.error(`unknown flag: ${bad.join(' ')}`);
    console.log(USAGE);
    process.exit(bad.length ? 1 : 0);
  }
  if (args.includes('--body')) {
    const id = args[args.indexOf('--body') + 1];
    if (!id || id.startsWith('--')) {
      console.error('--body needs a body id');
      console.log(USAGE);
      process.exit(1);
    }
    const { runBody } = await import('./body/run.mjs');
    process.exit(await runBody(id, { view: args.includes('--view') }));
  }
  const ids = args.filter((a) => !a.startsWith('--'));
  await MeshoptSimplifier.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const all = fs.existsSync(STATS) ? JSON.parse(fs.readFileSync(STATS, 'utf8')) : {};
  for (const cfg of MODELS.filter((x) => !args.includes('--no-build') && (!ids.length || ids.includes(x.id)) && x.status !== 'reject')) {
    process.stdout.write(`${cfg.id}: `);
    try {
      const s = await buildOne({ ...cfg }, io);
      all[cfg.id] = s;
      console.log(`raw ${s.rawTriangles} (${s.badges} badge pieces) -> visible ${s.visible} (${s.flipped} back faces) -> LOD0 ${s.lod0} / LOD1 ${s.lod1} / LOD2 ${s.lod2} / far ${s.far}; wheels ${s.wheels}; far ${s.farPick}; atlas ${s.atlasPx} (${s.atlasCells} cells); ${s.fileKB} KB; ${s.seconds} s`);
    } catch (e) {
      console.log(`FAILED ${e.stack}`);
    }
    fs.writeFileSync(STATS, JSON.stringify(all, null, 1));
  }
  if (args.includes('--credits')) credits();
  if (args.includes('--ingest')) {
    for (const cfg of MODELS.filter((x) => (!ids.length || ids.includes(x.id)) && x.status === 'build')) {
      const src = path.join(BUILT_DIR, `${cfg.card}.glb`);
      if (!fs.existsSync(src)) continue;
      fs.copyFileSync(src, path.join(ROOT, 'assets_inbox', `${cfg.card}.glb`));
      const r = spawnSync('node', ['harness/bin/ingest.mjs', '--id', cfg.card], { cwd: ROOT, encoding: 'utf8' });
      console.log(`ingest ${cfg.card}: ${(r.stdout || '').trim().split('\n').slice(-2).join(' | ')}`);
    }
    compressAtlases(MODELS.filter((x) => (!ids.length || ids.includes(x.id)) && x.status === 'build').map((x) => path.join(ROOT, 'public/assets/models', `${x.card}.glb`)));
  }
  if (args.includes('--compress')) compressAtlases(MODELS.filter((x) => (!ids.length || ids.includes(x.id)) && x.status === 'build').map((x) => path.join(ROOT, 'public/assets/models', `${x.card}.glb`)));
}

/** The VRAM-compressed atlas beside each ingested .glb (<card>.atlas.bin, game/vehicles/tools/compress_atlas.gd, P2-096). */
function compressAtlases(files) {
  const list = files.filter((f) => fs.existsSync(f));
  if (!list.length) return;
  const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const r = spawnSync(bin, ['--headless', '--path', 'game', '-s', 'res://vehicles/tools/compress_atlas.gd', '--', ...list], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  for (const l of (r.stdout || '').split('\n')) if (l.startsWith('compress_atlas')) console.log(l);
  if (r.status !== 0) console.log(`compress_atlas failed (${r.status}): ${(r.stderr || '').split('\n').filter((l) => /ERROR/.test(l)).slice(0, 5).join(' | ')}`);
}

// not awaited at the top level: the body mode imports modules that import this one back (an awaited main would hold
// this module's evaluation open and the import would wait for it forever)
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => {
  console.error(e.stack || e);
  process.exit(1);
});
export const flattenForProbe = flatten;
