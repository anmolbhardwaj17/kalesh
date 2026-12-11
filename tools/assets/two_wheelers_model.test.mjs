// P2-850: the parked two-wheelers through the Blender path (two_wheelers_model.mjs, two_wheelers_blender.py,
// meshopt_cut.mjs). No Blender run here: the proof of a model is its own command and the intake report. Checked: the
// sources are pinned and credited, the source finder refuses a wrong file, the collision box lands on the low, the
// meshoptimizer cut reaches its target, and (once the intake took the bake in) the helmet boxes VARY collapses hold only
// whole triangles in every level of the baked model.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, beforeAll } from 'vitest';
import { MeshoptSimplifier } from 'meshoptimizer';
import { SOURCES, TWO_WHEELER_KINDS, LICENCE, rawDirs, findSource, boxPhysics, outPaths } from './two_wheelers_model.mjs';
import { readJob, cut } from './meshopt_cut.mjs';
import { readGlb, GAP_PX } from './blender_bake.mjs';
import { kindStates, WEAR_STATES, WEAR_ORDER } from './blender_wear.mjs';
import { ROOT } from '../../harness/bin/lib.mjs';

const KINDS_DIR = path.join(ROOT, 'game', 'world', 'props', 'kinds');
const gdOf = (kind) => fs.readFileSync(path.join(KINDS_DIR, `${kind}.gd`), 'utf8');

/** A const array of arrays from a kind script (ADDONS, PAINTS). */
function constOf(gd, name) {
  const m = gd.match(new RegExp(`^const ${name} := (\\[.*\\])$`, 'm'));
  return m ? JSON.parse(m[1]) : null;
}

/** The triangles of a level of a glb: {pos: Float32Array, idx: Uint32Array} over all its primitives. */
function levelOf(glb, name) {
  const { json, bin } = glb;
  const node = json.nodes.find((n) => n.name === name);
  if (!node || node.mesh == null) return null;
  expect(node.translation || [0, 0, 0], `${name} sits at the model's origin`).toEqual([0, 0, 0]);
  const read = (ai, Ctor, comps) => {
    const a = json.accessors[ai];
    const bv = json.bufferViews[a.bufferView];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const n = a.count * comps;
    const out = new Ctor(n);
    const src = new Ctor(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + n * Ctor.BYTES_PER_ELEMENT));
    out.set(src);
    return out;
  };
  const pos = [];
  const idx = [];
  let base = 0;
  for (const p of json.meshes[node.mesh].primitives) {
    const a = json.accessors[p.attributes.POSITION];
    const ps = read(p.attributes.POSITION, Float32Array, 3);
    const it = json.accessors[p.indices];
    const Ctor = it.componentType === 5125 ? Uint32Array : it.componentType === 5123 ? Uint16Array : Uint8Array;
    const ix = read(p.indices, Ctor, 1);
    for (const v of ps) pos.push(v);
    for (const i of ix) idx.push(i + base);
    base += a.count;
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

beforeAll(async () => { await MeshoptSimplifier.ready; });

describe('two_wheelers_model.mjs sources', () => {
  it('both kinds are pinned by sha256, CC BY 4.0, and credited by their page', () => {
    expect(TWO_WHEELER_KINDS.sort()).toEqual(['parked_moto', 'parked_scooter']);
    expect(LICENCE).toBe('CC-BY-4.0');
    const credits = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'credits.json'), 'utf8')).lines;
    for (const kind of TWO_WHEELER_KINDS) {
      const s = SOURCES[kind];
      expect(s.sha256, kind).toMatch(/^[0-9a-f]{64}$/);
      expect(s.url, kind).toMatch(/^https:\/\/sketchfab\.com\/3d-models\//);
      const line = credits.find((c) => c.id === s.credit);
      expect(line, `${kind}: credits line ${s.credit}`).toBeTruthy();
      expect(line.source).toContain(s.url);
      expect(line.licence).toMatch(/CC BY 4\.0/);
      // the Blender script pins the same file
      const py = fs.readFileSync(path.join(ROOT, 'tools', 'assets', 'two_wheelers_blender.py'), 'utf8');
      expect(py).toContain(`"sha256": "${s.sha256}"`);
    }
  });
  it('finds a source in the first folder that has it and refuses a file of another hash', () => {
    const body = Buffer.from('a raw model');
    const sha = crypto.createHash('sha256').update(body).digest('hex');
    const saved = SOURCES.parked_moto.sha256;
    try {
      SOURCES.parked_moto.sha256 = sha;
      const f = findSource('parked_moto', { dirs: ['/a', '/b'], exists: (p) => p.startsWith('/b'), read: () => body });
      expect(f).toEqual({ file: path.join('/b', SOURCES.parked_moto.file), sha256: sha });
      expect(() => findSource('parked_moto', { dirs: ['/b'], exists: () => true, read: () => Buffer.from('another') })).toThrow(/sha256/);
      expect(() => findSource('parked_moto', { dirs: ['/a'], exists: () => false })).toThrow(/no royal_enfield_classic_350\.glb/);
      expect(() => findSource('no_such_kind')).toThrow(/no source/);
    } finally {
      SOURCES.parked_moto.sha256 = saved;
    }
  });
  it('looks in this checkout, then in the main checkout beside the common git dir', () => {
    expect(rawDirs('/w/lane', '/main/.git')).toEqual(['/w/lane/assets_inbox/vehicles_raw', '/main/assets_inbox/vehicles_raw']);
    expect(rawDirs('/main', '/main/.git')).toEqual(['/main/assets_inbox/vehicles_raw']);
    expect(outPaths('parked_moto', '/r').low).toBe(path.join('/r', 'harness', 'reports', 'blender_model', 'parked_moto', 'parked_moto_low.glb'));
  });
});

