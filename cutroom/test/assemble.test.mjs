// Assembly end to end on the demo project with ffmpeg and ffprobe only. Every process started is recorded: only
// those two may appear (no browser on the plate path). Outputs go to a temp folder, never into the package.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

const spawned = vi.hoisted(() => []);
vi.mock('node:child_process', async (importOriginal) => {
  const cp = await importOriginal();
  return {
    ...cp,
    spawn: (bin, ...rest) => { spawned.push(bin); return cp.spawn(bin, ...rest); },
    spawnSync: (bin, ...rest) => { spawned.push(bin); return cp.spawnSync(bin, ...rest); },
  };
});

const { readConfig } = await import('../src/config.mjs');
const { assemble, Refusal } = await import('../src/assemble.mjs');
const { measureMaster, measureStamp } = await import('../src/conform_check.mjs');
const { probe, run } = await import('../src/media.mjs');
const { pngSize } = await import('../src/raster.mjs');
const { makeDemo } = await import('../fixtures/demo/make.mjs');
const { main } = await import('../bin/cutroom.mjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const LONG = 240000;
let tmp;

/** The demo config with its output (and, when given, its pieces and style) in the temp folder. */
function config(over = {}) {
  const cfg = readConfig(path.join(DEMO, 'cutroom.config.json'));
  cfg.paths.output = path.join(tmp, 'out');
  Object.assign(cfg.paths, over);
  return cfg;
}

/** A scratch piece folder holding one edit list. */
function piece(id, edit) {
  const dir = path.join(tmp, 'pieces', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'edit.json'), JSON.stringify({ piece: id, stage: 'cut', fps: 30, shape: '540x960', ...edit }));
  return dir;
}
const clip = (name) => path.join(DEMO, 'clips', `${name}.mp4`);

