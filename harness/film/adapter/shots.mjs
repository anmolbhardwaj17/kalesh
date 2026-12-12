// Pure logic of the Kalesh film adapter (P2X-009; index.mjs is the adapter, harness/bin/film.mjs the CLI): a cutroom
// plan becomes a reel storyboard (reel_lib.mjs), checked against the film lane's scope (the golden corridor), with the
// capture level's size, rate and handles, and the subjects of the zone's fixed views. No processes, no files: tested by
// shots.test.mjs.
//
// A plan shot's `capture` block (only this adapter reads it) is a reel storyboard shot (keys, time_of_day, subject,
// ground_rel, stage, traffic, ease, ...) plus:
//   view      a fixed view of harness/data/zone_views.json (PD-01 views[]: name, world x, world z, heading, eye height):
//             one key at the view, looking 10 m ahead along its heading; ground_rel true (the height is over the
//             ground) and traffic null (the game's own life) unless the block names its own
//   dolly_m   with view: a second key this many metres ahead along the heading at the end of the shot (a push)
//   rise_m    with view: the end key this many metres higher (a crane)
//   from      "<storyboard file>#<shot id>": the shot of a storyboard file (a fixture), the block's own fields win
//   life      "on" | "off": traffic and people for the scout (default: the game's own)
//   expect    the scout's numbers to reproduce: { movers_min, subject_height_pct (null: a place, no node), tolerance_pts }
// The plan shot's light.time is the hour when the block names none: a number ("15", "17.5") or a word (LIGHT_HOURS,
// or a light preset of reel_lib LIGHTS). A plan shot's `speed` other than 1 is refused: in-engine slow motion is a later
// ticket (VIDEO_ENGINE_PLAN.md stage 3).

import { LIGHTS, validateStoryboard } from './reel_lib.mjs';
import { drapeErrors } from './drape.mjs';
import { fileURLToPath } from 'node:url';

/** The film lane's scope: the golden corridor in final_network game km (x0, x1, y0, y1). */
export const CORRIDOR_KM = Object.freeze([0.66, 0.74, 4.62, 4.8]);
/** Handle frames kept before the shot's first frame and after its last, at every level. */
export const HANDLES = 12;
/** The repository root: capture.drape files are named from it. */
const ROOT_DIR = fileURLToPath(new URL('../../../', import.meta.url));
/** The delivered rate of every plate. */
export const PLATE_FPS = 30;
/** Hours of the light words a DP may write. */
export const LIGHT_HOURS = Object.freeze({ dawn: 6, morning: 9, day: 12, noon: 12, afternoon: 15, golden: 17.5, dusk: 18.75, evening: 19.5, night: 22 });
const ADAPTER_KEYS = ['view', 'dolly_m', 'rise_m', 'from', 'life', 'expect'];

/** The corridor as world metres {x0, x1, z0, z1} (x = km x * 1000 + offset x, z = -(km y * 1000) + offset z). */
export function corridorBox(offset = [0, 0], km = CORRIDOR_KM) {
  const [x0, x1, y0, y1] = km;
  return { x0: x0 * 1000 + offset[0], x1: x1 * 1000 + offset[0], z0: -(y1 * 1000) + offset[1], z1: -(y0 * 1000) + offset[1] };
}

/** True when a world point [x, y, z] (or [x, z]) stands inside the box. */
export function inBox(p, box) {
  const x = Number(p[0]);
  const z = Number(p.length === 2 ? p[1] : p[2]);
  return x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
}

/** The view rows of a zone record: [{id, x, z, heading, h}]. */
export function viewRows(zone) {
  return (zone?.views || []).map(([id, x, z, heading, h]) => ({ id, x, z, heading, h }));
}

/** Subjects of the zone's fixed views: inside the corridor they may be filmed, outside they are banned with the reason. */
export function subjectsOf(zone, box, zoneId = 'PD-01') {
  const subjects = [];
  const banned = [];
  for (const v of viewRows(zone)) {
    if (inBox([v.x, v.z], box)) subjects.push({ id: v.id, what: `fixed view ${v.id} of ${zoneId}`, tags: ['view', zoneId, v.heading < 0 ? 'top' : `heading ${v.heading}`], pos: [v.x, v.h, v.z] });
    else banned.push({ id: v.id, why: 'outside the golden corridor, the film lane\'s scope (x 0.660 to 0.740 km, y 4.620 to 4.800 km)' });
  }
  return { subjects, banned };
}

const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);

/** The keys of a fixed view: one key looking 10 m ahead along the heading (a top view looks straight down), and with
 *  dolly_m or rise_m an end key at duration_s that far ahead and up. */
