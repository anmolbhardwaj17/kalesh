// P2-794: the element bench tool (tools/look/bench.mjs): the bench file schema, its refusals (exit 2), the shot checks
// and the sheet layout. No game: the sheet is drawn from made-up frames in a scratch folder.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { benchProblems, punchAttach, shotRows, readBench, BenchError, columns, sheetLayout, drawSheet, checkRecs, parseBenchLog, frameName, shotName, shortSource, DISTS, LIGHTS } from './bench.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOOL = path.join(REPO, 'tools/look/bench.mjs');
const fixture = () => JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/benches/fixture.json'), 'utf8'));
const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
/** A scratch root with one bench file and its photo files copied. */
function rootWith(element, bench) {
  const root = scratch();
  fs.mkdirSync(path.join(root, 'harness/data/benches'), { recursive: true });
  fs.writeFileSync(path.join(root, 'harness/data/benches', `${element}.json`), JSON.stringify(bench));
  for (const s of bench.samples || []) {
    const f = s?.photo?.file;
    if (typeof f === 'string' && fs.existsSync(path.join(REPO, f))) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.copyFileSync(path.join(REPO, f), path.join(root, f)); }
  }
  return root;
}
const run = (root, ...args) => spawnSync('node', [TOOL, ...args], { cwd: REPO, encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });

