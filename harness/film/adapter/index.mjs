// The Kalesh capture adapter (P2X-009): the cutroom contract (cutroom/src/adapter.mjs) for the Godot game. A factory:
// harness/film/cutroom.config.json names this file, and cutroom calls create(adapter_options, { dir, output }).
//   subjects()                       the fixed views of the zone (harness/data/zone_views.json) inside the golden
//                                    corridor; the views outside it are banned, with the reason
//   scout(plan, shapes)              the reel scout (scout.mjs): a still and the framing numbers at every camera key of
//                                    every shot, in each shape of the piece; plan null scouts every subject view. Writes
//                                    <output>/scout/<plan.scout.id or all>/ (scout.json, scout_sheet.jpg, stills). A shot
//                                    whose capture block has `expect` is checked against it, and a miss throws.
//   capture(plan, { level, shape })  the plates (plates.mjs) at <output>/plates/<piece>/<level>_<shape>/: previs at
//                                    quarter size, 30 fps, no sub-frame blur, no stem; final at the shape, the 240 to 30
//                                    fps blur plate with the game's sound stem. Both keep 12 handle frames each side.
//                                    One heavy lock hold per shot (lock.mjs; log <piece>_<level>_<shape>.lock.log beside
//                                    the manifest), none while a window run holds the lock. Each plate record carries
//                                    the commit it was captured at and whether game/ there is main's.
// The plan and its capture blocks: shots.mjs. Options (adapter_options): zone (default PD-01), views (the zone views
// file), corridor_km [x0, x1, y0, y1], life ("on" | "off" for the scout when the plan names none), shapes (the scout's
// default shapes, WxH).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { corridorBox, subjectsOf, planStoryboard, levelSpec, withHandles, handleRange, checkExpect, scoutShape, viewRows, CORRIDOR_KM, HANDLES } from './shots.mjs';
import { shotLock, checkLockLog } from './lock.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const git = (args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };

/** Where the capture runs: the commit, game/ there against main's game/ (origin/main, else main), uncommitted game files. */
export function sourceInfo(run = git) {
  const commit = run(['rev-parse', 'HEAD']);
  const game = run(['rev-parse', 'HEAD:game']);
  const mainRef = run(['rev-parse', '--verify', '-q', 'origin/main']) ? 'origin/main' : 'main';
  const mainGame = run(['rev-parse', `${mainRef}:game`]);
  const dirty = (run(['status', '--porcelain', '--', 'game']) || '').split('\n').filter((l) => l.trim()).length;
  return { commit, main: mainRef, main_commit: run(['rev-parse', mainRef]), game_matches_main: !!game && game === mainGame && dirty === 0, dirty_game_files: dirty };
}

/** The number of repeated frames of a plate (frame difference of a 96 px wide grey row under blur.mjs eps) and its frames. */
export async function plateCheck(file, [w, h]) {
  const { greyFrames, videoSeconds } = await import('./ff.mjs');
  const { frameDiff, repeatedFrames } = await import('./blur.mjs');
  const v = videoSeconds(file);
  const sw = 96;
  const frames = greyFrames(file, sw, Math.max(2, Math.round((sw * h) / w / 2) * 2));
  const diffs = frames.slice(1).map((f, i) => frameDiff(frames[i], f));
  return { frames: v.frames, fps: v.fps, seconds: v.seconds, repeated: repeatedFrames(diffs), min_diff: diffs.length ? Number(Math.min(...diffs).toFixed(4)) : null };
}

