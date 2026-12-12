#!/usr/bin/env node
// P2-497: builds the picture preflight's calibration set from the four cuts the owner rejected on 2026-11-15.
//   node harness/film/calibration/make.mjs [--from <checkout>] [--facts-only]
// Reads (read only) <checkout>/harness/reports/reels/: each cut's mp4, storyboard.json, edit json and render.json.
// <checkout> defaults to the main checkout (the parent of the git common dir), because the old reels are gitignored
// and live only there. Writes, beside this file: <case>/proxy.mp4 (540 px wide, no sound, under 2 MB, tracked) and
// <case>/facts.json (schemas/facts.schema.json of the package). cases.json (the owner words, the case each check was
// tuned on) is written by hand and never by this script.
// The old cuts had no scout: the subject heights are worked from each shot's camera keys the way the 2026-11-15 audit
// did (R5: India Gate 42 m tall, the vertical field of view of the key), stills from their native pixels against
// the fit and zoom the old renderer used, times from each cut's contact sheet and edit beats.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const fromArg = argv.indexOf('--from') >= 0 ? argv[argv.indexOf('--from') + 1] : null;
const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: HERE }).toString().trim();
const MAIN = path.resolve(fromArg || path.dirname(common));
const REELS = path.join(MAIN, 'harness', 'reports', 'reels');

// India Gate: lm_india_gate in game/data/grey_fly_places.json (x 621.6, z 467.2), ground at about y 211, 42 m tall.
const GATE = [621.6, 232, 467.2];
const GATE_H = 42;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r1 = (v) => Math.round(v * 10) / 10;
/** India Gate's height as a share of the frame height from a key (vertical fov in degrees). */
const gatePct = (k) => r1(GATE_H / (2 * dist(k.pos, GATE) * Math.tan((k.fov * Math.PI) / 360)) * 100);
const pitch = (k) => Math.atan2(k.look[1] - k.pos[1], Math.hypot(k.look[0] - k.pos[0], k.look[2] - k.pos[2])) * 180 / Math.PI;
const topView = (k) => pitch(k) < -60;

/** A game shot's facts from its storyboard keys: travel (the shown share of the key path), subject distance, size. */
function gameShot(sb, { id, at, frames, cut, cut_frames, gate = true, movers = null, rate = 1, fps = 60, note }) {
  const k0 = sb.keys[0], k1 = sb.keys[sb.keys.length - 1];
  const shown = Math.min(1, (frames / fps) * rate / sb.duration_s);
  const travel = r1(dist(k0.pos, k1.pos) * shown);
  const end = { ...k1, pos: k0.pos.map((v, i) => v + (k1.pos[i] - v) * shown), fov: k0.fov + (k1.fov - k0.fov) * shown };
  const top = topView(k0);
  const subject = gate ? { id: 'india_gate', ...(top ? {} : { height_pct: [gatePct(k0), gatePct(end)] }), margin_pct: null } : null;
  const roll = Math.max(Math.abs(k0.roll || 0), Math.abs(k1.roll || 0));
  const out = { id, at, frames, cut, kind: 'footage', subject, horizon_deg: top ? null : r1(roll), travel_m: travel, subject_m: r1(dist(k0.pos, gate ? GATE : k0.look)), movers };
  if (cut_frames) out.cut_frames = cut_frames;
  out.note = `${note ? `${note} ` : ''}keys ${JSON.stringify(k0.pos)} to ${JSON.stringify(k1.pos)}, fov ${k0.fov} to ${k1.fov}${rate !== 1 ? `, rate ${rate}` : ''}${top ? ', top view: no height' : ''}`;
  return out;
}

const read = (rel) => JSON.parse(fs.readFileSync(path.join(REELS, rel), 'utf8'));
const shotOf = (sb, id) => sb.shots.find((s) => s.id === id);

