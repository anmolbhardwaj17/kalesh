// P2-264: the detail bake of the code-made props (prop_bake.mjs): the KPB1 mesh files, the crease normals, the ray
// tree, and a bake of a high build with a raised boss and a cut groove onto a flat game face.
import { describe, expect, it } from 'vitest';
import { readMesh, writeMesh, cornerNormals, buildBvh, trace, bake, dilate, mapImport } from './prop_bake.mjs';
import { drawCut, chowkFloral, perforated } from './prop_cut.mjs';
import { parseBakes } from './props_build.mjs';
import { isBakedMap } from './library_import.mjs';

/** A height field z = f(x, y) over the unit square, facing +Z, wound as Godot's front faces (clockwise). */
function grid(n, f, uv = false) {
  const pos = []; const nrm = []; const uv2 = []; const idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n; const y = j / n; pos.push(x, y, f(x, y)); nrm.push(0, 0, 1); uv2.push(x, 1 - y); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i; const b = a + n + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv2: uv ? Float32Array.from(uv2) : null, idx: Uint32Array.from(idx) };
}

describe('prop bake', () => {
  it('reads back the mesh it writes', () => {
    const m = grid(2, () => 0, true);
    const r = readMesh(writeMesh(m));
    expect(Array.from(r.pos)).toEqual(Array.from(m.pos));
    expect(Array.from(r.uv2)).toEqual(Array.from(m.uv2));
    expect(Array.from(r.idx)).toEqual(Array.from(m.idx));
    expect(() => readMesh(Buffer.from('nope0000000000000000'))).toThrow(/KPB1/);
  });
  it('shades a flat face flat, outward, and keeps a crease past the angle', () => {
    const cn = cornerNormals(grid(2, () => 0));
    expect(cn[2]).toBeCloseTo(1, 5);
    // a roof ridge of 90 degrees stays two flat faces; a 10 degree fold shades round
    const fold = (deg) => grid(4, (x) => Math.abs(x - 0.5) * Math.tan((deg * Math.PI) / 180));
    const sharp = cornerNormals(fold(45), 35);
    const soft = cornerNormals(fold(5), 35);
    const ridgeX = (cn) => { let m = 0; for (let k = 0; k < cn.length; k += 3) m = Math.max(m, Math.abs(cn[k])); return m; };
    expect(ridgeX(sharp)).toBeGreaterThan(0.6);
    expect(ridgeX(soft)).toBeLessThan(0.1);
  });
  it('finds every hit along a ray through the tree', () => {
    const bvh = buildBvh(grid(8, () => 0));
    const hits = [];
    trace(bvh, [0.3, 0.3, 1], [0, 0, -1], 0, 2, (t) => hits.push(t));
    expect(hits.length).toBe(1);
    expect(hits[0]).toBeCloseTo(1, 5);
    expect(trace(bvh, [2, 2, 1], [0, 0, -1], 0, 2, () => {}, true)).toBe(false);
    expect(trace(bvh, [0.5, 0.5, 1], [0, 0, -1], 0, 2, () => {}, true)).toBe(true);
  });
  it('bakes a boss and a groove of the high build into the normal, height and curvature of the flat face', () => {
    const low = grid(1, () => 0, true);
    const high = grid(128, (x, y) => {
      const boss = Math.max(0, 1 - Math.hypot(x - 0.3, y - 0.5) / 0.08) * 0.008;
      const groove = Math.abs(x - 0.75) < 0.02 ? -0.008 : 0;
      return boss + groove;
    });
    const w = 64;
    const out = bake(low, high, { size: [w, w], cage: 0.01, ao: 0.05, rays: 8, height: 0.004 });
    const at = (img, x, y, c) => img[(Math.floor((1 - y) * w) * w + Math.floor(x * w)) * 4 + c];
    expect(out.stats.missed).toBe(0);
    // flat face: the normal is +Z
    expect(at(out.n, 0.1, 0.1, 2)).toBeGreaterThan(250);
    // the boss's flank leans out of the face toward -X on its west side
    expect(at(out.n, 0.26, 0.5, 0)).toBeLessThan(120);
    expect(at(out.m, 0.3, 0.5, 1)).toBeGreaterThan(200);
    // the groove is cut in, and its floor is darker (occluded) than the open face
    expect(at(out.m, 0.75, 0.5, 1)).toBeLessThan(80);
    expect(at(out.n, 0.75, 0.5, 3)).toBeLessThan(at(out.n, 0.1, 0.1, 3));
    // the boss's top is convex
    expect(at(out.m, 0.3, 0.5, 0)).toBeGreaterThan(128);
  });
  it('grows a chart into the empty texels round it, and imports the maps as data', () => {
    const img = new Uint8Array(4 * 4 * 4);
    const cov = new Uint8Array(16);
    img.set([200, 100, 50, 255], 5 * 4); cov[5] = 1;
    dilate(img, cov, 4, 4, 2);
    expect(Array.from(img.slice(6 * 4, 6 * 4 + 4))).toEqual([200, 100, 50, 255]);
    expect(img[15 * 4]).toBe(0);
    expect(mapImport()).toMatch(/compress\/mode=0/);
    expect(mapImport()).toMatch(/fix_alpha_border=false/);
  });
  it('reads the exporter bake and cut lines, and keeps the maps through a clean', () => {
    const r = parseBakes('x\nBAKE cc_a 0 /t/a_lod0.kpb /t/a_high.kpb 930 930 {"lods":[0],"cage":0.01}\nCUT cc_j {"pattern":"chowk_floral","px":[8,8]}\n');
    expect(r.bakes).toEqual([{ id: 'cc_a', lod: 0, low: '/t/a_lod0.kpb', high: '/t/a_high.kpb', size: [930, 930], opts: { lods: [0], cage: 0.01 } }]);
    expect(r.cuts).toEqual([{ id: 'cc_j', cut: { pattern: 'chowk_floral', px: [8, 8] } }]);
    expect(isBakedMap('cc_a_lod1_m.png.import', 'cc_a')).toBe(true);
    expect(isBakedMap('cc_a_cut.png', 'cc_a')).toBe(true);
    expect(isBakedMap('cc_a_kit_stone_albedo.png', 'cc_a')).toBe(false);
  });
  it('draws the Chowk jaali: a solid margin, a boss in the medallion, many small holes', () => {
    const W = 1.06; const H = 0.82;
    expect(chowkFloral(0.01, 0.4, W, H)).toBeGreaterThan(0);
    expect(chowkFloral(W / 2, H / 2, W, H)).toBeGreaterThan(0);
    const img = drawCut({ pattern: 'chowk_floral', px: [212, 164], rect: [0, 0, W, H], range: 0.02 });
    // a third or more open, and no single hole wider than a hand: count the runs of open texels along the middle row
    expect(img.open).toBeGreaterThan(0.3);
    expect(img.open).toBeLessThan(0.55);
    const row = Math.floor(img.h * 0.3);
    let runs = 0; let longest = 0; let cur = 0;
    for (let c = 0; c < img.w; c++) {
      const open = img.data[(row * img.w + c) * 4] < 128;
      if (open) { cur++; if (cur === 1) runs++; longest = Math.max(longest, cur); } else cur = 0;
    }
    expect(runs).toBeGreaterThan(14);
    expect((longest / img.w) * W).toBeLessThan(0.08);
  });
  it('P2-156: draws a punched sheet: round holes on a staggered grid only inside its windows, whole sheet round them', () => {
    const cut = { pattern: 'perforated', px: [360, 120], rect: [-0.45, 0.48, 0.45, 0.8], windows: [[-0.315, 0.5, -0.145, 0.77]], hole: [0.008, 0.013], range: 0.006 };
    const W = 0.9; const H = 0.32;
    // outside the window: sheet; at a hole's centre: deep in the hole; between two holes: sheet
    expect(perforated(0.7, 0.2, W, H, cut)).toBeGreaterThan(0);
    const x0 = -0.315 + 0.45; const y0 = 0.5 - 0.48;
    let inHole = 0;
    for (let k = 0; k < 400; k++) {
      const x = x0 + 0.01 + (k % 20) * 0.0075; const y = y0 + 0.01 + Math.floor(k / 20) * 0.012;
      if (perforated(x, y, W, H, cut) < 0) inHole++;
    }
    expect(inHole / 400).toBeGreaterThan(0.15);
    expect(inHole / 400).toBeLessThan(0.45);
    const img = drawCut(cut);
    // the window is 0.17 by 0.27 m of the 0.9 by 0.32 m panel: a few per cent of the panel is open
    expect(img.open).toBeGreaterThan(0.02);
    expect(img.open).toBeLessThan(0.08);
  });
});