describe('bench file schema', () => {
  it('the shipped fixture and the timing bench pass, with their photo files present', () => {
    expect(benchProblems(fixture(), 'fixture', { root: REPO })).toEqual([]);
    expect(readBench(REPO, 'fixture').samples.map((s) => s.kind)).toEqual(['place', 'person']);
    expect(readBench(REPO, 'fixture5').samples).toHaveLength(5);
  });
  it('names each problem of a sample', () => {
    const b = fixture();
    delete b.samples[0].photo.date;
    b.samples[1].photo.source = '';
    expect(benchProblems(b, 'fixture')).toEqual(['sample 1 (s1): photo has no date (YYYY, YYYY-MM or YYYY-MM-DD)', 'sample 2 (s2): photo has no source']);
    const c = fixture();
    c.samples[0].kind = 'vehicle';
    c.samples[1].id = 's1';
    delete c.samples[1].row;
    c.samples[0].h = 0.1;
    const p = benchProblems(c, 'other');
    expect(p[0]).toMatch(/element is "fixture", the file name says other/);
    expect(p.some((x) => /unknown kind "vehicle"/.test(x))).toBe(true);
    expect(p.some((x) => /id repeated/.test(x))).toBe(true);
    expect(p.some((x) => /names its crowd row/.test(x))).toBe(true);
    expect(p.some((x) => /h \(target height/.test(x))).toBe(true);
  });
  it('the ground bench (P2-795) carries 5 samples and every punch row on exactly one sample', () => {
    const g = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/benches/ground.json'), 'utf8'));
    expect(benchProblems(g, 'ground')).toEqual([]);
    expect(g.samples).toHaveLength(5);
    expect(punchAttach(g)).toMatchObject({ rows: 16, attached: 16, open: [], unknown: [], twice: [] });
    for (const s of g.samples) expect(s.faults.length).toBeGreaterThanOrEqual(3);
  });
  it('the people bench (P2-803) carries 5 persons, each standing and in the walk, and its 20 rows on a sample or the rollout', () => {
    const g = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/benches/people.json'), 'utf8'));
    expect(benchProblems(g, 'people', { root: REPO })).toEqual([]);
    expect(g.samples.map((x) => x.kind)).toEqual(['person', 'person', 'person', 'person', 'person']);
    expect(punchAttach(g)).toMatchObject({ rows: 20, open: [], unknown: [], twice: [], rolloutUnknown: [], rolloutAndSample: [] });
    expect(punchAttach(g).attached + punchAttach(g).rollout).toBe(20);
    expect(shotRows(g)).toHaveLength(10);
    const tones = g.samples.map((x) => x.skin[0]);
    expect(Math.min(...tones)).toBe(0);
    expect(Math.max(...tones)).toBe(1);
    for (const x of g.samples) expect(x.faults.length).toBeGreaterThanOrEqual(3);
    for (const x of g.samples) expect(x.faults.length).toBeLessThanOrEqual(6);
  });
  it('a person with a walk clip is two rows, standing then in the walk; walk and skin are checked', () => {
    const b = fixture();
    b.samples[1].walk = 'walk_b';
    b.samples[1].skin = [1, -1, 0.3, 0.2];
    expect(benchProblems(b, 'fixture')).toEqual([]);
    const r = shotRows(b);
    expect(r.map((x) => [x.id, x.clip, x.pose])).toEqual([['s1', undefined, undefined], ['s2', 'idle_e', 'stand'], ['s2w', 'walk_b', 'walk']]);
    expect(r[2].photo).toEqual(b.samples[1].photo);
    expect(r[2].name).toMatch(/in the walk$/);
    const c = fixture();
    c.samples[0].walk = 'walk_b';
    c.samples[1].skin = [2, -1, 0, 0];
    const p = benchProblems(c, 'fixture');
    expect(p).toContain('sample 1 (s1): walk must be a walk clip id of a person');
    expect(p).toContain('sample 2 (s2): skin must be [tone 0..1, age (-1 the body\'s), tan, blush]');
    const d = fixture();
    d.samples[0].id = 's2w';
    d.samples[1].walk = 'walk_b';
    expect(benchProblems(d, 'fixture')).toContain('sample s2: its walk row s2w is another sample\'s id');
  });
  it('a rollout row is attached without a sample; a row on both or not in the list is named', () => {
    const b = { ...fixture(), punch: ['1', '2', '3'], rollout: ['2', '3', '7'] };
    b.samples[0].punch = ['1', '3'];
    expect(punchAttach(b)).toMatchObject({ rows: 3, attached: 2, rollout: 1, open: [], rolloutUnknown: ['7'], rolloutAndSample: ['3'] });
    const p = benchProblems(b, 'fixture');
    expect(p).toContain('rollout rows not in the bench\'s punch list: 7');
    expect(p).toContain('punch rows both on a sample and on the rollout: 3');
  });
  it('names a punch row on two samples, on none, or not in the list', () => {
    const b = { ...fixture(), punch: ['1', '2', '3'] };
    b.samples[0].punch = ['1', '9'];
    b.samples[1].punch = ['1'];
    expect(punchAttach(b)).toMatchObject({ rows: 3, attached: 0, open: ['2', '3'], unknown: ['9'], twice: ['1 (s1, s2)'] });
    const p = benchProblems(b, 'fixture');
    expect(p).toContain('punch rows on a sample but not in the bench\'s punch list: 9');
    expect(p).toContain('punch rows on two samples: 1 (s1, s2)');
  });
  it('wants 1 to 6 samples, a place [x, z] and a compass heading', () => {
    expect(benchProblems({ element: 'e', samples: [] }, 'e')).toEqual(['samples must be a list of 1 to 6 samples (an element bench has 4 or 5)']);
    const b = fixture();
    b.samples[0].at = [1, 2, 3];
    b.samples[0].heading = 360;
    const p = benchProblems(b, 'fixture');
    expect(p).toContain('sample 1 (s1): at must be [x, z] in world metres');
    expect(p.some((x) => /heading must be compass degrees/.test(x))).toBe(true);
  });
  it('readBench refuses a wrong element name or a missing photo file with code 2', () => {
    expect(() => readBench(REPO, 'no_such_bench')).toThrow(BenchError);
    try { readBench(REPO, '../x'); } catch (e) { expect(e.code).toBe(2); }
    const b = fixture();
    b.samples[0].photo.file = 'harness/design/reference/none.jpg';
    const root = rootWith('fixture', b);
    expect(() => readBench(root, 'fixture')).toThrow(/photo file harness\/design\/reference\/none.jpg is missing/);
  });
});

describe('bench command refusals', () => {
  it('a wrong element exits 2 and lists the benches', () => {
    const r = run(rootWith('fixture', fixture()), 'nope');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/no bench nope: .* \(benches: fixture\)/);
  });
  it('a sample with no photo date or source exits 2', () => {
    const b = fixture();
    delete b.samples[1].photo.date;
    let r = run(rootWith('fixture', b), 'fixture', '--draw');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/photo has no date/);
    const c = fixture();
    delete c.samples[0].photo.source;
    r = run(rootWith('fixture', c), 'fixture', '--draw');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/photo has no source/);
  });
  it('an unknown kind exits 2', () => {
    const b = fixture();
    b.samples[0].kind = 'tree';
    const r = run(rootWith('fixture', b), 'fixture', '--draw');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/unknown kind "tree" \(place, person\)/);
  });
  it('a wrong flag or label prints the usage and exits 2; --help exits 0', () => {
    const root = rootWith('fixture', fixture());
    let r = run(root, 'fixture', '--bogus');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/unknown --bogus[\s\S]*usage: node tools\/look\/bench.mjs/);
    r = run(root, 'fixture', '--label', 'later');
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/--label must be before or after/);
    r = run(root);
    expect(r.status).toBe(2);
    r = run(root, '--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^usage:/);
  });
});

