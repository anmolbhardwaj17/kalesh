// Kerbside lay-bys (P2-292, bays.ts): the edge lanes of one side between two stations become a parking surface at the
// carriageway's height; nothing else of the strip changes, and the kerb faces at the bay's ends come from the steps.
import { describe, expect, it } from 'vitest';
import { baySet, edgeLanes, inBaySet, parseBays } from './bays.ts';
import type { LaneDef, Strip } from '../roads/model.ts';

const lane = (type: LaneDef['type'], width: number, raise: number): LaneDef => ({ type, dir: type === 'drive' ? 1 : 0, width, raise });
const LANES = [lane('footpath', 2, 0.15), lane('kerb', 0.3, 0.15), lane('drive', 3.3, 0), lane('drive', 3.3, 0), lane('median', 0.3, 0.15)];

function strip(edge: string, n: number): Strip {
  const st = [];
  for (let i = 0; i < n; i++) st.push({ x: 0, z: -i * 4, nx: 1, nz: 0, s: 100 + i * 4, h: 200, g: 200, b: [5.6, 3.6, 3.3, 0, -3.3, -3.6], layer: 0, bridge: false, structure: 0 as const, edgeRaise: 0.15 });
  return { id: `${edge}_0`, edge, kind: 'road', cls: 'secondary', link: false, name: 'Netaji Subhash Marg', lanes: LANES, st } as unknown as Strip;
}

describe('kerbside lay-bys', () => {
  it('reads the file and refuses a bad bay', () => {
    expect(parseBays(undefined)).toEqual([]);
    expect(parseBays({ bays: [{ id: 'a', edge: 'w1.0', fromS: 10, toS: 40, side: 'left' }] })).toEqual([{ id: 'a', edge: 'w1.0', fromS: 10, toS: 40, side: 'left' }]);
    expect(() => parseBays({ bays: [{ id: 'a', edge: 'w1.0', fromS: 10, toS: 12, side: 'left' }] })).toThrow(/4 m apart/);
    expect(() => parseBays({ bays: [{ id: 'a', edge: 'w1.0', fromS: 10, toS: 40, side: 'up' }] })).toThrow(/left or right/);
  });

  it('takes the kerb and footpath of its side, never a carriageway or median lane', () => {
    expect(edgeLanes(LANES, 'left')).toEqual([0, 1]);
    expect(edgeLanes(LANES, 'right')).toEqual([]);
    expect(edgeLanes([lane('drive', 3, 0), lane('kerb', 0.3, 0.15), lane('footpath', 2, 0.15)], 'right')).toEqual([2, 1]);
  });

  it('covers the station quads with both ends inside its range, on its edge only', () => {
    const strips = [strip('w44830361.0', 12), strip('w99.0', 12)];
    const { set, record } = baySet(strips, [{ id: 'stand', edge: 'w44830361.0', fromS: 103, toS: 125, side: 'left' }]);
    expect(record).toEqual([{ id: 'stand', strips: 1, quads: 5, m: 20 }]);
    expect(set.has(1)).toBe(false);
    // stations at 104, 108 ... 124: quads 104-108 to 120-124
    expect(inBaySet(set, 0, 0, 104, 108)).toBe(true);
    expect(inBaySet(set, 0, 1, 120, 124)).toBe(true);
    expect(inBaySet(set, 0, 0, 100, 104)).toBe(false);
    expect(inBaySet(set, 0, 1, 124, 128)).toBe(false);
    expect(inBaySet(set, 0, 2, 108, 112)).toBe(false);
    expect(inBaySet(set, 1, 0, 108, 112)).toBe(false);
    expect(inBaySet(undefined, 0, 0, 108, 112)).toBe(false);
  });

  it('records a bay that misses its edge as covering nothing', () => {
    const { record } = baySet([strip('w1.0', 5)], [{ id: 'lost', edge: 'w2.0', fromS: 0, toS: 50, side: 'left' }]);
    expect(record[0]).toMatchObject({ id: 'lost', quads: 0 });
  });
});
