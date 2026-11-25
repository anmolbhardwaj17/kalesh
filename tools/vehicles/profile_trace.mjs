#!/usr/bin/env node
// Body profile trace (P2-339). Reads the pixel picks in harness/design/reference/cars/<body>/trace.json and the dimension
// sheet in game/data/vehicles/platform/bodies/<body>.json, turns the picks into the side and front profiles in metres
// (tools/vehicles/profile_trace_lib.mjs), and with --write puts into the body file: `profile`, the loft profile the loft
// kit builds a skin from (loftProfile: the traced points plus the hand set `loft` block of trace.json), `traced` (the
// traced lines, the front section and outlines, 15 stations), `arches`, `cuts.side_z_y` and `trace` (with the traced
// outlines in metres that tools/vehicles/audit.mjs lays the loft over). It draws the profiles back over the photos with
// every marked point's miss: harness/reports/cars/<body>/trace_side.jpg, trace_front.jpg and trace_report.json.
//   node tools/vehicles/profile_trace.mjs <body> [--write] [--photos <dir>]
// The photos are the owner's and never enter git: the default folder is harness/design/reference/owner/cars/<body>/ of
// the main checkout (found through git's common dir, so it works from a worktree too).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { traceSide, traceFront, sideBack, sideProject, frontProject, frontBack, circle3, loftProfile, sideOutline } from './profile_trace_lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = process.argv.slice(2);
const body = args.find((a) => !a.startsWith('--'));
if (!body) { console.error('usage: node tools/vehicles/profile_trace.mjs <body> [--write] [--photos <dir>]'); process.exit(2); }
const write = args.includes('--write');
const pi = args.indexOf('--photos');
const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const MAIN = path.resolve(ROOT, common, '..');
const PHOTOS = pi >= 0 ? path.resolve(args[pi + 1]) : path.join(MAIN, 'harness/design/reference/owner/cars', body);
const TRACE = path.join(ROOT, 'harness/design/reference/cars', body, 'trace.json');
const BODY = path.join(ROOT, 'game/data/vehicles/platform/bodies', `${body}.json`);
const OUT = path.join(ROOT, 'harness/reports/cars', body);

const trace = JSON.parse(fs.readFileSync(TRACE, 'utf8'));
const bodyFile = JSON.parse(fs.readFileSync(BODY, 'utf8'));
const sh = bodyFile.sheet;
const sheet = { length_m: sh.length_m.value, width_m: sh.width_m.value, wheelbase_m: sh.wheelbase_m.value };
const side = traceSide(trace, sheet);
const front = traceFront(trace, sheet, side.points);
const P = side.points;
const r3 = (x) => Math.round(x * 1000) / 1000;
const zy = (n) => [r3(P[n].z), r3(P[n].y)];

// ---- the profile in the loft schema ----
const arch = (f, t, a, lip) => {
  const c = circle3(P[f], P[t], P[a]);
  return { centre: [r3(c.z), r3(c.y)], radius_outer_m: r3(c.r), lip_m: lip, radius_opening_m: r3(c.r - lip), from: [f, t, a] };
};
const LIP = 0.08; // the black arch cladding, 11 to 12 px on 04 at 141 px/m
const arches = { front: arch('arch_f_fore', 'arch_f_top', 'arch_f_aft', LIP), rear: arch('arch_r_fore', 'arch_r_top', 'arch_r_aft', LIP) };
const sideLines = {
  top: ['bonnet_front', 'bonnet_axle', 'cowl', 'roof_front', 'roof_mid', 'spoiler_tip'].map(zy),
  nose: ['bonnet_front', 'lamp_front', 'nose_tip', 'chin'].map(zy),
  tail: ['spoiler_tip', 'tail_lamp', 'tail_tip', 'rear_bottom'].map(zy),
  bottom: ['chin', 'arch_f_fore', 'arch_f_aft', 'sill_f', 'sill_r', 'arch_r_fore', 'arch_r_aft', 'rear_bottom'].map(zy),
  belt: ['cowl', 'belt_a', 'belt_b', 'belt_c'].map(zy),
  window_top_at_b: zy('dlo_top_b'),
  rail_top_at_b: zy('rail_top_mid'),
};
const F = front.points;
const fr = (n) => [r3(F[n].hw), r3(F[n].y)];
const frontSection = ['bumper_corner', 'widest', 'lamp_out', 'shoulder', 'a_base', 'roof_corner'].map(fr);
const lean = Math.atan2(F.a_base.hw - F.roof_corner.hw, F.roof_corner.y - F.a_base.y) * 180 / Math.PI;

