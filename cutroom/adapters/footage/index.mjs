// The built-in footage adapter: a folder of clips becomes subjects, a shot log and plates. For projects with real
// footage, and the adapter every core test runs on (the demo project in fixtures/demo).
// Config:  "adapter": "footage",  "adapter_options": { "clips": "./clips", "sidecar": "./footage.json", "handles": 12, "thumbs": 6 }
//   clips    the folder of clips (video files; other files are skipped). A clip's id is its file name, lower case, [a-z0-9_-]
//   sidecar  optional JSON: { handles, clips: { <id>: { what, tags, in, out } }, banned: [{ id, why }] }; in and out are
//            frames or timecodes, out is exclusive
//   handles  frames kept before in and after out on each plate (default 12), clamped to the clip
//   thumbs   frames per contact sheet (default 6)
// subjects()                       { subjects: [{ id, what, tags, file }], banned: [{ id, why }] }
// scout(plan, shapes, opts)        writes <output>/scout/<scout id, opts.id or all>/ (plan null: opts.subjects, else every clip): shotlog.json, shotlog.png, sheets/<id>.png
// capture(plan, { level, shape })  one plate per shot. final: the source file untouched (nothing re-encoded), the plate
//                                  is a frame range on it; previs: a proxy at quarter size in <output>/plates/previs/
// A plan shot names its clip in capture: { clip, in?, out? } (shot in and out win over the sidecar's).
import fs from 'node:fs';
import path from 'node:path';
import { probe, timecode, parseFrameRef, readFrames, run } from '../../src/media.mjs';
import { clipMotion } from '../../src/motion.mjs';
import { clipSheet, logSheet, thumbFrames, thumbSizeFor } from './shotlog.mjs';

export const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi', '.mxf']);
export const DEFAULTS = { handles: 12, thumbs: 6 };
const SIDECAR_KEYS = new Set(['about', 'handles', 'clips', 'banned']);
const CLIP_KEYS = new Set(['what', 'tags', 'in', 'out']);

/** A clip id from a file name: the base name, lower case, runs of other characters as one underscore. */
export function clipId(name) {
  const base = path.basename(name, path.extname(name));
  return base.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
}

/** The clips of a folder, sorted by id: [{ id, name, file }]. Throws when two files share an id or the folder is missing. */
export function listClips(dir) {
  let names;
  try {
    names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && VIDEO_EXT.has(path.extname(e.name).toLowerCase())).map((e) => e.name);
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? `footage: no clips folder at ${dir}` : `footage: cannot read ${dir}: ${e.message}`);
  }
  const byId = new Map();
  for (const name of names.sort()) {
    const id = clipId(name);
    if (!id) throw new Error(`footage: ${name} gives an empty clip id; rename it`);
    if (byId.has(id)) throw new Error(`footage: ${byId.get(id).name} and ${name} share the clip id ${id}; rename one`);
    byId.set(id, { id, name, file: path.join(dir, name) });
  }
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

const isFrameRef = (v) => Number.isInteger(v) ? v >= 0 : typeof v === 'string' && /^\d+(:\d+){1,3}$/.test(v.trim());

