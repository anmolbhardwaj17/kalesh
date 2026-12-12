// The Ring Road ids round a zone (P2-1165, R-244): lanes by strip name (any class), junction paths from or to such a
// lane, only near the zone; and the committed Raj Ghat fixture is filled.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ringRoadIds } from './ring_road_fixture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('ring road fixture', () => {
  it('names the Ring Road by strip name whatever its class, and its paths, near the zone only', () => {
    const model = { strips: [{ name: 'Mahatma Gandhi Marg', cls: 'secondary' }, { name: 'Satyagraha Marg', cls: 'secondary' }, { name: 'Ring Road', cls: 'trunk' }] };
    const graph = {
      lanes: [
        { id: 's0.1', strip: 0, pts: [[10, 10]] },
        { id: 's1.1', strip: 1, pts: [[12, 12]] },
        { id: 's2.1', strip: 2, pts: [[5000, 5000]] },
      ],
      paths: [
        { id: 'j1.0', from: 's1.1', to: 's0.1', pts: [[11, 11]] },
        { id: 'j1.1', from: 's1.1', to: 's1.1', pts: [[11, 11]] },
        { id: 'j2.0', from: 's2.1', to: 's2.1', pts: [[5000, 5000]] },
      ],
    };
    const ids = ringRoadIds(model, graph, [[0, 0], [20, 0], [20, 20], [0, 20]], 300);
    expect(ids.lanes).toEqual(['s0.1']);
    expect(ids.paths).toEqual(['j1.0']);
  });

  it('the Raj Ghat fixture names its bake and Ring Road lanes and paths (the scenario no_combat_zone checks the bake)', () => {
    const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/fixtures/ring_road_raj_ghat_q1210083.json'), 'utf8'));
    expect(typeof fx.bakeHash).toBe('string');
    expect(fx.lanes.length).toBeGreaterThan(0);
    expect(fx.paths.length).toBeGreaterThan(0);
  });
});
