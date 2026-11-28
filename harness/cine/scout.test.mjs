// P2-489: the scout's pure parts (harness/cine/scout.mjs): the keys it visits, the camera hash, gate G1's scout check
// (no scout, a stale scout, a scout missing a shape), the blockout tiles, the numbers under a still, and reel.mjs
// refusing a wrong flag with its usage. The game run itself is reel.mjs scout (printed numbers in the task report).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scoutKeys, cameraHash, lintPlan, blockoutTiles, blockoutRegions, zoneAt, zoneWorldTiles, cutSpans, stillLines, scoutSheet, SHAPES } from './scout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function plan() {
  return {
    date: 'fixture-scout',
    shots: [
      { id: 'a', duration_s: 3, time_of_day: 18.4, subject: { kind: 'landmark', id: 'india_gate' }, keys: [{ t: 0, pos: [0, 2, 0], look: [0, 2, -50], fov: 70 }, { t: 3, pos: [5, 2, 0], look: [0, 2, -50], fov: 70 }] },
      { id: 'still', kind: 'image', image: 'x.png', duration_s: 2 },
      { id: 'b', duration_s: 2, subject: { kind: 'place', id: 'PD-01' }, keys: [{ t: 0, pos: [0, 50, 0], look: [0, 0, -100] }] },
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

describe('round 2 (P2-682): the cut\'s frames, named subjects', () => {
  const edit = { bpm: 96, offset_s: 0, plates: { hook: { shot: 'a' } }, layers: [
    { id: 'hook', type: 'plate', plate: 'hook', from: 'b0', to: 'b4' },
    { id: 'loc', type: 'location', from: 0.25, to: 2 },
  ] };

  it('adds the first and last frame the cut shows of a shot (a plate plays at 1x from start_s)', () => {
    expect(cutSpans(plan(), edit)).toEqual({ a: [{ layer: 'hook', in: 0, out: 2.5 }] });
    const keys = scoutKeys(plan(), null, edit);
    // in at 0 is key k0; the out frame is the last one shown, 1/60 s before the cut at b4 = 2.5 s
    expect(keys[0].keys).toEqual([{ label: 'k0', t: 0 }, { label: 'k1', t: 3 }, { label: 'out', t: 2.483 }]);
    expect(keys[1].keys).toEqual([{ label: 'k0', t: 0 }]);
    const late = { ...edit, layers: [{ ...edit.layers[0], start_s: 0.4 }] };
    expect(scoutKeys(plan(), null, late)[0].keys.map((k) => k.label)).toEqual(['k0', 'k1', 'in', 'out']);
    expect(scoutKeys(plan(), null, null)).toEqual(scoutKeys(plan()));
  });

  it('refuses a game shot that names no subject or a kind it does not know, and a subject the scout did not find', () => {
    const sb = plan();
    expect(lintPlan(sb, scoutOf(sb))).toEqual([]);
    delete sb.shots[0].subject;
    sb.shots[2].subject = { kind: 'tree', id: 'x' };
    const scout = scoutOf(sb);
    const e = lintPlan(sb, scout);
    expect(e[0]).toMatch(/^shot a names no subject/);
    expect(e[1]).toMatch(/^shot b: subject kind tree/);
    const ok = plan();
    const sc = scoutOf(ok);
    sc.stills[0].named = { kind: 'landmark', id: 'india_gat', by: 'shot', found: false };
    expect(lintPlan(ok, sc)).toEqual(['scout found no landmark india_gat for a k0 vertical: check the subject id']);
    sc.stills[0].named = { kind: 'place', id: 'PD-01', by: 'shot', found: false };
    expect(lintPlan(ok, sc)).toEqual([]);
  });

  it('prints a named place, a guessed subject and the settle check', () => {
    const base = { shot: 'pd01', label: 'k0', shape: 'vertical', tiltDeg: 0, movers: {}, edge: {} };
    expect(stillLines({ ...base, subject: null, named: { kind: 'place', id: 'PD-01', by: 'shot' } })[1]).toBe('place PD-01');
    expect(stillLines({ ...base, subject: null, named: { kind: 'landmark', id: 'india_gat', by: 'shot' } })[1]).toBe('landmark india_gat NOT FOUND');
    const guessed = { ...base, subject: { node: 'LM_x', inFrame: true, fullHeightPct: 9, margins: {} }, named: { kind: 'landmark', id: 'x', by: 'nearest landmark' } };
    expect(stillLines(guessed)[1]).toBe('x 9.0% h (guess)');
    const settled = stillLines({ ...base, subject: null, settle: { frames: 31, diff: { meanDiff: 0.2, changedPct: 0.1 } } });
    expect(settled.at(-1)).toBe('settle 31f  recheck 0.1% px');
    expect(stillLines({ ...base, subject: null, settle: { frames: 4, diff: { meanDiff: 6, changedPct: 7.4 } } }).at(-1)).toMatch(/7\.4% px MOVED$/);
    expect(stillLines({ ...base, label: 'out', t: 2.483, subject: null })[0]).toBe('pd01 out 9:16 @2.48s');
  });
});

describe('blockout on the baked world grid (P2-682)', () => {
  const ROOT_ = ROOT;
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT_, f), 'utf8'));

  it('places a block ring by the tile index offset and splits it by world tile', () => {
    // a 250 m square block from 0 to 250 in bake metres, offset half a tile east: two world tiles, half each
    const t = zoneWorldTiles([[[0, 0], [250, 0], [250, 250], [0, 250]]], [125, 0]);
    expect(Object.keys(t).sort()).toEqual(['0_0', '1_0']);
    expect(t['0_0']).toBeCloseTo(0.5, 5);
    expect(t['1_0']).toBeCloseTo(0.5, 5);
    // a hole ring is a hole
    const h = zoneWorldTiles([[[0, 0], [250, 0], [250, 250], [0, 250]], [[50, 50], [200, 50], [200, 200], [50, 200]]]);
    expect(h['0_0']).toBeCloseTo(1 - 0.36, 5);
  });

  it('reads the bent map: the golden PD-01 view stands in PD-01, India Gate is not IT-S1', () => {
    const zones = read('harness/data/zones.json');
    const zoneMap = read('harness/data/areas/zone_map.json');
    const offset = read('game/world/tiles/index.json').offset;
    const b = blockoutTiles(zones, { zoneMap, offset });
    const regions = blockoutRegions(zones, { zoneMap, offset });
    const tileOf = (x, z) => `${Math.floor(x / 250)}_${Math.floor(z / 250)}`;
    const views = read('harness/data/zone_views.json');
    // every zone study's top view (the middle of its box on the final map) stands in its own zone, point by point
    let checked = 0;
    for (const [zone, rec] of Object.entries(views)) {
      if (zone.startsWith('_')) continue;
      for (const v of rec.views.filter((x) => x[3] === -1)) {
        expect(zoneAt(regions, v[1], v[2]), `${zone} ${v[0]}`).toBe(zone);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(20);
    const pd01 = views['PD-01'].views.find((v) => v[0] === 'pd01_market_fp_n');
    expect(tileOf(pd01[1], pd01[2])).toBe('5_-17');
    expect(b['5_-17']).toBe('PD-01');
    expect(zoneAt(regions, pd01[1], pd01[2])).toBe('PD-01');
    // the old reading (block sheet ids taken as world tiles) put PD-01 on 2_-19 and IT-S1 on India Gate's tile 2_1
    expect(blockoutTiles(zones)['2_1']).toBe('IT-S1');
    expect(b['2_1']).not.toBe('IT-S1');
    // a final zone is not blockout
    const fin = { zones: zones.zones.map((z) => (z.id === 'PD-01' ? { ...z, state: 'final' } : z)) };
    expect(Object.values(blockoutTiles(fin, { zoneMap, offset }))).not.toContain('PD-01');
    expect(zoneAt(blockoutRegions(fin, { zoneMap, offset }), pd01[1], pd01[2])).toBe(null);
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
