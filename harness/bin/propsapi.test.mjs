// P2-069: the dashboard Props page data and the owner's redo mark through the handler.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { propsData, propsHandler } from './propsapi.mjs';

function tmpRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'props-'));
  fs.mkdirSync(path.join(root, 'harness', 'data'), { recursive: true });
  fs.mkdirSync(path.join(root, 'harness', 'reports', 'reality', 'shots'), { recursive: true });
  fs.mkdirSync(path.join(root, 'harness', 'dashboard'), { recursive: true });
  fs.writeFileSync(path.join(root, 'harness', 'dashboard', 'props.html'), '<!doctype html><title>Props</title>');
  fs.writeFileSync(path.join(root, 'harness', 'data', 'reality_catalog.json'), JSON.stringify({ generated: '2026-11-15', entries: [
    { id: 'plot_bins', name: 'Bins', kind: 'street_prop', usage: { count: 25, areas: { cp_inner_circle: 14 } }, defs: [{ file: 'game/world/plots/plot_kit.gd', line: 391 }] },
    { id: 'bus_stop', name: 'Bus stop', kind: 'street_prop', status: 'missing', usage: { count: 0 } },
  ] }));
  fs.writeFileSync(path.join(root, 'harness', 'data', 'reality_scores.json'), JSON.stringify({ objects: [{ id: 'plot_bins', scores: { shape: 2, size: 6, material: 4, wear: 2, detail: 2, mounting: 5, light: 5, game: 2 }, average: 3.5, pass: false, date: '2026-11-15', notes: 'two boxes' }] }));
  fs.writeFileSync(path.join(root, 'harness', 'reports', 'reality', 'shots', 'plot_bins__q3.png'), 'x');
  return root;
}

describe('props page data', () => {
  it('lists every kind with status, score, usage and shots, worst first', () => {
    const d = propsData(tmpRoot());
    expect(d.rows.map((r) => r.id)).toEqual(['plot_bins', 'bus_stop']);
    expect(d.rows[0]).toMatchObject({ status: 'redo', average: 3.5, usage: 25 });
    expect(d.rows[0].shots).toEqual(['shots/plot_bins__q3.png']);
    expect(d.rows[1].status).toBe('missing');
    expect(d.coverage).toMatchObject({ total: 2, redo: 1, missing: 1 });
  });

  it('a redo mark with a note becomes a line of the redo file', async () => {
    const root = tmpRoot();
    const h = propsHandler(root, path.join(root, 'harness', 'dashboard'));
    const server = http.createServer(async (req, res) => { const url = new URL(req.url, 'http://x'); if (!(await h(req, res, url))) { res.writeHead(404); res.end(); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    try {
      const ok = await fetch(`http://127.0.0.1:${port}/api/props/redo`, { method: 'POST', body: JSON.stringify({ id: 'plot_bins', note: 'real MCD bins are round twin bins on a post' }) });
      expect(ok.status).toBe(200);
      const bad = await fetch(`http://127.0.0.1:${port}/api/props/redo`, { method: 'POST', body: JSON.stringify({ id: 'nope' }) });
      expect(bad.status).toBe(400);
      const page = await fetch(`http://127.0.0.1:${port}/props`);
      expect(page.status).toBe(200);
      const lines = fs.readFileSync(path.join(root, 'harness', 'state', 'props_redo.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ id: 'plot_bins', note: 'real MCD bins are round twin bins on a post', by: 'owner', done: false, kind: 'redo' });
      expect(propsData(root).rows[0].open).toBe(1);
    } finally { server.close(); }
  });
});
