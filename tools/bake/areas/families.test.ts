// The district style catalogue (P2-951): a zone's family by its own row over its set's, the counts, and the checks
// that keep families.json sound. The data test on the real files is families.test.mjs.
import { describe, expect, it } from 'vitest';
import { FAMILY_IDS, PIECE_SLOTS, baseColourOk, checkFamilies, countByFamily, familyOfZone, kitGameRows, resolveZones, type FamiliesDoc, type Family } from './families.ts';

const family = (id: string): Family => ({
  name: id,
  desc: 'd',
  sheet: `harness/design/families/${id}.md`,
  kit: { state: 'blockout', asset_set: null, stand_in: ['office'], tasks: [] },
  sizes: { floors: { p10: 2, p50: 3, p90: 4 }, storey_m: 3, ground_storey_m: 3.5, frontage_m: [5, 10], depth_m: [10, 20], setback_m: [0, 2], parapet_m: 1, evidence: 'e' },
  pieces: PIECE_SLOTS.map((slot) => ({ slot, id: `${id.toLowerCase()}_${slot}`, desc: 'p', w_m: [2, 4] as [number, number], h_m: [3, 3.5] as [number, number] })),
  colours: { walls: { cream: 0.6, brick: 0.4 }, trim: ['cream'], evidence: 'e' },
  roof: { type: 'flat', parts: ['tank'] },
  sub_kits_later: [],
});
const palette = { cream: '#e8dcc0', brick: '#8a4a3a', marble: '#f1efe6' };
const zones = [
  { id: 'A/1', set: 'bazaar' },
  { id: 'A/2', set: 'bazaar' },
  { id: 'B/1', set: 'towers' },
  { id: 'B/2', set: 'park' },
];
const doc = (): FamiliesDoc => ({
  version: 1,
  roofTypes: { flat: 'flat' },
  families: Object.fromEntries(FAMILY_IDS.map((k) => [k, family(k)])) as FamiliesDoc['families'],
  setFamily: { bazaar: 'K1', towers: 'K2', park: 'open' },
  zoneFamily: { 'A/2': { family: 'K8', why: 'self built' } },
});

describe('district style catalogue', () => {
  it('a zone takes its own family over its set, and an unknown set has none', () => {
    const d = doc();
    expect(familyOfZone(d, { id: 'A/1', set: 'bazaar' })).toBe('K1');
    expect(familyOfZone(d, { id: 'A/2', set: 'bazaar' })).toBe('K8');
    expect(familyOfZone(d, { id: 'B/2', set: 'park' })).toBe('open');
    expect(familyOfZone(d, { id: 'X/1', set: 'nowhere' })).toBeNull();
    expect(() => resolveZones(d, [{ id: 'X/1', set: 'nowhere' }])).toThrow(/no family/);
  });

  it('counts every family and open, zeros included', () => {
    const c = countByFamily(resolveZones(doc(), zones));
    expect(c).toMatchObject({ K1: 1, K2: 1, K8: 1, open: 1, K9: 0 });
    expect(Object.keys(c)).toHaveLength(10);
  });

  it('a sound catalogue has no problems', () => {
    expect(checkFamilies(doc(), zones, palette)).toEqual([]);
  });

  it('finds a missing set, a bad override, a short piece list, a stray colour and an unknown roof', () => {
    const d = doc();
    delete (d.setFamily as Record<string, string>).towers;
    d.zoneFamily['B/2'] = { family: 'K3', why: 'x' };
    d.zoneFamily['Q/9'] = { family: 'K1', why: 'x' };
    d.families.K2.pieces = d.families.K2.pieces.slice(0, 7);
    d.families.K3.colours.walls = { marble: 1 };
    d.families.K4.colours.trim = ['teal'];
    d.families.K5.roof.type = 'dome';
    const p = checkFamilies(d, zones, palette).join('\n');
    expect(p).toMatch(/set towers has no family/);
    expect(p).toMatch(/B\/2: an override never turns open land built/);
    expect(p).toMatch(/zoneFamily Q\/9 is not a zone/);
    expect(p).toMatch(/K2: 7 pieces, want 8/);
    expect(p).toMatch(/K2: no piece for slot entry/);
    expect(p).toMatch(/K3: colour marble #f1efe6 is outside the base colour range/);
    expect(p).toMatch(/K4: colour teal is not a palette word/);
    expect(p).toMatch(/K5: roof type dome is not in roofTypes/);
  });

  it('the base colour range is 30 to 240 sRGB a channel', () => {
    expect(baseColourOk('#e8dcc0')).toBe(true);
    expect(baseColourOk('#f1efe6')).toBe(false);
    expect(baseColourOk('#1e1e1e')).toBe(true);
    expect(baseColourOk('#1d4050')).toBe(false);
    expect(baseColourOk('red')).toBe(false);
  });
});

describe('the game kit rows (P2-959)', () => {
  const doc = { families: Object.fromEntries(FAMILY_IDS.map((id) => [id, family(id)])) } as Pick<FamiliesDoc, 'families'>;
  it('carries every family with its state, stand-ins, storeys, slot pieces and wall swatches', () => {
    const g = kitGameRows(doc, palette);
    expect(Object.keys(g.families)).toEqual([...FAMILY_IDS]);
    const k2 = g.families.K2!;
    expect(k2.state).toBe('blockout');
    expect(k2.stand_in).toEqual(['office']);
    expect(Object.keys(k2.pieces).sort()).toEqual([...PIECE_SLOTS].sort());
    expect(k2.walls).toEqual([['#e8dcc0', 0.6], ['#8a4a3a', 0.4]]);
  });
  it('a swap from blockout to a made kit is one family row: only that row of the game file changes', () => {
    const before = kitGameRows(doc, palette);
    const swapped = structuredClone(doc);
    swapped.families.K2.kit = { ...swapped.families.K2.kit, state: 'made', asset_set: 'k2_v1' };
    const after = kitGameRows(swapped, palette);
    const changed = FAMILY_IDS.filter((id) => JSON.stringify(before.families[id]) !== JSON.stringify(after.families[id]));
    expect(changed).toEqual(['K2']);
    expect(after.families.K2).toEqual({ ...before.families.K2, state: 'made', asset_set: 'k2_v1' });
  });
});
