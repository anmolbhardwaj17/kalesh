// Pure rules of the car converter (P2-566, tools/vehicles/convert.mjs): the flags, which file of a download is the
// model, where the GLB goes, which archives hold its textures, and the judgement of Blender's report (a missing
// texture or a size off the car's sheet is a named problem, never fixed quietly). No file or process access here.
import path from 'node:path';

export const USAGE = `usage: node tools/vehicles/convert.mjs <file> [--length <m> | --sheet <body id>] [--scale <f>] [--textures <archive|dir>]... [--pick <name>] [--drop <regex>] [--out <file.glb>] [--force] [--keep-going] [--dry]
  <file>: a car download in assets_inbox/vehicles_raw: .fbx, .obj (its .mtl beside it), .blend, .gltf, or a .zip/.rar
          holding one of them. Sibling archives named <stem>*.zip|.rar (r8.textures.rar for r8.fbx) are unpacked as
          texture folders. Archives unpack into <stem>_unpacked/ beside them; originals are never moved or deleted.
  --length <m> / --sheet <id>  the real length (or the dimension sheet game/data/vehicles/platform/bodies/<id>.json)
          the size is checked against; without either a plausible car range (2.5 to 13 m long) is checked.
  --scale <f>  multiply the model by f (only when the report asked for it; never applied by itself).
  --pick <name>  which model file inside an archive when it holds several.
  --drop <regex>  leave out the objects whose names match (a ground plane, a backdrop: the report names them).
  --out  the GLB path (default <dir>/<stem>.glb beside the input). An existing GLB not written by this tool is never
          overwritten; --force overwrites only one this tool wrote.
  --keep-going  exit 0 even with problems (the GLB is written either way; problems are listed by name).
  --dry  import and report only, write no GLB.
Exit: 0 clean, 3 written with problems, 2 bad flags or input, 1 a failure.`;

export const MODEL_EXT = { '.blend': 'blend', '.fbx': 'fbx', '.obj': 'obj', '.gltf': 'gltf', '.glb': 'gltf' };
export const ARCHIVE_EXT = ['.zip', '.rar', '.7z'];
/** Preferred model format when a download holds several: the richest first. */
export const PREFER = ['blend', 'fbx', 'gltf', 'obj'];
/** A car (or bus or truck) is 2.5 to 13 m long when no sheet is given. */
export const PLAUSIBLE_M = [2.5, 13];
/** ...and at most this wide and high (a bus is 2.6 m wide and 3.8 m high): more means an extra object or a bad axis. */
export const MAX_WIDTH_M = 3.2;
export const MAX_HEIGHT_M = 4.6;
/** Off the sheet by more than this share of the length (or 15% of the height) is a scale problem. */
export const LENGTH_TOL = 0.08;
export const HEIGHT_TOL = 0.15;

export class UsageError extends Error {}