/** Checks a sidecar against the clip ids: { handles, clips, banned: Map id -> why, errors }. Every error names its field. */
export function checkSidecar(doc, ids) {
  const out = { handles: undefined, clips: {}, banned: new Map(), errors: [] };
  const err = (f, m) => out.errors.push(`sidecar: ${f} ${m}`);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) { err('(root)', 'must be a JSON object'); return out; }
  const known = new Set(ids);
  const list = ids.length ? ids.join(', ') : 'none';
  for (const k of Object.keys(doc)) if (!SIDECAR_KEYS.has(k)) err(k, `is not a known field (fields: ${[...SIDECAR_KEYS].join(', ')})`);
  if (doc.handles !== undefined) {
    if (!Number.isInteger(doc.handles) || doc.handles < 0 || doc.handles > 240) err('handles', 'must be a whole number of frames, 0 to 240');
    else out.handles = doc.handles;
  }
  if (doc.clips !== undefined) {
    if (!doc.clips || typeof doc.clips !== 'object' || Array.isArray(doc.clips)) err('clips', 'must be an object of clip id -> { what, tags, in, out }');
    else {
      for (const [id, c] of Object.entries(doc.clips)) {
        const f = `clips.${id}`;
        if (!known.has(id)) { err(f, `names no clip (clips: ${list})`); continue; }
        if (!c || typeof c !== 'object' || Array.isArray(c)) { err(f, 'must be an object'); continue; }
        for (const k of Object.keys(c)) if (!CLIP_KEYS.has(k)) err(`${f}.${k}`, `is not a known field (fields: ${[...CLIP_KEYS].join(', ')})`);
        if (c.what !== undefined && typeof c.what !== 'string') err(`${f}.what`, 'must be a string');
        if (c.tags !== undefined && (!Array.isArray(c.tags) || c.tags.some((t) => typeof t !== 'string'))) err(`${f}.tags`, 'must be a list of strings');
        for (const k of ['in', 'out']) if (c[k] !== undefined && !isFrameRef(c[k])) err(`${f}.${k}`, 'must be a frame number or a timecode HH:MM:SS:FF');
        out.clips[id] = c;
      }
    }
  }
  if (doc.banned !== undefined) {
    if (!Array.isArray(doc.banned)) err('banned', 'must be a list of { id, why }');
    else {
      doc.banned.forEach((b, i) => {
        const id = typeof b === 'string' ? b : b && b.id;
        const why = typeof b === 'string' ? '' : (b && b.why) || '';
        if (typeof id !== 'string' || !id) err(`banned[${i}]`, 'needs an id');
        else if (!known.has(id)) err(`banned[${i}].id`, `${id} names no clip (clips: ${list})`);
        else out.banned.set(id, why);
      });
    }
  }
  return out;
}

/** In and out frames of a clip: override (shot) wins over base (sidecar), else the whole clip. Throws naming the field. */
export function resolveRange(base, override, { frames, fps }, where) {
  const pick = (k) => (override && override[k] !== undefined ? [override[k], `${where.shot}.${k}`] : base && base[k] !== undefined ? [base[k], `${where.sidecar}.${k}`] : [undefined, null]);
  const [vi, fi] = pick('in');
  const [vo, fo] = pick('out');
  const a = vi === undefined ? 0 : parseFrameRef(vi, fps);
  const b = vo === undefined ? frames : parseFrameRef(vo, fps);
  if (a === null) throw new Error(`${fi} ${JSON.stringify(vi)} is not a frame number or a timecode`);
  if (b === null) throw new Error(`${fo} ${JSON.stringify(vo)} is not a frame number or a timecode`);
  if (a >= frames) throw new Error(`${fi} ${a} is past the clip's ${frames} frames`);
  if (b > frames) throw new Error(`${fo} ${b} is past the clip's ${frames} frames`);
  if (b <= a) throw new Error(`${fo || fi} ${b} must be after in ${a}`);
  return { in: a, out: b };
}

/** The plate's frame range: in and out widened by the handles, clamped to the clip. head and tail are what was kept. */
export function plateRange(inF, outF, frames, handles) {
  const plate_in = Math.max(0, inF - handles);
  const plate_out = Math.min(frames, outF + handles);
  return { plate_in, plate_out, head: inF - plate_in, tail: plate_out - outF };
}

/** 'native' when a clip's shape matches the target shape within 1%, else 'reframe'. */
export function fitFor(width, height, shape) {
  const [w, h] = shape.split('x').map(Number);
  return Math.abs(width / height - w / h) / (w / h) <= 0.01 ? 'native' : 'reframe';
}

/** The clip each plan shot names, checked: [{ shot, index, clip, capture }]. Throws with every bad shot named. */
export function shotClips(plan, clipsById, banned) {
  if (!plan || !Array.isArray(plan.shots)) throw new Error('footage: the plan has no shots');
  const errors = [];
  const out = [];
  const list = [...clipsById.keys()].join(', ') || 'none';
  plan.shots.forEach((s, i) => {
    const f = `shots[${i}].capture.clip`;
    const c = s && s.capture;
    if (!c || typeof c.clip !== 'string' || !c.clip) errors.push(`${f} is required: the clip this shot uses`);
    else if (banned.has(c.clip)) errors.push(`${f} ${c.clip} is banned${banned.get(c.clip) ? ` (${banned.get(c.clip)})` : ''}`);
    else if (!clipsById.has(c.clip)) errors.push(`${f} ${c.clip} names no clip (clips: ${list})`);
    else out.push({ shot: s.id || `shot${i + 1}`, index: i, clip: c.clip, capture: c });
  });
  if (errors.length) throw new Error(`footage: ${errors.join('; ')}`);
  return out;
}

