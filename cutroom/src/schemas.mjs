// The six cutroom file kinds and their validators: brief, plan, edit, sound (the cue sheet), look, delivery.
// validate(kind, doc) runs the JSON schema in schemas/<kind>.schema.json, then the rules a schema cannot say
// (an out after its in, unique ids, a silence with no source). Every error names its field.
// deriveCuts(edit) turns the clips into the cut list: cuts are never typed in an edit file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema } from './schema.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');

export const KINDS = ['brief', 'plan', 'edit', 'sound', 'look', 'delivery'];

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
  brief: (d) => d.structure.flatMap((s, i) => (s.to_s <= s.from_s ? [{ path: `structure[${i}].to_s`, message: `must be after from_s (${s.from_s}), got ${s.to_s}` }] : [])),
  plan: (d) => dupes(d.shots, 'id', 'shots'),
  edit: (d) => {
    const errors = [];
    d.clips.forEach((c, i) => {
      if (c.out <= c.in) errors.push({ path: `clips[${i}].out`, message: `must be after in (${c.in}), got ${c.out}` });
      if (c.cut_frames !== undefined && (c.cut === 'cut' || c.cut === 'smash' || c.cut === 'match') && c.cut_frames > 0) {
        errors.push({ path: `clips[${i}].cut_frames`, message: `a ${c.cut} has no length, got ${c.cut_frames}` });
      }
    });
    const length = d.clips.reduce((n, c) => n + Math.max(0, c.out - c.in), 0);
    (d.text || []).forEach((t, i) => {
      if (t.out <= t.at) errors.push({ path: `text[${i}].out`, message: `must be after at (${t.at}), got ${t.out}` });
      else if (t.out > length) errors.push({ path: `text[${i}].out`, message: `must end inside the cut (${length} frames), got ${t.out}` });
    });
    return errors;
  },
  sound: (d) => {
    const errors = dupes(d.cues, 'id', 'cues');
    d.cues.forEach((c, i) => {
      if (c.kind === 'silence' && c.source !== undefined) errors.push({ path: `cues[${i}].source`, message: 'a silence has no source' });
      if (c.kind !== 'silence' && c.source === undefined) errors.push({ path: `cues[${i}].source`, message: `is required for a ${c.kind}` });
      if (c.lead_frames !== undefined && c.lead === undefined) errors.push({ path: `cues[${i}].lead`, message: 'is required when lead_frames is set' });
    });
    return errors;
  },
  look: (d) => dupes(d.trims || [], 'shot', 'trims'),
  delivery: (d) => dupes(d.masters, 'file', 'masters'),
};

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
 * The cut list of an edit, derived from its clips: one cut where each clip after the first comes in.
 * { at: timeline frame, type, frames, from: clip index, to: clip index }. A first clip that does not start on a
 * plain cut (a dip from black) is an entry at frame 0 with from -1.
 */
export function deriveCuts(edit) {
  const cuts = [];
  let t = 0;
  edit.clips.forEach((c, i) => {
    if (i > 0 || c.cut !== 'cut') cuts.push({ at: t, type: c.cut, frames: c.cut_frames || 0, from: i - 1, to: i });
    t += c.out - c.in;
  });
  return cuts;
}
