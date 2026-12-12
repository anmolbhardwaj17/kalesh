// P2X-010: the satellite plate (satplate.mjs). The tile service is mocked: no network, no out/ folders, no harness state
// (every file goes to a scratch folder under the system temp dir).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import {
  parseRect, parseFrame, mercPx, nativeMpp, plateFrame, tilesFor, isBlankTile, cameraKey, resample, geoOfKm, makePlate,
  planOf, parseMarks, markOffsets, parseArgs, main, Refusal, TILE, USER_AGENT, SOURCE,
} from './satplate.mjs';
import { CORRIDOR_KM } from './shots.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'satplate-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
const LAT = 28.6555;

describe('the arguments and refusals', () => {
  it('reads a rectangle and a frame, and refuses bad ones', () => {
    expect(parseRect('0.660,0.740,4.620,4.800')).toEqual([0.66, 0.74, 4.62, 4.8]);
    expect(() => parseRect('0.66,0.74,4.62')).toThrow(Refusal);
    expect(() => parseRect('0.74,0.66,4.62,4.8')).toThrow(/x0 < x1/);
    expect(parseFrame('1920x1080')).toEqual([1920, 1080]);
    expect(() => parseFrame('720x1280')).toThrow(/at least 1080 px wide/);
    expect(() => parseFrame('big')).toThrow(/not WxH/);
  });
  it('refuses a wrong flag or command with code 2 and prints the usage', async () => {
    expect(() => parseArgs(['--nope'])).toThrow(/unknown flag --nope/);
    expect(() => parseArgs(['fly'])).toThrow(/unknown command fly/);
    expect(parseArgs(['--rect', '1,2,3,4', '--offline'])).toEqual({ cmd: 'make', o: { rect: '1,2,3,4', offline: true } });
    const errs = [];
    expect(await main(['--zooom', '19'], { log: () => {}, err: (s) => errs.push(s) })).toBe(2);
    expect(errs.join('\n')).toMatch(/node harness\/film\/adapter\/satplate\.mjs/);
    const logs = [];
    expect(await main(['--help'], { log: (s) => logs.push(s) })).toBe(0);
    expect(logs[0]).toMatch(/overlay --plate/);
  });
});

describe('the projection math', () => {
  it('puts a point in the tile the service names for it', () => {
    // the probed tile of the Red Fort crossing at zoom 19 (the slippy-map formula: x 374627, y 218554)
    const p = mercPx(LAT, 77.2366, 19);
    const r = (LAT * Math.PI) / 180;
    const slippy = [Math.floor(((77.2366 + 180) / 360) * 2 ** 19), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** 19)];
    expect(slippy).toEqual([374627, 218554]);
    expect([Math.floor(p.gx / TILE), Math.floor(p.gy / TILE)]).toEqual(slippy);
  });
  it('gives the native metres per pixel and the north-south share on the ellipsoid', () => {
    const n = nativeMpp(LAT, 19);
    expect(n.mpp).toBeCloseTo(0.2622, 4);
    expect(n.ns_ratio).toBeGreaterThan(0.994);
    expect(n.ns_ratio).toBeLessThan(0.996);
    expect(nativeMpp(LAT, 18).mpp).toBeCloseTo(2 * n.mpp, 9);
  });
});

