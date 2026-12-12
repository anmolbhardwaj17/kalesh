// The motion blur check of the plates (P2-490; P2X-009: run as node harness/film/adapter/blurcheck.mjs). Renders the fixture storyboard
// (harness/fixtures/reel/blur_storyboard.json: a fast pan of 90 degrees in 2 s and a static camera at the PD-01 market
// view, with traffic) as 30 fps motion blur plates, then both again on the old 60 fps path (no blur: the render time,
// and the renderer's own edge width, since MSAA and the encode already spread an edge about 1.5 to 2 px), and measures
// each plate: the width of its upright edges (blur.mjs edgeSpread, the median of three frames), repeated frames
// (frame difference), and the sound stem's length against the plate. The static limit is on the spread the blur adds
// over the unblurred render of the same view. Writes blurcheck.json in `work`.
import fs from 'node:fs';
import path from 'node:path';
import { renderPlates, ROOT } from './plates.mjs';
import { edgeSpread, frameDiff, repeatedFrames } from './blur.mjs';
import { greyFrames, grabFrame, probeAudio, videoSeconds } from './ff.mjs';

export const FIXTURE = path.join(ROOT, 'harness', 'fixtures', 'reel', 'blur_storyboard.json');
/** Pass lines of the acceptance: a pan spreads a vertical edge 6 px or more; the blur adds under 1 px to a static plate. */
export const LIMITS = { panMinPx: 6, staticMaxPx: 1, renderRatioMax: 5 };

/** The numbers of one plate: edge spread at 25, 50 and 75% of its length, repeated frames, the stem against the plate. */
export function measurePlate(clip, { w, h, audio = null }) {
  const v = videoSeconds(clip);
  const edges = [0.25, 0.5, 0.75].map((u) => {
    const t = (Math.floor(u * v.frames) + 0.5) / v.fps;
    const e = edgeSpread(grabFrame(clip, t, w, h, true), w, h);
    return { t: Number(t.toFixed(3)), spreadPx: e.spreadPx, count: e.count, edges: e.edges.slice(0, 6) };
  });
  const spreads = edges.map((e) => e.spreadPx).filter((x) => x !== null).sort((a, b) => a - b);
  const sw = 96;
  const shh = Math.round((sw * h) / w);
  const frames = greyFrames(clip, sw, shh);
  const diffs = frames.slice(1).map((f, i) => frameDiff(frames[i], f));
  const a = audio && fs.existsSync(audio) ? probeAudio(audio) : null;
  return {
    frames: v.frames, fps: v.fps, seconds: v.seconds,
    edges, spreadPx: spreads.length ? spreads[Math.floor(spreads.length / 2)] : null,
    repeated: repeatedFrames(diffs), minDiff: diffs.length ? Math.min(...diffs) : null,
    audio: a ? { seconds: a.seconds, sampleRate: a.sampleRate, offFrames: (a.seconds - v.seconds) * v.fps } : null,
  };
}

/** Renders and measures the fixture; returns {pan, still, ms, ratio, ok, lines} and writes <work>/blurcheck.json. */
export async function blurCheck({ sb = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')), work, size = [540, 960], log = () => {} }) {
  const [w, h] = size;
  const blurWork = path.join(work, 'blur');
  const oldWork = path.join(work, 'fps60');
  const r = await renderPlates({ sb, work: blurWork, size, log });
  const pan = sb.shots[0].id;
  const r60 = await renderPlates({ sb: { ...sb, shots: sb.shots.slice(0, 2) }, work: oldWork, size, blur: false, log });
  const ms = { blur: r.renders.find((x) => x.id === pan).ms, fps60: r60.renders.find((x) => x.id === pan).ms };
  const measure = (plates) => Object.fromEntries(plates.shots.map((p) => [p.id, measurePlate(path.join(ROOT, p.clip), { w, h, audio: p.audio ? path.join(ROOT, p.audio) : null })]));
  const m = measure(r.plates);
  const m60 = measure(r60.plates);
  const still = sb.shots[1].id;
  const [panM, stillM] = [m[pan], m[still]];
  const added = stillM.spreadPx !== null && m60[still].spreadPx !== null ? stillM.spreadPx - m60[still].spreadPx : null;
  const ratio = ms.blur / ms.fps60;
  const fr = (x) => x.edges.map((e) => `${e.spreadPx?.toFixed(2) ?? '-'} (${e.count})`).join(', ');
  const checks = [
    [`pan edge spread ${panM.spreadPx?.toFixed(2)} px (frames ${fr(panM)}; the unblurred 60 fps pan ${m60[pan].spreadPx?.toFixed(2)} px), want >= ${LIMITS.panMinPx}`, panM.spreadPx !== null && panM.spreadPx >= LIMITS.panMinPx],
    [`static edge spread ${stillM.spreadPx?.toFixed(2)} px (frames ${fr(stillM)}) against ${m60[still].spreadPx?.toFixed(2)} px unblurred: the blur adds ${added?.toFixed(2)} px, want < ${LIMITS.staticMaxPx}`, added !== null && added < LIMITS.staticMaxPx],
    ...[['pan', panM], ['static', stillM]].map(([n, x]) => [`${n} plate: ${x.frames} frames at ${x.fps} fps, ${x.repeated.length} repeated (smallest frame difference ${x.minDiff?.toFixed(3)})`, x.repeated.length === 0 && x.fps === 30]),
    [`render time: blur ${(ms.blur / 1000).toFixed(1)} s, 60 fps path ${(ms.fps60 / 1000).toFixed(1)} s, ${ratio.toFixed(2)} times, want under ${LIMITS.renderRatioMax}`, ratio < LIMITS.renderRatioMax],
    ...[['pan', panM], ['static', stillM]].map(([n, x]) => [x.audio ? `${n} sound stem ${x.audio.seconds.toFixed(4)} s at ${x.audio.sampleRate} Hz against the plate ${x.seconds.toFixed(4)} s (${x.audio.offFrames.toFixed(3)} frames off)` : `${n}: no sound stem`, !!x.audio && Math.abs(x.audio.offFrames) <= 1]),
  ];
  const out = { at: new Date().toISOString(), size, shutter: r.plates.shutter, ms, ratio, plates: m, plates60: m60, staticAddedPx: added, ok: checks.every((c) => c[1]), checks: checks.map(([line, ok]) => ({ line, ok })) };
  fs.writeFileSync(path.join(work, 'blurcheck.json'), JSON.stringify(out, null, 2));
  return { ...out, lines: checks.map(([line, ok]) => `${ok ? 'ok  ' : 'FAIL'} ${line}`) };
}