export function viewKeys(v, { duration_s, dolly_m = 0, rise_m = 0, fov = 60 }) {
  const top = v.heading < 0;
  const a = (v.heading * Math.PI) / 180;
  const dir = top ? [0, 0, 0] : [Math.sin(a), 0, -Math.cos(a)];
  const pos = [v.x, v.h, v.z];
  const look = top ? [v.x, 0, v.z - 0.01] : [v.x + dir[0] * 10, v.h - 0.5, v.z + dir[2] * 10];
  const keys = [{ t: 0, pos: r3(pos), look: r3(look), fov }];
  if (dolly_m || rise_m) {
    const d = [dir[0] * dolly_m, rise_m, dir[2] * dolly_m];
    keys.push({ t: duration_s, pos: r3(pos.map((p, i) => p + d[i])), look: r3(look.map((p, i) => p + d[i])), fov });
  }
  return keys;
}

/** The hour (or light preset) of a light word; null when unknown. */
export function lightOf(time) {
  if (typeof time !== 'string') return null;
  const t = time.trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(t) && Number(t) <= 24) return Number(t);
  if (LIGHTS.includes(t)) return t;
  return Object.hasOwn(LIGHT_HOURS, t) ? LIGHT_HOURS[t] : null;
}

/**
 * The storyboard of a plan: {storyboard: {date, shots}, life, expect: {shot: expect}, errors}. ctx: zone (the zone
 * views record), box (corridorBox), readStoryboard(file) for `from`. Every camera key and stage point must stand in
 * the box; every shot needs a light.
 */
export function planStoryboard(plan, { zone = null, box, readStoryboard = () => null, root = ROOT_DIR } = {}) {
  const errors = [];
  const shots = [];
  const expect = {};
  const lives = new Set();
  const views = new Map(viewRows(zone).map((v) => [v.id, v]));
  if (!plan || !Array.isArray(plan.shots) || !plan.shots.length) return { storyboard: null, life: null, expect, errors: ['plan: no shots'] };
  for (const ps of plan.shots) {
    const id = ps?.id || '?';
    const cap = ps?.capture && typeof ps.capture === 'object' ? ps.capture : {};
    if (ps.speed !== undefined && ps.speed !== 1) errors.push(`shot ${id}: speed ${ps.speed} refused, in-engine slow motion is not built yet (capture at speed 1)`);
    let base = {};
    if (cap.from) {
      const [file, sid] = String(cap.from).split('#');
      const sb = readStoryboard(file);
      const found = sb?.shots?.find((s) => s.id === (sid || id));
      if (!found) { errors.push(`shot ${id}: capture.from ${cap.from} names no shot`); continue; }
      base = { ...found };
    }
    if (cap.view) {
      const v = views.get(cap.view);
      if (!v) { errors.push(`shot ${id}: capture.view ${cap.view} is not a fixed view of the zone (${[...views.keys()].join(', ')})`); continue; }
      // a view's height is over the ground (zone_views.json: eye height), so its keys are ground relative (the rig
      // lifts them onto the loaded colliders), and the street's own traffic and people fill it (P2-489's fixture)
      base = { ...base, keys: viewKeys(v, { duration_s: ps.duration_s, dolly_m: Number(cap.dolly_m) || 0, rise_m: Number(cap.rise_m) || 0 }), stage: [v.x, v.z], ground_rel: true, traffic: null };
    } else if (cap.dolly_m !== undefined || cap.rise_m !== undefined) errors.push(`shot ${id}: dolly_m and rise_m need a view`);
    const own = Object.fromEntries(Object.entries(cap).filter(([k]) => !ADAPTER_KEYS.includes(k)));
    const shot = { ...base, ...own, id, duration_s: ps.duration_s };
    if (shot.time_of_day === undefined && shot.hour === undefined) {
      const tod = lightOf(ps.light?.time);
      if (tod === null) errors.push(`shot ${id}: light.time ${JSON.stringify(ps.light?.time)} is not an hour or a light word (${Object.keys(LIGHT_HOURS).join(', ')})`);
      else shot.time_of_day = tod;
    }
    if (cap.life !== undefined) {
      if (cap.life !== 'on' && cap.life !== 'off') errors.push(`shot ${id}: capture.life must be on or off`);
      else lives.add(cap.life);
    }
    if (cap.expect) expect[id] = cap.expect;
    // the satellite drape (P2X-014, drape.mjs): laid on the plate after the render, checked here, kept in the shot
    if (shot.drape !== undefined) errors.push(...drapeErrors(shot.drape, id, root));
    for (const [k, key] of (shot.keys || []).entries()) {
      if (Array.isArray(key?.pos) && box && !inBox(key.pos, box)) errors.push(`shot ${id} key ${k}: camera at ${key.pos.map((x) => Number(x).toFixed(1)).join(', ')} is outside the golden corridor (the film lane's scope)`);
    }
    if (Array.isArray(shot.stage) && box && !inBox(shot.stage, box)) errors.push(`shot ${id}: stage ${shot.stage.join(', ')} is outside the golden corridor`);
    shots.push(shot);
  }
  if (lives.size > 1) errors.push('plan: shots ask for life on and off; one scout runs one life');
  const storyboard = { date: plan.piece, shots };
  if (!errors.length) errors.push(...validateStoryboard(storyboard).errors);
  return { storyboard: errors.length ? null : storyboard, life: lives.size ? [...lives][0] : null, expect, errors };
}

