// P2-084: the dashboard Board page data (latest run, gaps, sheets, replay) from a scratch report folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { boardData } from './boardapi.mjs';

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
  it('says there is no run yet', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    fs.mkdirSync(path.join(root, 'harness', 'reports', 'benchmark'), { recursive: true });
    expect(boardData(root).run).toBe(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
