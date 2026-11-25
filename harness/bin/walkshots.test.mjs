import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { checkArgs, shotList, tally, usage } from './walkshots.mjs';
import { seenCounter, repeatShare, rawOf } from '../../tools/walk/image.mjs';
import { rng } from '../../tools/walk/walk.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'walkshots.mjs');
const ZONES = [{ id: 'RL-01', name: 'India Gate and the hexagon', tiles: ['0_0'] }, { id: 'RL-H1', name: 'Kartavya Path lawns', tiles: ['-1_0'] }];

describe('walkshots: command line', () => {
  it('usage is the header and names every flag', () => {
    for (const f of ['--seed', '--stations', '--step', '--start', '--build', '--run', '--scope', '--life', '--plan', '--check']) expect(usage()).toContain(f);
    expect(checkArgs(['--help'], ZONES).exit).toBe(0);
  });
  it('refuses a wrong flag, a missing or unknown zone, a stray word and bad values with exit 2', () => {
    expect(checkArgs(['RL-01', '--bogus', '1'], ZONES).exit).toBe(2);
    expect(checkArgs([], ZONES).exit).toBe(2);
    const un = checkArgs(['RL-1'], ZONES);
    expect(un.exit).toBe(2);
    expect(un.text).toMatch(/close: RL-01/);
    expect(checkArgs(['RL-01', 'extra'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--stations', '0'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--stations', '2.5'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--step', 'x'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--start', '5'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--build'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--run', '../x'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--plan', '--check'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--scope', 'street'], ZONES).exit).toBe(2);
    expect(checkArgs(['RL-01', '--scope'], ZONES).exit).toBe(2);
  });
  it('P2-429: --scope golden names its run and --life picks the life scenario', () => {
    expect(checkArgs(['RL-01'], ZONES).o).toMatchObject({ scope: 'zone', life: false, run: 'RL-01_current_s1' });
    expect(checkArgs(['RL-01', '--scope', 'golden', '--life'], ZONES).o).toMatchObject({ scope: 'golden', life: true, run: 'RL-01_current_s1_golden' });
  });
  it('takes the defaults and the values', () => {
    const d = checkArgs(['RL-01'], ZONES).o;
    expect(d).toMatchObject({ seed: 1, stations: 12, step: 10, build: null, run: 'RL-01_current_s1', plan: false, start: null });
    const o = checkArgs(['RL-H1', '--seed', '7', '--stations', '3', '--start', '-5.5,20', '--build', '2a7fc67', '--plan'], ZONES).o;
    expect(o).toMatchObject({ seed: 7, stations: 3, start: [-5.5, 20], build: '2a7fc67', run: 'RL-H1_2a7fc67_s7', plan: true });
    expect(o.zone.id).toBe('RL-H1');
  });
  it('a wrong flag on the real command prints the usage and exits 2; --help exits 0', () => {
    const bad = spawnSync(process.execPath, [SCRIPT, 'RL-01', '--frobnicate'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stdout).toContain('usage: node harness/bin/walkshots.mjs');
    const help = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
    expect(help.status).toBe(0);
  });
});

describe('walkshots: shots and tally', () => {
  it('six shots per stop, keyed by stop, distance and light; the tally counts what was written', () => {
    const stops = [{ i: 0 }, { i: 1 }];
    const pose = (d) => ({ d, cam: [0, 1.65, 0], target: [0, 1.3, -4], camGround: 0, eyeH: 1.65, player: [0, 0, 14] });
    const poses = { 0: [pose(2), pose(15), pose(60)], 1: [pose(2), pose(15), pose(60)] };
    const s = shotList(stops, poses);
    expect(s).toHaveLength(12);
    expect(s[0].key).toBe('w00_d2_day');
    expect(s.at(-1).key).toBe('w01_d60_night');
    expect(s[0].job).toMatchObject({ key: 'w00_d2_day', pair: true, ground: true });
    const rows = s.map((x, k) => ({ key: x.key, light: x.light, shot: k < 10 ? 'x.png' : null, flags: k % 3 ? [] : ['clone'] }));
    expect(tally(rows)).toEqual({ shots: 10, day: 6, night: 4, planned: 12, flagged: 4, by: { clone: 4 } });
  });
});

/** A KTL1 tile with flat quads (tile metres, origin y 0). */
function ktl(meshes) {
  const parts = [];
  let at = 0;
  const head = { format: 'KTL1', origin: [0, 0, 0], meshes: [] };
  for (const m of meshes) {
    const pos = Buffer.from(new Float32Array(m.pos).buffer);
    const idx = Buffer.from(new Uint32Array(m.idx).buffer);
    head.meshes.push({ name: m.material, material: m.material, vertices: m.pos.length / 3, indices: m.idx.length, pos: at, idx: at + pos.length });
    parts.push(pos, idx);
    at += pos.length + idx.length;
  }
  const hj = Buffer.from(JSON.stringify(head));
  const pre = Buffer.alloc(12);
  pre.write('KTL1', 0, 'ascii');
  pre.writeUInt32LE(1, 4);
  pre.writeUInt32LE(hj.length, 8);
  return Buffer.concat([pre, hj, ...parts]);
}
const q = (material, x0, z0, x1, z1) => ({ material, pos: [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], idx: [0, 1, 2, 0, 2, 3] });

describe('walkshots: plan on a scratch root', () => {
  it('plans a walk with poses and placement checks without the game, and refuses a zone with no baked tiles', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'walk-'));
    const w = (f, v) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)); };
    w('harness/data/zones.json', { zones: [{ id: 'T-01', name: 'test', tiles: ['0_0'] }, { id: 'T-02', name: 'far', tiles: ['40_40'] }] });
    w('game/world/tiles/index.json', { size: 250, offset: [0, 0], tiles: [{ id: '0_0', x: 0, z: 0, file: '0_0.ktl' }] });
    w('game/world/tiles/0_0.ktl', ktl([q('lawn', 0, 0, 250, 250), q('footpath', 0, 120, 250, 126), q('road', 60, 0, 68, 250)]));
    // a hedge in a zigzag along the footpath and twelve identical neems
    const b = Array.from({ length: 30 }, (_, k) => [0, 20 + k, 0, 128 + (k % 2 ? 0.8 : -0.8), 0, 0.72]);
    const t = Array.from({ length: 12 }, (_, k) => [0, 20 + (k % 6) * 10, 0, 135 + Math.floor(k / 6) * 10, k, 12, 5]);
    w('game/data/vegetation/index.json', { species: [{ id: 'neem' }], bushes: [{ id: 'hedge' }], tiles: { '0_0': 42 } });
    w('game/data/vegetation/0_0.json', { t, b });
    const env = { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' };
    const r = spawnSync(process.execPath, [SCRIPT, 'T-01', '--plan', '--stations', '4', '--start', '20,123', '--seed', '3'], { encoding: 'utf8', env });
    expect(r.stdout).toMatch(/4 stops 10 m apart/);
    expect(r.status).toBe(0);
    const walk = JSON.parse(fs.readFileSync(path.join(root, 'harness/reports/walk/T-01_current_s3/walk.json'), 'utf8'));
    expect(walk.shots).toHaveLength(24);
    expect(walk.tally.shots).toBe(0);
    expect(walk.stops[0]).toMatchObject({ x: 20, z: 123, cls: 'footpath' });
    // no game run: nothing in the real reports, nothing in the jobs file of the scratch root either
    expect(fs.existsSync(path.join(root, 'harness/reports/walk/jobs.json'))).toBe(false);
    const flagged = walk.shots.filter((s) => s.flags.includes('clone') || s.flags.includes('pattern'));
    expect(flagged.length).toBeGreaterThan(0);
    const none = spawnSync(process.execPath, [SCRIPT, 'T-02', '--plan'], { encoding: 'utf8', env });
    expect(none.status).toBe(1);
    expect(none.stdout).toMatch(/no footpath or road/);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

/** A raw image from a pixel function. */
const img = (w, h, f) => { const data = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x, y), (y * w + x) * 3); return { data, w, h, c: 3 }; };

