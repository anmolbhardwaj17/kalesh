// P2-076 flicker scan (pure, no file access): the code frames of one view (game/debug/shimmer_probe.gd: every surface
// a flat code colour, the camera nudged by a hundredth of a pixel between frames) compared pixel by pixel. A real edge
// barely moves, so it flips almost no pixel and every flip it makes sits on the edge (the new code is a neighbour in
// the first frame). Two faces in one plane re-roll which one wins: many flips in a block, or flips where the new code
// was nowhere near. harness/bin/shimmer.mjs reads the PNGs; WORLD_LOGIC.md "Coplanar layers" is the rule.

export const BLOCK = 8;
/** A block flips when it has this many flipped pixels whose new code was not next to them (not an edge moving). */
export const MIN_LOOSE = 2;
/** ... or this many flipped pixels in all (an edge moving a hundredth of a pixel flips about 0.1 per block). */
export const MIN_FLIPS = 10;

/** Codes of an RGB(A) frame: two 6 bit digits of the slot (red, green) and 6 bits of the instance (blue), each on a
 *  byte that is a multiple of 4. 0 is nothing drawn (the sky). */
export function decode(data, w, h, channels = 3) {
  const out = new Uint32Array(w * h);
  for (let i = 0, o = 0; i < w * h; i++, o += channels) {
    const r = Math.round(data[o] / 4);
    const g = Math.round(data[o + 1] / 4);
    const b = Math.round(data[o + 2] / 4);
    out[i] = (r & 63) | ((g & 63) << 6) | ((b & 63) << 12);
  }
  return out;
}

/** The slot of a code (the legend index), -1 for nothing drawn. */
export const slotOf = (code) => ((code & 63) | (((code >> 6) & 63) << 6)) - 1;

/** How far (px) a real edge may move under the nudges: the line where two faces far from parallel cross (a wall
 *  standing in the ground) slides along a grazing face by up to two pixels for a 2 mm push along the ray, while the
 *  game itself, with depth exact to micrometres there, never moves it (P2-076 round 2). */
export const EDGE_PX = 2;

function near(codes, w, h, x, y, c) {
  for (let dy = -EDGE_PX; dy <= EDGE_PX; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= h) continue;
    for (let dx = -EDGE_PX; dx <= EDGE_PX; dx++) {
      const xx = x + dx;
      if (xx < 0 || xx >= w || (dx === 0 && dy === 0)) continue;
      if (codes[yy * w + xx] === c) return true;
    }
  }
  return false;
}

/**
 * Compares frames (code arrays of one size; the first is the reference). Returns {flips, loose, blocks: [{bx, by,
 * flips, loose}], flagged: [...blocks that flip], pixels (flipped pixels in flagged blocks), pairs: Map("a|b" ->
 * pixels) over flagged blocks}.
 */
export function compare(frames, w, h, { block = BLOCK, minLoose = MIN_LOOSE, minFlips = MIN_FLIPS } = {}) {
  if (frames.length < 2) throw new Error('compare needs two frames or more');
  for (const f of frames) if (f.length !== w * h) throw new Error(`a frame has ${f.length} pixels, not ${w} x ${h}`);
  const base = frames[0];
  const bw = Math.ceil(w / block);
  const bh = Math.ceil(h / block);
  const bf = new Uint32Array(bw * bh);
  const bl = new Uint32Array(bw * bh);
  const pairs = new Map();
  const pairPx = [];
  let flips = 0;
  let loose = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const c0 = base[i];
      let flipped = false;
      let isLoose = false;
      let other = c0;
      for (let k = 1; k < frames.length; k++) {
        const ck = frames[k][i];
        if (ck === c0) continue;
        flipped = true;
        other = ck;
        // an edge that moved: the new code was next to this pixel before, and the old one is next to it after
        if (!near(base, w, h, x, y, ck) || !near(frames[k], w, h, x, y, c0)) isLoose = true;
      }
      if (!flipped) continue;
      const b = Math.floor(y / block) * bw + Math.floor(x / block);
      flips++;
      bf[b]++;
      if (isLoose) { loose++; bl[b]++; }
      pairPx.push(b, c0, other);
    }
  }
  const blocks = [];
  const flaggedSet = new Set();
  for (let b = 0; b < bw * bh; b++) {
    if (!bf[b]) continue;
    const rec = { bx: b % bw, by: Math.floor(b / bw), flips: bf[b], loose: bl[b] };
    blocks.push(rec);
    if (bl[b] >= minLoose || bf[b] >= minFlips) flaggedSet.add(b);
  }
  let pixels = 0;
  for (let j = 0; j < pairPx.length; j += 3) {
    if (!flaggedSet.has(pairPx[j])) continue;
    pixels++;
    const a = pairPx[j + 1];
    const c = pairPx[j + 2];
    const k = a < c ? `${a}|${c}` : `${c}|${a}`;
    pairs.set(k, (pairs.get(k) || 0) + 1);
  }
  const flagged = blocks.filter((r) => flaggedSet.has(r.by * bw + r.bx));
  return { flips, loose, blocks, flagged, pixels, pairs, block, bw, bh };
}

/** Flagged blocks joined into regions (8 neighbours): [{x, y, w, h (pixels), blocks, pixels}], biggest first. */
export function regions(result) {
  const { flagged, block, bw } = result;
  const left = new Map(flagged.map((r) => [r.by * bw + r.bx, r]));
  const out = [];
  for (const [k0, r0] of left) {
    if (!r0) continue;
    const stack = [k0];
    left.set(k0, null);
    let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1; let n = 0; let px = 0;
    while (stack.length) {
      const k = stack.pop();
      const bx = k % bw;
      const by = Math.floor(k / bw);
      const rec = flagged.find((r) => r.bx === bx && r.by === by);
      n++;
      px += rec ? rec.flips : 0;
      x0 = Math.min(x0, bx); y0 = Math.min(y0, by); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx;
        const ny = by + dy;
        if (nx < 0 || nx >= bw || ny < 0) continue;
        const nk = ny * bw + nx;
        if (left.get(nk)) { left.set(nk, null); stack.push(nk); }
      }
    }
    out.push({ x: x0 * block, y: y0 * block, w: (x1 - x0 + 1) * block, h: (y1 - y0 + 1) * block, blocks: n, pixels: px });
  }
  return out.sort((a, b) => b.pixels - a.pixels);
}

/**
 * The surfaces that fight, named from the legend (shimmer_probe.gd: [{slot, node, mesh, material}]): [{a, b, pixels}]
 * biggest first. A code whose slot is past the legend (or the sky) is named as such.
 */
export function namePairs(pairs, legend) {
  const name = (code) => {
    const s = slotOf(code);
    if (s < 0) return { slot: -1, mesh: '(sky)', material: '', node: '' };
    const e = legend[s] || {};
    return { slot: s, inst: (code >> 12) & 63, mesh: e.mesh || `(slot ${s})`, material: e.material || '', node: e.node || '' };
  };
  return [...pairs.entries()].map(([k, n]) => { const [a, b] = k.split('|').map(Number); return { a: name(a), b: name(b), pixels: n }; }).sort((p, q) => q.pixels - p.pixels);
}
