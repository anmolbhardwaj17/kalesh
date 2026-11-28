// P2-210: the map data export (harness/bin/mapdata.mjs): one command, identical reruns, no drift against the design,
// schema checks on blocks, zones, flood points, beats and schedules, and fixtures that must fail.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, exportAll, drift, validate, readDisk, parseActs, parseSchedules, inPolygon, tileCorners, EXPECT, OUT_DIR } from './mapdata.mjs';

const clone = (o) => JSON.parse(JSON.stringify(o));
let built, files, edge;
beforeAll(async () => { built = await build(); files = built.files; edge = built.edge; });
const run = (f) => validate(f, edge);

describe('export', () => {
  it('rebuilds harness/data/map twice with identical bytes', async () => {
    const a = fs.mkdtempSync(path.join(os.tmpdir(), 'mapdata-a-')), b = fs.mkdtempSync(path.join(os.tmpdir(), 'mapdata-b-'));
    await exportAll(a); await exportAll(b);
    const names = fs.readdirSync(a).sort();
    expect(names).toEqual(['beats.json', 'blocks.json', 'district_zones.json', 'districts.json', 'hydro.json', 'landmarks.json', 'manifest.json', 'schedules.json']);
    for (const n of names) expect(fs.readFileSync(path.join(a, n), 'utf8')).toBe(fs.readFileSync(path.join(b, n), 'utf8'));
  });

  it('the files in harness/data/map are what the export writes now (no drift from the design, no hand edits)', async () => {
    expect(await drift()).toEqual([]);
  });

  it('prints the signed counts', () => {
    const c = built.counts;
    expect(c.blocks).toBe(82);
    expect(c.districts).toBe(12);
    expect(c.floodPoints).toBe(9);
    expect(c.dangerMarks).toBe(1);
    expect(c.scheduleTypes).toBe(15);
    expect(c.slots).toBe(4);
    expect(c.sightlines).toBe(10);
  });
});

describe('the real data passes', () => {
  it('has no failure on the disk files', () => {
    const { errors } = validate(readDisk(OUT_DIR), edge);
    expect(errors).toEqual([]);
  });

  it('every block has a purpose, an anchor, a schedule, interiors, a use, a first act and tiles inside the edge', () => {
    for (const b of files['blocks.json'].blocks) {
      for (const f of ['purpose', 'anchor', 'schedule', 'interiors', 'uses', 'type']) expect(b[f], `${b.id} ${f}`).toBeTruthy();
      expect(b.firstAct, b.id).toBeGreaterThanOrEqual(1);
      expect(b.firstAct, b.id).toBeLessThanOrEqual(5);
      for (const t of b.tiles) expect(tileCorners(t).every((c) => inPolygon(c, edge)), `${b.id} ${t}`).toBe(true);
    }
  });

  it('no tile is claimed twice and the block missions are the checked milestones list', () => {
    const seen = new Set();
    for (const b of files['blocks.json'].blocks) for (const t of b.tiles) { expect(seen.has(t), t).toBe(false); seen.add(t); }
    const ms = JSON.parse(fs.readFileSync(path.join(OUT_DIR, '..', 'milestones.json'), 'utf8')).milestones;
    for (const b of files['blocks.json'].blocks) {
      const want = ms.filter((m) => (m.blocks || []).includes(b.id)).map((m) => m.id).sort();
      expect([...b.missions].sort()).toEqual(want);
      // the sheet text names the same missions as milestones.json (P2-577: the 17 blocks that disagreed are fixed)
      expect([...new Set(b.uses.match(/M\d\d/g) || [])].sort(), `${b.id} uses text`).toEqual(want);
    }
  });

  it('the 15 schedule types carry four slots and a block count; every block uses one (a set uses "set")', () => {
    const s = files['schedules.json'];
    expect(s.types).toHaveLength(15);
    for (const t of s.types) for (const slot of s.slots) expect(t.slots[slot].length).toBeGreaterThan(0);
    expect(s.types.reduce((n, t) => n + t.blocks, 0) + s.sets).toBe(82);
    expect(s.states.map((x) => x.id)).toEqual(['electionNight', 'monsoon']);
  });

  it('the build order gives every block a first act and the schedule table parses', () => {
    const md = fs.readFileSync(path.join(OUT_DIR, '..', '..', 'design', 'map', 'MAP_DESIGN.md'), 'utf8');
    expect(parseActs(md).size).toBe(82);
    expect(() => parseSchedules('## Schedule types\n\n## Interiors')).toThrow();
  });
});

describe('coordinates: one system, north is -Z, nothing mirrored', () => {
  const lm = (n) => files['landmarks.json'].landmarks.find((l) => l.name === n);
  it('India Gate is the origin, the Red Fort is north (-Z), Qutub Minar south-west, Akshardham east', () => {
    expect(lm('India Gate').m).toEqual([0, 0]);
    expect(lm('Red Fort').m[1]).toBeLessThan(-4000);
    expect(lm('Red Fort').m[0]).toBeGreaterThan(0);
    expect(lm('Qutub Minar').m[0]).toBeLessThan(0);
    expect(lm('Qutub Minar').m[1]).toBeGreaterThan(5000);
    expect(lm('Akshardham').m[0]).toBeGreaterThan(4000);
  });
  it('a point and its tile agree: Red Fort sits in tile 4_-20 of the block sheet frame, the flood points keep m = [x, -y]', () => {
    expect(lm('Red Fort').tile).toBe('4_-20');
    for (const p of [...files['hydro.json'].flood, ...files['hydro.json'].danger]) {
      expect(p.m[0]).toBeCloseTo(p.at[0] * 1000, 1);
      expect(p.m[1]).toBeCloseTo(-p.at[1] * 1000, 1);
    }
    expect(tileCorners('2_-20').map((c) => c.join(',')).sort()).toEqual(['0.5,4.75', '0.5,5', '0.75,4.75', '0.75,5']);
  });
  it('the Yamuna side is east: Raj Ghat bank and the danger mark are east of India Gate', () => {
    expect(files['hydro.json'].water.find((p) => p.name === 'Raj Ghat bank').m[0]).toBeGreaterThan(1500);
    expect(files['hydro.json'].danger[0].name).toBe('Loha Pul danger mark');
  });
});

