import { describe, it, expect } from 'vitest';
import { bootDiagnosis } from './godotdriver.mjs';

describe('godotdriver bootDiagnosis (P2-216)', () => {
  it('says when no snapshot came after the hello', () => {
    expect(bootDiagnosis({ client: { snapshots: 0 }, log: { lines: [] } })).toMatch(/no snapshot at all/);
  });

  it('names a stopped main thread, the world block and the last engine lines', () => {
    const now = 100000;
    const page = {
      client: { snapshots: 12, lastSnapshotAt: now - 9000, snapshot: { frame: 40, w: 1, state: { scene: 'city', world: { booted: false, tiles: 3, queue: { reading: 2 } } } } },
      log: { lines: ['noise', 'tiles: pilot streaming', 'WARNING: tiles: the ring at (1, 2) was not attached after 30 s'] },
    };
    const d = bootDiagnosis(page, now);
    expect(d).toMatch(/12 snapshots, last at frame 40, 9.0 s ago/);
    expect(d).toMatch(/main thread hangs/);
    expect(d).toMatch(/world booted false, 3 tiles live/);
    expect(d).toMatch(/the ring at/);
    expect(d).not.toMatch(/noise/);
  });
});
