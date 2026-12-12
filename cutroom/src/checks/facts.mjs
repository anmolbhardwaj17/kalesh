// The picture facts of a piece, from its own files: the edit list (shots, cuts, text, cards), the plan (camera keys,
// still frames), the scout log (subject height and margins, horizon, movers) and the track's tempo.
//   factsFromPiece({ id, edit, plan, brief, scoutLog, bpm, textStyles, findFile })   facts (schemas/facts.schema.json)
//   pathLength(keys)        the camera path length over a key list, metres
//   pngSize(file)           { width, height } of a PNG from its header, or null
import fs from 'node:fs';
import { clipFrames, IMAGE_SOURCE } from '../schemas.mjs';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/** The camera path length over a key list (straight lines between keys). */
export function pathLength(keys) {
  let d = 0;
  for (let i = 1; i < keys.length; i++) d += dist(keys[i - 1].pos, keys[i].pos);
  return d;
}

/** Width and height of a PNG from its IHDR, or null when the file is no PNG or is missing. */
export function pngSize(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(24);
    fs.readSync(fd, b, 0, 24, 0);
    fs.closeSync(fd);
    if (b.readUInt32BE(0) !== 0x89504e47) return null;
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  } catch { return null; }
}

/** A still's largest display scale against its native pixels: the fit onto the frame times the largest zoom. */
function stillScale(capture, shape, findFile) {
  const size = capture.image && findFile ? pngSize(findFile(capture.image)) : null;
  if (!size) return null;
  const [W, H] = shape.split('x').map(Number);
  const fit = capture.fit === 'contain' ? Math.min(W / size.width, H / size.height) : Math.max(W / size.width, H / size.height);
  const zoom = Math.max(1, ...(capture.frame || []).map((f) => f.zoom || 1));
  return r2(fit * zoom);
}

const minMargin = (m) => {
  const v = ['left', 'right', 'top', 'bottom'].map((k) => m?.[k]).filter((x) => Number.isFinite(x));
  return v.length ? Math.min(...v) : null;
};

/** The facts of a piece from its edit list, plan, brief, scout log and the track's bpm. */
export function factsFromPiece({ id, edit, plan = null, brief = null, scoutLog = null, bpm = null, textStyles = null, findFile = null }) {
  const planShot = (src) => (plan?.shots || []).find((s) => s.id === src) || null;
  const cards = (edit.cards || []).map((c) => [c.at, c.out]);
  const shots = [];
  let t = 0;
  for (const [i, c] of edit.clips.entries()) {
    const frames = clipFrames(c);
    const ps = planShot(c.source);
    const cap = ps?.capture || {};
    const covered = cards.some(([a, b]) => a <= t && b >= t + frames);
    const isStill = IMAGE_SOURCE.test(c.source) || cap.kind === 'image';
    const s = { id: ps ? ps.id : `clip${i + 1}`, at: t, frames, cut: c.cut, kind: covered ? 'card' : isStill ? 'still' : 'footage' };
    if (c.cut_frames) s.cut_frames = c.cut_frames;
    s.subject = null;
    if (s.kind === 'still') s.scale = stillScale(cap, edit.shape, findFile);
    if (s.kind === 'footage' && Array.isArray(cap.keys) && cap.keys.length) {
      const span = cap.keys[cap.keys.length - 1].t || 0;
      const shown = span > 0 ? Math.min(1, (frames / edit.fps) * (c.rate ?? 1) / span) : 1;
      s.travel_m = r1(pathLength(cap.keys) * shown);
      s.subject_m = r1(dist(cap.keys[0].pos, cap.keys[0].look));
      s.movers = null;
    }
    s.note = `clip ${i + 1}, source ${c.source} ${c.in} to ${c.out}${covered ? ', under a card' : ''}`;
    shots.push(s);
    t += frames;
  }
  for (const c of edit.cards || []) {
    if (!shots.some((s) => s.kind === 'card' && s.at <= c.at)) shots.push({ id: `card_${c.card}`, at: c.at, frames: c.out - c.at, cut: 'cut', kind: 'card', subject: null, note: 'a card over the picture' });
  }
  const line = brief?.line || null;
  const fade = (style) => textStyles?.styles?.[style]?.fade_frames || 0;
  const text = (edit.text || []).map((x) => ({ text: x.text, at: x.at + fade(x.style), out: x.out, role: line && x.text === line ? 'line' : 'label' }));
  const want = edit.shape && edit.shape.split('x').map(Number);
  const shapeName = want ? (want[0] < want[1] ? 'vertical' : 'landscape') : null;
  const scout = (scoutLog?.stills || []).filter((s) => !shapeName || !s.shape || s.shape === shapeName).map((s) => ({
    shot: s.shot, label: s.label || '', shape: s.shape || '',
    subject: s.subject?.node || null,
    height_pct: s.subject?.inFrame ? r1(s.subject.fullHeightPct) : null,
    margin_pct: s.subject?.inFrame ? minMargin(s.subject.margins) : null,
    horizon_deg: Number.isFinite(s.tiltDeg) ? s.tiltDeg : null,
    movers: Number.isInteger(s.movers?.movers) ? s.movers.movers : null,
  }));
  return { piece: id, fps: edit.fps, frames: t, shape: edit.shape, bpm, source: 'cutroom check: the piece\'s edit list, plan, brief, scout log and track', shots, text, scout };
}