/**
 * The scout plan of a piece before its own plan exists: { plan, errors }. One 2 s shot per subject view, in the view's
 * order, ids as given (opts.subjects; null: every view inside the box), light from the brief's mood when it is a light
 * word (golden: 17.5), else the afternoon. A subject that is not a view inside the box is refused by name.
 */
export function subjectPlan(zone, box, zoneId = 'PD-01', { subjects = null, id = 'all', mood = null } = {}) {
  const inside = subjectsOf(zone, box, zoneId);
  const ok = new Set(inside.subjects.map((x) => x.id));
  const banned = new Map(inside.banned.map((b) => [b.id, b.why]));
  const errors = [];
  if (subjects !== null && (!Array.isArray(subjects) || !subjects.length)) errors.push('scout: the piece names no subject view');
  for (const sid of subjects || []) if (!ok.has(sid)) errors.push(banned.has(sid) ? `scout: ${sid} is banned (${banned.get(sid)})` : `scout: ${sid} is not a fixed view of ${zoneId} (${[...ok].join(', ')})`);
  if (errors.length) return { plan: null, errors };
  const views = viewRows(zone).filter((v) => ok.has(v.id) && (subjects === null || subjects.includes(v.id)));
  const time = lightOf(mood) === null ? 'afternoon' : String(mood);
  const plan = { piece: id, shots: views.map((v) => ({ id: v.id, duration_s: 2, light: { time }, capture: { view: v.id, subject: { kind: 'place', id: zoneId } } })) };
  return { plan, errors };
}

/** A capture level: previs is quarter size (half each side, even), 30 fps, no sub-frame blur and no stem; final is the
 *  full shape as the 240 to 30 fps blur plate with the game's sound stem. Both keep HANDLES frames each side. */
export function levelSpec(level, shape) {
  const m = /^(\d+)x(\d+)$/.exec(String(shape));
  if (!m) throw new Error(`capture: shape must be WxH, got ${JSON.stringify(shape)}`);
  const [w, h] = [Number(m[1]), Number(m[2])];
  if (level === 'previs') return { level, size: [Math.max(2, Math.floor(w / 4) * 2), Math.max(2, Math.floor(h / 4) * 2)], blur: false, fps: PLATE_FPS, stem: false, handles: HANDLES };
  if (level === 'final') return { level, size: [w, h], blur: true, fps: PLATE_FPS, stem: true, handles: HANDLES };
  throw new Error(`capture: level must be previs or final, got ${JSON.stringify(level)}`);
}

/** The ease a shot plays with (game/cine/shot.gd: inout for two keys, else linear). */
export function easeOf(shot) {
  return shot.ease ?? ((shot.keys || []).length === 2 ? 'inout' : 'linear');
}

