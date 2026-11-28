// P2-489: the scout's pure parts (harness/cine/scout.mjs): the keys it visits, the camera hash, gate G1's scout check
// (no scout, a stale scout, a scout missing a shape), the blockout tiles, the numbers under a still, and reel.mjs
// refusing a wrong flag with its usage. The game run itself is reel.mjs scout (printed numbers in the task report).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scoutKeys, cameraHash, lintPlan, blockoutTiles, stillLines, scoutSheet, SHAPES } from './scout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function plan() {
  return {
    date: 'fixture-scout',
    shots: [
      { id: 'a', duration_s: 3, time_of_day: 18.4, keys: [{ t: 0, pos: [0, 2, 0], look: [0, 2, -50], fov: 70 }, { t: 3, pos: [5, 2, 0], look: [0, 2, -50], fov: 70 }] },
      { id: 'still', kind: 'image', image: 'x.png', duration_s: 2 },
      { id: 'b', duration_s: 2, keys: [{ t: 0, pos: [0, 50, 0], look: [0, 0, -100] }] },
    ],
  };
}

function scoutOf(sb, { at = new Date().toISOString(), shapes = Object.keys(SHAPES) } = {}) {
  const stills = [];
  for (const g of scoutKeys(sb)) for (const k of g.keys) for (const shape of shapes) stills.push({ shot: g.shot, label: k.label, shape });
  return { at, cameraHash: cameraHash(sb), stills };
}

describe('scout keys and the camera hash', () => {
  it('visits every key of every game shot and skips stills', () => {
    expect(scoutKeys(plan())).toEqual([
      { shot: 'a', keys: [{ label: 'k0', t: 0 }, { label: 'k1', t: 3 }] },
      { shot: 'b', keys: [{ label: 'k0', t: 0 }] },
    ]);
    expect(scoutKeys(plan(), new Set(['b'])).map((g) => g.shot)).toEqual(['b']);
  });

  it('changes with a camera edit and not with text, order of fields or a caption', () => {
    const sb = plan();
    const h = cameraHash(sb);
    const same = plan();
    same.caption = 'new caption';
    same.shots[0].text = 'a line';
    same.shots[0].keys[0] = { fov: 70, look: [0, 2, -50], pos: [0, 2, 0], t: 0 };
    expect(cameraHash(same)).toBe(h);
    const moved = plan();
    moved.shots[0].keys[1].pos = [6, 2, 0];
    expect(cameraHash(moved)).not.toBe(h);
    const lens = plan();
    lens.shots[1 + 1].keys[0].fov = 40;
    expect(cameraHash(lens)).not.toBe(h);
  });
});

describe('plan lint, the scout check (gate G1)', () => {
  it('refuses a plan with no scout', () => {
    const e = lintPlan(plan(), null);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatch(/^no scout/);
  });

  it('refuses a stale scout: the cameras changed after it', () => {
    const sb = plan();
    const scout = scoutOf(sb);
    expect(lintPlan(sb, scout)).toEqual([]);
    sb.shots[0].keys[0].look = [0, 3, -50];
    expect(lintPlan(sb, scout).join(' ')).toMatch(/stale scout: the plan's cameras changed/);
  });

  it('refuses a scout older than the plan\'s last camera edit', () => {
    const sb = plan();
    const scout = scoutOf(sb, { at: '2026-11-28T01:00:00Z' });
    sb.camera_edited_at = '2026-11-28T02:00:00Z';
    expect(lintPlan(sb, scout).join(' ')).toMatch(/stale scout: scouted 2026-11-28T01:00:00Z, the cameras were edited/);
    sb.camera_edited_at = '2026-11-28T00:30:00Z';
    expect(lintPlan(sb, scout)).toEqual([]);
  });

  it('refuses a scout that skipped a shape', () => {
    const sb = plan();
    const e = lintPlan(sb, scoutOf(sb, { shapes: ['vertical'] }));
    expect(e).toHaveLength(3);
    expect(e[0]).toBe('scout misses a k0 in landscape: scout every key in both shapes');
  });
});

describe('scout numbers', () => {
  it('reads the blockout tiles of every zone not yet final', () => {
    const z = { zones: [{ id: 'PD-01', state: 'blockout', tiles: ['2_-19', '3_-19'] }, { id: 'CP-01', state: 'final', tiles: ['0_0'] }] };
    expect(blockoutTiles(z)).toEqual({ '2_-19': 'PD-01', '3_-19': 'PD-01' });
    expect(blockoutTiles(null)).toEqual({});
  });

  it('prints the subject height, margins, tilt, movers and edge under a still', () => {
    const s = { shot: 'p_hook', label: 'k0', shape: 'vertical', tiltDeg: 0.04,
      subject: { node: 'LM_india_gate', inFrame: true, fullHeightPct: 13.24, cut: false, margins: { left: 30.2, right: 31, top: 40.1, bottom: 46.6 } },
      movers: { movers: 3, rolling: 1, walking: 2 }, edge: { worldEdge: true, edgeRays: 4, groundRays: 70, blockout: true, blockoutZones: ['CP-01'] } };
    expect(stillLines(s)).toEqual([
      'p_hook k0 9:16', 'india_gate 13.2% h', 'margins L30 R31 T40 B47', 'tilt 0.0°  movers 3 (1 veh, 2 walk)', 'edge YES 4/70  blockout CP-01',
    ]);
    expect(stillLines({ ...s, shape: 'landscape', tiltDeg: null, subject: null, edge: {} })[0]).toBe('p_hook k0 16:9');
    expect(stillLines({ ...s, tiltDeg: null })[3]).toMatch(/^top view/);
  });

  it('draws the sheet under 1600 px wide', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-scout-'));
    try {
      const stills = [];
      for (const [i, shape] of ['vertical', 'landscape', 'vertical', 'landscape', 'vertical', 'landscape'].entries()) {
        const [w, h] = SHAPES[shape];
        const file = path.join(dir, `s${i}.jpg`);
        await (await import('sharp')).default({ create: { width: w / 4, height: h / 4, channels: 3, background: '#406080' } }).jpeg().toFile(file);
        stills.push({ shot: 'a', label: `k${Math.floor(i / 2)}`, shape, file, tiltDeg: 0, subject: null, movers: {}, edge: {} });
      }
      const r = await scoutSheet(stills, path.join(dir, 'sheet.jpg'));
      expect(r.width).toBeLessThan(1600);
      expect(fs.existsSync(r.file)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('reel.mjs usage', () => {
  it('prints its usage and exits non-zero on a wrong flag or a wrong value', () => {
    const run = (args) => spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'reel.mjs'), ...args], { encoding: 'utf8' });
    for (const args of [['scout', 'x', '--bogus'], ['lint', 'x', '--landscape'], ['scout', 'x', '--life', 'maybe'], ['nope']]) {
      const r = run(args);
      expect(r.status, args.join(' ')).not.toBe(0);
      expect(r.stdout).toMatch(/reel\.mjs scout <date>/);
    }
    expect(run(['--help']).status).toBe(0);
  });
});