describe('fixtures that must fail (M2) and be listed (M11, M12)', () => {
  const blockIx = (f, id) => f['blocks.json'].blocks.findIndex((b) => b.id === id);
  const fails = (f, text) => expect(run(f).errors.join('\n')).toContain(text);

  it('a block with no anchor fails', () => {
    const f = clone(files); f['blocks.json'].blocks[blockIx(f, 'PD-02')].anchor = '';
    fails(f, 'block PD-02: no anchor');
  });
  it('a block with no purpose, schedule, use or interiors fails', () => {
    for (const field of ['purpose', 'schedule', 'uses', 'interiors']) {
      const f = clone(files); f['blocks.json'].blocks[blockIx(f, 'CP-01')][field] = '';
      fails(f, `block CP-01: no ${field}`);
    }
  });
  it('a walkable block whose schedule is not one of the 15 types fails, and a set must say set', () => {
    let f = clone(files); f['blocks.json'].blocks[blockIx(f, 'PD-02')].schedule = 'set';
    fails(f, 'is not one of the 15 types');
    f = clone(files); f['blocks.json'].blocks[blockIx(f, 'PD-S1')].schedule = 'retail';
    fails(f, 'is not set');
  });
  it('a tile claimed by two blocks fails', () => {
    const f = clone(files); const t = f['blocks.json'].blocks[blockIx(f, 'PD-01')].tiles[0];
    f['blocks.json'].blocks[blockIx(f, 'PD-03')].tiles.push(t);
    fails(f, `tile ${t} is claimed by PD-01 and PD-03`);
  });
  it('a tile outside the edge fails', () => {
    const f = clone(files); f['blocks.json'].blocks[blockIx(f, 'PD-01')].tiles.push('200_200');
    fails(f, 'tile 200_200 is not inside the map edge');
  });
  it('a block with no first act, a bad district or a bad tier fails', () => {
    let f = clone(files); f['blocks.json'].blocks[0].firstAct = null; fails(f, 'no first act');
    f = clone(files); f['blocks.json'].blocks[0].district = 'XX'; fails(f, 'district XX does not match');
    f = clone(files); f['blocks.json'].blocks[0].tier = 'huge'; fails(f, 'is not in the tier table');
  });
  it('a missing block, a missing flood point, a missing sightline or a schedule type fails the signed counts', () => {
    let f = clone(files); f['blocks.json'].blocks.pop(); fails(f, `blocks: 81, ${EXPECT.blocks} expected`);
    f = clone(files); f['hydro.json'].flood.pop(); fails(f, 'flood points: 8, 9 expected');
    f = clone(files); f['landmarks.json'].sightlines.pop(); fails(f, 'sightlines: 9, 10 expected');
    f = clone(files); f['schedules.json'].types.pop(); fails(f, 'schedule types: 14, 15 expected');
  });
  it('a zone, belt, flood point, beat or schedule slot of the wrong shape fails', () => {
    let f = clone(files); f['district_zones.json'].districts.PD.zones[0].rings = [[[0, 0]]]; fails(f, 'rings must be closed lines');
    f = clone(files); f['district_zones.json'].districts.PD.zones[0].block = 'ZZ-99'; fails(f, 'block ZZ-99 is not a block');
    f = clone(files); f['district_zones.json'].districts.PD.belts[0].widthM = -1; fails(f, 'has the wrong shape');
    f = clone(files); f['hydro.json'].flood[0].m = [f['hydro.json'].flood[0].m[0], 2620]; fails(f, 'north is -Z');
    f = clone(files); f['beats.json'].beats[0].at = [99, 99]; fails(f, 'outside the map edge');
    f = clone(files); delete f['schedules.json'].types[0].slots.lateNight; fails(f, 'all four slots need text');
    f = clone(files); f['schedules.json'].states.pop(); fails(f, 'election night and monsoon');
  });
  it('M11: two market blocks with the same trade, prop and activity are listed, not failed', () => {
    const f = clone(files); const bs = f['blocks.json'].blocks;
    const a = bs[blockIx(f, 'PD-02')], b = bs[blockIx(f, 'PD-05')];
    for (const k of ['type', 'anchor', 'activity']) b[k] = a[k];
    const r = run(f);
    expect(r.errors).toEqual([]);
    expect(r.listed.join('\n')).toContain('M11 PD-02 and PD-05');
  });
  it('M12: a district with fewer than three uses is listed, not failed', () => {
    const f = clone(files);
    f['districts.json'].districts.find((d) => d.id === 'CP').uses = ['M02'];
    const r = run(f);
    expect(r.errors).toEqual([]);
    expect(r.listed.join('\n')).toContain('M12 CP');
  });
  it('the real data lists no M11 pair and only the Ridge for M12', () => {
    const r = run(files);
    expect(r.listed.filter((l) => l.startsWith('M11'))).toEqual([]);
    expect(r.listed.filter((l) => l.startsWith('M12')).map((l) => l.split(' ')[1])).toEqual(['RG']);
  });
});
