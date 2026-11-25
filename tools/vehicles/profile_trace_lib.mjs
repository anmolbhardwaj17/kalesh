// Profile trace math (P2-339): turns pixel picks on square-on reference photos into a car's side and front profiles in
// metres, and projects the profiles back onto the photos to measure how well they sit. Pure; the CLI with the drawing is
// tools/vehicles/profile_trace.mjs, the picks are harness/design/reference/cars/<body>/trace.json.
//
// Camera: a level pinhole with its axis through the image centre. For a side photo the two hub centres (depth 0) give
// s0, the pixels per metre on the hub plane; a point at depth d behind that plane shrinks by D / (D + d). D is solved so
// the nose and tail tips (each with its own depth) are the sheet length apart. The ground row under the hubs gives the
// camera height. For a front photo the number plate (depth 0, known width) gives s0 and the widest body point (its
// depth given) gives D from the sheet width.
// Frame of the result: metres, front -Z, origin on the ground at mid wheelbase on the centre line, y up. Side points are
// {z, y}; front points are {hw, y} (half width from the centre line).

const k = (d, D) => 1 + d / D;

// rotate [u, v] about pivot by angle a (radians)
function rot([u, v], [pu, pv], a) {
  const c = Math.cos(a), s = Math.sin(a), du = u - pu, dv = v - pv;
  return [pu + du * c - dv * s, pv + du * s + dv * c];
}

function bisect(f, lo, hi) {
  let flo = f(lo);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2, fm = f(mid);
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
  }
  return (lo + hi) / 2;
}

// sheet: {length_m, wheelbase_m}; photo: one entry of trace.side_photos
export function sideCamera(photo, sheet) {
  const pivot = photo.hub_front;
  const a = -Math.atan2(photo.hub_rear[1] - photo.hub_front[1], photo.hub_rear[0] - photo.hub_front[0]);
  // level so the rear hub is on the front hub's row; for a car facing right the hub vector points to -u, angle near pi
  const ang = Math.abs(a) > Math.PI / 2 ? (a > 0 ? a - Math.PI : a + Math.PI) : a;
  const L = (p) => rot(p, pivot, ang);
  const hf = L(photo.hub_front), hr = L(photo.hub_rear);
  const dir = Math.sign(hr[0] - hf[0]);
  const s0 = Math.abs(hr[0] - hf[0]) / sheet.wheelbase_m;
  const [w, h] = photo.size;
  const up = w / 2, vp = h / 2;
  const n = photo.points.nose_tip, t = photo.points.tail_tip;
  const nl = L(n), tl = L(t);
  const lenAt = (D) => Math.abs((tl[0] - up) * k(t[2], D) - (nl[0] - up) * k(n[2], D)) / s0;
  const plain = lenAt(1e9);
  let D = Infinity;
  if (plain < sheet.length_m) D = bisect((x) => lenAt(x) - sheet.length_m, 0.3, 1e6);
  const groundV = L([photo.hub_front[0], photo.ground_v])[1];
  const hc = (groundV - vp) / s0;
  return { ang, pivot, dir, s0, up, vp, hc, D, hf, plainLength: plain, wheelbase: sheet.wheelbase_m, size: photo.size };
}

export function sideBack(cam, [u, v, d]) {
  const [lu, lv] = rot([u, v], cam.pivot, cam.ang);
  const kk = cam.D === Infinity ? 1 : k(d, cam.D);
  const X = ((lu - cam.up) * kk) / cam.s0, Xh = (cam.hf[0] - cam.up) / cam.s0;
  const behind = (X - Xh) * cam.dir;
  return { z: -cam.wheelbase / 2 + behind, y: cam.hc + ((cam.vp - lv) * kk) / cam.s0 };
}

export function sideProject(cam, { z, y }, d) {
  const kk = cam.D === Infinity ? 1 : k(d, cam.D);
  const Xh = (cam.hf[0] - cam.up) / cam.s0;
  const X = Xh + (z + cam.wheelbase / 2) * cam.dir;
  const lu = cam.up + (X * cam.s0) / kk, lv = cam.vp - ((y - cam.hc) * cam.s0) / kk;
  return rot([lu, lv], cam.pivot, -cam.ang);
}

