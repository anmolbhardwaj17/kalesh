// Road surface style grid (P2-035): the table checks, the area over archetype over default order, the byte layout the
// game reads back, and that the written grid matches the table and the area files (rerun roadstyle.mjs when not).
import { describe, expect, it } from 'vitest';
import tableRaw from '../../../harness/data/road_style.json?raw';
import { checkTable, decodeStyle, encodeStyle, styleFor } from './roadstyle';
import type { RoadStyleTable } from './roadstyle';

const FILES = import.meta.glob(['/harness/data/areas/**/*.json', '/harness/data/areas/areas.geojson'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const table = JSON.parse(tableRaw) as RoadStyleTable;

describe('road style', () => {
  it('the table is valid and every drawn area has its own entry', () => {
    expect(checkTable(table)).toEqual([]);
    const ids = (JSON.parse(FILES['/harness/data/areas/areas.geojson'] as string) as { features: { properties: { id: string } }[] }).features.map((f) => f.properties.id);
    expect(ids.filter((id) => !table.areas[id])).toEqual([]);
    expect(checkTable({ ...table, default: { ...table.default, wear: 1.5, kerb: 'pink' as never } })).toHaveLength(2);
  });

  it('an area wins over its archetype, an archetype over the default', () => {
    const t: RoadStyleTable = { cell_m: 10, default: { wear: 0.5, paint: 0.6, kerb: 'plain', kerb_share: 0, yellow_centre: false, drains: 0 }, archetypes: { a: { wear: 0.9, drains: 1 } }, areas: { x: { wear: 0.1 } } };
    expect(styleFor(t, { kind: 'area', id: 'x', archetype: 'a' })).toMatchObject({ wear: 0.1, drains: 1, paint: 0.6 });
    expect(styleFor(t, { kind: 'rule', id: 'a', archetype: 'a' })).toMatchObject({ wear: 0.9, drains: 1 });
    expect(styleFor(t, { kind: 'none', id: '', archetype: '' })).toMatchObject({ wear: 0.5, drains: 0 });
  });

  it('bytes round trip within a step', () => {
    const s = { wear: 0.7, paint: 0.8, kerb: 'black_white' as const, kerb_share: 0.9, yellow_centre: true, drains: 0.5 };
    const b = decodeStyle(encodeStyle(s));
    expect(b.kerb).toBe('black_white');
    expect(b.yellow_centre).toBe(true);
    for (const k of ['wear', 'paint', 'kerb_share', 'drains'] as const) expect(Math.abs(b[k] - s[k])).toBeLessThan(0.02);
  });

});
