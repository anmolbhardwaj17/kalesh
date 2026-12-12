// Plates of the Kalesh film adapter (P2-488; moved from harness/cine in P2X-009: index.mjs here calls it through the
// cutroom contract, harness/bin/film.mjs is the CLI). A plate is one storyboard shot rendered in the running game through Movie Maker (parked
// and hidden window, the way godot.mjs `frame` runs). P2-490: Movie Maker renders at 240 fps (8 sub-frames per
// delivered frame, the sim and traffic stepping once per sub-frame, SimClock.set_rate) and harness/cine/blur.mjs blends
// the first 4 of each 8 (a 180 degree shutter) into a 30 fps plate with real motion blur; the game's own sound of the
// shot is kept as a stem <id>_plate_audio.wav (Movie Maker writes it with the frames). `blur: false` is the old 60 fps
// path, for tests only; `fps` sets its rate (the previs level renders 30 fps unblended). The reel rig (game/debug/reel_rig.gd, the debug
// hook `reel`) stages the shot, waits until the world round it is loaded with the sim held, then plays the camera
// path (the cine core, game/cine) between two magenta marker frames; only the frames between the markers are kept.
// Still shots (`image`, kinds `image` and `draw`) render in Godot too. Per entry of a shot's `mattes`
// [{id, keep: [node name prefixes]}] a holdout matte pass renders the kept nodes white on black on the identical path
// (<id>__matte_<m>.mp4). `build` renders the same storyboard in an old build (harness/reports/play/<sha>/game, cloned
// copy on write, the rig files and the `reel` hook added when the build predates them) for before shots.
// No cuts, text, titles or mix here: the film package (cutroom/) makes the cut.
// P2X-009: one heavy lock hold per shot (lock.mjs shotLock), released between shots; never one hold for a whole set.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchGame } from '../../bin/godotclient.mjs';
import { shotLock } from './lock.mjs';
import { FPS, validateStoryboard, plateFrames, shotGameArgs, findMarkers, isStill, shotPasses, injectReelHook, scoutFrames } from './reel_lib.mjs';
import { ff, frameColours, probeAudio } from './ff.mjs';
import { shutterPlan, renderFrames, blendFilter, audioSlice } from './blur.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Delivery sizes: vertical 1080x1920 (Reels, Shorts), landscape 1920x1080 (Twitter). */
export const SIZES = { vertical: [1080, 1920], landscape: [1920, 1080] };
const OVERRIDE_TAG = '; written by harness/film/adapter/plates.mjs for the length of a render (removed after)';

// Movie Maker records the project's viewport size and ignores --resolution (checked 2026-11-15 on Godot 4.7.2), so the
// render size goes in <project>/override.cfg (gitignored; harness/bench/arch.mjs uses the same file and removes it) for
// the length of the render, with a higher MJPEG quality. An earlier file that is not ours is kept and put back after.
function setOverride(file, w, h) {
  let saved = null;
  if (fs.existsSync(file)) {
    const old = fs.readFileSync(file, 'utf8');
    if (!old.startsWith(OVERRIDE_TAG) && !/^; written by harness\/(bin\/reel|cine\/plates)\.mjs/.test(old)) saved = old;
  }
  fs.writeFileSync(file, `${OVERRIDE_TAG}\n[display]\n\nwindow/size/viewport_width=${w}\nwindow/size/viewport_height=${h}\n\n[editor]\n\nmovie_writer/mjpeg_quality=0.95\n`);
  const restore = () => {
    try {
      if (saved !== null) fs.writeFileSync(file, saved);
      else if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').startsWith(OVERRIDE_TAG)) fs.rmSync(file);
    } catch { /* best effort */ }
  };
  process.on('exit', restore);
  return restore;
}

/**
 * An old build ready for the reel rig: a copy-on-write clone of harness/reports/play/<sha>/game in <dir>, with the
 * current rig scripts and the `reel` hook added when the build predates them. Returns the clone's project folder.
 */
