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

  it('P2-137: every score shows its scorer; a builder score is unverified and never a pass, a judge score counts', () => {
    const root = tmpRoot();
    const all = (v) => ({ shape: v, size: v, material: v, wear: v, detail: v, mounting: v, light: v, game: v });
    fs.writeFileSync(path.join(root, 'harness', 'data', 'reality_scores.json'), JSON.stringify({ objects: [
      { id: 'plot_bins', scores: all(9), average: 9, pass: true, by: 'builder (self score)', date: '2026-11-15' },
      { id: 'tunnel_wall', scores: all(8.5), average: 8.5, pass: true, by: 'builder', date: '2026-11-15' },
    ] }));
    const d = propsData(root);
    const bins = d.rows.find((r) => r.id === 'plot_bins');
    expect(bins).toMatchObject({ status: 'unverified', scorer: 'builder', verified: false, score: { scorer: 'builder', verified: false, meets: true, pass: false } });
    expect(d.rows.find((r) => r.id === 'tunnel_wall')).toMatchObject({ scorer: 'builder', verified: false, score: { pass: false } });
    expect(d.rows.find((r) => r.id === 'bus_stop')).toMatchObject({ scorer: null, verified: false, score: null });
    expect(d.coverage).toMatchObject({ ok: 0, unverified: 1, byScorer: { builder: 2, judge: 0 }, verifiedScores: 0, unverifiedScores: 2 });
    fs.writeFileSync(path.join(root, 'harness', 'data', 'reality_scores.json'), JSON.stringify({ objects: [{ id: 'plot_bins', scorer: 'judge', scores: all(9), average: 9, pass: true, by: 'look judge RL-01 2026-11-18', date: '2026-11-18' }] }));
    const j = propsData(root);
    expect(j.rows.find((r) => r.id === 'plot_bins')).toMatchObject({ status: 'ok', scorer: 'judge', verified: true, score: { pass: true } });
    expect(j.coverage).toMatchObject({ ok: 1, byScorer: { judge: 1 }, verifiedScores: 1 });
  });

  it('P2-148: rows carry the asset library line (source, state, licence); a kind only in the library still shows', () => {
    const root = tmpRoot();
    const d0 = propsData(root);
    expect(d0.library).toBe(null);
    expect(d0.rows[0].lib).toBe(null);
    const kind = (id, extra) => ({ id, name: id, class: 'hard_surface', source: 'code_model', licence: 'own code (project)', sourceUrl: null, files: ['game/world/plots/plot_kit.gd'], spec: { budget: 'small_prop', tris: [400, 160, 40] }, breakable: true, score: { scorer: 'builder (self score)', verified: false }, state: 'placeholder', stateReason: ['below its spec: not measured against its spec yet'], ...extra });
    fs.writeFileSync(path.join(root, 'harness', 'data', 'asset_library.json'), JSON.stringify({ generated: '2026-11-17', kinds: [kind('plot_bins'), kind('bus_stop', { source: 'none', licence: null, files: [] }), kind('jersey_barrier', { source: 'none', origin: 'added', inGame: false, catalogKind: 'street_prop' })] }));
    const d = propsData(root);
    expect(d.library).toEqual({ count: 3, generated: '2026-11-17', state: { placeholder: 3, candidate: 0, approved: 0 } });
    expect(d.rows.find((r) => r.id === 'plot_bins').lib).toMatchObject({ source: 'code_model', state: 'placeholder', licence: 'own code (project)', class: 'hard_surface', breakable: true, verified: false });
    expect(d.rows.find((r) => r.id === 'bus_stop').lib).toMatchObject({ source: 'none', licence: null });
    expect(d.rows.find((r) => r.id === 'jersey_barrier')).toMatchObject({ status: 'missing', lib: { state: 'placeholder' } });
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
  it('P2-260: the owner score from the page counts (scorer owner); a script without the page headers is refused', async () => {
    const root = tmpRoot();
    const h = propsHandler(root, path.join(root, 'harness', 'dashboard'));
    const server = http.createServer(async (req, res) => { const url = new URL(req.url, 'http://x'); if (!(await h(req, res, url))) { res.writeHead(404); res.end(); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const page = { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', Origin: base };
    const all = (v) => ({ shape: v, size: v, material: v, wear: v, detail: v, mounting: v, light: v, game: v });
    const post = (headers, b) => fetch(`${base}/api/props/score`, { method: 'POST', headers, body: JSON.stringify(b) });
    const scoresFile = path.join(root, 'harness', 'data', 'reality_scores.json');
    try {
      const before = fs.readFileSync(scoresFile, 'utf8');
      // a script (curl, node, an agent) sends no Sec-Fetch-Site, or a foreign Origin: refused, nothing written
      for (const headers of [{ 'Content-Type': 'application/json' }, { ...page, 'Sec-Fetch-Site': 'cross-site' }, { ...page, Origin: 'http://evil.example' }, { 'Sec-Fetch-Site': 'same-origin' }]) {
        const r = await post(headers, { id: 'plot_bins', scores: all(9) });
        expect(r.status).toBe(403);
        expect((await r.json()).error).toMatch(/owner score refused: not sent by the Props page/);
      }
      expect(fs.readFileSync(scoresFile, 'utf8')).toBe(before);
      expect((await post(page, { id: 'nope', scores: all(9) })).status).toBe(400);
      const half = await post(page, { id: 'plot_bins', scores: { ...all(9), wear: 7.3 } });
      expect(half.status).toBe(400);
      expect((await half.json()).error).toMatch(/wear: 7.3 is not 0 to 10 in halves/);
      expect((await post(page, { id: 'plot_bins', scores: { shape: 9 } })).status).toBe(400);
      expect(fs.readFileSync(scoresFile, 'utf8')).toBe(before);
      const ok = await post(page, { id: 'plot_bins', scores: { ...all('8.5'), wear: 6 }, note: 'the twin bins read right now' });
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({ id: 'plot_bins', scorer: 'owner', average: 8.19, pass: true, status: 'ok' });
      const rec = JSON.parse(fs.readFileSync(scoresFile, 'utf8')).objects.find((o) => o.id === 'plot_bins');
      expect(rec).toMatchObject({ scorer: 'owner', verified: true, pass: true, by: 'owner (Props page)', notes: 'the twin bins read right now', history: [{ average: 3.5, scorer: 'builder' }] });
      const d = propsData(root);
      expect(d.rows.find((r) => r.id === 'plot_bins')).toMatchObject({ status: 'ok', scorer: 'owner', verified: true, open: 0, score: { pass: true, scorer: 'owner' } });
      expect(d.coverage).toMatchObject({ ok: 1, byScorer: { owner: 1 }, verifiedScores: 1 });
      const lines = fs.readFileSync(path.join(root, 'harness', 'state', 'props_redo.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      expect(lines).toEqual([expect.objectContaining({ id: 'plot_bins', kind: 'score', done: true, by: 'owner', average: 8.19 })]);
    } finally { server.close(); }
  });
  it('P2-260: latest changed first: score, shots, sheet, library entry, intake report and notes each move a kind up', () => {
    const root = tmpRoot();
    const H = (...p) => path.join(root, 'harness', ...p);
    const all = (v) => ({ shape: v, size: v, material: v, wear: v, detail: v, mounting: v, light: v, game: v });
    const ent = (id) => ({ id, name: id, kind: 'street_prop', usage: { count: 1 } });
    fs.writeFileSync(H('data', 'reality_catalog.json'), JSON.stringify({ entries: ['k_score', 'k_shot', 'k_sheet', 'k_lib', 'k_intake', 'k_note', 'k_none'].map(ent) }));
    fs.writeFileSync(H('data', 'reality_scores.json'), JSON.stringify({ objects: [
      { id: 'k_score', scorer: 'owner', scores: all(9), average: 9, date: '2026-11-19', source: { page: 'props', at: '2026-11-19T09:00:00.000Z' } },
      { id: 'k_shot', scores: all(3), average: 3, date: '2026-11-01' },
    ] }));
    const at = (f, iso) => { fs.mkdirSync(path.dirname(f), { recursive: true }); if (!fs.existsSync(f)) fs.writeFileSync(f, 'x'); const d = new Date(iso); fs.utimesSync(f, d, d); };
    fs.rmSync(H('reports', 'reality', 'shots', 'plot_bins__q3.png'));
    at(H('reports', 'reality', 'shots', 'k_shot__q3.png'), '2026-11-19T11:00:00Z');
    at(H('reports', 'reality', 'k_sheet.jpg'), '2026-11-19T08:00:00Z');
    fs.writeFileSync(H('data', 'asset_library.json'), JSON.stringify({ kinds: [{ id: 'k_lib', name: 'k_lib', state: 'placeholder', added: { date: '2026-11-18', task: 'P2-154' } }] }));
    at(H('reports', 'intake', 'k_intake.json'), '2026-11-19T10:00:00Z');
    fs.mkdirSync(H('state'), { recursive: true });
    fs.writeFileSync(H('state', 'props_redo.jsonl'), JSON.stringify({ rid: 'r1', ts: '2026-11-19T07:00:00.000Z', id: 'k_note', note: 'looks thin', by: 'owner', done: true, kind: 'note' }) + '\n');
    const d = propsData(root);
    expect(d.order.latest).toEqual(['k_shot', 'k_intake', 'k_score', 'k_sheet', 'k_note', 'k_lib', 'k_none']);
    const row = (id) => d.rows.find((r) => r.id === id);
    expect(row('k_shot').changed).toEqual({ at: '2026-11-19T11:00:00.000Z', what: 'shots' });
    expect(row('k_score').changed).toEqual({ at: '2026-11-19T09:00:00.000Z', what: 'score' });
    expect(row('k_sheet').changed.what).toBe('sheet');
    expect(row('k_lib').changed).toEqual({ at: '2026-11-18T00:00:00.000Z', what: 'library' });
    expect(row('k_intake').changed.what).toBe('intake');
    expect(row('k_note').changed.what).toBe('note');
    expect(row('k_none').changed).toBe(null);
    // the rows themselves stay worst first (the Worst first option)
    expect(d.rows[0].id).toBe('k_shot');
    expect(d.rows.map((r) => r.id).indexOf('k_score')).toBeGreaterThan(d.rows.map((r) => r.id).indexOf('k_shot'));
    const page = fs.readFileSync(path.join(import.meta.dirname, '..', 'dashboard', 'props.html'), 'utf8');
    expect(page).toMatch(/<option value="changed" selected>Latest changed<\/option><option value="worst">Worst first<\/option>/);
    expect(page).toMatch(/changed \$\{esc\(ago\(x\.changed\.at\)\)\}/);
  });
});
