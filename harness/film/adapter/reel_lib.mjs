// Pure logic of the plate renderer (P2-107, P2-488: harness/cine/plates.mjs renders, harness/bin/reel.mjs is its CLI):
// storyboard checks, the frames of each plate, the game args of a shot, marker detection, the scout still frames, the
// render passes (mattes) and the reel hook of old builds. reel.mjs no longer cuts, titles or mixes reels: motion.mjs
// is the one path to a finished cut (REELS.md "Edit rules"), and the sound plan moved to the film package (cutroom/src/sound.mjs, P2-494).
// No processes, no files: tested by reel_lib.test.mjs.

export const FPS = 60;
export const LIGHTS = ['dawn', 'afternoon', 'golden', 'night'];

/**
 * Problems that stop a render (errors) and ones worth a log line (warnings). `zones` (P2-138, zones.mjs zoneStates) is
 * { zone id: 'blockout' | 'final' }: a shot that names a `zone` is warned when that zone is still blockout (the reel shows
 * work in progress, not the final look) or is not a zone at all.
 */
export function validateStoryboard(sb, { zones = null } = {}) {
  const errors = [];
  const warnings = [];
  if (!sb || typeof sb !== 'object') return { errors: ['storyboard is not an object'], warnings };
  if (!Array.isArray(sb.shots) || !sb.shots.length) errors.push('storyboard has no shots');
  const ids = new Set();
  for (const [i, s] of (sb.shots || []).entries()) {
    const id = s?.id || `#${i}`;
    if (!s || typeof s !== 'object') { errors.push(`shot ${id} is not an object`); continue; }
    if (ids.has(id)) errors.push(`shot id ${id} is used twice`);
    ids.add(id);
    const d = Number(s.duration_s);
    if (!(d > 0)) errors.push(`shot ${id}: duration_s must be a positive number`);
    for (const k of ['audio_lead_s', 'audio_tail_s', 'hold_s']) {
      if (s[k] !== undefined && s[k] !== null && !(Number(s[k]) >= 0 && Number(s[k]) <= 3)) errors.push(`shot ${id}: ${k} must be 0 to 3 s`);
    }
    const still = isStill(s);
    if (!still) {
      if (!Array.isArray(s.keys) || !s.keys.length) errors.push(`shot ${id}: a game shot needs camera keys`);
      for (const [k, key] of (s.keys || []).entries()) {
        if (!isVec3(key?.pos)) errors.push(`shot ${id} key ${k}: pos must be [x, y, z]`);
        if (key?.look !== undefined && key.look !== null && !isVec3(key.look)) errors.push(`shot ${id} key ${k}: look must be [x, y, z]`);
      }
    } else if (!s.image) errors.push(`shot ${id}: a still shot needs an image path`);
    for (const fx of s.sfx || []) {
      if (!fx?.id) errors.push(`shot ${id}: every sfx needs an id`);
    }
    if (zones && s.zone) {
      if (!zones[s.zone]) warnings.push(`shot ${id}: zone ${s.zone} is not a zone of harness/data/zones.json`);
      else if (zones[s.zone] !== 'final') warnings.push(`shot ${id}: zone ${s.zone} is blockout: the reel shows work in progress, not the final look`);
    }
  }
  if (sb.bpm !== undefined && sb.bpm !== null && !(Number(sb.bpm) >= 40 && Number(sb.bpm) <= 240)) errors.push('bpm must be 40 to 240');
  return { errors, warnings };
}

export function isStill(s) {
  return s?.kind === 'image' || s?.kind === 'draw' || (typeof s?.image === 'string' && s.image !== '');
}

function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(Number(x))); }

/** Frames of each plate: its duration at the plate rate, at least one ([{id, frames}] in storyboard order). */
export function plateFrames(sb, fps = FPS) {
  return (sb?.shots || []).map((s) => ({ id: s.id, frames: Math.max(1, Math.round(Number(s.duration_s) * fps)) }));
}

/** The game args of a shot's launch: its light preset or hour, its spawn pin, and the scene (stills use the scaffold). */
export function shotGameArgs(s) {
  const args = ['--mute'];
  if (isStill(s)) { args.push('--scene=scaffold', '--style=none'); return args; }
  const tod = s.time_of_day ?? s.hour;
  if (typeof tod === 'string' && LIGHTS.includes(tod)) args.push(`--light=${tod}`);
  else if (Number.isFinite(Number(tod)) && tod !== null && tod !== '') args.push(`--time=${Number(tod)}`);
  const first = (s.keys || []).find((k) => k && k.hour !== undefined && k.hour !== null);
  if (first && !args.some((a) => a.startsWith('--time') || a.startsWith('--light'))) args.push(`--time=${Number(first.hour)}`);
  if (s.spawn) args.push(`--spawn=${s.spawn}`);
  return args;
}

