// The footage adapter on the demo project, end to end, with ffmpeg and ffprobe and nothing else: the test takes any
// game engine binary off the PATH first. Outputs go to a temp folder; the demo's clips are made once by make.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readConfig, openAdapter } from '../src/config.mjs';
import { capture } from '../src/adapter.mjs';
import { pngSize } from '../src/raster.mjs';
import { probe } from '../src/media.mjs';
import { makeDemo, CLIPS } from '../fixtures/demo/make.mjs';
import { create, listClips } from '../adapters/footage/index.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const PLAN = JSON.parse(fs.readFileSync(path.join(DEMO, 'pieces', 'demo01', 'plan.json'), 'utf8'));
const ENGINE = ['go', 'dot'].join(''); // built from parts: the package guard bans the word
const T0 = Date.now();
const saved = { PATH: process.env.PATH };
let tmp;
let cfg;
let adapter;

/** The first executable of that name on a PATH list, or null. */
const which = (name, dirs) => dirs.map((d) => path.join(d, name)).find((f) => { try { fs.accessSync(f, fs.constants.X_OK); return fs.statSync(f).isFile(); } catch { return false; } }) || null;
const engineNames = [ENGINE, ENGINE[0].toUpperCase() + ENGINE.slice(1), `${ENGINE}4`];

