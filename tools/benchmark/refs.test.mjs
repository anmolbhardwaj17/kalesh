// P2-084: the owner's reference frames of the shot list, picked up by number when the file appears.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { parseShotList, parseFrameName, framesByShot, resolveGameRef, checkShots, refsReport, WAITING } from './refs.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MD = `# Target frames
## Part A: Watch Dogs 2 and GTA V
| # | What to shoot | Distance | Light | Where |
|---|---|---|---|---|
| 01 | The most crowded street | street level | day | GTA: Little Seoul |
| 16b | A back lane with hanging cables | in the lane | day | same |
## Part D: added for the golden street
| # | What to shoot | Distance | Light | Where |
| 31 | A big busy road junction | 20 to 40 m | day | GTA: Legion Square |
## Part B: games closer to us
| # | What | Where | Used for |
| 25 | A crowded Indian bazaar street | Hitman 2 | Stall density |
## Part C: film board
| 99 | not a shot row | x | y | z |
`;

describe('shot list', () => {
  it('reads the numbered rows of parts A, B and D with their part, and nothing else', () => {
    const rows = parseShotList(MD);
    expect(rows.map((r) => r.num)).toEqual(['01', '16b', '31', '25']);
    expect(rows.find((r) => r.num === '31')).toMatchObject({ part: 'D', distance: '20 to 40 m', light: 'day' });
    expect(rows.find((r) => r.num === '25')).toMatchObject({ part: 'B', where: 'Hitman 2' });
    expect(parseShotList('')).toEqual([]);
  });
  it('the real SHOT_LIST.md has parts A, B and D, with the golden street shots 31 to 37', () => {
    const rows = parseShotList(fs.readFileSync(path.join(ROOT, 'harness/design/reference/games/SHOT_LIST.md'), 'utf8'));
    for (const n of ['01', '05', '16b', '24', '25', '30', '31', '37']) expect(rows.some((r) => r.num === n), n).toBe(true);
    expect(rows.filter((r) => r.part === 'D').length).toBe(7);
  });
});

describe('frame files', () => {
  it('reads <number>_<what>_<game> names and maps the game', () => {
    expect(parseFrameName('05_footpath_close_gta.png')).toEqual({ num: '05', game: 'GTA V', file: '05_footpath_close_gta.png' });
    expect(parseFrameName('16b_lane_cables_wd2.JPG')).toMatchObject({ num: '16b', game: 'Watch Dogs 2' });
    expect(parseFrameName('25_bazaar_hitman2.webp')).toMatchObject({ num: '25', game: 'hitman2' });
    expect(parseFrameName('SHOT_LIST.md')).toBeNull();
    expect(parseFrameName('notes.png')).toBeNull();
    expect(parseFrameName('5_x_gta.png')).toBeNull();
  });
  it('groups a folder listing by shot number, ignoring other files', () => {
    const f = framesByShot(['01_street_wd2.png', '01_street_gta.png', 'SHOT_LIST.md', 'films', '31_junction_day_gta.png']);
    expect(Object.keys(f).sort()).toEqual(['01', '31']);
    expect(f['01'].map((x) => x.file)).toEqual(['01_street_gta.png', '01_street_wd2.png']);
  });
});

describe('a view and its frames', () => {
  const view = { id: 'v', gameRef: { shot: ['01', '31'], game: 'Watch Dogs 2', want: 'x' } };
  it('waits for the owner frame when none is on disk: never an error', () => {
    const r = resolveGameRef(view, {});
    expect(r).toMatchObject({ shots: ['01', '31'], frames: [], waiting: ['01', '31'], status: WAITING });
  });
  it('picks the frame up as soon as it appears, the named game first', () => {
    const r = resolveGameRef(view, framesByShot(['01_street_gta.png', '01_street_wd2.png']));
    expect(r.status).toBe('on disk');
    expect(r.frames[0].game).toBe('Watch Dogs 2');
    expect(r.waiting).toEqual(['31']);
  });
  it('a view with no shot number or an unknown one is a problem of the views file', () => {
    const rows = parseShotList(MD);
    expect(checkShots([view], rows)).toEqual([]);
    expect(checkShots([{ id: 'a', gameRef: { want: 'x' } }], rows)[0]).toMatch(/names no shot list number/);
    expect(checkShots([{ id: 'b', gameRef: { shot: '42' } }], rows)[0]).toMatch(/shot 42 is not on the shot list/);
  });
  it('reports per shot the views and frames, the unused numbers and stray files', () => {
    const r = refsReport([view], parseShotList(MD), framesByShot(['01_a_gta.png', '77_x_gta.png']));
    expect(r.named).toBe(2);
    expect(r.onDisk).toBe(1);
    expect(r.unused).toEqual(['16b', '25']);
    expect(r.viewsWaiting).toEqual([]);
    expect(r.stray).toEqual(['77_x_gta.png']);
  });
  it('every board view names shot list numbers that exist', () => {
    const rows = parseShotList(fs.readFileSync(path.join(ROOT, 'harness/design/reference/games/SHOT_LIST.md'), 'utf8'));
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/benchmark.json'), 'utf8'));
    expect(checkShots(data.views, rows)).toEqual([]);
  });
});