describe('the plate frame', () => {
  const mpp = nativeMpp(LAT, 19).mpp;
  it('grows the corridor plus 60 m to the vertical frame at native size, covering it', () => {
    const p = plateFrame(CORRIDOR_KM, { margin: 60, frame: [1080, 1920], mpp });
    expect([p.width, p.height]).toEqual([1080, 1920]);
    expect(p.box_km[0]).toBeLessThanOrEqual(0.6);
    expect(p.box_km[1]).toBeGreaterThanOrEqual(0.8);
    expect(p.box_km[2]).toBeLessThanOrEqual(4.56);
    expect(p.box_km[3]).toBeGreaterThanOrEqual(4.86);
    expect(p.center_km[0]).toBeCloseTo(0.7, 9);
    expect(p.center_km[1]).toBeCloseTo(4.71, 9);
  });
  it('grows past the frame when the rectangle needs more pixels, keeping the shape, and adds the push', () => {
    const p = plateFrame([0, 0.5, 0, 0.2], { margin: 0, frame: [1080, 1920], mpp });
    expect(p.width * mpp).toBeGreaterThanOrEqual(500);
    expect(p.height / p.width).toBeCloseTo(1920 / 1080, 2);
    const q = plateFrame(CORRIDOR_KM, { margin: 60, frame: [1080, 1920], mpp, push: 0.1 });
    expect(q.width).toBe(1188);
  });
  it('refuses a plate too big, a negative margin and a wild push', () => {
    expect(() => plateFrame([0, 5, 0, 5], { mpp })).toThrow(/smaller rectangle/);
    expect(() => plateFrame(CORRIDOR_KM, { mpp, margin: -1 })).toThrow(/margin/);
    expect(() => plateFrame(CORRIDOR_KM, { mpp, push: 2 })).toThrow(/push/);
  });
  it('lists the tiles under the box with a pixel of pad', () => {
    const p = plateFrame(CORRIDOR_KM, { margin: 60, frame: [1080, 1920], mpp });
    const t = tilesFor(p.box_km, 19);
    expect(t.count).toBe((t.x1 - t.x0 + 1) * (t.y1 - t.y0 + 1));
    expect(t.x1 - t.x0 + 1).toBeGreaterThanOrEqual(5);
    expect(t.y1 - t.y0 + 1).toBeGreaterThanOrEqual(8);
  });
});

describe('the camera key', () => {
  it('stands over the middle at the height where the vertical fov shows the plate edge to edge', () => {
    const mpp = nativeMpp(LAT, 19).mpp;
    const p = plateFrame(CORRIDOR_KM, { margin: 60, frame: [1080, 1920], mpp });
    const k = cameraKey(p, { fov: 40, offset: [621.6, 467.2] });
    expect(k.pos[0]).toBeCloseTo(700 + 621.6, 2);
    expect(k.pos[2]).toBeCloseTo(-4710 + 467.2, 2);
    expect(2 * k.height_m * Math.tan((20 * Math.PI) / 180)).toBeCloseTo(1920 * mpp, 1);
    expect(k.look[2]).toBeLessThan(k.pos[2]); // a hair north: the top of the frame is north
    expect(k.ground_rel).toBe(true);
    expect(() => cameraKey(p, { fov: 170 })).toThrow(/fov/);
  });
});

describe('the blank tile', () => {
  it('knows the grey no-data tile from imagery', () => {
    const grey = [0, 1, 2].map(() => ({ mean: 204.7, stdev: 5.4 }));
    expect(isBlankTile(2521, grey)).toBe(true);
    expect(isBlankTile(16084, grey)).toBe(false);
    expect(isBlankTile(2521, [{ mean: 90, stdev: 4 }, { mean: 120, stdev: 4 }, { mean: 70, stdev: 4 }])).toBe(false);
    expect(isBlankTile(2521, [0, 1, 2].map(() => ({ mean: 120, stdev: 30 })))).toBe(false);
  });
});

