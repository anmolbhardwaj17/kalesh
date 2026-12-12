// The eleven cutroom file kinds and their validators: brief, plan, edit, sound (the cue sheet), look, delivery,
// format (a format row, formats/*.json; the brief's values are checked against its row in src/formats.mjs), track
// (the sidecar of a music track, src/music.mjs), grade (a piece's pick of a look with per-clip trims, src/finish.mjs),
// textstyles (the style pack's text and card styles, src/textstyle.mjs) and stylepack (the optional <style>/pack.json
// that points a part of the pack elsewhere, src/stylepack.mjs).
// validate(kind, doc) runs the JSON schema in schemas/<kind>.schema.json, then the rules a schema cannot say
// (an out after its in, unique ids, a silence with no source). Every error names its field.
// deriveCuts(edit) turns the clips into the cut list: cuts are never typed in an edit file. A seam (SEAM) is a join, not a cut.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema } from './schema.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');

export const KINDS = ['brief', 'plan', 'edit', 'sound', 'look', 'delivery', 'format', 'track', 'grade', 'textstyles', 'stylepack'];

/** The cuts with no length: the incoming clip simply starts. The rest (dissolve, dips, flash, whip) take cut_frames. */
export const HARD_CUTS = ['cut', 'smash', 'match'];
/** The join that is not a cut: a planned pixel-matched handover (the outgoing clip's last frame is the incoming clip's
 * first picture, e.g. a still that becomes the game). It has no length, deriveCuts leaves it out (so the beat check,
 * the cut counts and the text rule never see it) and text may run across it; assemble joins the two sources on its frame. */
export const SEAM = 'seam';
/** Every join with no length: the hard cuts and the seam. */
export const NO_LENGTH = [...HARD_CUTS, SEAM];
/** A clip source that is a still image, shown with a designed move. */
export const IMAGE_SOURCE = /\.(png|jpe?g|webp)$/i;
const EPS = 1e-9;

/** Timeline frames a clip fills: (out - in) source frames at rate source frames per timeline frame (1 by default). */
export function clipFrames(c) {
  const n = c.out - c.in;
  const r = c.rate ?? 1;
  return r === 1 ? n : Math.max(1, Math.ceil(n / r - EPS));
}

/** Timeline frames of a whole edit: the sum of its clips (transitions start on the cut and take no frames). */
export const editFrames = (edit) => edit.clips.reduce((n, c) => n + (c.out > c.in ? clipFrames(c) : 0), 0);

/** The licences a stand-in track may carry: free to use in a posted piece, with a credit line for CC-BY. */
export const FREE_LICENCES = ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0', 'Pixabay-Content-License'];

/** The stages of the pipeline, in order. A format row lists the ones it runs, in this order. */
export const STAGES = ['treatment', 'scout', 'plan', 'previs', 'animatic', 'plates', 'edit', 'sound', 'finish', 'preflight', 'critic'];

const cache = new Map();
/** The JSON schema of a kind. */
export function schemaOf(kind) {
  if (!KINDS.includes(kind)) throw new Error(`unknown kind "${kind}" (kinds: ${KINDS.join(', ')})`);
  if (!cache.has(kind)) cache.set(kind, JSON.parse(fs.readFileSync(path.join(DIR, `${kind}.schema.json`), 'utf8')));
  return cache.get(kind);
}

const dupes = (list, key, at) => {
  const seen = new Set();
  const errors = [];
  list.forEach((x, i) => {
    const v = x?.[key];
    if (v === undefined) return;
    if (seen.has(v)) errors.push({ path: `${at}[${i}].${key}`, message: `repeats ${JSON.stringify(v)}` });
    seen.add(v);
  });
  return errors;
};

