// Small SVG helpers for the map design drawings. km to pixels, north up.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const mapDir = path.resolve(here, '..');
export const root = path.resolve(here, '../../../..');
// Source data (gitignored) lives in the main checkout. In a git worktree under .worktrees/ it is two levels up.
export const dataRoot = fs.existsSync(path.join(root, 'data/pilot_centre')) ? root : path.resolve(root, '../..');
export const reportDir = path.join(dataRoot, 'harness/reports/mapdesign');

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const FONT = 'Helvetica Neue, Helvetica, Arial, sans-serif';
export const INSP = '#a3195b'; // inspired (invented) place names
export const REAL = '#1d1d1b'; // real names

export class Canvas {
  // view: [x0, y0, x1, y1] in km. pxPerKm sets the map scale. pad: {l,t,r,b} px around the map.
  constructor(view, pxPerKm, pad = {}) {
    this.v = view; this.s = pxPerKm;
    this.pad = { l: 0, t: 0, r: 0, b: 0, ...pad };
    this.mw = (view[2] - view[0]) * pxPerKm; this.mh = (view[3] - view[1]) * pxPerKm;
    this.W = Math.round(this.mw + this.pad.l + this.pad.r); this.H = Math.round(this.mh + this.pad.t + this.pad.b);
    this.out = []; this.defs = []; this.boxes = [];
  }
  X(x) { return +(this.pad.l + (x - this.v[0]) * this.s).toFixed(1); }
  Y(y) { return +(this.pad.t + (this.v[3] - y) * this.s).toFixed(1); }
  pt(p) { return `${this.X(p[0])},${this.Y(p[1])}`; }
  inView(p, m = 0) { return p[0] >= this.v[0] - m && p[0] <= this.v[2] + m && p[1] >= this.v[1] - m && p[1] <= this.v[3] + m; }
  anyIn(pts, m = 0.1) { return pts.some((p) => this.inView(p, m)); }
  add(s) { this.out.push(s); }
  line(pts, a = {}) { if (pts.length < 2) return; this.add(`<polyline points="${pts.map((p) => this.pt(p)).join(' ')}" fill="none" ${attrs(a)}/>`); }
  poly(pts, a = {}) { this.add(`<polygon points="${pts.map((p) => this.pt(p)).join(' ')}" ${attrs(a)}/>`); }
  rectKm(x, y, w, h, a = {}) { this.add(`<rect x="${this.X(x)}" y="${this.Y(y + h)}" width="${(w * this.s).toFixed(1)}" height="${(h * this.s).toFixed(1)}" ${attrs(a)}/>`); }
  circle(p, r, a = {}) { this.add(`<circle cx="${this.X(p[0])}" cy="${this.Y(p[1])}" r="${r}" ${attrs(a)}/>`); }
  // text at km point with px offset. o: {dx, dy, size, anchor, weight, fill, italic, halo, rot}
  text(p, s, o = {}) { this.textPx(this.X(p[0]) + (o.dx || 0), this.Y(p[1]) + (o.dy || 0), s, o); }
  textPx(x, y, s, o = {}) {
    const size = o.size || 12;
    const a = `x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONT}" font-size="${size}" text-anchor="${o.anchor || 'start'}" font-weight="${o.weight || 400}"${o.italic ? ' font-style="italic"' : ''}${o.rot ? ` transform="rotate(${o.rot} ${x.toFixed(1)} ${y.toFixed(1)})"` : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}`;
    if (o.halo !== false) this.add(`<text ${a} fill="none" stroke="${o.haloColor || '#fbf8f1'}" stroke-width="${o.haloW || 3.2}" stroke-linejoin="round" opacity="0.92">${esc(s)}</text>`);
    this.add(`<text ${a} fill="${o.fill || REAL}"${o.opacity ? ` opacity="${o.opacity}"` : ''}>${esc(s)}</text>`);
  }
  // Registers a box that later labels must not cover (px).
  reserve(x, y, w, h) { (this.boxes ||= []).push([x, y, x + w, y + h]); }
  free(b) { return !(this.boxes || []).some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]); }
  // Places a label near a km point where it covers no earlier label. o.must: draw even if crowded. Returns true if drawn.
  label(p, s, o = {}) {
    const size = o.size || 11; const w = s.length * size * (o.weight >= 600 ? 0.6 : 0.56) + 4, h = size * 1.2; const m = o.gap || 8;
    const X = this.X(p[0]), Y = this.Y(p[1]);
    const cands = [[m, 4, 'start'], [-m, 4, 'end'], [0, -m - 1, 'middle'], [0, m + size, 'middle'], [m, -m + 2, 'start'], [m, m + size - 2, 'start'], [-m, -m + 2, 'end'], [-m, m + size - 2, 'end'], [m + 14, 4, 'start'], [-m - 14, 4, 'end'], [0, -m - size - 2, 'middle'], [0, m + 2 * size, 'middle']];
    for (const [dx, dy, an] of cands) {
      const x0 = an === 'start' ? X + dx : an === 'end' ? X + dx - w : X + dx - w / 2; const b = [x0, Y + dy - size, x0 + w, Y + dy - size + h];
      if (b[0] < this.pad.l + 2 || b[2] > this.pad.l + this.mw - 2 || b[1] < this.pad.t + 2 || b[3] > this.pad.t + this.mh - 2) continue;
      if (!this.free(b)) continue;
      this.boxes.push(b); this.textPx(X + dx, Y + dy, s, { ...o, anchor: an }); return true;
    }
    if (o.must) { this.textPx(X + m, Y + 4, s, { ...o, anchor: 'start' }); (this.boxes ||= []).push([X + m, Y + 4 - size, X + m + w, Y + 4 - size + h]); return true; }
    return false;
  }
  // multi-line text block in px
  para(x, y, lines, o = {}) { const lh = o.lh || (o.size || 12) * 1.35; lines.forEach((l, i) => this.textPx(x, y + i * lh, l, { ...o, halo: o.halo ?? false })); return y + lines.length * lh; }
  rectPx(x, y, w, h, a = {}) { this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs(a)}/>`); }
  clipStart(id) { this.defs.push(`<clipPath id="${id}"><rect x="${this.pad.l}" y="${this.pad.t}" width="${this.mw}" height="${this.mh}"/></clipPath>`); this.add(`<g clip-path="url(#${id})">`); }
  clipEnd() { this.add('</g>'); }
  svg(bg = '#fbf8f1') {
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}"><defs>${this.defs.join('')}</defs><rect width="100%" height="100%" fill="${bg}"/>${this.out.join('\n')}</svg>`;
  }
}
function attrs(a) { return Object.entries(a).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${v}"`).join(' '); }

export function wrap(s, n) {
  const words = String(s).split(' '); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > n) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// Writes name.svg and name.png into harness/design/map, and a 1600 px copy into harness/reports/mapdesign as `tag`.
export async function save(canvas, name, tag, opts = {}) {
  const sharp = (await import('sharp')).default;
  const svg = canvas.svg(opts.bg);
  const dir = opts.dir || mapDir;
  fs.mkdirSync(dir, { recursive: true });
  if (!opts.noSvg) fs.writeFileSync(path.join(dir, name + '.svg'), svg);
  const png = path.join(dir, name + '.png');
  const wOut = opts.width || Math.min(3200, canvas.W * 2);
  await sharp(Buffer.from(svg), { density: Math.max(72, Math.round((72 * wOut) / canvas.W)) }).resize({ width: wOut }).png({ compressionLevel: 9 }).toFile(png);
  if (tag) {
    fs.mkdirSync(reportDir, { recursive: true });
    await sharp(png).resize({ width: 1600 }).jpeg({ quality: 86 }).toFile(path.join(reportDir, tag + '.jpg'));
    const hist = path.join(mapDir, 'history'); fs.mkdirSync(hist, { recursive: true }); fs.copyFileSync(path.join(reportDir, tag + '.jpg'), path.join(hist, tag + '.jpg'));
  }
  return png;
}