const load1 = () => { try { return Number(fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0]); } catch { /* macOS */ } const r = spawnSync('sysctl', ['-n', 'vm.loadavg'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.replace(/[{}]/g, '').trim().split(/\s+/).slice(0, 3).join(' ') : '?'; };

/** Makes the adapter. options as in the header (paths relative to ctx.dir); ctx: { dir, output }. */
export function create(options = {}, ctx = {}) {
  const dir = ctx.dir || process.cwd();
  const output = ctx.output ? path.resolve(dir, ctx.output) : path.join(ROOT, 'harness', 'reports', 'film');
  const zoneId = options.zone || 'PD-01';
  const viewsFile = options.views ? path.resolve(dir, options.views) : path.join(ROOT, 'harness', 'data', 'zone_views.json');
  const km = options.corridor_km || CORRIDOR_KM;
  if (!Array.isArray(km) || km.length !== 4 || !km.every(Number.isFinite)) throw new Error('kalesh: adapter_options.corridor_km must be [x0, x1, y0, y1] in km');
  if (options.life !== undefined && options.life !== 'on' && options.life !== 'off') throw new Error('kalesh: adapter_options.life must be on or off');
  if (!fs.existsSync(viewsFile)) throw new Error(`kalesh: no zone views at ${viewsFile}`);
  const log = options.quiet ? () => {} : (...a) => console.log('film:', ...a);
  const indexFile = path.join(ROOT, 'game', 'world', 'tiles', 'index.json');

  const world = () => {
    const zone = readJSON(viewsFile)[zoneId];
    if (!zone) throw new Error(`kalesh: zone ${zoneId} has no record in ${viewsFile}`);
    const offset = fs.existsSync(indexFile) ? readJSON(indexFile).offset || [0, 0] : [0, 0];
    return { zone, offset, box: corridorBox(offset, km) };
  };
  const readStoryboard = (f) => { try { return readJSON(path.resolve(ROOT, f)); } catch { return null; } };

  /** The plan as a storyboard, refused with every problem named. */
  const storyboardOf = (plan) => {
    const { zone, box } = world();
    const r = planStoryboard(plan, { zone, box, readStoryboard });
    if (r.errors.length) throw new Error(`kalesh: the plan is refused:\n  ${r.errors.join('\n  ')}`);
    return r;
  };

  function subjects() {
    const { zone, box } = world();
    return subjectsOf(zone, box, zoneId);
  }

  async function scout(plan, shapes = []) {
    const { zone, box, offset } = world();
    let r;
    if (plan) r = storyboardOf(plan);
    else {
      const views = viewRows(zone).filter((v) => subjectsOf(zone, box, zoneId).subjects.some((s) => s.id === v.id));
      const fake = { piece: 'all', shots: views.map((v) => ({ id: v.id, duration_s: 2, light: { time: 'afternoon' }, capture: { view: v.id, subject: { kind: 'place', id: zoneId } } })) };
      r = storyboardOf(fake);
    }
    const shapeList = (shapes && shapes.length ? shapes : options.shapes || ['1080x1920', '1920x1080']);
    const names = [...new Set(shapeList.map(scoutShape))];
    const id = (plan && plan.scout && plan.scout.id) || 'all';
    const outDir = path.join(output, 'scout', id);
    const life = r.life || options.life || null;
    const SCOUT = await import('./scout.mjs');
    const zones = fs.existsSync(path.join(ROOT, 'harness', 'data', 'zones.json')) ? readJSON(path.join(ROOT, 'harness', 'data', 'zones.json')) : null;
    const zoneMapFile = path.join(ROOT, 'harness', 'data', 'areas', 'zone_map.json');
    const zoneMap = fs.existsSync(zoneMapFile) ? readJSON(zoneMapFile) : null;
    log(`scout ${id}: ${r.storyboard.shots.length} shots, shapes ${names.join(' and ')}, life ${life || 'default'}, load ${load1()}`);
    const res = await SCOUT.runScout({ sb: r.storyboard, outDir, shapes: names, life, zones, zoneMap, offset, hold: shotLock({ logFile: path.join(outDir, 'lock.log') }), log });
    const stills = res.scout.stills.map((s) => ({
      shot: s.shot, label: s.label, shape: s.shape, still: s.file ? path.join(ROOT, s.file) : null,
      numbers: { subject_height_pct: s.subject?.inFrame ? s.subject.fullHeightPct : null, subject: s.named || null, movers: s.movers?.movers ?? 0, tilt_deg: s.tiltDeg ?? null, world_edge: !!s.edge?.worldEdge, blockout: !!s.edge?.blockout },
    }));
    const misses = Object.entries(r.expect).flatMap(([shot, ex]) => checkExpect(shot, res.scout.stills.filter((s) => s.shot === shot), ex));
    for (const [shot, ex] of Object.entries(r.expect)) log(`expect ${shot}: ${JSON.stringify(ex)}`);
    for (const s of stills) log(`  ${s.shot} ${s.label} ${s.shape}: subject ${s.numbers.subject_height_pct === null ? 'no node' : `${Number(s.numbers.subject_height_pct).toFixed(1)}%`}, movers ${s.numbers.movers}, edge ${s.numbers.world_edge ? 'YES' : 'no'}`);
    log(`scout ${id}: ${stills.length} stills in ${res.wallS.toFixed(0)} s, ${Object.keys(r.expect).length ? (misses.length ? `${misses.length} expect MISSES` : 'expect ok') : 'no expect'}; ${res.file}, ${res.sheet}`);
    if (misses.length) throw new Error(`kalesh: the scout does not reproduce the saved numbers:\n  ${misses.join('\n  ')}`);
    return { dir: outDir, log: res.file, sheet: res.sheet, stills, wall_s: res.wallS };
  }

  async function capture(plan, { level, shape }) {
    const spec = levelSpec(level, shape);
    const { storyboard } = storyboardOf(plan);
    const handleS = spec.handles / spec.fps;
    const sb = { ...storyboard, shots: storyboard.shots.map((s) => withHandles(s, handleS)) };
    const piece = plan.piece;
    const work = path.join(output, 'plates', piece, `${level}_${shape}`);
    const lockFile = path.join(output, 'plates', `${piece}_${level}_${shape}.lock.log`);
    fs.rmSync(lockFile, { force: true });
    const hold = shotLock({ logFile: lockFile });
    const source = sourceInfo();
    if (!source.game_matches_main) log(`WARN game/ at ${String(source.commit).slice(0, 9)} is not ${source.main}'s game (${source.dirty_game_files} uncommitted game files): the manifest says so`);
    const loadBefore = load1();
    log(`capture ${piece} ${level} ${shape}: ${sb.shots.length} shots at ${spec.size.join('x')}, ${spec.blur ? '240 to 30 fps blur, sound stem' : `${spec.fps} fps, no blur, no stem`}, ${spec.handles} handle frames each side; load ${loadBefore}`);
    const { renderPlates } = await import('./plates.mjs');
    const r = await renderPlates({ sb, work, date: piece, size: spec.size, blur: spec.blur, fps: spec.fps, stem: spec.stem, hold, log });
    const lockCheck = checkLockLog(hold.events, sb.shots.map((s) => s.id));
    const plates = [];
    for (const [i, s] of storyboard.shots.entries()) {
      const p = r.plates.shots[i];
      const rr = r.renders.find((x) => x.id === s.id) || {};
      const file = path.join(ROOT, p.clip);
      const shotFrames = Math.max(1, Math.round(Number(s.duration_s) * spec.fps));
      const check = await plateCheck(file, spec.size);
      const range = handleRange(shotFrames, spec.handles, spec.handles);
      const ev = hold.events.filter((e) => e.shot === s.id);
      const rec = {
        shot: s.id, clip: s.id, level, shape, file, audio: p.audio ? path.join(ROOT, p.audio) : null,
        width: spec.size[0], height: spec.size[1], fps: spec.fps, frames: check.frames, duration_s: check.seconds,
        ...range, short_by: Math.max(0, range.plate_out - check.frames), fit: 'native', reencoded: level === 'previs',
        blur: spec.blur ? r.plates.shutter : null, repeated_frames: check.repeated.length, min_frame_diff: check.min_diff,
        render_s: rr.renderMs !== undefined ? Number((rr.renderMs / 1000).toFixed(2)) : null, stage_s: rr.stageMs !== undefined ? Number((rr.stageMs / 1000).toFixed(2)) : null,
        wall_s: rr.ms !== undefined ? Number((rr.ms / 1000).toFixed(2)) : null, load: loadBefore,
        lock: { acquire: ev.find((e) => e.event === 'acquire')?.at || null, release: ev.find((e) => e.event === 'release')?.at || null, log: lockFile },
        source,
      };
      plates.push(rec);
      log(`  ${s.id}: ${check.frames} frames (shot ${shotFrames} + ${range.head} head + ${range.tail} tail), repeated ${check.repeated.length}${check.repeated.length ? ` at ${check.repeated.slice(0, 6).join(', ')}` : ''}, render ${rec.render_s} s, stage ${rec.stage_s} s, wall ${rec.wall_s} s, load ${load1()}`);
    }
    log(`lock: ${lockCheck.ok ? 'one acquire and release pair per shot' : `FAIL ${lockCheck.errors.join('; ')}`} (${lockFile})`);
    if (!lockCheck.ok) throw new Error(`kalesh: the lock log breaks one hold per shot: ${lockCheck.errors.join('; ')}`);
    return plates;
  }

  return { subjects, scout, capture, output, handles: HANDLES };
}
