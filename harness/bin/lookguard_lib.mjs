// Look guards, two tripwire tests that fail (P2-947, enforcement E3 of harness/design/audits/2026-12-03_FLOW_AUDIT_AND_WORLD_PLAN.md): the pure
// logic behind harness/bin/lookguard.mjs and harness/bin/lookguard.test.mjs. Node built-ins only, seconds to run.
//
// 1. Frozen code prop kinds (rule lk_blender_makes_code_places): every file of game/world/props/kinds/ (Godot's .uid
//    and .import side files and dot files aside) must be listed in harness/data/blockout_kinds.json with a reason. The
//    list is the freeze of 2026-12-03: a new code kind is refused unless someone writes it down as blockout, on
//    purpose, with why. A listed kind whose file is gone is reported (stale), never a failure: removing one is good.
//
// 2. A noise ceiling in the five look shaders (rule lk_wear_built_into_the_asset): the noise calls of lib_surface,
//    crowd_body, road_b, wear_ground and vehicle_b (each with every file it #includes, recursively) are counted and
//    held under harness/data/noise_ceiling.json. A count may fall; a count over its ceiling fails unless each extra
//    line is in harness/data/noise_exceptions.json with a reason (an excepted line is not counted at all).
//
// What a noise call is (comments stripped first):
//   - a call of a noise function: a function defined in the shader's include closure whose name reads as noise
//     (NOISE_NAME), whose body reads a noise texture (a sampler uniform with "noise" in its name) or holds a hash
//     idiom (fract(sin( or an integer bit mix like `h ^ (h >> 16u)`), or a name in the ceiling file's `noise_fns`;
//     calls inside other noise functions count too (an fbm that adds an octave adds a call);
//   - outside a noise function's body: a direct read of a noise texture, or an inline fract(sin( hash.
// The definition line of a function is not a call. A sin() wave pattern is not noise here (FOLLOW-UP in P2-947).
import fs from 'node:fs';
import path from 'node:path';

export const KINDS_FILE = 'harness/data/blockout_kinds.json';
export const CEILING_FILE = 'harness/data/noise_ceiling.json';
export const EXCEPTIONS_FILE = 'harness/data/noise_exceptions.json';
export const KINDS_DIR = 'game/world/props/kinds';

export const NOISE_NAME = /(noise|hash|fbm|voronoi|worley|perlin|simplex|cellular|random|^rand$|^rnd$|^vn$|_vn$|^[hn]\d+[a-z]?$)/i;
const HASH_IDIOM = /fract\s*\(\s*sin\s*\(|\^=?\s*\(?\s*\w+\s*>>\s*\d+u?/;
const INLINE_HASH = /fract\s*\(\s*sin\s*\(/g;
const GLSL_KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'return', 'else', 'do']);
// Godot's entry points are never noise functions (their direct noise reads count as calls instead).
const ENTRY_POINTS = new Set(['vertex', 'fragment', 'light', 'start', 'process']);

// ---------------------------------------------------------------- kinds

// The files of the kinds folder a kind is made of: every file but Godot's side files (.uid, .import) and dot files.
export function kindFiles(names) {
  return names.filter((n) => !n.startsWith('.') && !/\.(uid|import)$/.test(n)).sort();
}

export function listKindFiles(dir) {
  return kindFiles(fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name));
}

// list: the parsed blockout_kinds.json ({ kinds: [{ file, reason }] }). Returns { ok, unlisted, noReason, duplicate,
// stale, errors } where errors is the list of lines that fail the check.
export function checkKinds(files, list) {
  const errors = [];
  const entries = Array.isArray(list?.kinds) ? list.kinds : null;
  if (!entries) return { ok: false, unlisted: files.slice(), noReason: [], duplicate: [], stale: [], errors: [`${KINDS_FILE}: "kinds" must be a list of { file, reason }`] };
  const byFile = new Map();
  const duplicate = [];
  const noReason = [];
  for (const e of entries) {
    const f = typeof e?.file === 'string' ? e.file : '';
    if (!f) { errors.push(`${KINDS_FILE}: an entry has no file: ${JSON.stringify(e)}`); continue; }
    if (byFile.has(f)) duplicate.push(f);
    byFile.set(f, e);
    if (typeof e.reason !== 'string' || e.reason.trim().length < 3) noReason.push(f);
  }
  const unlisted = files.filter((f) => !byFile.has(f));
  const have = new Set(files);
  const stale = [...byFile.keys()].filter((f) => !have.has(f)).sort();
  for (const f of unlisted) errors.push(`new code kind ${KINDS_DIR}/${f}: not in ${KINDS_FILE}. Repeating things are modelled in Blender and code only places them (lk_blender_makes_code_places); a code kind is allowed only as blockout, listed with a reason`);
  for (const f of noReason) errors.push(`${KINDS_FILE}: ${f} has no reason`);
  for (const f of duplicate) errors.push(`${KINDS_FILE}: ${f} is listed twice`);
  return { ok: errors.length === 0, unlisted, noReason, duplicate, stale, errors };
}

// ---------------------------------------------------------------- shader parsing

// Comments blanked out with spaces, newlines kept, so offsets and line numbers stay those of the file.
export function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') { out += ' '; i++; }
    } else if (c === '/' && d === '*') {
      out += '  '; i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; }
      if (i < n) { out += '  '; i += 2; }
    } else if (c === '"') {
      // a string (only #include paths in a shader): kept as is
      const j = src.indexOf('"', i + 1);
      const end = j < 0 ? n : j + 1;
      out += src.slice(i, end); i = end;
    } else { out += c; i++; }
  }
  return out;
}

