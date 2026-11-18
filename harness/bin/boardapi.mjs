// The dashboard's Board page (P2-084, harness/design/BENCHMARK.md): the latest benchmark board run, its contact sheet,
// the ranked gaps, every view's sheet and the last safeguard replay (which view caught each owner complaint).
//   GET /board                 the page (harness/dashboard/board.html)
//   GET /api/board             latest.json, the run's gaps, sheets list and replay results
//   GET /bfile/<run>/<file>    an image of a run (harness/reports/benchmark of this checkout or the main one)
import fs from 'node:fs';
import path from 'node:path';
import { reportRoots } from './propsapi.mjs';
import { parseShotList, framesByShot, refsReport } from '../../tools/benchmark/refs.mjs';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

/** The newest copy of a benchmark report folder among this checkout, the main one and the lanes. */
function newestRoot(roots) {
  let best = null;
  for (const r of roots) {
    const f = path.join(r, 'latest.json');
    if (!fs.existsSync(f)) continue;
    const t = fs.statSync(f).mtimeMs;
    if (!best || t > best.t) best = { r, t };
  }
  return best?.r || roots[0];
}

/** The owner's reference frames of the shot list: how many shots the views name, how many frames are on disk and
 * how many views still wait for the owner's frame. null when the shot list or the views file is missing. */
export function refsSummary(root) {
  try {
    const games = path.join(root, 'harness', 'design', 'reference', 'games');
    const rows = parseShotList(fs.readFileSync(path.join(games, 'SHOT_LIST.md'), 'utf8'));
    const views = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'benchmark.json'), 'utf8')).views || [];
    const r = refsReport(views, rows, framesByShot(fs.readdirSync(games)));
    return { shots: rows.length, named: r.named, onDisk: r.onDisk, views: views.length, waiting: r.viewsWaiting.length };
  } catch { return null; }
}

/** The page data: the latest run (or ?run=<name>), its gaps and sheets, the newest replay and the reference frames. */
export function boardData(root, run = null) {
  const base = newestRoot(reportRoots(root, path.join('harness', 'reports', 'benchmark')));
  const latest = readJ(path.join(base, 'latest.json'), null);
  const name = run || latest?.run || null;
  if (!name) return { latest: null, run: null };
  const dir = path.join(base, name);
  const gaps = readJ(path.join(dir, 'gaps.json'), { ranked: [] }).ranked || [];
  const sheets = fs.existsSync(path.join(dir, 'sheets')) ? fs.readdirSync(path.join(dir, 'sheets')).filter((f) => f.endsWith('.jpg')).sort() : [];
  const replayRun = latest?.replay?.run || null;
  const replay = replayRun ? readJ(path.join(base, replayRun, 'replay.json'), null) : null;
  const runs = fs.readdirSync(base).filter((d) => fs.existsSync(path.join(base, d, 'run.json'))).sort().reverse().slice(0, 12);
  return { latest, run: name, refs: refsSummary(root), board: fs.existsSync(path.join(dir, 'board.jpg')) ? `/bfile/${name}/board.jpg` : null, gaps: gaps.slice(0, 40), sheets: sheets.map((f) => ({ key: f.replace(/\.jpg$/, ''), src: `/bfile/${name}/sheets/${f}` })), replay, runs, meta: readJ(path.join(dir, 'run.json'), null) };
}

/** A request handler for the dashboard server: answers true when it handled the request. */
export function boardHandler(root, dashDir) {
  const roots = reportRoots(root, path.join('harness', 'reports', 'benchmark'));
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method === 'GET' && (p === '/board' || p === '/board/')) {
      const f = path.join(dashDir, 'board.html');
      if (!fs.existsSync(f)) { send(res, 404, 'missing board page', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    if (req.method === 'GET' && p === '/api/board') { send(res, 200, boardData(root, url.searchParams.get('run'))); return true; }
    if (req.method === 'GET' && p.startsWith('/bfile/')) {
      const rel = path.normalize(decodeURIComponent(p.slice(7))).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
      if (!MIME[path.extname(rel).toLowerCase()] || rel.includes('builds' + path.sep)) { send(res, 404, 'not found', 'text/plain'); return true; }
      const base = newestRoot(roots);
      const f = path.join(base, rel);
      if (!f.startsWith(base + path.sep) || !fs.existsSync(f)) { send(res, 404, 'not found', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()], 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    return false;
  };
}