/**
 * Finds the magenta marker frames in a row of tiny RGB frames (one [r, g, b] average per frame) and returns the
 * frame range between the first and the second marker run: {first, last, count} or {error}.
 */
export function findMarkers(avgs) {
  const isMarker = ([r, g, b]) => r > 200 && b > 200 && g < 70;
  const runs = [];
  for (let i = 0; i < avgs.length; i++) {
    if (!isMarker(avgs[i])) continue;
    if (runs.length && runs[runs.length - 1].end === i - 1) runs[runs.length - 1].end = i;
    else runs.push({ start: i, end: i });
  }
  if (runs.length < 2) return { error: `found ${runs.length} marker frame run(s), want 2 (the shot never played to the end?)`, runs };
  const a = runs[runs.length - 2];
  const b = runs[runs.length - 1];
  return { first: a.end + 1, last: b.start - 1, count: b.start - a.end - 1, runs };
}

/**
 * The scout stills of a shot: one frame per camera key at the key's time (s, clamped into the plate), labelled
 * k<index> (a still's pan and zoom keys too); a shot without keys gets its first, middle and last frame. [{frame, t, label}].
 */
export function scoutFrames(shot, frames, fps = FPS) {
  const at = (t) => Math.max(0, Math.min(frames - 1, Math.round(t * fps)));
  const keys = Array.isArray(shot?.keys) ? shot.keys : [];
  const out = keys.length
    ? keys.map((k, i) => ({ frame: at(Number(k?.t) || 0), label: `k${i}` }))
    : [{ frame: 0, label: 'first' }, { frame: Math.floor((frames - 1) / 2), label: 'middle' }, { frame: frames - 1, label: 'last' }];
  return out.map((x) => ({ ...x, t: x.frame / fps }));
}

/**
 * The render passes of one storyboard shot (P2-119): the shot itself, then one holdout matte pass per entry of its
 * `mattes` [{id, keep: [node name prefixes]}] on the identical camera path (reel_rig.gd `matte`), written as
 * <shot>__matte_<id>.mp4 for the motion engine's cutouts (harness/bin/motion.mjs).
 */
export function shotPasses(shot) {
  const out = [{ id: shot.id, shot, matte: null }];
  for (const m of Array.isArray(shot.mattes) ? shot.mattes : []) {
    if (!m || !m.id || !m.keep) continue;
    const keep = Array.isArray(m.keep) ? m.keep : [m.keep];
    const { mattes: _drop, ...rest } = shot;
    out.push({ id: `${shot.id}__matte_${m.id}`, shot: { ...rest, id: `${shot.id}__matte_${m.id}`, matte: { keep } }, matte: m.id });
  }
  return out;
}

/** Marker the rig injection leaves in an old build's debug_server.gd, so it is never patched twice. */
export const RIG_INJECT_TAG = '## reel hook injected by harness/bin/reel.mjs --build (P2-119)';

/**
 * An old build's debug_server.gd with the reel hook added (old builds before P2-107 have no `reel` method): a `reel`
 * case before the `setCamera` case and the _reel_rig() maker at the end. Returns null when the source has no
 * `"setCamera":` case to anchor on; the source unchanged when it already has the hook.
 */
export function injectReelHook(src) {
  if (/"reel":/.test(src) && /func _reel_rig\(/.test(src)) return src;
  const m = src.match(/^([ \t]+)"setCamera":/m);
  if (!m) return null;
  const ind = m[1];
  const body = `${ind}"reel":\n${ind}\treturn await _reel_rig().hook(a)\n`;
  const at = m.index;
  const fn = `\n\n${RIG_INJECT_TAG}\nfunc _reel_rig() -> Node:\n\tvar rig := get_node_or_null("ReelRig")\n\tif rig == null:\n\t\trig = load("res://debug/reel_rig.gd").new()\n\t\trig.name = "ReelRig"\n\t\tadd_child(rig)\n\treturn rig\n`;
  return src.slice(0, at) + body + src.slice(at).replace(/\s*$/, '') + fn;
}
