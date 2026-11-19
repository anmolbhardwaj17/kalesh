// Streets paved from wall to wall (P2-159): which strips and junctions are paved, and their lanes flush.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { lane } from '../roads/model.ts';
import type { Station, Strip } from '../roads/model.ts';
import { flushStrips, parseStreets, pavedSet } from './paved.ts';

const st = (s: number): Station => ({ x: s, z: 0, nx: 0, nz: -1, s, h: 0, g: 0, b: [5, 4.7, 1.4, -1.9, -2.2, -4.2], layer: 0, bridge: false, structure: 0, edgeRaise: 0 });
const strip = (id: string, edge: string, name: string): Strip => ({
  id, edge, kind: 'road', cls: 'tertiary', link: false, name, ways: [edge], hero: null,
  lanes: [lane('footpath', 0.3), lane('kerb', 0.3), lane('drive', 3.3, 1), lane('drive', 3.3, 1), lane('kerb', 0.3), lane('footpath', 2)],
  st: [st(0), st(50)],
});
const CHOWK = { id: 'chowk', names: ['Chandni Chowk'], carFree: true, material: 'chowk', cover: 'chowk' };

describe('paved streets', () => {
  const strips = [strip('a', 'w1.0', 'Chandni Chowk'), strip('b', 'w1.1', 'Chandni Chowk'), strip('c', 'w2.0', 'Netaji Subhash Marg'), strip('d', 'w3.0', 'Chandni Chowk'), strip('e', 'w4.0', 'Gali')];
  const cars = new Set(['w2.0', 'w3.0']);
  const carOpen = (e: string): boolean => cars.has(e);

  it('paves the car-free strips of the street only', () => {
    const { set, record } = pavedSet(strips, [], [CHOWK], carOpen);
    expect([...set.strips.keys()]).toEqual([0, 1]);
    expect(set.strips.get(0)).toBe('chowk');
    expect(record.streets[0]).toMatchObject({ id: 'chowk', strips: 2, m: 100 });
  });

  it('paves a junction of two paved arms with no car arm, never the mouth on a car road', () => {
    const junctions = [{ arms: [{ strip: 0 }, { strip: 1 }, { strip: 4 }] }, { arms: [{ strip: 1 }, { strip: 2 }, { strip: 0 }] }, { arms: [{ strip: 0 }, { strip: 4 }] }];
    const { set } = pavedSet(strips, junctions, [CHOWK], carOpen);
    expect([...set.junctions.keys()]).toEqual([0]);
  });

  it('lays the kerbs and footpaths of a paved strip at the carriageway and leaves the others alone', () => {
    const { set } = pavedSet(strips, [], [CHOWK], carOpen);
    const out = flushStrips(strips, set);
    expect((out[0] as Strip).lanes.map((l) => l.raise)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(out[2]).toBe(strips[2]);
    expect((strips[0] as Strip).lanes[0]?.raise).toBe(0.15);
  });

  it('reads the street table of the repo', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', '..', '..', 'harness', 'data', 'street_surfaces.json'), 'utf8'));
    const streets = parseStreets(raw);
    expect(streets.map((s) => s.id)).toContain('chandni_chowk');
    expect(() => parseStreets({ streets: [{ id: 'x', names: [], material: 'Bad Name', cover: 'c' }] })).toThrow();
  });
});
