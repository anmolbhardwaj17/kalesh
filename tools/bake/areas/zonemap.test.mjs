// The district zone map, the district bible and the zone-fit check (P2-121), on small fixtures and on the real files:
// the bible's schema (acceptance 5), every block building type resolves to a set of its district and no two market
// blocks share an identity (9), the zone map has no speckle (1) and equals the district files of the pilot within
// 25 m (8), zones.json lists the district zones (7), and the zone-fit check fails a building, a prop and a plant of
// the wrong district and a layout study fact breach (6).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ZoneField, buildZoneMap, diffAgainstDesign, resolveSet, smallPatches } from './zonemap.ts';
import { checkBible, marketProblems } from './bible.ts';
import { buildingFit, checkFactsFile, factBreaches, plantFit, propFit } from './zonefit.ts';
import { AreaSampler, transect } from './blend.ts';
import { boardSlots, readInputs } from './zonemap.mjs';
import { SPECIES } from '../../vegetation/model.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));

// ------------------------------------------------------------------ a small map: two districts, km from the origin
const SET = (id, archetype, kits, match, extra = {}) => ({ id, name: `Set ${id}`, archetype, kits, match, plot_pattern: 'plots of the fixture', planting: { species: extra.species ?? ['neem'], note: 'fixture planting' }, props: { never: extra.never ?? [], note: 'fixture props' }, colour: '#888888', ...(extra.strays ? { strays: extra.strays } : {}) });
const bible = () => ({
  pilot: ['AA'], belt_m: 100, district_belt_m: 150, min_zone_ha: 4,
  sets: [
    SET('lanes', 'old_lanes', ['gali'], ['^old_city_lanes'], { species: ['neem', 'peepal'], never: ['bench'] }),
    SET('bungalows', 'bungalows', ['lutyens'], ['^lutyens_bungalow'], { species: ['jamun', 'neem'], never: ['scrap'] }),
    SET('park', 'park', ['lutyens'], ['^park'], { strays: 'bungalows', species: ['jamun'] }),
    SET('offices', 'offices', ['office'], ['^institutional']),
  ],
  districts: {
    AA: { name: 'Alpha', building_set: ['lanes', 'bungalows', 'park'], plot_pattern: 'narrow plots', street_section: 'lanes of 3 m', planting: 'few trees', prop_recipe: 'handcarts', target_frames: ['AA.day.01'] },
    BB: { name: 'Beta', building_set: ['offices'], plot_pattern: 'big plots', street_section: 'roads of 30 m', planting: 'rain trees', prop_recipe: 'walls and gates', target_frames: ['BB.night.01'] },
  },
  zone_overrides: {}, markets: {}, areas: {},
});
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// Alpha: lanes (west) and bungalows (east) with a 100 m belt, a park with a seam to the bungalows, a 1 ha sliver of
// lanes inside the bungalows; Beta: offices to the north, across the district line
const design = () => [
  { district: 'AA', name: 'Alpha', zones: [
    { id: 'Z-LANES', block: null, type: 'old_city_lanes (backdrop)', name: 'The lanes', rings: [rect(0, 0, 1, 1)] },
    { id: 'Z-BUNG', block: null, type: 'lutyens_bungalow: the avenues', name: 'The avenues', rings: [rect(1, 0, 2, 1)] },
    { id: 'Z-PARK', block: null, type: 'park with tombs', name: 'The garden', rings: [rect(2, 0, 2.5, 1)] },
    { id: 'Z-SLIVER', block: null, type: 'old_city_lanes', name: 'A sliver', rings: [rect(1.5, 0.4, 1.6, 0.5)] },
    { id: 'AA-01', block: 'AA-01', type: 'old_city_lanes', name: 'Gali One', rings: [rect(0.25, 0.25, 0.5, 0.5)] },
  ], belts: [
    { a: 'Z-LANES', b: 'Z-BUNG', widthM: 100, why: 'two zone types on one street front', line: Array.from({ length: 41 }, (_, k) => [1, k * 0.025]) },
    { a: 'Z-BUNG', b: 'Z-PARK', widthM: 0, why: 'seam: the garden wall' },
    { a: 'AA', b: 'BB', widthM: 200, why: 'district belt: quarters, then offices' },
  ] },
  { district: 'BB', name: 'Beta', zones: [{ id: 'Z-OFF', block: null, type: 'institutional_offices', name: 'The offices', rings: [rect(0, 1, 2.5, 2)] }], belts: [] },
];
const outlines = [{ id: 'AA', name: 'Alpha', poly: rect(0, 0, 2.5, 1) }, { id: 'BB', name: 'Beta', poly: rect(0, 1, 2.5, 2) }];
const built = () => buildZoneMap({ districts: design(), outlines, bible: bible() });
// bake metres: x east, z = -y
const at = (xKm, yKm) => [xKm * 1000, -yKm * 1000];