/** Runs fn over items, at most n at a time, keeping order. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

const writeAtomic = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
};

/** Makes the footage adapter. options as above (paths relative to ctx.dir); ctx: { dir, output }. */
export function create(options = {}, ctx = {}) {
  const dir = ctx.dir || process.cwd();
  if (!options || typeof options !== 'object' || typeof options.clips !== 'string' || !options.clips) throw new Error('footage: adapter_options.clips is required, the folder of clips');
  const clipsDir = path.resolve(dir, options.clips);
  const sidecarFile = options.sidecar ? path.resolve(dir, options.sidecar) : null;
  const output = ctx.output ? path.resolve(dir, ctx.output) : path.join(dir, 'out');
  if (!fs.existsSync(clipsDir)) throw new Error(`footage: no clips folder at ${clipsDir}`);
  if (sidecarFile && !fs.existsSync(sidecarFile)) throw new Error(`footage: no sidecar at ${sidecarFile}`);
  for (const k of ['handles', 'thumbs']) {
    if (options[k] !== undefined && (!Number.isInteger(options[k]) || options[k] < (k === 'thumbs' ? 1 : 0) || options[k] > 240)) throw new Error(`footage: adapter_options.${k} must be a whole number, ${k === 'thumbs' ? 1 : 0} to 240`);
  }
  const probes = new Map();

  /** Clips, sidecar and banned list, read fresh on each call so new files show up. */
  const load = () => {
    const clips = listClips(clipsDir);
    let side = { handles: undefined, clips: {}, banned: new Map(), errors: [] };
    if (sidecarFile) {
      let doc;
      try { doc = JSON.parse(fs.readFileSync(sidecarFile, 'utf8')); } catch (e) { throw new Error(`footage: sidecar ${sidecarFile} does not parse: ${e.message.split('\n')[0]}`); }
      side = checkSidecar(doc, clips.map((c) => c.id));
      if (side.errors.length) throw new Error(`footage: ${side.errors.join('; ')}`);
    }
    return { clips, byId: new Map(clips.map((c) => [c.id, c])), side, handles: options.handles ?? side.handles ?? DEFAULTS.handles };
  };

  const probeOf = (file) => {
    const st = fs.statSync(file);
    const key = `${file}|${st.size}|${st.mtimeMs}`;
    if (!probes.has(key)) probes.set(key, probe(file));
    return probes.get(key);
  };

  function subjects() {
    const { clips, side } = load();
    return {
      subjects: clips.filter((c) => !side.banned.has(c.id)).map((c) => {
        const s = side.clips[c.id] || {};
        return { id: c.id, what: s.what || c.id.replace(/[_-]+/g, ' '), tags: s.tags || [], file: c.name };
      }),
      banned: [...side.banned].map(([id, why]) => ({ id, why })),
    };
  }

  async function logClip(c, side, shapes) {
    const p = probeOf(c.file);
    const sc = side.clips[c.id] || {};
    const range = resolveRange(sc, null, p, { sidecar: `sidecar: clips.${c.id}`, shot: '' });
    const motion = await clipMotion(c.file, p);
    const e = {
      id: c.id, name: c.name, what: sc.what || '', tags: sc.tags || [],
      width: p.width, height: p.height, fps: p.fps, fps_text: p.fps_text, frames: p.frames, duration_s: p.duration_s,
      codec: p.codec, has_audio: p.has_audio, rotation: p.rotation,
      in: range.in, out: range.out, tc_in: timecode(range.in, p.fps), tc_out: timecode(range.out, p.fps),
      motion, fits: Object.fromEntries((shapes || []).map((s) => [s, fitFor(p.width, p.height, s)])),
    };
    const size = thumbSizeFor(e);
    const want = thumbFrames(p.frames, options.thumbs ?? DEFAULTS.thumbs);
    const got = readFrames(c.file, { width: size.w, height: size.h, select: want }).frames;
    const thumbs = got.map((rgb, i) => ({ frame: want[i], tc: timecode(want[i], p.fps), rgb, w: size.w, h: size.h }));
    e.thumbs = thumbs.map((t) => ({ frame: t.frame, tc: t.tc }));
    return { e, thumbs };
  }

  async function scout(plan, shapes = [], opts = {}) {
    const { clips, byId, side } = load();
    const want = !plan && Array.isArray(opts.subjects) ? opts.subjects : null;
    const unknown = (want || []).filter((id) => !byId.has(id) || side.banned.has(id));
    if (unknown.length) throw new Error(`footage: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not a clip to scout in ${clipsDir}`);
    const pick = plan ? [...new Set(shotClips(plan, byId, side.banned).map((s) => s.clip))].map((id) => byId.get(id))
      : want ? want.map((id) => byId.get(id)) : clips.filter((c) => !side.banned.has(c.id));
    if (!pick.length) throw new Error(`footage: no clips to scout in ${clipsDir}`);
    const id = (plan && plan.scout && plan.scout.id) || (!plan && opts.id) || 'all';
    const outDir = path.join(output, 'scout', id);
    const logs = await pool(pick, 3, (c) => logClip(c, side, shapes));
    for (const { e, thumbs } of logs) {
      e.sheet = `sheets/${e.id}.png`;
      writeAtomic(path.join(outDir, e.sheet), clipSheet(e, thumbs).png());
    }
    const entries = logs.map((l) => l.e);
    const sheet = logSheet(`SHOT LOG  ${id}  ${entries.length} CLIPS`, entries, Object.fromEntries(logs.map((l) => [l.e.id, l.thumbs])));
    writeAtomic(path.join(outDir, 'shotlog.png'), sheet.png());
    const log = { kind: 'shotlog', scout: id, clips_dir: path.relative(outDir, clipsDir), shapes, made: new Date().toISOString(), sheet: 'shotlog.png', sheet_size: [sheet.w, sheet.h], clips: entries };
    writeAtomic(path.join(outDir, 'shotlog.json'), `${JSON.stringify(log, null, 2)}\n`);
    const stills = plan
      ? shotClips(plan, byId, side.banned).flatMap((s) => (shapes.length ? shapes : [null]).map((shape) => {
        const e = entries.find((x) => x.id === s.clip);
        return { shot: s.shot, shape, still: path.join(outDir, e.sheet), numbers: { frames: e.frames, fps: e.fps, motion: e.motion.mean, fit: shape ? e.fits[shape] : null } };
      }))
      : [];
    return { dir: outDir, log: path.join(outDir, 'shotlog.json'), sheet: path.join(outDir, 'shotlog.png'), clips: entries, stills };
  }

  /** The quarter size proxy of a clip, made once and remade when the source is newer. */
  function proxyOf(c, p) {
    const file = path.join(output, 'plates', 'previs', `${c.id}.mp4`);
    const fresh = fs.existsSync(file) && fs.statSync(file).mtimeMs >= fs.statSync(c.file).mtimeMs;
    if (!fresh) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp.mp4`;
      run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', c.file, '-map', '0:v:0', '-map', '0:a:0?', '-vf', 'scale=trunc(iw/4)*2:trunc(ih/4)*2',
        '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', tmp]);
      fs.renameSync(tmp, file);
    }
    return file;
  }

  async function capture(plan, { level, shape }) {
    const { byId, side, handles } = load();
    const shots = shotClips(plan, byId, side.banned);
    return shots.map((s) => {
      const c = byId.get(s.clip);
      const src = probeOf(c.file);
      const range = resolveRange(side.clips[c.id], s.capture, src, { sidecar: `sidecar: clips.${c.id}`, shot: `shots[${s.index}].capture` });
      const file = level === 'final' ? c.file : proxyOf(c, src);
      const p = level === 'final' ? src : probeOf(file);
      const want = Math.round(((plan.shots[s.index] && plan.shots[s.index].duration_s) || 0) * src.fps);
      return {
        shot: s.shot, clip: c.id, level, shape, file,
        width: p.width, height: p.height, fps: p.fps, frames: p.frames, duration_s: p.duration_s,
        in: range.in, out: range.out, ...plateRange(range.in, range.out, src.frames, handles),
        tc_in: timecode(range.in, src.fps), tc_out: timecode(range.out, src.fps),
        short_by: Math.max(0, want - (range.out - range.in)), fit: fitFor(src.width, src.height, shape), reencoded: level !== 'final',
      };
    });
  }

  return { subjects, scout, capture, clipsDir, output };
}
