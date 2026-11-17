// Pure logic of the reel renderer (P2-107, harness/bin/reel.mjs): storyboard checks, the timeline (frames per shot,
// transitions, beat snapping, the title card), the ffmpeg filter graph, the sound plan, marker detection, contact
// sheet times and the frame pacing check. No processes, no files: tested by reel_lib.test.mjs.
import path from 'node:path';

export const FPS = 60;
/**
 * Cut types (harness/design/CINEMATOGRAPHY.md "Editing vocabulary"). Straight cuts: hard, match, smash, jump,
 * cutaway, montage, ramp (the rig ramps the speed in). Transitions: whip (directional blur and slide), wipe, flash
 * (white burst), invisible (a short blur hides the join; time it on an occluder crossing the lens), impact (1 or 2
 * frames of white or the title on the cut), punch (crash zoom: the outgoing shot punches in, the incoming wide pulls
 * out), hold (the first `hold_s` of the shot is frozen, then everything moves). An unknown cut plays as hard.
 */
export const CUTS = ['hard', 'whip', 'match', 'flash', 'wipe', 'ramp', 'smash', 'jump', 'cutaway', 'montage', 'invisible', 'impact', 'punch', 'hold'];
/** Frames of the crash zoom: the punch-in at the end of the outgoing shot and the pull-out at the start of the next. */
export const PUNCH = { inFrames: 10, inZoom: 1.7, outFrames: 14, outZoom: 1.35 };

/** The cut a shot comes in on: its cut_in when known, else hard. */
export function cutOf(s) {
  const c = s?.cut_in || 'hard';
  return CUTS.includes(c) ? c : 'hard';
}
export const LIGHTS = ['dawn', 'afternoon', 'golden', 'night'];
/** Frames each transition overlaps the outgoing shot (0: a straight cut). */
export const OVERLAP = { whip: 8, wipe: 24, invisible: 6 };
/** The title card: a hard cut to black, a breath, then KALESH. */
export const TITLE = { blackS: 0.25, holdS: 1.25, fadeS: 0.12 };
/** Release (s) of a shot's spot sounds after its last frame when it has no L cut. */
export const RELEASE_S = 0.12;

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
    else if (d > 4) warnings.push(`shot ${id}: ${d} s is over the 4 s the cinematography guide allows`);
    if (s.cut_in && !CUTS.includes(s.cut_in)) warnings.push(`shot ${id}: cut_in ${s.cut_in} is not one of ${CUTS.join(', ')}: it plays as a hard cut`);
    if (s.cut_in === 'montage' && d > 0.7) warnings.push(`shot ${id}: a montage shot is 0.3 to 0.6 s, this one is ${d} s`);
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

/**
 * The timeline: per shot {id, frames, start (output frame), overlap (frames shared with the previous shot), cut},
 * the title {start, frames, showAt} and the total frames. With a bpm the cuts land on the beat grid (the middle of a
 * transition, the title's appearance), each shot changing length by at most half a beat.
 */
