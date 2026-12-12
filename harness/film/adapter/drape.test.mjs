// P2X-014: the satellite drape (drape.mjs): the strength curve, the camera the rig plays, the ground warp that makes
// the first game frame the satellite still's last, and the pass over a small plate file. Synthetic files in a temp
// folder only.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { drapeErrors, drapeStrength, normaliseKeys, sampleCamera, frameCamera, groundRay, drapeFrame, applyDrape } from './drape.mjs';
import { pathPos } from './clearance.mjs';
import { FFMPEG } from './ff.mjs';

// the sat_to_street drape and its first game key (dp_requests.md item 1)
const BOX = [1165.845, 1477.355, -4519.698, -3965.902];
const G = 216.5; // any ground height: the camera keys stand over it
const K0 = { pos: [1321.6, G + 691.609, -4242.8], look: [1321.6, G, -4242.81], fov: 40, roll: 0 };
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-drape-'));

function png(dir, name, w, h, colour) {
  const f = path.join(dir, name);
  spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${colour}:s=${w}x${h}`, '-frames:v', '1', f]);
  return f;
}

describe('the drape block and its strength', () => {
  it('refuses a drape with a missing file, a reversed box or fade, and passes a good one', () => {
    const dir = tmpDir();
    const img = png(dir, 'plate.png', 8, 8, 'red');
    const good = { image: img, plate: img, box_world: BOX, fade_h: [250, 690], ease: 'smoothstep' };
    expect(drapeErrors(good, 'fall')).toEqual([]);
    const bad = drapeErrors({ image: path.join(dir, 'none.png'), plate: img, box_world: [BOX[1], BOX[0], BOX[2], BOX[3]], fade_h: [690, 250] }, 'fall');
    expect(bad).toHaveLength(3);
    expect(bad[0]).toMatch(/^shot fall: capture\.drape\.image no file at /);
    expect(bad[1]).toMatch(/box_world needs x0 < x1 and z0 < z1/);
    expect(bad[2]).toMatch(/fade_h needs low < high/);
    expect(drapeErrors({ ...good, box_world: [1, 2, 3] }, 'fall')[0]).toMatch(/box_world must be four numbers/);
    expect(drapeErrors('x', 'fall')).toEqual(['shot fall: capture.drape must be an object']);
  });

  it('is 1 at the handover key and thins by smoothstep(250, 690, h): 0.92 at 612 m, 0.40 at 440 m, 0 under 250 m', () => {
    const s = (h) => Math.round(drapeStrength(h, [250, 690]) * 100) / 100;
    expect(s(691.6)).toBe(1);
    expect(s(612)).toBe(0.92);
    expect(s(440)).toBe(0.4);
    expect(s(230)).toBe(0);
    expect(drapeStrength(470, [250, 690], 'linear')).toBeCloseTo(0.5, 6);
  });
});

describe('the camera and the ground warp', () => {
  it('samples pos on the same spline as the rig (clearance pathPos) and clamps the fov between its keys', () => {
    const raw = [{ t: 0, pos: [0, 700, 0], look: [0, 0, -0.01], fov: 40 }, { t: 0.8, pos: [1, 600, 3], look: [1, 0, 3], fov: 40 }, { t: 1.5, pos: [2, 400, 10], look: [3, 0, -20], fov: 42 }, { t: 2.2, pos: [3, 200, 30], fov: 46 }];
    const keys = normaliseKeys(raw);
    expect(keys[3].look).toEqual([3, 0, -20]); // carried from the nearest key that has one
    for (const t of [0, 0.3, 1.1, 1.9, 2.2]) sampleCamera(keys, t).pos.forEach((v, i) => expect(v).toBeCloseTo(pathPos(raw, t)[i], 9));
    const fov = sampleCamera(keys, 1.2).fov;
    expect(fov).toBeGreaterThanOrEqual(40);
    expect(fov).toBeLessThanOrEqual(42);
    // a captured shot's frame f plays at u = f / frames; a blurred plate's sample sits in its open sub-frames
    expect(frameCamera(keys, 0, 66, 0).pos).toEqual([0, 700, 0]);
    expect(frameCamera(keys, 33, 66, 0).pos[1]).toBeCloseTo(pathPos(raw, 1.1)[1], 9);
  });

  it('shows the plate at native size from the handover key: the 1080x1920 frame is the zoom 1.1 cover crop of the 1188x2112 plate', () => {
    const W = 1080, H = 1920;
    const plate = (g) => [((g[0] - BOX[0]) / (BOX[1] - BOX[0])) * 1188, ((g[1] - BOX[2]) / (BOX[3] - BOX[2])) * 2112];
    // the frame's corners land on the crop's corners, (54, 96) to (1134, 2016), within a third of a plate pixel
    const tl = plate(groundRay(K0, W, H, -0.5, -0.5, G));
    const br = plate(groundRay(K0, W, H, W - 0.5, H - 0.5, G));
    const c = plate(groundRay(K0, W, H, W / 2 - 0.5, H / 2 - 0.5, G));
    console.log(`drape at k0: frame corners on plate px ${tl.map((v) => v.toFixed(2)).join(', ')} and ${br.map((v) => v.toFixed(2)).join(', ')}, centre ${c.map((v) => v.toFixed(2)).join(', ')}`);
    [[tl, [54, 96]], [br, [1134, 2016]], [c, [594, 1056]]].forEach(([got, want]) => got.forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(0.34)));
    // north up and east right: the top of the frame is north (-z), the right is east (+x)
    expect(groundRay(K0, W, H, 540, 0, G)[1]).toBeLessThan(K0.pos[2]);
    expect(groundRay(K0, W, H, W - 1, 960, G)[0]).toBeGreaterThan(K0.pos[0]);
    // a ray at or over the horizon meets no ground
    expect(groundRay({ pos: [0, 10, 0], look: [0, 10, -10], fov: 40 }, W, H, 540, 0, 0)).toBe(null);
  });

  it('lays the plate at full strength, mixes it at half, and leaves pixels off the plate to the game', () => {
    const W = 36, H = 64;
    // a two colour plate: west half red, east half blue
    const iw = 12, ih = 20;
    const data = Buffer.alloc(iw * ih * 3);
    for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) data.set(x < iw / 2 ? [200, 0, 0] : [0, 0, 200], (y * iw + x) * 3);
    const img = { w: iw, h: ih, data };
    const grey = () => Buffer.alloc(W * H * 3, 100);
    const full = grey();
    expect(drapeFrame(full, W, H, K0, img, { box_world: BOX }, G, 1)).toBe(W * H);
    expect([...full.subarray(0, 3)]).toEqual([200, 0, 0]); // the north west corner: red
    expect([...full.subarray((W * H - 1) * 3)]).toEqual([0, 0, 200]); // the south east corner: blue
    const half = grey();
    drapeFrame(half, W, H, K0, img, { box_world: BOX }, G, 0.5);
    expect([...half.subarray(0, 3)]).toEqual([150, 50, 50]);
    // from twice the height the frame sees past the plate: the edge rows keep the game
    const high = grey();
    const laid = drapeFrame(high, W, H, { ...K0, pos: [K0.pos[0], G + 1400, K0.pos[2]] }, img, { box_world: BOX }, G, 1);
    expect(laid).toBeLessThan(W * H);
    expect([...high.subarray(0, 3)]).toEqual([100, 100, 100]);
    expect(drapeFrame(grey(), W, H, K0, img, { box_world: BOX }, G, 0)).toBe(0);
  });
});

describe('the drape on a plate file', () => {
  it('drapes the frames over fade_h low and leaves the frames under it as rendered', async () => {
    const dir = tmpDir();
    const W = 36, H = 64;
    const clip = path.join(dir, 'fall.mp4');
    spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=gray:s=${W}x${H}:r=30`, '-frames:v', '20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip]);
    const plate = png(dir, 'plate.png', 120, 212, 'red');
    // 20 frames, 2 head handle frames: the camera falls from 700 m to 100 m over the ground
    const shot = { id: 'fall', duration_s: 20 / 30, drape: { image: plate, plate, box_world: BOX, fade_h: [250, 690] } };
    const keys = [{ t: 0, pos: [1321.6, G + 700, -4242.8], look: [1321.6, G, -4242.81], fov: 40 }, { t: 20 / 30, pos: [1321.6, G + 100, -4242.8], look: [1321.6, G, -4242.81], fov: 40 }];
    const r = await applyDrape(clip, shot, { keys, groundY: G, size: [W, H], fps: 30, head: 2 });
    expect(r.frames).toBe(20);
    expect(r.strengths[0]).toBe(1);
    expect(r.first).toBe(r.strengths[2]);
    expect(r.zero_at).toBeGreaterThan(2);
    expect(r.draped).toBe(r.strengths.filter((s) => s > 0).length);
    const out = spawnSync(FFMPEG, ['-v', 'error', '-i', clip, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 64 * 1024 * 1024 }).stdout;
    const mean = (f) => { const o = f * W * H * 3; let R = 0, Gn = 0; for (let i = 0; i < W * H; i++) { R += out[o + i * 3]; Gn += out[o + i * 3 + 1]; } return [R / (W * H), Gn / (W * H)]; };
    expect(out.length).toBe(20 * W * H * 3);
    const [r0, g0] = mean(0), [r19, g19] = mean(19);
    expect(r0 - g0).toBeGreaterThan(150); // red: the plate
    expect(Math.abs(r19 - g19)).toBeLessThan(6); // grey: the game
  });
});
