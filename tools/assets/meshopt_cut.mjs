#!/usr/bin/env node
// meshopt_cut.mjs: the triangle cut of a Blender built low (P2-850), run by tools/assets/two_wheelers_blender.py.
// Blender's collapse decimate floors on a source of hundreds of loose shells (each shell keeps a few dozen triangles
// and an open sheet tears into flat spikes); meshoptimizer's attribute aware simplify with Prune drops the small loose
// pieces while the error allows and keeps the slot borders, the same steps tools/vehicles/build.mjs uses for traffic.
//
//   node tools/assets/meshopt_cut.mjs <in.bin> <out.bin> <target> [--far]
//
// in.bin: int32 vertex count, triangle count, attribute count; float32 positions (n x 3); float32 attributes
// (n x k); int32 indices (t x 3). out.bin: int32 indices of the cut. --far: the permissive steps (past LOD1 the slot
// borders may collapse).
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

export function readJob(buf) {
  const h = new Int32Array(buf.buffer, buf.byteOffset, 3);
  const [n, t, k] = h;
  let o = buf.byteOffset + 12;
  const copy = (Ctor, len) => {
    const a = new Ctor(len);
    new Uint8Array(a.buffer).set(new Uint8Array(buf.buffer, o, len * 4));
    o += len * 4;
    return a;
  };
  const pos = copy(Float32Array, n * 3);
  const attrs = copy(Float32Array, n * k);
  const idx = copy(Uint32Array, t * 3);
  return { n, t, k, pos, attrs, idx };
}

/** The cut to at most `target` triangles: the error cap raised step by step (small loose pieces pruned while it is
 *  low), the permissive steps (across attribute borders) after, sloppy clustering as the last resort. */
export function cut({ k, pos, attrs, idx }, target, far = false) {
  if (idx.length / 3 <= target) return { idx, step: 'whole' };
  const w = new Array(k).fill(1.0);
  // normals first (weight 0.25), then the slot one hots
  for (let i = 0; i < Math.min(3, k); i++) w[i] = 0.25;
  const steps = far
    ? [[true, 0.01, true], [true, 0.02, true], [true, 0.04, true], [true, 0.08, true], [true, 0.15, false], [true, 0.3, false]]
    : [[false, 0.003, true], [false, 0.006, true], [false, 0.012, true], [false, 0.025, true], [false, 0.04, true],
        [true, 0.012, true], [true, 0.025, true], [true, 0.04, true], [true, 0.07, false], [true, 0.12, false]];
  let out = idx;
  for (const [perm, err, prune] of steps) {
    const flags = [...(prune ? ['Prune'] : []), ...(perm ? ['Permissive'] : [])];
    [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, k, w, null, target * 3, err, flags);
    if (out.length / 3 <= target) return { idx: out, step: `${perm ? 'permissive ' : ''}error ${err}${prune ? ' prune' : ''}` };
  }
  const [s] = MeshoptSimplifier.simplifySloppy(out, pos, 3, null, target * 3, 1.0);
  return { idx: s, step: 'sloppy' };
}

async function main(argv) {
  const [inp, outp, target] = argv;
  await MeshoptSimplifier.ready;
  const job = readJob(fs.readFileSync(inp));
  const r = cut(job, Number(target), argv.includes('--far'));
  fs.writeFileSync(outp, Buffer.from(new Int32Array(r.idx).buffer));
  console.log(JSON.stringify({ from: job.t, to: r.idx.length / 3, step: r.step }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.stack || e);
    process.exit(1);
  });
}
