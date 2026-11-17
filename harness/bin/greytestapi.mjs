// The dashboard's Grey test page (P2-206, STAGE4_GREY_TEST.md "How you play it"): how to play the roads-only grey test,
// the measured drives beside the design (drives.json, and owner_drives.json as the owner drives), the chase loops, the
// automatic checks (checks.json, P2-204), the open questions of FINAL_MAP.md section 9, the walls of the grey test, the
// spots worth driving closely with their fly mode jump, and the six questions, whose answers go to the inbox word for
// word with source greytest.
//   GET  /greytest              the page (harness/dashboard/greytest.html)
//   GET  /api/greytest          everything the page shows (greytestData); `stamp` changes when a report or answer does
//   POST /api/greytest/answers  {answers: [six strings]}: one inbox line per answered question
// Report files are read from harness/reports/greytest of this checkout, the main one and the lanes: the newest copy wins
// (the reports are gitignored and land where the run was made).
import fs from 'node:fs';
import path from 'node:path';
import { reportRoots } from './propsapi.mjs';

const REPORTS = path.join('harness', 'reports', 'greytest');
const PAGE = path.join('harness', 'data', 'greytest_page.json');
const PLACES = path.join('game', 'data', 'grey_fly_places.json');
const FRAME_INDEX = path.join('game', 'world', 'tiles_frame', 'index.json');
const FINAL_MAP = path.join('harness', 'design', 'map', 'roads', 'FINAL_MAP.md');
const STAGE4 = path.join('harness', 'design', 'map', 'STAGE4_GREY_TEST.md');
const GROUND = path.join('harness', 'design', 'map', 'roads', 'ground.json');
const NETWORK = path.join('harness', 'design', 'map', 'roads', 'final_network.json');
const BLOCKS = path.join('harness', 'design', 'map', 'block_sheet.json');
/** Rows of one page of fly mode's place list (game/world/fly_places.gd PAGE). */
export const FLY_PAGE = 10;
/** The tile side in metres (tools/bake/layout/grid.ts TILE_M, game/geo/world_frame.gd TILE). */
const TILE_M = 250;
export const SOURCE = 'greytest';

// Files read with a cache keyed on mtime and size: final_network.json is 7 MB and the page polls.
const cache = new Map();
function cached(file, parse) {
  let st;
  try { st = fs.statSync(file); } catch { return null; }
  const key = `${st.mtimeMs}:${st.size}`;
  const c = cache.get(file);
  if (c && c.key === key) return c.value;
  let value = null;
  try { value = parse(fs.readFileSync(file, 'utf8')); } catch { value = null; }
  cache.set(file, { key, value });
  return value;
}
const json = (f) => cached(f, JSON.parse);
const text = (f) => cached(f, (s) => s);

/** The newest copy of a report file among the report roots: {file, mtime} or null. */
export function newestReport(roots, name) {
  let best = null;
  for (const r of roots) {
    const f = path.join(r, name);
    let t;
    try { t = fs.statSync(f).mtimeMs; } catch { continue; }
    if (!best || t > best.mtime) best = { file: f, mtime: t };
  }
  return best;
}

/**
 * The fly mode keys of a place: the grey world lists the places of grey_fly_places.json in file order, leaving out the
 * ones whose tile the frame set does not hold (world_stream.gd fly_places), ten to a page; key 1 is the first row, 0
 * the tenth; Right and Left turn the page and wrap round. `tiles` is a Set of tile ids, or null to keep every place.
 * {index, page (1 based), key, text} or null.
 */
