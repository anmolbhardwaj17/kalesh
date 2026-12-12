// The project config, cutroom.config.json. Paths are relative to the config file.
//   {
//     "adapter": "./film/adapter.mjs",   the module that implements the adapter contract (src/adapter.mjs),
//                                        or the name of a built-in adapter: "footage" (a folder of clips)
//     "adapter_options": { ... },        optional, passed to a factory adapter's create(options, { dir, output })
//     "style":   "./film/style",         the style pack: fonts, text styles, looks/*.json, sound map, music folder
//     "pieces":  "./film/pieces",        one folder per piece: brief, plan, edit, sound, delivery
//     "output":  "./out/film",           plates, cuts and masters (made on first use)
//     "rules":   ["./film/RULES.md"],    the house rule files the crew reads
//     "formats": "./film/formats"        optional: the project's own format rows, added to the package's formats/
//     "music":   "./assets/music"        optional: the music folder, tracks by mood with sidecars (default the style
//                                        pack's: <style>/music, or the music folder its pack.json names)
//     "calibration": "./film/calibration" optional: the preflight's calibration set (cases.json, src/checks/index.mjs);
//                                        cutroom check refuses to run without it: no check without a case
//     "checks":  "./film/checks.json"    optional: the project's house rules data, laid over the package's checks/
//   }
// readConfig parses and resolves; checkConfig checks every part and returns one row per part for doctor.
import fs from 'node:fs';
import path from 'node:path';
import { loadAdapter, isBuiltin, builtinPath } from './adapter.mjs';
import { validateFile, formatErrors } from './schemas.mjs';
import { stylePack } from './stylepack.mjs';

export const CONFIG_NAME = 'cutroom.config.json';
export const PARTS = ['adapter', 'style', 'pieces', 'output', 'rules'];
const KNOWN = new Set([...PARTS, 'adapter_options', 'formats', 'music', 'calibration', 'checks', '$schema', 'about']);

/** Reads a config file: { file, dir, raw, paths: { adapter, style, pieces, output, rules[] }, errors }. */
export function readConfig(file) {
  const abs = path.resolve(file);
  const out = { file: abs, dir: path.dirname(abs), raw: null, paths: null, errors: [] };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    out.errors.push(e.code === 'ENOENT' ? `config: no file at ${abs}` : `config: does not parse: ${e.message.split('\n')[0]}`);
    return out;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    out.errors.push('config: must be a JSON object');
    return out;
  }
  out.raw = raw;
  for (const k of Object.keys(raw)) if (!KNOWN.has(k)) out.errors.push(`config: ${k} is not a known field (fields: ${PARTS.join(', ')})`);
  for (const k of ['adapter', 'style', 'pieces', 'output']) {
    if (typeof raw[k] !== 'string' || !raw[k]) out.errors.push(`config: ${k} is required, a path`);
  }
  if (raw.adapter_options !== undefined && (!raw.adapter_options || typeof raw.adapter_options !== 'object' || Array.isArray(raw.adapter_options))) {
    out.errors.push('config: adapter_options must be an object');
  }
  if (raw.rules !== undefined && (!Array.isArray(raw.rules) || raw.rules.some((r) => typeof r !== 'string' || !r))) {
    out.errors.push('config: rules must be a list of paths');
  }
  if (raw.formats !== undefined && (typeof raw.formats !== 'string' || !raw.formats)) out.errors.push('config: formats must be a path');
  if (raw.music !== undefined && (typeof raw.music !== 'string' || !raw.music)) out.errors.push('config: music must be a path');
  for (const k of ['calibration', 'checks']) if (raw[k] !== undefined && (typeof raw[k] !== 'string' || !raw[k])) out.errors.push(`config: ${k} must be a path`);
  const at = (p) => (typeof p === 'string' && p ? path.resolve(out.dir, p) : null);
  out.builtin = isBuiltin(raw.adapter) ? raw.adapter : null;
  out.paths = {
    adapter: out.builtin ? builtinPath(out.builtin) : at(raw.adapter),
    style: at(raw.style),
    pieces: at(raw.pieces),
    output: at(raw.output),
    rules: Array.isArray(raw.rules) ? raw.rules.map(at).filter(Boolean) : [],
    formats: at(raw.formats),
    calibration: at(raw.calibration),
    checks: at(raw.checks),
    music: raw.music !== undefined ? at(raw.music) : at(raw.style) && stylePack(at(raw.style)).music,
  };
  return out;
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** The project's adapter, made ready: a factory gets adapter_options and { dir, output }. */
export function openAdapter(cfg) {
  if (!cfg.paths || !cfg.paths.adapter) throw new Error('config: no adapter');
  return loadAdapter(cfg.paths.adapter, (cfg.raw && cfg.raw.adapter_options) || {}, { dir: cfg.dir, output: cfg.paths.output });
}

