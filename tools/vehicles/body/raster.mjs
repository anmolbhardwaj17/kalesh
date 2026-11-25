// An orthographic z-buffer rasterizer for the body intake (P2-335): the parts preview of a parts map (each part its own
// colour, side, top, front and rear) and the frontal area of a body (the drag area in `needs`). No GPU, no browser.
//   render(tris, view, pxPerM) -> {w, h, rgb, area}   tris: [{a, b, c (Vec3 arrays), col [r, g, b] 0..1}]
// Views: side (from the left, -X: front at the left of the image), top (from above, front up), front (from -Z), rear.
import sharp from 'sharp';

const VIEWS = {
  // [u axis (sign, index), v axis (sign, index) up, depth axis toward the viewer (sign, index)]
  side: [[1, 2], [1, 1], [-1, 0]],
  top: [[1, 0], [-1, 2], [1, 1]],
  front: [[1, 0], [1, 1], [-1, 2]],
  rear: [[-1, 0], [1, 1], [1, 2]],
};

export function render(tris, view, pxPerM = 200, grid = false) {
  const [U, V, D] = VIEWS[view];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const t of tris) for (const p of [t.a, t.b, t.c]) {
    const u = U[0] * p[U[1]];
    const v = V[0] * p[V[1]];
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const pad = 0.05;
  u0 -= pad; v0 -= pad; u1 += pad; v1 += pad;
  const w = Math.max(1, Math.ceil((u1 - u0) * pxPerM));
  const h = Math.max(1, Math.ceil((v1 - v0) * pxPerM));
  const zb = new Float32Array(w * h).fill(-Infinity);
  const rgb = Buffer.alloc(w * h * 3, 245);
  const L = [0.35, 0.8, 0.5];
  let covered = 0;
  const mark = new Uint8Array(w * h);
  for (const t of tris) {
    const P = [t.a, t.b, t.c].map((p) => [(U[0] * p[U[1]] - u0) * pxPerM, (v1 - V[0] * p[V[1]]) * pxPerM, D[0] * p[D[1]]]);
    const e1 = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
    const e2 = [t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nl = Math.hypot(...n) || 1;
    const shade = 0.45 + 0.55 * Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl);
    const minx = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
    const maxx = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const miny = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
    const maxy = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / area;
        const w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * P[0][2] + w1 * P[1][2] + w2 * P[2][2];
        const o = y * w + x;
        if (!mark[o]) { mark[o] = 1; covered++; }
        if (z <= zb[o]) continue;
        zb[o] = z;
        rgb[o * 3] = Math.min(255, Math.round(t.col[0] * shade * 255));
        rgb[o * 3 + 1] = Math.min(255, Math.round(t.col[1] * shade * 255));
        rgb[o * 3 + 2] = Math.min(255, Math.round(t.col[2] * shade * 255));
      }
    }
  }
  // grid lines over the empty background only: every 0.1 m light, every 0.5 m darker (map frame metres)
  if (grid) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x;
      if (mark[o]) continue;
      const u = x / pxPerM + u0;
      const v = v1 - y / pxPerM;
      const on = (q, s) => Math.abs(q / s - Math.round(q / s)) * s * pxPerM < 0.5;
      const g = on(u, 0.5) || on(v, 0.5) ? 150 : on(u, 0.1) || on(v, 0.1) ? 215 : 0;
      if (g) rgb[o * 3] = rgb[o * 3 + 1] = rgb[o * 3 + 2] = g;
    }
  }
  return { w, h, rgb, area: covered / (pxPerM * pxPerM), u0, v1 };
}

/** A distinct colour per index (golden angle hue). */
export function colourOf(i) {
  const hue = (i * 137.508) % 360;
  const s = 0.65, l = 0.55;
  const k = (n) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

export async function writePng(img, file) {
  await sharp(img.rgb, { raw: { width: img.w, height: img.h, channels: 3 } }).png().toFile(file);
}
