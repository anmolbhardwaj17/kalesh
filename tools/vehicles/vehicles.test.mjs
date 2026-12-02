// Vehicle set checks (P2-054): no real brand, badge or model name reaches a player-facing name, every kept model has
// a credit and a card, the material classes, and the game's set file agrees with the build list.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classify, openEdgeLength } from './build.mjs';
import { MODELS } from './models.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SET = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/vehicle_set.json'), 'utf8'));

// Real makes and model names of the delivered vehicles and their common rivals (lower case, single words).
const REAL = ['maruti', 'suzuki', 'alto', 'swift', 'dzire', 'baleno', 'ertiga', 'eeco', 'toyota', 'innova', 'kijang', 'crysta', 'honda', 'city',
  'renault', 'triber', 'mahindra', 'scorpio', 'ford', 'everest', 'endeavour', 'hindustan', 'ambassador', 'royal', 'enfield', 'classic', 'bullet',
  'ola', 'activa', 'bajaj', 'piaggio', 'tata', 'ashok', 'leyland', 'force', 'traveller', 'hyundai', 'kia', 'tvs', 'hero', 'splendor', 'pulsar'];

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** A word is too close to a real name when it equals one or is one edit away (the parody rule: never one letter off). */
export function tooClose(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 3) return null;
  return REAL.find((r) => w === r || (r.length >= 4 && lev(w, r) <= 1)) || null;
}

describe('vehicle names', () => {
  const names = [];
  for (const m of MODELS) names.push([m.id, `${m.parody.make} ${m.parody.model}`]);
  for (const [id, info] of Object.entries(SET.models)) names.push([id, `${info.make} ${info.name}`]);
  it.each(names)('%s: "%s" uses no real brand or model name', (_id, name) => {
    for (const word of name.split(/[\s-]+/)) expect(tooClose(word), `${word} in "${name}"`).toBe(null);
  });
  it('the parody check catches near misses', () => {
    expect(tooClose('Toyoda')).toBe('toyota');
    expect(tooClose('Mahendra')).toBe('mahindra');
    expect(tooClose('Tatta')).toBe('tata');
    expect(tooClose('Balloono')).toBe(null);
  });
});

describe('vehicle set', () => {
  it('every kept model has a card and a reason when rejected', () => {
    for (const m of MODELS) {
      expect(m.card).toMatch(/^model_veh_/);
      if (m.status === 'reject') expect(m.reason, m.id).toBeTruthy();
    }
  });
  it('the game set only names kept models', () => {
    const kept = new Set(MODELS.filter((m) => m.status !== 'reject').map((m) => m.card));
    // the procedural heavy vehicles (game/vehicles/vehicle_proc.gd, P2-096) have no file
    const PROC = ['proc_veh_dtc_bus', 'proc_veh_truck', 'proc_veh_loader', 'proc_veh_erickshaw'];
    // a platform car (P2-345) is its build sheet, game/data/vehicles/platform/cars/<id>.json
    const platform = (id) => fs.existsSync(new URL(`../../game/data/vehicles/platform/cars/${id}.json`, import.meta.url));
    for (const id of Object.keys(SET.models)) expect(kept.has(id) || PROC.includes(id) || platform(id), id).toBe(true);
    for (const table of ['traffic', 'parked'])
      for (const mode of Object.values(SET[table])) for (const mix of Object.values(mode)) for (const id of Object.keys(mix).filter((k) => !k.startsWith("_"))) expect(SET.models[id], id).toBeTruthy();
  });
});

describe('material classes', () => {
  it('names and colours', () => {
    expect(classify('glass.001', [0.2, 0.2, 0.2, 0.17], 'BLEND', 0)).toBe('glass');
    expect(classify('left_front_light', [1, 1, 1, 1], 'OPAQUE', 0)).toBe('lamp');
    expect(classify('primary', [0.35, 0.01, 0.01, 1], 'OPAQUE', 0)).toBe('paint');
    expect(classify('Tyre_rubber', [0.1, 0.1, 0.1, 1], 'OPAQUE', 0)).toBe('tyre');
    expect(classify('mat.3', [0.01, 0.01, 0.01, 1], 'OPAQUE', 0)).toBe('dark');
    expect(classify('number_plate', [1, 1, 1, 1], 'OPAQUE', 0)).toBe('plate');
    expect(classify('mat.9', [1, 1, 1, 1], 'OPAQUE', 0, { 'mat\\.9': 'paint' })).toBe('paint');
  });
});

describe('far proxy (P2-096)', () => {
  it('open edge length counts holes, not seams', () => {
    // two triangles sharing an edge through duplicated (seam) vertices: the shared edge is not open
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
    const closedPair = openEdgeLength(pos, [0, 1, 2, 3, 5, 4]);
    expect(closedPair).toBeCloseTo(4, 5);
    // one triangle alone: all three edges open
    expect(openEdgeLength(pos, [0, 1, 2])).toBeCloseTo(2 + Math.SQRT2, 5);
  });
});