function sample1() {
  const sb = read('2026-11-15/storyboard.json');
  const s = (id) => shotOf(sb, id);
  // times from contact_sheet.jpg (first and last frame of each shot) at 60 fps; the whip and wipe overlap their cut
  return {
    piece: 'rej_sample1', fps: 60, frames: 615, shape: '1080x1920', bpm: sb.bpm,
    source: 'harness/reports/reels/2026-11-15: storyboard.json (keys, cuts, text), render.json (615 frames), contact_sheet.jpg (shot times); subject heights from the keys (audit R5 method)',
    shots: [
      gameShot(s('ig_drone'), { id: 'ig_drone', at: 0, frames: 116, cut: 'cut', movers: null, note: 'traffic 30 in the storyboard, none counted.' }),
      gameShot(s('cp_bumper'), { id: 'cp_bumper', at: 116, frames: 94, cut: 'whip', cut_frames: 7, gate: false, movers: 3, note: 'three autos on the contact sheet at 2.5 to 3.0 s.' }),
      { id: 'mc_sat', at: 210, frames: 78, cut: 'flash', cut_frames: 6, kind: 'still', scale: 2.62, subject: null, note: 'widths_middle_circle_before_after.png is 2300x790: cover on 1080x1920 is 2.43x, then zoom 1.08: 2.62x its native pixels (the blurry satellite).' },
      gameShot(s('mc_game'), { id: 'mc_game', at: 288, frames: 102, cut: 'wipe', cut_frames: 23, gate: false, movers: null }),
      gameShot(s('ig_rack'), { id: 'ig_rack', at: 390, frames: 125, cut: 'cut', movers: null, note: 'a rack focus: the camera slides 2.2 m.' }),
      { id: 'title', at: 515, frames: 100, cut: 'cut', kind: 'card', subject: null, note: 'black, then the KALESH title card to the end.' },
    ],
    text: [
      { text: 'Real Delhi. Rebuilt.', at: 30, out: 116, role: 'line' },
      { text: 'Every road measured from satellite', at: 240, out: 300, role: 'label' },
      { text: 'Same corner, in game', at: 300, out: 390, role: 'label' },
      { text: 'India Gate', at: 420, out: 515, role: 'title' },
    ],
  };
}

function test() {
  const sb = read('2026-11-15-test/storyboard.json');
  const s = (id) => shotOf(sb, id);
  const still = (id, at, frames, scale, note, h) => ({ id, at, frames, cut: 'cut', kind: 'still', scale, subject: h ? { id: 'india_gate', height_pct: [h], margin_pct: null } : null, note });
  return {
    piece: 'rej_test', fps: 60, frames: 1263, shape: '1080x1920', bpm: sb.bpm,
    source: 'harness/reports/reels/2026-11-15-test: storyboard.json, render.json (shot frames), contact_sheet.jpg; game subject heights from the keys (audit R5 method), still subject heights read off the contact sheet',
    shots: [
      gameShot(s('kp_hook'), { id: 'kp_hook', at: 0, frames: 144, cut: 'cut', movers: 0, note: 'no mover on the contact sheet.' }),
      still('sat', 144, 108, 0.89, 'sat_india_gate_z19.png 1290x2294, cover 0.84x then zoom 1.06. A top view of the hexagon.', null),
      still('plan', 252, 108, 1.05, 'plan_lawns_after_crop.png 1080x1564, contain 1.0x then zoom 1.05.', null),
      still('before_13', 360, 72, 1.03, 'before_2026-11-13_crop.jpg 1080x900, contain 1.0x then zoom 1.03; India Gate about 11 percent high on the contact sheet.', 11),
      { ...still('before_14', 432, 72, 1.06, 'before_2026-11-14_crop.jpg 1080x900, zoom 1.03 to 1.06; India Gate about 10 percent high on the contact sheet.', 10), cut: 'jump' },
      still('photo', 504, 108, 0.95, 'real_india_gate_evening.jpg 1200x1600, contain 0.9x then zoom 1.05; India Gate about 29 percent high on the contact sheet.', 29),
      gameShot(s('ig_today'), { id: 'ig_today', at: 612, frames: 144, cut: 'match', movers: 0 }),
      gameShot(s('ig_arch'), { id: 'ig_arch', at: 756, frames: 72, cut: 'cut', movers: 0 }),
      gameShot(s('kp_aerial'), { id: 'kp_aerial', at: 828, frames: 144, cut: 'cut', movers: 0 }),
      gameShot(s('ig_top'), { id: 'ig_top', at: 972, frames: 180, cut: 'cut', movers: 0 }),
      { id: 'title', at: 1152, frames: 111, cut: 'cut', kind: 'card', subject: null, note: 'black, then the KALESH title card.' },
    ],
    text: [
      { text: 'I built this for my game', at: 54, out: 144, role: 'line' },
      { text: 'I started with the satellite view', at: 144, out: 252, role: 'label' },
      { text: 'Then the plan', at: 252, out: 360, role: 'label' },
      { text: 'Nov 13', at: 360, out: 432, role: 'label' },
      { text: 'Nov 14', at: 432, out: 504, role: 'label' },
      { text: 'The real thing', at: 504, out: 612, role: 'label' },
      { text: 'Mine, today', at: 612, out: 756, role: 'label' },
    ],
  };
}

// The motion cuts: 96 bpm, a beat is 37.5 frames at 60 fps; times in the edit are beats (bN).
const B = (n) => Math.round(n * 37.5);
function motionShots(sb, { cuts, rates, styled }) {
  const s = (id) => shotOf(sb, id);
  const ids = ['p_hook', 'p_gate', 'p_aerial', 'p_arch', 'p_top'];
  return ids.map((id, i) => gameShot(s(id), {
    id, at: cuts[i], frames: cuts[i + 1] - cuts[i], cut: styled[i] || 'cut', cut_frames: styled[i] && styled[i] !== 'cut' ? 15 : 0,
    rate: rates[i] || 1, movers: 0, note: 'audit R9: no vehicle, person, bird or flag moves in any frame of the sample.',
  }));
}

