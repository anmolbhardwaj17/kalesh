// The adapter contract: the only code a project writes for cutroom.
//   subjects()                         what can be filmed today, and what is banned: { subjects: [...], banned: [...] }
//   scout(plan, shapes, opts)          stills with numbers at every camera key, in every shape. plan null: the subjects
//                                      (opts.subjects: ids of subjects(), default every one) in opts.id's folder (default
//                                      "all"); opts.mood is the brief's mood, a hint for the light
//   capture(plan, { level, shape })    plates at level "previs" (quarter size, no blur) or "final"
// Each method may be async. The module exports the methods by name, or a default object that has them, or a factory
// create(options, ctx) that returns them (ctx: { dir: the config folder, output: the output folder }).
// A config names a module by path, or a built-in adapter by name ("footage" -> adapters/footage/index.mjs).
// validateAdapter names every missing method; loadAdapter imports a module and refuses one that breaks the contract.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILTIN = /^[a-z][a-z0-9_-]*$/;

/** True when a config's adapter value names a built-in adapter rather than a path. */
export const isBuiltin = (v) => typeof v === 'string' && BUILTIN.test(v);

/** The module of a built-in adapter. */
export const builtinPath = (name) => path.join(PKG, 'adapters', name, 'index.mjs');

export const METHODS = [
  { name: 'subjects', sig: 'subjects()' },
  { name: 'scout', sig: 'scout(plan, shapes)' },  // a third argument, opts, is optional
  { name: 'capture', sig: 'capture(plan, { level, shape })' },
];

export const LEVELS = ['previs', 'final'];

/** The method holder of an imported module: its default export when that is an object, else the module. */
export const adapterOf = (mod) => (mod && typeof mod.default === 'object' && mod.default !== null ? mod.default : mod);

/** Errors for a module that breaks the contract; empty when it holds. Each error names the method. */
export function validateAdapter(mod) {
  const a = adapterOf(mod);
  if (!a || (typeof a !== 'object' && typeof a !== 'function')) return ['adapter: the module exports nothing'];
  const errors = [];
  for (const m of METHODS) {
    if (!(m.name in a)) errors.push(`adapter: missing method ${m.sig}`);
    else if (typeof a[m.name] !== 'function') errors.push(`adapter: ${m.name} must be a function, got ${typeof a[m.name]}`);
  }
  return errors;
}

/** True when a module is a factory: it has create() and none of the contract methods. */
const isFactory = (a) => a && typeof a.create === 'function' && !METHODS.some((m) => m.name in a);

/**
 * Imports an adapter module by absolute path and returns the adapter; a factory module is called with
 * create(options, ctx). Throws with every contract error, or with the factory's own refusal.
 */
export async function loadAdapter(file, options = {}, ctx = {}) {
  const mod = await import(pathToFileURL(file).href);
  const a = adapterOf(mod);
  const inst = isFactory(a) ? await a.create(options, ctx) : mod;
  const errors = validateAdapter(inst);
  if (errors.length) throw new Error(errors.join('; '));
  return adapterOf(inst);
}

/** Checks the options of a capture call: level previs or final, shape WxH. */
export function checkCaptureOptions(opts) {
  const errors = [];
  if (!opts || typeof opts !== 'object') return ['capture: options must be { level, shape }'];
  if (!LEVELS.includes(opts.level)) errors.push(`capture: level must be ${LEVELS.join(' or ')}, got ${JSON.stringify(opts.level)}`);
  if (typeof opts.shape !== 'string' || !/^[1-9]\d{1,4}x[1-9]\d{1,4}$/.test(opts.shape)) errors.push(`capture: shape must be WxH, got ${JSON.stringify(opts.shape)}`);
  return errors;
}

/** Calls capture after checking its options, so every adapter gets the same refusal. */
export async function capture(adapter, plan, opts) {
  const errors = checkCaptureOptions(opts);
  if (errors.length) throw new Error(errors.join('; '));
  return adapter.capture(plan, { level: opts.level, shape: opts.shape });
}

const TOKEN = (id) => new RegExp(`(^|[^A-Za-z0-9_])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Za-z0-9_])`);

/** Every string of a value, nested in arrays and objects, skipping the keys in `skip`. */
function strings(v, skip, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, skip, out);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!skip.includes(k)) strings(x, skip, out);
  return out;
}

/**
 * The subjects a piece's scout films, before its plan exists: { ids, by, errors }. brief: the piece's brief; list: the
 * adapter's subjects() ({ subjects: [{ id }], banned: [{ id, why }] }). The brief's `subjects` wins (every id must be a
 * subject; a banned or unknown one is refused); without it, the subject ids the brief's text names as whole words, in
 * the adapter's order (its `never` list is not read: a subject named there is ruled out, not asked for). A brief that
 * names none is refused: a scout of every subject is not a piece's scout.
 */
export function pickSubjects(brief, list) {
  const known = (list?.subjects || []).map((s) => s.id);
  const banned = new Map((list?.banned || []).map((b) => [b.id, b.why]));
  const id = brief?.id || '?';
  if (Array.isArray(brief?.subjects) && brief.subjects.length) {
    const errors = brief.subjects.flatMap((s) => (known.includes(s) ? [] : [banned.has(s) ? `brief ${id}: subject ${s} is banned (${banned.get(s)})` : `brief ${id}: subject ${s} is not a subject of the adapter (${known.join(', ') || 'none'})`]));
    return { ids: errors.length ? [] : [...new Set(brief.subjects)], by: 'subjects', errors };
  }
  const text = strings(brief, ['never', 'id']);
  const ids = known.filter((k) => text.some((t) => TOKEN(k).test(t)));
  if (!ids.length) return { ids, by: 'text', errors: [`brief ${id} names no subject of the adapter: give "subjects" or name one of ${known.join(', ') || '(none)'} in its text`] };
  return { ids, by: 'text', errors: [] };
}

/** The clip ids of a scout result: its clips (footage), else the shots of its stills (an engine), in first-seen order. */
export function scoutClips(r) {
  if (Array.isArray(r?.clips) && r.clips.length) return [...new Set(r.clips.map((c) => (typeof c === 'string' ? c : c?.id)).filter(Boolean))];
  return [...new Set((Array.isArray(r?.stills) ? r.stills : []).map((s) => s?.shot).filter(Boolean))];
}
