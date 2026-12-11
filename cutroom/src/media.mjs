// Media helpers over ffmpeg and ffprobe, the two outside tools cutroom uses (no runtime dependency).
//   tool(name)                       the binary: CUTROOM_FFMPEG / CUTROOM_FFPROBE, else the name on the PATH
//   probe(file)                      { width, height, fps, fps_text, frames, duration_s, codec, has_audio, rotation }
//   parseProbe(json)                 the same from ffprobe's JSON, pure (tests feed it by hand)
//   parseRate('30000/1001')          29.97...
//   timecode(frame, fps)             'HH:MM:SS:FF' at the nominal rate (non-drop)
//   parseFrameRef(v, fps)            a frame number from an integer or 'HH:MM:SS:FF' / 'SS:FF'
//   readFrames(file, opts)           raw frames as Buffers: { frames, w, h } (rgb24 or gray), selected or all
//   streamFrames(file, opts, onFrame) the same, frame by frame, for long clips
//   probeAudio(file) / parseAudioProbe(json)   { duration_s, codec, sample_rate, channels } of the first audio stream
//   loudness(file) / parseLoudness(text)       { lufs, lra, true_peak_db } from ffmpeg's EBU R128 scanner
//   readAudio(file, { rate, channels, from_s, dur_s })  the first audio stream as float samples at rate (default
//                                    22050), mono or interleaved stereo, the whole file or a span: Float32Array
//   runAsync(name, args)             run a tool without blocking: resolves with stdout, rejects with its error line
//   started()                        how many processes of each tool this process has started: { ffmpeg, ffprobe }
import { spawn, spawnSync } from 'node:child_process';

const STARTED = { ffmpeg: 0, ffprobe: 0 };
/** A copy of the count of processes started per tool. Only ffmpeg and ffprobe can ever appear: no other binary is run. */
export const started = () => ({ ...STARTED });
const count = (name) => { STARTED[name] += 1; };

const ENV = { ffmpeg: 'CUTROOM_FFMPEG', ffprobe: 'CUTROOM_FFPROBE' };

/** The binary for ffmpeg or ffprobe: its env override, else the bare name (found on the PATH). */
export function tool(name) {
  if (!ENV[name]) throw new Error(`media: unknown tool ${name}`);
  return process.env[ENV[name]] || name;
}

/** Runs a tool and returns stdout as a Buffer; throws with the tool's own error line. */
export function run(name, args, { input } = {}) {
  const bin = tool(name);
  count(name);
  const r = spawnSync(bin, args, { input, maxBuffer: 1 << 30 });
  if (r.error) {
    if (r.error.code === 'ENOENT') throw new Error(`media: ${name} not found (set ${ENV[name]} or put ${name} on the PATH)`);
    throw r.error;
  }
  if (r.status !== 0) {
    const err = String(r.stderr || '').trim().split('\n').filter(Boolean).slice(-2).join(' | ');
    throw new Error(`media: ${name} failed (${r.status}): ${err || 'no message'}`);
  }
  return r.stdout;
}

/** Runs a tool without blocking: resolves with stdout as a Buffer, rejects with the tool's own last error lines. */
export function runAsync(name, args) {
  const bin = tool(name);
  count(name);
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args);
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`media: ${name} not found (set ${ENV[name]} or put ${name} on the PATH)`) : e));
    p.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new Error(`media: ${name} failed (${code}): ${err.trim().split('\n').filter(Boolean).slice(-2).join(' | ') || 'no message'}`));
    });
  });
}

