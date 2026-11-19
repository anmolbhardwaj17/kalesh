// Bake pictures beside the bake's own report (P2-256): a real bake keeps drawing into harness/reports/map, a test bake
// with its own health.json folder draws there, and writePicture lands the file where reportPicture says.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { reportPicture, writePicture } from './graphinput.ts';

const dirs: string[] = [];
const scratch = (): string => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'reportpicture-'));
  dirs.push(d);
  return d;
};
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('reportPicture', () => {
  it('names harness/reports/map for a real bake (the default health.json folder)', () => {
    const root = '/repo';
    expect(reportPicture(root, path.join(root, 'harness', 'reports', 'map'), 'graph_pilot.png')).toBe('harness/reports/map/graph_pilot.png');
  });

  it('names the test folder for a test bake, inside or outside the root', () => {
    const root = '/repo';
    expect(reportPicture(root, '/repo/node_modules/.cache/kalesh-bake/k/full', 'mesh_pilot_cp.png')).toBe('node_modules/.cache/kalesh-bake/k/full/mesh_pilot_cp.png');
    const out = reportPicture(root, '/tmp/bake-1', 'ground_pilot_ito.png');
    expect(out).toBe('../tmp/bake-1/ground_pilot_ito.png');
    expect(path.resolve(root, out)).toBe('/tmp/bake-1/ground_pilot_ito.png');
    expect(out.startsWith('harness/reports')).toBe(false);
  });

  it('refuses a name that is a path, empty, or a dot name', () => {
    for (const bad of ['', '.', '..', 'map/graph.png', '../graph.png', 'a\\b.png']) expect(() => reportPicture('/repo', '/repo/harness/reports/map', bad)).toThrow(/one file name/);
  });

  it('writePicture puts the SVG (and the PNG when sharp loads) in the test folder and nothing under the root reports', async () => {
    const root = scratch();
    const tmp = scratch();
    const rel = reportPicture(root, tmp, 'junctions_pilot_ito.png');
    const files = await writePicture(root, rel, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>', 20);
    expect(files.length).toBeGreaterThanOrEqual(1);
    for (const f of files) expect(path.dirname(path.resolve(root, f))).toBe(path.resolve(tmp));
    expect(fs.existsSync(path.join(tmp, 'junctions_pilot_ito.svg'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'harness'))).toBe(false);
  });
});
