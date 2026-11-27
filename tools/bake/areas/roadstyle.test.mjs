// The written road style grid (P2-035, P2-469): it matches the table at the sheet areas and covers the whole composite
// city. Reads game/data/road_style.bin, so it is a data test and not part of the pure .ts tests (bake purity, P2-641).
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import tableRaw from '../../../harness/data/road_style.json?raw';
import gridRaw from '../../../game/data/road_style.json?raw';
import { FOOTWAY_KINDS, buildGrid, checkTable, decodeStyle, footwayFor, styleFor } from './roadstyle';
import { buildIndex, parseAreaFiles, resolveAt } from './profiles';
import { geoToWorld } from '../../geo/projection';

const FILES = import.meta.glob(['/harness/data/areas/**/*.json', '/harness/data/areas/areas.geojson'], { query: '?raw', import: 'default', eager: true });
const table = JSON.parse(tableRaw);

describe('road style grid on disk', () => {
  it('the written grid matches the table at the sheet areas (ITO painted kerbs, the galis no paint and drains)', () => {
    const g = JSON.parse(gridRaw);
    const bin = new Uint8Array(fs.readFileSync(`game/data/${g.file}`));
    expect(bin.length).toBe(g.bytes);
    expect(bin.length).toBe(g.w * g.h * 5);
    const bytes = bin.subarray(0, g.w * g.h * 4);
    const pave = bin.subarray(g.w * g.h * 4);
    const index = buildIndex(parseAreaFiles(FILES), (lon, lat) => geoToWorld(lat, lon));
    const at = (lat, lon) => {
      const p = geoToWorld(lat, lon);
      const i = Math.floor((p.x - g.x0) / g.cell_m);
      const j = Math.floor((p.z - g.z0) / g.cell_m);
      const cx = g.x0 + (i + 0.5) * g.cell_m;
      const cz = g.z0 + (j + 0.5) * g.cell_m;
      return { got: decodeStyle(Array.from(bytes.slice((j * g.w + i) * 4, (j * g.w + i) * 4 + 4))), want: styleFor(table, resolveAt(index, cx, cz)) };
    };
    const ito = at(28.6285, 77.2425);
    expect(ito.got.kerb).toBe(ito.want.kerb);
    expect(ito.got.kerb).toBe('black_yellow');
    const gali = at(28.6548, 77.2327);
    expect(gali.got.paint).toBeLessThan(0.05);
    expect(gali.got.drains).toBeGreaterThan(0.5);
    // a small grid built here equals the same cells of the written one
    const small = buildGrid(table, (x, z) => resolveAt(index, x, z), { x0: g.x0, z0: g.z0, x1: g.x0 + 3 * g.cell_m, z1: g.z0 + 2 * g.cell_m });
    expect(Array.from(small.bytes.slice(0, 12))).toEqual(Array.from(bytes.slice(0, 12)));
    expect(Array.from(small.pave.slice(0, 3))).toEqual(Array.from(pave.slice(0, 3)));
  });

  it('the grid covers the whole composite city and the footway paver follows the zone archetype (P2-469)', () => {
    const g = JSON.parse(gridRaw);
    // world x -9000 to 6250, z -6500 to 8250 less the world frame offset (621.6, 467.2)
    expect(g.x0).toBeLessThanOrEqual(-9000 - 621.6);
    expect(g.z0).toBeLessThanOrEqual(-6500 - 467.2);
    expect(g.x0 + g.w * g.cell_m).toBeGreaterThanOrEqual(6250 - 621.6);
    expect(g.z0 + g.h * g.cell_m).toBeGreaterThanOrEqual(8250 - 467.2);
    expect(footwayFor(table, { kind: 'rule', id: 'lutyens_bungalow', archetype: 'lutyens_bungalow' })).toBe('red');
    expect(footwayFor(table, { kind: 'rule', id: 'old_city_dense', archetype: 'old_city_dense' })).toBe('worn');
    expect(footwayFor(table, { kind: 'none', id: '', archetype: '' })).toBe(table.footway?.default);
    expect(checkTable({ ...table, footway: { default: 'pink', archetypes: {} } })).toHaveLength(1);
    expect(FOOTWAY_KINDS.indexOf('worn')).toBe(3);
  });
});