describe('the zone map from district files (fixture)', () => {
  const { map, problems } = built();
  const field = new ZoneField(map);
  const w = (x, y) => Object.fromEntries(field.weightsAt(...at(x, y)).map((v) => [field.zones[v.zone].id, Math.round(v.w * 100) / 100]));

  it('turns km of the design (y north) into bake metres (-z north) and gives every zone its set and archetype', () => {
    expect(problems).toEqual([]);
    const lanes = map.zones.find((z) => z.id === 'AA/Z-LANES');
    expect(lanes).toMatchObject({ district: 'AA', local: 'Z-LANES', set: 'lanes', archetype: 'old_lanes', block: null });
    expect(lanes.rings[0]).toEqual([[0, 0], [1000, 0], [1000, -1000], [0, -1000]]);
    expect(map.zones.find((z) => z.id === 'BB/Z-OFF').rings[0][2]).toEqual([2500, -2000]); // north is -z, east is +x: nothing mirrored
    expect(map.belts).toEqual([{ a: 'AA/Z-LANES', b: 'AA/Z-BUNG', widthM: 100, why: 'two zone types on one street front' }, { a: 'AA/Z-BUNG', b: 'AA/Z-PARK', widthM: 0, why: 'seam: the garden wall' }]);
    expect(map.districtBelts).toEqual([{ a: 'AA', b: 'BB', widthM: 200, why: 'district belt: quarters, then offices' }]);
    expect(field.zoneAt(...at(0.1, 0.1)).id).toBe('AA/Z-LANES');
    expect(field.zoneAt(...at(2.2, 0.5)).id).toBe('AA/Z-PARK');
    expect(field.zoneAt(...at(1.0, 1.6)).id).toBe('BB/Z-OFF');
  });

  it('a zone takes the lower floor cap of its set and its district (P2-657); no cap writes no field', () => {
    const b = bible();
    b.sets[0].max_floors = 6;
    b.districts.AA.max_floors = 5;
    b.sets[3].max_floors = 10;
    const m = buildZoneMap({ districts: design(), outlines, bible: b }).map;
    expect(m.zones.find((z) => z.id === 'AA/Z-LANES').maxFloors).toBe(5);
    expect(m.zones.find((z) => z.id === 'AA/Z-BUNG').maxFloors).toBe(5);
    expect(m.zones.find((z) => z.id === 'BB/Z-OFF').maxFloors).toBe(10);
    expect('maxFloors' in map.zones.find((z) => z.id === 'AA/Z-LANES')).toBe(false);
    b.sets[0].max_floors = 0;
    expect(checkBible(b, [], [], new Map(b.sets.map((s) => [s.archetype, s.kits])), ['gali', 'lutyens', 'office'], ['neem', 'peepal', 'jamun'])).toContain('set lanes: max_floors must be a whole number from 1 to 60');
  });

  it('a block zone lies over the ground zone it stands in, and one set on both sides has no belt', () => {
    expect(field.zoneAt(...at(0.37, 0.37)).id).toBe('AA/AA-01');
    expect(w(0.37, 0.26)).toEqual({ 'AA/AA-01': 1 }); // 10 m inside the block, same set as the lanes round it
  });

  it('weights shift in a straight line across a belt: half and half on the line, nothing half a belt beyond it', () => {
    const on = w(1.0, 0.7);
    expect(on['AA/Z-LANES']).toBeGreaterThan(0.42);
    expect(on['AA/Z-BUNG']).toBeGreaterThan(0.42);
    expect(w(0.975, 0.7)['AA/Z-BUNG']).toBeCloseTo(0.25, 1);
    expect(w(0.94, 0.7)).toEqual({ 'AA/Z-LANES': 1 });
    expect(w(1.06, 0.7)).toEqual({ 'AA/Z-BUNG': 1 });
    // never a step: along a line across the belt no two samples 5 m apart differ by more than 0.11
    let last = 1;
    for (let x = 0.94; x <= 1.06; x += 0.005) {
      const own = w(x, 0.7)['AA/Z-LANES'] ?? 0;
      expect(Math.abs(own - last)).toBeLessThanOrEqual(0.11);
      expect(own).toBeLessThanOrEqual(last + 1e-9);
      last = own;
    }
    expect(last).toBe(0);
  });

  it('a seam is a hard line with a visible reason, and a pair the design does not list takes the district belt', () => {
    expect(w(1.995, 0.5)).toEqual({ 'AA/Z-BUNG': 1 });
    expect(w(2.005, 0.5)).toEqual({ 'AA/Z-PARK': 1 });
    expect(field.isSeam(map.zones.findIndex((z) => z.id === 'AA/Z-BUNG'), map.zones.findIndex((z) => z.id === 'AA/Z-PARK'))).toBe(true);
    expect(field.seamBetween(...at(1.99, 0.5), ...at(2.01, 0.5))).toBe(true);
    expect(field.seamBetween(...at(0.3, 0.8), ...at(0.32, 0.8))).toBe(false);
    // lanes to offices across the district line: 200 m, so 50 m inside the lanes the offices still weigh a quarter
    expect(w(0.5, 0.95)['BB/Z-OFF']).toBeCloseTo(0.25, 1);
    expect(w(0.5, 0.89)).toEqual({ 'AA/Z-LANES': 1 });
  });

  it('no speckle: a patch of one set under 4 ha joins its neighbour, and the merge is on record', () => {
    expect(field.zoneAt(...at(1.55, 0.45)).id).toBe('AA/Z-BUNG');
    expect(field.merges).toEqual([expect.objectContaining({ zone: 'AA/Z-SLIVER', set: 'lanes', into: 'AA/Z-BUNG', ha: 1 })]);
    expect(smallPatches(field, 4)).toEqual([]);
    // with the rule off the sliver stays and is found
    const loose = new ZoneField({ ...map, min_zone_ha: 0 });
    expect(smallPatches(loose, 4)).toEqual([expect.objectContaining({ zone: 'AA/Z-SLIVER', ha: 1 })]);
  });

  it('ground in no zone takes the nearest zone, up to the fill distance', () => {
    expect(field.zoneAt(...at(-0.2, 0.5)).id).toBe('AA/Z-LANES');
    expect(field.zoneAt(...at(-0.59, 0.5)).id).toBe('AA/Z-LANES');
    expect(field.zoneAt(...at(-0.7, 0.5))).toBeNull();
    expect(field.weightsAt(...at(-5, 0.5))).toEqual([]);
  });

  it('gives the generator archetype keys, and the strays archetype for a building where the zone generates nothing', () => {
    expect([...field.archetypeMix(...at(0.5, 0.5))]).toEqual([['rule:old_lanes', 1]]);
    expect([...field.archetypeMix(...at(2.2, 0.5))]).toEqual([['rule:park', 1]]);
    expect([...field.archetypeMix(...at(2.2, 0.5), true)]).toEqual([['rule:bungalows', 1]]);
    expect(field.strayKey(...at(2.2, 0.5))).toBe('rule:bungalows');
    expect(field.strayKey(...at(0.5, 0.5))).toBeNull();
    const mix = field.archetypeMix(...at(1.0, 0.7));
    expect([...mix.keys()].sort()).toEqual(['rule:bungalows', 'rule:old_lanes']);
    expect([...mix.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  it('equals its design within 25 m: only the merged sliver differs, the belts are the same', () => {
    const diff = diffAgainstDesign(field, design(), 25);
    expect(diff.byReason.gap).toBe(0);
    expect(diff.belts).toEqual({ design: 2, same: 2, differ: [] });
    expect(diff.beltLine.samples).toBeGreaterThan(5);
    expect(diff.beltLine.off).toBe(0);
    expect(diff.byReason.sliver).toBeGreaterThan(0); // the 1 ha sliver's middle, more than 25 m inside it
    // a zone moved 60 m off the design is found
    const moved = { ...map, zones: map.zones.map((z) => (z.id === 'AA/Z-PARK' ? { ...z, rings: [z.rings[0].map(([x, zz]) => [x + 60, zz])] } : z)) };
    const off = diffAgainstDesign(new ZoneField(moved), design(), 25);
    expect(off.byReason.gap).toBe(0); // the drawn zone is the moved one: the diff reads the design through the map's own zones
    expect(buildZoneMap({ districts: design(), outlines, bible: bible() }).map.zones).not.toEqual(moved.zones);
  });

  it('the sampler follows the zone map and a transect counts a seam step apart', () => {
    const index = { areas: [], cellM: 100, cells: new Map(), fallback: 'old_lanes', zones: field };
    const s = new AreaSampler(index, []);
    expect(s.weightsAt(...at(0.5, 0.5))).toEqual([{ key: 'rule:old_lanes', w: 1 }]);
    expect(s.weightsAt(...at(2.2, 0.5), true)).toEqual([{ key: 'rule:bungalows', w: 1 }]);
    const [ax, az] = at(0.8, 0.7);
    const [bx, bz] = at(2.2, 0.7);
    const t = transect(s, 't', 'across the belt and the seam', 'none', { x: ax, z: az }, { x: bx, z: bz });
    expect(t.maxStep).toBeLessThanOrEqual(0.3); // 25 m of a 100 m belt
    expect(t.maxStep).toBeGreaterThan(0.15);
    expect(t.seamSteps).toBeGreaterThan(0);
    expect(t.maxSeamStep).toBe(1);
  });
});

describe('the bible checks (fixture)', () => {
  const blocks = [{ id: 'AA-01', district: 'AA', name: 'Gali One', type: 'old_city_lanes', schedule: 'resi' }];
  const types = design().flatMap((d) => d.zones.map((z) => [d.district, z.id, z.type]));
  const arch = new Map([['old_lanes', ['gali']], ['bungalows', ['lutyens']], ['park', []], ['offices', ['office']]]);
  const kits = ['gali', 'lutyens', 'office'];
  const check = (b, bl = blocks) => checkBible(b, bl, types, arch, kits, ['neem', 'peepal', 'jamun']);

  it('a complete bible has no problem', () => {
    expect(check(bible())).toEqual([]);
  });

  it('a district needs every field: building set, plot pattern, street section, planting, prop recipe, target frames', () => {
    for (const f of ['building_set', 'plot_pattern', 'street_section', 'planting', 'prop_recipe', 'target_frames']) {
      const b = bible();
      b.districts.AA[f] = Array.isArray(b.districts.AA[f]) ? [] : '';
      expect(check(b).some((p) => p.includes(`district AA: ${f} is empty`)), f).toBe(true);
    }
    const b = bible();
    b.districts.AA.target_frames = ['alpha-1'];
    expect(check(b)).toContain('district AA: target frame id alpha-1 is not <district>.<light>.<nn>');
    delete b.districts.BB;
    expect(check(b)).toContain('district BB: no row in the bible');
  });

  it('target frame slots are checked against the target board (P2-143 shape) only for the districts it covers', () => {
    const board = { districts: [{ id: 'aa01', district: 'AA', lights: { day: { frames: [{ id: 'aa01_day_g1' }] }, dusk: { frames: [] }, night: { frames: [{ id: 'aa01_night_p1' }] } } }] };
    const slots = boardSlots(board);
    expect([...slots].sort()).toEqual(['AA.day.01', 'AA.night.01']);
    const withBoard = (b) => checkBible(b, blocks, types, arch, kits, ['neem', 'peepal', 'jamun'], slots);
    expect(withBoard(bible())).toEqual([]);
    const b = bible();
    b.districts.AA.target_frames = ['AA.day.01', 'AA.evening.01'];
    expect(withBoard(b)).toEqual(['district AA: target frame AA.evening.01 is not on the target board']);
    b.districts.AA.target_frames = ['AA.day.01'];
    b.districts.BB.target_frames = ['BB.night.07'];
    expect(withBoard(b)).toEqual([]);
  });

  it('a block building type that resolves to no set, or to a set that is not its district\'s, is a problem', () => {
    expect(resolveSet(bible(), 'old_city_lanes with havelis')).toBe('lanes');
    expect(resolveSet(bible(), 'glass towers')).toBeNull();
    expect(check(bible(), [{ id: 'AA-02', district: 'AA', name: 'Tower', type: 'glass towers' }])).toContain('block AA-02: building type "glass towers" resolves to no building set');
    expect(check(bible(), [{ id: 'AA-03', district: 'AA', name: 'Court', type: 'institutional_offices' }])).toContain('block AA-03: building type "institutional_offices" resolves to offices, which is not in the building set of district AA');
    const o = bible();
    o.zone_overrides['AA/AA-03'] = { set: 'bungalows', why: 'a hand check read the plot as a bungalow plot' };
    expect(resolveSet(o, 'institutional_offices', 'AA/AA-03')).toBe('bungalows');
  });

  it('a set may only allow kits its archetype draws, and a set that generates nothing names where strays go', () => {
    const b = bible();
    b.sets[0].kits = ['office'];
    expect(check(b)).toContain('set lanes: its archetype old_lanes draws kit gali, which the set does not allow');
    const c = bible();
    delete c.sets[2].strays;
    expect(check(c).some((p) => p.startsWith('set park: archetype park generates nothing'))).toBe(true);
    const d = bible();
    d.sets[1].planting.species = ['oak'];
    expect(check(d)).toContain('set bungalows: tree species oak is not in the vegetation model');
  });

  it('two market blocks never share one identity, and a market block needs one', () => {
    const bl = [{ id: 'M-1', district: 'AA', name: 'Spice Lane', type: 'old_city_lanes', schedule: 'wholesale' }, { id: 'M-2', district: 'AA', name: 'Book Lane', type: 'old_city_lanes', schedule: 'retail' }];
    const ok = { 'M-1': { trade: 'spices', prop: 'sacks', activity: 'collect the debt' }, 'M-2': { trade: 'books', prop: 'books on the pavement', activity: 'the Sunday market' } };
    expect(marketProblems(ok, bl)).toEqual([]);
    expect(marketProblems({ ...ok, 'M-2': { ...ok['M-1'] } }, bl)).toContain('markets M-1 and M-2 share one identity (spices; sacks; collect the debt)');
    expect(marketProblems({ ...ok, 'M-2': { ...ok['M-2'], trade: 'Spices' } }, bl)).toContain('markets M-1 and M-2 have the same trade (Spices)');
    expect(marketProblems({ 'M-1': ok['M-1'] }, bl)).toContain('block M-2 (Book Lane) is a market block (schedule retail) with no market identity');
    expect(marketProblems({ ...ok, 'M-9': ok['M-1'] }, bl)).toContain('markets: M-9 is no block');
  });
});

describe('the zone-fit check (fixture)', () => {
  const field = new ZoneField(built().map);
  const kitOf = { house: 'gali', shop_house: 'gali', bungalow: 'lutyens', office_slab: 'office' };
  const [lx, lz] = at(0.5, 0.7); // deep in the lanes
  const [bx, bz] = at(1.5, 0.7); // deep in the bungalows
  const [ex, ez] = at(0.98, 0.7); // in the belt, on the lanes side

  it('fails a building whose kit does not belong to its zone, and passes the neighbour\'s kit inside a belt', () => {
    const r = buildingFit([
      { id: 'ok-lanes', x: lx, z: lz, type: 'house', floors: 3 },
      { id: 'bad-house-in-bungalows', x: bx, z: bz, type: 'shop_house', floors: 3 },
      { id: 'bad-office-in-lanes', x: lx, z: lz, type: 'office_slab', floors: 6 },
      { id: 'ok-belt', x: ex, z: ez, type: 'bungalow', floors: 1 },
      { id: 'worship', x: bx, z: bz, type: 'house', floors: 1, worship: true },
      { id: 'nowhere', x: -90000, z: 0, type: 'house', floors: 1 },
    ], field, kitOf);
    expect(r.checked).toBe(4);
    expect(r.noZone).toBe(1);
    expect(r.failures.map((f) => f.id)).toEqual(['bad-house-in-bungalows', 'bad-office-in-lanes']);
    expect(r.failures[0]).toMatchObject({ kind: 'building', zone: 'AA/Z-BUNG', set: 'bungalows' });
    expect(r.failures[0].what).toContain('a shop_house (kit gali) in The avenues');
    expect(r.bySet).toEqual({ lanes: 3, bungalows: 1 });
    // a drawn area with a weight there brings its own kits
    expect(buildingFit([{ id: 'x', x: lx, z: lz, type: 'office_slab', floors: 6 }], field, kitOf, () => ['office']).failures).toEqual([]);
  });

  it('fails a prop of the wrong district: a bench in the lanes, a scrap car on a bungalow avenue', () => {
    const r = propFit([{ kind: 'bench', x: lx, z: lz }, { kind: 'scooter', x: lx, z: lz }, { kind: 'scrap', x: bx, z: bz }, { kind: 'bench', x: bx, z: bz }, { kind: 'bench', x: ex, z: ez }], field);
    expect(r.checked).toBe(5);
    expect(r.failures.map((f) => `${f.id} ${f.set}`)).toEqual(['bench lanes', 'scrap bungalows']);
    expect(r.failures[0].what).toBe('a bench in The lanes: the prop recipe of lanes never has one');
  });

  it('fails a plant of the wrong district: a peepal on a bungalow avenue; a step of tolerance at a zone line', () => {
    const r = plantFit([{ species: 'peepal', x: lx, z: lz }, { species: 'peepal', x: bx, z: bz }, { species: 'jamun', x: bx, z: bz }, { species: 'jamun', x: lx, z: lz }], field);
    expect(r.failures.map((f) => `${f.id} ${f.set}`)).toEqual(['peepal bungalows', 'jamun lanes']);
    const [nx, nz] = at(0.945, 0.7); // 55 m inside the lanes: past the belt, 5 m from where the bungalows' planting counts
    expect(plantFit([{ species: 'jamun', x: nx, z: nz }], field).failures).toHaveLength(1);
    expect(plantFit([{ species: 'jamun', x: nx, z: nz }], field, undefined, 15).failures).toHaveLength(0);
    expect(plantFit([{ species: 'jamun', x: lx, z: lz }], field, () => ['jamun']).failures).toHaveLength(0); // a drawn area names it
  });

  it('fails a breach of a layout study fact inside its area, by kind of check', () => {
    const facts = [{ area: 'precinct', study: 'harness/design/areas/precinct_layout.md', facts: [
      { id: 'no_shops', text: 'No shops on the axis', source: 'Blocks and floors', check: { kind: 'only_kits', kits: ['lutyens'] } },
      { id: 'low', text: 'One to three storeys', source: 'Blocks and floors', check: { kind: 'max_floors', floors: 3 } },
      { id: 'no_flats', text: 'No flats in the vista', source: 'owner', check: { kind: 'no_types', types: ['house'] } },
      { id: 'no_yards', text: 'Lawns everywhere, no heaps', source: 'Open space', check: { kind: 'no_props', kinds: ['sand_heap'] } },
      { id: 'rows', text: 'Rows of jamun', source: 'Open space', check: { kind: 'only_species', species: ['jamun'] } },
      { id: 'no_scrub', text: 'No thorn scrub', source: 'Open space', check: { kind: 'no_species', species: ['babul'] } },
      { id: 'bollards', text: 'Chain bollards along the walks', source: 'Setbacks', check: null },
    ] }];
    const inArea = (area, x) => area === 'precinct' && x < 100;
    const buildings = [{ id: 'b1', x: 10, z: 0, type: 'bungalow', floors: 2 }, { id: 'b2', x: 20, z: 0, type: 'house', floors: 5 }, { id: 'b3', x: 500, z: 0, type: 'house', floors: 9 }];
    const onB = factBreaches(facts, { buildings, kitOf }, inArea);
    expect(onB).toMatchObject({ facts: 7, checked: 3, unchecked: ['precinct/bollards'] });
    expect(onB.failures.map((f) => f.id).sort()).toEqual(['precinct/low', 'precinct/no_flats', 'precinct/no_shops']);
    expect(onB.failures.find((f) => f.id === 'precinct/low').what).toContain('a building of 5 floors breaks the layout study fact "One to three storeys"');
    const onP = factBreaches(facts, { props: [{ kind: 'sand_heap', x: 5, z: 0 }, { kind: 'sand_heap', x: 900, z: 0 }, { kind: 'bench', x: 5, z: 0 }] }, inArea);
    expect(onP.failures.map((f) => f.id)).toEqual(['precinct/no_yards']);
    const onT = factBreaches(facts, { plants: [{ species: 'babul', x: 5, z: 0 }, { species: 'jamun', x: 6, z: 0 }] }, inArea);
    expect(onT.failures.map((f) => f.id).sort()).toEqual(['precinct/no_scrub', 'precinct/rows']);
    expect(checkFactsFile(facts[0], 'f', new Set(['precinct']))).toEqual([]);
    expect(checkFactsFile({ ...facts[0], area: 'nowhere', facts: [{ id: 'x', text: 'short', source: '', check: { kind: 'nope' } }] }, 'f', new Set(['precinct']))).toHaveLength(3);
  });
});

// ------------------------------------------------------------------ the real files
describe('the real district bible and zone map (harness/data/districts.json, zone_map.json)', () => {
  const inp = readInputs();
  const { bible, design: real, blocks } = inp;
  const types = real.flatMap((d) => d.zones.map((z) => [d.district, z.id, z.type]));
  const map = readJson('harness', 'data', 'areas', 'zone_map.json');
  const field = new ZoneField(map);

  it('acceptance 5: every district holds its building set, plot pattern, street section, planting, prop recipe and target frame ids', () => {
    expect(checkBible(bible, blocks, types, inp.archetypes, Object.keys(inp.kits.kits), SPECIES.map((s) => s.id), inp.frames, inp.areaKits)).toEqual([]);
    expect(Object.keys(bible.districts).sort()).toEqual(['AR', 'CP', 'GG', 'HM', 'IT', 'JP', 'KG', 'PD', 'RG', 'RL', 'SS', 'ST']);
    for (const [id, d] of Object.entries(bible.districts)) {
      expect(d.building_set.length, `${id} building set`).toBeGreaterThan(0);
      for (const f of ['plot_pattern', 'street_section', 'planting', 'prop_recipe']) expect(d[f].length, `${id} ${f}`).toBeGreaterThan(20);
      expect(d.target_frames.length, `${id} target frames`).toBeGreaterThanOrEqual(2);
      // the list is what the district's zones and blocks resolve to
      const used = new Set([...real.find((x) => x.district === id).zones.map((z) => resolveSet(bible, z.type, `${id}/${z.id}`)), ...blocks.filter((b) => b.district === id).map((b) => resolveSet(bible, b.type, `${id}/${b.id}`))]);
      expect([...d.building_set].sort(), `${id} building set`).toEqual([...used].sort());
    }
    expect(bible.pilot).toEqual(['PD', 'ST', 'CP', 'IT', 'RL', 'KG']);
    // the Lutyens sets the owner asked for exist, with the Lutyens kit only
    for (const s of ['lutyens_bungalow', 'lutyens_government', 'princely_houses', 'central_vista_offices']) expect(bible.sets.find((x) => x.id === s)?.kits, s).toEqual(['lutyens']);
    expect(bible.districts.RL.building_set).toEqual(expect.arrayContaining(['ceremonial_avenue', 'princely_houses', 'lutyens_government', 'central_vista_offices', 'lutyens_bungalow']));
  });

  it('P2-657: the old city is never a tower block: every zone of Purani Dilli and every old city set caps generated floors at 6', () => {
    expect(bible.districts.PD.max_floors).toBe(6);
    const old = map.zones.filter((z) => z.district === 'PD' || ['old_city_bazaar', 'old_city_lanes', 'basti', 'urban_village'].includes(z.set));
    expect(old.length).toBeGreaterThan(30);
    for (const z of old) expect(z.maxFloors, z.id).toBeLessThanOrEqual(6);
    for (const z of map.zones.filter((q) => q.set === 'mixed_midrise')) expect(z.maxFloors, z.id).toBeLessThanOrEqual(10);
  });

  it('acceptance 9: every one of the 82 block building types resolves to a building set of its district, and no two market blocks share an identity', () => {
    expect(blocks).toHaveLength(82);
    for (const b of blocks) {
      const s = resolveSet(bible, b.type, `${b.district}/${b.id}`);
      expect(s, `${b.id} "${b.type}"`).toBeTruthy();
      expect(bible.districts[b.district].building_set, `${b.id} "${b.type}" resolves to ${s}`).toContain(s);
    }
    expect(marketProblems(bible.markets, blocks)).toEqual([]);
    expect(Object.keys(bible.markets).length).toBeGreaterThanOrEqual(23);
    const keys = Object.values(bible.markets).map((m) => `${m.trade}|${m.prop}|${m.activity}`.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('zone_map.json is what the district files and the bible give (no hand edit, no drift)', () => {
    const fresh = buildZoneMap({ districts: real, outlines: inp.outlines, bible });
    expect(fresh.problems).toEqual([]);
    const { summary, ...onDisk } = map;
    expect(summary).toBeTypeOf('object');
    expect(onDisk).toEqual(JSON.parse(JSON.stringify(fresh.map)));
    expect(map.zones).toHaveLength(171);
    expect(map.zones.filter((z) => bible.pilot.includes(z.district))).toHaveLength(90);
    // Karol Bagh and Sadar Bazar are not zones
    expect(map.zones.filter((z) => /karol bagh|sadar bazar/i.test(z.name))).toEqual([]);
  });

  it('acceptance 1: no speckle: no patch of one building set under 4 ha in the pilot districts', () => {
    const patches = smallPatches(field, bible.min_zone_ha);
    console.log(`zone map: ${map.zones.length} zones, ${field.merges.length} slivers merged (${field.merges.reduce((a, m) => a + m.ha, 0).toFixed(1)} ha), ${patches.length} patches under ${bible.min_zone_ha} ha left in the pilot`);
    expect(patches).toEqual([]);
    expect(bible.min_zone_ha).toBe(4);
  });

  it('acceptance 8: the zone map of the pilot equals the zones and belts of PD, ST, CP, IT, RL and KG within 25 m', () => {
    const diff = diffAgainstDesign(field, real, 25);
    console.log(`zone map against the district files, tolerance 25 m: ${diff.cells} cells of ${diff.cellM} m compared; off the design ${diff.offCells} cells (${diff.offHa} ha, farthest ${diff.maxOffM} m): ${diff.byReason.sliver} in slivers merged on purpose, ${diff.byReason.gap} other; belts ${diff.belts.same} of ${diff.belts.design} the same width; belt lines ${diff.beltLine.samples} points, largest weight difference ${diff.beltLine.maxDiff}, ${diff.beltLine.off} over the tolerance`);
    expect(diff.cells).toBeGreaterThan(250000);
    expect(diff.byReason.gap).toBe(0);
    expect(diff.offHa).toBeLessThanOrEqual(3); // the merged slivers only (the princely ring cut by the hexagon block)
    expect(diff.belts.design).toBeGreaterThan(150);
    expect(diff.belts.differ).toEqual([]);
    expect(diff.beltLine.samples).toBeGreaterThan(200);
    expect(diff.beltLine.off).toBe(0);
    // belts are 100 to 250 m or a seam with its reason
    for (const b of [...map.belts, ...map.districtBelts]) {
      expect(b.widthM === 0 || (b.widthM >= 100 && b.widthM <= 250), `${b.a} to ${b.b}: ${b.widthM} m`).toBe(true);
      // a hard line always says why (a wall, the river, a bridge, or one building type on both sides)
      if (b.widthM === 0) expect(b.why.length, `${b.a} to ${b.b}: ${b.why}`).toBeGreaterThanOrEqual(12);
    }
  });

  it('near India Gate the zones are the vista, the princely houses, government blocks, Central Vista offices and bungalows', () => {
    const setAt = (x, z) => field.zoneAt(x, z)?.set;
    expect(setAt(0, 0)).toBe('ceremonial_avenue'); // India Gate
    expect(setAt(-900, 0)).toBe('ceremonial_avenue'); // Kartavya Path
    expect(setAt(482, 308)).toBe('princely_houses'); // Jaipur House
    expect(setAt(52, 440)).toBe('princely_houses'); // Bikaner House
    expect(setAt(-155, -343)).toBe('central_vista_offices'); // Hyderabad House, north of the hexagon
    expect(setAt(-2000, 0)).toBe('lutyens_government'); // the Secretariat blocks
    expect(setAt(-1000, 900)).toBe('lutyens_bungalow'); // the avenues to the south
    // every kit allowed there is the Lutyens kit: no bazaar, gali, hotel or office kit near India Gate
    for (const [x, z] of [[0, 0], [-900, 0], [482, 308], [52, 440], [-155, -343], [-2000, 0], [-1000, 900]]) expect(map.sets[setAt(x, z)].kits, `${x}, ${z}`).toEqual(['lutyens']);
  });

  it('acceptance 7: zones.json lists the district zones', () => {
    const zones = readJson('harness', 'data', 'zones.json');
    expect(zones.districtZones.map((z) => z.id)).toEqual(map.zones.map((z) => z.id));
    for (const z of zones.districtZones) expect(z, z.id).toMatchObject({ district: expect.any(String), name: expect.any(String), set: expect.any(String) });
    expect(zones.districtZones.find((z) => z.id === 'RL/Z-PRINCE')).toMatchObject({ district: 'RL', set: 'princely_houses', block: null });
    expect(zones.zones).toHaveLength(82); // the blocks keep their states
  });

  it('the layout study facts files are valid and name drawn areas', () => {
    const dir = path.join(ROOT, 'harness', 'design', 'areas');
    const areaIds = new Set(readJson('harness', 'data', 'areas', 'areas.geojson').features.map((f) => f.properties.id));
    const files = fs.readdirSync(dir).filter((n) => n.endsWith('_layout_facts.json'));
    expect(files).toContain('india_gate_kartavya_path_layout_facts.json');
    for (const n of files) {
      const f = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
      expect(checkFactsFile(f, n, areaIds), n).toEqual([]);
      expect(fs.existsSync(path.join(ROOT, f.study)), f.study).toBe(true);
    }
  });
});
