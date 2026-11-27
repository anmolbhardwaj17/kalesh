// P2-365: the reader of harness/data/zone_views.json (tools/plots/zone_views.mjs) and the zone report on the PD-01
// record: a missing zone, a view outside box_km and a ring with no length are refused with a message.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { kmToWorld, loadZone, readZone, viewPrefix, worldToKm, zoneIds } from './zone_views.mjs';
import { parseCli } from './zone_report.mjs';
import { nestedScriptPath } from '../../harness/bin/godotdriver.mjs';

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'zone_views.json'), 'utf8'));
const zone = (over = {}) => ({
  area: 'chandni_chowk_main',
  box_km: [0.6, 0.74, 4.62, 4.88],
  views: [['t_a', 1306.5, -4187.8, 10, 1.7], ['t_top', 1341.6, -4232.8, -1, 320]],
  rings: { t_ring: { group: 'market', m: 150 } },
  places: ['t_place'],
  rows: {},
  ...over,
});

describe('zone_views.json reader', () => {
  it('reads a good zone and the file holds PD-01 with the golden street numbers', () => {
    const r = readZone({ T: zone() }, 'T');
    expect(r).toMatchObject({ ok: true, id: 'T' });
    const pd = loadZone('PD-01', ROOT);
    expect(pd.ok).toBe(true);
    expect(pd.zone.views).toHaveLength(10);
    expect(pd.zone.views.find((v) => v[0] === 'pd01_stand')).toEqual(['pd01_stand', 1323.5, -4168.8, 22, 1.7]);
    expect(pd.zone.rings).toEqual({ pd01_market: { group: 'market', m: 150 }, pd01_fort: { group: 'fort', m: 150 }, pd01_chowk: { group: 'chowk', m: 104 } });
    expect(pd.zone.places).toEqual(['pd01_crossing', 'pd01_forecourt']);
    expect(zoneIds(FILE)).toContain('PD-01');
    expect(zoneIds(FILE).every((k) => !k.startsWith('_'))).toBe(true);
  });

  it('refuses a missing zone, naming the zones the file has', () => {
    const r = readZone({ _format: 'x', T: zone() }, 'PD-99');
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/zone PD-99 is not in harness\/data\/zone_views\.json \(zones: T\)/);
    expect(readZone({ T: zone() }, '').reason).toMatch(/no zone id/);
    expect(readZone({ _format: 'x' }, '_format').ok).toBe(false);
  });

  it('refuses a view outside box_km, naming the view and its km', () => {
    const r = readZone({ T: zone({ views: [['t_far', 2000, -4187.8, 10, 1.7]] }) }, 'T');
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/view t_far at world 2000, -4187.8 \(km 1.3784, 4.655\) is outside box_km/);
  });

  it('refuses a ring with no length, or a length of 0', () => {
    for (const ring of [{ group: 'market' }, { group: 'market', m: 0 }, { group: 'market', m: '150' }]) {
      const r = readZone({ T: zone({ rings: { t_ring: ring } }) }, 'T');
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/ring t_ring has no length/);
    }
    expect(readZone({ T: zone({ rings: { t_ring: { m: 100 } } }) }, 'T').reason).toMatch(/ring t_ring has no blueprint group/);
  });

  it('refuses a bad box, a bad view, a twice listed view and a row view the zone does not have', () => {
    expect(readZone({ T: zone({ box_km: [0.74, 0.6, 4.62, 4.88] }) }, 'T').reason).toMatch(/box_km must be/);
    expect(readZone({ T: zone({ views: [['t_a', 1306.5, -4187.8, 10]] }) }, 'T').reason).toMatch(/a view must be/);
    expect(readZone({ T: zone({ views: [['t_a', 1306.5, -4187.8, 400, 1.7]] }) }, 'T').reason).toMatch(/heading 400/);
    expect(readZone({ T: zone({ views: [['t_a', 1306.5, -4187.8, 10, 1.7], ['t_a', 1306.5, -4187.8, 10, 1.7]] }) }, 'T').reason).toMatch(/listed twice/);
    expect(readZone({ T: zone({ area: '' }) }, 'T').reason).toMatch(/no area/);
    expect(readZone({ T: zone({ rows: { row9: { views: ['t_b'] } } }) }, 'T').reason).toMatch(/rows.row9.views names t_b/);
    expect(readZone({ T: zone({ rows: { row9: { views: ['t_a'], whole_cycle: ['t_top'] } } }) }, 'T').reason).toMatch(/whole_cycle names t_top/);
    expect(readZone({ T: zone({ rows: { row10: { views: { t_x: 'market' } } } }) }, 'T').reason).toMatch(/rows.row10.views names t_x/);
    // P2-600: a mission set's walk_status names only set pieces
    expect(readZone({ T: zone({ walk_status: ['set'] }) }, 'T').ok).toBe(true);
    expect(readZone({ T: zone({ walk_status: ['set', 'closed'] }) }, 'T').reason).toMatch(/walk_status may only list "set"/);
    expect(readZone({ T: zone({ walk_status: 'set' }) }, 'T').reason).toMatch(/walk_status may only list "set"/);
  });

  it('reads a paved street ground check and refuses a bad one (P2-370)', () => {
    const g = { line: [[611.6, -4350.2], [1121.6, -4322]], half_m: 13, asphalt: ['road', 'marking'] };
    expect(readZone({ T: zone({ ground: g }) }, 'T').ok).toBe(true);
    expect(readZone({ T: zone({ ground: { ...g, line: [[611.6, -4350.2]] } }) }, 'T').reason).toMatch(/ground.line must be/);
    expect(readZone({ T: zone({ ground: { ...g, half_m: 0 } }) }, 'T').reason).toMatch(/ground.half_m must be/);
    expect(readZone({ T: zone({ ground: { ...g, asphalt: [] } }) }, 'T').reason).toMatch(/ground.asphalt must list/);
    const pd = loadZone('PD-02', ROOT);
    expect(pd.ok).toBe(true);
    expect(pd.zone.ground.asphalt).toContain('road');
  });

  it('turns world metres and game km into each other with the tile offset, and names the view prefix', () => {
    expect(worldToKm(1323.5, -4168.8)).toEqual([0.7019, 4.636]);
    expect(kmToWorld(0.7019, 4.636)).toEqual([1323.5, -4168.8]);
    expect(viewPrefix('PD-01')).toBe('pd01_');
    expect(viewPrefix('ST-01')).toBe('st01_');
  });
});

