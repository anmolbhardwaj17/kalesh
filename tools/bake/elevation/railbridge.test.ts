import { describe, expect, it } from 'vitest';
import { RAIL_EMBANKMENT_M, RAIL_OVER_ROAD_M } from './limits';
import { railBridgeLevel, underpassOf } from './railbridge';

describe('railway bridge level (P2-190)', () => {
  it('stands RAIL_EMBANKMENT_M over the highest ground along the bridge, not only its ends', () => {
    // a hump in the middle of the span (a road on a small rise under the bridge) sets the level
    const ground = (x: number): number => 200 + Math.max(0, 1.2 - Math.abs(x - 20) / 20);
    const h = railBridgeLevel([{ x: 0, z: 0 }, { x: 40, z: 0 }], ground, RAIL_EMBANKMENT_M);
    expect(h).toBeGreaterThan(201.2 + RAIL_EMBANKMENT_M - 0.15);
    expect(h).toBeLessThanOrEqual(201.2 + RAIL_EMBANKMENT_M + 1e-9);
    // on falling ground the higher bank sets it
    expect(railBridgeLevel([{ x: 0, z: 0 }, { x: 30, z: 0 }], (x) => 210 - x * 0.1, RAIL_EMBANKMENT_M)).toBeCloseTo(210 + RAIL_EMBANKMENT_M, 9);
  });

  it('clears a road at grade under it with the headroom, the rail deck and 0.3 m to spare', () => {
    expect(RAIL_EMBANKMENT_M - RAIL_OVER_ROAD_M).toBeCloseTo(0.3, 9);
  });
  it('stands lower at an underpass the design keeps: the road under it dips by the design depth (P2-192)', () => {
    const ground = (): number => 200;
    const line = [{ x: 0, z: 0 }, { x: 40, z: 0 }];
    const minto = { id: 'minto_bridge', name: 'Minto Bridge underpass', x: 20, z: 10, radiusM: 60, depthM: 2.6 };
    // the road must lie RAIL_OVER_ROAD_M under the rail: 2.6 m under the ground here, at grade under any other bridge
    expect(railBridgeLevel(line, ground, RAIL_EMBANKMENT_M, [minto]) - RAIL_OVER_ROAD_M).toBeCloseTo(200 - 2.6, 6);
    expect(railBridgeLevel(line, ground, RAIL_EMBANKMENT_M, [{ ...minto, x: 500 }]) - RAIL_OVER_ROAD_M).toBeGreaterThan(200);
    expect(underpassOf(line, [minto])?.id).toBe('minto_bridge');
    expect(underpassOf(line, [{ ...minto, x: 500 }])).toBeNull();
  });
});