export function prepareBuild(sha, dir, log = () => {}) {
  const src = path.join(ROOT, 'harness', 'reports', 'play', sha, 'game');
  if (!fs.existsSync(path.join(src, 'project.godot'))) throw new Error(`no old build at ${path.relative(ROOT, src)} (playcopy.mjs keeps them)`);
  const dst = path.join(dir, 'game');
  if (!fs.existsSync(path.join(dst, 'project.godot'))) {
    fs.mkdirSync(dir, { recursive: true });
    const r = spawnSync('cp', ['-cR', src, dst], { encoding: 'utf8' }); // APFS clone: instant, no extra disk
    if (r.status !== 0) {
      const r2 = spawnSync('cp', ['-R', src, dst], { encoding: 'utf8' });
      if (r2.status !== 0) throw new Error(`could not copy the old build: ${r2.stderr}`);
    }
  }
  const dbg = path.join(dst, 'debug', 'debug_server.gd');
  // every reel_* script and shader of the rig (reel_rig, reel_still, reel_matte, reel_drawer, reel_draw.gdshader) the build lacks
  const missing = fs.readdirSync(path.join(ROOT, 'game', 'debug')).filter((f) => f.startsWith('reel_') && !f.endsWith('.uid'))
    .filter((f) => !fs.existsSync(path.join(dst, 'debug', f)));
  for (const f of missing) fs.copyFileSync(path.join(ROOT, 'game', 'debug', f), path.join(dst, 'debug', f));
  // the rig runs on the cine core (game/cine, P2-487): a build that predates it gets the current core with the rig
  const cineDir = path.join(dst, 'cine');
  if (missing.includes('reel_rig.gd') && !fs.existsSync(cineDir)) {
    fs.mkdirSync(cineDir, { recursive: true });
    for (const f of fs.readdirSync(path.join(ROOT, 'game', 'cine')).filter((n) => !n.endsWith('.uid'))) fs.copyFileSync(path.join(ROOT, 'game', 'cine', f), path.join(cineDir, f));
    missing.push('cine/');
  }
  if (missing.length) log(`build ${sha}: added the reel rig files it predates (${missing.join(', ')})`);
  const patched = injectReelHook(fs.readFileSync(dbg, 'utf8'));
  if (patched === null) throw new Error(`build ${sha}: its debug_server.gd has no setCamera case to add the reel hook to`);
  fs.writeFileSync(dbg, patched);
  return dst;
}

/**
 * Renders one shot to <work>/<id>.mp4 with exactly `frames` delivered frames; returns its render notes. `plan` (a
 * blur.mjs shutterPlan) renders plan.sub sub-frames per delivered frame and blends them, and with `stem` keeps the
 * game's sound of the shot as <work>/<id>_plate_audio.wav; plan null is the old 60 fps path (tests only).
 */