describe('shot checks', () => {
  const recsFor = (b, f = () => ({})) => b.samples.flatMap((s) => LIGHTS.flatMap(({ light, time }) => DISTS.map((d) => ({ sample: s.id, dist: d, light, hour: time, camDist: d, shot: shotName(b.element, s.id, d, light), ...f(s, d, light) }))));
  it('passes every distance within 10 percent at its light hour', () => {
    expect(checkRecs(fixture(), recsFor(fixture(), (s, d) => ({ camDist: d * 1.09 })))).toEqual([]);
  });
  it('names a shot 12 percent off, a wrong clock and a missing shot', () => {
    const b = fixture();
    const recs = recsFor(b, (s, d, light) => (s.id === 's1' && d === 3 && light === 'day' ? { camDist: 3.36 } : s.id === 's2' && d === 10 && light === 'night' ? { hour: 22.5 } : {})).filter((r) => !(r.sample === 's2' && r.dist === 1.5 && r.light === 'day'));
    expect(checkRecs(b, recs)).toEqual(['s1 3 m day: camera 3.36 m from the target (within 10 %)', 's2 1.5 m day: no shot', 's2 10 m night: clock 22:30 (want 22:00)']);
  });
  it('reads the records from the script log line', () => {
    const out = 'script harness/verify/scripts/element_bench.js: ok\n12.40 tiles in\n13.02 BENCH [{"sample":"s1","dist":1.5,"camDist":1.5}]\nconsole errors: 0';
    expect(parseBenchLog(out)).toEqual([{ sample: 's1', dist: 1.5, camDist: 1.5 }]);
    expect(parseBenchLog('no line')).toBe(null);
  });
});

describe('sheet layout', () => {
  it('has 7 cells a row: the photo, then 1.5, 3, 10 m by day, then by night', () => {
    expect(columns().map((c) => c.title)).toEqual(['photo', '1.5 m day 15:00', '3 m day 15:00', '10 m day 15:00', '1.5 m night 22:00', '3 m night 22:00', '10 m night 22:00']);
    const L = sheetLayout(fixture().samples);
    expect(L.width).toBe(1600);
    expect(L.rows).toHaveLength(2);
    for (const row of L.rows) {
      expect(row.tiles).toHaveLength(7);
      for (const t of row.tiles) { expect(t.left + t.width).toBeLessThanOrEqual(1600); expect(t.captionTop + L.caption).toBeLessThanOrEqual(L.height); }
    }
    expect(L.rows[1].labelTop).toBeGreaterThanOrEqual(L.rows[0].tiles[0].captionTop + L.caption);
  });
  it('shortens a Commons source to the file name', () => {
    expect(shortSource('https://commons.wikimedia.org/wiki/File:Lal_qila_from_chandni_chowk.jpg')).toBe('Commons Lal_qila_from_chandni_chowk.jpg');
    expect(shortSource('x'.repeat(60))).toHaveLength(40);
  });
  it('draws a 1600 px sheet under 2 MB from the frames, grey tiles for the missing ones', async () => {
    const b = fixture();
    const frames = scratch();
    let i = 0;
    for (const s of b.samples) for (const { light } of LIGHTS) for (const d of DISTS) {
      if (s.id === 's2' && d === 10 && light === 'night') continue;
      await sharp({ create: { width: 1280, height: 720, channels: 3, background: { r: 40 + i * 9, g: 90, b: 140 } } }).png().toFile(path.join(frames, frameName(s.id, d, light)));
      i++;
    }
    const file = path.join(scratch(), 'sheet.jpg');
    const s = await drawSheet({ root: REPO, bench: b, frames, recs: [], file });
    expect(s.width).toBe(1600);
    expect(s.bytes).toBeLessThan(2 * 1024 * 1024);
    expect(s.missing).toEqual(['s2 10 m night']);
    const m = await sharp(file).metadata();
    expect([m.width, m.height]).toEqual([1600, sheetLayout(b.samples).height]);
  });
});