// outlines on the front photo -> [half width, height] metres (left half of the image; mirrored on the car)
const outlines = {};
for (const [n, o] of Object.entries(trace.front_outlines_px || {})) {
  if (n.startsWith('_')) continue;
  outlines[n] = o.pts.map(([u, v]) => { const b = frontBack(front.cam, u, v, o.depth); return [r3(b.hw), r3(b.y)]; });
}

// shut lines and small features from one side photo -> [z, y] metres
const cuts = {};
if (trace.side_cuts) {
  const cam = side.cams[trace.side_cuts.photo];
  for (const [n, line] of Object.entries(trace.side_cuts.lines)) cuts[n] = line.map(([u, v]) => { const b = sideBack(cam, [u, v, 0]); return [r3(b.z), r3(b.y)]; });
}

// stations: one section per z from the side lines and the hand set plan lines (trace.json `loft.plan`, `loft.plan_body`)
const interp = (line, z) => {
  const pts = [...line].sort((a, b) => a[0] - b[0]);
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) { const [z0, y0] = pts[i - 1], [z1, y1] = pts[i]; return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0); }
  return pts[pts.length - 1][1];
};
const ends = (line) => line.map(([z, w]) => [z === 'zf' ? P.nose_tip.z : z === 'zr' ? P.tail_tip.z : z, w]);
const top = { body: trace.loft.plan_body, ...Object.fromEntries(Object.entries(trace.loft.plan).map(([n, l]) => [n, ends(l)])) };
const upperNose = sideLines.nose.slice(0, 3), lowerNose = sideLines.nose.slice(2);
const upperTail = sideLines.tail.slice(0, 3), lowerTail = sideLines.tail.slice(2);
const zs = [P.nose_tip.z + 0.04, P.lamp_front.z, P.bonnet_front.z, -sheet.wheelbase_m / 2, P.arch_f_aft.z, P.cowl.z, P.belt_a.z, P.roof_front.z, P.roof_mid.z, P.belt_c.z, sheet.wheelbase_m / 2, P.arch_r_aft.z, P.spoiler_tip.z, P.tail_lamp.z, P.tail_tip.z - 0.04];
const stations = zs.sort((a, b) => a - b).map((z) => {
  const yTop = z < P.bonnet_front.z ? interp(upperNose, z) : z > P.spoiler_tip.z ? interp(upperTail, z) : interp(sideLines.top, z);
  const yBot = z < P.chin.z ? interp(lowerNose, z) : z > P.rear_bottom.z ? interp(lowerTail, z) : interp(sideLines.bottom.filter((p, i) => ![1, 2, 5, 6].includes(i)), z); // the arch lip points are cut-outs, not the bottom
  const cabin = z >= P.cowl.z && z <= P.spoiler_tip.z;
  const s = { z: r3(z), y_bottom: r3(yBot), y_top: r3(yTop), y_belt: cabin ? r3(interp(sideLines.belt, z)) : null };
  for (const [n, line] of Object.entries(top)) if (Array.isArray(line)) s[`hw_${n}`] = r3(interp(line, z));
  s.lean_deg = cabin ? r3(lean) : null;
  return s;
});

// ---- report ----
const sideMax = Math.max(...side.checks.map((c) => c.share));
const frontMax = Math.max(...front.checks.map((c) => c.share));
const derived = {
  front_overhang_m: r3(-sheet.wheelbase_m / 2 - P.nose_tip.z),
  rear_overhang_m: r3(P.tail_tip.z - sheet.wheelbase_m / 2),
  traced_length_m: r3(P.tail_tip.z - P.nose_tip.z),
  roof_m: r3(P.roof_mid.y),
  rails_top_m: r3(P.rail_top_mid.y),
  sill_m: r3((P.sill_f.y + P.sill_r.y) / 2),
  belt_at_b_m: r3(P.belt_b.y),
  arch_front_centre_z_m: arches.front.centre[0],
  arch_rear_centre_z_m: arches.rear.centre[0],
  front_lean_deg: r3(lean),
  front_half_widths_m: Object.fromEntries(Object.entries(F).map(([n, p]) => [n, r3(p.hw)])),
};
const report = {
  body, date: new Date().toISOString().slice(0, 10), photos: PHOTOS.replace(MAIN, '<main checkout>'),
  cameras: Object.fromEntries(Object.entries(side.cams).map(([f, c]) => [f, { px_per_m_at_hubs: r3(c.s0), distance_m: r3(c.D), camera_height_m: r3(c.hc), level_deg: r3((c.ang * 180) / Math.PI), plain_length_m: r3(c.plainLength) }])),
  front_camera: { px_per_m_at_plate: r3(front.cam.s0), distance_m: r3(front.cam.D), camera_height_m: r3(front.cam.hc), offset_right_m: r3(front.cam.xo), height_refs: front.cam.refMiss.map((r) => ({ name: r.name, side_y: r3(r.y), front_y: r3(r.got), miss_m: r3(r.got - r.y) })) },
  side_max_share: sideMax, front_max_share: frontMax, limit_share: 0.02, pass: sideMax <= 0.02 && frontMax <= 0.02,
  derived, side_checks: side.checks, front_checks: front.checks,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'trace_report.json'), JSON.stringify(report, null, 1) + '\n');

