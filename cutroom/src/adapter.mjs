// The adapter contract: the only code a project writes for cutroom.
//   subjects()                         what can be filmed today, and what is banned: { subjects: [...], banned: [...] }
//   scout(plan, shapes)                stills with numbers at every camera key, in every shape
//   capture(plan, { level, shape })    plates at level "previs" (quarter size, no blur) or "final"
// Each method may be async. The module exports the methods by name, or a default object that has them.
// validateAdapter names every missing method; loadAdapter imports a module and refuses one that breaks the contract.
import { pathToFileURL } from 'node:url';

export const METHODS = [
  { name: 'subjects', sig: 'subjects()' },
  { name: 'scout', sig: 'scout(plan, shapes)' },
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

/** Imports an adapter module by absolute path; throws with every contract error. */
export async function loadAdapter(file) {
  const mod = await import(pathToFileURL(file).href);
  const errors = validateAdapter(mod);
  if (errors.length) throw new Error(errors.join('; '));
  return adapterOf(mod);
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