function motion() {
  const sb = read('2026-11-15-motion/storyboard.json');
  const ed = read('2026-11-15-motion/edit.json');
  const shots = motionShots(sb, { cuts: [0, B(4), B(8), B(12), B(16), B(20.5)], rates: [1, 1, 1, 0.95, 0.62], styled: [] });
  return {
    piece: 'rej_motion', fps: 60, frames: 900, shape: '1080x1920', bpm: ed.bpm,
    source: 'harness/reports/reels/2026-11-15-motion: storyboard.json (keys), edit.json (beats, rates, layers), motion_sheet.jpg; subject heights from the keys (audit R5 method)',
    shots: [...shots, { id: 'title', at: B(20.5), frames: 900 - B(20.5), cut: 'cut', kind: 'card', subject: null, note: 'KALESH over the dimmed top shot from b20.5 to the end.' }],
    text: [
      { text: 'INDIA GATE / Kartavya Path, New Delhi', at: 15, out: 171, role: 'title' },
      { text: 'I rebuilt India Gate for my game', at: B(8.5), out: B(12), role: 'line' },
    ],
  };
}

function collage() {
  const sb = read('2026-11-15-motion/storyboard.json');
  const ed = read('2026-11-15-motion/edit_dark_v1_rejected.json');
  const shots = motionShots(sb, { cuts: [0, B(4), B(10), B(14), B(18), B(20)], rates: [1, 0.78, 1, 0.95, 0.82], styled: [null, 'tear', 'flash'] });
  const art = (id, a, b, note) => ({ id, at: B(a), frames: B(b) - B(a), scale: null, note });
  return {
    piece: 'rej_collage', fps: 60, frames: 900, shape: '1080x1920', bpm: ed.bpm,
    source: 'harness/reports/reels/2026-11-15-motion: storyboard.json (keys), edit_dark_v1_rejected.json (beats, rates, art layers), motion_dark_v1_rejected_sheet.jpg; subject heights from the keys (audit R5 method)',
    shots: [...shots, { id: 'title', at: B(20), frames: 900 - B(20), cut: 'flash', cut_frames: 11, kind: 'card', subject: null, note: 'impact flash, then KALESH over the dimmed top shot.' }],
    stills: [
      art('skyline_low', 0, 4.2, 'keyart_cut_skyline, painted skyline cut-out over the hook.'),
      art('bittu', 7, 10, 'keyart_cut_bittu, painted character cut-out with an 8 px paper border.'),
      art('meera', 8, 10, 'keyart_cut_meera, painted character cut-out with an 8 px paper border.'),
      art('props', 10.5, 14, 'keyart_cut_props, cash bag and props cut-out with an 8 px paper border.'),
      art('danny', 12, 14, 'keyart_cut_danny, painted character cut-out with an 8 px paper border.'),
      art('sethi', 14, 18, 'keyart_cut_sethi, painted portrait over the arch.'),
      art('strip', 15, 18, 'torn red paper strip under the subtitle.'),
      art('skyline_end', 20, 24, 'keyart_cut_skyline under the title.'),
    ],
    text: [
      { text: 'INDIA GATE / Kartavya Path, New Delhi', at: 15, out: 171, role: 'title' },
      { text: 'I rebuilt India Gate for my game', at: B(14.5), out: B(17.75), role: 'line' },
    ],
  };
}

const CASES = [
  { id: 'rej_sample1', src: '2026-11-15/reel.mp4', facts: sample1 },
  { id: 'rej_test', src: '2026-11-15-test/reel.mp4', facts: test },
  { id: 'rej_collage', src: '2026-11-15-motion/motion_dark_v1_rejected.mp4', facts: collage },
  { id: 'rej_motion', src: '2026-11-15-motion/motion.mp4', facts: motion },
];

for (const c of CASES) {
  const dir = path.join(HERE, c.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'facts.json'), `${JSON.stringify({ $schema: '../../../../cutroom/schemas/facts.schema.json', ...c.facts() }, null, 2)}\n`);
  if (!argv.includes('--facts-only')) {
    const out = path.join(dir, 'proxy.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(REELS, c.src), '-vf', 'scale=540:-2', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
    const mb = fs.statSync(out).size / 1048576;
    if (mb >= 2) throw new Error(`${out} is ${mb.toFixed(2)} MB, over 2 MB`);
  }
  console.log(`calibration: ${c.id} from ${c.src}`);
}
