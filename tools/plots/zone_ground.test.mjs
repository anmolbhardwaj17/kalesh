// Tests for tools/plots/zone_ground.mjs (P2-366): the surface class of a point on the signed road map, the command line,
// and the PD-02 fixed views of harness/data/zone_views.json on the real final_network.json.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseCli, groundOf, segDistM, zoneGround, zoneStatuses, walkable, drivable, layerPieces, LAYER_WIDTH_M, DRIVE_EYE_M, NETWORK_FILE } from './zone_ground.mjs';
import { loadZone, tileOffset } from './zone_views.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const piece = (id, pts, extra = {}) => ({ id, name: '', pattern: 'walking street', widthM: 6.6, level: 0, status: 'open', access: { foot: true }, pts, ...extra });

describe('zone_ground.mjs', () => {
  it('measures a point to a segment in metres', () => {
    expect(segDistM([0.5, 0.003], [0, 0], [1, 0])).toBeCloseTo(3, 6);
    expect(segDistM([1.002, 0], [0, 0], [1, 0])).toBeCloseTo(2, 6);
  });

  it('classes a point: on the piece, beside it (the walk), off the walkable map; closed, raised and foot-less pieces never count', () => {
    const ps = [piece('a', [[0, 0], [1, 0]])];
    expect(groundOf([0.5, 0.002], ps)).toMatchObject({ cls: 'on walking street', ok: true, piece: 'a', dM: 2, halfM: 3.3 });
    expect(groundOf([0.5, 0.008], ps)).toMatchObject({ cls: 'beside walking street', ok: true });
    expect(groundOf([0.5, 0.02], ps)).toMatchObject({ cls: 'off the walkable map', ok: false, piece: 'a' });
    expect(groundOf([0.5, 0.02], ps, { reach: 20 }).ok).toBe(true);
    for (const bad of [{ status: 'closed' }, { status: 'backdrop' }, { level: 1 }, { access: { foot: false } }]) {
      expect(walkable(piece('b', [[0, 0], [1, 0]], bad))).toBe(false);
      expect(groundOf([0.5, 0], [piece('b', [[0, 0], [1, 0]], bad)]).cls).toBe('off the walkable map');
    }
    // the nearest edge wins, not the nearest centre line
    const two = [piece('wide', [[0, 0.012], [1, 0.012]], { widthM: 20, pattern: 'main road' }), piece('lane', [[0, 0], [1, 0]], { widthM: 3, pattern: 'lane' })];
    expect(groundOf([0.5, 0.004], two).piece).toBe('wide');
  });

  it('a mission set zone with walk_status ["set"] counts its set pieces; closed and backdrop never count, and other zones never count set pieces (P2-600)', () => {
    const set = piece('s', [[0, 0], [1, 0]], { status: 'set', pattern: 'gali' });
    expect(walkable(set)).toBe(false);
    expect(walkable(set, ['open', 'drive', 'set'])).toBe(true);
    const views = [['s_eye', 500, -1, 90, 1.7]];
    expect(zoneGround({ box_km: [0, 1, -1, 1], views }, [set], { offset: [0, 0] })[0].ok).toBe(false);
    const rows = zoneGround({ box_km: [0, 1, -1, 1], views, walk_status: ['set', 'closed', 'backdrop'] }, [set, piece('c', [[0, 0], [1, 0]], { status: 'closed' })], { offset: [0, 0] });
    expect(rows[0]).toMatchObject({ ok: true, ground: { piece: 's', cls: 'on gali (set piece)' } });
    expect(zoneStatuses({ walk_status: ['set', 'closed', 'backdrop'] })).toEqual(['open', 'drive', 'set']);
    expect(zoneStatuses({})).toEqual(['open', 'drive']);
  });

  it('a zone with walk_layers counts only the named foot layers of the signed map as walkable ground, 3 m wide; other zones never do (P2-607 RL-04)', () => {
    const layers = [{ id: 'L1', name: 'garden walk', kind: 'track', level: 0, pts: [[0, 0], [1, 0]] }, { id: 'L2', kind: 'track', level: 0, pts: [[0, 0.5], [1, 0.5]] }];
    const views = [['g_eye', 500, -1, 90, 1.7]];
    expect(layerPieces({}, layers)).toEqual([]);
    const lp = layerPieces({ walk_layers: ['L1'] }, layers);
    expect(lp.map((x) => x.id)).toEqual(['L1']);
    expect(lp[0]).toMatchObject({ widthM: LAYER_WIDTH_M, status: 'open', access: { foot: true, car: false } });
    expect(zoneGround({ box_km: [0, 1, -1, 1], views }, [], { offset: [0, 0] })[0].ok).toBe(false);
    expect(zoneGround({ box_km: [0, 1, -1, 1], views }, lp, { offset: [0, 0] })[0]).toMatchObject({ ok: true, ground: { piece: 'L1', cls: 'on foot layer' } });
    expect(zoneGround({ box_km: [0, 1, -1, 1], views: [['far', 500, -20, 90, 1.7]] }, lp, { offset: [0, 0] })[0].ok).toBe(false);
  });

  it('a drive view (camera below 1.5 m, in a car) counts drivable foot-false pieces as ground; an eye view at 1.7 m does not (P2-603 hero strips)', () => {
    const road = piece('nh', [[0, 0], [1, 0]], { pattern: 'main road', widthM: 13.6, status: 'drive', access: { car: true, foot: false } });
    expect(walkable(road)).toBe(false);
    expect(drivable(road)).toBe(true);
    expect(drivable(piece('g', [[0, 0], [1, 0]], { access: { foot: true } }))).toBe(false);
    expect(drivable({ ...road, status: 'backdrop' })).toBe(false);
    expect(DRIVE_EYE_M).toBe(1.5);
    expect(groundOf([0.5, 0.002], [road]).ok).toBe(false);
    expect(groundOf([0.5, 0.002], [road], { drive: true })).toMatchObject({ cls: 'on main road', ok: true, piece: 'nh' });
    const zone = { box_km: [0, 1, -1, 1], views: [['d_car', 500, -2, 90, 1.4], ['d_eye', 500, -2, 90, 1.7]] };
    const rows = zoneGround(zone, [road], { offset: [0, 0] });
    expect(rows.map((r) => [r.name, r.drive, r.ok])).toEqual([['d_car', true, true], ['d_eye', false, false]]);
  });

  it('checks every view of a zone: the top view by box_km only, an eye view by box_km and ground', () => {
    const zone = { box_km: [0, 1, -1, 1], views: [['t_top', 500, 0, -1, 320], ['t_eye', 500, -1, 90, 1.7], ['t_off', 500, -40, 90, 1.7], ['t_out', 2000, 0, 90, 1.7]] };
    const rows = zoneGround(zone, [piece('a', [[0, 0], [1, 0]])], { offset: [0, 0] });
    expect(rows.map((r) => [r.name, r.ok])).toEqual([['t_top', true], ['t_eye', true], ['t_off', false], ['t_out', false]]);
    expect(rows[3].inBox).toBe(false);
  });

  it('takes --zone and --json only, and prints its usage on --help or a wrong flag', () => {
    expect(parseCli(['--zone', 'PD-02', '--json'])).toEqual({ zone: 'PD-02', json: true });
    expect(parseCli(['--zone=PD-02'])).toEqual({ zone: 'PD-02', json: false });
    expect(parseCli(['--help'])).toMatchObject({ exit: 0, text: expect.stringMatching(/^usage: node tools\/plots\/zone_ground.mjs/) });
    expect(parseCli(['--zone', 'PD-02', '--bogus'])).toMatchObject({ exit: 2, text: expect.stringMatching(/unknown --bogus\nusage:/) });
    expect(parseCli(['--zone'])).toMatchObject({ exit: 2, text: expect.stringMatching(/--zone needs a zone id/) });
    expect(parseCli([])).toMatchObject({ exit: 2, text: expect.stringMatching(/no --zone/) });
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/plots/zone_ground.mjs'), '--nope'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/usage: node tools\/plots\/zone_ground.mjs/);
  });

  it('the real PD-02 record: 7 eye views at 1.7 m and 1 top view, every one inside box_km, every eye view on walkable ground', () => {
    const z = loadZone('PD-02', ROOT);
    expect(z.ok).toBe(true);
    expect(z.zone.views.filter((v) => v[3] === -1)).toHaveLength(1);
    const eye = z.zone.views.filter((v) => v[3] !== -1);
    expect(eye.length).toBeGreaterThanOrEqual(6);
    expect(eye.length).toBeLessThanOrEqual(8);
    expect(eye.every((v) => v[4] === 1.7)).toBe(true);
    const net = JSON.parse(fs.readFileSync(path.join(ROOT, NETWORK_FILE), 'utf8'));
    const rows = zoneGround(z.zone, net.pieces, { offset: tileOffset(ROOT) });
    expect(rows.filter((r) => !r.ok)).toEqual([]);
  });
  it('the real PD-07 record (P2-367): 6 eye views at 1.7 m, one at 1.4 m in an auto, 1 top view, all inside box_km and the four PD-07 tiles, every eye view on walkable ground', () => {
    const z = loadZone('PD-07', ROOT);
    expect(z.ok, z.reason).toBe(true);
    expect(z.zone.views.filter((v) => v[3] === -1)).toHaveLength(1);
    const eye = z.zone.views.filter((v) => v[3] !== -1);
    expect(eye.filter((v) => v[4] === 1.7)).toHaveLength(6);
    expect(eye.filter((v) => v[4] === 1.4).map((v) => v[0])).toEqual(['pd07_auto_shortcut']);
    const tiles = new Set(['-2_-17', '-1_-17', '0_-17', '-1_-18']);
    const [ox, oz] = tileOffset(ROOT);
    for (const v of z.zone.views) {
      const kx = (v[1] - ox) / 1000, ky = -(v[2] - oz) / 1000;
      expect(tiles.has(`${Math.floor(kx / 0.25)}_${-Math.ceil(ky / 0.25)}`), v[0]).toBe(true);
    }
    const net = JSON.parse(fs.readFileSync(path.join(ROOT, NETWORK_FILE), 'utf8'));
    const rows = zoneGround(z.zone, net.pieces, { offset: tileOffset(ROOT) });
    expect(rows.filter((r) => !r.ok)).toEqual([]);
  });

  it('the real ST-01 and CP-05 records (P2-368, P2-390): one eye view at 1.4 m in an auto, the rest at 1.7 m, 1 top view, all inside box_km and the zone tiles, every eye view on walkable ground', () => {
    const net = JSON.parse(fs.readFileSync(path.join(ROOT, NETWORK_FILE), 'utf8'));
    const [ox, oz] = tileOffset(ROOT);
    for (const [id, tiles, auto, eyes] of [
      ['ST-01', ['-3_-14', '-3_-15', '-2_-14', '-2_-15'], 'st01_auto_dropoff', 7],
      ['CP-05', ['-5_-7', '-4_-7'], 'cp05_auto_stand', 6],
    ]) {
      const z = loadZone(id, ROOT);
      expect(z.ok, z.reason).toBe(true);
      expect(z.zone.views.filter((v) => v[3] === -1), id).toHaveLength(1);
      const eye = z.zone.views.filter((v) => v[3] !== -1);
      expect(eye, id).toHaveLength(eyes);
      expect(eye.filter((v) => v[4] === 1.4).map((v) => v[0]), id).toEqual([auto]);
      expect(eye.filter((v) => v[4] === 1.7), id).toHaveLength(eyes - 1);
      const set = new Set(tiles);
      for (const v of z.zone.views) {
        const kx = (v[1] - ox) / 1000, ky = -(v[2] - oz) / 1000;
        expect(set.has(`${Math.floor(kx / 0.25)}_${-Math.ceil(ky / 0.25)}`), v[0]).toBe(true);
      }
      const rows = zoneGround(z.zone, net.pieces, { offset: [ox, oz] });
      expect(rows.filter((r) => !r.ok), id).toEqual([]);
    }
  });
});
