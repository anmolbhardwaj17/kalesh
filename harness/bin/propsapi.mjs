// The dashboard's Props page (P2-069, harness/design/REALITY_MATCH.md "Where it lives"): every object kind of the reality
// catalog once, with its dated real photos, game shots, score, usage and status, and the owner's redo and note box.
// P2-148: each row also carries `lib` from the asset library (class, source, licence, state and its reasons).
// P2-137: each row carries `scorer` (builder, critic, judge, owner) and `verified`; coverage counts the scores per scorer.
//   GET  /props                  the page (harness/dashboard/props.html)
//   GET  /api/props              catalog + scores + open requests + coverage, one row per object kind
//   POST /api/props/redo         {id, note}: the owner marks an object for a redo; one line in harness/state/props_redo.jsonl
//                                (the orchestrator reads them with node harness/bin/reality.mjs requests)
//   POST /api/props/note         {id, note}: a note without a redo (same file, closed at once)
//   GET  /reality/<file>         sheets and shots (harness/reports/reality of this checkout, the main one or any lane)
//   GET  /realityref/<id>/<file> kept reference photos (harness/design/reference/reality)
//   GET  /api/props/intake/<id> the asset intake report of a kind (P2-150, harness/reports/intake/<id>.json, newest checkout)
//   GET  /propfile/<path>        another picture a score names (an area board, a tunnel sheet): images under harness/design
//                                or harness/reports only
import fs from 'node:fs';
import path from 'node:path';
import { rows, coverage, redoRequest, openRequests, allRequests, readJSONL, appendJSONL, countedPass, meetsBar, scorerOf, counts } from '../../tools/reality/scores.mjs';
import { DAY_VIEWS, NIGHT_VIEWS } from '../../tools/reality/jobs.mjs';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function body(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > limit) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => resolve(s));
    req.on('error', reject);
  });
}

/** The folders that may hold reality reports: this checkout, the main checkout and every lane worktree. */
export function reportRoots(root, sub) {
  const parent = path.dirname(root);
  const main = path.basename(parent) === '.worktrees' ? path.dirname(parent) : root;
  const out = [path.join(root, sub), path.join(main, sub)];
  const wt = path.join(main, '.worktrees');
  try { for (const d of fs.readdirSync(wt)) out.push(path.join(wt, d, sub)); } catch { /* no lanes */ }
  return [...new Set(out)];
}

function findIn(roots, rel) {
  rel = path.normalize(decodeURIComponent(rel)).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  if (!MIME[path.extname(rel).toLowerCase()]) return null;
  let best = null;
  for (const r of roots) {
    const f = path.join(r, rel);
    if (!(f.startsWith(r + path.sep)) || !fs.existsSync(f)) continue;
    const t = fs.statSync(f).mtimeMs;
    if (!best || t > best.t) best = { f, t };
  }
  return best;
}

/** The newest intake report of a kind (P2-150, tools/assets/intake.mjs) across this checkout, the main one and the lanes. */
export function intakeReport(root, id) {
  if (!/^[a-z0-9_]+$/.test(String(id))) return null;
  let best = null;
  for (const r of reportRoots(root, path.join('harness', 'reports', 'intake'))) {
    const f = path.join(r, `${id}.json`);
    if (!fs.existsSync(f)) continue;
    const t = fs.statSync(f).mtimeMs;
    if (!best || t > best.t) best = { f, t };
  }
  return best ? readJ(best.f, null) : null;
}

/** What a Props row shows of the intake: the last report (pass or refusal) and the candidate the library keeps. */
export function intakeOf(root, id, libKind) {
  const rep = intakeReport(root, id);
  const kept = libKind?.intake || null;
  if (!rep && !kept) return null;
  return {
    ok: rep ? !!rep.ok : true, state: rep?.state || kept?.state || null, date: rep?.date || kept?.date || null, file: rep?.file || null,
    reasons: rep?.reasons || [], warnings: rep?.warnings || [], checks: (rep?.checks || []).map((c) => ({ check: c.check, ok: c.ok })),
    licence: rep?.licence || kept?.licence || null, source: rep?.source || kept?.source || null,
    candidate: kept ? { files: kept.files || [], licence: kept.licence, source: kept.source, date: kept.date, measured: kept.measured || null } : null,
  };
}

