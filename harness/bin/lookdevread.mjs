#!/usr/bin/env node
// Look-dev reader check (P2-946, enforcement E5; rules ve_lookdev_reader and ve_lookdev_blocks_lock; VERIFY.md
// "Look-dev reader"). Every look-dev sheet is read by one Sonnet reader who did not make it, at most three sheets per
// reader, capped at 15 minutes. The reader writes a difference list against the dated photo at 3 and 10 m, no score,
// beside the sheet:
//   harness/reports/lookdev/<asset>/sheet.<png|jpg|webp>   the look-dev sheet (tools/look/lookdev.mjs)
//   harness/reports/lookdev/<asset>/reader.json            the reader's list, this format:
//   {"asset":"road_bollard","sheet":"sheet.png","photo":"<dated photo path or url>","maker":"P2-835 builder",
//    "reader":"P2-835 verifier","model":"sonnet","batch":["road_bollard","traffic_cone"],"bar":"hero"|"common",
//    "minutes":12,"rows":[{"differs":"what differs from the photo","notice":10|3|0}]}
// notice is the farthest distance at which a player would notice the row: 10 (seen at 10 m, so at 3 m too), 3 (only up
// close) or 0 (a player would not notice). A row noticed at 3 m blocks the lock on a hero street (bar hero: the golden
// street, the CP circle, a mission place); on the common level (bar common) a row noticed at 10 m blocks. Every other
// row goes on the asset's own list for its next pass. The check takes seconds and never runs the game.
//
// usage: node harness/bin/lookdevread.mjs <command>
//   check <asset> [--bar hero|common] [--json]   reads the list beside the sheet: LOCK OK (exit 0), LOCK BLOCKED or
//                                                REFUSED (exit 1); --bar checks the asset for another bar than its own
//   batches [<asset> ...] [--json]               splits sheets into reader batches of up to three (default: every
//                                                asset folder with a sheet and no reader.json yet); exit 1 when a
//                                                named asset has no sheet
//   --help                                       this text
// A wrong flag or command prints this text and exits 2. Node built-ins and harness/bin only; HARNESS_ROOT points it at
// a scratch copy (lookdevread.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';

export const USAGE = `usage: node harness/bin/lookdevread.mjs <command>
  check <asset> [--bar hero|common] [--json]   the reader's list beside the sheet: LOCK OK (exit 0), LOCK BLOCKED or REFUSED (exit 1)
  batches [<asset> ...] [--json]               reader batches of up to three sheets (default: every sheet with no reader.json yet)
  --help                                       this text
Files: harness/reports/lookdev/<asset>/sheet.<png|jpg|webp> and reader.json beside it (format: this file's header).`;

export const BATCH_MAX = 3;
export const MINUTES_CAP = 15;
export const BARS = { hero: 3, common: 10 };
export const NOTICE = [0, 3, 10];
export const SHEET_EXT = ['.png', '.jpg', '.jpeg', '.webp'];
const SCORE_KEY = /score|rating|^grade$/i;
const ASSET_ID = /^[a-z0-9][a-z0-9_.-]*$/i;

export const lookdevDir = (root = ROOT) => path.join(root, 'harness', 'reports', 'lookdev');
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The sheet file of an asset folder: the one `sheet` names, else the first sheet.<ext>; null when there is none. */
export function findSheet(dir, named) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  if (named) {
    const f = path.join(dir, path.basename(String(named)));
    return fs.existsSync(f) ? f : null;
  }
  const hit = fs.readdirSync(dir).sort().find((n) => n.startsWith('sheet') && SHEET_EXT.includes(path.extname(n).toLowerCase()));
  return hit ? path.join(dir, hit) : null;
}

/**
 * Pure check of one reader list. `doc` is the parsed reader.json (or null), `asset` the folder's id, `sheetFound` whether
 * the sheet file exists beside it, `bar` an override. Returns { ok, refused: [why], warnings: [why], bar, blocking: [row],
 * list: [row] }; ok is true only when nothing is refused and no row blocks.
 */
export function checkReader(doc, { asset, sheetFound = true, bar } = {}) {
  const refused = [], warnings = [];
  const out = (b = null) => ({ ok: false, refused, warnings, bar: b, blocking: [], list: [] });
  if (!sheetFound) refused.push('no look-dev sheet beside the list (harness/reports/lookdev/<asset>/sheet.<png|jpg|webp>)');
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) { refused.push('no reader list (reader.json) beside the sheet'); return out(); }
  if (doc.asset !== undefined && doc.asset !== asset) refused.push(`the list is for ${doc.asset}, not ${asset}`);
  if (!String(doc.photo || '').trim()) refused.push('no dated photo named: the list compares the sheet with a photo');
  const maker = norm(doc.maker), reader = norm(doc.reader);
  if (!maker) refused.push('no maker named');
  if (!reader) refused.push('no reader named');
  if (maker && reader && maker === reader) refused.push(`the reader is the maker (${doc.reader}): an independent reader reads the sheet`);
  if (!/sonnet/.test(norm(doc.model))) refused.push(`the reader runs on ${doc.model ?? 'no model named'}, not Sonnet`);
  const batch = Array.isArray(doc.batch) ? doc.batch.map(String) : null;
  if (!batch || !batch.length) refused.push('no batch: list the sheets this reader read (up to three)');
  else {
    if (batch.length > BATCH_MAX) refused.push(`a batch of ${batch.length} sheets: one reader reads at most ${BATCH_MAX}`);
    if (!batch.includes(asset)) refused.push(`the batch does not hold ${asset}`);
  }
  const minutes = Number(doc.minutes);
  if (doc.minutes === undefined || doc.minutes === null || !Number.isFinite(minutes) || minutes < 0) refused.push('no reading time (minutes)');
  else if (minutes > MINUTES_CAP) warnings.push(`read for ${minutes} minutes, over the ${MINUTES_CAP} minute cap: hand in what is read at the cap`);
  const b = bar ?? doc.bar;
  if (!(b in BARS)) refused.push(`bar ${b ?? '(none)'} is not hero or common`);
  const scoreKeys = Object.keys(doc).filter((k) => SCORE_KEY.test(k));
  if (scoreKeys.length) refused.push(`a score (${scoreKeys.join(', ')}): the reader writes a difference list, no score`);
  if (!Array.isArray(doc.rows)) { refused.push('rows must be a list (empty when nothing differs)'); return out(b in BARS ? b : null); }
  doc.rows.forEach((r, i) => {
    if (!r || typeof r !== 'object') { refused.push(`row ${i + 1} is not an object`); return; }
    if (!String(r.differs || '').trim()) refused.push(`row ${i + 1} says nothing about what differs`);
    if (!NOTICE.includes(r.notice)) refused.push(`row ${i + 1} notice ${r.notice} is not 10, 3 or 0 (the farthest distance a player notices it)`);
    const sk = Object.keys(r).filter((k) => SCORE_KEY.test(k));
    if (sk.length) refused.push(`row ${i + 1} has a score (${sk.join(', ')}): no score`);
  });
  if (refused.length) return out(b in BARS ? b : null);
  const limit = BARS[b];
  const blocking = doc.rows.filter((r) => r.notice > 0 && r.notice >= limit);
  const list = doc.rows.filter((r) => !blocking.includes(r));
  return { ok: blocking.length === 0, refused, warnings, bar: b, blocking, list };
}