export function includesOf(src) {
  const out = [];
  const re = /^\s*#include\s+"([^"]+)"/gm;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

// res://x/y -> <gameDir>/x/y; a relative include from the including file's folder.
export function resolveInclude(inc, fromFile, gameDir) {
  if (inc.startsWith('res://')) return path.join(gameDir, inc.slice('res://'.length));
  return path.join(path.dirname(fromFile), inc);
}

// The function definitions of a stripped source: { name, defStart (offset of the name), bodyStart, bodyEnd }.
export function functionsOf(code) {
  const out = [];
  const re = /\b([A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*\(([^()]*)\)\s*\{/g;
  let m;
  while ((m = re.exec(code))) {
    const [, type, name] = m;
    if (GLSL_KEYWORDS.has(type) || GLSL_KEYWORDS.has(name) || type === 'return' || type === 'else') continue;
    const bodyStart = m.index + m[0].length - 1;
    let depth = 0;
    let j = bodyStart;
    for (; j < code.length; j++) {
      if (code[j] === '{') depth++;
      else if (code[j] === '}') { depth--; if (depth === 0) break; }
    }
    out.push({ name, defStart: m.index + m[0].indexOf(name, type.length), bodyStart, bodyEnd: j });
    re.lastIndex = j + 1;
  }
  return out;
}

export function noiseSamplers(code) {
  const out = new Set();
  const re = /\buniform\s+(?:[iu]?sampler\w*)\s+([A-Za-z_]\w*)/g;
  let m;
  while ((m = re.exec(code))) if (/noise/i.test(m[1])) out.add(m[1]);
  return out;
}

// The 1-based line of an offset, by a binary search over the line starts (starts[i]: the offset of line i + 1).
function lineStarts(text) {
  const out = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) out.push(i + 1);
  return out;
}
function lineOf(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
  return lo + 1;
}

// The files of a shader's include closure, the shader first, each once (an include cycle stops).
// read(file) -> text or null. Returns { files: [{ file, src, code }], missing: [file] }.
export function closure(entry, gameDir, read) {
  const files = [];
  const missing = [];
  const seen = new Set();
  const walk = (file) => {
    const key = path.resolve(file);
    if (seen.has(key)) return;
    seen.add(key);
    const src = read(file);
    if (src == null) { missing.push(file); return; }
    const code = stripComments(src);
    files.push({ file, src, code });
    for (const inc of includesOf(code)) walk(resolveInclude(inc, file, gameDir));
  };
  walk(entry);
  return { files, missing };
}

// The noise calls of one shader's include closure.
// opts: { noiseFns: [names], rel(file) -> repo path for reports }
// Returns { fns: [noise function names], hits: [{ file, line, text, what }] }.
export function noiseHits(files, opts = {}) {
  const rel = opts.rel || ((f) => f);
  const samplers = new Set();
  for (const f of files) for (const s of noiseSamplers(f.code)) samplers.add(s);
  const samplerRe = samplers.size ? new RegExp(`\\b(?:texture\\w*)\\s*\\(\\s*(?:${[...samplers].join('|')})\\b`, 'g') : null;
  const listed = new Set(opts.noiseFns || []);
  const fnsByFile = new Map();
  const noiseFns = new Set();
  for (const f of files) {
    const fns = functionsOf(f.code);
    fnsByFile.set(f, fns);
    for (const fn of fns) {
      const body = f.code.slice(fn.bodyStart, fn.bodyEnd + 1);
      samplerRe && (samplerRe.lastIndex = 0);
      if (ENTRY_POINTS.has(fn.name)) continue;
      if (listed.has(fn.name) || NOISE_NAME.test(fn.name) || HASH_IDIOM.test(body) || (samplerRe && samplerRe.test(body))) noiseFns.add(fn.name);
    }
  }
  for (const n of listed) noiseFns.add(n);
  const hits = [];
  const lines = (f) => (f._lines ||= f.src.split('\n'));
  const starts = new Map(files.map((f) => [f, lineStarts(f.code)]));
  const push = (f, off, what) => {
    const line = lineOf(starts.get(f), off);
    hits.push({ file: rel(f.file), line, text: (lines(f)[line - 1] || '').trim(), what });
  };
  const callRe = noiseFns.size ? new RegExp(`\\b(${[...noiseFns].join('|')})\\s*\\(`, 'g') : null;
  for (const f of files) {
    const fns = fnsByFile.get(f);
    const defs = new Set(fns.map((fn) => fn.defStart));
    const insideNoise = (off) => fns.some((fn) => noiseFns.has(fn.name) && off > fn.bodyStart && off < fn.bodyEnd);
    let m;
    if (callRe) {
      callRe.lastIndex = 0;
      while ((m = callRe.exec(f.code))) if (!defs.has(m.index)) push(f, m.index, m[1]);
    }
    if (samplerRe) {
      samplerRe.lastIndex = 0;
      while ((m = samplerRe.exec(f.code))) if (!insideNoise(m.index)) push(f, m.index, 'noise texture');
    }
    INLINE_HASH.lastIndex = 0;
    while ((m = INLINE_HASH.exec(f.code))) if (!insideNoise(m.index)) push(f, m.index, 'fract(sin()');
  }
  hits.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  return { fns: [...noiseFns].sort(), hits };
}

// ---------------------------------------------------------------- the ceiling

const normText = (s) => String(s).trim().replace(/\s+/g, ' ');

// counts: { shader: { total, files: { file: n }, hits } } (after the exceptions); ceiling: the parsed
// noise_ceiling.json ({ shaders: { name: { file, ceiling } } }); exceptions: parsed noise_exceptions.json
// ({ exceptions: [{ file, line, reason }] }). Returns { ok, errors, notes, rows }.
export function checkNoise(counts, ceiling, exceptions, missing = {}) {
  const errors = [];
  const notes = [];
  const rows = [];
  const shaders = ceiling?.shaders && typeof ceiling.shaders === 'object' ? ceiling.shaders : null;
  if (!shaders) return { ok: false, errors: [`${CEILING_FILE}: "shaders" must be a map of name -> { file, ceiling }`], notes, rows };
  for (const e of exceptions?.exceptions || []) {
    if (typeof e?.reason !== 'string' || e.reason.trim().length < 3) errors.push(`${EXCEPTIONS_FILE}: the line ${JSON.stringify(e?.line)} of ${e?.file} has no reason`);
  }
  for (const [name, row] of Object.entries(shaders)) {
    if (missing[name]?.length) { errors.push(`${name}: missing shader files ${missing[name].join(', ')}`); continue; }
    const c = counts[name];
    if (!c) { errors.push(`${name}: not counted`); continue; }
    const cap = Number(row.ceiling);
    if (!Number.isInteger(cap) || cap < 0) { errors.push(`${CEILING_FILE}: ${name} has no whole-number ceiling`); continue; }
    rows.push({ shader: name, count: c.total, ceiling: cap, excepted: c.excepted });
    if (c.total > cap) {
      const was = row.files || {};
      const rose = Object.entries(c.files).filter(([f, n]) => n > (was[f] || 0)).map(([f, n]) => `${f} ${was[f] || 0} -> ${n}`);
      errors.push(`${name}: ${c.total} noise calls, ceiling ${cap}. Wear, dirt and stains come baked into the asset, never shader noise in the street (lk_wear_built_into_the_asset). Remove the new calls, or put each new line in ${EXCEPTIONS_FILE} with a reason. Rose: ${rose.join('; ') || 'see the per-file counts'}`);
    } else if (c.total < cap) {
      notes.push(`${name}: ${c.total} noise calls, under its ceiling ${cap} (run lookguard.mjs lower to hold the gain)`);
    }
  }
  for (const name of Object.keys(counts)) if (!shaders[name]) errors.push(`${name}: counted but has no ceiling`);
  return { ok: errors.length === 0, errors, notes, rows };
}

// Apply the exceptions to one shader's hits: { total, files, hits, excepted, used: Set of exception indexes }.
export function applyExceptions(hits, exceptions) {
  const list = exceptions?.exceptions || [];
  const keys = list.map((e) => `${e.file}\u0000${normText(e.line)}`);
  const used = new Set();
  const kept = [];
  let excepted = 0;
  for (const h of hits) {
    const k = keys.indexOf(`${h.file}\u0000${normText(h.text)}`);
    if (k >= 0) { used.add(k); excepted++; continue; }
    kept.push(h);
  }
  const files = {};
  for (const h of kept) files[h.file] = (files[h.file] || 0) + 1;
  return { total: kept.length, files, hits: kept, excepted, used };
}

// Count every shader of the ceiling file under root. Returns { counts, missing, staleExceptions, fns }.
export function countAll(root, ceiling, exceptions, read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }) {
  const gameDir = path.join(root, 'game');
  const rel = (f) => path.relative(root, f).split(path.sep).join('/');
  const counts = {};
  const missing = {};
  const fns = {};
  const used = new Set();
  for (const [name, row] of Object.entries(ceiling?.shaders || {})) {
    const cl = closure(path.join(root, row.file), gameDir, read);
    if (cl.missing.length) { missing[name] = cl.missing.map(rel); continue; }
    const { hits, fns: f } = noiseHits(cl.files, { noiseFns: ceiling.noise_fns, rel });
    const c = applyExceptions(hits, exceptions);
    for (const u of c.used) used.add(u);
    counts[name] = { total: c.total, files: c.files, hits: c.hits, excepted: c.excepted };
    fns[name] = f;
  }
  const staleExceptions = (exceptions?.exceptions || []).filter((_, i) => !used.has(i));
  return { counts, missing, staleExceptions, fns };
}

// The ceiling file with each ceiling lowered to today's count where today is lower (never raised), per-file counts
// rewritten for the lowered rows. Returns { ceiling, lowered: [{ shader, from, to }] }.
export function lowerCeiling(ceiling, counts) {
  const out = JSON.parse(JSON.stringify(ceiling));
  const lowered = [];
  for (const [name, row] of Object.entries(out.shaders || {})) {
    const c = counts[name];
    if (!c || c.total >= row.ceiling) continue;
    lowered.push({ shader: name, from: row.ceiling, to: c.total });
    row.ceiling = c.total;
    row.files = { ...c.files };
  }
  return { ceiling: out, lowered };
}
