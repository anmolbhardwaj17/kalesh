#!/usr/bin/env node
// Reference frames found for the owner (P2-249). An agent searches the web for an in-game frame per row of the shot list
// (harness/design/reference/games/SHOT_LIST.md: Parts A and D from GTA V and Watch Dogs 2, Part B from the game the row
// names), keeps the best match in that folder as `<nn>_<slug>_<gta|wd2|game>.<ext>` (the naming tools/benchmark/refs.mjs
// reads) and lists every file, or "not found" with the reason, in frames.json there. The images are local only (gitignored).
// This module checks frames.json against the shot list and the folder, and feeds the dashboard's References tab
// (/api/references, the pictures at /refimg/<file>).
//   node harness/bin/references.mjs          coverage per part and game, the missing shots and every problem
//   node harness/bin/references.mjs --json   the same as the tab's JSON
// KALESH_REF_DIR=<folder> reads another folder (tests). The dashboard reads the main checkout's folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FRAME_EXT = /\.(png|jpe?g|webp)$/i;
export const MIN_WIDTH = 1280;
export const CONFIDENCE = ['high', 'medium', 'low'];
/** Parts A and D are shot in both games; Part B in the game the row names (key `game`). */
export const PART_GAMES = { A: ['gta', 'wd2'], D: ['gta', 'wd2'], B: ['game'] };
const GAME_SUFFIX = { gta: 'gta', gtav: 'gta', gta5: 'gta', wd2: 'wd2', watchdogs2: 'wd2' };
export const GAME_NAMES = { gta: 'GTA V', wd2: 'Watch Dogs 2', game: 'the game named' };

