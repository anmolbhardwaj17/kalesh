// P2-764: the dailies sheet layout and the first-run case (no earlier run), drawn on a scratch folder.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { finishViews, sheetLayout, lastRunBefore, listRuns, drawSheet, COLUMNS } from './dailies.mjs';

const zoneViews = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../data/zone_views.json', import.meta.url)), 'utf8'));
const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dailies-'));
const frame = (file, rgb) => sharp({ create: { width: 320, height: 180, channels: 3, background: rgb } }).png().toFile(file);
const pixel = async (file, x, y) => {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
};

describe('dailies', () => {
  it('takes the nine eye-height views of PD-01 (all but the top view)', () => {
    const v = finishViews(zoneViews);
    expect(v).toHaveLength(9);
    expect(v).not.toContain('pd01_top');
  });

  it('lays out 9 rows of 4 tiles, 1600 px wide, columns last day, today day, last night, today night', () => {
    const L = sheetLayout(finishViews(zoneViews));
    expect(L.width).toBe(1600);
    expect(L.rows).toHaveLength(9);
    expect(COLUMNS.map((c) => `${c.run} ${c.light}`)).toEqual(['last day', 'today day', 'last night', 'today night']);
    for (const r of L.rows) {
      expect(r.tiles).toHaveLength(4);
      for (const t of r.tiles) {
        expect(t.left + t.width).toBeLessThanOrEqual(1600);
        expect(t.top + t.height).toBeLessThanOrEqual(L.height);
        expect(Math.abs(t.width / t.height - 16 / 9)).toBeLessThan(0.01);
      }
      // tiles of a row do not overlap
      for (let i = 1; i < 4; i++) expect(r.tiles[i].left).toBeGreaterThanOrEqual(r.tiles[i - 1].left + r.tiles[i - 1].width);
    }
    // rows do not overlap
    for (let i = 1; i < 9; i++) expect(L.rows[i].labelTop).toBeGreaterThanOrEqual(L.rows[i - 1].tiles[0].top + L.tileH);
  });

  it('picks the newest earlier run as last, null on the first run', () => {
    const d = scratch();
    expect(listRuns(path.join(d, 'none'))).toEqual([]);
    for (const r of ['2026-12-01_1900_aaa', '2026-12-02_0900_bbb', '2026-12-02_2000_ccc']) fs.mkdirSync(path.join(d, r));
    fs.writeFileSync(path.join(d, 'stray.txt'), '');
    expect(lastRunBefore(d, '2026-12-01_1900_aaa')).toBeNull();
    expect(lastRunBefore(d, '2026-12-02_2000_ccc')).toBe('2026-12-02_0900_bbb');
    expect(lastRunBefore(d, '2026-12-02_0900_bbb')).toBe('2026-12-01_1900_aaa');
  });

  it('draws the first run with grey "no earlier run" tiles in the last columns and the frames in today', async () => {
    const d = scratch();
    const views = finishViews(zoneViews);
    const today = path.join(d, 'runs', '2026-12-02_2000_abc');
    fs.mkdirSync(today, { recursive: true });
    for (const v of views) { await frame(path.join(today, `${v}_day.png`), '#c81e1e'); await frame(path.join(today, `${v}_night.png`), '#1e1ec8'); }
    const s = await drawSheet({ views, runs: { today: { dir: today, label: 'today' }, last: null }, file: path.join(d, '2026-12-02.jpg') });
    const L = sheetLayout(views);
    const meta = await sharp(s.file).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([1600, L.height, 'jpeg']);
    expect(s.bytes).toBeLessThan(2 * 1024 * 1024);
    expect(s.missing).toEqual([]);
    const mid = (t) => [t.left + Math.round(t.width / 2), t.top + Math.round(t.height / 2) + 30];
    const [lastDay, todayDay, , todayNight] = L.rows[4].tiles;
    const red = await pixel(s.file, ...mid(todayDay));
    expect(red[0]).toBeGreaterThan(150);
    expect(red[2]).toBeLessThan(80);
    const blue = await pixel(s.file, ...mid(todayNight));
    expect(blue[2]).toBeGreaterThan(150);
    const grey = await pixel(s.file, ...mid(lastDay));
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(20);
    expect(grey[0]).toBeLessThan(80);
  });

  it('puts the earlier run in the last columns and names a missing frame', async () => {
    const d = scratch();
    const views = finishViews(zoneViews).slice(0, 2);
    const last = path.join(d, 'a');
    const today = path.join(d, 'b');
    fs.mkdirSync(last); fs.mkdirSync(today);
    for (const v of views) for (const l of ['day', 'night']) { await frame(path.join(last, `${v}_${l}.png`), '#1ec81e'); await frame(path.join(today, `${v}_${l}.png`), '#c81e1e'); }
    fs.rmSync(path.join(today, `${views[1]}_night.png`));
    const s = await drawSheet({ views, runs: { today: { dir: today, label: 'b' }, last: { dir: last, label: 'a' } }, file: path.join(d, 's.jpg') });
    expect(s.missing).toEqual([`today ${views[1]}_night`]);
    const t = sheetLayout(views).rows[0].tiles[0];
    const g = await pixel(s.file, t.left + 100, t.top + 100);
    expect(g[1]).toBeGreaterThan(150);
  });
});
