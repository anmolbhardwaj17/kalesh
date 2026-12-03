// Baked atlas finish for the game (P2-1004 round 2): a Blender bake's maps hold islands in a sea of empty atlas space
// (transparent in the albedo, black in the wear maps), and the far mips average that black into the islands' edges
// (dark seams at 10 to 30 m). fillAtlas pushes the island colours out over every empty pixel (a push-pull pyramid: the
// mean of the island pixels under each coarser texel, filled back down), so every mip level sees island colour only.
// capGlbImages rewrites a .glb's embedded images at most `side` px a side, filled the same way with the mask of the
// model's own albedo (its alpha says where the islands are). Pure buffers in, buffers out; sharp does the image codec.
import sharp from 'sharp';

/**
 * Fills the pixels outside `mask` (1 on an island, 0 off) with the island colours around them. `data` raw bytes,
 * `ch` channels a pixel (only the first min(ch, 3) are filled; alpha is kept). Returns a new Uint8Array.
 */
export function fillAtlas(data, w, h, ch, mask) {
  const cc = Math.min(ch, 3);
  // level 0: island colours with weight 1, the rest weight 0
  const levels = [];
  let lw = w; let lh = h;
  let col = new Float32Array(w * h * cc);
  let wt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    wt[i] = 1;
    for (let c = 0; c < cc; c++) col[i * cc + c] = data[i * ch + c];
  }
  levels.push({ w: lw, h: lh, col, wt });
  // push: halve until 1 px, a texel's colour the weighted mean of its children
  while (lw > 1 || lh > 1) {
    const nw = Math.max(1, lw >> 1); const nh = Math.max(1, lh >> 1);
    const ncol = new Float32Array(nw * nh * cc); const nwt = new Float32Array(nw * nh);
    for (let y = 0; y < lh; y++) {
      const py = Math.min(nh - 1, y >> 1);
      for (let x = 0; x < lw; x++) {
        const i = y * lw + x; const k = wt[i];
        if (!k) continue;
        const p = py * nw + Math.min(nw - 1, x >> 1);
        nwt[p] += k;
        for (let c = 0; c < cc; c++) ncol[p * cc + c] += col[i * cc + c] * k;
      }
    }
    for (let p = 0; p < nw * nh; p++) if (nwt[p]) for (let c = 0; c < cc; c++) ncol[p * cc + c] /= nwt[p];
    lw = nw; lh = nh; col = ncol; wt = nwt;
    levels.push({ w: lw, h: lh, col, wt });
  }
  // pull: an empty texel takes its parent's colour, from the coarsest level down
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l]; const b = levels[l + 1];
    for (let y = 0; y < a.h; y++) {
      const py = Math.min(b.h - 1, y >> 1);
      for (let x = 0; x < a.w; x++) {
        const i = y * a.w + x;
        if (a.wt[i]) continue;
        const p = py * b.w + Math.min(b.w - 1, x >> 1);
        for (let c = 0; c < cc; c++) a.col[i * cc + c] = b.col[p * cc + c];
        a.wt[i] = 1e-6;
      }
    }
  }
  const out = Uint8Array.from(data);
  const top = levels[0];
  for (let i = 0; i < w * h; i++) {
    if (mask[i]) continue;
    for (let c = 0; c < cc; c++) out[i * ch + c] = Math.max(0, Math.min(255, Math.round(top.col[i * cc + c])));
  }
  return out;
}

/** The island mask (1 where alpha is half or more) of an image file or buffer at w x h. */
export async function maskOf(src, w, h) {
  const a = await sharp(src).ensureAlpha().resize(w, h, { fit: 'fill', kernel: 'nearest' }).extractChannel(3).raw().toBuffer();
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = a[i] >= 128 ? 1 : 0;
  return m;
}

/** An image at most `side` px a side with its empty atlas filled from `maskSrc` (null: no fill). Returns a sharp
 * pipeline's raw {data, info} so the caller picks the codec. */
export async function finishMap(src, maskSrc, side) {
  const meta = await sharp(src).metadata();
  const s = Math.min(1, side / Math.max(meta.width, meta.height));
  const w = Math.max(1, Math.round(meta.width * s)); const h = Math.max(1, Math.round(meta.height * s));
  const { data, info } = await sharp(src).resize(w, h, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  if (!maskSrc) return { data, info };
  const filled = fillAtlas(data, info.width, info.height, info.channels, await maskOf(maskSrc, info.width, info.height));
  return { data: Buffer.from(filled), info };
}

const pad4 = (n) => (n + 3) & ~3;

/** Parses a .glb into {json, bin}. */
export function readGlb(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a glb');
  const jl = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jl));
  const o = 20 + jl;
  const bin = o + 8 <= buf.length ? buf.subarray(o + 8, o + 8 + buf.readUInt32LE(o)) : Buffer.alloc(0);
  return { json, bin };
}

/** Writes {json, bin} as a .glb. */
export function writeGlb(json, bin) {
  let js = Buffer.from(JSON.stringify(json), 'utf8');
  js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
  const bn = Buffer.concat([bin, Buffer.alloc(pad4(bin.length) - bin.length)]);
  const head = Buffer.alloc(12);
  head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bn.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4, 'ascii');
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bn.length, 0); bh.write('BIN\0', 4, 'binary');
  return Buffer.concat([head, jh, js, bh, bn]);
}

/**
 * A .glb whose embedded images are at most `side` px a side, their empty atlas filled with the mask of the model's
 * own albedo (the first material's baseColorTexture image, its alpha). Returns {buf, images: [{name, from, to}]}.
 */
export async function capGlbImages(buf, side = 2048) {
  const { json, bin } = readGlb(buf);
  const views = json.bufferViews || [];
  const images = json.images || [];
  const viewBytes = views.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const albedoTex = (json.materials || []).map((m) => m?.pbrMetallicRoughness?.baseColorTexture?.index).find((x) => x != null);
  const albedoImg = albedoTex != null ? json.textures?.[albedoTex]?.source : null;
  const maskSrc = albedoImg != null && images[albedoImg]?.bufferView != null ? Buffer.from(viewBytes[images[albedoImg].bufferView]) : null;
  const report = [];
  for (const img of images) {
    if (img.bufferView == null) continue;
    const src = Buffer.from(viewBytes[img.bufferView]);
    const meta = await sharp(src).metadata();
    const { data, info } = await finishMap(src, maskSrc, side);
    viewBytes[img.bufferView] = await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
    img.mimeType = 'image/png';
    report.push({ name: img.name || '', from: [meta.width, meta.height], to: [info.width, info.height] });
  }
  const parts = [];
  let off = 0;
  views.forEach((v, i) => {
    const b = viewBytes[i];
    v.byteOffset = off; v.byteLength = b.length;
    parts.push(b, Buffer.alloc(pad4(b.length) - b.length));
    off = pad4(off + b.length);
  });
  const nbin = Buffer.concat(parts);
  if (json.buffers?.[0]) json.buffers[0].byteLength = nbin.length;
  return { buf: writeGlb(json, nbin), images: report };
}
