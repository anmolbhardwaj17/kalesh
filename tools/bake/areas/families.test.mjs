// The district style catalogue on disk (P2-951, acceptance 1 and 3): every set of harness/data/zones.json
// districtZones maps to a kit family or to open, every zone has exactly one, and the resolved table and counts that
// families.json stores (written by families.mjs --write) match. Reads files, so it is a data test and not part of the
// pure .ts tests (bake purity, P2-641).
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAMILY_IDS, OPEN, checkFamilies, countByFamily, familyOfZone, resolveZones } from './families.ts';

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const doc = read('harness/data/areas/families.json');
const zones = Object.values(read('harness/data/zones.json').districtZones).map((z) => ({ id: z.id, set: z.set }));
const palette = read('harness/data/areas/palette.json');
const valid = new Set([...FAMILY_IDS, OPEN]);

describe('district style catalogue on disk', () => {
  it('every districtZones set maps to a family K1 to K9 or to open (acceptance 3)', () => {
    const sets = [...new Set(zones.map((z) => z.set))];
    expect(sets.length).toBeGreaterThan(20);
    const unmapped = sets.filter((s) => !valid.has(doc.setFamily[s]));
    expect(unmapped).toEqual([]);
  });

  it('every zone resolves to exactly one family, and the stored table and counts match (acceptance 1)', () => {
    expect(zones.length).toBe(171);
    const resolved = resolveZones(doc, zones);
    for (const z of zones) expect(valid.has(familyOfZone(doc, z))).toBe(true);
    expect(Object.keys(resolved).length).toBe(new Set(zones.map((z) => z.id)).size);
    expect(doc.zones).toEqual(resolved);
    const counts = countByFamily(resolved);
    expect(doc.counts).toEqual(counts);
    expect(counts[OPEN]).toBe(37);
    expect(FAMILY_IDS.reduce((a, k) => a + counts[k], 0)).toBe(134);
    for (const k of FAMILY_IDS) expect(counts[k]).toBeGreaterThan(0);
  });

  it('the catalogue is sound: 8 pieces, palette colours in range, a known roof and a sheet per family (acceptance 2)', () => {
    expect(checkFamilies(doc, zones, palette)).toEqual([]);
    for (const k of FAMILY_IDS) expect(fs.existsSync(doc.families[k].sheet)).toBe(true);
  });
});