export function flyJump(places, id, tiles = null) {
  const kept = tiles ? places.filter((p) => tiles.has(`${Math.floor(p.x / TILE_M)}_${Math.floor(p.z / TILE_M)}`)) : places;
  const i = kept.findIndex((p) => p.id === id);
  if (i < 0) return null;
  const page = Math.floor(i / FLY_PAGE) + 1;
  const key = String(((i % FLY_PAGE) + 1) % 10);
  // the pages wrap round (fly_hud.gd turn_page): Left from the first page is the last one
  const pages = Math.max(1, Math.ceil(kept.length / FLY_PAGE));
  const right = page - 1, left = (pages - right) % pages;
  const turn = !right ? '' : left < right ? `Left ${left === 1 ? 'once' : `${left} times`}, ` : `Right ${right === 1 ? 'once' : `${right} times`}, `;
  return { index: i, page, key, text: `F8, M, ${turn}then ${key}` };
}

/** The rows of the table in a markdown section: the lines of `md` between `## <heading>` and the next `## `. */
export function sectionTable(md, heading) {
  const lines = String(md || '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('## ') && l.slice(3).trim().startsWith(heading));
  if (start < 0) return [];
  const rows = [];
  for (let i = start + 1; i < lines.length && !lines[i].startsWith('## '); i++) {
    const l = lines[i].trim();
    if (!l.startsWith('|') || /^\|\s*-/.test(l)) continue;
    const cells = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    rows.push(cells);
  }
  return rows;
}

/** FINAL_MAP.md section 9: [{n, question, recommendation}] (rows whose first cell is a number). */
export function openQuestions(md) {
  return sectionTable(md, '9.').filter((c) => /^\d+$/.test(c[0])).map((c) => ({ n: Number(c[0]), question: c[1], recommendation: c[2] || '' }));
}

/** The automatic checks of STAGE4 (name, rule): the list a checks.json is held against. */
export function stage4Checks(md) {
  return sectionTable(md, 'Automatic checks').slice(1).map((c) => ({ name: c[0], rule: c[1] })).filter((c) => c.name);
}

/** checks.json in any of the shapes a check runner may write: {present, ran, ok, rows: [{name, ok, detail}]}. */
export function normalChecks(j) {
  if (!j) return { present: false, rows: [] };
  const list = Array.isArray(j) ? j : Array.isArray(j.checks) ? j.checks
    : j.checks && typeof j.checks === 'object' ? Object.entries(j.checks).map(([k, v]) => ({ id: k, ...(typeof v === 'object' ? v : { ok: !!v }) })) : [];
  const rows = list.map((c) => {
    const st = c.status ? String(c.status).toLowerCase() : null;
    const ok = c.ok ?? c.pass ?? c.passed ?? (st ? ['ok', 'pass', 'passed', 'green'].includes(st) : null);
    const fails = Array.isArray(c.fails) ? c.fails.length : Array.isArray(c.list) ? c.list.length : (c.count ?? null);
    return { name: String(c.name || c.check || c.title || c.id || '?'), id: c.id ?? null, ok: ok == null ? null : !!ok, result: c.result ? String(c.result) : null, detail: String(c.detail || c.note || c.summary || c.reason || (fails != null ? `${fails} listed` : '')) };
  });
  return { present: true, ran: j.made || j.at || j.ran || null, ok: j.ok ?? (rows.length ? rows.every((r) => r.ok) : null), rows };
}

const r1 = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 10) / 10);

/** The owner's own drives: owner_drives.json as {drives: [...]} or a bare array, newest record per drive id. */
export function ownerDrives(j) {
  const list = Array.isArray(j) ? j : Array.isArray(j?.drives) ? j.drives : [];
  const by = new Map();
  for (const d of list) {
    if (!d || !d.id) continue;
    const at = d.at || d.ts || d.made || null;
    const prev = by.get(d.id);
    if (!prev || String(at || '') >= String(prev.at || '')) by.set(d.id, { id: d.id, vehicle: d.vehicle ?? null, km: r1(d.km ?? d.driven?.km), min: r1(d.min ?? d.minutes ?? d.driven?.min), at, label: d.label ?? null });
  }
  return by;
}