describe('the resample', () => {
  it('samples each plate pixel at its own lat and lon (a marked source pixel lands where the projection says)', () => {
    const z = 19;
    const mpp = nativeMpp(LAT, z).mpp;
    const plate = plateFrame([0.69, 0.71, 4.70, 4.72], { margin: 0, frame: [1080, 1080], mpp });
    const t = tilesFor(plate.box_km, z);
    const width = (t.x1 - t.x0 + 1) * TILE;
    const height = (t.y1 - t.y0 + 1) * TILE;
    const data = Buffer.alloc(width * height * 3);
    // mark the source pixels under one game point
    const g = geoOfKm(0.70, 4.71);
    const m = mercPx(g.lat, g.lon, z);
    const mx = Math.floor(m.gx) - t.x0 * TILE;
    const my = Math.floor(m.gy) - t.y0 * TILE;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) data.fill(255, ((my + dy) * width + mx + dx) * 3, ((my + dy) * width + mx + dx) * 3 + 3);
    const r = resample({ data, width, height, gx0: t.x0 * TILE, gy0: t.y0 * TILE }, plate, z);
    expect(r.outside).toBe(0);
    let best = [0, 0, -1];
    for (let j = 0; j < plate.height; j++) for (let i = 0; i < plate.width; i++) if (r.data[(j * plate.width + i) * 3] > best[2]) best = [i, j, r.data[(j * plate.width + i) * 3]];
    const expectI = ((0.70 - plate.box_km[0]) * 1000) / mpp;
    const expectJ = ((plate.box_km[3] - 4.71) * 1000) / mpp;
    expect(Math.abs(best[0] - expectI)).toBeLessThan(2);
    expect(Math.abs(best[1] - expectJ)).toBeLessThan(2);
  });
});

/** A mock tile service: imagery jpgs (noise) at zooms in `good`, the grey no-data tile elsewhere; records requests. */
async function mockService(good) {
  const img = await sharp({ create: { width: TILE, height: TILE, channels: 3, noise: { type: 'gaussian', mean: 110, sigma: 40 } } }).jpeg({ quality: 90 }).toBuffer();
  const blank = await sharp({ create: { width: TILE, height: TILE, channels: 3, background: { r: 205, g: 205, b: 205 } } }).jpeg({ quality: 30 }).toBuffer();
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, ua: init?.headers?.['user-agent'] });
    const z = Number(/tile\/(\d+)\//.exec(url)[1]);
    const buf = good.includes(z) ? img : blank;
    return { ok: true, status: 200, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) };
  };
  return { fetchFn, calls };
}

describe('making a plate with a mocked service', () => {
  const rect = [0.69, 0.71, 4.70, 4.72];
  it('falls back from zoom 19 to 18 when 19 has no data, and the sidecar names source, zoom and fetch date', async () => {
    const svc = await mockService([18]);
    const out = path.join(tmp, 'a');
    const rec = await makePlate({ rect, margin: 0, frame: [1080, 1080], out, cacheDir: path.join(tmp, 'cache_a'), fetchFn: svc.fetchFn, offset: [621.6, 467.2] });
    expect(rec.zoom).toBe(18);
    expect(rec.source).toBe(SOURCE.name);
    expect(rec.credit).toMatch(/Esri/);
    expect(rec.fetched).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(rec.tried[0]).toMatch(/zoom 19: .*no data/);
    expect(rec.width).toBe(1080);
    expect(rec.shown_width_ok).toBe(true);
    const side = JSON.parse(fs.readFileSync(path.join(out, 'plate.json'), 'utf8'));
    expect(side).toMatchObject({ source: 'Esri World Imagery', zoom: 18, fetched: rec.fetched });
    const meta = await sharp(path.join(out, 'plate.png')).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1080]);
    // the service hears a generic client and nothing about the project or its owner
    expect(svc.calls.length).toBeGreaterThan(0);
    for (const c of svc.calls) {
      expect(c.ua).toBe(USER_AGENT);
      expect(`${c.url} ${c.ua}`).not.toMatch(/kalesh|anmol|dilli|delhi|claude/i);
    }
  });
  it('reads the cache on a second run (no request) and works offline from it', async () => {
    const svc = await mockService([19]);
    const cacheDir = path.join(tmp, 'cache_b');
    await makePlate({ rect, margin: 0, frame: [1080, 1080], out: path.join(tmp, 'b1'), cacheDir, fetchFn: svc.fetchFn, offset: [0, 0] });
    const n = svc.calls.length;
    const rec = await makePlate({ rect, margin: 0, frame: [1080, 1080], out: path.join(tmp, 'b2'), cacheDir, fetchFn: svc.fetchFn, offline: true, offset: [0, 0] });
    expect(svc.calls.length).toBe(n);
    expect(rec.zoom).toBe(19);
    expect(rec.fetched_now).toBe(0);
  });
  it('refuses when no zoom from 19 to 18 has every tile, and refuses a min zoom under 18', async () => {
    const svc = await mockService([17]);
    await expect(makePlate({ rect, margin: 0, frame: [1080, 1080], out: path.join(tmp, 'c'), cacheDir: path.join(tmp, 'cache_c'), fetchFn: svc.fetchFn, offset: [0, 0] })).rejects.toThrow(/no zoom from 19 down to 18/);
    await expect(makePlate({ rect, minZoom: 17, out: path.join(tmp, 'c'), cacheDir: path.join(tmp, 'cache_c'), fetchFn: svc.fetchFn })).rejects.toThrow(/blurry/);
    await expect(makePlate({ rect, out: path.join(tmp, 'd'), cacheDir: path.join(tmp, 'cache_d'), offline: true, offset: [0, 0] })).rejects.toThrow(/not cached/);
  });
});