/** Reads and checks one asset folder. */
export function checkAsset(asset, { root = ROOT, bar } = {}) {
  if (!ASSET_ID.test(String(asset || ''))) return { ok: false, refused: [`asset id ${asset} is not a plain id`], warnings: [], bar: null, blocking: [], list: [] };
  const dir = path.join(lookdevDir(root), asset);
  const file = path.join(dir, 'reader.json');
  let doc = null;
  if (fs.existsSync(file)) {
    try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
      return { ok: false, refused: [`reader.json does not parse: ${e.message}`], warnings: [], bar: null, blocking: [], list: [] };
    }
  }
  return checkReader(doc, { asset, sheetFound: !!findSheet(dir, doc?.sheet), bar });
}

/** Splits asset ids into reader batches of up to BATCH_MAX, in the order given. */
export function makeBatches(ids, size = BATCH_MAX) {
  const out = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

/** Every asset folder with a sheet and no reader.json yet (files at the top of lookdev/, like an audit json, are skipped). */
export function unreadSheets(root = ROOT) {
  const d = lookdevDir(root);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).sort().filter((n) => {
    const p = path.join(d, n);
    return fs.statSync(p).isDirectory() && findSheet(p) && !fs.existsSync(path.join(p, 'reader.json'));
  });
}

const fmtRow = (r) => `  - [${r.notice ? `${r.notice} m` : 'not noticed'}] ${r.differs}`;

export function main(argv, { root = ROOT, log = console.log } = {}) {
  const args = parseArgs(argv, { booleans: ['json', 'help'] });
  const [cmd, ...rest] = args._;
  const known = { check: ['bar', 'json'], batches: ['json'] };
  if (args.help || args.h || cmd === '-h') { log(USAGE); return 0; }
  if (!known[cmd]) { log(`${cmd ? `unknown command ${cmd}` : 'no command'}\n\n${USAGE}`); return 2; }
  const c = checkCliArgs({ ...args, _: [] }, known[cmd], USAGE);
  if (c.exit !== null) { log(c.text); return c.exit; }
  if (cmd === 'check') {
    if (rest.length !== 1) { log(`check takes one asset id\n\n${USAGE}`); return 2; }
    if (args.bar !== undefined && !(args.bar in BARS)) { log(`--bar must be hero or common\n\n${USAGE}`); return 2; }
    const r = checkAsset(rest[0], { root, bar: args.bar });
    if (args.json) { log(JSON.stringify({ asset: rest[0], ...r }, null, 2)); return r.ok ? 0 : 1; }
    for (const w of r.warnings) log(`WARN ${w}`);
    if (r.refused.length) { log(`REFUSED ${rest[0]}:\n${r.refused.map((x) => `  - ${x}`).join('\n')}`); return 1; }
    const where = r.bar === 'hero' ? 'noticed at 3 m on a hero street' : 'noticed at 10 m on the common level';
    if (r.blocking.length) log(`LOCK BLOCKED ${rest[0]} (bar ${r.bar}): ${r.blocking.length} row(s) ${where}\n${r.blocking.map(fmtRow).join('\n')}`);
    else log(`LOCK OK ${rest[0]} (bar ${r.bar}): no row ${where}`);
    log(`asset list (${r.list.length} row(s) for the next pass)${r.list.length ? `\n${r.list.map(fmtRow).join('\n')}` : ''}`);
    return r.ok ? 0 : 1;
  }
  // batches
  const ids = rest.length ? rest : unreadSheets(root);
  const missing = ids.filter((id) => !ASSET_ID.test(id) || !findSheet(path.join(lookdevDir(root), id)));
  const batches = makeBatches(ids.filter((id) => !missing.includes(id)));
  if (args.json) log(JSON.stringify({ batches, missing }, null, 2));
  else {
    if (!ids.length) log('no unread look-dev sheets');
    batches.forEach((b, i) => log(`reader ${i + 1} (Sonnet, not the maker, ${MINUTES_CAP} min): ${b.join(', ')}`));
    for (const m of missing) log(`NO SHEET ${m}: harness/reports/lookdev/${m}/sheet.<png|jpg|webp> is missing`);
  }
  return missing.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
