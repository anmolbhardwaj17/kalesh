// The common road set reader (P2-957): resolution by class, link, divided and family, and the checks. The data test on
// harness/data/road_set.json is roadset.test.mjs.
import { describe, expect, it } from 'vitest';
import { ROAD_SET_KINDS, checkRoadSet, roadSetFor, type Placement, type RoadSetDoc, type RoadSetKind } from './roadset.ts';

const none: Placement = { mode: 'none', why: 'w' };
const kindsOf = (over: Partial<Record<RoadSetKind, Placement>> = {}): Record<RoadSetKind, Placement> =>
  Object.fromEntries(ROAD_SET_KINDS.map((k) => [k, over[k] ?? none])) as Record<RoadSetKind, Placement>;

const doc = (): RoadSetDoc => ({
  version: 1,
  kinds: Object.fromEntries(ROAD_SET_KINDS.map((k) => [k, { name: k, code_kind: `code_${k}`, blender_task: 'P2-842', state: 'blockout', asset: null, photos: ['p'], desc: 'd' }])) as RoadSetDoc['kinds'],
  photos: { p: { url: 'https://commons.wikimedia.org/wiki/File:P.jpg', title: 'P.jpg', date: '2022-08-30', basis: 'exif', author: 'a', lic: 'CC BY-SA 4.0', place: 'Delhi', delhi: true, shows: [...ROAD_SET_KINDS] } },
  classes: {
    primary: {
      why: 'w',
      kinds: kindsOf({
        lamp: { mode: 'line', every_m: 35, side: 'median_or_alternate', off_kerb_m: 0.6, basis: 'practice', photo: 'p' },
        bus_stop: { mode: 'line', every_m: 500, side: 'alternate', off_kerb_m: 2, basis: 'practice', photo: 'p' },
        median_fence: { mode: 'run', share: 0.7, side: 'median', basis: 'photo', photo: 'p', only: 'divided' },
        signal: { mode: 'point', at: 'junction_arm', count: 1, share: 1, basis: 'photo', photo: 'p', with: ['primary'] },
      }),
    },
    residential: {
      why: 'w',
      kinds: kindsOf({
        electric_pole: { mode: 'line', every_m: 35, side: 'one', off_kerb_m: 0.4, basis: 'practice', photo: 'p' },
        cables: { mode: 'follow', of: 'electric_pole', bundles: 3, basis: 'photo', photo: 'p' },
      }),
    },
  },
  make_order: { tasks: ['P2-842', 'P2-837', 'P2-840', 'P2-852', 'P2-848', 'P2-835', 'P2-867', 'P2-846'], why: 'w' },
  link: { keep: ['lamp', 'signal'], why: 'w' },
  families: {
    K5: { electric_pole: { mode: 'none', why: 'underground' } },
    K1: { bus_stop: { mode: 'none' }, electric_pole: { mode: 'line', every_m: 25, side: 'alternate', off_kerb_m: 0.3, basis: 'photo', photo: 'p', classes: ['primary'] } },
  },
});
const opts = { classes: ['primary', 'residential'], codeKinds: ROAD_SET_KINDS.map((k) => `code_${k}`), families: ['K1', 'K5'] };

describe('road set resolution', () => {
  it('a class row gives every one of the 14 kinds; an unknown class gives null', () => {
    const r = roadSetFor(doc(), 'primary');
    expect(Object.keys(r ?? {}).sort()).toEqual([...ROAD_SET_KINDS].sort());
    expect(r?.lamp.mode).toBe('line');
    expect(roadSetFor(doc(), 'track')).toBeNull();
  });

  it('a slip road keeps only the link kinds', () => {
    const r = roadSetFor(doc(), 'primary', { link: true, divided: true });
    expect(r?.lamp.mode).toBe('line');
    expect(r?.signal.mode).toBe('point');
    expect(r?.bus_stop.mode).toBe('none');
    expect(r?.median_fence.mode).toBe('none');
  });

  it('a divided-only kind stands only on a road with a median', () => {
    expect(roadSetFor(doc(), 'primary', { divided: true })?.median_fence.mode).toBe('run');
    expect(roadSetFor(doc(), 'primary', { divided: false })?.median_fence.mode).toBe('none');
  });

  it('a family none wins; a family entry without classes never turns a none on; with classes it applies only there', () => {
    expect(roadSetFor(doc(), 'residential', { family: 'K5' })?.electric_pole.mode).toBe('none');
    // the cables follow the poles away
    expect(roadSetFor(doc(), 'residential', { family: 'K5' })?.cables.mode).toBe('none');
    expect(roadSetFor(doc(), 'residential', { family: 'K1' })?.cables.mode).toBe('follow');
    expect(roadSetFor(doc(), 'primary', { family: 'K1' })?.bus_stop.mode).toBe('none');
    const k1p = roadSetFor(doc(), 'primary', { family: 'K1' })?.electric_pole;
    expect(k1p?.mode === 'line' && k1p.every_m).toBe(25);
    expect(k1p && 'classes' in k1p).toBe(false);
    // K1's pole rule names only primary: residential keeps its own 35 m
    const k1r = roadSetFor(doc(), 'residential', { family: 'K1' })?.electric_pole;
    expect(k1r?.mode === 'line' && k1r.every_m).toBe(35);
    expect(roadSetFor(doc(), 'residential', { family: 'K9' })?.electric_pole.mode).toBe('line');
  });
});

describe('road set checks', () => {
  it('a sound file has no problems', () => {
    expect(checkRoadSet(doc(), opts)).toEqual([]);
  });

  it('finds a class without a row, a missing kind, a bad task, an unknown code kind and a bad licence', () => {
    const d = doc();
    delete (d.classes.residential!.kinds as Partial<Record<RoadSetKind, Placement>>).bin;
    d.kinds.lamp.blender_task = 'P2-999' as RoadSetDoc['kinds']['lamp']['blender_task'];
    d.kinds.cone.code_kind = 'nothing';
    d.make_order.tasks = ['P2-842'];
    d.photos.p!.lic = 'All rights reserved' as RoadSetDoc['photos']['p']['lic'];
    const out = checkRoadSet(d, { ...opts, classes: [...opts.classes, 'tertiary'] });
    expect(out).toContain('class tertiary: no row');
    expect(out).toContain('class residential: no entry for bin');
    expect(out.some((s) => s.startsWith('kind lamp: blender_task'))).toBe(true);
    expect(out.some((s) => s.startsWith('kind cone: code kind nothing'))).toBe(true);
    expect(out.some((s) => s.startsWith('photo p: licence'))).toBe(true);
    expect(out.some((s) => s.startsWith('make_order: must list'))).toBe(true);
  });

  it('finds bad numbers, a placement with no photo or basis, and a follow of a kind the class lacks', () => {
    const d = doc();
    d.classes.primary!.kinds.lamp = { mode: 'line', every_m: 0, side: 'both', off_kerb_m: 0.5, basis: 'practice', photo: 'p' };
    d.classes.primary!.kinds.bin = { mode: 'line', every_m: 80, side: 'both', off_kerb_m: 0.5 };
    d.classes.primary!.kinds.cables = { mode: 'follow', of: 'electric_pole', bundles: 2, basis: 'photo', photo: 'p' };
    const out = checkRoadSet(d, opts);
    expect(out.some((s) => s.startsWith('class primary lamp: every_m 0'))).toBe(true);
    expect(out).toContain('class primary bin: no basis');
    expect(out).toContain('class primary bin: no photo');
    expect(out).toContain('class primary cables: follows electric_pole, which this class does not place');
  });
});
