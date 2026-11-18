// The material audit's bake gate (P2-083): a flat colour or a surface with no wear fails the bake unless the registry
// names it as an exception; the real registry covers every material name the tiles may carry.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readMaterialRegistry } from '../main.ts';
import { MATERIAL_ORDER, MERGED } from './cutter.ts';
import { MATERIAL_GATE_ID, entryProblems, materialGateProblems, materialInvariant } from './materialgate.ts';
import type { MaterialRegistry } from './materialgate.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const good = { class: 'wall', family: 'lib_surface', detail: 'procedural', depth: 'bump', wear: ['contact', 'streak'] };
const fixture = (extra: MaterialRegistry['materials']): MaterialRegistry => ({ materials: { wall_ok: { ...good, tile: ['wall'] }, ...extra } });

describe('the material gate of the bake', () => {
  it('passes a material with detail, depth and wear', () => {
    expect(materialGateProblems(fixture({}), ['wall'])).toEqual([]);
    expect(materialInvariant(fixture({}), ['wall'])).toMatchObject({ id: MATERIAL_GATE_ID, ok: true });
  });

  it('fails a flat colour surface: a name with no library material, or an entry with no detail layer', () => {
    const none = materialInvariant(fixture({}), ['wall', 'newthing']);
    expect(none.ok).toBe(false);
    expect(none.detail).toMatch(/'newthing' has no library material/);
    const flat = materialInvariant(fixture({ slab: { ...good, detail: 'none', tile: ['slab'] } }), ['wall', 'slab']);
    expect(flat.ok).toBe(false);
    expect(flat.detail).toMatch(/'slab': slab: a flat colour/);
  });

  it('fails a surface with no wear layer, and one with no depth layer', () => {
    const noWear = materialInvariant(fixture({ clean: { ...good, wear: [], tile: ['clean'] } }), ['clean']);
    expect(noWear.ok).toBe(false);
    expect(noWear.detail).toMatch(/no wear layer/);
    const noDepth = materialInvariant(fixture({ thin: { ...good, depth: 'none', tile: ['thin'] } }), ['thin']);
    expect(noDepth.ok).toBe(false);
    expect(noDepth.detail).toMatch(/no depth layer/);
  });

  it('lets through only what the registry names: an exception with its reason, a gap listed as debt', () => {
    expect(entryProblems('lamp', { class: 'emitter', family: 'glow', exempt: 'light emitter: a lamp lens' })).toEqual([]);
    expect(entryProblems('lamp', { class: 'emitter', family: 'glow', exempt: 'because' })).toEqual(['lamp: an exception must say why']);
    expect(entryProblems('film', { ...good, depth: 'none', debt: { depth: 'paint is a film' } })).toEqual([]);
    expect(entryProblems('bare', { ...good, wear: [], debt: { wear: 'follow-up named' } })).toEqual([]);
    // a debt entry for one layer does not excuse another
    expect(entryProblems('bare', { ...good, wear: [], depth: 'none', debt: { depth: 'x' } })).toEqual(['bare: no wear layer']);
  });

  it('a game without its registry fails; a scratch root without the game is not checked', () => {
    expect(materialInvariant(null, ['wall'], true).ok).toBe(false);
    expect(materialInvariant(null, ['wall'], false).ok).toBe(true);
  });

  it('the real registry covers every material name the tiles may carry', () => {
    // (read by the driver: only main.ts and sources/ touch files, purity.test.ts)
    const reg = readMaterialRegistry(ROOT) as MaterialRegistry;
    expect(reg).not.toBeNull();
    const names = [...new Set([...MATERIAL_ORDER, ...Object.values(MERGED)])];
    expect(materialGateProblems(reg, names)).toEqual([]);
    expect(materialInvariant(reg, names).ok).toBe(true);
  });
});