describe('the plan and the overlay numbers', () => {
  it('writes a one-shot top-view plan at the camera key', () => {
    const rec = { frame: [1080, 1920], camera: { t: 0, pos: [1, 600, 2], look: [1, 0, 1.99], fov: 40 } };
    const p = planOf(rec, 'corridor');
    expect(p.shapes).toEqual(['1080x1920']);
    expect(p.shots[0]).toMatchObject({ move: { type: 'static' }, lens: { focal_mm: 33 } });
    expect(p.shots[0].capture).toMatchObject({ ground_rel: true, life: 'off', keys: [{ pos: [1, 600, 2], fov: 40 }] });
  });
  it('reads marks and gives offsets in percent of the frame width', () => {
    const marks = parseMarks('A:540,960:540,960; B:100,200:110.8,200');
    expect(marks).toHaveLength(2);
    const o = markOffsets(marks, [1080, 1920], [1080, 1920]);
    expect(o[0].pct).toBe(0);
    expect(o[1].dx_pct).toBeCloseTo(1, 3);
    // a game still at half size compares by share of its own width
    expect(markOffsets(parseMarks('A:540,960:270,480'), [1080, 1920], [540, 960])[0].pct).toBe(0);
    expect(() => parseMarks('A:1,2')).toThrow(/label:px,py:gx,gy/);
    expect(() => parseMarks(' ; ')).toThrow(/no mark/);
  });
});

describe('the overlay command', () => {
  it('passes aligned marks with a sheet, and exits 1 when a mark is over the limit', async () => {
    const svc = await mockService([19]);
    const dir = path.join(tmp, 'ov');
    await makePlate({ rect: [0.69, 0.71, 4.70, 4.72], margin: 0, frame: [1080, 1080], out: dir, cacheDir: path.join(tmp, 'cache_ov'), fetchFn: svc.fetchFn, offset: [0, 0] });
    const shot = path.join(tmp, 'shot.jpg');
    await sharp({ create: { width: 540, height: 540, channels: 3, background: '#887766' } }).jpeg().toFile(shot);
    const logs = [];
    const quiet = { log: (s) => logs.push(s), err: (s) => logs.push(s) };
    expect(await main(['overlay', '--plate', dir, '--shot', shot, '--marks', 'A:100,100:50,50;B:540,540:271,270;C:1000,900:500,450'], quiet)).toBe(0);
    expect(logs.join('\n')).toMatch(/worst 0\.\d+ % \(limit 2 %\): aligned/);
    const sheet = path.join(dir, 'overlay_shot.jpg');
    expect((await sharp(sheet).metadata()).width).toBeGreaterThan(1500);
    expect(await main(['overlay', '--plate', dir, '--shot', shot, '--marks', 'A:100,100:65,50'], quiet)).toBe(1);
    expect(logs.at(-1)).toMatch(/NOT aligned/);
    expect(await main(['overlay', '--plate', dir, '--shot', shot], quiet)).toBe(1);
  });
});