/** 'num/den' or a plain number as frames per second; 0 when it does not parse. */
export function parseRate(s) {
  if (typeof s === 'number') return Number.isFinite(s) && s > 0 ? s : 0;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*$/.exec(String(s ?? ''));
  if (!m) return 0;
  const den = m[2] === undefined ? 1 : Number(m[2]);
  const v = den > 0 ? Number(m[1]) / den : 0;
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Probe data from ffprobe -show_streams -show_format JSON (the first video stream). Throws when there is none. */
export function parseProbe(json) {
  const streams = (json && json.streams) || [];
  const v = streams.find((s) => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
  if (!v) throw new Error('media: no video stream');
  const r = parseRate(v.r_frame_rate);
  const a = parseRate(v.avg_frame_rate);
  // r_frame_rate is the timebase guess; avg is the real mean. Prefer r unless it is a tick rate far from avg.
  const fps = r && (!a || Math.abs(r - a) / a < 0.01) ? r : a || r;
  if (!fps) throw new Error('media: the video stream has no frame rate');
  let rotation = 0;
  for (const sd of v.side_data_list || []) if (typeof sd.rotation === 'number') rotation = sd.rotation;
  if (!rotation && v.tags && v.tags.rotate) rotation = Number(v.tags.rotate) || 0;
  rotation = ((Math.round(rotation) % 360) + 360) % 360;
  const turned = rotation === 90 || rotation === 270;
  const dur = Number(v.duration) || Number(json.format && json.format.duration) || 0;
  let frames = Number(v.nb_frames) || Number(v.nb_read_packets) || 0;
  if (!frames && dur) frames = Math.round(dur * fps);
  return {
    width: turned ? v.height : v.width,
    height: turned ? v.width : v.height,
    fps: Math.round(fps * 1000) / 1000,
    fps_text: String(v.r_frame_rate || v.avg_frame_rate),
    frames,
    duration_s: Math.round((frames / fps) * 1000) / 1000,
    codec: v.codec_name || '',
    has_audio: streams.some((s) => s.codec_type === 'audio'),
    rotation,
  };
}

/** Probes a media file with ffprobe. Counts packets when the container carries no frame count. */
export function probe(file) {
  const json = JSON.parse(String(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])));
  const v = (json.streams || []).find((s) => s.codec_type === 'video');
  if (v && !Number(v.nb_frames)) {
    const c = JSON.parse(String(run('ffprobe', ['-v', 'error', '-select_streams', `${v.index}`, '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'json', file])));
    v.nb_read_packets = c.streams && c.streams[0] && c.streams[0].nb_read_packets;
  }
  return parseProbe(json);
}

/** 'HH:MM:SS:FF' for a frame at the nominal (rounded) rate, non-drop. */
export function timecode(frame, fps) {
  const base = Math.max(1, Math.round(fps));
  const f = Math.max(0, Math.floor(frame));
  const ff = f % base;
  const s = Math.floor(f / base);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(ff)}`;
}

/** A frame number from an integer frame or a timecode ('HH:MM:SS:FF', 'MM:SS:FF' or 'SS:FF'); null when it does not parse. */
export function parseFrameRef(v, fps) {
  if (Number.isInteger(v)) return v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const parts = v.trim().split(':');
  if (parts.length < 2 || parts.length > 4 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const n = parts.map(Number);
  const base = Math.max(1, Math.round(fps));
  const ff = n.pop();
  if (ff >= base) return null;
  const [s = 0, m = 0, h = 0] = n.reverse();
  if (m >= 60 || (n.length > 1 && s >= 60)) return null;
  return ((h * 60 + m) * 60 + s) * base + ff;
}

const filterFor = ({ width, height, select }) => {
  const parts = [];
  if (select && select.length) parts.push(`select='${select.map((n) => `eq(n\\,${n})`).join('+')}'`);
  parts.push(`scale=${width}:${height}:flags=area`);
  return parts.join(',');
};

const ffArgs = (file, opts) => ['-v', 'error', '-nostdin', '-i', file, '-an', '-vf', filterFor(opts), '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', opts.pix || 'rgb24', '-'];

/** Decodes frames scaled to width x height (rgb24 or gray). select: frame numbers to keep (all when absent). */
export function readFrames(file, { width, height, select, pix = 'rgb24' }) {
  const buf = run('ffmpeg', ffArgs(file, { width, height, select, pix }));
  const size = width * height * (pix === 'gray' ? 1 : 3);
  const frames = [];
  for (let o = 0; o + size <= buf.length; o += size) frames.push(buf.subarray(o, o + size));
  return { frames, w: width, h: height };
}

/** Streams frames one at a time to onFrame(buf, index); resolves with the frame count. Keeps memory flat on long clips. */
export function streamFrames(file, { width, height, pix = 'gray' }, onFrame) {
  return new Promise((resolve, reject) => {
    const size = width * height * (pix === 'gray' ? 1 : 3);
    count('ffmpeg');
    const p = spawn(tool('ffmpeg'), ffArgs(file, { width, height, pix }));
    let pending = Buffer.alloc(0);
    let n = 0;
    let err = '';
    p.stdout.on('data', (chunk) => {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      let o = 0;
      while (o + size <= pending.length) { onFrame(pending.subarray(o, o + size), n++); o += size; }
      pending = Buffer.from(pending.subarray(o));
    });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`media: ffmpeg not found (set ${ENV.ffmpeg} or put ffmpeg on the PATH)`) : e));
    p.on('close', (code) => (code === 0 ? resolve(n) : reject(new Error(`media: ffmpeg failed (${code}): ${err.trim().split('\n').slice(-1)[0] || 'no message'}`))));
  });
}

/** Audio probe data from ffprobe JSON (the first audio stream; cover art is skipped). Throws when there is none. */
export function parseAudioProbe(json) {
  const streams = (json && json.streams) || [];
  const a = streams.find((s) => s.codec_type === 'audio');
  if (!a) throw new Error('media: no audio stream');
  const dur = Number(a.duration) || Number(json.format && json.format.duration) || 0;
  return {
    duration_s: Math.round(dur * 1000) / 1000,
    codec: a.codec_name || '',
    sample_rate: Number(a.sample_rate) || 0,
    channels: Number(a.channels) || 0,
  };
}

/** Probes an audio file with ffprobe. */
export function probeAudio(file) {
  return parseAudioProbe(JSON.parse(String(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]))));
}

/**
 * The summary of ffmpeg's ebur128 filter: { lufs, lra, true_peak_db }. Integrated loudness is required; a field the
 * text lacks is null. Silence reads as -70 LUFS (the filter's floor), which a caller can refuse.
 */
export function parseLoudness(text) {
  const t = String(text || '');
  const at = t.lastIndexOf('Summary:');
  const s = at >= 0 ? t.slice(at) : t;
  const num = (re) => { const m = re.exec(s); return m ? Number(m[1]) : null; };
  const lufs = num(/\bI:\s*(-?\d+(?:\.\d+)?|-?inf)\s*LUFS/i);
  if (lufs === null || Number.isNaN(lufs)) throw new Error('media: no integrated loudness in the ebur128 summary');
  return { lufs, lra: num(/\bLRA:\s*(-?\d+(?:\.\d+)?)\s*LU\b/), true_peak_db: num(/\bPeak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/) };
}

/** Integrated loudness (LUFS), loudness range (LU) and true peak (dBFS) of a file's audio, by ffmpeg's ebur128 filter. */
export function loudness(file) {
  const bin = tool('ffmpeg');
  count('ffmpeg');
  const r = spawnSync(bin, ['-nostdin', '-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { maxBuffer: 1 << 26 });
  if (r.error) {
    if (r.error.code === 'ENOENT') throw new Error(`media: ffmpeg not found (set ${ENV.ffmpeg} or put ffmpeg on the PATH)`);
    throw r.error;
  }
  const err = String(r.stderr || '');
  if (r.status !== 0) throw new Error(`media: ffmpeg failed (${r.status}): ${err.trim().split('\n').slice(-1)[0] || 'no message'}`);
  return parseLoudness(err);
}

/**
 * The first audio stream of any media file as 32-bit float samples at `rate` Hz (a video's sound too): mono, or
 * interleaved when channels is 2. from_s and dur_s decode only that span (output seeking, sample exact).
 */
export function readAudio(file, { rate = 22050, channels = 1, from_s = 0, dur_s = null } = {}) {
  const span = [...(from_s > 0 ? ['-ss', from_s.toFixed(6)] : []), ...(dur_s !== null ? ['-t', Math.max(0, dur_s).toFixed(6)] : [])];
  const buf = run('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, ...span, '-vn', '-ac', String(channels), '-ar', String(rate), '-f', 'f32le', '-']);
  const out = new Float32Array(Math.floor(buf.length / 4));
  for (let i = 0; i < out.length; i++) out[i] = buf.readFloatLE(i * 4);
  return out;
}
