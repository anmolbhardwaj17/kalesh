// The satellite drape of a game shot (P2X-014, sat_to_street dp_requests.md item 1): the same satellite plate the
// piece opens on, laid on the game ground of the plate and fading out by camera height, so the handover from the
// satellite still to the game fall has no content step. Done in the adapter after the render (the DP's route 4,
// decisions.md 2026-12-12): each plate frame is warped from the plate with the ground plane's projection from that
// frame's camera (the same keys, spline and frame times the rig plays) and mixed over the game frame at
// smoothstep(fade_h low, high, h) strength, h the camera's height over the ground plane. Not a frame dissolve: the
// plate is pinned to the ground and moves with the real perspective of the fall, and at full strength the game frame
// is the plate's own colours (no light, haze or grade on it), so it equals the still's last frame.
//   drapeErrors(drape, id)              refusal lines for a capture.drape block (planStoryboard)
//   drapeStrength(h, fade_h, ease)      0..1 at camera height h over the ground
//   sampleCamera(keys, t)               {pos, look, fov, roll} at shot time t (game/cine/cam_path.gd sample in JS)
//   frameCamera(shot, f, frames, phase) the camera of plate frame f of a captured shot (withHandles, ease linear)
//   groundRay(cam, W, H, px, py, y)     where pixel (px, py) of a W x H frame meets the plane at height y, or null
//   drapeFrame(rgb, W, H, cam, img, drape, ground, s)   mixes the warped plate into one frame in place
//   applyDrape(file, shot, opts)        the whole plate file: decodes, drapes the frames with strength > 0, re-encodes
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { FFMPEG } from './ff.mjs';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Refusal lines for a shot's capture.drape: the image and plate files exist (paths from `root`), box_world is
 * [x0, x1, z0, z1] with x0 < x1 and z0 < z1, fade_h [low, high] with low < high, ease smoothstep or linear. */
export function drapeErrors(drape, id, root = process.cwd()) {
  const e = [];
  const at = `shot ${id}: capture.drape`;
  if (!drape || typeof drape !== 'object' || Array.isArray(drape)) return [`${at} must be an object`];
  for (const k of ['image', 'plate']) {
    if (typeof drape[k] !== 'string' || !drape[k]) e.push(`${at}.${k} must name a file`);
    else if (!fs.existsSync(path.resolve(root, drape[k]))) e.push(`${at}.${k} no file at ${drape[k]}`);
  }
  const b = drape.box_world;
  if (!Array.isArray(b) || b.length !== 4 || !b.every(isNum)) e.push(`${at}.box_world must be four numbers [x0, x1, z0, z1] in world metres`);
  else if (!(b[0] < b[1] && b[2] < b[3])) e.push(`${at}.box_world needs x0 < x1 and z0 < z1 (got ${b.join(', ')})`);
  const f = drape.fade_h;
  if (!Array.isArray(f) || f.length !== 2 || !f.every(isNum)) e.push(`${at}.fade_h must be [low, high] heights in metres`);
  else if (!(f[0] < f[1])) e.push(`${at}.fade_h needs low < high (got ${f.join(', ')})`);
  if (drape.ease !== undefined && drape.ease !== 'smoothstep' && drape.ease !== 'linear') e.push(`${at}.ease must be smoothstep or linear`);
  return e;
}

/** The drape's strength at camera height h over the ground: 1 at fade_h high and over, 0 at low and under. */
export function drapeStrength(h, [lo, hi], ease = 'smoothstep') {
  const x = Math.min(1, Math.max(0, (h - lo) / (hi - lo)));
  return ease === 'linear' ? x : x * x * (3 - 2 * x);
}

// ------------------------------------------------------------------ the camera (game/cine/cam_path.gd)

const SCALARS = ['fov', 'roll'];
const DEFAULTS = { fov: 60, roll: 0 };
const lerpKnots = (a, b, ta, tb, t) => (Math.abs(tb - ta) < 1e-9 ? a : a.map((x, i) => x + (b[i] - x) * ((t - ta) / (tb - ta))));
const cr = (p0, p1, p2, p3, t0, t1, t2, t3, t) => {
  const a1 = lerpKnots(p0, p1, t0, t1, t), a2 = lerpKnots(p1, p2, t1, t2, t), a3 = lerpKnots(p2, p3, t2, t3, t);
  return lerpKnots(lerpKnots(a1, a2, t0, t2, t), lerpKnots(a2, a3, t1, t3, t), t1, t2, t);
};