/** The drive rows: every drive of drives.json with the owner's time beside it, and the owner drives it does not list. */
export function driveRows(drives, owner) {
  const list = Array.isArray(drives?.drives) ? drives.drives : [];
  const rows = list.map((d) => ({
    id: d.id, group: d.group, label: d.label, vehicle: d.vehicle, status: d.status,
    design: d.design ? { km: r1(d.design.km), min: r1(d.design.min), text: d.design.text ?? null } : null,
    roadMap: d.roadMap ? { km: r1(d.roadMap.km), min: r1(d.roadMap.min) } : null,
    laneGraph: d.laneGraph ? { km: r1(d.laneGraph.km), min: r1(d.laneGraph.min) } : null,
    driven: d.driven ? { km: r1(d.driven.km), min: r1(d.driven.min), s: d.driven.simS != null ? Math.round(d.driven.simS) : null } : null,
    pct: d.diff?.pct ?? null, within10: d.within10 ?? null,
    why: d.status === 'failed' ? (d.reason || d.why?.[0] || '') : (d.why?.[0] || ''),
    owner: owner.get(d.id) || null,
  }));
  const known = new Set(rows.map((r) => r.id));
  const extra = [...owner.values()].filter((o) => !known.has(o.id));
  return { rows, ownerOnly: extra };
}

/** The walls and what stops a player in the grey test, from the design data and the frame bake's edge report. */
export function wallsInfo({ network, ground, blocks, edge }) {
  const areas = Array.isArray(ground?.areas) ? ground.areas : [];
  const walker = ground?.edgeWalker && typeof ground.edgeWalker === 'object' ? Object.entries(ground.edgeWalker) : [];
  const closures = Array.isArray(network?.closures) ? network.closures : [];
  const blockList = Array.isArray(blocks?.blocks) ? blocks.blocks : Array.isArray(blocks) ? blocks : [];
  return {
    closures: { count: closures.length, stopsAWalker: closures.filter((c) => c.stopsAWalker).length, sample: closures.find((c) => c.barrier)?.barrier || null },
    closedArms: Array.isArray(network?.closedArms) ? network.closedArms.length : null,
    exits: Array.isArray(network?.exits) ? network.exits.length : null,
    walled: areas.filter((a) => a.kind === 'walled').map((a) => ({ name: a.name, barrier: a.barrier || '' })),
    cityBoxes: areas.filter((a) => a.kind === 'city').map((a) => ({ name: a.name, barrier: a.barrier || '' })),
    edgeWalls: walker.map(([name, what]) => ({ name, what: String(what) })),
    blocks: blockList.length,
    built: edge ? { at: edge.made || null, bakeHash: edge.bakeHash || null, boxes: edge.counts?.boxes ?? null, colliders: edge.counts?.colliders ?? null, labels: edge.counts?.labels ?? null, edgeCrossings: edge.edge?.crossings ?? null, leaks: edge.edge?.leaks ?? null } : null,
  };
}

/** The greytest answers in an inbox file, newest per question: [{q, question, answer, ts, id}] for q 1..6. */
export function readAnswers(inboxFile) {
  let lines = [];
  try { lines = fs.readFileSync(inboxFile, 'utf8').split('\n').filter(Boolean); } catch { return []; }
  const by = new Map();
  for (const l of lines) {
    let m;
    try { m = JSON.parse(l); } catch { continue; }
    if (m.source !== SOURCE || !m.question) continue;
    const prev = by.get(m.question);
    if (!prev || String(m.ts) >= String(prev.ts)) by.set(m.question, { q: m.question, question: m.questionText || '', answer: m.answer ?? m.text, ts: m.ts, id: m.id });
  }
  return [...by.values()].sort((a, b) => a.q - b.q);
}

/**
 * The inbox lines for a set of answers: one per answered question, the answer word for word. `now` and `idBase` make
 * the ids and times (tests pass fixed ones). Throws on a bad body.
 */
