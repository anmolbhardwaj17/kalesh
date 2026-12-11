// A tiny RGB raster for sheets: fill, blit, a 5x7 bitmap font and a PNG writer. No dependency, no font file,
// so a sheet looks the same on every machine and ffmpeg needs no text filter.
import zlib from 'node:zlib';

// 5x7 glyphs, 7 rows of 5 joined by "/" ('#' = ink). Lower case draws as upper case.
const G = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.####',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '.###./..#../..#../..#../..#../..#../.###.',
  J: '..###/...#./...#./...#./...#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/#...#/##..#/#.#.#/#..##/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  1: '..#../.##../..#../..#../..#../..#../.###.',
  2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '#####/...#./..#../...#./....#/#...#/.###.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '..##./.#.../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./..#../.#.../.#.../.#...',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/...#./.##..',
  ' ': '...../...../...../...../...../...../.....',
  ':': '...../.##../.##../...../.##../.##../.....',
  '.': '...../...../...../...../...../.##../.##..',
  ',': '...../...../...../...../.##../..#../.#...',
  '-': '...../...../...../.###./...../...../.....',
  _: '...../...../...../...../...../...../#####',
  '/': '....#/....#/...#./..#../.#.../#..../#....',
  '(': '...#./..#../.#.../.#.../.#.../..#../...#.',
  ')': '.#.../..#../...#./...#./...#./..#../.#...',
  '%': '##..#/##..#/...#./..#../.#.../#..##/#..##',
  '+': '...../..#../..#../#####/..#../..#../.....',
  '=': '...../...../#####/...../#####/...../.....',
  '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
  '>': '#..../.#.../..#../...#./..#../.#.../#....',
  '<': '....#/...#./..#../.#.../..#../...#./....#',
  '|': '..#../..#../..#../..#../..#../..#../..#..',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  '!': '..#../..#../..#../..#../..#../...../..#..',
  "'": '..#../..#../.#.../...../...../...../.....',
};
const BOX = '#####/#...#/#...#/#...#/#...#/#...#/#####';
export const GLYPH_W = 5;
export const GLYPH_H = 7;

/** The 7 rows of a glyph as 35 booleans; an unknown character draws as a box. */
export function glyph(ch) {
  const g = G[ch] ?? G[String(ch).toUpperCase()] ?? BOX;
  return [...g.replace(/\//g, '')].map((c) => c === '#');
}

/** Width in pixels of a text line at a scale: 6 px per character (5 plus 1 gap), less the last gap. */
export const textWidth = (s, scale = 1) => (s.length ? (s.length * 6 - 1) * scale : 0);

export class Raster {
  constructor(w, h, bg = [0, 0, 0]) {
    if (!(w > 0 && h > 0)) throw new Error(`raster: size must be positive, got ${w}x${h}`);
    this.w = Math.round(w);
    this.h = Math.round(h);
    this.data = Buffer.alloc(this.w * this.h * 3);
    this.rect(0, 0, this.w, this.h, bg);
  }

  /** Fills a rectangle, clipped to the raster. */
  rect(x, y, w, h, [r, g, b]) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const o = (yy * this.w + xx) * 3;
        this.data[o] = r; this.data[o + 1] = g; this.data[o + 2] = b;
      }
    }
  }

  /** Copies an rgb24 frame of fw x fh to x, y; dim 0..1 darkens it (1 = as is). Clipped to the raster. */
  blit(frame, fw, fh, x, y, dim = 1) {
    for (let yy = 0; yy < fh; yy++) {
      const ty = y + yy;
      if (ty < 0 || ty >= this.h) continue;
      for (let xx = 0; xx < fw; xx++) {
        const tx = x + xx;
        if (tx < 0 || tx >= this.w) continue;
        const s = (yy * fw + xx) * 3, o = (ty * this.w + tx) * 3;
        this.data[o] = frame[s] * dim; this.data[o + 1] = frame[s + 1] * dim; this.data[o + 2] = frame[s + 2] * dim;
      }
    }
  }

  /** Draws text with the 5x7 font at an integer scale; returns the width drawn. */
  text(x, y, s, scale = 1, color = [255, 255, 255]) {
    const str = String(s);
    for (let i = 0; i < str.length; i++) {
      const g = glyph(str[i]);
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) if (g[gy * GLYPH_W + gx]) this.rect(x + (i * 6 + gx) * scale, y + gy * scale, scale, scale, color);
      }
    }
    return textWidth(str, scale);
  }

  /** The colour at x, y as [r, g, b]. */
  at(x, y) {
    const o = (y * this.w + x) * 3;
    return [this.data[o], this.data[o + 1], this.data[o + 2]];
  }

  /** The raster as a PNG file (8-bit RGB). */
  png() {
    return encodePng(this.w, this.h, this.data);
  }
}

/** Box-filter downscale of an rgb24 frame (nearest when growing): a new Buffer of nw x nh. */
export function resize(rgb, w, h, nw, nh) {
  const out = Buffer.alloc(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor((y * h) / nh), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / nh));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor((x * w) / nw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / nw));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const s = (yy * w + xx) * 3;
          r += rgb[s]; g += rgb[s + 1]; b += rgb[s + 2]; n++;
        }
      }
      const o = (y * nw + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return out;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

/** An 8-bit PNG from rgb24 pixel data (channels 3) or rgba (channels 4, straight alpha). */
export function encodePng(w, h, rgb, channels = 3) {
  if (channels !== 3 && channels !== 4) throw new Error(`png: channels must be 3 or 4, got ${channels}`);
  const row = w * channels;
  if (rgb.length !== row * h) throw new Error(`png: data is ${rgb.length} bytes, want ${row * h} for ${w}x${h}x${channels}`);
  const raw = Buffer.alloc((row + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = channels === 4 ? 6 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Size of a PNG from its header: { w, h }, or null when the bytes are not a PNG. */
export function pngSize(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