/** cam_path.gd normalise: sorted keys with pos, look (carried from the nearest key, else 10 m ahead) and scalars. */
export function normaliseKeys(keys) {
  const out = keys.filter((k) => Array.isArray(k?.pos)).map((k) => ({ t: Number(k.t ?? 0), pos: k.pos.map(Number), look: Array.isArray(k.look) ? k.look.map(Number) : null, fov: k.fov ?? null, roll: k.roll ?? null }))
    .sort((a, b) => a.t - b.t);
  const nearest = (i, f) => { for (let d = 0; d < out.length; d++) for (const j of [i - d, i + d]) if (j >= 0 && j < out.length && out[j][f] !== null) return j; return -1; };
  out.forEach((k, i) => {
    if (k.look) return;
    const j = nearest(i, 'look');
    if (j >= 0) { k.look = out[j].look; return; }
    const a = out[Math.min(i + 1, out.length - 1)].pos, b = out[Math.max(i - 1, 0)].pos;
    const d = a.map((x, q) => x - b[q]), len = Math.hypot(...d);
    k.look = len > 1e-4 ? k.pos.map((x, q) => x + (d[q] / len) * 10) : [k.pos[0], k.pos[1], k.pos[2] - 10];
  });
  for (const f of SCALARS) out.forEach((k, i) => { if (k[f] === null) { const j = nearest(i, f); k[f] = j >= 0 ? Number(out[j][f]) : DEFAULTS[f]; } else k[f] = Number(k[f]); });
  return out;
}

const phantom = (k, o) => ({ t: 2 * k.t - o.t, pos: k.pos.map((x, i) => 2 * x - o.pos[i]), look: k.look.map((x, i) => 2 * x - o.look[i]), fov: 2 * k.fov - o.fov, roll: 2 * k.roll - o.roll });

/** The pose at shot time t of normalised keys (cam_path.gd sample): pos and look on the spline, scalars clamped. */
export function sampleCamera(keys, t) {
  const pose = (k) => ({ pos: k.pos, look: k.look, fov: k.fov, roll: k.roll });
  if (keys.length === 1 || t <= keys[0].t) return pose(keys[0]);
  if (t >= keys.at(-1).t) return pose(keys.at(-1));
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const k0 = i > 0 ? keys[i - 1] : phantom(k1, k2);
  const k3 = i + 2 < keys.length ? keys[i + 2] : phantom(k2, k1);
  const out = {};
  for (const f of ['pos', 'look']) out[f] = cr(k0[f], k1[f], k2[f], k3[f], k0.t, k1.t, k2.t, k3.t, t);
  for (const f of SCALARS) {
    const v = cr([k0[f]], [k1[f]], [k2[f]], [k3[f]], k0.t, k1.t, k2.t, k3.t, t)[0];
    out[f] = Math.min(Math.max(k1[f], k2[f]), Math.max(Math.min(k1[f], k2[f]), v));
  }
  return out;
}

/**
 * The camera of plate frame f of a shot as captured (withHandles: ease linear, keys already lifted when ground
 * relative): the rig plays frame f at u = f / frames (reel_rig.gd), a blurred plate's delivered frame is the mean of
 * its open sub-frames, so `phase` (in frames) moves the sample to their middle ((open - 1) / 2 / sub).
 */