// metres per pixel of a side photo at depth d (for turning a pixel miss into metres)
export const sideMpp = (cam, d) => (cam.D === Infinity ? 1 : k(d, cam.D)) / cam.s0;

// fp: trace.front_photo; sheet: {width_m}; refs: [{v, d, y}] rows of known height (the ground and points whose height
// the side trace gives); with two or more the camera height and its principal row are a least squares fit, else the
// camera axis is taken as level through the image centre. The camera may sit xo metres right of the centre line (solved
// from how far the deep points shift sideways against the plate); the plate centre stays the image centre column.
export function frontCamera(fp, sheet, refs = []) {
  const s0 = (fp.plate.u[1] - fp.plate.u[0]) / fp.plate.width_m;
  const uc = (fp.plate.u[0] + fp.plate.u[1]) / 2;
  const [w, h] = fp.size;
  const [ul, ur, , dw] = fp.points[fp.widest_name];
  const plain = (ur - ul) / s0;
  const D = plain < sheet.width_m ? dw / (sheet.width_m / plain - 1) : Infinity;
  const K = (d) => (D === Infinity ? 1 : k(d, D));
  // lateral offset: mid of a pair = uc + xo * s0 * (1 - 1 / k); least squares over the pairs
  let num = 0, den = 0;
  for (const [a, b, , d] of Object.values(fp.points)) {
    const g = s0 * (1 - 1 / K(d));
    num += ((a + b) / 2 - uc) * g; den += g * g;
  }
  const xo = den > 0 ? num / den : 0;
  const kg = K(fp.ground.depth);
  let vp = h / 2;
  let hc = ((fp.ground.v - vp) * kg) / s0;
  // Y = hc + (vp - v) k / s0  =>  Y + v k / s0 = hc + vp (k / s0): linear in hc and vp
  if (refs.length >= 2) {
    const rows = refs.map((r) => ({ a: K(r.d) / s0, b: r.y + (r.v * K(r.d)) / s0 }));
    const n = rows.length, sa = rows.reduce((t, r) => t + r.a, 0), sb = rows.reduce((t, r) => t + r.b, 0);
    const saa = rows.reduce((t, r) => t + r.a * r.a, 0), sab = rows.reduce((t, r) => t + r.a * r.b, 0);
    vp = (n * sab - sa * sb) / (n * saa - sa * sa);
    hc = (sb - vp * sa) / n;
  }
  const refMiss = refs.map((r) => ({ ...r, got: hc + ((vp - r.v) * K(r.d)) / s0 }));
  return { s0, uc, vp, hc, D, xo, size: fp.size, plainWidth: plain, refMiss };
}

export function frontBack(cam, u, v, d) {
  const kk = cam.D === Infinity ? 1 : k(d, cam.D);
  const x = ((u - cam.uc - cam.xo * cam.s0) * kk) / cam.s0 + cam.xo;
  return { x, hw: Math.abs(x), y: cam.hc + ((cam.vp - v) * kk) / cam.s0 };
}

export function frontProject(cam, { hw, y }, d, side) {
  const kk = cam.D === Infinity ? 1 : k(d, cam.D);
  return [cam.uc + cam.xo * cam.s0 + ((side * hw - cam.xo) * cam.s0) / kk, cam.vp - ((y - cam.hc) * cam.s0) / kk];
}

export const frontMpp = (cam, d) => (cam.D === Infinity ? 1 : k(d, cam.D)) / cam.s0;