export function answerLines(answers, questions, { now = new Date().toISOString(), idBase = Date.now().toString(36) } = {}) {
  if (!Array.isArray(answers) || answers.length !== questions.length) throw new Error(`send ${questions.length} answers, one per question`);
  const out = [];
  answers.forEach((a, i) => {
    const answer = String(a ?? '').replace(/\r?\n/g, ' ').trim();
    if (!answer) return;
    if (answer.length > 2000) throw new Error(`answer ${i + 1} is over 2000 characters`);
    out.push({ id: `m${idBase}${i + 1}`, ts: now, text: `Grey test, question ${i + 1} of ${questions.length} (${questions[i]}): ${answer}`, source: SOURCE, question: i + 1, questionText: questions[i], answer });
  });
  if (!out.length) throw new Error('every answer is empty');
  return out;
}

/** The current play copy of a checkout (harness/reports/play/current.json): {sha, subject, builtAt, frame, dir} or null. */
export function playCopy(root) {
  const base = path.join(root, 'harness', 'reports', 'play');
  const cur = json(path.join(base, 'current.json'));
  if (!cur?.sha) return null;
  const entry = (cur.copies || []).find((c) => c.sha === cur.sha) || cur;
  const dir = path.join(base, cur.sha);
  if (!fs.existsSync(path.join(dir, 'game', 'project.godot'))) return null;
  return { sha: cur.sha, subject: entry.subject || cur.subject || '', builtAt: entry.builtAt || cur.builtAt || null, frame: entry.frame || cur.frame || null, dir };
}

/**
 * The known spots of the grey test (P2-232, owner 2026-11-17 cap): a place the final run found wrong and left for its
 * fix task, from greytest_page.json `known` ({name, x, z, what, task, from}). Each gets the nearest place of the fly
 * list within KNOWN_NEAR_M as its jump, so the owner can fly there and look. Sorted by task, then name.
 */
export const KNOWN_NEAR_M = 800;
export function knownSpots(list, places, jump) {
  return (list || []).map((k) => {
    let near = null;
    for (const p of places) {
      const m = Math.hypot(p.x - k.x, p.z - k.z);
      if (m <= KNOWN_NEAR_M && (!near || m < near.m)) near = { id: p.id, name: p.name || p.id, m: Math.round(m) };
    }
    const j = near ? jump(near.id) : null;
    return { name: k.name, x: Math.round(k.x), z: Math.round(k.z), what: k.what || '', task: k.task || 'P2-234', from: k.from || '', kind: k.kind || '', near: near && j ? { ...near, jump: j } : null };
  }).sort((a, b) => a.task.localeCompare(b.task) || a.name.localeCompare(b.name));
}

