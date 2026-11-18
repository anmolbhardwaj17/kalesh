// Walk shots (P2-135): the image side of the clone and pattern check, no AI.
//   seenCounter  how many placement members a shot shows: a plant counts when foliage covers its projected point
//                (a tree crown or a shrub, not a wall or a building in front of it); a prop counts when it is on screen.
//                Occlusion is geometry, so the night shot of a pose is judged on its day shot.
//   repeatShare  identical foliage in the frame: share of textured foliage patches (12 px every 4 px of a 320 px frame) with
//                a near copy (normalised cross-correlation over `ncc`) at least 24 px away. Cloned trees at a similar
//                distance repeat patch for patch; varied crowns and natural planting do not.
import fs from 'node:fs';
import sharp from 'sharp';

export const IMAGE_LIMITS = {
  ncc: 0.92, // two patches are copies above this correlation
  repeat: 0.02, // share of foliage patches with a copy elsewhere in the frame (2026-11-18 board shots: the identical trees of
  // kp_walk_d15 0.027 to 0.043 and cp_park_d15 0.053; ig_hexagon, kp_canal, tree_neem and the d60 views 0 to 0.009)
  patchSd: 8, // a patch is textured above this spread (levels, after its plane is taken out)
  coverWin: 2, // half window (px on a 320 px frame) round a projected member
  cover: 0.3, // share of foliage pixels in that window for a plant to count as seen
};

export async function rawOf(file, width) {
  const { data, info } = await sharp(file).removeAlpha().resize(width).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, c: info.channels };
}

/** Foliage pixel: green over red and blue, not dark. Loose on purpose (lit, shaded and yellow green leaves). */
export const isFoliage = (r, g, b) => g >= r * 0.92 && g >= b * 1.05 && g > 22;

/** Counts members [{cls, u, v}] the image shows (img: rawOf at any width). */
export function seenCounter(img, L = IMAGE_LIMITS) {
  const scale = img.w / 320;
  const win = Math.max(1, Math.round(L.coverWin * scale));
  return (members) => {
    let n = 0;
    for (const m of members) {
      if (m.cls === 'prop') { n++; continue; }
      const x0 = Math.round(m.u * (img.w - 1)), y0 = Math.round(m.v * (img.h - 1));
      let tot = 0, fol = 0;
      for (let y = y0 - win; y <= y0 + win; y++) for (let x = x0 - win; x <= x0 + win; x++) {
        if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue;
        const i = (y * img.w + x) * img.c;
        tot++;
        if (isFoliage(img.data[i], img.data[i + 1], img.data[i + 2])) fol++;
      }
      if (tot && fol / tot >= L.cover) n++;
    }
    return n;
  };
}

/** Share of textured foliage patches with a near copy elsewhere (img: rawOf at 320 px). {value, patches, copies}. */
export function repeatShare(img, L = IMAGE_LIMITS) {
  const { data, w, h, c } = img;
  const P = 12, S = 4;
  const pats = [];
  for (let y = 0; y + P <= h; y += S) for (let x = 0; x + P <= w; x += S) {
    const v = new Float32Array(P * P);
    let fol = 0, s = 0;
    for (let dy = 0; dy < P; dy++) for (let dx = 0; dx < P; dx++) {
      const i = ((y + dy) * w + x + dx) * c;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (isFoliage(r, g, b)) fol++;
      const L0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      v[dy * P + dx] = L0; s += L0;
    }
    const n = P * P;
    if (fol / n < 0.5) continue;
    // take out the patch's plane (a smooth gradient or an edge correlates with any other): what is left is leaf detail
    const mean = s / n;
    let gx = 0, gy = 0, sxx = 0;
    for (let dy = 0; dy < P; dy++) for (let dx = 0; dx < P; dx++) { const cx = dx - (P - 1) / 2, cy = dy - (P - 1) / 2; gx += cx * (v[dy * P + dx] - mean); gy += cy * (v[dy * P + dx] - mean); sxx += cx * cx; }
    gx /= sxx; gy /= sxx;
    let r2 = 0;
    for (let dy = 0; dy < P; dy++) for (let dx = 0; dx < P; dx++) { const k = dy * P + dx; v[k] = v[k] - mean - gx * (dx - (P - 1) / 2) - gy * (dy - (P - 1) / 2); r2 += v[k] * v[k]; }
    const sd = Math.sqrt(r2 / n);
    if (sd < L.patchSd) continue;
    for (let k = 0; k < n; k++) v[k] /= sd * Math.sqrt(n);
    pats.push({ x, y, v });
  }
  const copy = new Uint8Array(pats.length);
  for (let a = 0; a < pats.length; a++) {
    const A = pats[a];
    for (let b = a + 1; b < pats.length; b++) {
      const B = pats[b];
      if (Math.abs(A.x - B.x) < 24 && Math.abs(A.y - B.y) < 24) continue;
      let d = 0;
      for (let k = 0; k < A.v.length; k++) d += A.v[k] * B.v[k];
      if (d >= L.ncc) { copy[a] = 1; copy[b] = 1; }
    }
  }
  const copies = copy.reduce((s, v) => s + v, 0);
  return { value: pats.length ? Math.round((copies / pats.length) * 10000) / 10000 : 0, patches: pats.length, copies };
}

/** The image measures of one shot: {seen (a counter), repeat} or null when the shot is missing. */
export async function imageMeasures(shot) {
  if (!shot || !fs.existsSync(shot)) return null;
  const small = await rawOf(shot, 320);
  const mid = await rawOf(shot, 960);
  return { seen: seenCounter(mid), repeat: repeatShare(small) };
}
