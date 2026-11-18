// P2-084: the dashboard Board page data (latest run, gaps, sheets, replay) from a scratch report folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { boardData, refsSummary } from './boardapi.mjs';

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
});