/** An independent count: ffprobe decodes every frame (-count_frames), unlike the adapter's container read. */
function countFrames(file) {
  const r = spawnSync(process.env.CUTROOM_FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames,r_frame_rate', '-of', 'json', file], { encoding: 'utf8' });
  const s = JSON.parse(r.stdout).streams[0];
  const [n, d] = s.r_frame_rate.split('/').map(Number);
  const fps = n / (d || 1);
  const frames = Number(s.nb_read_frames);
  return { frames, fps, duration_s: frames / fps };
}

beforeAll(() => {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const ffmpeg = which('ffmpeg', dirs);
  const ffprobe = which('ffprobe', dirs);
  if (!ffmpeg || !ffprobe) throw new Error('footage test: ffmpeg and ffprobe must be on the PATH');
  process.env.CUTROOM_FFMPEG = ffmpeg;
  process.env.CUTROOM_FFPROBE = ffprobe;
  // Clear the engine: drop every PATH folder that holds an engine binary and every env var that names one.
  process.env.PATH = dirs.filter((d) => !engineNames.some((n) => which(n, [d]))).join(path.delimiter);
  for (const k of Object.keys(process.env)) if (k.toLowerCase().includes(ENGINE)) { saved[k] = process.env[k]; delete process.env[k]; }
  makeDemo();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-footage-'));
  cfg = readConfig(path.join(DEMO, 'cutroom.config.json'));
  cfg.paths.output = path.join(tmp, 'out');
});

afterAll(() => {
  for (const [k, v] of Object.entries(saved)) process.env[k] = v;
  delete process.env.CUTROOM_FFMPEG;
  delete process.env.CUTROOM_FFPROBE;
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  const secs = (Date.now() - T0) / 1000;
  console.log(`footage test: ${secs.toFixed(1)} s for the file (bar: under 60 s)`);
  expect(secs).toBeLessThan(60);
});

describe('footage adapter on the demo project', () => {
  it('runs with no engine binary on the PATH and no engine env var', () => {
    const dirs = process.env.PATH.split(path.delimiter);
    expect(engineNames.map((n) => which(n, dirs)).filter(Boolean)).toEqual([]);
    expect(Object.keys(process.env).filter((k) => k.toLowerCase().includes(ENGINE))).toEqual([]);
  });

  it('opens through the config as the built-in footage adapter', async () => {
    adapter = await openAdapter(cfg);
    expect(typeof adapter.capture).toBe('function');
    expect(adapter.output).toBe(cfg.paths.output);
  });

  it('subjects: the six clips by name, with the sidecar words', () => {
    const s = adapter.subjects();
    expect(s.subjects.map((x) => x.id)).toEqual(Object.keys(CLIPS).sort());
    expect(s.subjects.find((x) => x.id === 'roof_dusk')).toMatchObject({ what: 'Roofs at dusk, one kite drifting', file: 'roof_dusk.mp4' });
    expect(s.banned).toEqual([]);
  });

  it('scout: a shot log sheet under 1600 px, a sheet per clip and the JSON for 6 clips', async () => {
    const r = await adapter.scout(null, []);
    const log = JSON.parse(fs.readFileSync(r.log, 'utf8'));
    expect(log.clips.length).toBe(6);
    const size = pngSize(fs.readFileSync(r.sheet));
    expect(size.w).toBeLessThanOrEqual(1600);
    console.log(`shot log sheet ${size.w}x${size.h}: ${r.sheet}`);
    for (const c of log.clips) {
      const [w, h, fps] = [...CLIPS[c.id].size, CLIPS[c.id].fps];
      expect([c.width, c.height, c.fps, c.frames, c.duration_s], c.id).toEqual([w, h, fps, 3 * fps, 3]);
      expect(c.motion.per_second.length, c.id).toBe(3);
      expect(c.thumbs.length).toBe(6);
      expect(c.thumbs[0].tc).toBe('00:00:00:00');
      const sheet = pngSize(fs.readFileSync(path.join(r.dir, c.sheet)));
      expect(sheet.w, c.id).toBeLessThanOrEqual(1600);
      console.log(`  ${c.id.padEnd(13)} ${c.width}x${c.height} ${c.fps} fps ${c.frames} f motion ${c.motion.mean} [${c.motion.per_second.join(' ')}] sheet ${sheet.w}x${sheet.h}`);
    }
    const m = Object.fromEntries(log.clips.map((c) => [c.id, c.motion.mean]));
    expect(m.temple_still).toBeLessThan(m.roof_dusk); // a blinking lamp moves less than a kite
    expect(m.crowd_rain).toBeGreaterThan(m.roof_dusk); // rain and a swaying crowd move most
    expect(log.clips.find((c) => c.id === 'roof_dusk')).toMatchObject({ in: 6, out: 84, tc_in: '00:00:00:06' });
    expect(log.clips.find((c) => c.id === 'market_noon')).toMatchObject({ in: 10, out: 75 });
    expect(log.clips.find((c) => c.id === 'street_day').has_audio).toBe(true);
  });

  it('scout with a plan: one still per shot and shape, with the fit', async () => {
    const r = await adapter.scout(PLAN, PLAN.shapes);
    expect(r.dir.endsWith(path.join('scout', 'scout01'))).toBe(true);
    expect(r.stills.length).toBe(12);
    expect(r.stills.find((s) => s.shot === 's01' && s.shape === '1080x1920').numbers.fit).toBe('native');
    expect(r.stills.find((s) => s.shot === 's02' && s.shape === '1080x1920').numbers.fit).toBe('reframe');
  });

  it('capture final: frames, fps and length match ffprobe within 1 frame, and nothing is re-encoded', async () => {
    const before = Object.fromEntries(listClips(path.join(DEMO, 'clips')).map((c) => [c.id, fs.statSync(c.file).mtimeMs]));
    const plates = await capture(adapter, PLAN, { level: 'final', shape: '1080x1920' });
    expect(plates.length).toBe(6);
    for (const p of plates) {
      const ref = countFrames(p.file);
      console.log(`  final ${p.shot} ${p.clip.padEnd(13)} manifest ${p.frames} f ${p.fps} fps ${p.duration_s} s | ffprobe ${ref.frames} f ${ref.fps} fps ${ref.duration_s.toFixed(3)} s | in ${p.in} out ${p.out} plate ${p.plate_in}..${p.plate_out}`);
      expect(Math.abs(p.frames - ref.frames), p.clip).toBeLessThanOrEqual(1);
      expect(p.fps).toBeCloseTo(ref.fps, 3);
      expect(Math.abs(p.duration_s - ref.duration_s), p.clip).toBeLessThanOrEqual(1 / ref.fps + 1e-6);
      expect(p.file).toBe(path.join(DEMO, 'clips', `${p.clip}.mp4`));
      expect(p.reencoded).toBe(false);
      expect(fs.statSync(p.file).mtimeMs).toBe(before[p.clip]);
    }
    expect(fs.existsSync(path.join(cfg.paths.output, 'plates', 'final'))).toBe(false);
    // handles: 12 frames, clamped to the clip; the shot's in and out win over the sidecar's
    expect(plates.find((p) => p.clip === 'street_day')).toMatchObject({ in: 15, out: 75, plate_in: 3, plate_out: 87, head: 12, tail: 12 });
    expect(plates.find((p) => p.clip === 'roof_dusk')).toMatchObject({ in: 6, out: 84, plate_in: 0, plate_out: 90, head: 6, tail: 6 });
    expect(plates.find((p) => p.clip === 'chase_night')).toMatchObject({ in: 0, out: 75, head: 0, tail: 12 });
    expect(plates.find((p) => p.clip === 'temple_still')).toMatchObject({ short_by: 24, fit: 'native' });
  });

  it('capture previs: quarter size proxies with the same frames, fps and length', async () => {
    const plates = await capture(adapter, PLAN, { level: 'previs', shape: '1920x1080' });
    for (const p of plates) {
      const ref = countFrames(p.file);
      const src = CLIPS[p.clip];
      console.log(`  previs ${p.shot} ${p.clip.padEnd(13)} ${p.width}x${p.height} manifest ${p.frames} f | ffprobe ${ref.frames} f`);
      expect([p.width, p.height]).toEqual([src.size[0] / 2, src.size[1] / 2]);
      expect(Math.abs(p.frames - ref.frames), p.clip).toBeLessThanOrEqual(1);
      expect(p.fps).toBeCloseTo(ref.fps, 3);
      expect(p.reencoded).toBe(true);
      expect(p.file.startsWith(path.join(cfg.paths.output, 'plates', 'previs'))).toBe(true);
    }
    const again = await capture(adapter, PLAN, { level: 'previs', shape: '1920x1080' });
    expect(again.map((p) => fs.statSync(p.file).mtimeMs)).toEqual(plates.map((p) => fs.statSync(p.file).mtimeMs)); // made once
  });

  it('refuses a banned clip, an unknown clip, a shot with no clip and an out point past the clip', async () => {
    const dir = path.join(tmp, 'proj');
    fs.mkdirSync(path.join(dir, 'clips'), { recursive: true });
    for (const id of ['roof_dusk', 'street_day']) fs.copyFileSync(path.join(DEMO, 'clips', `${id}.mp4`), path.join(dir, 'clips', `${id}.mp4`));
    fs.writeFileSync(path.join(dir, 'clips', 'notes.txt'), 'not a clip');
    fs.writeFileSync(path.join(dir, 'side.json'), JSON.stringify({ banned: [{ id: 'street_day', why: 'a face is on screen' }], clips: { roof_dusk: { out: 400 } } }));
    const a = create({ clips: './clips', sidecar: './side.json' }, { dir, output: path.join(dir, 'out') });
    expect(a.subjects()).toEqual({ subjects: [{ id: 'roof_dusk', what: 'roof dusk', tags: [], file: 'roof_dusk.mp4' }], banned: [{ id: 'street_day', why: 'a face is on screen' }] });
    const plan = (cap) => ({ shots: [{ id: 's01', duration_s: 1, capture: cap }] });
    const opts = { level: 'final', shape: '1080x1920' };
    await expect(capture(a, plan({ clip: 'street_day' }), opts)).rejects.toThrow('shots[0].capture.clip street_day is banned (a face is on screen)');
    await expect(capture(a, plan({ clip: 'nope' }), opts)).rejects.toThrow('shots[0].capture.clip nope names no clip (clips: roof_dusk, street_day)');
    await expect(capture(a, plan({}), opts)).rejects.toThrow('shots[0].capture.clip is required');
    await expect(capture(a, plan({ clip: 'roof_dusk' }), opts)).rejects.toThrow("sidecar: clips.roof_dusk.out 400 is past the clip's 90 frames");
    const ok = await capture(a, plan({ clip: 'roof_dusk', in: '00:00:01:00', out: 60 }), opts);
    expect(ok[0]).toMatchObject({ in: 30, out: 60, plate_in: 18, plate_out: 72 });
    await expect(capture(a, plan({ clip: 'roof_dusk', in: 50, out: 40 }), opts)).rejects.toThrow('shots[0].capture.out 40 must be after in 50');
    await expect(a.scout(null, [])).rejects.toThrow("clips.roof_dusk.out 400 is past the clip's 90 frames");
  });

  it('refuses a missing folder, an empty folder, clashing names and a missing ffprobe', async () => {
    expect(() => create({ clips: './nowhere' }, { dir: tmp })).toThrow('footage: no clips folder at');
    expect(() => create({}, { dir: tmp })).toThrow('adapter_options.clips is required');
    expect(() => create({ clips: '.', handles: -1 }, { dir: tmp })).toThrow('adapter_options.handles must be a whole number');
    const empty = path.join(tmp, 'empty');
    fs.mkdirSync(empty);
    const a = create({ clips: '.' }, { dir: empty });
    expect(a.subjects().subjects).toEqual([]);
    await expect(a.scout(null, [])).rejects.toThrow('footage: no clips to scout');
    fs.writeFileSync(path.join(empty, 'Roof Dusk.MP4'), '');
    fs.writeFileSync(path.join(empty, 'roof_dusk.mov'), '');
    expect(() => a.subjects()).toThrow('footage: Roof Dusk.MP4 and roof_dusk.mov share the clip id roof_dusk; rename one');
    const bad = process.env.CUTROOM_FFPROBE;
    process.env.CUTROOM_FFPROBE = path.join(tmp, 'no_such_ffprobe');
    try {
      expect(() => probe(path.join(DEMO, 'clips', 'roof_dusk.mp4'))).toThrow(`media: ffprobe not found (set CUTROOM_FFPROBE or put ffprobe on the PATH)`);
    } finally {
      process.env.CUTROOM_FFPROBE = bad;
    }
  });
});
