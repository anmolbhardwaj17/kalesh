import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { geoToWorld } from '../geo/projection.ts';
import { loadWarp } from '../bake/frame/warp.ts';
import { BEACON_ALONE_M, KEEP_OFF, PYLON_CLEAR_M, PYLONS, feet, squareGrid, kindForKv, lowPoint, pickBeacons, roofPole, telecomKind, thinLine, voltageKv, yawAt } from './power.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

describe('power (P2-658)', () => {
  it('reads the voltage and picks the pylon kind', () => {
    expect(voltageKv('220000')).toBe(220);
    expect(voltageKv('220000;66000')).toBe(220);
    expect(voltageKv(undefined)).toBe(0);
    expect(kindForKv(400)).toBe('hv400');
    expect(kindForKv(220)).toBe('hv220');
    expect(kindForKv(132)).toBe('hv132');
    expect(kindForKv(66)).toBeNull();
    expect(telecomKind(50, 0)).toBe('tel54');
    expect(telecomKind(Number.NaN, 0.1)).toBe('tel30');
  });

  it('thins a line and heads a tower along it, never mirrored', () => {
    expect(thinLine([[0, 0], [10, 0], [100, 0], [120, 0]], 60)).toEqual([[0, 0], [120, 0]]);
    // a line running north (-z): local +Z turns to -z, yaw pi; a line running east (+x): yaw pi/2
    expect(Math.abs(Math.abs(yawAt([[0, 0], [0, -100]], 0)) - Math.PI)).toBeLessThan(1e-9);
    expect(yawAt([[0, 0], [100, 0]], 0)).toBeCloseTo(Math.PI / 2, 9);
    // the feet turn with the yaw as Godot's Basis(UP, yaw) turns local points (a rotation, determinant +1)
    const f = feet(0, 0, Math.PI / 2, 2);
    // local (+1, +1) -> world (x = u cos + v sin, z = -u sin + v cos) = (1, -1)
    expect(f[2]?.[0]).toBeCloseTo(1, 9);
    expect(f[2]?.[1]).toBeCloseTo(-1, 9);
    const area = (q: [number, number][]): number => {
      const [a, b, c] = q as [[number, number], [number, number], [number, number]];
      return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    };
    const cross = area(f);
    const cross0 = area(feet(0, 0, 0, 2));
    expect(Math.sign(cross)).toBe(Math.sign(cross0));
  });

  it('hangs the sag under the chord and keeps beacons apart', () => {
    const [t, y] = lowPoint(20, 20, 300, 0.03);
    expect(t).toBeCloseTo(0.5, 9);
    expect(y).toBeCloseTo(20 - 9, 9);
    const kept = pickBeacons([{ c: [0, 0], top: 50 }, { c: [100, 0], top: 50 }, { c: [2000, 0], top: 40 }, { c: [3000, 0], top: 54 }], [[3100, 0]]);
    expect(kept).toEqual([0]);
    expect(BEACON_ALONE_M).toBe(500);
    expect(roofPole('ceremonial_avenue', 20, [1, 2])).toBe(false);
    expect(PYLONS.hv400!.h).toBeGreaterThan(PYLONS.hv220!.h);
  });

  it('one coordinate system: a place north and east lands at -z and +x through the warp', () => {
    const warp = loadWarp(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')));
    const at = (lat: number, lon: number) => {
      const p = geoToWorld(lat, lon);
      return warp.realToGame([p.x / 1000, -p.z / 1000]);
    };
    // India Gate, then 2 km north and 2 km east of it
    const ig = at(28.6129, 77.2295);
    const n = at(28.6309, 77.2295);
    const e = at(28.6129, 77.2499);
    expect(ig).not.toBeNull();
    // game km with y north: north is up (+y km, -z world), east is +x
    expect((n as [number, number])[1]).toBeGreaterThan((ig as [number, number])[1]);
    expect((e as [number, number])[0]).toBeGreaterThan((ig as [number, number])[0]);
    // the warp does not fold: back and forth lands within 1 m
    const back = warp.gameToReal(ig as [number, number]) as [number, number];
    const p = geoToWorld(28.6129, 77.2295);
    expect(Math.hypot(back[0] - p.x / 1000, back[1] + p.z / 1000) * 1000).toBeLessThan(1);
  });

  it('the data file stands on the composite city (each tower and mast on a tile of the set)', () => {
    const f = path.join(ROOT, 'game/data/power_telecom.json');
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    expect(d.towers.length).toBeGreaterThan(100);
    for (const s of d.spans) {
      const a = d.towers[s[0]];
      const b = d.towers[s[1]];
      expect(a[0]).toBe(b[0]);
      expect(Math.hypot(b[1] - a[1], b[3] - a[3])).toBeLessThan(900);
    }
  });

  it('samples a leg square and its clear ring edge to edge (P2-665)', () => {
    const g = squareGrid(100, -50, 0.4, 6, 1.5);
    expect(g.length).toBe(81);
    const far = Math.max(...g.map(([x, z]) => Math.hypot(x - 100, z + 50)));
    expect(far).toBeCloseTo(6 * Math.SQRT2, 6);
    // no sample more than a step from the next: a footpath strip 1.5 m wide cannot slip between them
    expect(squareGrid(0, 0, 0, 6 + PYLON_CLEAR_M, 1).length).toBe(17 * 17);
    for (const m of ['road', 'footpath', 'kerb', 'underside', 'railbed', 'building']) expect(KEEP_OFF.has(m)).toBe(true);
    for (const m of ['ground', 'lawn', 'bed', 'plot']) expect(KEEP_OFF.has(m)).toBe(false);
  });
});