// circle through three points {z, y}
export function circle3(a, b, c) {
  const d = 2 * (a.z * (b.y - c.y) + b.z * (c.y - a.y) + c.z * (a.y - b.y));
  const s = (p) => p.z * p.z + p.y * p.y;
  const z = (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / d;
  const y = (s(a) * (c.z - b.z) + s(b) * (a.z - c.z) + s(c) * (b.z - a.z)) / d;
  return { z, y, r: Math.hypot(a.z - z, a.y - y) };
}

const r3 = (x) => Math.round(x * 1000) / 1000;

// The side profile: each named point is the mean of its back projection from every side photo.
// Returns {cams, perPhoto, points, checks}; checks lists each marked point's miss per photo in metres and as a share of
// the sheet length.
export function traceSide(trace, sheet) {
  const cams = {}, perPhoto = {};
  for (const [file, photo] of Object.entries(trace.side_photos)) {
    const cam = sideCamera(photo, sheet);
    cams[file] = cam;
    perPhoto[file] = Object.fromEntries(Object.entries(photo.points).map(([n, p]) => [n, sideBack(cam, p)]));
  }
  const names = [...new Set(Object.values(trace.side_photos).flatMap((p) => Object.keys(p.points)))];
  const points = {};
  for (const n of names) {
    const got = Object.values(perPhoto).map((pp) => pp[n]).filter(Boolean);
    points[n] = { z: got.reduce((a, p) => a + p.z, 0) / got.length, y: got.reduce((a, p) => a + p.y, 0) / got.length };
  }
  const checks = [];
  for (const [file, photo] of Object.entries(trace.side_photos)) {
    const cam = cams[file];
    for (const n of trace.side_marked) {
      const p = photo.points[n];
      if (!p) continue;
      const [pu, pv] = sideProject(cam, points[n], p[2]);
      const missPx = Math.hypot(pu - p[0], pv - p[1]);
      const missM = missPx * sideMpp(cam, p[2]);
      checks.push({ photo: file, point: n, pick: [p[0], p[1]], drawn: [r3(pu), r3(pv)], missPx: r3(missPx), missM: r3(missM), share: r3(missM / sheet.length_m) });
    }
  }
  return { cams, perPhoto, points, checks };
}

// The front section: each named pair gives a half width (mean of the left and right picks) and a height.
// sidePoints (from traceSide) give the height of fp.height_ref.side_point, so the front camera's height and tilt come
// from the side trace, not from a guess.
export function traceFront(trace, sheet, sidePoints = null) {
  const fp = trace.front_photo;
  const refs = [{ name: 'ground', v: fp.ground.v, d: fp.ground.depth, y: 0 }];
  for (const r of fp.height_refs || []) if (sidePoints && sidePoints[r.side_point]) refs.push({ name: r.side_point, v: r.pick[0], d: r.pick[1], y: sidePoints[r.side_point].y });
  const cam = frontCamera(fp, sheet, refs.length > 1 ? refs : []);
  const points = {};
  for (const [n, [ul, ur, v, d]] of Object.entries(fp.points)) {
    const a = frontBack(cam, ul, v, d), b = frontBack(cam, ur, v, d);
    points[n] = { hw: (a.hw + b.hw) / 2, y: a.y, depth: d, asym: Math.abs(a.hw - b.hw) };
  }
  for (const [n, [u, v, d]] of Object.entries(fp.centre_only || {})) points[n] = { hw: 0, y: frontBack(cam, u, v, d).y, depth: d };
  const checks = [];
  for (const n of trace.front_marked) {
    const [ul, ur, v, d] = fp.points[n];
    for (const [side, u] of [[-1, ul], [1, ur]]) {
      const [pu, pv] = frontProject(cam, points[n], d, side);
      const missPx = Math.hypot(pu - u, pv - v);
      const missM = missPx * frontMpp(cam, d);
      checks.push({ point: `${n}_${side < 0 ? 'image_left' : 'image_right'}`, pick: [u, v], drawn: [r3(pu), r3(pv)], missPx: r3(missPx), missM: r3(missM), share: r3(missM / sheet.length_m), shareOfWidth: r3(missM / sheet.width_m) });
    }
  }
  return { cam, points, checks };
}

// ---- the loft profile (P2-339 criterion 3, the schema of game/vehicles/platform/body/loft_profile.gd) ----
// P: the side points of traceSide, hand: trace.json `loft` (the values no photo gives: the shoulder and swage heights,
// the plan lines, the vertical end faces, leans, crowns and radii). The loft wants vertical end faces, so the nose and
// tail are faces of hand.nose_face_y / tail_face_y at the tips (nose_tip, tail_tip) and the raked grille and tailgate
// become the steep ends of the top line, which runs through the traced lamp_front and tail_lamp points. The bottom line
// runs under the arches (the arch circles are cut later by the panel cutter, P2-332).
// Returns the profile block: {side, top, front, radii, features}.
export function loftProfile(P, hand) {
  const zf = r3(P.nose_tip.z), zr = r3(P.tail_tip.z);
  const [nb, nt] = hand.nose_face_y, [tb, tt] = hand.tail_face_y;
  const pt = (n, r) => (r == null ? [r3(P[n].z), r3(P[n].y)] : [r3(P[n].z), r3(P[n].y), r]);
  const tr = hand.top_radii || {};
  const top = [[zf, nt], pt('lamp_front'), pt('bonnet_front', tr.bonnet_front), pt('bonnet_axle'), pt('cowl', tr.cowl),
    pt('roof_front', tr.roof_front), pt('roof_mid'), pt('spoiler_tip', tr.spoiler_tip), pt('tail_lamp'), [zr, tt]];
  const bottom = [[zf, nb], pt('chin'), pt('arch_f_fore'), pt('sill_f'), pt('sill_r'), pt('arch_r_aft'), pt('rear_bottom'), [zr, tb]];
  // the belt: under the top line by hand.belt_drop over the bonnet and the ends, the traced window line over the cabin
  const bd = hand.belt_drop;
  // at the end faces the inner lines take hand.nose_lines_y / tail_lines_y ({swage, shoulder, belt}): the end corners
  // pull the top and bottom 2.12 r onto the face, so the lines must nest inside what is left
  const nl = hand.nose_lines_y, tl = hand.tail_lines_y;
  const belt = [[zf, nl.belt], [r3(P.lamp_front.z), r3(P.lamp_front.y - bd.nose)], [r3(P.bonnet_front.z), r3(P.bonnet_front.y - bd.bonnet)],
    [r3(P.bonnet_axle.z), r3(P.bonnet_axle.y - bd.bonnet)], [r3(P.cowl.z), r3(P.cowl.y - bd.cowl)], pt('belt_a'), pt('belt_b'), pt('belt_c'),
    ...hand.belt_rear, [r3(P.tail_lamp.z), r3(P.tail_lamp.y - bd.tail)], [zr, tl.belt]];
  // the shoulder: the crease line over the handles and the fuel flap (hand), turned down the end faces over the bottom
  const sh = hand.shoulder_y;
  const shoulder = [[zf, nl.shoulder], [r3(P.lamp_front.z), r3(P.lamp_front.y - bd.nose - hand.end_shoulder_gap)], ...sh,
    [r3(P.tail_lamp.z), r3(P.tail_lamp.y - bd.tail - hand.end_shoulder_gap)], [zr, tl.shoulder]];
  const sw = hand.swage_y;
  const swage = [[zf, nl.swage], [r3(P.chin.z), sw], [r3(P.rear_bottom.z), sw], [zr, tl.swage]];
  const plan = (line) => line.map(([z, w]) => [z === 'zf' ? zf : z === 'zr' ? zr : z, w]);
  return {
    side: { top, bottom, belt, shoulder, swage, nose: [[zf, nt], [zf, nb]], tail: [[zr, tt], [zr, tb]] },
    top: { sill: plan(hand.plan.sill), shoulder: plan(hand.plan.shoulder), roof: plan(hand.plan.roof) },
    front: hand.front,
    radii: hand.radii,
    features: hand.features,
  };
}

// The traced side outline as one closed [z, y] polygon with the arches filled (the loft skin before the panel cutter
// cuts them): the measure of the loft against the photos (tools/vehicles/audit.mjs "outline vs trace").
export function sideOutline(P) {
  const n = ['chin', 'nose_tip', 'lamp_front', 'bonnet_front', 'bonnet_axle', 'cowl', 'roof_front', 'roof_mid', 'spoiler_tip', 'tail_lamp', 'tail_tip', 'rear_bottom', 'arch_r_aft', 'sill_r', 'sill_f', 'arch_f_fore'];
  return n.map((k) => [r3(P[k].z), r3(P[k].y)]);
}