describe('two_wheelers_model.mjs boxPhysics', () => {
  it('puts one static box on <kind>_body and its collider on <kind>_shape', () => {
    const json = { nodes: [{ name: 'parked_moto' }, { name: 'parked_moto_LOD0' }, { name: 'parked_moto_body' }, { name: 'parked_moto_shape' }, { name: 'front' }] };
    boxPhysics(json, 'parked_moto', [0.6812, 1.1626, 2.1498]);
    expect(json.extensions.OMI_physics_shape.shapes).toEqual([{ type: 'box', box: { size: [0.681, 1.163, 2.15] } }]);
    expect(json.nodes[2].extensions.OMI_physics_body).toEqual({ motion: { type: 'static' } });
    expect(json.nodes[3].extensions.OMI_physics_body).toEqual({ collider: { shape: 0 } });
    expect(json.extensionsUsed).toEqual(expect.arrayContaining(['OMI_physics_body', 'OMI_physics_shape']));
    expect(() => boxPhysics({ nodes: [{ name: 'parked_moto_LOD0' }] }, 'parked_moto', [1, 1, 1])).toThrow(/no parked_moto_body/);
  });
});

describe('meshopt_cut.mjs', () => {
  /** A grid sheet (n by n quads) plus 40 loose 1 cm triangles beside it, slot one hots in the attributes. */
  function job(n) {
    const pos = [];
    const attrs = [];
    const idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      pos.push(i / n, 0.05 * Math.sin(i * 0.7) * Math.cos(j * 0.5), j / n);
      attrs.push(0, 1, 0, i < n / 2 ? 1 : 0, i < n / 2 ? 0 : 1);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
    for (let k = 0; k < 40; k++) {
      const b = pos.length / 3;
      pos.push(1.5, 0, k * 0.02, 1.51, 0, k * 0.02, 1.5, 0.01, k * 0.02);
      attrs.push(0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0);
      idx.push(b, b + 1, b + 2);
    }
    const h = new Int32Array([pos.length / 3, idx.length / 3, 5]);
    return Buffer.concat([Buffer.from(h.buffer), Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Float32Array(attrs).buffer), Buffer.from(new Int32Array(idx).buffer)]);
  }
  it('reads the job back and cuts it to the target, small loose pieces pruned first', () => {
    const j = readJob(job(40));
    expect(j.t).toBe(40 * 40 * 2 + 40);
    expect(j.k).toBe(5);
    const r = cut(j, 600);
    expect(r.idx.length / 3).toBeLessThanOrEqual(600);
    expect(r.idx.length / 3).toBeGreaterThan(100);
    expect(r.step).toMatch(/error/);
    // the loose 1 cm triangles beside the sheet are gone (x 1.5)
    let loose = 0;
    for (const i of r.idx) if (j.pos[i * 3] > 1.2) loose++;
    expect(loose).toBe(0);
    expect(cut(j, 10000).step).toBe('whole');
  });
});

describe('the baked two-wheelers (after the intake)', () => {
  for (const kind of TWO_WHEELER_KINDS) {
    const baked = path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}_baked.glb`);
    it.skipIf(!fs.existsSync(baked))(`${kind}: each helmet box holds whole triangles only, in every level; the paints are the kind's`, () => {
      const gd = gdOf(kind);
      const boxes = constOf(gd, 'ADDONS');
      expect(boxes.length).toBe(2);
      expect(constOf(gd, 'PAINTS').length).toBe(3);
      expect(gd).toMatch(/"metal_painted": \{"wear": true, "paint": PAINT, "paints": PAINTS\}/);
      const glb = readGlb(fs.readFileSync(baked));
      for (let lod = 0; lod < 3; lod++) {
        const lv = levelOf(glb, `${kind}_LOD${lod}`);
        expect(lv, `${kind}_LOD${lod}`).toBeTruthy();
        for (const [bi, b] of boxes.entries()) {
          const inside = (i) => [0, 1, 2].every((k) => lv.pos[i * 3 + k] > b[k] && lv.pos[i * 3 + k] < b[k + 3]);
          let whole = 0;
          let cut = 0;
          for (let t = 0; t < lv.idx.length; t += 3) {
            const n = [0, 1, 2].filter((k) => inside(lv.idx[t + k])).length;
            if (n === 3) whole++;
            else if (n > 0) cut++;
          }
          expect(cut, `${kind} LOD${lod} box ${bi}: triangles the box would tear`).toBe(0);
          if (lod < 2) expect(whole, `${kind} LOD${lod} box ${bi}: the helmet is in its box`).toBeGreaterThan(30);
          else expect(whole, `${kind} LOD2 box ${bi}: no helmet past 70 m`).toBe(0);
        }
      }
    });
  }
});

describe('the two-wheelers wear and pack (P2-850)', () => {
  it('cuts the cavity dirt and darkens the grime in every state, keeping the foot dust', () => {
    for (const kind of TWO_WHEELER_KINDS) {
      const ks = kindStates(kind);
      for (const st of WEAR_ORDER) {
        expect(ks[st].ao_gain, `${kind} ${st}`).toBeLessThan(1);
        expect(ks[st].grime, `${kind} ${st}`).toBeLessThan(WEAR_STATES[st].grime);
        expect(ks[st].foot_strength, `${kind} ${st}`).toBeGreaterThan(0);
      }
    }
  });
  it('packs its many small islands with the tight gap', () => {
    for (const kind of TWO_WHEELER_KINDS) expect(GAP_PX[kind], kind).toEqual([4, 2]);
  });
});
