// P2-1133: the lane graph's road ends check (laneends.mjs) on a made graph and on the pilot's baked tiles.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { roadEnds } from './laneends.mjs';
import { readLaneGraph } from './lanegraph.mjs';

const lane = (id, a, b, next = [], kind = 'lane') => [id, { id, cls: 'trunk', kind, next, pts: [[a[0], 0, a[1]], [b[0], 0, b[1]]] }];

describe('lane graph road ends (P2-1133)', () => {
  it('sorts a lane with no next into a true end or a cut end, and names the lane drop rule', () => {
    const pieces = new Map([
      lane('s1.1:0', [0, 0], [0, -40]),
      lane('s1.2:0', [3, 0], [0.5, -40], ['j1.0:0']),
      lane('j1.0:0', [0.4, -40.2], [0, -60], ['s2.1:0'], 'path'),
      lane('s2.1:0', [0, -60], [0, -100]),
      lane('s3.1:0', [50, 0], [50, -40]),
      lane('j2.0:0', [50.5, -40.5], [50, -60], [], 'path'),
    ]);
    const r = roadEnds(pieces);
    expect(r.ends).toBe(1);
    expect(r.cut).toEqual([
      { id: 's1.1:0', cls: 'trunk', starts: ['j1.0:0'], rule: 'lane drop beside a taper' },
      { id: 's3.1:0', cls: 'trunk', starts: ['j2.0:0'], rule: 'unlinked' },
    ]);
  });

  const tiles = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../game/world/tiles');
  it.skipIf(!fs.existsSync(path.join(tiles, 'index.json')))('names ITO s4595.1:0, a trunk lane with no next inside the pilot, cut by the lane drop rule', () => {
    const { pieces } = readLaneGraph(tiles);
    const r = roadEnds(pieces);
    const ito = r.cut.find((c) => c.id === 's4595.1:0');
    expect(ito).toEqual({ id: 's4595.1:0', cls: 'trunk', starts: ['jn10274973446.2:0', 'jn10274973446.3:0'], rule: 'lane drop beside a taper' });
  });
});
