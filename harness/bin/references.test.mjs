import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { parseShotList, parseFrameFile, gameKey, targetsOf, entryProblems, referencesView, readReferences, referencesHandler, MIN_WIDTH } from './references.mjs';

const MD = `# Shot list
## Part A: both games
| # | What | Distance | Light | Where |
|---|---|---|---|---|
| 01 | Crowded street | street level | day | Little Seoul |
| 16b | Lane with cables | in the lane | day | same |
## Part D: golden street
| # | What | Distance | Light | Where |
|---|---|---|---|---|
| 31 | Big junction | 20 to 40 m | day | Legion Square |
## Part B: games closer to us
| # | What | Where | Used for |
|---|---|---|---|
| 25 | Indian bazaar | Hitman 2 Mumbai | Stall density |
## Part C: films
| 40 | Delhi-6 roofs | x | y |
## The bigger board
| 41 | not a shot | a | b | c |
`;
const rows = parseShotList(MD);
const byNum = new Map(rows.map((r) => [r.num, r]));
const found = (shot, game, file, extra = {}) => ({ shot, game, status: 'found', file, sourcePage: 'https://example.org/p', imageUrl: 'https://example.org/i.jpg', resolution: '1920x1080', why: 'matches the row', confidence: 'high', ...extra });

describe('shot list rows', () => {
  it('reads Parts A, D and B and leaves out Part C and later sections', () => {
    expect(rows.map((r) => `${r.part}${r.num}`)).toEqual(['A01', 'A16b', 'D31', 'B25']);
    expect(byNum.get('31')).toMatchObject({ what: 'Big junction', distance: '20 to 40 m', light: 'day', where: 'Legion Square' });
    expect(byNum.get('25')).toMatchObject({ what: 'Indian bazaar', where: 'Hitman 2 Mumbai', usedFor: 'Stall density', light: '' });
  });
  it('asks both games for A and D, the named game for B', () => {
    expect(targetsOf(rows).map((t) => `${t.num}:${t.game}`)).toEqual(['01:gta', '01:wd2', '16b:gta', '16b:wd2', '31:gta', '31:wd2', '25:game']);
  });
  it('is empty for empty input', () => { expect(parseShotList('')).toEqual([]); expect(parseShotList(null)).toEqual([]); });
});

describe('frame file names', () => {
  it('reads the number and the game suffix', () => {
    expect(parseFrameFile('05_footpath_close_gta.png')).toEqual({ num: '05', suffix: 'gta', key: 'gta' });
    expect(parseFrameFile('16b_lane-cables_wd2.jpg')).toMatchObject({ num: '16b', key: 'wd2' });
    expect(parseFrameFile('25_bazaar_hitman2.webp')).toMatchObject({ suffix: 'hitman2', key: 'game' });
    expect(gameKey('GTAV')).toBe('gta');
  });
  it('refuses other names, folders and file types', () => {
    for (const n of ['footpath_gta.png', '05_gta.png', '5_x_gta.png', '05_x_gta.gif', '../05_x_gta.png', 'a/05_x_gta.png', '05 x gta.png', '', null]) expect(parseFrameFile(n)).toBe(null);
  });
});

describe('entry checks', () => {
  it('passes a complete found entry and a not found entry with its reason', () => {
    expect(entryProblems(found('01', 'gta', '01_street_gta.jpg'), byNum, ['01_street_gta.jpg'])).toEqual([]);
    expect(entryProblems({ shot: '25', game: 'game', status: 'not found', reason: 'only HUD shots' }, byNum)).toEqual([]);
  });
  it('refuses an unknown shot, the wrong game for the part and a not found entry without reason', () => {
    expect(entryProblems(found('99', 'gta', '99_x_gta.jpg'), byNum)[0]).toMatch(/not in Parts A, B or D/);
    expect(entryProblems(found('25', 'gta', '25_x_gta.jpg'), byNum).join()).toMatch(/game must be game for Part B/);
    expect(entryProblems({ shot: '01', game: 'wd2', status: 'not found' }, byNum).join()).toMatch(/needs the reason/);
    expect(entryProblems({ shot: '01', game: 'wd2', status: 'not found', reason: 'x', file: '01_a_wd2.jpg' }, byNum).join()).toMatch(/has no file/);
  });
  it('refuses a narrow frame, a file not on disk, a misnamed file and missing fields', () => {
    expect(entryProblems(found('01', 'gta', '01_street_gta.jpg', { resolution: `${MIN_WIDTH - 1}x720` }), byNum).join()).toMatch(/under 1280/);
    expect(entryProblems(found('01', 'gta', '01_street_gta.jpg', { resolution: `${MIN_WIDTH}x720` }), byNum)).toEqual([]);
    expect(entryProblems(found('01', 'gta', '01_street_gta.jpg'), byNum, []).join()).toMatch(/not in the folder/);
    expect(entryProblems(found('01', 'gta', '31_street_gta.jpg'), byNum).join()).toMatch(/names shot 31/);
    expect(entryProblems(found('01', 'gta', '01_street_wd2.jpg'), byNum).join()).toMatch(/is a wd2 frame/);
    const p = entryProblems(found('01', 'gta', '01_street_gta.jpg', { sourcePage: 'file:///x', why: ' ', confidence: 'sure', resolution: 'big' }), byNum).join();
    for (const w of ['sourcePage must be', 'why line is empty', 'confidence must be', 'resolution must be']) expect(p).toContain(w);
  });
});