/** The rgb of one pixel of a frame. */
const pixel = (file, n, x, y) => [...run('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='eq(n,${n})',crop=2:2:${x}:${y}`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).subarray(0, 3)];

beforeAll(() => {
  makeDemo();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-assemble-'));
});
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

describe('assemble on the demo project', () => {
  let report;

  it('the ten clip draft: every cut on its planned frame, no repeated frame, the length is the sum, the stamp on 10 of 10', async () => {
    spawned.length = 0;
    report = await assemble({ cfg: config(), piece: 'conform10', draft: true });
    const ran = [...spawned];
    const c = report.check;
    console.log(`conform10: cuts ${c.cuts.map((x) => `${x.planned}:${x.measured}`).join(' ')}; repeats ${c.repeats.count}/${c.repeats.pairs}; exact ${c.exact.frames}/${c.exact.checked}; length ${c.length.frames}/${c.length.sum_of_clips}; stamp ${c.stamp.carried}/${c.stamp.sampled}; render ${report.seconds.render} s, load ${report.load.join(' ')}`);
    expect(c.cuts).toHaveLength(9);
    expect(c.cuts_measured).toBe(9);
    expect(c.cuts.map((x) => x.off)).toEqual(Array(9).fill(0));
    expect(c.repeats.count).toBe(0);
    expect(c.repeats.pairs).toBeGreaterThan(80);
    expect(c.exact.frames).toBe(c.exact.checked);
    expect([c.length.frames, c.length.probed, c.length.sum_of_clips]).toEqual([321, 321, 321]);
    expect([c.stamp.sampled, c.stamp.carried]).toEqual([10, 10]);
    // master and proxy shapes; the strip is readable
    expect([probe(report.files.master).width, probe(report.files.master).height, probe(report.files.master).fps]).toEqual([1080, 1920, 30]);
    expect([probe(report.files.proxy).width, probe(report.files.proxy).height]).toEqual([540, 960]);
    const s = pngSize(fs.readFileSync(report.files.strip));
    expect(s.w).toBeLessThanOrEqual(1600);
    // only ffmpeg and ffprobe ran, and the report counts every process
    expect(ran.length).toBeGreaterThan(0);
    expect([...new Set(ran.map((b) => path.basename(b)))].sort()).toEqual(['ffmpeg', 'ffprobe']);
    expect(report.processes.ffmpeg + report.processes.ffprobe).toBe(ran.length);
  }, LONG);

  it('the measure is not blind: a plan one frame off and a doubled frame are caught', async () => {
    const { plan, mezzanines: { files: mezz } } = report;
    const stamp = (await import('../src/assemble.mjs')).draftStamp(1080);
    expect(report.stamp_box).toEqual({ x: stamp.x, y: stamp.y, w: stamp.w, h: stamp.h });
    // the plan, with clip 3 said to be one frame longer: the smash into clip 4 is then measured one frame early
    const shifted = JSON.parse(JSON.stringify(plan));
    shifted.clips[3].L += 1;
    for (const k of shifted.clips.slice(4)) k.T += 1;
    const off = measureMaster(report.files.master, shifted, { mezz, stamp });
    expect(off.cuts.find((x) => x.to === 4)).toMatchObject({ planned: 125, measured: 124, off: -1 });
    // a master with frame 230 (in the moving crowd clip) shown twice, and so every later frame one late
    const bad = path.join(tmp, 'doubled.mp4');
    run('ffmpeg', ['-v', 'error', '-y', '-i', report.files.master, '-filter_complex', '[0:v]split[a][b];[a]trim=end_frame=231,setpts=PTS-STARTPTS[x];[b]trim=start_frame=230,setpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=1[v]', '-map', '[v]', '-c:v', 'libx264', '-crf', '12', '-fps_mode', 'passthrough', bad]);
    const d = measureMaster(bad, plan, { mezz, stamp });
    expect(d.repeats.frames).toContain(231);
    expect(d.length.off).toBe(1);
    expect(d.cuts.find((x) => x.planned === 251).off).toBe(1);
    expect(d.cuts.find((x) => x.planned === 214).off).toBe(0);
  }, LONG);

  it('a cut without --draft reuses the mezzanines and carries no stamp', async () => {
    const r = await assemble({ cfg: config(), piece: 'conform10', draft: false });
    expect(r.mezzanines).toMatchObject({ count: 10, made: 0, reused: 10 });
    expect(r.check.stamp).toBeUndefined();
    expect(r.files.master).toMatch(/conform10_1080x1920\.mp4$/);
    const { draftStamp } = await import('../src/assemble.mjs');
    expect(measureStamp(r.files.master, draftStamp(1080), r.length)).toMatchObject({ sampled: 10, carried: 0 });
    expect(r.check.cuts.every((x) => x.off === 0)).toBe(true);
  }, LONG);

  it('a 20 s 1080x1920 render takes under 60 s with the overlay track laid on its frames', async () => {
    const t0 = Date.now();
    const r = await assemble({ cfg: config({ output: path.join(tmp, 'out20') }), piece: 'conform20', draft: true });
    const wall = (Date.now() - t0) / 1000;
    console.log(`conform20: render ${r.seconds.render} s, total ${wall} s, load ${os.loadavg().map((x) => x.toFixed(2)).join(' ')} on ${os.cpus().length} cpus; ${r.length} frames`);
    expect(r.length).toBe(600);
    expect(r.length_s).toBe(20);
    expect(wall).toBeLessThan(60);
    expect(r.check.cuts.every((x) => x.off === 0)).toBe(true);
    // the title card (alpha) is on frames 20 to 109 only; its dark stripe sits on the frame centre
    const dark = (px) => Math.max(...px) < 60;
    expect([19, 20, 109, 110].map((n) => dark(pixel(r.files.master, n, 540, 960)))).toEqual([false, true, true, false]);
  }, LONG);

  it('a plate by shot id comes from the piece manifest; slow playback only where the style pack allows it', async () => {
    // demo01 cuts plates s01 and s02 by shot id: refused before capture, assembled after
    const cfg = config();
    await expect(assemble({ cfg, piece: 'demo01' })).rejects.toThrow(/s01 is a shot id, and there is no plates manifest/);
    const { openAdapter } = await import('../src/config.mjs');
    const { capture } = await import('../src/adapter.mjs');
    const plan = JSON.parse(fs.readFileSync(path.join(DEMO, 'pieces', 'demo01', 'plan.json'), 'utf8'));
    const plates = await capture(await openAdapter(cfg), plan, { level: 'final', shape: '1080x1920' });
    const mf = path.join(cfg.paths.output, 'plates', 'demo01_final_1080x1920.json');
    fs.mkdirSync(path.dirname(mf), { recursive: true });
    fs.writeFileSync(mf, JSON.stringify({ kind: 'plates', plates: plates.map((p) => ({ ...p, file: path.relative(path.dirname(mf), p.file) })) }));
    const r = await assemble({ cfg, piece: 'demo01' });
    expect([r.length, r.check.cuts[0].planned, r.check.cuts[0].off, r.check.repeats.count]).toEqual([138, 78, 0, 0]);

    const slow = { clips: [{ source: clip('roof_dusk'), in: 0, out: 20, cut: 'cut', rate: 0.5 }, { source: clip('street_day'), in: 0, out: 20, cut: 'cut' }] };
    piece('slow1', slow);
    const demoStyle = config({ pieces: path.join(tmp, 'pieces') });
    const err = await assemble({ cfg: demoStyle, piece: 'slow1' }).catch((e) => e);
    expect(err).toBeInstanceOf(Refusal);
    expect(err.lines).toEqual([expect.stringMatching(/^edit: clips\[0\]\.rate plays at 0\.5x .*the style pack does not allow slow playback/)]);
    const style = path.join(tmp, 'style');
    fs.mkdirSync(style, { recursive: true });
    fs.writeFileSync(path.join(style, 'style.json'), JSON.stringify({ slow_playback: true }));
    const ok = await assemble({ cfg: config({ pieces: path.join(tmp, 'pieces'), style }), piece: 'slow1' });
    expect([ok.length, ok.clips[0].speed, ok.slow_playback_allowed]).toEqual([60, 0.5, true]);
  }, LONG);

  it('the command: a wrong flag prints the usage and exits 2; a refusal names its field and exits 1', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      expect(await main(['assemble', 'conform10', '--drft'])).toBe(2);
      expect(err.mock.calls.flat().join('\n')).toMatch(/cutroom assemble <piece> \[--draft\]/);
      expect(await main(['assemble', 'conform10', '--draft=1'])).toBe(2);
      expect(await main(['assemble'])).toBe(2);
      err.mockClear();
      const bad = path.join(tmp, 'pieces', 'bad1');
      piece('bad1', { clips: [{ source: clip('roof_dusk'), in: 0, out: 20, cut: 'cut' }, { source: clip('street_day'), in: 0, out: 20, cut: 'dissolve' }] });
      const cfgFile = path.join(tmp, 'cutroom.config.json');
      fs.writeFileSync(cfgFile, JSON.stringify({ adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips') }, style: path.join(DEMO, 'style'), pieces: path.dirname(bad), output: './out' }));
      expect(await main(['assemble', 'bad1', '--config', cfgFile])).toBe(1);
      expect(err.mock.calls.flat().join('\n')).toMatch(/edit: clips\[1\]\.cut_frames a dissolve needs its length/);
    } finally {
      err.mockRestore();
      log.mockRestore();
    }
  });
});

describe('the measures read the picture under a full frame title (P2X-014)', () => {
  // red then blue at 180x320 (analysis 36x64): one hard cut at frame 30. The master carries an opaque card over the
  // whole frame from frame 20 to 40, as a 1080x1920 title card field does; the clean pass is the picture under it.
  const W = 180, H = 320;
  const plan = (cut) => ({ W, H, fps: 30, length: 60, clips: [{ T: 0, n: 0, L: 30, cut: 'cut' }, { T: 30, n: 0, L: 30, cut }] });
  const make = (dir, name, vf, n) => { const f = path.join(dir, name); run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-f', 'lavfi', '-i', vf, '-frames:v', String(n), '-c:v', 'libx264rgb', '-qp', '0', f]); return f; };
  const both = `color=c=red:s=${W}x${H}:r=30:d=1[a];color=c=blue:s=${W}x${H}:r=30:d=1[b];[a][b]concat=n=2:v=1:a=0`;
  const card = { x: 0, y: 0, w: W, h: H };

  it('goes blind on the master under the card (no NaN), and measures the cut and the seam on the clean pass', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-clean-'));
    const red = make(dir, 'red.mkv', `color=c=red:s=${W}x${H}:r=30:d=1`, 30);
    const blue = make(dir, 'blue.mkv', `color=c=blue:s=${W}x${H}:r=30:d=1`, 30);
    const clean = make(dir, 'clean.mkv', both, 60);
    const master = make(dir, 'master.mkv', `${both},drawbox=x=0:y=0:w=${W}:h=${H}:c=white:t=fill:enable='between(n,20,40)'`, 60);
    expect(probe(clean).frames).toBe(60);
    const blind = measureMaster(master, plan('cut'), { mezz: [red, blue], overlays: [card] });
    expect(blind.analysed_share).toBe(0);
    expect(blind.cuts_measured).toBe(0);
    const blindSeam = measureMaster(master, plan('seam'), { mezz: [red, blue], overlays: [card] });
    expect(blindSeam.seams[0]).toMatchObject({ at: 30, step: null, meets: false, blind: true });
    const seen = measureMaster(master, plan('cut'), { mezz: [red, blue], overlays: [card], clean });
    console.log(`clean pass: ${seen.cuts_on_frame} of ${seen.cuts_measured} cuts on frame (blind master: ${blind.cuts_on_frame} of ${blind.cuts_measured}), analysed share ${seen.analysed_share}`);
    expect(seen).toMatchObject({ picture: 'clean', analysed_share: 1, cuts_measured: 1, cuts_on_frame: 1 });
    const seam = measureMaster(master, plan('seam'), { mezz: [red, blue], overlays: [card], clean }).seams[0];
    expect(Number.isFinite(seam.step)).toBe(true);
    expect(seam).toMatchObject({ at: 30, meets: false });
    expect(seam.step).toBeGreaterThan(0.1);
  }, LONG);
});