/** argv (after node and the script) to options; throws UsageError on a wrong flag, a missing value or no file. */
export function parseArgs(argv) {
  const o = { files: [], textures: [], force: false, keepGoing: false, dry: false, help: false };
  const num = (flag, v) => {
    const n = Number(v);
    if (v === undefined || !Number.isFinite(n) || n <= 0) throw new UsageError(`${flag} needs a positive number`);
    return n;
  };
  const val = (flag, v) => {
    if (v === undefined || v.startsWith('--')) throw new UsageError(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--length') o.length = num(a, argv[++i]);
    else if (a === '--sheet') o.sheet = val(a, argv[++i]);
    else if (a === '--scale') o.scale = num(a, argv[++i]);
    else if (a === '--textures') o.textures.push(val(a, argv[++i]));
    else if (a === '--pick') o.pick = val(a, argv[++i]);
    else if (a === '--drop') {
      o.drop = val(a, argv[++i]);
      try { new RegExp(o.drop); } catch { throw new UsageError(`--drop ${o.drop}: not a regular expression`); }
    }
    else if (a === '--out') o.out = val(a, argv[++i]);
    else if (a === '--force') o.force = true;
    else if (a === '--keep-going') o.keepGoing = true;
    else if (a === '--dry') o.dry = true;
    else if (a.startsWith('-')) throw new UsageError(`unknown flag ${a}`);
    else o.files.push(a);
  }
  if (o.help) return o;
  if (o.files.length !== 1) throw new UsageError(o.files.length ? `one file at a time (got ${o.files.length})` : 'no input file');
  if (o.length && o.sheet) throw new UsageError('--length and --sheet together: give one');
  if (o.sheet && !/^[a-z0-9_]+$/.test(o.sheet)) throw new UsageError(`--sheet ${o.sheet}: not a body id`);
  if (o.out && !o.out.toLowerCase().endsWith('.glb')) throw new UsageError('--out must end in .glb');
  return o;
}

/** The input's kind: {kind: 'archive'|'blend'|'fbx'|'obj'|'gltf'|null, ext}. `x.blend.zip` and `x.fbx.zip` are archives. */
export function kindOf(file) {
  const low = file.toLowerCase();
  const ext = path.extname(low);
  if (ARCHIVE_EXT.includes(ext)) return { kind: 'archive', ext };
  return { kind: MODEL_EXT[ext] || null, ext };
}

/** The car's stem: the file name without its archive and model extensions (`Audi R8.fbx.zip` gives `Audi R8`). */
export function stemOf(file) {
  let b = path.basename(file);
  for (;;) {
    const e = path.extname(b).toLowerCase();
    if (e && (ARCHIVE_EXT.includes(e) || MODEL_EXT[e] || e === '.textures' || e === '.tex')) b = b.slice(0, -e.length);
    else return b;
  }
}

/** A file name safe for the raw folder: lower case, runs of other characters to one underscore. */
export function cleanName(stem) {
  const s = stem.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return s || 'car';
}

/** The folder an archive unpacks into, beside it. */
export function unpackDir(archive) {
  return path.join(path.dirname(archive), `${cleanName(stemOf(archive))}_unpacked`);
}

/** Sibling archives that carry a model's textures: same stem prefix (case and punctuation ignored), not the input. */
export function textureArchives(input, siblings) {
  const key = cleanName(stemOf(input));
  return siblings
    .filter((f) => path.resolve(f) !== path.resolve(input) && kindOf(f).kind === 'archive')
    .filter((f) => {
      const s = cleanName(stemOf(f));
      return s === key || s.startsWith(key + '_') || s === key + 'textures' || s.startsWith(key + 'tex');
    })
    .sort();
}

/** The model file among an unpacked archive's files: the richest format, then --pick, then the largest. Throws named. */
export function pickModel(files, opts = {}) {
  const models = files.filter((f) => kindOf(f.path || f).kind && kindOf(f.path || f).kind !== 'archive' && !/__MACOSX|\/\._/.test(f.path || f));
  const p = (f) => f.path || f;
  if (opts.pick) {
    const hit = models.filter((f) => path.basename(p(f)).toLowerCase() === opts.pick.toLowerCase() || p(f).toLowerCase().endsWith(opts.pick.toLowerCase()));
    if (hit.length !== 1) throw new Error(`pick_not_found:${opts.pick} (models: ${models.map((f) => path.basename(p(f))).join(', ') || 'none'})`);
    return p(hit[0]);
  }
  if (!models.length) throw new Error('no_model_in_archive');
  for (const k of PREFER) {
    const of = models.filter((f) => kindOf(p(f)).kind === k && !(k === 'blend' && /\.blend\d+$/.test(p(f))));
    if (!of.length) continue;
    if (of.length > 1 && of.some((f) => f.size === undefined)) throw new Error(`several_models:${of.map((f) => path.basename(p(f))).join(', ')} (pass --pick)`);
    return p(of.sort((a, b) => (b.size || 0) - (a.size || 0))[0]);
  }
  throw new Error('no_model_in_archive');
}

/** Where the GLB goes: --out, else <dir of the original input>/<clean stem>.glb. */
export function outPath(input, opts = {}) {
  if (opts.out) return path.resolve(opts.out);
  return path.join(path.dirname(path.resolve(input)), `${cleanName(stemOf(input))}.glb`);
}

/** May the tool write to `out`? exists: the file is there; ours: it carries the converter's mark. */
export function mayWrite(out, { exists, ours }, opts = {}) {
  if (!exists) return { ok: true };
  if (!ours) return { ok: false, why: `refuse_overwrite:${out} is not a converted file (an owner original?); pass --out` };
  if (!opts.force) return { ok: false, why: `exists:${out} (written by this tool; --force to replace)` };
  return { ok: true };
}

/** The real size to check against: {length, width?, height?, from} or null. sheet: the body file's sheet block. */
export function expectedSize(opts, sheet) {
  if (opts.length) return { length: opts.length, from: '--length' };
  if (!opts.sheet) return null;
  const v = (k) => (sheet && sheet[k] && typeof sheet[k].value === 'number' ? sheet[k].value : undefined);
  if (!v('length_m')) throw new Error(`sheet_no_length:${opts.sheet}`);
  return { length: v('length_m'), width: v('width_m'), height: v('height_m'), from: `sheet ${opts.sheet}` };
}

/** Blender bounds (Z up) to the car's size in metres: length the longer ground axis, width the shorter, height up. */
export function sizeOf(bounds) {
  if (!bounds) return null;
  const [lo, hi] = bounds;
  const d = hi.map((v, i) => v - lo[i]);
  const r = (x) => Math.round(x * 1000) / 1000;
  return { length: r(Math.max(d[0], d[1])), width: r(Math.min(d[0], d[1])), height: r(d[2]), along: d[0] >= d[1] ? 'x' : 'y' };
}

/** Problems in Blender's report, each a named line. The converter never repairs them on its own. */
export function judge(report, expected) {
  const out = [];
  const im = report.images || {};
  for (const m of im.missing || [])
    out.push(`missing texture: ${m.file || m.image} (image ${m.image}${m.unreadable ? ', unreadable file' : ''}; materials ${(m.materials || []).join(', ')})`);
  const size = sizeOf(report.bounds);
  const big = (report.biggest || []).slice(0, 3).map((b) => `${b.name} ${b.size.join(' x ')} m`).join(', ');
  if (!size) out.push('no meshes: the file has no visible mesh objects');
  else {
    if (expected) {
      const k = size.length / expected.length;
      if (Math.abs(k - 1) > LENGTH_TOL)
        out.push(`wrong scale: length ${size.length} m, ${expected.from} says ${expected.length} m (x${k.toPrecision(3)}); rerun with --scale ${(1 / k).toPrecision(4)} if the file is right otherwise`);
      if (expected.height && Math.abs(size.height / expected.height - 1) > HEIGHT_TOL && Math.abs(k - 1) <= LENGTH_TOL)
        out.push(`height ${size.height} m against ${expected.from} ${expected.height} m: check the up axis or the model`);
    } else if (size.length < PLAUSIBLE_M[0] || size.length > PLAUSIBLE_M[1]) {
      const guess = tenGuess(size.length);
      out.push(`wrong scale: length ${size.length} m is not a car (${PLAUSIBLE_M[0]} to ${PLAUSIBLE_M[1]} m)${guess !== 1 ? `; a unit slip? --scale ${guess} gives ${+(size.length * guess).toFixed(2)} m` : ''}; give --length or --sheet${big ? `; largest: ${big}` : ''}`);
    } else if (size.width > MAX_WIDTH_M || size.height > MAX_HEIGHT_M) {
      out.push(`not a car's shape: ${size.length} x ${size.width} x ${size.height} m (over ${MAX_WIDTH_M} m wide or ${MAX_HEIGHT_M} m high): an extra object in the file?${big ? ` largest: ${big}` : ''}`);
    }
    if (size.height > size.length) out.push(`up axis: height ${size.height} m is more than the length ${size.length} m (lying on its side?)`);
  }
  return out;
}

/** The power of ten that brings a length nearest a 4.5 m car (1 when it already is one). */
export function tenGuess(length) {
  if (!(length > 0)) return 1;
  const k = 10 ** Math.round(Math.log10(4.5 / length));
  return k >= 0.999 && k <= 1.001 ? 1 : +k.toPrecision(1);
}

/** An FBX file's first bytes: binary FBX starts "Kaydara FBX Binary"; Blender imports only binary FBX. */
export function fbxIsAscii(head) {
  return !Buffer.from(head).subarray(0, 18).toString('latin1').startsWith('Kaydara FBX Binary');
}

/** Notes worth printing that are not problems: relinked images (by name), hidden objects left out. */
export function notes(report) {
  const out = [];
  const byDir = new Map();
  for (const r of report.images?.relinked || []) {
    const d = path.dirname(r.now);
    if (!byDir.has(d)) byDir.set(d, []);
    byDir.get(d).push(`${path.basename(r.now)}${r.by === 'stem' ? ` (for ${path.basename(String(r.was).replace(/\\/g, '/'))})` : ''}${r.choices > 1 ? ` (${r.choices} candidates)` : ''}`);
  }
  for (const [d, list] of byDir)
    out.push(`${list.length} texture(s) found by file name in ${d}: ${list.slice(0, 12).join(', ')}${list.length > 12 ? ', ...' : ''}`);
  if (report.skipped_count) out.push(`left out ${report.skipped_count} objects hidden from render: ${report.skipped_hidden.slice(0, 8).join(', ')}${report.skipped_count > 8 ? ', ...' : ''}`);
  if (report.scaled_by) out.push(`scaled by ${report.scaled_by} (--scale)`);
  const plain = report.plain_shaders || [];
  if (plain.length) out.push(`${plain.length} material(s) not on a Principled BSDF export as a plain colour (glass turns opaque; the intake's glass rule replaces panes): ${plain.slice(0, 6).map((p) => `${p.material} (${p.shader})`).join(', ')}${plain.length > 6 ? ', ...' : ''}`);
  if (report.dropped?.length) out.push(`dropped ${report.dropped.length} objects (--drop): ${report.dropped.slice(0, 8).join(', ')}`);
  return out;
}

/** The unpack commands to try for an archive, in order (the first tool present wins). */
export function unpackCommands(archive, dir) {
  const ext = path.extname(archive).toLowerCase();
  if (ext === '.zip') return [['unzip', ['-o', '-q', archive, '-d', dir]], ['bsdtar', ['-xf', archive, '-C', dir]]];
  return [
    ['unar', ['-q', '-f', '-o', dir, archive]],
    ['7zz', ['x', '-y', `-o${dir}`, archive]],
    ['7z', ['x', '-y', `-o${dir}`, archive]],
    ['unrar', ['x', '-o+', archive, dir + '/']],
    ['bsdtar', ['-xf', archive, '-C', dir]],
  ];
}
