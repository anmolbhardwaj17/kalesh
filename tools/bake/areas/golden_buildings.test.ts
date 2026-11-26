// The golden corridor building rows (P2-433): which buildings a fixed view has in frame, and the diff that tells a
// restyle (heights, types, colours) from a moved footprint.
import { describe, expect, it } from 'vitest';
import { diffRows, goldenRows, inView } from './golden_buildings.ts';
import type { GoldenRow } from './golden_buildings.ts';
import type { BuildingPlan } from './plan';

const row = (id: string, x: number, z: number, floors: number, extra: Partial<GoldenRow> = {}): GoldenRow => ({
  id, source: 'osm', type: 'shop_house', floors, heightM: floors * 3.3, from: 'profile', tint: null, rgb: '#e8dcc0', profile: 'rule:x', restyle: null, worship: false,
  x, z, ring: [[x - 4, z - 4], [x + 4, z - 4], [x + 4, z + 4], [x - 4, z + 4]], ...extra,
});

describe('golden corridor buildings', () => {
  it('a street view sees what lies within its reach and half its field of view; a top view sees all in reach', () => {
    const rows = [row('ahead', 0, -60, 5), row('behind', 0, 60, 6), row('far', 0, -200, 7), row('side', 40, -50, 3), row('wide', 80, -10, 3)];
    const north = { id: 'v', x: 0, z: 0, heading: 0, h: 1.7 };
    expect(inView(rows, north).map((v) => v.row.id)).toEqual(['ahead', 'side']);
    expect(inView(rows, north)[0]!.distanceM).toBe(56.1);
    expect(inView(rows, { ...north, heading: -1, h: 320 }).map((v) => v.row.id).sort()).toEqual(['ahead', 'behind', 'side', 'wide']);
  });

  it('the diff tells moved, added and gone footprints from heights, types and colours', () => {
    const a = [row('same', 0, 0, 3), row('taller', 20, 0, 5), row('moved', 40, 0, 2), row('gone', 60, 0, 2)];
    const b = [row('same', 0, 0, 3), row('taller', 20, 0, 3, { type: 'trade_row', tint: 'painted_red', rgb: '#b84a3c', restyle: 'x' }), row('moved', 41, 0, 2), row('new', 80, 0, 1)];
    const d = diffRows(a, b);
    expect(d).toMatchObject({ moved: ['moved'], added: ['new'], removed: ['gone'], same: 1 });
    expect(d.restyled).toHaveLength(1);
    expect(d.restyled[0]!.what.map((w) => w.split(' ')[0])).toEqual(['floors', 'type', 'tint', 'restyle']);
  });

  it('rows carry the plan and the outline in world metres, only inside the box', () => {
    const plan = { type: 'trade_row', floors: 2, height: 7.2, from: 'blueprint', tint: 0xb84a3c, profile: 'rule:x', worship: false } as unknown as BuildingPlan;
    const fps: { id: string; source: string; ring: { x: number; z: number }[]; tags: Record<string, string> }[] = [
      { id: 'in', source: 'blueprint', ring: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }], tags: { 'gen:tint': 'painted_red', 'gen:restyle': '1', 'gen:blueprint': 'cc' } },
      { id: 'out', source: 'osm', ring: [{ x: 900, z: 0 }, { x: 904, z: 0 }, { x: 904, z: 4 }], tags: {} },
    ];
    const rows = goldenRows(fps, new Map([['in', plan], ['out', plan]]), { x: 100, z: 200 }, { minX: 0, maxX: 500, minZ: 0, maxZ: 500 });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'in', floors: 2, rgb: '#b84a3c', tint: 'painted_red', restyle: 'cc', ring: [[100, 200], [104, 200], [104, 204]] });
  });
});