/** One row per part: { part, ok, path, detail }. The adapter module is imported to check its contract. */
export async function checkConfig(cfg) {
  const rows = [];
  const p = cfg.paths || {};
  const rel = (x) => (x ? path.relative(cfg.dir, x) || '.' : '(not set)');

  // adapter: a module path, or a built-in by name; a factory is made with adapter_options to check its contract
  const shown = cfg.builtin ? `${cfg.builtin} (built-in)` : rel(p.adapter);
  if (!p.adapter) rows.push({ part: 'adapter', ok: false, path: '(not set)', detail: 'no path' });
  else if (!isFile(p.adapter)) rows.push({ part: 'adapter', ok: false, path: shown, detail: cfg.builtin ? 'no built-in adapter of that name' : 'no such file' });
  else {
    try {
      await openAdapter(cfg);
      rows.push({ part: 'adapter', ok: true, path: shown, detail: 'subjects, scout, capture' });
    } catch (e) {
      const msg = e.message.split('\n')[0];
      rows.push({ part: 'adapter', ok: false, path: shown, detail: /^adapter: /.test(msg) ? msg : `does not load: ${msg}` });
    }
  }

  // style pack: a folder; its pack.json (when there is one) must resolve; every looks/*.json must pass the look schema
  const sp = p.style && isDir(p.style) ? stylePack(p.style) : null;
  if (!p.style || !isDir(p.style)) rows.push({ part: 'style', ok: false, path: rel(p.style), detail: 'no such folder' });
  else if (sp.errors.length) rows.push({ part: 'style', ok: false, path: rel(p.style), detail: sp.errors.join('; ') });
  else {
    const looksDir = sp.looks;
    const looks = isDir(looksDir) ? fs.readdirSync(looksDir).filter((f) => f.endsWith('.json')).sort() : [];
    const bad = looks.flatMap((f) => {
      const r = validateFile('look', path.join(looksDir, f));
      return r.ok ? [] : formatErrors(`looks/${f}`, r.errors);
    });
    rows.push(bad.length
      ? { part: 'style', ok: false, path: rel(p.style), detail: bad.join('; ') }
      : { part: 'style', ok: true, path: rel(p.style), detail: `${looks.length} look${looks.length === 1 ? '' : 's'}${sp.file ? ', parts from pack.json' : ''}` });
  }

  // pieces: a folder
  if (!p.pieces || !isDir(p.pieces)) rows.push({ part: 'pieces', ok: false, path: rel(p.pieces), detail: 'no such folder' });
  else {
    const n = fs.readdirSync(p.pieces, { withFileTypes: true }).filter((e) => e.isDirectory()).length;
    rows.push({ part: 'pieces', ok: true, path: rel(p.pieces), detail: `${n} piece${n === 1 ? '' : 's'}` });
  }

  // output: a folder, or a path whose nearest existing parent is a folder (made on first use)
  if (!p.output) rows.push({ part: 'output', ok: false, path: '(not set)', detail: 'no path' });
  else if (isDir(p.output)) rows.push({ part: 'output', ok: true, path: rel(p.output), detail: 'exists' });
  else if (fs.existsSync(p.output)) rows.push({ part: 'output', ok: false, path: rel(p.output), detail: 'is a file, not a folder' });
  else {
    let up = path.dirname(p.output);
    while (!fs.existsSync(up) && up !== path.dirname(up)) up = path.dirname(up);
    rows.push(isDir(up)
      ? { part: 'output', ok: true, path: rel(p.output), detail: 'made on first use' }
      : { part: 'output', ok: false, path: rel(p.output), detail: `parent ${up} is not a folder` });
  }

  // house rules: each file must exist
  const missing = (p.rules || []).filter((r) => !isFile(r));
  rows.push(missing.length
    ? { part: 'rules', ok: false, path: (p.rules || []).map(rel).join(', '), detail: `missing: ${missing.map(rel).join(', ')}` }
    : { part: 'rules', ok: true, path: (p.rules || []).map(rel).join(', ') || '(none)', detail: `${(p.rules || []).length} file${(p.rules || []).length === 1 ? '' : 's'}` });

  return rows;
}