export function frameCamera(keys, f, frames, phase = 0) {
  const t0 = keys[0].t, t1 = keys.at(-1).t;
  return sampleCamera(keys, t0 + ((f + phase) / frames) * (t1 - t0));
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The camera's axes as Godot builds them (cam_path.gd look_basis, Basis.looking_at; fov vertical, KEEP_HEIGHT). */
export function cameraAxes(cam) {
  let dir = sub(cam.look, cam.pos);
  dir = Math.hypot(...dir) < 1e-4 ? [0, 0, -1] : norm(dir);
  const up = Math.abs(dir[1]) < 0.999 ? [0, 1, 0] : [0, 0, -1];
  const z = [-dir[0], -dir[1], -dir[2]];
  let x = norm(cross(up, z));
  let y = cross(z, x);
  const r = (-(cam.roll || 0) * Math.PI) / 180; // a positive roll turns the horizon clockwise
  if (Math.abs(r) > 1e-7) {
    const c = Math.cos(r), s = Math.sin(r);
    [x, y] = [x.map((v, i) => v * c + y[i] * s), y.map((v, i) => v * c - x[i] * s)];
  }
  return { dir, x, y, tan: Math.tan(((cam.fov || 60) * Math.PI) / 360) };
}

/** Where the ray through pixel (px, py) (pixel centres at +0.5) meets the plane y = groundY: [x, z], or null. */
export function groundRay(cam, W, H, px, py, groundY, axes = cameraAxes(cam)) {
  const nx = ((2 * (px + 0.5)) / W - 1) * axes.tan * (W / H), ny = (1 - (2 * (py + 0.5)) / H) * axes.tan;
  const d = [0, 1, 2].map((i) => axes.dir[i] + axes.x[i] * nx + axes.y[i] * ny);
  if (d[1] >= -1e-9) return null;
  const k = (groundY - cam.pos[1]) / d[1];
  if (k <= 0) return null;
  return [cam.pos[0] + d[0] * k, cam.pos[2] + d[2] * k];
}

/**
 * Mixes the plate into one rgb24 frame (W x H, in place) at strength s: each pixel's ground point read from the
 * plate image ({ w, h, data } rgb24, north up over box_world) with bilinear filtering; pixels off the plate keep the
 * game. Rays are solved exactly at a grid every `step` px and interpolated between (the ground is a plane: the
 * mapping is a projective warp, smooth everywhere it is defined).
 */
export function drapeFrame(rgb, W, H, cam, img, drape, groundY, s, step = 8) {
  if (!(s > 0)) return 0;
  const [x0, x1, z0, z1] = drape.box_world;
  const sx = img.w / (x1 - x0), sz = img.h / (z1 - z0);
  const axes = cameraAxes(cam);
  // grid nodes at continuous frame coordinates X = min(W, i step) (pixel centres sit at px + 0.5)
  const gw = Math.ceil(W / step) + 1, gh = Math.ceil(H / step) + 1;
  const nodeX = (i) => Math.min(W, i * step), nodeY = (j) => Math.min(H, j * step);
  const grid = new Float64Array(gw * gh * 2).fill(NaN);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const g = groundRay(cam, W, H, nodeX(i) - 0.5, nodeY(j) - 0.5, groundY, axes);
    if (g) { grid[(j * gw + i) * 2] = (g[0] - x0) * sx - 0.5; grid[(j * gw + i) * 2 + 1] = (g[1] - z0) * sz - 0.5; }
  }
  const d = img.data, iw = img.w, ih = img.h;
  let laid = 0;
  for (let py = 0; py < H; py++) {
    const Y = py + 0.5, gj = Math.min(gh - 2, Math.floor(Y / step)), fy = (Y - nodeY(gj)) / (nodeY(gj + 1) - nodeY(gj));
    for (let px = 0; px < W; px++) {
      const X = px + 0.5, gi = Math.min(gw - 2, Math.floor(X / step)), fx = (X - nodeX(gi)) / (nodeX(gi + 1) - nodeX(gi));
      const a = (gj * gw + gi) * 2, b = a + 2, c = a + gw * 2, e = c + 2;
      const u = (grid[a] * (1 - fx) + grid[b] * fx) * (1 - fy) + (grid[c] * (1 - fx) + grid[e] * fx) * fy;
      const v = (grid[a + 1] * (1 - fx) + grid[b + 1] * fx) * (1 - fy) + (grid[c + 1] * (1 - fx) + grid[e + 1] * fx) * fy;
      if (!(u >= 0 && v >= 0 && u <= iw - 1 && v <= ih - 1)) continue;
      const ui = Math.min(iw - 2, Math.floor(u)), vi = Math.min(ih - 2, Math.floor(v)), fu = u - ui, fv = v - vi;
      const o = (py * W + px) * 3, p00 = (vi * iw + ui) * 3, p10 = p00 + 3, p01 = p00 + iw * 3, p11 = p01 + 3;
      for (let k = 0; k < 3; k++) {
        const pv = (d[p00 + k] * (1 - fu) + d[p10 + k] * fu) * (1 - fv) + (d[p01 + k] * (1 - fu) + d[p11 + k] * fu) * fv;
        rgb[o + k] = Math.round(rgb[o + k] * (1 - s) + pv * s);
      }
      laid++;
    }
  }
  return laid;
}

