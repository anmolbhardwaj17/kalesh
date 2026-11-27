// Sound of the offline production library (harness/cine, P2-488): the sound plan of a reel and its ffmpeg audio graph,
// moved untouched from harness/bin/reel_lib.mjs when reel.mjs stopped assembling reels. The audio layers task (P2-494)
// builds the edit.json sound layers on it (ambience, spot effects, the game's sound stem, J and L cuts, loudness).
// Pure logic, no processes or files: tested by audio.test.mjs. `plan` is a timeline of shots
// {id, start, frames, cut, overlap} in output frames plus an optional title {showAt}.
import path from 'node:path';

export const FPS = 60;
/** Release (s) of a shot's spot sounds after its last frame when it has no L cut. */
export const RELEASE_S = 0.12;

/**
 * The sound plan: [{id, file, at_s, gain_db, loop, kind}] for the ambience bed, every shot's spot effects, a whoosh
 * on every whip cut and an impact under the title. `resolve(id)` gives a file path or null; missing files are left
 * out and listed in `missing` (the render goes on without them).
 */
export function soundPlan(sb, plan, resolve, fps = FPS) {
  const items = [];
  const missing = [];
  const want = (id, rest) => {
    const file = resolve(id);
    if (file) items.push({ id, file, ...rest });
    else missing.push(id);
  };
  const total = plan.total / fps;
  if (sb.ambience) want(sb.ambience, { at_s: 0, gain_db: Number(sb.ambience_db ?? -18), loop: true, kind: 'ambience', dur_s: total });
  for (const [i, s] of (sb.shots || []).entries()) {
    const p = plan.shots[i];
    // a shot's sound lives in its own window: from its picture (J cut: audio_lead_s earlier, the sounds that start with
    // the picture start that much before it) to its last frame (L cut: audio_tail_s on into the next picture), with a
    // short release so a hard cut does not click
    const lead = Number(s.audio_lead_s || 0);
    const tail = Number(s.audio_tail_s || 0);
    const pictureS = p.start / fps;
    const endS = (p.start + p.frames) / fps + (tail > 0 ? tail : RELEASE_S);
    for (const fx of s.sfx || []) {
      const rel = Number(fx.at_s || 0);
      const at = Math.max(0, pictureS + rel - (lead > 0 && rel <= 0.05 ? lead : 0));
      if (endS - at < 0.05) continue;
      want(fx.id, { at_s: at, gain_db: Number(fx.gain_db ?? -6), loop: false, kind: 'spot', dur_s: endS - at, lead: lead > 0 && rel <= 0.05 ? lead : 0 });
    }
    if (i > 0 && p.cut === 'impact') want(sb.impact || 'sfx_reel_impact', { at_s: p.start / fps, gain_db: -5, loop: false, kind: 'impact' });
    if (i > 0 && p.cut === 'whip') want(sb.whoosh || 'sfx_reel_whoosh', { at_s: Math.max(0, (p.start + p.overlap / 2) / fps - 0.18), gain_db: -4, loop: false, kind: 'whoosh' });
  }
  if (plan.title) want(sb.impact || 'sfx_reel_impact', { at_s: plan.title.showAt / fps, gain_db: -2, loop: false, kind: 'impact' });
  if (sb.music) {
    const file = resolve(sb.music);
    if (file) items.push({ id: sb.music, file, at_s: Number(sb.music_offset_s || 0), gain_db: Number(sb.music_db ?? -3), loop: false, kind: 'music', dur_s: total });
    else missing.push(sb.music);
  }
  const ducks = items.filter((x) => x.kind === 'impact').map((x) => x.at_s);
  return { items, missing, ducks, total };
}

/** The ffmpeg audio graph of a sound plan, inputs starting at index `first`: {inputs: [args], graph, out}. */
export function audioGraph(sp, first) {
  const inputs = [];
  const parts = [];
  const labels = [];
  const T = sp.total.toFixed(3);
  parts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${T}[a_base]`);
  labels.push('[a_base]');
  sp.items.forEach((it, k) => {
    const idx = first + k; // one ffmpeg input per item (inputs holds its argument words, not one entry per input)
    inputs.push(...(it.loop ? ['-stream_loop', '-1'] : []), '-i', it.file);
    const ms = Math.round(it.at_s * 1000);
    let chain = `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${it.gain_db}dB`;
    if (it.loop || it.dur_s) chain += `,atrim=0:${(it.dur_s || sp.total).toFixed(3)}`;
    if (it.kind === 'spot' && it.dur_s) {
      if (it.lead) chain += `,afade=t=in:d=${Math.min(0.5, it.lead * 0.6).toFixed(3)}`;
      chain += `,afade=t=out:st=${Math.max(0, it.dur_s - 0.1).toFixed(3)}:d=0.1`;
    }
    if (it.kind === 'ambience') {
      chain += `,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, sp.total - 0.6).toFixed(3)}:d=0.6`;
      for (const d of sp.ducks) chain += `,volume='if(between(t,${d.toFixed(3)},${(d + 0.9).toFixed(3)}),0.3,1)':eval=frame`;
    }
    if (ms > 0) chain += `,adelay=${ms}|${ms}`;
    parts.push(`${chain}[a${k}]`);
    labels.push(`[a${k}]`);
  });
  parts.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.95,atrim=0:${T}[aout]`);
  return { inputs, graph: parts.join(';'), out: '[aout]' };
}

/** The audio file of an sfx or music id: the manifest's audio entry, else public/assets/audio/<id>.<ext>. */
export function resolveAudio(id, { root, manifest, exists }) {
  if (!id) return null;
  if (path.isAbsolute(id) || id.includes('/')) {
    const p = path.isAbsolute(id) ? id : path.join(root, id);
    return exists(p) ? p : null;
  }
  const e = manifest?.audio?.[id];
  const rel = typeof e === 'string' ? e : e?.path;
  if (rel) {
    const p = path.join(root, 'public', rel);
    if (exists(p)) return p;
  }
  for (const ext of ['wav', 'ogg', 'mp3', 'm4a', 'flac', 'aac']) {
    for (const dir of ['public/assets/audio', 'public/assets/sfx', 'public/assets/audio/sfx']) {
      const p = path.join(root, dir, `${id}.${ext}`);
      if (exists(p)) return p;
    }
  }
  return null;
}