/** The page data: one row per catalog kind (worst first) with everything the page shows. */
export function propsData(root) {
  const catalog = readJ(path.join(root, 'harness', 'data', 'reality_catalog.json'), { entries: [] });
  const scores = readJ(path.join(root, 'harness', 'data', 'reality_scores.json'), { objects: [] });
  const refs = readJ(path.join(root, 'harness', 'data', 'reality_refs.json'), { refs: {} }).refs || {};
  const lines = readJSONL(path.join(root, 'harness', 'state', 'props_redo.jsonl'));
  const open = openRequests(lines);
  const all = allRequests(lines);
  const repRoots = reportRoots(root, path.join('harness', 'reports', 'reality'));
  const byId = new Map((catalog.entries || []).map((e) => [e.id, e]));
  const recs = new Map((scores.objects || []).map((o) => [o.id, o]));
  // P2-148: the asset library gives each kind its class, source, licence and state (harness/data/asset_library.json)
  const library = readJ(path.join(root, 'harness', 'data', 'asset_library.json'), null);
  const libById = new Map((library?.kinds || []).map((k) => [k.id, k]));
  const libOf = (id) => {
    const k = libById.get(id);
    return k ? { class: k.class, source: k.source, licence: k.licence || null, sourceUrl: k.sourceUrl || null, files: k.files || [], state: k.state, stateReason: k.stateReason || [], budget: k.spec?.budget || null, tris: k.spec?.tris || null, breakable: !!k.breakable, scorer: k.score?.scorer || null, verified: !!k.score?.verified } : null;
  };
  const has = (rel) => !!findIn(repRoots, rel);
  const allRoots = reportRoots(root, '.');
  const list = rows(catalog, scores, open).map((r) => {
    const e = byId.get(r.id) || {};
    const rec = recs.get(r.id) || null;
    const shots = [...DAY_VIEWS.map((v) => `shots/${r.id}__${v}.png`), ...NIGHT_VIEWS.map((v) => `shots/${r.id}__${v}_night.png`)].filter(has);
    const sheet = has(`${r.id}.jpg`) ? `${r.id}.jpg` : null;
    const src = (f) => (f.startsWith('harness/design/reference/reality/') ? `/realityref/${f.slice('harness/design/reference/reality/'.length)}` : /^harness\/(design|reports)\//.test(f) ? `/propfile/${f}` : null);
    const photos = (refs[r.id] || e.refs || []).map((p) => ({ ...p, src: src(p.file) }));
    // a score from before the catalog (tunnels, roads) names its refs and sheet as plain paths
    if (!photos.length && rec?.refs?.length) for (const f of rec.refs) if (typeof f === 'string') photos.push({ file: f, src: src(f), date: null, title: f.split('/').pop() });
    // a picture a score names (a tunnel sheet, the judge's packet view), only when it is on disk in some checkout
    const otherSheet = !sheet && rec?.sheet && /^harness\/reports\//.test(rec.sheet) && findIn(allRoots, rec.sheet) ? `/propfile/${rec.sheet}` : null;
    return {
      ...r,
      areas: Object.entries(e.usage?.areas || {}).slice(0, 5),
      estimated: !!e.usage?.estimated,
      runtime: e.usage?.runtime || null,
      defs: e.defs || [],
      catalogNote: e.note || null,
      // P2-137: who scored it; only a critic, judge or owner score counts (verified), a builder score shows unverified
      score: rec?.scores ? { scores: rec.scores, average: rec.average, pass: countedPass(rec), meets: meetsBar(rec), scorer: scorerOf(rec), verified: counts(rec), by: rec.by, date: rec.date, notes: rec.notes, round: rec.round || 1, extra: rec.extra || null } : null,
      sheet, otherSheet, shots, photos,
      requests: all.filter((q) => q.id === r.id).slice(-5),
      open: open.filter((q) => q.id === r.id).length,
      lib: libOf(r.id),
      intake: intakeOf(root, r.id, libById.get(r.id)),
    };
  });
  // kinds added to the library by hand (not in the catalog) still show
  const shown = new Set(list.map((r) => r.id));
  for (const k of library?.kinds || []) {
    if (shown.has(k.id)) continue;
    list.push({ id: k.id, name: k.name || k.id, kind: k.catalogKind || k.class, status: k.inGame ? 'not_scored' : 'missing', average: null, min: null, usage: null, visibility: 0, note: k.note || '', sheet: null, areas: [], estimated: false, runtime: null, defs: [], catalogNote: 'Added to the asset library (not in the reality catalog yet).', score: null, otherSheet: null, shots: [], photos: [], requests: [], open: 0, lib: libOf(k.id), intake: intakeOf(root, k.id, k) });
  }
  const libState = library ? (library.kinds || []).reduce((a, k) => ((a[k.state] = (a[k.state] || 0) + 1), a), { placeholder: 0, candidate: 0, approved: 0 }) : null;
  const intakes = list.filter((r) => r.intake);
  const intake = { reports: intakes.length, passed: intakes.filter((r) => r.intake.ok).length, refused: intakes.filter((r) => !r.intake.ok).length, candidates: intakes.filter((r) => r.intake.candidate).length };
  return { generated: catalog.generated || null, coverage: coverage(catalog, scores, open), intake, library: library ? { count: library.kinds.length, generated: library.generated || null, state: libState } : null, open: open.length, kinds: catalog.kinds || {}, rows: list };
}

/** A request handler for the dashboard server: answers true when it handled the request. */
export function propsHandler(root, dashDir) {
  const refRoots = reportRoots(root, path.join('harness', 'design', 'reference', 'reality'));
  const repRoots = reportRoots(root, path.join('harness', 'reports', 'reality'));
  const redoFile = path.join(root, 'harness', 'state', 'props_redo.jsonl');
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  const file = (res, hit) => { if (!hit) return send(res, 404, 'not found', 'text/plain'); res.writeHead(200, { 'Content-Type': MIME[path.extname(hit.f).toLowerCase()], 'Cache-Control': 'no-store' }); fs.createReadStream(hit.f).pipe(res); };
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method === 'GET' && (p === '/props' || p === '/props/')) {
      const f = path.join(dashDir, 'props.html');
      if (!fs.existsSync(f)) { send(res, 404, 'missing props page', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    if (req.method === 'GET' && p === '/api/props') { send(res, 200, propsData(root)); return true; }
    if (req.method === 'GET' && p.startsWith('/api/props/intake/')) {
      const rep = intakeReport(root, decodeURIComponent(p.slice('/api/props/intake/'.length)));
      send(res, rep ? 200 : 404, rep || { error: 'no intake report' });
      return true;
    }
    if (req.method === 'GET' && p.startsWith('/reality/')) { file(res, findIn(repRoots, p.slice(9))); return true; }
    if (req.method === 'GET' && p.startsWith('/realityref/')) { file(res, findIn(refRoots, p.slice(12))); return true; }
    if (req.method === 'GET' && p.startsWith('/propfile/')) {
      const rel = decodeURIComponent(p.slice(10));
      if (!/^harness\/(design|reports)\//.test(rel)) { send(res, 404, 'not found', 'text/plain'); return true; }
      file(res, findIn(reportRoots(root, '.'), rel));
      return true;
    }
    if (req.method === 'POST' && (p === '/api/props/redo' || p === '/api/props/note')) {
      let b;
      try { b = JSON.parse((await body(req)) || '{}'); } catch { send(res, 400, { error: 'bad json' }); return true; }
      const id = String(b.id || '');
      const known = (readJ(path.join(root, 'harness', 'data', 'reality_catalog.json'), { entries: [] }).entries || []).some((e) => e.id === id) || (readJ(path.join(root, 'harness', 'data', 'reality_scores.json'), { objects: [] }).objects || []).some((o) => o.id === id)
        || (readJ(path.join(root, 'harness', 'data', 'asset_library.json'), { kinds: [] }).kinds || []).some((k) => k.id === id);
      if (!known) { send(res, 400, { error: `unknown object ${id}` }); return true; }
      const note = String(b.note || '').trim().slice(0, 2000);
      if (p.endsWith('/note') && !note) { send(res, 400, { error: 'empty note' }); return true; }
      const r = redoRequest(id, note, 'owner');
      const line = p.endsWith('/note') ? { ...r, kind: 'note', done: true } : { ...r, kind: 'redo' };
      fs.mkdirSync(path.dirname(redoFile), { recursive: true });
      appendJSONL(redoFile, line);
      send(res, 200, line);
      return true;
    }
    return false;
  };
}
