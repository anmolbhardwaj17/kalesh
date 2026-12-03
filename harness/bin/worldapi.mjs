// The dashboard's World page (P2-956): the world status sheet, one row per block against the 12 common level lines,
// the districts, the refinement lists and the four step-end numbers. Read from the file only; the page never builds it.
//   GET /world        the page (harness/dashboard/world.html)
//   GET /api/world    harness/reports/world/status.json (written by node harness/bin/worldstatus.mjs), its age
// Node built-ins only. Pure data function: worldData(root).
import fs from 'node:fs';
import path from 'node:path';

export const STATUS_REL = path.join('harness', 'reports', 'world', 'status.json');

/** The page data: the sheet as written, or ok false with the command that writes it. */
export function worldData(root) {
  const f = path.join(root, STATUS_REL);
  let sheet = null;
  try { sheet = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* not written yet */ }
  if (!sheet?.blocks) return { ok: false, why: 'no sheet yet: run node harness/bin/worldstatus.mjs', command: 'node harness/bin/worldstatus.mjs' };
  return { ok: true, file: STATUS_REL, ageMin: Math.round((Date.now() - fs.statSync(f).mtimeMs) / 60000), sheet };
}

export function worldHandler(root, dashDir) {
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method !== 'GET') return false;
    if (p === '/world' || p === '/world/') {
      const f = path.join(dashDir, 'world.html');
      if (!fs.existsSync(f)) { send(res, 404, 'missing world page', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    if (p === '/api/world') { send(res, 200, worldData(root)); return true; }
    return false;
  };
}