/** The plate image as rgb24, scaled by `scale` (area filter, so a small plate frame is not aliased). */
export function readPlateImage(file, scale = 1) {
  const probe = spawnSync(FFMPEG.replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [w0, h0] = String(probe.stdout).trim().split(',').map(Number);
  if (!(w0 > 0 && h0 > 0)) throw new Error(`drape: cannot read the plate image ${file}`);
  const w = Math.max(2, Math.round(w0 * Math.min(1, scale))), h = Math.max(2, Math.round(h0 * Math.min(1, scale)));
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 || r.stdout.length !== w * h * 3) throw new Error(`drape: ffmpeg could not decode ${file}`);
  return { w, h, data: r.stdout, w0, h0 };
}

/**
 * The drape of a whole plate file, in place: `shot` is the shot as captured (withHandles) with `drape`, its keys
 * already over `groundY` when ground relative is resolved by the caller (opts.keys: the lifted keys). Frames whose
 * strength is 0 pass unchanged; the file is re-encoded once (libx264 crf 12, as plates.mjs writes it).
 * Returns { frames, draped, first: strength at frame `head`, zero_at: the first plate frame at strength 0, strengths }.
 */
export async function applyDrape(file, shot, { keys, groundY, size: [W, H], fps = 30, phase = 0, head = 0, root = process.cwd(), log = () => {} }) {
  const drape = shot.drape;
  const nk = normaliseKeys(keys);
  const frames = Math.max(1, Math.round(Number(shot.duration_s) * fps));
  const cams = Array.from({ length: frames }, (_, f) => frameCamera(nk, f, frames, phase));
  const strengths = cams.map((c) => drapeStrength(c.pos[1] - groundY, drape.fade_h, drape.ease || 'smoothstep'));
  // the plate at about the size the first frame shows it (metres a frame pixel against metres a plate pixel)
  const c0 = cams[Math.max(0, Math.min(frames - 1, head))];
  const mPerOut = (2 * (c0.pos[1] - groundY) * Math.tan((c0.fov * Math.PI) / 360)) / H;
  const probeImg = readPlateImage(path.resolve(root, drape.image), 1e-9);
  const mPerPlate = (drape.box_world[3] - drape.box_world[2]) / probeImg.h0;
  const img = readPlateImage(path.resolve(root, drape.image), mPerPlate / mPerOut);
  const tmp = `${file}.drape.${process.pid}.mp4`;
  const dec = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const enc = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(fps), tmp]);
  let err = '';
  dec.stderr.on('data', (d) => { err += d; });
  enc.stderr.on('data', (d) => { err += d; });
  const size = W * H * 3;
  let pending = Buffer.alloc(0), n = 0, draped = 0;
  const encDone = new Promise((res, rej) => enc.on('close', (c) => (c === 0 ? res() : rej(new Error(`drape: encode failed: ${err.slice(-800)}`)))));
  await new Promise((res, rej) => {
    dec.stdout.on('data', (chunk) => {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      let o = 0;
      const outs = [];
      while (o + size <= pending.length) {
        const fr = Buffer.from(pending.subarray(o, o + size));
        const s = strengths[Math.min(n, frames - 1)] ?? 0;
        if (s > 0 && drapeFrame(fr, W, H, cams[Math.min(n, frames - 1)], img, drape, groundY, s) > 0) draped++;
        outs.push(fr);
        n++;
        o += size;
      }
      pending = Buffer.from(pending.subarray(o));
      if (outs.length && !enc.stdin.write(Buffer.concat(outs))) { dec.stdout.pause(); enc.stdin.once('drain', () => dec.stdout.resume()); }
    });
    dec.on('close', (c) => (c === 0 ? res() : rej(new Error(`drape: decode failed: ${err.slice(-800)}`))));
  });
  enc.stdin.end();
  await encDone;
  fs.renameSync(tmp, file);
  const zero = strengths.findIndex((s, f) => f >= head && s <= 0);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  log(`  ${shot.id}: drape on ${draped} of ${n} frames (strength ${r3(strengths[head] ?? 0)} at shot frame 0, 0 from plate frame ${zero}), plate ${img.w}x${img.h}, ground ${r3(groundY)} m`);
  return { frames: n, draped, first: r3(strengths[head] ?? 0), zero_at: zero, strengths: strengths.map(r3), plate: [img.w, img.h] };
}
