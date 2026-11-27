#!/usr/bin/env node
// Renders a marketing reel from a storyboard (P2-107; harness/design/REELS.md, CINEMATOGRAPHY.md "Storyboard format").
//
//   node harness/bin/reel.mjs <date> [--landscape] [--only <id,id>] [--keep] [--dry] [--storyboard <file>]
//                                [--build <sha>] [--plates]
//
// --build <sha> renders the shots in an old build (harness/reports/play/<sha>/game, kept by playcopy.mjs) for before
// shots on the identical camera path: the build is cloned (APFS copy on write) into <folder>/work_build_<sha>/ and,
// when it predates the reel rig (P2-107), the current rig scripts and the `reel` hook are added to the clone.
// --plates renders the shot clips only (work/<id>.mp4, plus a <id>__matte_<m>.mp4 holdout matte per entry of a shot's
// `mattes` [{id, keep: [node name prefixes]}]) and writes work/plates.json: the plates of the motion engine
// (harness/bin/motion.mjs, P2-119), which composes the reel from the editor's edit.json.
//
// Reads harness/reports/reels/<date>/storyboard.json and writes into the same folder: reel.mp4 (H.264, 60 fps,
// 1080x1920, or 1920x1080 with --landscape, named reel_landscape.mp4), cover.jpg, contact_sheet.jpg (a frame every
// 0.5 s plus the first and last frame of every shot), caption.txt (caption plus credits) and render.json (times,
// frame counts, pacing, sound notes). Work files go to <folder>/work/ (deleted unless --keep).
//
// Each shot is one Godot run through Movie Maker at a fixed 60 fps (parked and hidden window, the way godot.mjs
// `frame` runs): the reel rig (game/debug/reel_rig.gd, the debug hook `reel`) stages the shot, waits until the world
// round it is loaded with the sim held, then plays the camera path between two magenta marker frames; this script
// keeps exactly the frames between the markers. Still shots (`image`, kinds `image` and `draw`) render in Godot too.
// ffmpeg then cuts (CINEMATOGRAPHY.md "Editing vocabulary", reel_lib.mjs CUTS: hard, match, smash, jump, cutaway,
// montage and ramp are straight cuts; whip: directional blur and slide; flash: white burst; wipe; invisible: a short
// blur; impact: 1 or 2 white or title frames; punch: crash zoom in, then a wide pulling out; hold: a frozen first beat,
// then release; an unknown cut plays as hard with a warning), lays the text cards (drawn with sharp, kept clear of
// transitions) and the KALESH title card, and mixes the sound (ambience bed, spot effects in each shot's window with
// J cuts `audio_lead_s` and L cuts `audio_tail_s`, whoosh on whips, impact under the title and on impact cuts, music;
// missing files are skipped with a note). The reel-level `style` is the director's label, logged only.
// Fails clearly when a shot's camera is inside geometry or its world does not load. Holds the heavy lock throughout.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchGame } from './godotclient.mjs';
import { acquire } from './heavylock.mjs';
import {
  FPS, validateStoryboard, planTimeline, shotGameArgs, findMarkers, contactTimes, pacing, textOf, textWindow, fitTextSize, soundPlan,
  audioGraph, videoGraph, resolveAudio, captionText, esc, isStill, shotPasses, injectReelHook,
} from './reel_lib.mjs';
import { readZones, zoneStates, zoneCounts } from './zones.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FFMPEG = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE = fs.existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

// Movie Maker records the project's viewport size and ignores --resolution (checked 2026-11-15 on Godot 4.7.2), so the
// render size goes in game/override.cfg (gitignored; harness/bench/arch.mjs uses the same file and removes it) for the
// length of the render, with a higher MJPEG quality. An earlier file that is not ours is kept and put back after.
let OVERRIDE = path.join(ROOT, 'game', 'override.cfg');
const OVERRIDE_TAG = '; written by harness/bin/reel.mjs for the length of a render (removed after)';
function overrideText(w, h) {
  return `${OVERRIDE_TAG}\n[display]\n\nwindow/size/viewport_width=${w}\nwindow/size/viewport_height=${h}\n\n[editor]\n\nmovie_writer/mjpeg_quality=0.95\n`;
}
function setOverride(w, h) {
  let saved = null;
  if (fs.existsSync(OVERRIDE)) {
    const old = fs.readFileSync(OVERRIDE, 'utf8');
    if (!old.startsWith(OVERRIDE_TAG)) saved = old;
  }
  fs.writeFileSync(OVERRIDE, overrideText(w, h));
  const restore = () => {
    try {
      if (saved !== null) fs.writeFileSync(OVERRIDE, saved);
      else if (fs.existsSync(OVERRIDE) && fs.readFileSync(OVERRIDE, 'utf8').startsWith(OVERRIDE_TAG)) fs.rmSync(OVERRIDE);
    } catch { /* best effort */ }
  };
  process.on('exit', restore);
  return restore;
}

