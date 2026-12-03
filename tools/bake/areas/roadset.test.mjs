// The common road set on disk (P2-957, acceptance 1 to 3): every road class of the lane model has a row in
// harness/data/road_set.json with all 14 kinds, each kind names its Blender lane task and a code kind of the frozen
// blockout list, and every rule cites a dated, licensed photo. Reads files, so it is a data test and not part of the
// pure .ts tests (bake purity, P2-641).
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASS_DEFAULTS } from '../roads/model.ts';
import { ROAD_SET_KINDS, checkRoadSet, roadSetFor } from './roadset.ts';
import { FAMILY_IDS } from './families.ts';

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const doc = read('harness/data/road_set.json');
const codeKinds = read('harness/data/blockout_kinds.json').kinds.map((k) => k.file.replace(/\.gd$/, ''));
const classes = Object.keys(CLASS_DEFAULTS);

describe('common road set on disk', () => {
  it('every road class of the lane model has a row with all 14 kinds (acceptance 3)', () => {
    expect(classes.length).toBeGreaterThanOrEqual(11);
    const missing = classes.filter((c) => !doc.classes[c]);
    expect(missing).toEqual([]);
    for (const c of classes) expect(Object.keys(doc.classes[c].kinds).sort()).toEqual([...ROAD_SET_KINDS].sort());
  });

  it('the file passes every check: tasks, code kinds, photos, licences, numbers (acceptance 1 and 2)', () => {
    expect(checkRoadSet(doc, { classes, codeKinds, families: FAMILY_IDS })).toEqual([]);
    expect(Object.keys(doc.kinds)).toHaveLength(14);
  });

  it('a main road carries lamps, signals and bus stops; a colony street poles and cables; an old city street the tangle', () => {
    const trunk = roadSetFor(doc, 'trunk', { divided: true });
    expect(trunk.lamp.mode).toBe('line');
    expect(trunk.signal.mode).toBe('point');
    expect(trunk.bus_stop.mode).toBe('line');
    expect(trunk.median_fence.mode).toBe('run');
    expect(trunk.electric_pole.mode).toBe('none');
    const res = roadSetFor(doc, 'residential');
    expect(res.electric_pole.mode).toBe('line');
    expect(res.cables.mode).toBe('follow');
    expect(res.signal.mode).toBe('none');
    const lutyens = roadSetFor(doc, 'residential', { family: 'K5' });
    expect(lutyens.electric_pole.mode).toBe('none');
    expect(lutyens.cables.mode).toBe('none');
    const oldCity = roadSetFor(doc, 'living_street', { family: 'K1' });
    expect(oldCity.cables.mode === 'follow' && oldCity.cables.bundles).toBe(4);
  });
});