/** Rules past the schema, run only on a doc that passed it. */
const RULES = {
  brief: (d) => (d.structure || []).flatMap((s, i) => (s.to_s <= s.from_s ? [{ path: `structure[${i}].to_s`, message: `must be after from_s (${s.from_s}), got ${s.to_s}` }] : [])),
  plan: (d) => [...dupes(d.shots, 'id', 'shots'), ...(d.shots[0]?.join === SEAM ? [{ path: 'shots[0].join', message: 'a seam joins a shot to the one before it; the first shot has none' }] : [])],
  edit: (d) => {
    const errors = [];
    d.clips.forEach((c, i) => {
      const at = `clips[${i}]`;
      if (c.out <= c.in) errors.push({ path: `${at}.out`, message: `must be after in (${c.in}), got ${c.out}` });
      if (NO_LENGTH.includes(c.cut) && c.cut_frames > 0) errors.push({ path: `${at}.cut_frames`, message: `a ${c.cut} has no length, got ${c.cut_frames}` });
      if (c.cut === SEAM && i === 0) errors.push({ path: `${at}.cut`, message: 'a seam joins a clip to the one before it; the first clip has none' });
      if (!NO_LENGTH.includes(c.cut) && !(c.cut_frames > 0)) errors.push({ path: `${at}.cut_frames`, message: `a ${c.cut} needs its length in frames (1 to 48)` });
      const still = IMAGE_SOURCE.test(c.source);
      if (c.move && !still) errors.push({ path: `${at}.move`, message: `only a still image moves; ${c.source} is not one (png, jpg, webp)` });
      if (still && c.rate !== undefined) errors.push({ path: `${at}.rate`, message: 'a still has no playback rate: its move sets the speed' });
      if (still && (c.fit !== undefined || c.focus !== undefined)) errors.push({ path: `${at}.${c.fit !== undefined ? 'fit' : 'focus'}`, message: 'a still is framed by its move' });
      if (c.move && c.move.frames !== undefined && c.out > c.move.frames) errors.push({ path: `${at}.out`, message: `must be inside the move (${c.move.frames} frames), got ${c.out}` });
    });
    const length = editFrames(d);
    (d.text || []).forEach((t, i) => {
      if (t.out <= t.at) errors.push({ path: `text[${i}].out`, message: `must be after at (${t.at}), got ${t.out}` });
      else if (t.out > length) errors.push({ path: `text[${i}].out`, message: `must end inside the cut (${length} frames), got ${t.out}` });
    });
    for (const list of ['overlays', 'cards']) {
      (d[list] || []).forEach((o, i) => {
        if (o.out <= o.at) errors.push({ path: `${list}[${i}].out`, message: `must be after at (${o.at}), got ${o.out}` });
        else if (o.out > length) errors.push({ path: `${list}[${i}].out`, message: `must end inside the cut (${length} frames), got ${o.out}` });
      });
    }
    return errors;
  },
  sound: (d) => {
    const errors = dupes(d.cues, 'id', 'cues');
    d.cues.forEach((c, i) => {
      if (c.kind === 'silence' && c.source !== undefined) errors.push({ path: `cues[${i}].source`, message: 'a silence has no source' });
      if (c.kind !== 'silence' && c.source === undefined) errors.push({ path: `cues[${i}].source`, message: `is required for a ${c.kind}` });
      if (c.lead_frames !== undefined && c.lead === undefined) errors.push({ path: `cues[${i}].lead`, message: 'is required when lead_frames is set' });
      for (const k of ['from_beat', 'drop_at', 'edits']) if (c[k] !== undefined && c.kind !== 'music') errors.push({ path: `cues[${i}].${k}`, message: `is for the music only, not a ${c.kind}` });
      if (c.from_beat !== undefined && c.drop_at !== undefined) errors.push({ path: `cues[${i}].drop_at`, message: 'give from_beat or drop_at, not both' });
      if (c.duck !== undefined && ['music', 'bed', 'silence'].includes(c.kind)) errors.push({ path: `cues[${i}].duck`, message: `a ${c.kind} cannot duck the bed and the music (mark a hit)` });
    });
    return errors;
  },
  look: () => [],
  delivery: (d) => dupes(d.masters, 'file', 'masters'),
  format: formatRules,
  track: trackRules,
  grade: (d) => dupes(d.trims || [], 'clip', 'trims'),
  textstyles: () => [],
  stylepack: () => [],
};

