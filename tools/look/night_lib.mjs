// P2-430 and P2-441: the pure measures of tools/look/night_checks.mjs on raw RGB pixels (w x h, 3 channels): display
// luma (Rec. 709 of the sRGB pixel, 0 to 1), a patch's mean, the tree crowns' brightest pixels and the fort wall's
// gradient from its foot. Tested in night_lib.test.mjs.
export const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luma = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
export const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);

export function patch(img, w, h, x, y, r = 2) {
  let s = 0;
  let sl = 0;
  let n = 0;
  for (let j = y - r; j <= y + r; j++)
    for (let i = x - r; i <= x + r; i++) {
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const o = (j * w + i) * 3;
      s += luma(img[o], img[o + 1], img[o + 2]);
      sl += 0.2126 * lin(img[o] / 255) + 0.7152 * lin(img[o + 1] / 255) + 0.0722 * lin(img[o + 2] / 255);
      n++;
    }
  return n ? [s / n, sl / n] : [0, 0];
}
export const mean = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);

/** The green-dominant pixels of the frame's upper part (tree crowns at night, over the eye line: the shrubs, lawns
 * and green autos below it left out): their max and 99.5th percentile luma. Pure. */
export function crownLuma(img, w, h, upto = 0.45) {
  const ls = [];
  for (let y = 0; y < Math.floor(h * upto); y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      const r = img[o];
      const g = img[o + 1];
      const b = img[o + 2];
      if (g > r * 1.08 && g > b * 1.15 && g > 30) ls.push(luma(r, g, b));
    }
  ls.sort((a, b) => a - b);
  return { pixels: ls.length, max: ls.length ? ls[ls.length - 1] : 0, p995: ls.length ? ls[Math.floor(ls.length * 0.995)] : 0 };
}

/** The fort wall over the forecourt: per column the run of wall pixels (warm stone, over the ground's horizon band),
 * the base quarter's mean luma over the top quarter's (the crest's merlons left out), and the stone's mean HSV
 * saturation. `rows` limits the search ([top, bottom]). Pure. */
export function wallGradient(img, w, h, rows = [200, 470], cols = [0, w]) {
  const isWall = (r, g, b) => r > g * 1.1 && r > b * 1.15 && luma(r, g, b) > 0.05;
  const ratios = [];
  const sats = [];
  for (let x = cols[0]; x < cols[1]; x += 2) {
    // the longest run of wall pixels in the column
    let best = null;
    let start = -1;
    for (let y = rows[0]; y <= rows[1]; y++) {
      const o = (y * w + x) * 3;
      const on = y < rows[1] && isWall(img[o], img[o + 1], img[o + 2]);
      if (on && start < 0) start = y;
      if (!on && start >= 0) {
        if (!best || y - start > best[1] - best[0]) best = [start, y];
        start = -1;
      }
    }
    if (!best || best[1] - best[0] < 16) continue;
    const len = best[1] - best[0];
    const top = [];
    const base = [];
    for (let y = best[0]; y < best[1]; y++) {
      const o = (y * w + x) * 3;
      const l = luma(img[o], img[o + 1], img[o + 2]);
      const t = (y - best[0]) / len;
      if (t > 0.12 && t < 0.37) top.push(l);
      if (t > 0.75) base.push(l);
      const mx = Math.max(img[o], img[o + 1], img[o + 2]);
      const mn = Math.min(img[o], img[o + 1], img[o + 2]);
      if (mx > 0) sats.push((mx - mn) / mx);
    }
    if (top.length && base.length) ratios.push(mean(base) / mean(top));
  }
  ratios.sort((a, b) => a - b);
  return { columns: ratios.length, baseOverTop: ratios.length ? ratios[ratios.length >> 1] : NaN, saturation: mean(sats) };
}