/** The numbered rows of SHOT_LIST.md, Parts A, B and D: [{num, part, what, distance, light, where, usedFor}]. */
export function parseShotList(md) {
  const rows = [];
  let part = null;
  for (const line of String(md || '').split('\n')) {
    const h = /^##\s+Part\s+([A-Z])\b/i.exec(line);
    if (h) { part = h[1].toUpperCase(); continue; }
    if (/^##\s/.test(line)) { part = null; continue; }
    const m = /^\|\s*(\d{2}[a-z]?)\s*\|(.*)\|\s*$/.exec(line);
    if (!m || !PART_GAMES[part]) continue;
    const c = m[2].split('|').map((x) => x.trim());
    rows.push(part === 'B'
      ? { num: m[1].toLowerCase(), part, what: c[0] || '', distance: '', light: '', where: c[1] || '', usedFor: c[2] || '' }
      : { num: m[1].toLowerCase(), part, what: c[0] || '', distance: c[1] || '', light: c[2] || '', where: c[3] || '', usedFor: '' });
  }
  return rows;
}

/** Game key of a file suffix: gta, wd2, or `game` for any other game (hitman2, sleepingdogs). */
export const gameKey = (suffix) => GAME_SUFFIX[String(suffix || '').toLowerCase()] || 'game';

/** A frame file name to {num, suffix, key}, or null when it is not `<nn>_<slug>_<game>.<ext>` (a plain name, no folder). */
export function parseFrameFile(name) {
  const n = String(name || '');
  if (!n || n !== path.basename(n) || n.includes('\\') || !FRAME_EXT.test(n)) return null;
  const m = /^(\d{2}[a-z]?)_[a-z0-9-]+(?:_[a-z0-9-]+)*_([a-z0-9]+)$/i.exec(n.replace(FRAME_EXT, ''));
  if (!m) return null;
  return { num: m[1].toLowerCase(), suffix: m[2].toLowerCase(), key: gameKey(m[2]) };
}

/** Every shot the agent must answer: one per game of Parts A and D, one per Part B row. */
export function targetsOf(rows) {
  return rows.flatMap((r) => PART_GAMES[r.part].map((game) => ({ num: r.num, part: r.part, game })));
}

const W = (res) => { const m = /^(\d+)\s*x\s*(\d+)$/i.exec(String(res || '')); return m ? { w: Number(m[1]), h: Number(m[2]) } : null; };

/**
 * Problems of one frames.json entry. A found entry needs a file named to the rule for its shot and game, on disk (when the
 * folder listing is given), a source page and image URL, a resolution at least MIN_WIDTH wide, a why line and a confidence.
 * A not found entry needs a reason and no file. Unknown shots are refused.
 */
export function entryProblems(e, rowsByNum, files) {
  const out = [];
  const num = String(e?.shot ?? '').toLowerCase();
  const row = rowsByNum.get(num);
  const id = `${num || '?'} ${e?.game || '?'}`;
  if (!row) return [`${id}: shot ${num || '(none)'} is not in Parts A, B or D of the shot list`];
  const games = PART_GAMES[row.part];
  if (!games.includes(e.game)) out.push(`${id}: game must be ${games.join(' or ')} for Part ${row.part}`);
  if (e.status === 'not found') {
    if (e.file) out.push(`${id}: a not found entry has no file`);
    if (!String(e.reason || '').trim()) out.push(`${id}: not found needs the reason`);
    return out;
  }
  if (e.status && e.status !== 'found') out.push(`${id}: status must be found or not found`);
  const f = parseFrameFile(e.file);
  if (!f) out.push(`${id}: file ${JSON.stringify(e.file ?? null)} is not <nn>_<slug>_<gta|wd2|game>.<png|jpg|webp>`);
  else {
    if (f.num !== num) out.push(`${id}: file ${e.file} names shot ${f.num}`);
    if (f.key !== e.game) out.push(`${id}: file ${e.file} is a ${f.key} frame`);
    if (files && !files.includes(e.file)) out.push(`${id}: ${e.file} is not in the folder`);
  }
  for (const k of ['sourcePage', 'imageUrl']) if (!/^https?:\/\//.test(String(e[k] || ''))) out.push(`${id}: ${k} must be an http(s) URL`);
  const r = W(e.resolution);
  if (!r) out.push(`${id}: resolution must be <width>x<height>`);
  else if (r.w < MIN_WIDTH) out.push(`${id}: ${r.w} px wide, under ${MIN_WIDTH}`);
  if (!String(e.why || '').trim()) out.push(`${id}: the why line is empty`);
  if (!CONFIDENCE.includes(e.confidence)) out.push(`${id}: confidence must be ${CONFIDENCE.join(', ')}`);
  return out;
}

/**
 * The References tab: every row with its targets (found, not found with the reason, or not answered yet), the missing list,
 * coverage per part and game, problems and stray files (frames in the folder that frames.json does not list).
 */
export function referencesView(md, framesJson, files = null) {
  const rows = parseShotList(md);
  const byNum = new Map(rows.map((r) => [r.num, r]));
  const entries = Array.isArray(framesJson?.frames) ? framesJson.frames : [];
  const problems = framesJson && !Array.isArray(framesJson.frames) ? ['frames.json has no frames list'] : [];
  const byTarget = new Map();
  for (const e of entries) {
    const p = entryProblems(e, byNum, files);
    problems.push(...p);
    const k = `${String(e?.shot ?? '').toLowerCase()}|${e?.game}`;
    if (byNum.has(String(e?.shot ?? '').toLowerCase()) && byTarget.has(k)) problems.push(`${k.replace('|', ' ')}: listed twice`);
    else byTarget.set(k, { ...e, problems: p });
  }
  const coverage = {};
  const missing = [];
  const out = rows.map((r) => ({
    ...r,
    targets: PART_GAMES[r.part].map((game) => {
      const e = byTarget.get(`${r.num}|${game}`);
      const c = ((coverage[r.part] ||= {})[game] ||= { found: 0, total: 0 });
      c.total++;
      let state = 'open';
      if (e && e.status === 'not found') state = 'not found';
      else if (e && !e.problems.length) state = 'found';
      else if (e) state = 'problem';
      if (state === 'found') c.found++;
      else missing.push({ num: r.num, part: r.part, game, what: r.what, state, reason: e ? (e.reason || e.problems.join('; ')) : 'not searched yet' });
      return { game, state, file: e?.file || null, gameName: e?.gameName || null, sourcePage: e?.sourcePage || null, imageUrl: e?.imageUrl || null, resolution: e?.resolution || null, why: e?.why || null, confidence: e?.confidence || null, reason: e?.reason || null, problems: e?.problems || [] };
    }),
  }));
  const listed = new Set(entries.map((e) => e?.file).filter(Boolean));
  const stray = (files || []).filter((f) => FRAME_EXT.test(f) && !listed.has(f));
  const pct = (parts, game) => { let f = 0; let t = 0; for (const p of parts) { const c = coverage[p]?.[game]; if (c) { f += c.found; t += c.total; } } return t ? Math.round((f / t) * 1000) / 10 : null; };
  return {
    rows: out, missing, coverage, problems, stray,
    found: out.reduce((n, r) => n + r.targets.filter((t) => t.state === 'found').length, 0),
    total: out.reduce((n, r) => n + r.targets.length, 0),
    adPct: { gta: pct(['A', 'D'], 'gta'), wd2: pct(['A', 'D'], 'wd2') },
    updated: framesJson?.updated || null,
  };
}

/** Read the folder: SHOT_LIST.md, frames.json and the file names. Missing files read as empty. */
export function readReferences(dir) {
  const read = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } };
  let frames = null;
  let bad = null;
  const raw = read('frames.json');
  if (raw != null) { try { frames = JSON.parse(raw); } catch (e) { bad = `frames.json does not parse: ${e.message}`; } }
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => FRAME_EXT.test(f)).sort(); } catch { /* no folder yet */ }
  const v = referencesView(read('SHOT_LIST.md') || '', frames, files);
  if (bad) v.problems.unshift(bad);
  if (raw == null) v.problems.unshift('no frames.json yet');
  return v;
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
/** Dashboard routes: GET /api/references (the view) and GET /refimg/<file> (one picture of the folder, by plain name). */
export function referencesHandler(dir) {
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method === 'GET' && p === '/api/references') { send(res, 200, { dir: dir.split(path.sep).slice(-4).join('/'), ...readReferences(dir) }); return true; }
    if (req.method === 'GET' && p.startsWith('/refimg/')) {
      let name = '';
      try { name = decodeURIComponent(p.slice(8)); } catch { name = ''; }
      const f = path.join(dir, name);
      if (!name || name !== path.basename(name) || !MIME[path.extname(name).toLowerCase()] || !fs.existsSync(f)) { send(res, 404, 'no picture', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(name).toLowerCase()], 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    return false;
  };
}

