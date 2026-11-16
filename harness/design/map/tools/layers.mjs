// Drawing layers shared by every map design image.
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, INSP, REAL, wrap, mapDir } from './svg.mjs';
import { DISTRICTS, ROADS, RIVER, FLOODPLAIN, RAIL_OUT, GREEN, METRO, LANDMARKS, SIGHTLINES, HEIGHTS, STRUCTS_OUT, HYDRO, BEATS, TIER, MAP_EDGE, GAPZONES, GAPCOLOR, GAPS, CLOSURES, RAIL_STATIONS, PHATAKS, RAIL_EXITS } from './design_geo.mjs';
export const frameDem = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/frame_dem.json'), 'utf8'));
export const groundAt = (p) => { const c = Math.round((p[0] - frameDem.x0) / frameDem.step), r = Math.round((frameDem.y0 - p[1]) / frameDem.step); return c < 0 || r < 0 || c >= frameDem.w || r >= frameDem.h ? null : frameDem.v[r * frameDem.w + c]; };
import { BLOCKS } from './design_play.mjs';

export const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
export const WATER = '#8fb8d8';
export const ROAD = {
  express: { c: '#b03a2e', w: 3.4 }, fast: { c: '#d9822b', w: 3.0 }, avenue: { c: '#6d8b4e', w: 2.2 }, city: { c: '#6b6b6b', w: 1.8 },
  street: { c: '#8d8d8d', w: 1.2 }, lane: { c: '#a79f92', w: 1.0 }, promenade: { c: '#b89b5e', w: 3.0 }, closed: { c: '#9b59b6', w: 1.6 },
};

function ramp(h) {
  const stops = [[196, [168, 213, 197]], [205, [214, 232, 190]], [212, [240, 232, 184]], [220, [236, 208, 150]], [230, [218, 170, 118]], [240, [190, 135, 95]], [250, [158, 108, 80]], [262, [128, 86, 68]], [285, [98, 66, 58]]];
  if (h <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) { const [h0, c0] = stops[i - 1], [h1, c1] = stops[i]; const t = (h - h0) / (h1 - h0); return c0.map((v, k) => Math.round(v + (c1[k] - v) * t)); }
  return stops[stops.length - 1][1];
}
export const rampCss = (h) => `rgb(${ramp(h).join(',')})`;
let demB64 = null;
export async function prepareDem() {
  const sharp = (await import('sharp')).default;
  const d = base.dem; const buf = Buffer.alloc(d.w * d.h * 4);
  for (let i = 0; i < d.w * d.h; i++) {
    const v = d.v[i]; const q = v == null ? null : Math.round(v / 2) * 2; // 2 m bands read as contours
    const c = q == null ? [0, 0, 0] : ramp(q);
    // simple hillshade from the west-north neighbours
    let sh = 0; if (v != null && i % d.w > 0 && i >= d.w) { const a = d.v[i - 1], b2 = d.v[i - d.w]; if (a != null && b2 != null) sh = Math.max(-28, Math.min(28, (v - a) * 9 + (v - b2) * 9)); }
    buf[i * 4] = Math.max(0, Math.min(255, c[0] + sh)); buf[i * 4 + 1] = Math.max(0, Math.min(255, c[1] + sh)); buf[i * 4 + 2] = Math.max(0, Math.min(255, c[2] + sh)); buf[i * 4 + 3] = v == null ? 0 : 255;
  }
  const png = await sharp(buf, { raw: { width: d.w, height: d.h, channels: 4 } }).resize({ width: d.w * 4, kernel: 'cubic' }).png().toBuffer();
  demB64 = png.toString('base64');
  const f = frameDem; const fb = Buffer.alloc(f.w * f.h * 4);
  for (let i = 0; i < f.w * f.h; i++) {
    const v = f.v[i]; const c = ramp(Math.round(v / 2) * 2);
    let sh = 0; if (i % f.w > 0 && i >= f.w) sh = Math.max(-26, Math.min(26, (v - f.v[i - 1]) * 16 + (v - f.v[i - f.w]) * 16));
    fb[i * 4] = Math.max(0, Math.min(255, c[0] + sh)); fb[i * 4 + 1] = Math.max(0, Math.min(255, c[1] + sh)); fb[i * 4 + 2] = Math.max(0, Math.min(255, c[2] + sh)); fb[i * 4 + 3] = 255;
  }
  frameB64 = (await sharp(fb, { raw: { width: f.w, height: f.h, channels: 4 } }).resize({ width: f.w * 2, kernel: 'cubic' }).png().toBuffer()).toString('base64');
}
let frameB64 = null;
// Whole-frame relief from the one ground model (base/frame_dem.json): the same surface inside and outside the pilot.
export function drawReliefAll(c, opacity = 0.85) {
  const f = frameDem; const id = 'edgeclip' + c.defs.length;
  c.defs.push(`<clipPath id="${id}"><polygon points="${MAP_EDGE.map((p) => c.pt(p)).join(' ')}"/></clipPath>`);
  c.add(`<image x="${c.X(f.x0)}" y="${c.Y(f.y0)}" width="${(f.w * f.step * c.s).toFixed(1)}" height="${(f.h * f.step * c.s).toFixed(1)}" preserveAspectRatio="none" opacity="${opacity}" clip-path="url(#${id})" xlink:href="data:image/png;base64,${frameB64}"/>`);
}
export function drawRelief(c, opacity = 0.85) {
  const d = base.dem; const x0 = d.x0, y0 = d.y0, x1 = d.x0 + d.dx * d.w, y1 = d.y0 + d.dy * d.h;
  // clip to the pilot outline so the picture says where heights are measured
  c.defs.push(`<clipPath id="pilotclip"><polygon points="${base.outline.map((p) => c.pt(p)).join(' ')}"/></clipPath>`);
  c.add(`<image x="${c.X(x0)}" y="${c.Y(y0)}" width="${((x1 - x0) * c.s).toFixed(1)}" height="${((y0 - y1) * c.s).toFixed(1)}" preserveAspectRatio="none" opacity="${opacity}" clip-path="url(#pilotclip)" xlink:href="data:image/png;base64,${demB64}"/>`);
}