describe('references view', () => {
  const frames = { updated: '2026-11-18', frames: [
    found('01', 'gta', '01_street_gta.jpg'),
    { shot: '01', game: 'wd2', status: 'not found', reason: 'no clean shot' },
    found('31', 'gta', '31_junction_gta.jpg', { resolution: '1000x600' }),
    found('31', 'gta', '31_junction2_gta.jpg'),
  ] };
  const v = referencesView(MD, frames, ['01_street_gta.jpg', '31_junction_gta.jpg', '31_junction2_gta.jpg', 'extra_gta.png']);
  it('counts found per part and game and lists every open target', () => {
    expect(v.found).toBe(1);
    expect(v.total).toBe(7);
    expect(v.coverage.A).toEqual({ gta: { found: 1, total: 2 }, wd2: { found: 0, total: 2 } });
    expect(v.adPct).toEqual({ gta: 33.3, wd2: 0 });
    expect(v.missing.map((m) => `${m.num}:${m.game}:${m.state}`)).toEqual(['01:wd2:not found', '16b:gta:open', '16b:wd2:open', '31:gta:problem', '31:wd2:open', '25:game:open']);
    expect(v.missing[0].reason).toBe('no clean shot');
  });
  it('flags a duplicate target, a bad entry and frames frames.json does not list', () => {
    expect(v.problems.join()).toMatch(/31 gta: listed twice/);
    expect(v.problems.join()).toMatch(/under 1280/);
    expect(v.stray).toEqual(['extra_gta.png']);
  });
  it('handles no frames.json and a frames.json without a list', () => {
    const e = referencesView(MD, null, []);
    expect(e.found).toBe(0);
    expect(e.missing).toHaveLength(7);
    expect(referencesView(MD, { frames: 'x' }).problems[0]).toMatch(/no frames list/);
  });
});

describe('folder and dashboard routes (scratch folder)', () => {
  let dir;
  let server;
  afterEach(() => { if (server) server.close(); server = null; if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
  const scratch = () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refs-'));
    fs.writeFileSync(path.join(dir, 'SHOT_LIST.md'), MD);
    fs.writeFileSync(path.join(dir, '01_street_gta.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'not an image');
    return dir;
  };
  const get = (port, p) => new Promise((resolve, reject) => http.get({ port, path: p }, (r) => { const b = []; r.on('data', (c) => b.push(c)); r.on('end', () => resolve({ code: r.statusCode, type: r.headers['content-type'], body: Buffer.concat(b) })); }).on('error', reject));
  it('reads a folder without frames.json, and a broken frames.json', () => {
    scratch();
    expect(readReferences(dir).problems[0]).toBe('no frames.json yet');
    fs.writeFileSync(path.join(dir, 'frames.json'), '{ broken');
    expect(readReferences(dir).problems[0]).toMatch(/does not parse/);
  });
  it('serves the view and only plain image names from the folder', async () => {
    scratch();
    fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify({ frames: [found('01', 'gta', '01_street_gta.jpg')] }));
    const h = referencesHandler(dir);
    server = http.createServer(async (req, res) => { if (!(await h(req, res, new URL(req.url, 'http://x')))) { res.writeHead(418); res.end(); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const api = await get(port, '/api/references');
    expect(api.code).toBe(200);
    const j = JSON.parse(api.body.toString());
    expect(j.found).toBe(1);
    expect(j.rows[0].targets[0]).toMatchObject({ state: 'found', file: '01_street_gta.jpg' });
    const img = await get(port, '/refimg/01_street_gta.jpg');
    expect(img.code).toBe(200);
    expect(img.type).toBe('image/jpeg');
    for (const bad of ['/refimg/notes.txt', '/refimg/SHOT_LIST.md', '/refimg/..%2Fx.png', '/refimg/missing_gta.png', '/refimg/%E0%A4%A']) expect((await get(port, bad)).code).toBe(404);
    expect((await get(port, '/other')).code).toBe(418);
  });
});
