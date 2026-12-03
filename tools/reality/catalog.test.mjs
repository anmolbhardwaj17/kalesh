// P2-069: the reality catalog parsers, the usage counter, the shot poses and the registry scan.
import { describe, it, expect } from 'vitest';
import { matchArms, dictKeys, funcLine, inRing, usageCounter, visibility, PLANNED, ktlHeader, hairWorn } from './catalog.mjs';
import { views, yawFacing } from './jobs.mjs';
import { definitions, wordsOf, duplicates } from './dupes.mjs';

const GD = [
  'static func prop(s, q, k: String, v: float) -> void:',
  '\tmatch k:',
  '\t\t"gate":',
  '\t\t\t_gate(s)',
  '\t\t"bench", "cart_tea":',
  '\t\t\tDress.prop(s, k, v)',
  '\t\t"bins":',
  '\t\t\tpass',
  '',
  'static func other() -> void:',
  '\tmatch x:',
  '\t\t"not_this":',
  '\t\t\tpass',
  'const VEHICLES := {"hatch": 11, "auto": 2,',
  '\t"scooter": 7}',
].join('\n');

describe('catalog parsers', () => {
  it('reads the match arms of one function only, with lines', () => {
    const arms = matchArms(GD, 'prop');
    expect(arms.map((a) => a.name)).toEqual(['gate', 'bench', 'cart_tea', 'bins']);
    expect(arms[0].line).toBe(3);
    expect(matchArms(GD, 'missing')).toEqual([]);
  });
  it('reads dictionary keys over several lines', () => {
    expect(dictKeys(GD, 'VEHICLES').map((k) => k.name)).toEqual(['hatch', 'auto', 'scooter']);
  });
  it('finds a function line', () => {
    expect(funcLine(GD, 'other')).toBe(10);
    expect(funcLine(GD, 'nope')).toBe(0);
  });
  it('reads a KTL1 header', () => {
    const head = JSON.stringify({ placements: [{ module: 'house.gf_door', count: 1, xforms: 0 }] }).padEnd(64, ' ');
    const buf = Buffer.alloc(12 + head.length);
    buf.write('KTL1', 0, 'ascii');
    buf.writeUInt32LE(1, 4);
    buf.writeUInt32LE(head.length, 8);
    buf.write(head, 12, 'ascii');
    const { header, base } = ktlHeader(buf);
    expect(header.placements[0].module).toBe('house.gf_door');
    expect(base).toBe(12 + head.length);
    expect(() => ktlHeader(Buffer.from('NOPE00000000'))).toThrow();
  });
});

describe('usage', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it('point in ring', () => {
    expect(inRing(5, 5, square)).toBe(true);
    expect(inRing(15, 5, square)).toBe(false);
  });
  it('counts instances by area and tile', () => {
    const u = usageCounter((x) => (x < 10 ? 'cp' : null));
    u.add('bin', 1, 1, 't1');
    u.add('bin', 2, 2, 't1');
    u.add('bin', 20, 2, 't2');
    const g = u.get('bin');
    expect(g.count).toBe(3);
    expect(g.areas).toEqual({ cp: 2, outside_areas: 1 });
    expect(g.tiles).toBe(2);
    expect(u.get('none')).toEqual({ count: 0, areas: {}, tiles: 0 });
  });
  it('ranks a street prop over the same count of facade strips', () => {
    expect(visibility({ kind: 'street_prop', usage: { count: 25 } })).toBeGreaterThan(visibility({ kind: 'kit_module', usage: { count: 25 } }));
  });
  it('lists the owner\'s missing kinds with unique ids', () => {
    const ids = PLANNED.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('bus_stop');
  });
});

describe('shot poses', () => {
  it('stands the context cameras at eye height and the given distances', () => {
    const v = views({ at: [100, 200, 50], facing: [0, 1], size: [2, 1] }).views;
    for (const k of ['front', 'q3', 'close', 'd2', 'd15', 'd60']) expect(v[k]).toBeTruthy();
    expect(v.d15.pos[1]).toBeCloseTo(201.7, 5);
    const dist = (p) => Math.hypot(p[0] - 100, p[2] - 50);
    expect(dist(v.d2.pos)).toBeCloseTo(3, 1);
    expect(dist(v.d60.pos)).toBeCloseTo(61, 1);
    expect(v.front.pos[2]).toBeGreaterThan(50);
  });
  it('keeps the player behind the 60 m camera', () => {
    const r = views({ at: [0, 0, 0], facing: [1, 0], size: [1, 1] });
    expect(Math.hypot(r.player[0], r.player[2])).toBeGreaterThan(Math.hypot(r.views.d60.pos[0], r.views.d60.pos[2]));
  });
  it('runs facade context views along the wall', () => {
    const v = views({ at: [0, 0, 0], facing: [1, 0], size: [2, 3], ctx: 'along', out: 3 }).views;
    expect(v.d60.pos[0]).toBeCloseTo(3, 5);
    expect(Math.abs(v.d60.pos[2])).toBeCloseTo(60, 5);
  });
  it('turns a yaw into the -Z forward facing', () => {
    const f = yawFacing(0);
    expect(f[0]).toBeCloseTo(0);
    expect(f[1]).toBeCloseTo(-1);
  });
});

describe('registry scan', () => {
  it('finds functions and arms and maps names to object words', () => {
    const d = definitions('static func _bench(m):\n\tmatch k:\n\t\t"lamp_lantern":\n');
    expect(d.map((x) => x.name)).toEqual(['_bench', 'lamp_lantern']);
    expect(wordsOf('_side_railing')).toContain('railing');
    expect(wordsOf('lamp_lantern')).toContain('lamp');
    expect(wordsOf('table')).toEqual([]);
  });
  it('reports a word only when two files define it', () => {
    const d = duplicates([{ file: 'a.gd', src: 'func _bench():\n' }, { file: 'b.gd', src: '\t\t"bench":\n' }, { file: 'c.gd', src: 'func tank():\n' }]);
    expect(Object.keys(d)).toEqual(['bench']);
    expect(d.bench.map((x) => x.file)).toEqual(['a.gd', 'b.gd']);
  });
});

describe('crowd hair rows', () => {
  it('lists a hair style only when someone wears it', () => {
    expect(hairWorn({ id: 'f_bob', share: { young: 0.3, adult: 0.2, elder: 0 } })).toBe(true);
    expect(hairWorn({ id: 'f_kid', kid: true, share: {} })).toBe(true);
    expect(hairWorn({ id: 'f_long', share: { young: 0, adult: 0, elder: 0 } })).toBe(false);
    expect(hairWorn({ id: 'x' })).toBe(false);
  });
});