export function planTimeline(sb, { fps = FPS, title = sb?.title !== false } = {}) {
  const shots = (sb.shots || []).map((s) => ({ id: s.id, frames: Math.max(1, Math.round(Number(s.duration_s) * fps)), cut: cutOf(s) }));
  for (const [i, s] of shots.entries()) {
    const src = sb.shots[i];
    s.overlap = i === 0 ? 0 : OVERLAP[s.cut] ?? 0;
    if (s.cut === 'hold') s.hold = Math.max(1, Math.round(Number(src.hold_s ?? 0.4) * fps));
    if (s.cut === 'impact' && i > 0) s.impact = { frames: Math.min(2, Math.max(1, Math.round(Number(src.impact_frames ?? 2)))), kind: src.impact === 'title' ? 'title' : 'white' };
  }
  const beat = sb.bpm ? (60 / Number(sb.bpm)) * fps : 0;
  const minFrames = Math.round(0.3 * fps);
  // start of each shot; the cut point of shot i is its start plus half its overlap
  let start = 0;
  for (const [i, s] of shots.entries()) {
    if (i > 0) {
      const prev = shots[i - 1];
      let cut = prev.start + prev.frames - s.overlap / 2;
      if (beat) {
        const lo = prev.start + minFrames + s.overlap / 2;
        const snapped = Math.round(cut / beat) * beat;
        cut = Math.round(snapped >= lo ? snapped : Math.ceil(lo / beat) * beat);
      }
      prev.frames = Math.max(minFrames, Math.round(cut + s.overlap / 2 - prev.start));
      start = prev.start + prev.frames - s.overlap;
    }
    s.start = start;
  }
  const last = shots[shots.length - 1];
  let end = last ? last.start + last.frames : 0;
  let out = { shots, total: end, title: null, beatFrames: beat };
  if (title) {
    let showAt = end + Math.round(TITLE.blackS * fps);
    if (beat) {
      const snapped = Math.round(Math.ceil(showAt / beat) * beat);
      // the black breath before the title stays 0.1 to 0.6 s
      showAt = snapped - end > 0.6 * fps ? Math.max(end + Math.round(0.1 * fps), Math.round(Math.floor(showAt / beat) * beat)) : snapped;
      if (showAt <= end) showAt = end + Math.round(0.1 * fps);
    }
    const frames = showAt - end + Math.round(TITLE.holdS * fps);
    out.title = { start: end, frames, showAt };
    end += frames;
  }
  out.total = end;
  return out;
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

/** Times (s) of the contact sheet: every 0.5 s, plus the first and last frame of every shot and the title. */
export function contactTimes(plan, fps = FPS, step = 0.5) {
  const out = new Map();
  const add = (frame, label) => {
    const f = Math.max(0, Math.min(plan.total - 1, Math.round(frame)));
    if (!out.has(f)) out.set(f, label);
    else if (!out.get(f).includes(label)) out.set(f, `${out.get(f)} ${label}`);
  };
  for (const s of plan.shots) { add(s.start, `${s.id} first`); add(s.start + s.frames - 1, `${s.id} last`); }
  if (plan.title) add(plan.title.showAt + 2, 'title');
  for (let t = 0; t * fps < plan.total; t += step) add(t * fps, '');
  return [...out.entries()].sort((x, y) => x[0] - y[0]).map(([frame, label]) => ({ frame, t: frame / fps, label: label.trim() }));
}

/** Frame pacing of the final file: the packet times must step by exactly 1/fps. */
export function pacing(ptsTimes, fps = FPS, expectFrames = null) {
  const step = 1 / fps;
  let maxDev = 0;
  for (let i = 1; i < ptsTimes.length; i++) maxDev = Math.max(maxDev, Math.abs(ptsTimes[i] - ptsTimes[i - 1] - step));
  const even = maxDev < 0.25 * step;
  const countOk = expectFrames === null || ptsTimes.length === expectFrames;
  return { frames: ptsTimes.length, maxDevMs: maxDev * 1000, even, countOk, ok: even && countOk };
}

/** One shot's on-screen line as {text, at_s, dur_s, pos, size} (a string is shown for the whole shot). */
export function textOf(s, frames, fps = FPS) {
  if (!s.text) return null;
  const t = typeof s.text === 'string' ? { text: s.text } : s.text;
  const dur = frames / fps;
  const at = Math.max(0, Number(t.at_s ?? 0.12));
  return { text: String(t.text), at_s: at, dur_s: Math.max(0.2, Number(t.dur_s ?? dur - at - 0.06)), pos: t.pos || 'lower', size: Number(t.size || 64) };
}

/**
 * Where a shot's line sits on the reel (s): {at_s, dur_s} in reel time, kept clear of the transitions on either side,
 * so two lines never stack while a wipe or a whip shows both shots: it starts once the incoming transition is over and
 * ends when the next shot's transition begins. Null when the window is too short (under 0.3 s).
 */
export function textWindow(plan, i, t, fps = FPS) {
  const s = plan.shots[i];
  const next = plan.shots[i + 1];
  const shotStart = s.start / fps;
  const clearFrom = (s.start + (i > 0 ? s.overlap : 0)) / fps;
  const clearTo = next ? next.start / fps : (s.start + s.frames) / fps;
  const at = Math.max(shotStart + t.at_s, clearFrom + (i > 0 && s.overlap ? 0.05 : 0));
  const end = Math.min(shotStart + t.at_s + t.dur_s, clearTo - (next && next.overlap ? 0.03 : 0));
  return end - at >= 0.3 ? { at_s: at, dur_s: end - at } : null;
}

/** The font size (px at the output width) at which a line fits `maxFrac` of the frame width (bold sans estimate). */
export function fitTextSize(text, size, w, { maxFrac = 0.86, charEm = 0.58 } = {}) {
  const longest = Math.max(1, ...String(text).split('\n').map((l) => l.length));
  const scaled = size * (w / 1080);
  const width = longest * scaled * charEm;
  return width <= w * maxFrac ? scaled : (w * maxFrac) / (longest * charEm);
}

/**
 * The sound plan: [{id, file, at_s, gain_db, loop, kind}] for the ambience bed, every shot's spot effects, a whoosh
 * on every whip cut and an impact under the title. `resolve(id)` gives a file path or null; missing files are left
 * out and listed in `missing` (the render goes on without them).
 */
export function soundPlan(sb, plan, resolve, fps = FPS) {
  const items = [];
  const missing = [];
  const want = (id, rest) => {
    const file = resolve(id);
    if (file) items.push({ id, file, ...rest });
    else missing.push(id);
  };
  const total = plan.total / fps;
  if (sb.ambience) want(sb.ambience, { at_s: 0, gain_db: Number(sb.ambience_db ?? -18), loop: true, kind: 'ambience', dur_s: total });
  for (const [i, s] of (sb.shots || []).entries()) {
    const p = plan.shots[i];
    // a shot's sound lives in its own window: from its picture (J cut: audio_lead_s earlier, the sounds that start with
    // the picture start that much before it) to its last frame (L cut: audio_tail_s on into the next picture), with a
    // short release so a hard cut does not click
    const lead = Number(s.audio_lead_s || 0);
    const tail = Number(s.audio_tail_s || 0);
    const pictureS = p.start / fps;
    const endS = (p.start + p.frames) / fps + (tail > 0 ? tail : RELEASE_S);
    for (const fx of s.sfx || []) {
      const rel = Number(fx.at_s || 0);
      const at = Math.max(0, pictureS + rel - (lead > 0 && rel <= 0.05 ? lead : 0));
      if (endS - at < 0.05) continue;
      want(fx.id, { at_s: at, gain_db: Number(fx.gain_db ?? -6), loop: false, kind: 'spot', dur_s: endS - at, lead: lead > 0 && rel <= 0.05 ? lead : 0 });
    }
    if (i > 0 && p.cut === 'impact') want(sb.impact || 'sfx_reel_impact', { at_s: p.start / fps, gain_db: -5, loop: false, kind: 'impact' });
    if (i > 0 && p.cut === 'whip') want(sb.whoosh || 'sfx_reel_whoosh', { at_s: Math.max(0, (p.start + p.overlap / 2) / fps - 0.18), gain_db: -4, loop: false, kind: 'whoosh' });
  }
  if (plan.title) want(sb.impact || 'sfx_reel_impact', { at_s: plan.title.showAt / fps, gain_db: -2, loop: false, kind: 'impact' });
  if (sb.music) {
    const file = resolve(sb.music);
    if (file) items.push({ id: sb.music, file, at_s: Number(sb.music_offset_s || 0), gain_db: Number(sb.music_db ?? -3), loop: false, kind: 'music', dur_s: total });
    else missing.push(sb.music);
  }
  const ducks = items.filter((x) => x.kind === 'impact').map((x) => x.at_s);
  return { items, missing, ducks, total };
}

/** The ffmpeg audio graph of a sound plan, inputs starting at index `first`: {inputs: [args], graph, out}. */
export function audioGraph(sp, first) {
  const inputs = [];
  const parts = [];
  const labels = [];
  const T = sp.total.toFixed(3);
  parts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${T}[a_base]`);
  labels.push('[a_base]');
  sp.items.forEach((it, k) => {
    const idx = first + k; // one ffmpeg input per item (inputs holds its argument words, not one entry per input)
    inputs.push(...(it.loop ? ['-stream_loop', '-1'] : []), '-i', it.file);
    const ms = Math.round(it.at_s * 1000);
    let chain = `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${it.gain_db}dB`;
    if (it.loop || it.dur_s) chain += `,atrim=0:${(it.dur_s || sp.total).toFixed(3)}`;
    if (it.kind === 'spot' && it.dur_s) {
      if (it.lead) chain += `,afade=t=in:d=${Math.min(0.5, it.lead * 0.6).toFixed(3)}`;
      chain += `,afade=t=out:st=${Math.max(0, it.dur_s - 0.1).toFixed(3)}:d=0.1`;
    }
    if (it.kind === 'ambience') {
      chain += `,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, sp.total - 0.6).toFixed(3)}:d=0.6`;
      for (const d of sp.ducks) chain += `,volume='if(between(t,${d.toFixed(3)},${(d + 0.9).toFixed(3)}),0.3,1)':eval=frame`;
    }
    if (ms > 0) chain += `,adelay=${ms}|${ms}`;
    parts.push(`${chain}[a${k}]`);
    labels.push(`[a${k}]`);
  });
  parts.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.95,atrim=0:${T}[aout]`);
  return { inputs, graph: parts.join(';'), out: '[aout]' };
}

