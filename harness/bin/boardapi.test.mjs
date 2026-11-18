// P2-084: the dashboard Board page data (latest run, gaps, sheets, replay) from a scratch report folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { describe, it, expect } from 'vitest';
import { boardData, refsSummary, boardHandler } from './boardapi.mjs';

describe('board page data', () => {
  it('reads the latest run, its gaps, sheets and the newest replay', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    const base = path.join(root, 'harness', 'reports', 'benchmark');
    fs.mkdirSync(path.join(base, 'r1', 'sheets'), { recursive: true });
    fs.mkdirSync(path.join(base, 'rp'), { recursive: true });
    fs.writeFileSync(path.join(base, 'r1', 'run.json'), JSON.stringify({ run: 'r1', builds: { current: ['a'] } }));
    fs.writeFileSync(path.join(base, 'r1', 'board.jpg'), 'x');
    fs.writeFileSync(path.join(base, 'r1', 'sheets', 'a.jpg'), 'x');
    fs.writeFileSync(path.join(base, 'r1', 'gaps.json'), JSON.stringify({ ranked: [{ view: 'a', weight: 5 }] }));
    fs.writeFileSync(path.join(base, 'rp', 'replay.json'), JSON.stringify({ caught: 1, complaints: 1, results: [] }));
    fs.writeFileSync(path.join(base, 'latest.json'), JSON.stringify({ run: 'r1', replay: { run: 'rp' } }));
    const d = boardData(root);
    expect(d.run).toBe('r1');
    expect(d.board).toBe('/bfile/r1/board.jpg');
    expect(d.sheets).toEqual([{ key: 'a', src: '/bfile/r1/sheets/a.jpg' }]);
    expect(d.gaps[0].view).toBe('a');
    expect(d.replay.caught).toBe(1);
    expect(d.runs).toEqual(['r1']);
    fs.rmSync(root, { recursive: true, force: true });
  });
  it('counts the reference frames on disk and the views waiting for the owner frame', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    const games = path.join(root, 'harness', 'design', 'reference', 'games');
    fs.mkdirSync(games, { recursive: true });
    fs.mkdirSync(path.join(root, 'harness', 'data'), { recursive: true });
    fs.writeFileSync(path.join(games, 'SHOT_LIST.md'), '## Part A: x\n| 01 | street | a | day | b |\n| 02 | dusk | a | dusk | b |\n');
    fs.writeFileSync(path.join(root, 'harness', 'data', 'benchmark.json'), JSON.stringify({ views: [{ id: 'a', gameRef: { shot: ['01'] } }, { id: 'b', gameRef: { shot: ['02'] } }] }));
    expect(refsSummary(root)).toEqual({ shots: 2, named: 2, onDisk: 0, views: 2, waiting: 2 });
    fs.writeFileSync(path.join(games, '01_street_gta.png'), 'x');
    expect(refsSummary(root)).toEqual({ shots: 2, named: 2, onDisk: 1, views: 2, waiting: 1 });
    expect(refsSummary(path.join(root, 'nothing'))).toBeNull();
    fs.rmSync(root, { recursive: true, force: true });
  });
  it('says there is no run yet', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    fs.mkdirSync(path.join(root, 'harness', 'reports', 'benchmark'), { recursive: true });
    expect(boardData(root).run).toBe(null);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('P2-143: the page data carries the target board even with no run; a Sign click writes his words; refusals are 400', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    const put = (rel, data) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), typeof data === 'string' ? data : JSON.stringify(data)); };
    const fr = (id, kind, file, extra = {}) => ({ id, kind, file, why: 'w', signed: null, ...extra });
    const g = (id, n, s) => fr(id, 'game', `harness/design/reference/games/${n}_x_${s}.jpg`, { game: s === 'gta' ? 'GTA V' : 'Watch Dogs 2', shot: n });
    const ph = (id) => fr(id, 'photo', `harness/design/target/PD-01/${id}.jpg`, { date: '2025-12-01', author: 'A', lic: 'CC0', source: 'https://example.org/p', title: 't' });
    const L = (p) => ({ frames: [g(`${p}g1`, '01', 'gta'), g(`${p}g2`, '02', 'wd2'), ph(`${p}p1`), ph(`${p}p2`)] });
    put('harness/data/target_board.json', { districts: [{ id: 'pd01', district: 'PD', name: 'Red Fort crossing', street: 'market front', zones: ['PD-01'], lights: { day: L('d'), dusk: L('k'), night: L('n') } }] });
    for (const x of ['harness/design/reference/games/01_x_gta.jpg', 'harness/design/target/PD-01/dp1.jpg']) put(x, 'jpg bytes');
    fs.mkdirSync(path.join(root, 'harness', 'reports', 'benchmark'), { recursive: true });
    const d = boardData(root);
    expect(d.run).toBeNull();
    expect(d.target.counts).toEqual({ frames: 12, signed: 0, missing: 8 });
    expect(d.target.districts[0].lights.map((l) => l.light)).toEqual(['day', 'dusk', 'night']);
    expect(d.target.districts[0].lights[0].frames[0]).toMatchObject({ id: 'dg1', kind: 'game', judgedFor: 'craft', onDisk: true, src: '/tfile/dg1', status: 'default', statusText: 'default, not signed' });
    // the page itself has a Sign button per frame and posts to the sign endpoint
    const page = fs.readFileSync(path.join(import.meta.dirname, '..', 'dashboard', 'board.html'), 'utf8');
    for (const s of ['/api/board/target/sign', 'Sign</button>', 'statusText', 'Target board']) expect(page).toContain(s);
    const handle = boardHandler(root, path.join(root, 'nodash'));
    const server = http.createServer(async (req, res) => { if (!(await handle(req, res, new URL(req.url, 'http://x')))) { res.writeHead(404); res.end(); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const sign = (body) => fetch(`${base}/api/board/target/sign`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
    try {
      expect((await fetch(`${base}/tfile/dg1`)).status).toBe(200);
      expect((await fetch(`${base}/tfile/dg2`)).status).toBe(404);
      expect((await fetch(`${base}/tfile/nope`)).status).toBe(404);
      for (const [body, why] of [['{bad', 'bad json'], [{ frame: 'dg1', words: '  ' }, "owner's words"], [{ frame: 'zz', words: 'yes' }, 'no frame zz'], [{ frame: 'dg2', words: 'yes' }, 'not on this machine']]) {
        const r = await sign(body);
        expect(r.status, JSON.stringify(body)).toBe(400);
        expect((await r.json()).error).toContain(why);
      }
      expect(boardData(root).target.counts.signed).toBe(0);
      const ok = await sign({ frame: 'dp1', words: 'Yes, this is Chandni Chowk' });
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({ ok: true, frame: 'dp1', entry: 'pd01', light: 'day', signed: { by: 'owner', words: 'Yes, this is Chandni Chowk' } });
      const after = (await (await fetch(`${base}/api/board`)).json()).target;
      expect(after.counts.signed).toBe(1);
      expect(after.districts[0].lights[0].frames[2]).toMatchObject({ id: 'dp1', status: 'signed', signed: { words: 'Yes, this is Chandni Chowk' } });
      expect(after.districts[0].lights[0].frames[2].statusText).toMatch(/^signed by the owner \d{4}-\d{2}-\d{2}$/);
    } finally {
      server.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