// JSON with arrays of plain values (and arrays of such arrays) on one line, objects one key per line
function compact(text) {
  let prev;
  do { prev = text; text = text.replace(/\[\s*([^\[\]{}]*?)\s*\]/g, (m, inner) => (inner.includes('\n') ? `[${inner.split(/,\s*\n\s*/).join(', ').trim()}]` : m)); } while (text !== prev);
  return text.replace(/\[\s*((?:\[[^\[\]{}\n]*\],?\s*)+)\]/g, (m, inner) => `[${inner.split(/\],\s*\n\s*\[/).join('], [').trim()}]`);
}

// ---- overlays ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
async function overlay(file, width, svgFor) {
  const src = path.join(PHOTOS, file);
  const meta = await sharp(src).metadata();
  const sc = width / meta.width;
  const h = Math.round(meta.height * sc);
  const base = await sharp(src).resize(width, h).flatten({ background: '#000' }).toBuffer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}">${svgFor(sc)}</svg>`;
  return { buf: await sharp(base).composite([{ input: Buffer.from(svg) }]).png().toBuffer(), w: width, h };
}
const poly = (pts, sc, col, wdt = 2, close = false) => `<polyline points="${pts.map(([u, v]) => `${(u * sc).toFixed(1)},${(v * sc).toFixed(1)}`).join(' ')}${close ? ` ${(pts[0][0] * sc).toFixed(1)},${(pts[0][1] * sc).toFixed(1)}` : ''}" fill="none" stroke="${col}" stroke-width="${wdt}" stroke-linejoin="round"/>`;
const label = (x, y, t, col = '#fff', size = 13) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="Helvetica, Arial" font-size="${size}" fill="${col}" stroke="#000" stroke-width="3" paint-order="stroke">${esc(t)}</text>`;
const marks = (checks, sc) => checks.map((c, i) => {
  const [pu, pv] = c.pick, [du, dv] = c.drawn;
  const off = i % 2 ? -10 : 18;
  return `<line x1="${(pu * sc - 6).toFixed(1)}" y1="${(pv * sc).toFixed(1)}" x2="${(pu * sc + 6).toFixed(1)}" y2="${(pv * sc).toFixed(1)}" stroke="#ff3030" stroke-width="2"/><line x1="${(pu * sc).toFixed(1)}" y1="${(pv * sc - 6).toFixed(1)}" x2="${(pu * sc).toFixed(1)}" y2="${(pv * sc + 6).toFixed(1)}" stroke="#ff3030" stroke-width="2"/>`
    + `<circle cx="${(du * sc).toFixed(1)}" cy="${(dv * sc).toFixed(1)}" r="5" fill="none" stroke="#00ff90" stroke-width="2"/>`
    + label(du * sc + 7, dv * sc + off, `${i + 1} ${c.point} ${(c.share * 100).toFixed(1)}%`, '#fffa', 12);
}).join('');

function sideSvg(file) {
  const cam = side.cams[file];
  const pts = trace.side_photos[file].points;
  const pr = (n) => sideProject(cam, P[n], pts[n] ? pts[n][2] : 0);
  const arc = (a, from, to) => {
    const c = { z: a.centre[0], y: a.centre[1] };
    // angles in [-pi/2, 3pi/2), so the sweep between the two lip points runs over the top (+pi/2), never under the wheel
    const ang = (p) => { const a = Math.atan2(p.y - c.y, p.z - c.z); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; };
    const a0 = ang(P[from]), a1 = ang(P[to]);
    const out = [];
    for (let i = 0; i <= 24; i++) { const t = a0 + ((a1 - a0) * i) / 24; out.push(sideProject(cam, { z: c.z + a.radius_outer_m * Math.cos(t), y: c.y + a.radius_outer_m * Math.sin(t) }, 0)); }
    return out;
  };
  const outline = [
    ...['chin', 'nose_tip', 'lamp_front', 'bonnet_front', 'bonnet_axle', 'cowl', 'roof_front', 'roof_mid', 'spoiler_tip', 'tail_lamp', 'tail_tip', 'rear_bottom', 'arch_r_aft'].map(pr),
    ...arc(arches.rear, 'arch_r_aft', 'arch_r_fore'), pr('sill_r'), pr('sill_f'), ...arc(arches.front, 'arch_f_aft', 'arch_f_fore'), pr('chin'),
  ];
  const checks = side.checks.filter((c) => c.photo === file);
  const max = Math.max(...checks.map((c) => c.share));
  const cutLines = trace.side_cuts && trace.side_cuts.photo === file ? Object.values(cuts).map((l) => l.map(([z, y2]) => sideProject(cam, { z, y: y2 }, 0))) : [];
  // the loft profile's side lines (the skin the loft kit builds), dashed orange; the end faces close top and bottom
  const lp = loftProfile(P, trace.loft).side;
  // each point drawn at the silhouette depth of the traced points it lies between (the roof edge sits 0.2 m in, the
  // bumper tips 0.45 m), so it lands where the cyan outline's own points do
  const dz = (names) => names.filter((n) => pts[n]).map((n) => [P[n].z, pts[n][2]]).sort((a, b) => a[0] - b[0]);
  const upper = dz(['nose_tip', 'lamp_front', 'bonnet_front', 'bonnet_axle', 'cowl', 'roof_front', 'roof_mid', 'spoiler_tip', 'tail_lamp', 'tail_tip']);
  const lower = dz(['nose_tip', 'chin', 'arch_f_fore', 'sill_f', 'sill_r', 'arch_r_aft', 'rear_bottom', 'tail_tip']);
  const dAt = (tab, z) => { if (z <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (z <= tab[i][0]) return tab[i - 1][1] + ((tab[i][1] - tab[i - 1][1]) * (z - tab[i - 1][0])) / (tab[i][0] - tab[i - 1][0]); return tab[tab.length - 1][1]; };
  const lpts = (line, tab) => line.map(([z, y2]) => sideProject(cam, { z, y: y2 }, tab ? dAt(tab, z) : 0));
  const loftSvg = (sc) => [['top', upper], ['bottom', lower], ['nose', upper], ['tail', upper], ['shoulder', null]].map(([k, tab]) => poly(lpts(lp[k], tab), sc, '#ff8a00', 1.5).replace('/>', ' stroke-dasharray="5 3"/>')).join('');
  return (sc) => poly(outline, sc, '#00e5ff', 2.5) + loftSvg(sc) + cutLines.map((l) => poly(l, sc, '#ff40ff', 1.5)).join('') + poly(['cowl', 'belt_a', 'belt_b', 'belt_c'].map(pr), sc, '#ffd000', 2) + marks(checks, sc)
    + label(10, 22, `${file}: traced side profile (cyan, belt yellow, shut lines magenta) from both side photos, projected back; the loft profile dashed orange. Green circle: profile point; red cross: photo pick.`, '#fff', 14)
    + label(10, 42, `scale ${cam.s0.toFixed(1)} px/m at the hubs (wheelbase ${sheet.wheelbase_m} m), camera ${cam.D.toFixed(1)} m off the side, ${cam.hc.toFixed(2)} m high. ${checks.length} marked points, max miss ${(max * 100).toFixed(2)}% of the ${sheet.length_m} m length (limit 2%).`, '#fff', 14);
}

function frontSvg() {
  const fp = trace.front_photo;
  const sec = ['bumper_corner', 'widest', 'lamp_out', 'shoulder', 'a_base', 'roof_corner'];
  const R = sec.map((n) => frontProject(front.cam, F[n], fp.points[n][3], 1));
  const L = [...sec].reverse().map((n) => frontProject(front.cam, F[n], fp.points[n][3], -1));
  const outl = Object.entries(trace.front_outlines_px || {}).filter(([n]) => !n.startsWith('_')).flatMap(([n, o]) =>
    [-1, 1].map((s) => outlines[n].map((p) => frontProject(front.cam, { hw: p[0], y: p[1] }, o.depth, s))));
  const max = Math.max(...front.checks.map((c) => c.share));
  const maxW = Math.max(...front.checks.map((c) => c.shareOfWidth));
  return (sc) => poly([...R, ...L], sc, '#00e5ff', 2.5, true) + outl.map((o) => poly(o, sc, '#ffd000', 1.5, true)).join('') + marks(front.checks, sc)
    + label(10, 22, `${fp.file}: traced front section (cyan; one half width per height, mirrored) and lamp, grille and plate outlines (yellow).`, '#fff', 14)
    + label(10, 42, `scale ${front.cam.s0.toFixed(1)} px/m at the plate, camera ${front.cam.D.toFixed(1)} m off, ${front.cam.hc.toFixed(2)} m high (fit to ground and 4 side heights). 12 marked points, max miss ${(max * 100).toFixed(2)}% of length, ${(maxW * 100).toFixed(2)}% of width.`, '#fff', 14);
}

const PROFILE_DOC = `The loft profile (schema: harness/design/VEHICLE_PLATFORM.md section 8, game/vehicles/platform/body/loft_profile.gd), written by tools/vehicles/profile_trace_lib.mjs loftProfile from the traced points (top line through lamp_front, bonnet, cowl, roof and spoiler to the tail lamp; bottom line under the arches; the cabin belt) and the hand set loft block of harness/design/reference/cars/${body}/trace.json (vertical end faces at the nose and tail tips, the shoulder crease and swage heights, plan lines, leans, crowns, radii). Build and audit: node tools/vehicles/audit.mjs ${body}.`;
const TRACED_DOC = 'The traced lines as picked (P2-339): side [z, y] lines (top runs bonnet front to spoiler tip; nose and tail close the raked ends; bottom with the arch lip points; belt is the window line), the widest front section as [half width, y] with the greenhouse lean, the lamp, grille and plate outlines on the front face, the hand set plan half widths (trace.json `loft.plan`, `loft.plan_body`) and 15 stations sampled from them.';
const files = Object.keys(trace.side_photos);
const shots = [];
for (const f of files) shots.push(await overlay(f, 1500, sideSvg(f)));
const H = shots.reduce((a, s) => a + s.h, 0);
let y = 0;
const comp = shots.map((s) => { const c = { input: s.buf, top: y, left: 0 }; y += s.h; return c; });
await sharp({ create: { width: 1500, height: H, channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 85 }).toFile(path.join(OUT, 'trace_side.jpg'));
const fo = await overlay(trace.front_photo.file, 1500, frontSvg());
await sharp(fo.buf).jpeg({ quality: 85 }).toFile(path.join(OUT, 'trace_front.jpg'));

if (write) {
  const { _doc: tracedDoc } = bodyFile.traced || {};
  bodyFile.profile = { _doc: PROFILE_DOC, ...loftProfile(P, trace.loft) };
  bodyFile.traced = { _doc: tracedDoc || TRACED_DOC, side: sideLines, front: { section_hw_y: frontSection, lean_deg: r3(lean), outlines_hw_y: outlines, mirror_out_hw_y: fr('mirror_out') }, plan_hw: top, stations };
  bodyFile.arches = arches;
  bodyFile.cuts = { ...(bodyFile.cuts || {}), side_z_y: cuts };
  // the traced outlines in metres (arches filled: the loft skin is whole until the panel cutter): side [z, y], front
  // [x, y] both halves of the front section without the lamp edge, top [z, half width] the plan outline
  const fsec = ['bumper_corner', 'widest', 'shoulder', 'a_base', 'roof_corner'].map(fr);
  const outline = { side: sideOutline(P), front: [...fsec, ...fsec.slice().reverse().map(([w, y2]) => [-w, y2])], top: top.body };
  bodyFile.trace = { tool: 'node tools/vehicles/profile_trace.mjs ' + body + ' --write', picks: path.relative(ROOT, TRACE), report: path.relative(ROOT, path.join(OUT, 'trace_report.json')), derived, outline };
  fs.writeFileSync(BODY, compact(JSON.stringify(bodyFile, null, 2)) + '\n');
}
console.log(`side: ${side.checks.length} marks, max miss ${(sideMax * 100).toFixed(2)}% of length; front: ${front.checks.length} marks, max ${(frontMax * 100).toFixed(2)}%`);
console.log(`derived: ${JSON.stringify({ ...derived, front_half_widths_m: undefined })}`);
console.log(`wrote ${path.relative(ROOT, OUT)}/trace_side.jpg, trace_front.jpg, trace_report.json${write ? `; ${path.relative(ROOT, BODY)} profile` : ''}`);
process.exit(report.pass ? 0 : 1);
