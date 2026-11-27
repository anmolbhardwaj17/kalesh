// P2-634: where each traffic model's indicator lamps sit, for the traffic's signal glow (game/ai/traffic_indicators.gd).
// Reads every vehicle model of public/assets/manifest.json (the game-ready .glb of tools/vehicles/build.mjs) and finds,
// per side (x < 0 left; the model faces -Z) and end, its indicator from the lod0 lamp classes (UV2.x mod 16, the
// vehicle_b classes; see spots()). A group under MIN_VERTS vertices is noise. Writes game/data/traffic/indicator_spots.json.
// Run: node tools/vehicles/indicator_spots.mjs [--check]  (--check prints and writes nothing).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'game/data/traffic/indicator_spots.json');
const MIN_VERTS = 6;
const END_M = 0.25;

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlb(file) {
  const b = fs.readFileSync(file);
  const jlen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jlen).toString('utf8'));
  const binStart = 20 + jlen + 8;
  const bin = b.subarray(binStart, binStart + b.readUInt32LE(20 + jlen));
  return { json, bin };
}

function accessor(glb, i) {
  const a = glb.json.accessors[i];
  const v = glb.json.bufferViews[a.bufferView];
  const n = COMP[a.type];
  const stride = v.byteStride || n * 4;
  const base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float32Array(a.count * n);
  if (a.componentType !== 5126) throw new Error(`accessor ${i}: only float data is read`);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = glb.bin.readFloatLE(base + k * stride + c * 4);
  return { data: out, n, count: a.count };
}

/** The indicator spots of a glb: [{side, end, pos:[x,y,z], size:[x,y,z], n, from}]. The delivered models carry no
 * amber class (7) of their own (every one checked 2026-11-28: the indicators are painted into the head and tail lamp
 * units' textures), so a spot is the outer quarter of each side's head lamp unit (class 5) and tail lamp unit
 * (class 6), textured or not (+16), where Indian cars carry the indicator; an amber group (7) wins when a model has one. */
export function spots(glb) {
  const node = glb.json.nodes.find((x) => x.name === 'lod0');
  if (!node || node.mesh === undefined) return [];
  const mesh = glb.json.meshes[node.mesh];
  const by = { 5: [], 6: [], 7: [] };
  for (const prim of mesh.primitives) {
    if (prim.attributes.TEXCOORD_1 === undefined) continue;
    const pos = accessor(glb, prim.attributes.POSITION);
    const uv2 = accessor(glb, prim.attributes.TEXCOORD_1);
    for (let k = 0; k < pos.count; k++) {
      const cls = Math.round(uv2.data[k * 2]) % 16;
      if (by[cls]) by[cls].push([pos.data[k * 3], pos.data[k * 3 + 1], pos.data[k * 3 + 2]]);
    }
  }
  const r3 = (v) => +v.toFixed(3);
  const out = [];
  // every lod0 body vertex (the end boxes of an end with no lamp unit)
  const all = [];
  for (const prim of mesh.primitives) {
    const pos = accessor(glb, prim.attributes.POSITION);
    for (let k = 0; k < pos.count; k++) all.push([pos.data[k * 3], pos.data[k * 3 + 1], pos.data[k * 3 + 2]]);
  }
  const zmin = Math.min(...all.map((p) => p[2])), zmax = Math.max(...all.map((p) => p[2]));
  const ymax = Math.max(...all.map((p) => p[1]));
  for (const [end, cls] of [['front', 5], ['rear', 6]]) {
    for (const side of ['left', 'right']) {
      const sg = side === 'left' ? -1 : 1;
      let pts = by[7].filter((p) => Math.sign(p[0]) === sg && (end === 'front' ? p[2] < 0 : p[2] > 0));
      const from = pts.length >= MIN_VERTS ? 'amber' : 'lamp_unit';
      if (from === 'lamp_unit') {
        const unit = by[cls].filter((p) => Math.sign(p[0]) === sg && (end === 'front' ? p[2] < 0 : p[2] > 0));
        if (unit.length < MIN_VERTS) {
          // no lamp unit at this end: the corner of the body's end itself (the vertices within END_M of the end, at the
          // lamp height of a car: a little over a third of its height in front, half at the rear), so the glow sits on
          // the body and never in the air beside it
          const endZ = end === 'front' ? zmin : zmax;
          const near = all.filter((p) => Math.abs(p[2] - endZ) < END_M && Math.sign(p[0]) === sg);
          if (near.length < MIN_VERTS) continue;
          const y = ymax * (end === 'front' ? 0.42 : 0.5);
          const band = near.filter((p) => Math.abs(p[1] - y) < 0.15);
          const src = band.length >= MIN_VERTS ? band : near;
          const xo = Math.max(...src.map((p) => Math.abs(p[0])));
          const zo = end === 'front' ? Math.min(...src.map((p) => p[2])) : Math.max(...src.map((p) => p[2]));
          out.push({ side, end, from: 'body_end', n: src.length, pos: [r3(sg * (xo - 0.06)), r3(y), r3(zo)], size: [0, 0, 0] });
          continue;
        }
        // the unit's outer quarter across the car
        const xs = unit.map((p) => Math.abs(p[0]));
        const lo = Math.min(...xs), hi = Math.max(...xs);
        pts = unit.filter((p) => Math.abs(p[0]) >= hi - (hi - lo) * 0.25);
      }
      if (pts.length < MIN_VERTS) continue;
      const lo = [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c])));
      const hi = [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c])));
      const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      out.push({ side, end, from, n: pts.length,
        // the face of the lamp (its most forward or rearward point), at the group's mean height
        pos: [r3((lo[0] + hi[0]) / 2), r3(my), r3(end === 'front' ? lo[2] : hi[2])],
        size: [r3(hi[0] - lo[0]), r3(hi[1] - lo[1]), r3(hi[2] - lo[2])] });
    }
  }
  return out;
}

function main() {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8')).models || {};
  const out = { _doc: 'P2-634: where each traffic vehicle model signals (written by node tools/vehicles/indicator_spots.mjs from each .glb lod0): per spot side (left x < 0, right), end (front, rear), from (amber: the model\'s own class 7 lamp; lamp_unit: the outer quarter of its head or tail lamp unit, where Indian cars carry the indicator, since no delivered model has an amber class), pos (model frame: metres, front -Z, the lamp face), size and the vertex count. game/ai/traffic_indicators.gd lights a glow on each while a traffic body signals; body_end: no lamp unit at that end, so the corner of the end of the body at lamp height. An unknown model takes corners from its body size.', models: {} };
  for (const [id, e] of Object.entries(man)) {
    if (!id.startsWith('model_veh_') || !e.path) continue;
    const file = path.join(ROOT, 'public', e.path);
    if (!fs.existsSync(file)) continue;
    const s = spots(readGlb(file));
    out.models[id] = s;
    console.log(id, s.map((g) => `${g.side}_${g.end}(${g.n})`).join(' ') || 'none');
  }
  // (P2-648) the procedural models (vehicle_proc*.gd, no .glb) keep the spots written by hand from their amber lamps
  const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).models || {} : {};
  for (const [id, s] of Object.entries(old)) if (id.startsWith('proc_')) out.models[id] = s;
  if (!process.argv.includes('--check')) fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