/** A track sidecar past its schema: a real licence line, a free licence and a web source for a stand-in, a credit for CC-BY. */
function trackRules(d) {
  const e = [];
  if (!d.licence.trim()) e.push({ path: 'licence', message: 'is blank: every track needs its licence line' });
  else if (d.stand_in && !FREE_LICENCES.includes(d.licence)) e.push({ path: 'licence', message: `a stand-in must carry one of ${FREE_LICENCES.join(', ')}, got ${d.licence}` });
  if (d.stand_in && !/^https?:\/\//.test(d.source_url)) e.push({ path: 'source_url', message: `a stand-in names the web address it came from, got ${d.source_url}` });
  if (/^CC-BY/.test(d.licence) && !d.credit.trim()) e.push({ path: 'credit', message: `is required for ${d.licence}: the line printed with a posted piece` });
  if (d.owner_ok === true && d.posting_allowed === 'no') e.push({ path: 'owner_ok', message: 'the owner cannot allow posting what the licence does not (posting_allowed is no)' });
  return e;
}

const area = (size) => size.split('x').map(Number);
const rangeErrors = (r, at) => (r && r.max !== undefined && r.max < r.min ? [{ path: `${at}.max`, message: `must be at least min (${r.min}), got ${r.max}` }] : []);

/** A format row past its schema: shares add up to 1, ranges in order, stages in pipeline order, delivery inside the row. */
function formatRules(d) {
  const e = [];
  const sum = d.structure.reduce((n, a) => n + a.share, 0);
  if (Math.abs(sum - 1) > 0.001) e.push({ path: 'structure', message: `shares must add up to 1, got ${Math.round(sum * 1000) / 1000}` });
  e.push(...dupes(d.structure, 'act', 'structure'), ...dupes(d.shapes, 'size', 'shapes'));
  e.push(...rangeErrors(d.length_s, 'length_s'));
  if (d.pacing) e.push(...rangeErrors(d.pacing.shot_s, 'pacing.shot_s'));
  if (d.length_s === null && d.fps.length) e.push({ path: 'fps', message: 'must be empty for a row with no length (a still)' });
  if (d.length_s !== null && !d.fps.length) e.push({ path: 'fps', message: 'must name at least one frame rate for a row with a length' });
  if (d.length_s !== null && d.pacing === null) e.push({ path: 'pacing', message: 'is required for a row with a length' });
  d.shapes.forEach((s, i) => {
    e.push(...rangeErrors(s.length_s, `shapes[${i}].length_s`));
    if (s.length_s && d.length_s && (s.length_s.min < d.length_s.min || (d.length_s.max !== undefined && (s.length_s.max ?? Infinity) > d.length_s.max))) {
      e.push({ path: `shapes[${i}].length_s`, message: `must sit inside the row's length_s (${d.length_s.min} to ${d.length_s.max ?? 'any'})` });
    }
  });
  if (!d.shapes.some((s) => s.role === 'master')) e.push({ path: 'shapes', message: 'must have one master shape' });
  const ev = d.text.events;
  if (ev.max < ev.min) e.push({ path: 'text.events.max', message: `must be at least min (${ev.min}), got ${ev.max}` });
  if (ev.max === 0 && d.text.candidates > 0) e.push({ path: 'text.candidates', message: 'must be 0 when the row has no text events' });
  if (ev.max > 0 && d.text.candidates === 0) e.push({ path: 'text.candidates', message: 'must be at least 1 when the row has text events' });
  if (ev.max > 0 && !d.layers.includes('text')) e.push({ path: 'layers', message: 'must allow text when the row has text events' });
  if (d.audio.music === 'none') {
    for (const k of ['loudness_lufs', 'true_peak_dbtp']) if (d.audio[k] !== undefined) e.push({ path: `audio.${k}`, message: 'a row with no sound has no loudness' });
    d.layers.forEach((l, i) => { if (l === 'music' || l === 'sfx' || l === 'voice') e.push({ path: `layers[${i}]`, message: `a row with no sound allows no ${l}` }); });
  } else if (d.audio.loudness_lufs === undefined) e.push({ path: 'audio.loudness_lufs', message: `is required when music is ${d.audio.music}` });
  const sizes = d.shapes.map((s) => s.size);
  d.delivery.masters.forEach((m, i) => {
    if (!d.platforms.includes(m.platform)) e.push({ path: `delivery.masters[${i}].platform`, message: `must be one of the row's platforms (${d.platforms.join(', ') || 'none'}), got ${m.platform}` });
    if (!sizes.includes(m.shape)) e.push({ path: `delivery.masters[${i}].shape`, message: `must be one of the row's shapes (${sizes.join(', ')}), got ${m.shape}` });
  });
  const c = d.delivery.cover;
  if (c && c.safe) {
    const [cw, ch] = area(c.shape);
    const [sw, sh] = area(c.safe);
    if (sw > cw || sh > ch) e.push({ path: 'delivery.cover.safe', message: `must fit inside the cover (${c.shape}), got ${c.safe}` });
  }
  if (!d.delivery.masters.length && !d.delivery.shot_files) e.push({ path: 'delivery.masters', message: 'must list at least one master, unless the output is shot files' });
  d.stages.forEach((s, i) => {
    if (i > 0 && STAGES.indexOf(s) < STAGES.indexOf(d.stages[i - 1])) e.push({ path: `stages[${i}]`, message: `${s} must come before ${d.stages[i - 1]} (order: ${STAGES.join(', ')})` });
  });
  if (d.stages[0] !== 'treatment') e.push({ path: 'stages[0]', message: `must be treatment (every piece starts with its brief), got ${d.stages[0]}` });
  if (d.trusted_by && d.untested) e.push({ path: 'untested', message: `a row trusted by ${d.trusted_by} is not untested` });
  return e;
}

/** Validates a doc of a kind: { ok, errors: [{ path, message }] }. */
export function validate(kind, doc) {
  let errors = validateSchema(schemaOf(kind), doc);
  if (!errors.length) errors = RULES[kind](doc);
  return { ok: errors.length === 0, errors };
}

/** Reads and validates a file; a file that does not parse is one error on (file). */
export function validateFile(kind, file) {
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return { ok: false, errors: [{ path: '(file)', message: `does not parse: ${e.message.split('\n')[0]}` }] };
  }
  return validate(kind, doc);
}

/** The errors as lines: "<kind>: <path> <message>". */
export const formatErrors = (kind, errors) => errors.map((e) => `${kind}: ${e.path} ${e.message}`);

/**
 * The cut list of an edit, derived from its clips: one cut where each clip after the first comes in. A clip fills
 * clipFrames(c) timeline frames; a transition starts on its cut frame and takes no extra frames.
 * { at: timeline frame, type, frames, from: clip index, to: clip index }. A first clip that does not start on a
 * plain cut (a dip from black) is an entry at frame 0 with from -1.
 */
export function deriveCuts(edit) {
  const cuts = [];
  let t = 0;
  edit.clips.forEach((c, i) => {
    if ((i > 0 || c.cut !== 'cut') && c.cut !== SEAM) cuts.push({ at: t, type: c.cut, frames: c.cut_frames || 0, from: i - 1, to: i });
    t += clipFrames(c);
  });
  return cuts;
}
