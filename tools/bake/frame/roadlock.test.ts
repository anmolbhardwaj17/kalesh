// The road lock of the pilot (P2-121): a rebake of buildings keeps the signed roads, anything else breaks the lock.
import { describe, expect, it } from 'vitest';
import recordRaw from '../../../harness/data/pilot_roads.json?raw';
import networkRaw from '../../../harness/design/map/roads/final_network.json?raw';
import { ROAD_FILES, ROAD_STEPS, checkRoadRecord, roadLock } from './roadlock.ts';
import type { RoadRecord } from './roadlock.ts';

const rec: RoadRecord = { signedBake: 'aaaaaaaaaaaaaa', hashes: Object.fromEntries(ROAD_STEPS.map((s, i) => [s, String(i).repeat(14)])), files: Object.fromEntries(ROAD_FILES.map((f, i) => [f, String(i + 1).repeat(64)])) };

describe('the road lock', () => {
  it('holds for the signed tile bake itself, with or without a record', () => {
    expect(roadLock(null, 'aaaaaaaaaaaaaa', 'aaaaaaaaaaaaaa', {})).toMatchObject({ ok: true, by: 'tile_bake' });
    expect(roadLock(rec, 'aaaaaaaaaaaaaa', 'aaaaaaaaaaaaaa', {})).toMatchObject({ ok: true, by: 'tile_bake' });
  });

  it('holds for a rebake with other buildings whose road files are the signed ones', () => {
    const r = roadLock(rec, 'aaaaaaaaaaaaaa', 'bbbbbbbbbbbbbb', rec.files, rec.hashes);
    expect(r).toMatchObject({ ok: true, by: 'road_files', differ: [] });
    expect(r.detail).toContain('byte for byte');
  });

  it('breaks when a road file or a road step differs, when the record is of another bake, or is missing', () => {
    const lanes = roadLock(rec, 'aaaaaaaaaaaaaa', 'bbbbbbbbbbbbbb', { ...rec.files, 'lanes.json': 'f'.repeat(64) });
    expect(lanes).toMatchObject({ ok: false, by: 'none', differ: ['lanes.json'] });
    const mesh = roadLock(rec, 'aaaaaaaaaaaaaa', 'bbbbbbbbbbbbbb', rec.files, { ...rec.hashes, mesh: 'cccccccccccccc' });
    expect(mesh.ok).toBe(false);
    expect(mesh.differ[0]).toContain('mesh cccccccccccccc');
    expect(roadLock(rec, 'dddddddddddddd', 'bbbbbbbbbbbbbb', rec.files).ok).toBe(false);
    expect(roadLock(null, 'aaaaaaaaaaaaaa', 'bbbbbbbbbbbbbb', rec.files)).toMatchObject({ ok: false, differ: ['no road record'] });
    expect(roadLock(rec, 'aaaaaaaaaaaaaa', 'bbbbbbbbbbbbbb', {}).differ).toEqual([...ROAD_FILES]);
  });

  it('the record in the repo is whole and is of the bake the final road map names', () => {
    const record = JSON.parse(recordRaw) as RoadRecord;
    expect(checkRoadRecord(record)).toEqual([]);
    const m = /"pilotBake":\s*"([0-9a-f]{14})"/.exec(networkRaw.slice(0, 4000));
    expect(m?.[1]).toBe(record.signedBake);
    expect(checkRoadRecord({ signedBake: 'x', hashes: {}, files: {} })).toHaveLength(1 + ROAD_STEPS.length + ROAD_FILES.length);
  });
});