/** game/cine/cam_path.gd ease_t in JS. */
export function easeT(u, kind) {
  const x = Math.min(1, Math.max(0, u));
  if (kind === 'linear' || kind === 'none') return x;
  if (kind === 'in') return x * x * x;
  if (kind === 'out') { const y = 1 - x; return 1 - y * y * y; }
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** u in 0..1 where easeT(u) = e (bisection; every ease is monotonic). */
export function easeInverse(e, kind) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (easeT(mid, kind) < e) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

const lerp = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
const SCALARS = ['fov', 'roll', 'focus_m', 'hour'];

/**
 * The shot with `handleS` seconds of handles each side, on the same path: an eased shot is retimed to linear ease
 * (each key at the real time the eased path reaches it; a two-key shot, a straight line, gets a key every 1/8 of the
 * way so the easing stays), then one key each side extrapolates the first and last segment's velocity, and every key
 * moves later by handleS. Speed ramps are refused (their time warp is not retimed yet). handleS 0: the shot as it is.
 */
export function withHandles(shot, handleS) {
  if (!(handleS > 0)) return shot;
  if (shot.speed !== undefined && shot.speed !== null) throw new Error(`shot ${shot.id}: handles on a speed ramp are not built yet`);
  const keys = [...(shot.keys || [])].map((k) => ({ ...k, t: Number(k.t ?? 0) })).sort((a, b) => a.t - b.t);
  if (!keys.length) return shot;
  const d = Number(shot.duration_s);
  const ease = easeOf(shot);
  let lin = keys;
  if (keys.length > 1 && ease !== 'linear' && ease !== 'none') {
    const t0 = keys[0].t;
    const span = keys.at(-1).t - t0;
    if (keys.length === 2 && span > 0) {
      const [a, b] = keys;
      lin = Array.from({ length: 9 }, (_, i) => {
        const u = i / 8;
        const f = easeT(u, ease);
        const k = { ...a, t: u * d, pos: r3(lerp(a.pos, b.pos, f)) };
        if (a.look && b.look) k.look = r3(lerp(a.look, b.look, f));
        for (const s of SCALARS) if (Number.isFinite(a[s]) && Number.isFinite(b[s])) k[s] = a[s] + (b[s] - a[s]) * f;
        return k;
      });
    } else if (span > 0) {
      lin = keys.map((k) => ({ ...k, t: easeInverse((k.t - t0) / span, ease) * d }));
    }
  }
  const out = lin.map((k) => ({ ...k }));
  const ext = (k, from, dt) => {
    const span = k.t - from.t;
    const v = (a, b) => (span ? a.map((x, i) => (x - b[i]) / span) : a.map(() => 0));
    const e = { ...k, t: k.t + dt, pos: r3(k.pos.map((x, i) => x + v(k.pos, from.pos)[i] * dt)) };
    if (k.look && from.look) e.look = r3(k.look.map((x, i) => x + v(k.look, from.look)[i] * dt));
    return e;
  };
  if (out.length > 1) {
    out.unshift(ext(out[0], out[1], -handleS));
    out.push(ext(out.at(-1), out.at(-2), handleS));
  } else {
    out.unshift({ ...out[0], t: out[0].t - handleS });
  }
  const shifted = out.map((k) => ({ ...k, t: Math.round((k.t + handleS) * 1e6) / 1e6 }));
  return { ...shot, ease: 'linear', keys: shifted, duration_s: d + 2 * handleS };
}

/** The frame range of a plate rendered with `head` and `tail` handle frames around `frames` shot frames. */
export function handleRange(frames, head = HANDLES, tail = HANDLES) {
  return { in: head, out: head + frames, plate_in: 0, plate_out: head + frames + tail, head, tail };
}

/**
 * The scout numbers against what a fixture expects: [] when they hold, else one line per miss. stills: the scout's
 * still rows of one shot; expect: {movers_min, subject_height_pct (a number, or null for a subject with no node),
 * tolerance_pts (default 2)}.
 */
export function checkExpect(shotId, stills, expect) {
  const misses = [];
  if (!stills.length) return [`${shotId}: no stills`];
  const tol = Number.isFinite(expect.tolerance_pts) ? expect.tolerance_pts : 2;
  for (const s of stills) {
    const where = `${shotId} ${s.label} ${s.shape}`;
    const movers = Number(s.movers?.movers ?? 0);
    if (Number.isFinite(expect.movers_min) && movers < expect.movers_min) misses.push(`${where}: ${movers} movers, want ${expect.movers_min} or more`);
    if (expect.subject_height_pct !== undefined) {
      const got = s.subject && s.subject.inFrame ? Number(s.subject.fullHeightPct) : null;
      if (expect.subject_height_pct === null) {
        if (got !== null) misses.push(`${where}: subject height ${got.toFixed(1)}%, the fixture's subject has no node (null)`);
      } else if (got === null || Math.abs(got - expect.subject_height_pct) > tol) {
        misses.push(`${where}: subject height ${got === null ? 'none' : `${got.toFixed(1)}%`}, saved ${expect.subject_height_pct}% within ${tol} points`);
      }
    }
  }
  return misses;
}

/** The shape name of the scout (scout.mjs SHAPES) for a WxH shape: taller than wide is vertical. */
export function scoutShape(shape) {
  const m = /^(\d+)x(\d+)$/.exec(String(shape));
  if (!m) throw new Error(`scout: shape must be WxH, got ${JSON.stringify(shape)}`);
  return Number(m[1]) < Number(m[2]) ? 'vertical' : 'landscape';
}