describe('walkshots: image measures', () => {
  it('a plant counts as seen where leaves cover its point, not where a grey wall does; props count on screen', () => {
    const im = img(320, 180, (x) => (x < 160 ? [60, 110, 40] : [128, 128, 128]));
    const seen = seenCounter(im);
    expect(seen([{ cls: 'tree', u: 0.25, v: 0.5 }, { cls: 'bush', u: 0.75, v: 0.5 }, { cls: 'prop', u: 0.75, v: 0.5 }])).toBe(2);
  });
  it('a leaf patch copied across the frame repeats; random leaves and a plain lawn do not', async () => {
    const rand = rng(9);
    const leaf = Array.from({ length: 24 }, () => Array.from({ length: 24 }, () => 40 + Math.floor(rand() * 120)));
    const rnd = Array.from({ length: 180 }, () => Array.from({ length: 320 }, () => 40 + Math.floor(rand() * 120)));
    const tex = (x, y) => { const v = rnd[y][x]; return [v * 0.6, v, v * 0.4]; };
    const copied = img(320, 180, (x, y) => { const inA = x >= 30 && x < 54 && y >= 60 && y < 84, inB = x >= 230 && x < 254 && y >= 60 && y < 84; if (inA || inB) { const v = leaf[y - 60][x - (inA ? 30 : 230)]; return [v * 0.6, v, v * 0.4]; } return tex(x, y); });
    expect(repeatShare(copied).copies).toBeGreaterThan(0);
    expect(repeatShare(img(320, 180, tex)).copies).toBe(0);
    expect(repeatShare(img(320, 180, () => [70, 120, 50])).patches).toBe(0);
    // rawOf reads a file at a width
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'walk-img-'));
    const f = path.join(dir, 'a.png');
    await sharp(copied.data, { raw: { width: 320, height: 180, channels: 3 } }).png().toFile(f);
    expect((await rawOf(f, 160)).w).toBe(160);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