/** Everything the page shows. `inboxFile`: where the answers are read from. */
export function greytestData(root, { inboxFile = null } = {}) {
  const roots = reportRoots(root, REPORTS);
  const page = json(path.join(root, PAGE)) || {};
  // The jumps are worked out on the game the owner plays: the current play copy when it has the grey list, else this checkout.
  const copy = playCopy(root);
  const gameRoot = copy && fs.existsSync(path.join(copy.dir, PLACES)) ? copy.dir : root;
  const places = json(path.join(gameRoot, PLACES))?.places || [];
  const idx = json(path.join(gameRoot, FRAME_INDEX)) || json(path.join(root, FRAME_INDEX));
  const tiles = idx && Array.isArray(idx.tiles) ? new Set(idx.tiles.map((t) => t.id)) : null;
  const jump = (id) => flyJump(places, id, tiles);
  const files = {};
  // where each report came from: the main checkout or a lane (.worktrees/<lane>)
  const where = (f) => { const m = /[/\\]\.worktrees[/\\]([^/\\]+)[/\\]/.exec(f); return m ? m[1] : 'main'; };
  const read = (name) => { const f = newestReport(roots, name); files[name] = f ? { from: where(f.file), at: new Date(f.mtime).toISOString() } : null; return f ? json(f.file) : null; };
  const drives = read('drives.json');
  const ownerRaw = read('owner_drives.json');
  const checksRaw = read('checks.json');
  const edge = read('edge_reach.json');
  const owner = ownerDrives(ownerRaw);
  const { rows, ownerOnly } = driveRows(drives, owner);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const target = page.chase?.targetS || [60, 120];
  const chase = (page.chase?.ids || []).map((id) => byId.get(id)).filter(Boolean).map((r) => ({ ...r, lapS: r.driven?.s ?? null, inTarget: r.driven?.s != null ? r.driven.s >= target[0] && r.driven.s <= target[1] : null }));
  const spots = (page.spots || []).map((s) => { const p = places.find((x) => x.id === s.id); return { ...s, name: p?.name || s.id, x: p ? Math.round(p.x) : null, z: p ? Math.round(p.z) : null, jump: jump(s.id) }; });
  const known = knownSpots(page.known, places, jump);
  const steps = (page.steps || []).map((s) => ({ ...s, text: String(s.text).replace(/\{jump:([a-z0-9_]+)\}/g, (_, id) => { const j = jump(id); return j ? j.text : id; }) }));
  const checks = normalChecks(checksRaw);
  const answers = inboxFile ? readAnswers(inboxFile) : [];
  const walls = wallsInfo({ network: json(path.join(root, NETWORK)), ground: json(path.join(root, GROUND)), blocks: json(path.join(root, BLOCKS)), edge });
  const stamp = [...Object.values(files).map((f) => f?.at || '-'), answers.map((a) => a.id).join(',')].join('|');
  return {
    stamp, files,
    play: { command: 'npm run play -- --grey', steps, keys: page.keys || [], copy: copy ? { sha: copy.sha, subject: copy.subject, builtAt: copy.builtAt, frame: copy.frame || null } : null, jumpsFrom: copy && gameRoot === copy.dir ? `play copy ${copy.sha}` : 'this checkout' },
    drives: { made: drives?.made || null, bakeHash: drives?.fixtures ? Object.values(drives.fixtures)[0]?.bakeHash ?? null : null, summary: drives?.summary ? { drives: drives.summary.drives, driven: drives.summary.driven, failed: Array.isArray(drives.summary.failed) ? drives.summary.failed.length : drives.summary.failed, endToEndByCar: drives.summary.endToEndByCar || null, travelBudget: drives.summary.travelBudget || null } : null, rows, ownerOnly, ownerCount: owner.size },
    chase: { targetS: target, rows: chase, note: page.chase?._doc || '' },
    checks: { ...checks, expected: stage4Checks(text(path.join(root, STAGE4))) },
    questionsOpen: openQuestions(text(path.join(root, FINAL_MAP))),
    walls, spots, known,
    questions: page.questions || [], answers,
  };
}

/**
 * A request handler for the dashboard server: answers true when it handled the request. `inbox()` names the inbox file,
 * `append(lines)` writes the answer lines to it (the dashboard passes a state commit around appendJSONL).
 */
export function greytestHandler(root, dashDir, { inbox, append }) {
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > 64 * 1024) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method === 'GET' && (p === '/greytest' || p === '/greytest/')) {
      const f = path.join(dashDir, 'greytest.html');
      if (!fs.existsSync(f)) { send(res, 404, 'missing grey test page', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    if (req.method === 'GET' && p === '/api/greytest') { send(res, 200, greytestData(root, { inboxFile: inbox() })); return true; }
    if (req.method === 'POST' && p === '/api/greytest/answers') {
      try {
        const body = JSON.parse((await readBody(req)) || '{}');
        const questions = (json(path.join(root, PAGE)) || {}).questions || [];
        const lines = answerLines(body.answers, questions);
        append(lines);
        send(res, 200, { ok: true, written: lines.length, lines });
      } catch (e) { send(res, 400, { error: String(e.message || e) }); }
      return true;
    }
    return false;
  };
}
