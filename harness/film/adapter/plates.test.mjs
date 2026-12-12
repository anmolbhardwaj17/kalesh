// P2-488: harness/film/adapter/plates.mjs renders a 2 s plate from a fixture shot (harness/fixtures/reel/plate_storyboard.json:
// a still test card with a slow push, so it needs no baked tiles) through Movie Maker on the old 60 fps path (blur
// false, kept for tests), small, into a scratch folder, and writes plates.json with exactly 120 frames; then the scout
// stills of its two keys. P2-490: the same shot as a motion blur plate (240 fps blended to 30) has 60 frames and a
// sound stem as long as the plate. Needs the engine; HARNESS_SKIP_RENDER_TESTS=1 skips it.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findGodot } from '../../bin/godot.mjs';
import { frameCount, grabFrame, probeAudio, videoSeconds } from './ff.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const haveGodot = !!findGodot().path && process.env.HARNESS_SKIP_RENDER_TESTS !== '1';

describe.skipIf(!haveGodot)('plate render (needs the Godot engine)', () => {
  it('renders a 2 s plate from a fixture shot with exactly 120 frames', async () => {
    const { renderPlates } = await import('./plates.mjs');
    const sb = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'fixtures', 'reel', 'plate_storyboard.json'), 'utf8'));
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-plate-'));
    try {
      const r = await renderPlates({ sb, work, size: [270, 480], blur: false });
      expect(r.plates.size).toEqual([270, 480]);
      expect(r.plates.shots).toEqual([{ id: 'card', frames: 120, clip: path.relative(ROOT, path.join(work, 'card.mp4')), audio: null, mattes: [] }]);
      const clip = path.join(work, 'card.mp4');
      expect(frameCount(clip)).toBe(120);
      expect(JSON.parse(fs.readFileSync(path.join(work, 'plates.json'), 'utf8')).shots[0].frames).toBe(120);
      expect(fs.readdirSync(work).filter((f) => f.endsWith('.avi'))).toEqual([]);
      // the test card is in the plate: the middle of the frame is the card's dark door, the top the blue sky
      const px = grabFrame(clip, 1, 27, 48);
      const at = (x, y) => [...px.subarray((y * 27 + x) * 3, (y * 27 + x) * 3 + 3)];
      expect(at(13, 2)[2]).toBeGreaterThan(at(13, 2)[0]);
      expect(Math.max(...at(13, 27))).toBeLessThan(130);
      // scout: a still at each of the two camera keys and a labelled sheet
      const { scoutStills } = await import('./plates.mjs');
      const sc = await scoutStills({ sb, plates: r.plates, outDir: path.join(work, 'scout') });
      expect(sc.stills.map((x) => [x.label, x.frame])).toEqual([['k0', 0], ['k1', 119]]);
      for (const x of sc.stills) expect(fs.statSync(x.file).size).toBeGreaterThan(1000);
      expect(fs.existsSync(sc.sheet)).toBe(true);
      const ov = path.join(ROOT, 'game', 'override.cfg'); // our render size file is gone after the render
      expect(fs.existsSync(ov) && fs.readFileSync(ov, 'utf8').includes('harness/film/adapter/plates.mjs')).toBe(false);
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
  }, 300000);

  it('renders the same shot as a 30 fps motion blur plate with its sound stem (P2-490)', async () => {
    const { renderPlates } = await import('./plates.mjs');
    const sb = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'fixtures', 'reel', 'plate_storyboard.json'), 'utf8'));
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-plate-blur-'));
    try {
      const r = await renderPlates({ sb, work, size: [270, 480] });
      expect(r.plates.fps).toBe(30);
      expect(r.plates.shutter).toMatchObject({ renderFps: 240, outFps: 30, sub: 8, open: 4 });
      expect(r.renders[0].renderFrames).toBe(480);
      const clip = path.join(work, 'card.mp4');
      const v = videoSeconds(clip);
      expect([v.frames, v.fps]).toEqual([60, 30]);
      const a = probeAudio(path.join(work, 'card_plate_audio.wav'));
      expect(r.plates.shots[0].audio).toBe(path.relative(ROOT, path.join(work, 'card_plate_audio.wav')));
      expect(Math.abs(a.seconds - v.seconds)).toBeLessThanOrEqual(1 / 30);
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
  }, 300000);
});