function opt(args, k, d = null) { const i = args.indexOf(k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; }
function log(...a) { console.log('reel:', ...a); }
function fail(msg) { console.log(`reel: FAIL ${msg}`); process.exit(1); }

function ff(args, label) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg ${label} failed: ${(r.stderr || '').slice(-1500)}`);
  return r;
}

/** One tiny average colour per frame of a movie file (8x8 RGB, averaged). */
function frameColours(file) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', 'scale=8:8:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${String(r.stderr).slice(-500)}`);
  const buf = r.stdout;
  const per = 8 * 8 * 3;
  const out = [];
  for (let o = 0; o + per <= buf.length; o += per) {
    let R = 0; let G = 0; let B = 0;
    for (let p = o; p < o + per; p += 3) { R += buf[p]; G += buf[p + 1]; B += buf[p + 2]; }
    out.push([R / 64, G / 64, B / 64]);
  }
  return out;
}

/**
 * An old build ready for the reel rig: a copy-on-write clone of harness/reports/play/<sha>/game in <dir>, with the
 * current rig scripts and the `reel` hook added when the build predates them. Returns the clone's project folder.
 */
function prepareBuild(sha, dir) {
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

/** Renders one shot to <work>/<id>.mp4 with exactly plan frames; returns its render notes. */
async function renderShot(shot, frames, { work, w, h, quality, projectDir }) {
  const avi = path.join(work, `${shot.id}.avi`);
  const clip = path.join(work, `${shot.id}.mp4`);
  fs.rmSync(avi, { force: true });
  const t0 = Date.now();
  // the window itself stays small (a 1080x1920 window does not fit the displays); the rig renders the root viewport at w x h
  const winRes = w > h ? '960x540' : '540x960';
  const s = { ...shot, duration_s: frames / FPS };
  if (s.image && !path.isAbsolute(s.image)) s.image = path.join(ROOT, s.image);
  const run = await launchGame({
    resolution: winRes, quitAfter: 200000, extra: shotGameArgs(s), projectDir,
    engineExtra: ['--write-movie', avi, '--fixed-fps', String(FPS)],
  });
  const c = run.client;
  let res;
  try {
    // a still shot's scaffold scene under Movie Maker draws nothing by itself before the rig draws (frames drawn stays
    // 0, so `ready` never turns true): wait for the scene instead; the rig draws every frame once staged
    const still = isStill(s);
    await c.waitSnapshot((sn) => sn.ready || (still && sn.state?.scene === 'scaffold'), { timeoutMs: 180000 });
    const st = await c.callLong(600000, 'reel', 'stage', { shot: s, size: [w, h], quality });
    log(`  ${shot.id}: staged in ${st.loadMs} ms (${st.tiles ?? 0} tiles), ${st.frames} frames`);
    const endP = c.waitSnapshot((sn) => (sn.events || []).some((e) => e.type === 'reel:end'), { timeoutMs: 1800000 });
    await c.call('reel', 'play', {});
    const snap = await endP;
    res = snap.events.find((e) => e.type === 'reel:end').data;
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
  if (marks.count !== frames) throw new Error(`shot ${shot.id}: ${marks.count} frames between the markers, want ${frames}`);
  ff(['-i', avi, '-vf', `trim=start_frame=${marks.first}:end_frame=${marks.last + 1},setpts=PTS-STARTPTS,scale=${w}:${h}:flags=lanczos,fps=${FPS}`,
    '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), clip], `clip ${shot.id}`);
  const ms = Date.now() - t0;
  return { id: shot.id, frames, movieFrames: marks.runs.at(-1).end + 1, ms, minClearM: res.minClearM, clip, avi };
}

/** A full-frame transparent PNG with one line of text (white, bold, soft shadow), above the app UI zones. */
async function textCard(t, w, h, file) {
  const size = Math.round(fitTextSize(t.text, t.size, w));
  const y = t.pos === 'upper' ? h * 0.2 : t.pos === 'center' ? h * 0.5 : h * 0.72;
  const lines = String(t.text).split('\n');
  const tspans = lines.map((l, i) => `<tspan x="${w / 2}" dy="${i === 0 ? 0 : size * 1.15}">${esc(l)}</tspan>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><filter id="s" x="-20%" y="-50%" width="140%" height="200%"><feDropShadow dx="0" dy="${size * 0.05}" stdDeviation="${size * 0.12}" flood-color="#000" flood-opacity="0.75"/></filter></defs>
  <text x="${w / 2}" y="${y}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="#ffffff" letter-spacing="${size * 0.01}" filter="url(#s)">${tspans}</text></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

/** The title still: KALESH, wide letter spacing, on near black (the title card, and impact frames of kind title). */
async function titlePng(w, h, png) {
  const size = Math.round(150 * (w / 1080));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#07080a"/>
  <text x="${w / 2 + size * 0.14}" y="${h * 0.5 + size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${size}" fill="#f4efe6" letter-spacing="${size * 0.28}">KALESH</text>
  <rect x="${w / 2 - size * 1.1}" y="${h * 0.5 + size * 0.75}" width="${size * 2.2}" height="${Math.max(2, size * 0.035)}" fill="#e0a43a"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(png);
  return png;
}

/** The title card: the title still after a breath of black. */
async function titleCard(plan, w, h, work) {
  const file = path.join(work, 'title.mp4');
  const png = await titlePng(w, h, path.join(work, 'title.png'));
  const black = (plan.title.showAt - plan.title.start) / FPS;
  const dur = plan.title.frames / FPS;
  ff(['-f', 'lavfi', '-i', `color=c=black:s=${w}x${h}:r=${FPS}:d=${dur.toFixed(4)}`, '-loop', '1', '-framerate', String(FPS), '-t', (dur - black).toFixed(4), '-i', png,
    '-filter_complex', `[1:v]format=rgba,scale=${w}:${h},fade=t=in:st=0:d=0.12:alpha=1,setpts=PTS-STARTPTS+${black.toFixed(4)}/TB[t];[0:v][t]overlay=eof_action=pass,format=yuv420p[v]`,
    '-map', '[v]', '-frames:v', String(plan.title.frames), '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), file], 'title');
  return file;
}

async function contactSheet(reel, plan, file, w, h) {
  const times = contactTimes(plan);
  const dir = path.join(path.dirname(file), 'work', w > h ? 'sheet_landscape' : 'sheet');
  fs.rmSync(dir, { recursive: true, force: true }); // frames of an earlier, longer reel must not join this sheet
  fs.mkdirSync(dir, { recursive: true });
  const sel = times.map((t) => `eq(n,${t.frame})`).join('+');
  const tw = w > h ? 384 : 216;
  const th = Math.round(tw * h / w);
  ff(['-i', reel, '-vf', `select='${sel}',scale=${tw}:${th}`, '-fps_mode', 'vfr', path.join(dir, 'f%04d.png')], 'contact frames');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  const cols = w > h ? 4 : 8;
  const lab = 22;
  const rows = Math.ceil(files.length / cols);
  const comp = [];
  for (const [i, f] of files.entries()) {
    const t = times[i] || { t: 0, label: '' };
    const x = (i % cols) * (tw + 4);
    const y = Math.floor(i / cols) * (th + lab + 4);
    comp.push({ input: path.join(dir, f), left: x, top: y + lab });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${lab}"><rect width="100%" height="100%" fill="#16181c"/><text x="4" y="16" font-family="${FONT}" font-size="14" fill="#e8e8e8">${t.t.toFixed(2)} s ${esc(t.label)}</text></svg>`;
    comp.push({ input: Buffer.from(svg), left: x, top: y });
  }
  await sharp({ create: { width: cols * (tw + 4), height: rows * (th + lab + 4), channels: 3, background: '#0b0c0e' } })
    .composite(comp).jpeg({ quality: 86 }).toFile(file);
  return files.length;
}

function probePts(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return String(r.stdout).split('\n').map((l) => l.trim().replace(/,$/, '')).filter((l) => l !== '' && l !== 'N/A').map(Number).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
}

async function main(argv) {
  const args = argv.slice(2);
  const date = args.find((a) => !a.startsWith('--') && !['--only', '--storyboard'].includes(args[args.indexOf(a) - 1]));
  if (!date) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 20).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  const landscape = args.includes('--landscape');
  const [w, h] = landscape ? [1920, 1080] : [1080, 1920];
  const dir = path.join(ROOT, 'harness', 'reports', 'reels', date);
  const sbFile = opt(args, '--storyboard') ? path.resolve(opt(args, '--storyboard')) : path.join(dir, 'storyboard.json');
  if (!fs.existsSync(sbFile)) fail(`no storyboard at ${path.relative(ROOT, sbFile)}`);
  let sb;
  try { sb = JSON.parse(fs.readFileSync(sbFile, 'utf8')); } catch (e) { fail(`storyboard does not parse: ${e.message}`); }
  // P2-138: the reel reads the zone states; a shot of a blockout zone is logged as work in progress.
  const zoneData = readZones(path.join(ROOT, 'harness', 'data', 'zones.json'));
  const v = validateStoryboard(sb, { zones: zoneData ? zoneStates(zoneData) : null });
  if (zoneData) { const zc = zoneCounts(zoneData); log(`zones: ${zc.final} of ${zc.total} final${zc.final ? ` (${zc.finalIds.join(', ')})` : ', every place is blockout'}`); }
  for (const wn of v.warnings) log(`warning: ${wn}`);
  if (v.errors.length) fail(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const plan = planTimeline(sb);
  log(`${sb.shots.length} shots, ${(plan.total / FPS).toFixed(2)} s (${plan.total} frames)${sb.bpm ? `, cuts on the ${sb.bpm} bpm grid` : ''}, ${w}x${h}`);
  for (const p of plan.shots) log(`  ${p.id}: ${p.frames} frames from ${(p.start / FPS).toFixed(3)} s, cut ${p.cut}`);
  if (sb.style) log(`style: ${sb.style}`);
  if (args.includes('--dry')) return 0;

  const only = opt(args, '--only') ? new Set(opt(args, '--only').split(',')) : null;
  const build = opt(args, '--build');
  const platesOnly = args.includes('--plates');
  // kept clips must match the orientation and the build
  const work = path.join(dir, `${landscape ? 'work_landscape' : 'work'}${build ? `_build_${build}` : ''}`);
  fs.mkdirSync(work, { recursive: true });
  const projectDir = build ? prepareBuild(build, path.join(dir, `build_${build}`)) : null;
  if (projectDir) OVERRIDE = path.join(projectDir, 'override.cfg');
  const release = await acquire(`reel ${date}`);
  const restoreOverride = setOverride(w, h);
  const t0 = Date.now();
  const quality = { msaa: 4, shadow_m: 320, lod: 0.5, ...(sb.quality || {}) };
  const renders = [];
  try {
    for (const [i, shot] of sb.shots.entries()) {
      const frames = plan.shots[i].frames;
      const clip = path.join(work, `${shot.id}.mp4`);
      if (only && !only.has(shot.id) && fs.existsSync(clip)) { log(`  ${shot.id}: kept the earlier clip`); renders.push({ id: shot.id, frames, clip, kept: true }); continue; }
      for (const pass of shotPasses(shot)) {
        if (pass.matte && only && !only.has(shot.id) && !only.has(pass.id) && fs.existsSync(path.join(work, `${pass.id}.mp4`))) continue;
        log(`rendering ${pass.id} (${isStill(shot) ? shot.kind || 'image' : pass.matte ? `matte ${pass.matte}` : 'game'}, ${frames} frames)${build ? ` in build ${build}` : ''}`);
        const r = await renderShot(pass.shot, frames, { work, w, h, quality, projectDir });
        log(`  ${pass.id}: ${(r.ms / 1000).toFixed(1)} s wall (${r.movieFrames} movie frames)`);
        if (pass.matte) { if (!args.includes('--keep')) fs.rmSync(r.avi, { force: true }); continue; }
        renders.push(r);
      }
    }
    if (platesOnly) {
      const plates = { date, size: [w, h], fps: FPS, build: build || null, shots: sb.shots.map((s, i) => ({
        id: s.id, frames: plan.shots[i].frames, clip: path.relative(ROOT, path.join(work, `${s.id}.mp4`)),
        mattes: shotPasses(s).filter((p) => p.matte).map((p) => ({ id: p.matte, clip: path.relative(ROOT, path.join(work, `${p.id}.mp4`)) })),
      })) };
      fs.writeFileSync(path.join(work, 'plates.json'), JSON.stringify(plates, null, 2));
      if (!args.includes('--keep')) for (const f of fs.readdirSync(work)) if (f.endsWith('.avi')) fs.rmSync(path.join(work, f), { force: true });
      log(`plates only: wrote ${path.relative(ROOT, path.join(work, 'plates.json'))} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      return 0;
    }
    // text cards, title, sound
    const overlays = [];
    const inputs = [];
    for (const r of renders) inputs.push('-i', r.clip);
    let next = renders.length;
    let titleInput = null;
    if (plan.title) { inputs.push('-i', await titleCard(plan, w, h, work)); titleInput = next++; }
    let titleStillInput = null;
    if (plan.shots.some((p) => p.impact?.kind === 'title')) {
      inputs.push('-loop', '1', '-framerate', String(FPS), '-t', '0.1', '-i', await titlePng(w, h, path.join(work, 'title_still.png')));
      titleStillInput = next++;
    }
    for (const [i, shot] of sb.shots.entries()) {
      const t = textOf(shot, plan.shots[i].frames);
      if (!t) continue;
      const win = textWindow(plan, i, t);
      if (!win) { log(`text of ${shot.id} skipped: no clear 0.3 s between its transitions`); continue; }
      const png = path.join(work, `text_${shot.id}.png`);
      await textCard(t, w, h, png);
      inputs.push('-loop', '1', '-framerate', String(FPS), '-t', win.dur_s.toFixed(4), '-i', png);
      overlays.push({ input: next++, at_s: win.at_s, dur_s: win.dur_s });
    }
    const vg = videoGraph(plan, { w, h, titleInput, titleStillInput, overlays, wipeDir: Object.fromEntries(sb.shots.filter((s) => s.wipe_dir).map((s) => [s.id, `wipe${s.wipe_dir}`])) });
    let manifest = {};
    try { manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8')); } catch { /* none */ }
    const sp = soundPlan(sb, plan, (id) => resolveAudio(id, { root: ROOT, manifest, exists: fs.existsSync }));
    for (const m of sp.missing) log(`sound: ${m} has no file yet, skipped`);
    const ag = audioGraph(sp, next);
    const name = landscape ? 'reel_landscape.mp4' : 'reel.mp4';
    const reel = path.join(dir, name);
    const graphFile = path.join(work, 'graph.txt');
    fs.writeFileSync(graphFile, `${vg.graph};${ag.graph}`);
    ff([...inputs, ...ag.inputs, '-filter_complex_script', graphFile, '-map', vg.out, '-map', ag.out,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-frames:v', String(plan.total), reel], 'assemble');
    const pts = probePts(reel);
    const pace = pacing(pts, FPS, plan.total);
    log(`pacing: ${pace.frames} frames (want ${plan.total}), worst step error ${pace.maxDevMs.toFixed(3)} ms: ${pace.ok ? 'even' : 'NOT EVEN'}`);
    // cover: the storyboard's pick, else the middle of the first game shot
    const firstGame = sb.shots.findIndex((s) => !isStill(s));
    const ci = sb.cover?.shot ? sb.shots.findIndex((s) => s.id === sb.cover.shot) : Math.max(0, firstGame);
    const cp = plan.shots[Math.max(0, ci)];
    const coverFrame = Math.min(plan.total - 1, cp.start + Math.round(sb.cover?.at_s !== undefined ? sb.cover.at_s * FPS : cp.frames / 2));
    const cover = path.join(dir, landscape ? 'cover_landscape.jpg' : 'cover.jpg');
    ff(['-i', reel, '-vf', `select='eq(n,${coverFrame})'`, '-frames:v', '1', '-q:v', '2', cover], 'cover');
    const sheet = path.join(dir, landscape ? 'contact_sheet_landscape.jpg' : 'contact_sheet.jpg');
    const tiles = await contactSheet(reel, plan, sheet, w, h);
    fs.writeFileSync(path.join(dir, 'caption.txt'), captionText(sb));
    const wallS = (Date.now() - t0) / 1000;
    const renderedFrames = renders.filter((r) => !r.kept).reduce((a, r) => a + r.frames, 0);
    const report = {
      date, size: [w, h], fps: FPS, frames: plan.total, seconds: plan.total / FPS, wallS,
      secondsPerOutputSecond: renderedFrames ? wallS / (renderedFrames / FPS) : null,
      shots: renders.map((r) => ({ id: r.id, frames: r.frames, wallS: r.ms ? r.ms / 1000 : null, movieFrames: r.movieFrames, minClearM: r.minClearM, kept: !!r.kept })),
      pacing: pace, sound: { items: sp.items.map((x) => ({ id: x.id, kind: x.kind, at_s: x.at_s })), missing: sp.missing },
      outputs: { reel, cover, sheet, caption: path.join(dir, 'caption.txt'), contactFrames: tiles },
    };
    fs.writeFileSync(path.join(dir, 'render.json'), JSON.stringify(report, null, 2));
    if (!args.includes('--keep')) {
      for (const f of fs.readdirSync(work)) if (f.endsWith('.avi')) fs.rmSync(path.join(work, f), { force: true });
    }
    log(`wrote ${path.relative(ROOT, reel)} (${(plan.total / FPS).toFixed(2)} s), cover, contact sheet (${tiles} frames), caption in ${wallS.toFixed(0)} s`);
    if (!pace.ok) fail('the frame pacing of the reel is not even');
    return 0;
  } finally {
    restoreOverride();
    release();
  }
}

main(process.argv).then((c) => process.exit(c ?? 0), (e) => fail(e.message));
