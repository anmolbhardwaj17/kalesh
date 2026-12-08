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

  it('a family board has at least 8 dated photos with licence and Commons page, kept per piece in reality_refs (P2-975)', () => {
    const refs = read('harness/data/reality_refs.json').refs;
    const boards = FAMILY_IDS.filter((k) => doc.families[k].board);
    for (const k of ['K1', 'K2', 'K3', 'K4', 'K5', 'K7', 'K8', 'K9']) expect(boards).toContain(k);
    for (const k of boards) {
      const text = fs.readFileSync(doc.families[k].board, 'utf8');
      // photo rows: | K5-01 | 2022-08-16 | CC BY-SA 4.0 | author | what | https://commons.wikimedia.org/wiki/File:... |
      const rows = text.split('\n').filter((l) => new RegExp(`^\\| ${k}-\\d\\d \\| (20(19|2\\d))`).test(l));
      expect(rows.length).toBeGreaterThanOrEqual(8);
      for (const r of rows) {
        expect(r).toMatch(/\| (CC0|CC BY 4\.0|CC BY 3\.0|CC BY-SA 4\.0|CC BY 2\.0|GODL-India) \|/);
        expect(r).toMatch(/\| https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+ \|$/);
      }
      expect(text).toMatch(/## Size sheet/);
      expect(text).not.toMatch(/—/);
      // every piece of the family is ranked on the board and has its kept photos
      for (const p of doc.families[k].pieces) {
        expect(text).toContain(`\`${p.id}\``);
        expect(refs[p.id]?.length ?? 0).toBeGreaterThan(0);
        for (const x of refs[p.id]) expect(fs.existsSync(x.file)).toBe(true);
      }
    }
  });
});

describe('the game kit rows on disk (P2-959)', () => {
  it('game/data/kit_families.json is kitGameRows of families.json (families.mjs --write)', async () => {
    const { KIT_GAME_FILE, kitGameRows } = await import('./families.ts');
    expect(read(KIT_GAME_FILE)).toEqual(kitGameRows(doc, palette));
  });
  it('the K2 swap fixture (game/tests/fixtures/kit_families_k2_made.json) is the same rows with only K2 made', async () => {
    const { KIT_GAME_FILE } = await import('./families.ts');
    const live = read(KIT_GAME_FILE);
    const fx = read('game/tests/fixtures/kit_families_k2_made.json');
    for (const k of FAMILY_IDS) if (k !== 'K2') expect(fx.families[k]).toEqual(live.families[k]);
    expect(fx.families.K2).toEqual({ ...live.families.K2, state: 'made', asset_set: 'k2_first_piece' });
  });
});
