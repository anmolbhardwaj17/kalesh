// P2-076 shimmer check, the file side: reads the code frames and triangle dumps the game writes (city('shimmer'),
// city('tris')) and the baked tiles, runs the pure checks (flicker.mjs, coplanar.mjs) and writes crops. Used by the
// scenario shimmer_scan (through window.__shimmer, harness/bin/godotdriver.mjs) and by harness/bin/shimmer.mjs.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { decode, compare, regions, namePairs } from './flicker.mjs';
import { readDump, auditDump, soup, addMesh, findCoplanar, groupPairs } from './coplanar.mjs';

/** The code frame of a PNG: {codes, w, h}. */
export async function readCodes(png) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  return { codes: decode(data, info.width, info.height, info.channels), w: info.width, h: info.height };
}

/**
 * The flicker verdict of one view from what city('shimmer') answered ({key, frames, beauty, legend}): {key, flips,
 * loose, pixels, blocks, regions: [{x, y, w, h, pixels, crop}], pairs: [{a, b, pixels}]}. Crops of the beauty frame
 * round the biggest regions go to `cropDir`. The code frames are deleted unless the view flips or `keep`.
 */
export async function analyzeView(res, { cropDir = null, keep = false, maxCrops = 6, ...opts } = {}) {
  const frames = [];
  let w = 0;
  let h = 0;
  for (const f of res.frames) {
    const c = await readCodes(f);
    if (frames.length && (c.w !== w || c.h !== h)) throw new Error(`${res.key}: frames of different sizes`);
    w = c.w; h = c.h;
    frames.push(c.codes);
  }
  const r = compare(frames, w, h, opts);
  const legend = JSON.parse(fs.readFileSync(res.legend, 'utf8')).slots || [];
  const regs = regions(r);
  const out = { key: res.key, size: [w, h], flips: r.flips, loose: r.loose, pixels: r.pixels, blocks: r.flagged.length, regions: [], pairs: namePairs(r.pairs, legend).slice(0, 12) };
  for (const [i, g] of regs.entries()) {
    const rec = { x: g.x, y: g.y, w: g.w, h: g.h, pixels: g.pixels };
    if (cropDir && i < maxCrops && res.beauty && fs.existsSync(res.beauty)) {
      fs.mkdirSync(cropDir, { recursive: true });
      const pad = 32;
      const x0 = Math.max(0, g.x - pad);
      const y0 = Math.max(0, g.y - pad);
      const cw = Math.min(w - x0, g.w + pad * 2);
      const ch = Math.min(h - y0, g.h + pad * 2);
      const scale = Math.max(1, Math.min(4, Math.floor(320 / Math.max(cw, ch))));
      const file = path.join(cropDir, `${res.key}_${i}.png`);
      const box = Buffer.from(`<svg width="${cw}" height="${ch}"><rect x="${g.x - x0}" y="${g.y - y0}" width="${g.w}" height="${g.h}" fill="none" stroke="red" stroke-width="1"/></svg>`);
      await sharp(res.beauty).extract({ left: x0, top: y0, width: cw, height: ch }).composite([{ input: box }]).resize(cw * scale, ch * scale, { kernel: 'nearest' }).png().toFile(file);
      rec.crop = file;
    }
    out.regions.push(rec);
  }
  if (!keep && r.pixels === 0) for (const f of res.frames) fs.rmSync(f, { force: true });
  return out;
}

/** The coplanar audit of a dump file (city('tris')); the file is deleted unless `keep`. */
export function analyzeDumpFile(file, { keep = false, ...opts } = {}) {
  const d = readDump(fs.readFileSync(file));
  const a = auditDump(d, opts);
  if (!keep) fs.rmSync(file, { force: true });
  return a;
}

/** A KTL1 tile (TECH.md "Tile format"; the same layout as tools/inspector/ktl1.ts, which needs 4 byte aligned
 *  blocks): {origin, meshes: [{name, material, pos, idx}]}, each block copied out so any offset works. */
export function readKtl(b) {
  if (b.length < 12 || b.toString('latin1', 0, 4) !== 'KTL1') throw new Error('not a KTL1 tile');
  const hl = b.readUInt32LE(8);
  const head = JSON.parse(b.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const block = (T, off, n) => new T(b.buffer.slice(b.byteOffset + base + off, b.byteOffset + base + off + n * 4));
  return { origin: head.origin, meshes: head.meshes.map((m) => ({ name: m.name, material: m.material, pos: block(Float32Array, m.pos, m.vertices * 3), idx: block(Uint32Array, m.idx, m.indices) })) };
}

/** The coplanar audit of baked tiles (KTL1, each in its own frame): [{tile, triangles, groups}] for the tiles with hits
 *  (all when `all`), and the totals. `names` limits it to those tile names (x_z); meshes of a `skip` material are
 *  left out (not drawn). */
export function auditTiles(dir, { names = null, all = false, skip = [], ...opts } = {}) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ktl') && (!names || names.includes(f.replace(/\.ktl$/, ''))));
  const tiles = [];
  let triangles = 0;
  let pairs = 0;
  for (const f of files.sort()) {
    const b = fs.readFileSync(path.join(dir, f));
    const t = readKtl(b);
    const s = soup();
    t.meshes.forEach((m, i) => { if (!skip.includes(m.material)) addMesh(s, m.pos, m.idx, i); });
    triangles += s.count;
    const found = findCoplanar(s, { ...opts, backToBack: false });
    pairs += found.length;
    const o = t.origin;
    const groups = groupPairs(found, (i) => `${t.meshes[i].name} | ${t.meshes[i].material}`).map(({ src, ...g }) => ({ ...g, at: g.at.map((v, k) => Math.round((v + o[k]) * 100) / 100) }));
    if (groups.length || all) tiles.push({ tile: f.replace(/\.ktl$/, ''), triangles: s.count, groups });
  }
  return { files: files.length, triangles, pairs, tiles };
}