describe('zone_report.mjs command line and the driver script runner', () => {
  it('takes --zone and --json only, and prints its usage on --help or a wrong flag', () => {
    expect(parseCli(['--zone', 'PD-01', '--json'])).toEqual({ zone: 'PD-01', json: true });
    expect(parseCli(['--zone=PD-02'])).toEqual({ zone: 'PD-02', json: false });
    expect(parseCli(['--help'])).toMatchObject({ exit: 0, text: expect.stringMatching(/^usage: node tools\/plots\/zone_report.mjs/) });
    expect(parseCli(['--zone', 'PD-01', '--bogus'])).toMatchObject({ exit: 2, text: expect.stringMatching(/unknown --bogus\nusage:/) });
    expect(parseCli([])).toMatchObject({ exit: 2, text: expect.stringMatching(/no --zone/) });
  });

  it('runs only scripts of harness/verify/scripts from a wrapper', () => {
    expect(nestedScriptPath('harness/verify/scripts/zone_views.js', ROOT)).toBe(path.join(ROOT, 'harness', 'verify', 'scripts', 'zone_views.js'));
    expect(() => nestedScriptPath('harness/bin/lib.mjs', ROOT)).toThrow(/not a script of harness\/verify\/scripts/);
    expect(() => nestedScriptPath('harness/verify/scripts/../../bin/godotdriver.mjs', ROOT)).toThrow(/not a script/);
    expect(() => nestedScriptPath('harness/verify/scripts/no_such_script.js', ROOT)).toThrow(/not a script/);
  });
});
