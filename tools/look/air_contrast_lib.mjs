// P2-833: the pure parts of the air view contrast readout (tools/look/air_contrast.mjs). A shot from a camera h m over
// flat ground with a level-horizon pitch: each pixel row's ray meets the ground at a distance, so the rows whose ground
// lies past a distance (300 m for the CP trial air view) and short of the horizon are the far city. Over that band the
// readout gives the RMS luma contrast and the mean local contrast (the luma standard deviation in 8 by 8 cells), the
// number that drops when the haze flattens far blocks into one grey.

/** Rec. 709 luma of 8 bit sRGB (0 to 1, no linearising: the contrast a viewer reads on screen). */
export const luma = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** The camera's pitch below the horizon (radians, + looking down) for an eye h m over a target th m high at horizontal distance d. */
export const pitchOf = (h, th, d) => Math.atan2(h - th, d);

/**
 * The ground distance (m) along row y of an image `height` rows high, for a camera h m over flat ground with pitch
 * `pitch` (radians down) and vertical field of view `fovDeg`; Infinity at or above the horizon.
 */
export function rowDistance(y, height, h, pitch, fovDeg) {
  const v = 1 - (2 * (y + 0.5)) / height;
  const down = pitch - Math.atan(v * Math.tan((fovDeg * Math.PI) / 360));
  return down <= 1e-6 ? Infinity : h / Math.tan(down);
}

/** The rows [y0, y1) whose ground lies from `from` m out to `to` m (the far band; [0, 0] when none). */
export function bandRows(height, h, pitch, fovDeg, from, to = 4000) {
  let y0 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    const d = rowDistance(y, height, h, pitch, fovDeg);
    if (d >= from && d <= to) {
      if (y0 < 0) y0 = y;
      y1 = y + 1;
    }
  }
  return y0 < 0 ? [0, 0] : [y0, y1];
}

/** RMS contrast (luma standard deviation) and mean local contrast (std in cell by cell blocks) of the rows [y0, y1) of an RGB(A) buffer. */
export function bandContrast(data, width, channels, y0, y1, cell = 8) {
  let n = 0;
  let s = 0;
  let s2 = 0;
  const L = (x, y) => { const i = (y * width + x) * channels; return luma(data[i], data[i + 1], data[i + 2]); };
  for (let y = y0; y < y1; y++) for (let x = 0; x < width; x++) { const l = L(x, y); n++; s += l; s2 += l * l; }
  if (!n) return { rows: 0, mean: 0, rms: 0, local: 0 };
  const mean = s / n;
  let cells = 0;
  let local = 0;
  for (let cy = y0; cy + cell <= y1; cy += cell) {
    for (let cx = 0; cx + cell <= width; cx += cell) {
      let a = 0;
      let a2 = 0;
      for (let y = cy; y < cy + cell; y++) for (let x = cx; x < cx + cell; x++) { const l = L(x, y); a += l; a2 += l * l; }
      const m = a / (cell * cell);
      local += Math.sqrt(Math.max(0, a2 / (cell * cell) - m * m));
      cells++;
    }
  }
  return { rows: y1 - y0, mean, rms: Math.sqrt(Math.max(0, s2 / n - mean * mean)), local: cells ? local / cells : 0 };
}