export async function renderShot(shot, frames, { work, w, h, quality, projectDir = null, plan = null, fps = FPS, stem = false, log = () => {} }) {
  const avi = path.join(work, `${shot.id}.avi`);
  const clip = path.join(work, `${shot.id}.mp4`);
  const wav = path.join(work, `${shot.id}_plate_audio.wav`);
  fs.rmSync(avi, { force: true });
  const t0 = Date.now();
  const renderFps = plan ? plan.renderFps : fps;
  const outFps = plan ? plan.outFps : fps;
  const want = plan ? renderFrames(frames, plan) : frames;
  // the window itself stays small (a 1080x1920 window does not fit the displays); the rig renders the root viewport at w x h
  const winRes = w > h ? '960x540' : '540x960';
  const s = { ...shot, duration_s: frames / outFps };
  if (s.image && !path.isAbsolute(s.image)) s.image = path.join(ROOT, s.image);
  // a stem needs the game's sound: Movie Maker swaps in the dummy audio driver, so nothing reaches the speakers unmuted
  const gameArgs = shotGameArgs(s).filter((a) => !(stem && a === '--mute'));
  const run = await launchGame({
    resolution: winRes, quitAfter: 200000, extra: gameArgs, projectDir,
    engineExtra: ['--write-movie', avi, '--fixed-fps', String(renderFps)],
  });
  const c = run.client;
  let res;
  let tPlay = 0;
  let playMs = 0;
  let stageMs = 0;
  try {
    // a still shot's scaffold scene under Movie Maker draws nothing by itself before the rig draws (frames drawn stays
    // 0, so `ready` never turns true): wait for the scene instead; the rig draws every frame once staged
    const still = isStill(s);
    await c.waitSnapshot((sn) => sn.ready || (still && sn.state?.scene === 'scaffold'), { timeoutMs: 180000 });
    const st = await c.callLong(600000, 'reel', 'stage', { shot: s, size: [w, h], quality, fps: renderFps, sound: stem });
    log(`  ${shot.id}: staged in ${st.loadMs} ms (${st.tiles ?? 0} tiles), ${st.frames} frames`);
    tPlay = Date.now();
    stageMs = tPlay - t0;
    const endP = c.waitSnapshot((sn) => (sn.events || []).some((e) => e.type === 'reel:end'), { timeoutMs: 1800000 });
    await c.call('reel', 'play', {});
    const snap = await endP;
    res = snap.events.find((e) => e.type === 'reel:end').data;
    playMs = Date.now() - tPlay;
    await c.call('quit');
  } catch (e) {
    try { run.proc.kill(); } catch { /* gone */ }
    const tail = run.log.filter((l) => l.trim()).slice(-12).join('\n    ');
    throw new Error(`shot ${shot.id}: ${e.message}${tail ? `\n  game log (last lines):\n    ${tail}` : ''}`);
  }
  // the movie is written by the time quit answers; a game that then hangs in its shutdown (seen 2026-11-28 under load:
  // NSApplication terminate waiting on a condition variable, no CPU) is killed after a grace period
  const gone = await Promise.race([run.exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 20000))]);
  if (!gone) { log(`  ${shot.id}: the game did not exit 20 s after quit, killed`); try { run.proc.kill('SIGKILL'); } catch { /* gone */ } await run.exited; }
  const errs = run.log.filter((l) => /^\s*(ERROR|SCRIPT ERROR)/.test(l));
  if (errs.length) log(`  ${shot.id}: engine errors: ${errs.slice(0, 3).join(' | ')}`);
  if (res.insideCount > 0) {
    const f = res.inside[0];
    throw new Error(`shot ${shot.id}: the camera is inside geometry on ${res.insideCount} frame(s), first at ${f.t} s (${f.why}, pos ${f.pos.map((x) => x.toFixed(1)).join(', ')})`);
  }
  const marks = findMarkers(frameColours(avi));
  if (marks.error) throw new Error(`shot ${shot.id}: ${marks.error}`);
  if (marks.count !== want) throw new Error(`shot ${shot.id}: ${marks.count} frames between the markers, want ${want}`);
  const trim = `trim=start_frame=${marks.first}:end_frame=${marks.last + 1},setpts=PTS-STARTPTS`;
  const vf = plan ? `${trim},${blendFilter(plan)},scale=${w}:${h}:flags=lanczos` : `${trim},scale=${w}:${h}:flags=lanczos,fps=${outFps}`;
  const tEnc = Date.now();
  ff(['-i', avi, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(outFps), clip], `clip ${shot.id}`);
  let audio = null;
  if (stem) {
    const a = probeAudio(avi);
    if (!a) throw new Error(`shot ${shot.id}: the Movie Maker file has no audio track for the sound stem`);
    const sl = audioSlice({ first: marks.first, count: marks.count, renderFps, sampleRate: a.sampleRate });
    ff(['-i', avi, '-vn', '-af', `atrim=start_sample=${sl.startSample}:end_sample=${sl.endSample},asetpts=PTS-STARTPTS`, '-c:a', 'pcm_s16le', wav], `stem ${shot.id}`);
    audio = wav;
  }
  const encodeMs = Date.now() - tEnc;
  // renderMs: the frames themselves (play to the end marker, then the trim, blend and encode); stageMs: launch and world load
  return { id: shot.id, frames, renderFrames: want, movieFrames: marks.runs.at(-1).end + 1, ms: Date.now() - t0, stageMs, playMs, encodeMs, renderMs: playMs + encodeMs, minClearM: res.minClearM, clip, avi, audio };
}

