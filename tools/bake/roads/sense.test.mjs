// The lane sense rule (ROAD_RULES.md 21.5, P2-218): one function for the stitch and the pilot's lane model.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bakedTwoWay, classKind, laneTwoWay, noCarTwoWay, walkingPaceSense } from './sense.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('lane sense (rule 21.5)', () => {
  it('a lane is two-way whatever its tag says; streets, main roads, ramps and U-turn gaps keep their sense', () => {
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'gali', cls: 'service' })).toBe(true);
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'service lane', cls: 'residential' })).toBe(true);
    expect(laneTwoWay({ oneway: false, kind: 'lane', pattern: 'gali', cls: 'service' })).toBe(false);
    expect(laneTwoWay({ oneway: true, kind: 'street', pattern: 'street', cls: 'residential' })).toBe(false);
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'walking street', cls: 'tertiary' })).toBe(false);
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'u-turn gap', cls: 'residential' })).toBe(false);
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'lane', cls: 'link' })).toBe(false);
    expect(laneTwoWay({ oneway: true, kind: 'lane', pattern: 'lane', cls: 'service', link: true })).toBe(false);
  });

  it('a street no car may use is two-way for the vehicles that may', () => {
    expect(noCarTwoWay({ oneway: true, car: false, others: true })).toBe(true);
    expect(noCarTwoWay({ oneway: true, car: true, others: true })).toBe(false);
    expect(noCarTwoWay({ oneway: true, car: false, others: false })).toBe(false);
    expect(noCarTwoWay({ oneway: false, car: false, others: true })).toBe(false);
  });

  it('a baked edge below tertiary class is a lane by its class; the pilot builds it two-way', () => {
    for (const cls of ['service', 'residential', 'unclassified', 'living_street', 'pedestrian']) {
      expect(classKind(cls, false)).toBe('lane');
      expect(bakedTwoWay({ oneway: true, cls, link: false })).toBe(true);
    }
    for (const cls of ['trunk', 'primary', 'secondary', 'tertiary', 'motorway']) expect(bakedTwoWay({ oneway: true, cls, link: false })).toBe(false);
    expect(bakedTwoWay({ oneway: true, cls: 'service', link: true })).toBe(false);
    const edges = [
      { id: 'a', oneway: true, road: { cls: 'service', link: false } },
      { id: 'b', oneway: true, road: { cls: 'secondary', link: false } },
      { id: 'c', oneway: false, road: { cls: 'residential', link: false } },
    ];
    const out = walkingPaceSense(edges);
    expect(out.map((e) => e.oneway)).toEqual([false, true, false]);
    // the graph keeps the tag's sense: the stitch reads it and applies the same rule
    expect(edges[0]?.oneway).toBe(true);
    expect(out[1]).toBe(edges[1]);
  });

  it('the stitch and the pilot bake both call the shared rule, and neither keeps a copy of it', () => {
    const stitch = fs.readFileSync(path.join(root, 'harness', 'design', 'map', 'tools', 'roads_stitch.mjs'), 'utf8');
    expect(stitch).toMatch(/import \{ laneTwoWay as laneSenseRule, noCarTwoWay as noCarSenseRule \} from '\.\.\/\.\.\/\.\.\/\.\.\/tools\/bake\/roads\/sense\.mjs'/);
    expect(stitch).toMatch(/if \(laneSenseRule\(\{ oneway: e\.oneway, kind: e\.kind, pattern: e\.pattern, cls: e\.cls \}\)\)/);
    expect(stitch).toMatch(/if \(noCarSenseRule\(\{ oneway: e\.oneway, car: e\.access\.car, others: e\.access\.auto \|\| e\.access\.scooter \}\)\)/);
    expect(stitch).not.toMatch(/e\.oneway && e\.kind === 'lane'/);
    const main = fs.readFileSync(path.join(root, 'tools', 'bake', 'main.ts'), 'utf8');
    expect(main.match(/edges: walkingPaceSense\(/g)?.length).toBe(2);
    expect(main).not.toMatch(/edges: (g|repaired)\.edges, marks/);
  });

  it('the design: every baked pilot piece the rule covers is two-way in the final road map', () => {
    const file = path.join(root, 'harness', 'design', 'map', 'roads', 'final_network.json');
    const net = JSON.parse(fs.readFileSync(file, 'utf8'));
    const pilot = net.pieces.filter((p) => p.src === 'baked pilot');
    expect(pilot.length).toBeGreaterThan(5000);
    // a piece below tertiary class that the bake had one-way: none is left one-way by the design
    expect(pilot.filter((p) => p.oneway && classKind(p.cls, false) === 'lane')).toEqual([]);
    // and none of main class was made two-way by the lane rule (the walking street is the no-car rule)
    expect(pilot.filter((p) => p.wasOneway && classKind(p.cls, false) !== 'lane' && p.pattern !== 'walking street')).toEqual([]);
  });
});