/**
 * The ffmpeg video graph: shot clips (inputs 0..n-1, each exactly its frames), text overlay images, flashes, whip
 * blur, xfades for whip and wipe, the title clip. `overlays` [{input, at_s, dur_s}] are full-frame RGBA images.
 * Returns {graph, out}.
 */
export function videoGraph(plan, { w, h, titleInput = null, titleStillInput = null, overlays = [], fps = FPS, wipeDir = {} }) {
  const parts = [];
  const norm = `fps=${fps},format=yuv420p,settb=1/${fps * 1000},setsar=1`;
  plan.shots.forEach((s, i) => {
    let c = `[${i}:v]trim=end_frame=${s.frames},setpts=PTS-STARTPTS,scale=${w}:${h},${norm}`;
    const next = plan.shots[i + 1];
    // whip: a directional blur over the frames on either side of the cut
    if (next && next.cut === 'whip') c += `,dblur=angle=0:radius=48:enable='gte(n,${s.frames - next.overlap - 4})'`;
    if (s.cut === 'whip' && i > 0) c += `,dblur=angle=0:radius=48:enable='lte(n,${s.overlap + 4})'`;
    // hold and release: the first frame stands still for `hold` frames, then the shot plays (its tail is dropped)
    if (s.hold) c += `,loop=loop=${s.hold - 1}:size=1:start=0,setpts=N/(${fps}*TB),trim=end_frame=${s.frames},${norm}`;
    // crash zoom: punch in over the last frames before a punch cut, pull out of the first frames after one
    const z = [];
    if (next && next.cut === 'punch') {
      const a = s.frames - PUNCH.inFrames;
      z.push(`if(gte(in,${a}),1+${(PUNCH.inZoom - 1).toFixed(3)}*pow((in-${a}+1)/${PUNCH.inFrames},2),1)`);
    }
    if (s.cut === 'punch' && i > 0) z.push(`if(lt(in,${PUNCH.outFrames}),1+${(PUNCH.outZoom - 1).toFixed(3)}*pow(1-in/${PUNCH.outFrames},2),1)`);
    if (z.length) c += `,zoompan=z='${z.join('*')}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${w}x${h}:fps=${fps},setpts=N/(${fps}*TB),${norm}`;
    parts.push(`${c}[v${i}]`);
  });
  let cur = '[v0]';
  plan.shots.forEach((s, i) => {
    if (i === 0) return;
    const out = `[c${i}]`;
    if (s.overlap > 0) {
      const tr = s.cut === 'whip' ? 'slideleft' : s.cut === 'invisible' ? 'hblur' : (wipeDir[s.id] || 'wipeleft');
      parts.push(`${cur}[v${i}]xfade=transition=${tr}:duration=${(s.overlap / fps).toFixed(4)}:offset=${(s.start / fps).toFixed(4)}${out}`);
    } else {
      parts.push(`${cur}[v${i}]concat=n=2:v=1:a=0,${norm}${out}`);
    }
    cur = out;
  });
  if (plan.title && titleInput !== null) {
    parts.push(`[${titleInput}:v]trim=end_frame=${plan.title.frames},setpts=PTS-STARTPTS,scale=${w}:${h},${norm}[vt]`);
    parts.push(`${cur}[vt]concat=n=2:v=1:a=0,${norm}[ct]`);
    cur = '[ct]';
  }
  // flashes: a white frame burst centred on the cut
  plan.shots.forEach((s, i) => {
    if (i === 0 || s.cut !== 'flash') return;
    const at = Math.max(0, s.start / fps - 0.05);
    parts.push(`color=c=white:s=${w}x${h}:r=${fps}:d=0.22,format=rgba,fade=t=in:st=0:d=0.05:alpha=1,fade=t=out:st=0.07:d=0.15:alpha=1,setpts=PTS-STARTPTS+${at.toFixed(4)}/TB[fl${i}]`);
    parts.push(`${cur}[fl${i}]overlay=eof_action=pass:format=auto[cf${i}]`);
    cur = `[cf${i}]`;
  });
  // impact frames: 1 or 2 frames of white (or the title still) covering the first frames of the incoming shot
  plan.shots.forEach((s, i) => {
    if (!s.impact) return;
    const at = (s.start / fps).toFixed(4);
    const d = (s.impact.frames / fps).toFixed(4);
    if (s.impact.kind === 'title' && titleStillInput !== null) {
      parts.push(`[${titleStillInput}:v]scale=${w}:${h},format=rgba,trim=end_frame=${s.impact.frames},setpts=PTS-STARTPTS+${at}/TB[im${i}]`);
    } else {
      parts.push(`color=c=white:s=${w}x${h}:r=${fps}:d=${d},format=rgba,setpts=PTS-STARTPTS+${at}/TB[im${i}]`);
    }
    parts.push(`${cur}[im${i}]overlay=eof_action=pass:format=auto[ci${i}]`);
    cur = `[ci${i}]`;
  });
  overlays.forEach((o, k) => {
    const fade = Math.min(0.15, o.dur_s / 4);
    parts.push(`[${o.input}:v]format=rgba,trim=duration=${o.dur_s.toFixed(4)},fade=t=in:st=0:d=${fade.toFixed(3)}:alpha=1,fade=t=out:st=${(o.dur_s - fade).toFixed(4)}:d=${fade.toFixed(3)}:alpha=1,setpts=PTS-STARTPTS+${o.at_s.toFixed(4)}/TB[tx${k}]`);
    parts.push(`${cur}[tx${k}]overlay=eof_action=pass:format=auto[co${k}]`);
    cur = `[co${k}]`;
  });
  parts.push(`${cur}${norm},trim=end_frame=${plan.total}[vout]`);
  return { graph: parts.join(';'), out: '[vout]' };
}