/** The work folder of a reel's plates: work, work_landscape, plus _build_<sha> for an old build. */
export function workDir(dir, { landscape = false, build = null } = {}) {
  return path.join(dir, `${landscape ? 'work_landscape' : 'work'}${build ? `_build_${build}` : ''}`);
}

/**
 * Renders the plates of a storyboard: every shot (and its matte passes) into `work`, then work/plates.json
 * {date, size, fps, shutter, build, shots: [{id, frames, clip, audio, mattes: [{id, clip}]}]} (paths relative to the repo).
 * opts: sb (the storyboard object), work (folder), size [w, h] (default by `landscape`), only (Set of ids: other shots
 * keep an earlier clip when there is one), build (sha), keep (keep the Movie Maker .avi files), zones (for the
 * storyboard check), blur (default true: 30 fps motion blur plates with a sound stem; false: the old 60 fps path,
 * tests only), fps (the rate of the unblurred path, default 60), shutter (blur.mjs shutterPlan options), stem (default:
 * with blur), hold (lock.mjs shotLock: one heavy lock hold per shot; default a hold with no log), log.
 * Returns {plates, platesFile, renders, wallS}.
 */
export async function renderPlates({ sb, work, date = sb?.date || null, landscape = false, size = null, only = null, build = null, keep = false, zones = null, blur = true, fps = FPS, shutter = {}, stem = null, hold = null, log = () => {} }) {
  const plan = blur ? shutterPlan(shutter) : null;
  const outFps = plan ? plan.outFps : fps;
  const withStem = stem === null ? !!plan : !!stem && !!plan;
  const holdShot = hold || shotLock();
  const v = validateStoryboard(sb, { zones });
  for (const wn of v.warnings) log(`warning: ${wn}`);
  if (v.errors.length) throw new Error(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const [w, h] = size || (landscape ? SIZES.landscape : SIZES.vertical);
  const frames = plateFrames(sb, outFps);
  fs.mkdirSync(work, { recursive: true });
  const projectDir = build ? prepareBuild(build, path.join(path.dirname(work), `build_${build}`), log) : null;
  const overrideFile = path.join(projectDir || path.join(ROOT, 'game'), 'override.cfg');
  const restoreOverride = setOverride(overrideFile, w, h);
  const t0 = Date.now();
  const quality = { msaa: 4, shadow_m: 320, lod: 0.5, ...(sb.quality || {}) };
  const renders = [];
  try {
    for (const [i, shot] of sb.shots.entries()) {
      const n = frames[i].frames;
      const clip = path.join(work, `${shot.id}.mp4`);
      if (only && !only.has(shot.id) && fs.existsSync(clip)) { log(`  ${shot.id}: kept the earlier clip`); renders.push({ id: shot.id, frames: n, clip, kept: true }); continue; }
      const release = await holdShot(shot.id, `film plate ${date || path.basename(work)} ${shot.id}`);
      try {
        for (const pass of shotPasses(shot)) {
          if (pass.matte && only && !only.has(shot.id) && !only.has(pass.id) && fs.existsSync(path.join(work, `${pass.id}.mp4`))) continue;
          log(`rendering ${pass.id} (${isStill(shot) ? shot.kind || 'image' : pass.matte ? `matte ${pass.matte}` : 'game'}, ${n} frames)${build ? ` in build ${build}` : ''}`);
          const r = await renderShot(pass.shot, n, { work, w, h, quality, projectDir, plan, fps, stem: withStem && !pass.matte, log });
          log(`  ${pass.id}: ${(r.ms / 1000).toFixed(1)} s wall, render ${(r.renderMs / 1000).toFixed(1)} s, stage ${(r.stageMs / 1000).toFixed(1)} s (${r.movieFrames} movie frames${plan ? `, ${r.renderFrames} sub-frames blended to ${n}` : ''})`);
          if (!keep) fs.rmSync(r.avi, { force: true });
          if (!pass.matte) renders.push(r);
        }
      } finally {
        release();
      }
    }
  } finally {
    restoreOverride();
  }
  const stemOf = (id) => { const f = path.join(work, `${id}_plate_audio.wav`); return withStem && fs.existsSync(f) ? path.relative(ROOT, f) : null; };
  const plates = { date, size: [w, h], fps: outFps, shutter: plan, build: build || null, shots: sb.shots.map((s, i) => ({
    id: s.id, frames: frames[i].frames, clip: path.relative(ROOT, path.join(work, `${s.id}.mp4`)), audio: stemOf(s.id),
    mattes: shotPasses(s).filter((p) => p.matte).map((p) => ({ id: p.matte, clip: path.relative(ROOT, path.join(work, `${p.id}.mp4`)) })),
  })) };
  const platesFile = path.join(work, 'plates.json');
  fs.writeFileSync(platesFile, JSON.stringify(plates, null, 2));
  return { plates, platesFile, renders, wallS: (Date.now() - t0) / 1000 };
}

/**
 * Scout stills (REELS.md step 3): a JPEG per camera key of every rendered plate (reel_lib scoutFrames) into `outDir`
 * as <shot>_<label>.jpg, plus scout_sheet.jpg with every still labelled. Reads the plates.json of a renderPlates run.
 * The numbers of a scout (subject size, margins, movers, world edge) are P2-489. Returns {stills, sheet}.
 */
export async function scoutStills({ sb, plates, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  const [w, h] = plates.size;
  const stills = [];
  for (const [i, shot] of sb.shots.entries()) {
    const p = plates.shots[i];
    for (const f of scoutFrames(shot, p.frames, plates.fps || FPS)) {
      const file = path.join(outDir, `${shot.id}_${f.label}.jpg`);
      ff(['-i', path.join(ROOT, p.clip), '-vf', `select='eq(n,${f.frame})'`, '-frames:v', '1', '-q:v', '2', file], `scout ${shot.id} ${f.label}`);
      stills.push({ shot: shot.id, ...f, file });
    }
  }
  const tw = w > h ? 384 : 216;
  const th = Math.round(tw * h / w);
  const cols = w > h ? 4 : 6;
  const lab = 22;
  const comp = [];
  for (const [i, s] of stills.entries()) {
    const x = (i % cols) * (tw + 4);
    const y = Math.floor(i / cols) * (th + lab + 4);
    comp.push({ input: await sharp(s.file).resize(tw, th).toBuffer(), left: x, top: y + lab });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${lab}"><rect width="100%" height="100%" fill="#16181c"/><text x="4" y="16" font-family="sans-serif" font-size="14" fill="#e8e8e8">${s.shot} ${s.label} ${s.t.toFixed(2)} s</text></svg>`;
    comp.push({ input: Buffer.from(svg), left: x, top: y });
  }
  const sheet = path.join(outDir, 'scout_sheet.jpg');
  const rows = Math.max(1, Math.ceil(stills.length / cols));
  await sharp({ create: { width: cols * (tw + 4), height: rows * (th + lab + 4), channels: 3, background: '#0b0c0e' } }).composite(comp).jpeg({ quality: 86 }).toFile(sheet);
  return { stills, sheet };
}
