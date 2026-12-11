// Format rows: one JSON file per format. The package's rows are in formats/; a project may add its own folder of
// rows (config "formats"). A new format is a new file, no code: every format-specific number lives in its row.
//   loadFormats(dirs)        { rows: Map id -> row, errors: [lines] }; a row is checked against schemas/format.schema.json,
//                            its id must equal its file name, and an id may be defined once only
//   checkBrief(brief, row)   the values of a brief against its row: [{ path, message }], every refusal names its field
//   validateBrief(brief, rows)  the schema, then the row
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, validateFile, formatErrors } from './schemas.mjs';

export const BUILTIN_FORMATS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'formats');

/** Reads every *.json row in the folders, in order; the first folder that defines an id owns it. */
export function loadFormats(dirs = [BUILTIN_FORMATS]) {
  const rows = new Map();
  const from = new Map();
  const errors = [];
  for (const dir of dirs) {
    let files;
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    } catch {
      errors.push(`formats: no folder at ${dir}`);
      continue;
    }
    for (const f of files) {
      const file = path.join(dir, f);
      const name = f.replace(/\.json$/, '');
      const r = validateFile('format', file);
      if (!r.ok) { errors.push(...formatErrors(`format ${name}`, r.errors)); continue; }
      const row = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (row.id !== name) { errors.push(`format ${name}: id must equal the file name, got ${row.id}`); continue; }
      if (rows.has(row.id)) { errors.push(`format ${name}: id is already defined in ${from.get(row.id)}`); continue; }
      rows.set(row.id, row);
      from.set(row.id, file);
    }
  }
  return { rows, errors, files: from };
}

const list = (xs) => xs.join(', ') || 'none';
const lengthText = (r) => (!r ? 'none' : r.max === undefined ? `${r.min} s or more` : `${r.min} to ${r.max} s`);

/** The values of a brief against its format row. The brief has passed its schema. */
export function checkBrief(b, row) {
  const e = [];
  const err = (p, m) => e.push({ path: p, message: m });
  const name = row.id;
  if (b.format !== row.id) err('format', `must be ${row.id}, got ${b.format}`);

  const sizes = row.shapes.map((s) => s.size);
  b.shapes.forEach((s, i) => { if (!sizes.includes(s)) err(`shapes[${i}]`, `${s} is not a shape of ${name} (${list(sizes)})`); });

  if (row.length_s === null) {
    if (b.length_s !== undefined) err('length_s', `${name} has no length, got ${b.length_s}`);
  } else if (b.length_s === undefined) err('length_s', `is required for ${name} (${lengthText(row.length_s)})`);
  else {
    const inside = (r) => b.length_s >= r.min && (r.max === undefined || b.length_s <= r.max);
    if (!inside(row.length_s)) err('length_s', `must be ${lengthText(row.length_s)} for ${name}, got ${b.length_s}`);
    else {
      for (const s of row.shapes.filter((x) => x.length_s && b.shapes.includes(x.size))) {
        if (!inside(s.length_s)) err('length_s', `must be ${lengthText(s.length_s)} for the ${s.size} shape of ${name}, got ${b.length_s}`);
      }
    }
  }

  if (b.fps !== undefined && !row.fps.includes(b.fps)) err('fps', `must be one of ${name}'s rates (${list(row.fps)}), got ${b.fps}`);

  if (row.length_s !== null) {
    if (!b.structure) err('structure', `is required for ${name}`);
    else if (b.length_s !== undefined) {
      const end = Math.max(...b.structure.map((s) => s.to_s));
      const i = b.structure.findIndex((s) => s.to_s === end);
      if (end > b.length_s + 1e-9) err(`structure[${i}].to_s`, `must end inside length_s (${b.length_s}), got ${end}`);
    }
    if (b.hook.first2s === undefined) err('hook.first2s', `is required for ${name}`);
  }

  const t = row.text;
  if (t.candidates === 0) {
    if (b.lines !== undefined && b.lines.length) err('lines', `${name} has no text, got ${b.lines.length} line${b.lines.length === 1 ? '' : 's'}`);
    if (b.line !== undefined) err('line', `${name} has no text`);
  } else {
    const n = (b.lines || []).length;
    if (n !== t.candidates) err('lines', `must hold ${t.candidates} candidate lines for ${name}, got ${n}`);
    (b.lines || []).forEach((l, i) => { if ([...l].length > t.max_chars) err(`lines[${i}]`, `must have at most ${t.max_chars} characters for ${name}, got ${[...l].length}`); });
    if (b.line === undefined) err('line', `is required for ${name}: the chosen one of lines`);
    else if (!(b.lines || []).includes(b.line)) err('line', `must be one of lines, got ${JSON.stringify(b.line)}`);
  }

  if (row.audio.music === 'none') {
    if (b.track !== undefined) err('track', `${name} has no sound`);
  } else if (b.track === undefined) err('track', `is required for ${name} (music ${row.audio.music})`);

  b.layers.forEach((l, i) => { if (!row.layers.includes(l)) err(`layers[${i}]`, `${l} is not allowed by ${name} (${list(row.layers)})`); });

  const plats = b.platforms || [];
  plats.forEach((p, i) => { if (!row.platforms.includes(p)) err(`platforms[${i}]`, `${p} is not a platform of ${name} (${list(row.platforms)})`); });
  if (row.platforms.length && !plats.length) err('platforms', `must name at least one of ${name}'s platforms (${list(row.platforms)})`);
  return e;
}

/** A brief against the schema, then against its row in rows: { ok, errors }. */
export function validateBrief(brief, rows) {
  const s = validate('brief', brief);
  if (!s.ok) return s;
  const row = rows.get(brief.format);
  const errors = row ? checkBrief(brief, row) : [{ path: 'format', message: `names no format row (rows: ${list([...rows.keys()].sort())})` }];
  return { ok: errors.length === 0, errors };
}