export function drawGround(c, o = {}) {
  // beyond the map edge: hatched, never white
  const hid = 'offmap' + c.defs.length;
  c.defs.push(`<pattern id="${hid}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#d9d6cf"/><line x1="0" y1="0" x2="0" y2="9" stroke="#c4c0b6" stroke-width="3"/></pattern>`);
  c.rectPx(c.pad.l, c.pad.t, c.mw, c.mh, { fill: `url(#${hid})` });
  // inside the edge: backdrop city is the base. Other gap kinds are drawn over it.
  c.poly(MAP_EDGE, { fill: GAPCOLOR.city, stroke: 'none' });
  for (const g of GAPZONES) if (c.anyIn(g.poly, 0.5)) c.poly(g.poly, { fill: GAPCOLOR[g.t], stroke: 'none' });
  c.poly(FLOODPLAIN, { fill: o.relief ? '#cfe3c8' : '#dbe8cc', stroke: 'none', opacity: 0.95 });
  for (const g of GREEN) if (c.anyIn(g.poly, 0.5)) c.poly(g.poly, { fill: '#c4d8ae', stroke: 'none', opacity: 0.9 });
  for (const g of base.open) for (const r of g.rings) if (c.anyIn(r, 0.2)) c.poly(r, { fill: '#cfdfb8', stroke: 'none', opacity: 0.8 });
}
export function drawEdge(c, o = {}) {
  c.poly(MAP_EDGE, { fill: 'none', stroke: '#2b2b2b', strokeWidth: o.w || 2.4, strokeDasharray: '12 4 2 4', strokeLinejoin: 'round' });
  for (const [name, x, y, how] of CLOSURES) {
    if (!c.inView([x, y])) continue; const X = c.X(x), Y = c.Y(y);
    c.add(`<g><rect x="${X - 8}" y="${Y - 4}" width="16" height="8" fill="#fff" stroke="#b00020" stroke-width="1.2"/><path d="M${X - 8},${Y + 4} l4,-8 h4 l-4,8 Z M${X},${Y + 4} l4,-8 h4 l-4,8 Z" fill="#b00020"/></g>`);
    c.reserve(X - 9, Y - 5, 18, 10);
    if (o.labels) { const t = o.notes ? `${name}: ${how}` : name; if (o.auto) c.label([x, y], t, { size: o.size || 10, fill: '#7a0016', weight: 600, gap: 11, must: true }); else c.text([x, y], t, { size: o.size || 10, dx: 11, dy: 3.5, fill: '#7a0016', weight: 600 }); }
  }
}
export function gapLabels(c, o = {}) {
  for (const [id, label, x, y] of GAPS) { if (!c.inView([x, y])) continue; const lines = wrap(o.ids ? `${id} ${label}` : label, o.chars || 26); if (o.auto) { const w = Math.max(...lines.map((l) => l.length)) * 6.2, hh = lines.length * 13; const b = [c.X(x) - w / 2, c.Y(y) - 11, c.X(x) + w / 2, c.Y(y) - 11 + hh]; if (!c.free(b)) continue; c.boxes.push(b); }
    lines.forEach((l, i) => c.text([x, y], l, { size: o.size || 10.5, dy: i * (o.size ? o.size + 2 : 12.5), anchor: 'middle', fill: '#5b574d', weight: 600, italic: false, ls: 0.2 })); }
}
export function drawWater(c) {
  c.line(RIVER.line, { stroke: WATER, strokeWidth: RIVER.widthKm * c.s, strokeLinejoin: 'round', strokeLinecap: 'butt', opacity: 0.95 });
  for (const w of base.water) for (const r of w.rings) if (r.length > 2 && c.anyIn(r, 0.2)) c.poly(r, { fill: WATER, stroke: 'none' });
  for (const w of base.waterLines) if (w.k !== 'waterway=river' && c.anyIn(w.p)) c.line(w.p, { stroke: '#5f93bd', strokeWidth: 1.4, strokeDasharray: '5 3' });
}
export function drawPilotOutline(c, label = true) {
  c.poly(base.outline, { fill: 'none', stroke: '#3a3a3a', strokeWidth: 1.3, strokeDasharray: '7 4', opacity: 0.75 });
  if (label) c.text([0.25, -0.56], 'Built and baked pilot (dashed line)', { size: 10.5, fill: '#444', anchor: 'middle', dy: 13 });
}
export function drawDistricts(c, o = {}) {
  for (const d of DISTRICTS) {
    if (o.only && !o.only.includes(d.id)) continue;
    c.poly(d.poly, { fill: d.color, fillOpacity: o.fill ?? 0.13, stroke: d.color, strokeWidth: o.w ?? 2, strokeOpacity: 0.85, strokeLinejoin: 'round' });
  }
}
export function districtLabels(c, o = {}) {
  DISTRICTS.forEach((d, i) => { if (c.inView(d.label)) c.text(d.label, `${i + 1}. ${d.name}`, { size: o.size || 15, weight: 700, fill: d.color, anchor: 'middle', haloW: 4.5 }); });
}
export function drawBlocks(c, o = {}) {
  for (const b of BLOCKS) {
    if (o.only && !o.only.includes(b.d)) continue;
    const t = TIER[b.tier];
    for (const r of b.r) c.rectKm(r[0], r[1], r[2], r[3], { fill: t.fill, fillOpacity: o.opacity ?? 0.62, stroke: '#fff', strokeWidth: o.stroke ?? 0.8 });
  }
}
export function blockLabels(c, o = {}) {
  for (const b of BLOCKS) {
    if (o.only && !o.only.includes(b.d)) continue;
    const r = b.r[0]; const wpx = r[2] * c.s; const x = c.X(r[0]) + 4; let y = c.Y(r[1] + r[3]) + 13;
    c.textPx(x, y, b.id, { size: 11.5, weight: 700, fill: '#111', haloW: 3 }); c.reserve(x - 2, y - 11, 44, 13);
    if (o.names) {
      const chars = Math.max(9, Math.floor((Math.max(wpx, 90) - 6) / 5.6));
      const lines = wrap(b.name, chars).slice(0, 4);
      lines.forEach((l) => { y += 12.5; c.reserve(x - 2, y - 10.5, l.length * 5.9 + 6, 12.5); c.textPx(x, y, l, { size: 10.5, fill: b.nk === 'insp' ? INSP : REAL, italic: b.nk === 'insp', weight: b.nk === 'insp' ? 600 : 500, haloW: 3 }); });
    }
  }
}
const pilotKind = (r) => (r.c === 'trunk' || r.c === 'primary' || /Flyover|Tunnel|^Vikas Marg$/.test(r.n) ? 'fast' : r.c === 'secondary' ? 'city' : 'street');
export function drawPilotRoads(c, o = {}) {
  if (o.minor) for (const r of base.minor) if (c.anyIn(r.p)) c.line(r.p, { stroke: r.c === 'pedestrian' ? '#c7a56a' : '#b9b2a4', strokeWidth: o.minorW || 1, strokeLinecap: 'round', strokeDasharray: r.t ? '3 3' : 'none' });
  const k = o.scale || 1;
  for (const pass of ['street', 'city', 'fast']) for (const r of base.roads) {
    const kind = pilotKind(r); if (kind !== pass || !c.anyIn(r.p)) continue;
    const st = ROAD[kind];
    if (r.t) c.line(r.p, { stroke: st.c, strokeWidth: st.w * k * 0.9, strokeDasharray: '2 4', strokeLinecap: 'butt', opacity: 0.95 });
    else if (r.b && o.structures) { c.line(r.p, { stroke: '#222', strokeWidth: st.w * k + 2.6, strokeLinecap: 'butt' }); c.line(r.p, { stroke: st.c, strokeWidth: st.w * k, strokeLinecap: 'butt' }); }
    else c.line(r.p, { stroke: r.x ? '#c7a56a' : st.c, strokeWidth: st.w * k * (kind === 'fast' ? 1 : 0.8), strokeLinecap: 'round', opacity: kind === 'street' ? 0.8 : 1 });
  }
}
// step 3 (the stitch): once the final road map exists, the stage sheets draw its roads outside the pilot, not the sketch lines, so every sheet agrees with the final map.
// o.sketch forces the old sketch lines (the before and after sheet of the layout needs them).
const FINALNET = fs.existsSync(path.join(mapDir, 'roads/final_network.json')) ? JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/final_network.json'), 'utf8')) : null;
const FINALMETRO = fs.existsSync(path.join(mapDir, 'roads/metro.json')) ? JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/metro.json'), 'utf8')) : null;
const FKIND = { express: 'express', fast: 'ring', avenue: 'avenue', city: 'city', street: 'city', lane: 'city' };
export function drawOutRoads(c, o = {}) {
  const k = o.scale || 1;
  if (FINALNET && !o.sketch) { const out = FINALNET.pieces.filter((e) => e.src !== 'baked pilot' && (e.status === 'open' || e.status === 'drive' || e.status === 'closed') && (e.kind !== 'lane' || e.nameKind === 'invented') && c.anyIn(e.pts, 0.3));
    for (const pass of ['street', 'city', 'avenue', 'fast', 'express']) for (const e of out) { if ((e.kind === 'lane' ? 'street' : e.kind) !== pass) continue; const st = ROAD[e.status === 'closed' ? 'closed' : FKIND[e.kind]] || ROAD.city; const w = st.w * k * (e.kind === 'street' || e.kind === 'lane' ? 0.55 : e.oneway ? 0.7 : 1);
      if (e.level > 0 && o.structures) c.line(e.pts, { stroke: '#222', strokeWidth: w + 2.2 }); c.line(e.pts, { stroke: st.c, strokeWidth: w, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: e.status === 'closed' ? '6 4' : 'none' }); }
    return; }
  for (const r of ROADS) {
    if (!c.anyIn(r.p, 0.5)) continue;
    const st = ROAD[r.k];
    if (r.e && o.structures) c.line(r.p, { stroke: '#222', strokeWidth: st.w * k + 2.6 });
    c.line(r.p, { stroke: st.c, strokeWidth: st.w * k, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: r.k === 'closed' ? '6 4' : r.k === 'promenade' ? '2 5' : 'none' });
  }
}
export function drawRail(c, o = {}) {
  if (o.marksOnly) return railMarks(c, o);
  const all = [...base.rail.filter((r) => r.k === 'rail').map((r) => r.p), ...RAIL_OUT.map((r) => r.p)];
  const w = o.w || 1.5;
  for (const p of all) if (c.anyIn(p)) { c.line(p, { stroke: '#2f2f2f', strokeWidth: w }); c.line(p, { stroke: '#fbf8f1', strokeWidth: w * 0.45, strokeDasharray: '4 4' }); }
  if (!o.marks) return;
  railMarks(c, o);
}
function railMarks(c, o) {
  for (const [name, x, y, enter] of RAIL_STATIONS) { if (!c.inView([x, y])) continue; const X = c.X(x), Y = c.Y(y); const r = enter ? 6 : 3.5;
    c.add(`<rect x="${X - r}" y="${Y - r}" width="${2 * r}" height="${2 * r}" fill="${enter ? '#2f2f2f' : '#fff'}" stroke="#2f2f2f" stroke-width="1.5"/>`);
    c.reserve(X - r - 1, Y - r - 1, 2 * r + 2, 2 * r + 2);
    if (o.labels && (enter || o.all)) { if (o.auto) c.label([x, y], name, { size: o.size || 10.5, weight: enter ? 700 : 500, fill: '#1d1d1b', must: !!enter }); else c.text([x, y], name, { size: o.size || 10.5, dx: r + 4, dy: 4, weight: enter ? 700 : 500, fill: '#1d1d1b' }); } }
  for (const [name, x, y] of PHATAKS) { if (!c.inView([x, y])) continue; const X = c.X(x), Y = c.Y(y);
    c.add(`<path d="M${X - 6},${Y - 6} L${X + 6},${Y + 6} M${X - 6},${Y + 6} L${X + 6},${Y - 6}" stroke="#b00020" stroke-width="3"/><circle cx="${X}" cy="${Y}" r="8.5" fill="none" stroke="#b00020" stroke-width="1.5"/>`);
    c.reserve(X - 9, Y - 9, 18, 18);
    if (o.labels) { if (o.auto) c.label([x, y], name, { size: o.size || 10.5, weight: 700, italic: true, fill: INSP, gap: 12, must: true }); else c.text([x, y], name, { size: o.size || 10.5, dx: 12, dy: 4, weight: 700, italic: true, fill: INSP }); } }
  for (const [name, x, y, how] of RAIL_EXITS) { if (!c.inView([x, y], 0.2)) continue; const X = c.X(x), Y = c.Y(y);
    c.add(`<circle cx="${X}" cy="${Y}" r="6" fill="#fbf8f1" stroke="#2f2f2f" stroke-width="2"/><circle cx="${X}" cy="${Y}" r="2" fill="#2f2f2f"/>`);
    c.reserve(X - 7, Y - 7, 14, 14);
    if (o.exits) { const t = o.notes ? `${name}: ${how}` : name; if (o.auto) c.label([x, y], t, { size: o.size || 10, fill: '#333', weight: 600, must: true }); else c.text([x, y], t, { size: o.size || 10, dx: 9, dy: -7, fill: '#333', weight: 600 }); } }
}
export function drawMetro(c, o = {}) {
  if (FINALMETRO && !o.sketch) { // the Metro layer of the final map: real colours and levels, the Yellow Line in its tunnel past Qutub, the Rapid Metro loop as one chain
    if (!o.stationsOnly) for (const l of FINALMETRO.lines) { if (l.gatesOnly) continue; for (const s of l.stretches) { if (!c.anyIn(s.pts, 0.5)) continue; if (s.level === 'elevated') { c.line(s.pts, { stroke: '#fff', strokeWidth: (o.w || 3) + 2.4, strokeLinejoin: 'round' }); c.line(s.pts, { stroke: l.color, strokeWidth: o.w || 3, strokeLinejoin: 'round', opacity: l.skyline ? 0.55 : 1 }); } else c.line(s.pts, { stroke: l.color, strokeWidth: (o.w || 3) * 0.85, strokeDasharray: s.level === 'underground' ? '7 4' : 'none', strokeLinejoin: 'round', opacity: 0.95 }); } }
    if (o.stations !== false) for (const l of FINALMETRO.lines) for (const s of l.stations || []) { const [x, y] = s.at; if (!c.inView([x, y])) continue; const node = s.built || s.gate; c.circle([x, y], node ? (o.r || 4.2) : 2.6, { fill: s.built ? '#fff' : '#eee', stroke: l.color, strokeWidth: node ? 2.2 : 1.2 }); c.reserve(c.X(x) - 6, c.Y(y) - 6, 12, 12);
      if (o.names && (node || o.all)) { const st = { size: o.size || 10.5, fill: s.invented ? INSP : REAL, italic: !!s.invented, weight: 600 }; if (o.auto) c.label([x, y], s.name, { ...st, must: !!s.built }); else c.text([x, y], s.name, { ...st, dx: 7, dy: 3.5 }); } }
    return; }
  if (!o.stationsOnly) for (const l of METRO) {
    for (const s of l.segs) {
      if (!c.anyIn(s.p, 0.5)) continue;
      if (s.s === 'e') { c.line(s.p, { stroke: '#fff', strokeWidth: (o.w || 3) + 2.4, strokeLinejoin: 'round' }); c.line(s.p, { stroke: l.color, strokeWidth: o.w || 3, strokeLinejoin: 'round' }); }
      else c.line(s.p, { stroke: l.color, strokeWidth: (o.w || 3) * 0.85, strokeDasharray: '7 4', strokeLinejoin: 'round', opacity: 0.95 });
    }
  }
  if (o.stations !== false) for (const l of METRO) for (const [name, x, y, node, rn] of l.st) {
    if (!c.inView([x, y])) continue;
    c.circle([x, y], node ? (o.r || 4.2) : 2.6, { fill: node ? '#fff' : '#ddd', stroke: l.color, strokeWidth: node ? 2.2 : 1.2 });
    c.reserve(c.X(x) - 6, c.Y(y) - 6, 12, 12);
    if (o.names && (node || o.all)) { const st = { size: o.size || 10.5, fill: rn ? INSP : REAL, italic: !!rn, weight: 600 }; if (o.auto) c.label([x, y], name, { ...st, must: !!node }); else c.text([x, y], name, { ...st, dx: 7, dy: 3.5 }); }
  }
}
export function drawLandmarks(c, o = {}) {
  for (const [name, x, y, t, compass] of LANDMARKS) {
    if (!c.inView([x, y])) continue;
    if (o.heroOnly && !(t === 'hero' || compass)) continue;
    if (o.auto && / station$/.test(name)) continue; // the rail layer marks and names the stations
    const X = c.X(x), Y = c.Y(y);
    if (t === 'hero') c.add(`<path d="M${X},${Y - 7} L${X + 2},${Y - 2} L${X + 7},${Y - 2} L${X + 3},${Y + 1.5} L${X + 4.5},${Y + 7} L${X},${Y + 3.6} L${X - 4.5},${Y + 7} L${X - 3},${Y + 1.5} L${X - 7},${Y - 2} L${X - 2},${Y - 2} Z" fill="#c1121f" stroke="#fff" stroke-width="1"/>`);
    else if (t === 'dark') c.add(`<rect x="${X - 4.5}" y="${Y - 4.5}" width="9" height="9" transform="rotate(45 ${X} ${Y})" fill="#2b2d42" stroke="#fff" stroke-width="1"/>`);
    else if (t === 'sky') c.add(`<path d="M${X - 6},${Y + 4} L${X},${Y - 6} L${X + 6},${Y + 4} Z" fill="none" stroke="#777" stroke-width="1.6"/>`);
    else c.circle([x, y], 3.6, { fill: '#c1121f', stroke: '#fff', strokeWidth: 1 });
    c.reserve(X - 7, Y - 7, 14, 14);
    if (o.names !== false && o.auto) c.label([x, y], name, { size: o.size || 11, weight: t === 'hero' ? 700 : 500, fill: t === 'sky' ? '#666' : REAL, must: t === 'hero' || t === 'dark' });
    else if (o.names !== false) { const off = (o.offsets || {})[name] || [8, 4, 'start']; c.text([x, y], name, { size: o.size || 11, dx: off[0], dy: off[1], anchor: off[2] || 'start', weight: t === 'hero' ? 700 : 500, fill: t === 'sky' ? '#666' : REAL }); }
  }
}
export function drawSightlines(c) {
  for (const [a, b2] of SIGHTLINES) if (c.inView(a, 0.5) || c.inView(b2, 0.5)) {
    c.line([a, b2], { stroke: '#c1121f', strokeWidth: 1.6, strokeDasharray: '2 4', opacity: 0.9 });
    const ang = Math.atan2(-(b2[1] - a[1]), b2[0] - a[0]); const X = c.X(b2[0]), Y = c.Y(b2[1]);
    c.add(`<path d="M${X},${Y} L${(X - 9 * Math.cos(ang - 0.4)).toFixed(1)},${(Y - 9 * Math.sin(ang - 0.4)).toFixed(1)} L${(X - 9 * Math.cos(ang + 0.4)).toFixed(1)},${(Y - 9 * Math.sin(ang + 0.4)).toFixed(1)} Z" fill="#c1121f"/>`);
  }
}
export function drawHeights(c, o = {}) {
  for (const [name, x, y, h0, src] of HEIGHTS) {
    if (!c.inView([x, y])) continue;
    const h = src === 'est' ? h0 : Math.round(groundAt([x, y]));
    const X = c.X(x), Y = c.Y(y);
    c.add(`<path d="M${X - 5},${Y + 4} L${X},${Y - 5} L${X + 5},${Y + 4} Z" fill="${rampCss(h)}" stroke="#333" stroke-width="1"/>`);
    const t = `${h} m${src === 'est' ? '*' : ''}${o.names === false ? '' : ' ' + name}`; c.reserve(X - 6, Y - 6, 12, 11);
    if (o.auto) c.label([x, y], t, { size: o.size || 10.5, fill: '#3b2f2f', weight: 600 }); else c.text([x, y], t, { size: o.size || 10.5, dx: 8, dy: 4, fill: '#3b2f2f', weight: 600 });
  }
}
export function drawStructures(c, o = {}) {
  for (const s of base.structures) {
    if (!c.inView(s.at) || s.len < (o.minLen || 150)) continue;
    const X = c.X(s.at[0]), Y = c.Y(s.at[1]);
    if (s.k === 'deck') c.add(`<rect x="${X - 6}" y="${Y - 3}" width="12" height="6" fill="#222" stroke="#fff" stroke-width="0.8"/>`);
    else c.add(`<path d="M${X - 6},${Y + 4} a6,6 0 0 1 12,0 Z" fill="${s.k === 'tunnel' ? '#222' : '#777'}" stroke="#fff" stroke-width="0.8"/>`);
    c.reserve(X - 7, Y - 5, 14, 10);
    if (o.labels) { const t = `${s.k === 'deck' ? '+' + s.up.toFixed(1) : '-' + s.down.toFixed(1)} m`; if (o.auto) c.label(s.at, t, { size: 9.5, fill: '#111', weight: 600 }); else c.text(s.at, t, { size: 9.5, dx: 8, dy: 3, fill: '#111', weight: 600 }); }
  }
  for (const [name, x, y, k, note] of STRUCTS_OUT) {
    if (!c.inView([x, y])) continue;
    const X = c.X(x), Y = c.Y(y);
    if (k === 'tun') c.add(`<path d="M${X - 6},${Y + 4} a6,6 0 0 1 12,0 Z" fill="#222" stroke="#fff" stroke-width="0.8"/>`);
    else c.add(`<rect x="${X - 6}" y="${Y - 3}" width="12" height="6" fill="${k === 'bridge' ? '#555' : '#222'}" stroke="#fff" stroke-width="0.8"/>`);
    c.reserve(X - 7, Y - 5, 14, 10);
    if (o.labels) { const t = o.notes ? `${name}: ${note}` : name; if (o.auto) c.label([x, y], t, { size: 9.5, fill: '#111', weight: 600, must: true }); else c.text([x, y], t, { size: 9.5, dx: 8, dy: 3, fill: '#111', weight: 600 }); }
  }
  if (o.fob) for (const f of base.footBridges) if (c.inView(f.at)) c.add(`<path d="M${c.X(f.at[0]) - 4},${c.Y(f.at[1])} h8 M${c.X(f.at[0])},${c.Y(f.at[1]) - 4} v8" stroke="#00695c" stroke-width="2"/>`);
}
const HY = { ghat: '#1565c0', drain: '#5f93bd', pond: '#1e88e5', baoli: '#283593', canal: '#42a5f5', flood: '#0d47a1', danger: '#b71c1c' };
export function drawHydro(c, o = {}) {
  for (const [name, x, y, k, note] of HYDRO) {
    if (!c.inView([x, y])) continue;
    const X = c.X(x), Y = c.Y(y);
    if (k === 'flood' || k === 'danger') c.add(`<path d="M${X},${Y - 7} C${X + 6},${Y} ${X + 5},${Y + 6} ${X},${Y + 6} C${X - 5},${Y + 6} ${X - 6},${Y} ${X},${Y - 7} Z" fill="${HY[k]}" stroke="#fff" stroke-width="1"/>`);
    else c.add(`<path d="M${X - 6},${Y} q3,-4 6,0 t6,0" fill="none" stroke="${HY[k]}" stroke-width="2.2"/>`);
    c.reserve(X - 7, Y - 8, 14, 15);
    if (o.labels !== false) { const t = o.notes ? `${name}: ${note}` : name; if (o.auto) c.label([x, y], t, { size: o.size || 9.5, fill: HY[k], weight: 600, must: k === 'flood' }); else c.text([x, y], t, { size: o.size || 9.5, dx: 9, dy: 3.5, fill: HY[k], weight: 600 }); }
  }
}
export function drawBeats(c, o = {}) {
  for (const [road, x, y, what] of BEATS) { if (!c.inView([x, y])) continue; c.circle([x, y], 3, { fill: '#fff', stroke: '#b03a2e', strokeWidth: 1.6 }); if (o.labels && o.auto) c.label([x, y], what, { size: 9.5, fill: '#5a2a22', gap: 6 }); else if (o.labels) c.text([x, y], what, { size: 9.5, dx: 6, dy: 3, fill: '#5a2a22' }); }
}
export function roadNames(c, list, o = {}) {
  // list: [name, x, y, rotation, anchor]
  for (const [n, x, y, rot = 0, anchor = 'middle'] of list) if (c.inView([x, y])) c.text([x, y], n, { size: o.size || 10.5, fill: o.fill || '#4a4a4a', italic: false, anchor, rot, weight: 500, ls: 0.3 });
}
export function scaleBar(c, x, y, km = 2) {
  const w = km * c.s;
  c.rectPx(x, y, w / 2, 6, { fill: '#222' }); c.rectPx(x + w / 2, y, w / 2, 6, { fill: '#fff', stroke: '#222', strokeWidth: 1 });
  c.textPx(x, y - 5, '0', { size: 11, halo: false }); c.textPx(x + w / 2, y - 5, `${km / 2} km`, { size: 11, anchor: 'middle', halo: false }); c.textPx(x + w, y - 5, `${km} km`, { size: 11, anchor: 'middle', halo: false });
}
export function northArrow(c, x, y) {
  c.add(`<path d="M${x},${y - 22} L${x + 9},${y + 8} L${x},${y + 2} L${x - 9},${y + 8} Z" fill="#222"/>`); c.textPx(x, y - 28, 'N', { size: 15, weight: 700, anchor: 'middle', halo: false });
}
export function tileGrid(c, o = {}) {
  const [x0, y0, x1, y1] = c.v;
  for (let x = Math.ceil(x0 * 4) / 4; x <= x1; x += 0.25) c.line([[x, y0], [x, y1]], { stroke: '#000', strokeWidth: 0.4, opacity: o.opacity || 0.12 });
  for (let y = Math.ceil(y0 * 4) / 4; y <= y1; y += 0.25) c.line([[x0, y], [x1, y]], { stroke: '#000', strokeWidth: 0.4, opacity: o.opacity || 0.12 });
}
export { Canvas, INSP, REAL, TIER, DISTRICTS, BLOCKS, METRO, LANDMARKS, MAP_EDGE, GAPS, CLOSURES, GAPCOLOR, HEIGHTS, RAIL_EXITS, PHATAKS, RAIL_STATIONS };