/** The audio file of an sfx or music id: the manifest's audio entry, else public/assets/audio/<id>.<ext>. */
export function resolveAudio(id, { root, manifest, exists }) {
  if (!id) return null;
  if (path.isAbsolute(id) || id.includes('/')) {
    const p = path.isAbsolute(id) ? id : path.join(root, id);
    return exists(p) ? p : null;
  }
  const e = manifest?.audio?.[id];
  const rel = typeof e === 'string' ? e : e?.path;
  if (rel) {
    const p = path.join(root, 'public', rel);
    if (exists(p)) return p;
  }
  for (const ext of ['wav', 'ogg', 'mp3', 'm4a', 'flac', 'aac']) {
    for (const dir of ['public/assets/audio', 'public/assets/sfx', 'public/assets/audio/sfx']) {
      const p = path.join(root, dir, `${id}.${ext}`);
      if (exists(p)) return p;
    }
  }
  return null;
}

/** The caption file: the caption, then the credits of every real image and sound. */
export function captionText(sb) {
  const lines = [String(sb.caption || sb.idea || '').trim()];
  const credits = [...(sb.credits || [])];
  if (credits.length) lines.push('', 'Credits:', ...credits.map((c) => `- ${c}`));
  return lines.join('\n') + '\n';
}

/** XML-escape for the SVG text cards. */
export function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