/** The folder: KALESH_REF_DIR, else harness/design/reference/games of the given checkout. */
export const refDir = (root) => process.env.KALESH_REF_DIR || path.join(root, 'harness', 'design', 'reference', 'games');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const parent = path.dirname(root);
  const main = path.basename(parent) === '.worktrees' ? path.dirname(parent) : root;
  const v = readReferences(refDir(main));
  if (process.argv.includes('--json')) { console.log(JSON.stringify(v, null, 2)); process.exit(0); }
  console.log(`Reference frames: ${v.found} of ${v.total} found${v.updated ? ` (frames.json ${v.updated})` : ''}`);
  for (const [part, g] of Object.entries(v.coverage)) console.log(`  Part ${part}: ${Object.entries(g).map(([k, c]) => `${GAME_NAMES[k]} ${c.found}/${c.total}`).join(', ')}`);
  console.log(`  Parts A and D: GTA V ${v.adPct.gta}%, Watch Dogs 2 ${v.adPct.wd2}%`);
  if (v.missing.length) console.log(`Missing (${v.missing.length}):\n${v.missing.map((m) => `  ${m.num} ${m.game}: ${m.state}, ${m.reason}`).join('\n')}`);
  if (v.stray.length) console.log(`Not in frames.json: ${v.stray.join(', ')}`);
  if (v.problems.length) { console.log(`Problems (${v.problems.length}):\n${v.problems.map((p) => `  ${p}`).join('\n')}`); process.exit(1); }
}
