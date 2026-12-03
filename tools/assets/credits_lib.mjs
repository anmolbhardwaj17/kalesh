// CC-BY credit lines (P2-828). The owner takes CC0 and CC-BY sources (2026-12-03); a CC-BY one needs its line in
// game/data/credits.json, which the credits screen reads (P2-028). This walks the asset library
// (harness/data/asset_library.json: each kind and its last intake record), the library folders
// (game/assets/library/<kind>/asset.json) and the per-item files a mixed library licence points at (the people hair
// styles and wardrobe items), and names every CC-BY entry that has no CC-BY credits line. CC0 and own work pass.
// A kind finds its line by the credit id its intake recorded, else by its source page (creditFor, as the intake does);
// a per-item entry (no page) by its author named in a CC-BY line's text. Pure, except loadCreditInputs.
import fs from 'node:fs';
import path from 'node:path';
import { creditFor } from './intake_lib.mjs';

export const CREDITS_FILE = 'game/data/credits.json';
export const LIBRARY_FILE = 'harness/data/asset_library.json';
export const LIBRARY_DIR = 'game/assets/library';
/** Files whose items carry their own licence and author; a library licence that mixes CC0 and CC-BY names one of them. */
export const ITEM_FILES = { 'game/data/people/hair.json': 'styles', 'game/data/people/wardrobe.json': 'items' };

/** Does a licence text grant CC-BY (attribution)? "CC-BY-4.0", "CC BY 4.0 (https://...)", "CC-BY". CC-BY-SA, -NC and
 * -ND are not taken (intake refuses them), so they do not count here either. */
export function isCcByText(lic) {
  const t = String(lic || '');
  return /\bCC[- ]?BY\b(?![- ]?(SA|NC|ND)\b)/i.test(t);
}
/** A licence that is only CC-BY (one source), as opposed to a text that mixes CC0 and CC-BY per item. */
export function isPlainCcBy(lic) {
  const t = String(lic || '').trim();
  return isCcByText(t) && !/\bCC0\b/i.test(t);
}
const isCcByLine = (line) => line && isCcByText(line.licence) && String(line.text || '').trim() !== '';
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The CC-BY credits line for one entry {credit, url, author}: by credit id, else by source page, else by author named
 * in the line's text. Null when none. */
export function creditLineFor({ credit = null, url = null, author = null }, credits) {
  const lines = credits?.lines || [];
  if (credit) {
    const byId = lines.find((l) => l.id === credit);
    if (isCcByLine(byId)) return byId;
  }
  if (url) {
    const byUrl = creditFor(url, credits);
    if (isCcByLine(byUrl)) return byUrl;
  }
  if (author) {
    const re = new RegExp(`(^|[^A-Za-z0-9_])${esc(author)}([^A-Za-z0-9_]|$)`, 'i');
    const byAuthor = lines.find((l) => isCcByLine(l) && re.test(String(l.text)));
    if (byAuthor) return byAuthor;
  }
  return null;
}

/**
 * Every problem as {id, where, problem}. `library` the asset library JSON, `credits` credits.json, `assetFiles`
 * [{file, json}] the library folders' asset.json, `itemFiles` {file: json} the per-item files of ITEM_FILES.
 */
export function creditProblems({ library, credits = null, assetFiles = [], itemFiles = {} }) {
  const out = [];
  // no credits file (a scratch root) reads as no lines: any CC-BY entry is then named below
  if (credits && !Array.isArray(credits.lines)) {
    out.push({ id: '(credits)', where: CREDITS_FILE, problem: 'the credits file has no `lines` list' });
    return out;
  }
  credits = credits || { lines: [] };
  // the CC-BY lines themselves: the screen prints `text`; the line names its licence and its source
  for (const l of credits.lines) {
    if (!isCcByText(l.licence)) continue;
    const miss = ['id', 'text', 'source'].filter((k) => !String(l[k] || '').trim());
    if (miss.length) out.push({ id: l.id || '(no id)', where: CREDITS_FILE, problem: `a CC-BY line needs ${miss.join(', ')}` });
  }
  const need = (id, where, e) => {
    if (creditLineFor(e, credits)) return;
    const how = e.url ? `whose source names ${e.url}` : e.author ? `whose text names ${e.author}` : 'and record the source page (--url) so the line can be found';
    out.push({ id, where, problem: `CC-BY licence "${e.licence}" with no CC-BY line in ${CREDITS_FILE}: add one ${how}` });
  };
  for (const k of library?.kinds || []) {
    const rows = [{ where: `${LIBRARY_FILE} kind`, licence: k.licence, url: k.sourceUrl, credit: k.credit }];
    if (k.intake) rows.push({ where: `${LIBRARY_FILE} kind intake`, licence: k.intake.licence, url: k.intake.sourceUrl, credit: k.intake.credit });
    for (const r of rows) {
      if (!isCcByText(r.licence)) continue;
      if (isPlainCcBy(r.licence)) { need(k.id, r.where, r); continue; }
      // a licence that mixes CC0 and CC-BY per item must name the file whose items carry it; those are checked below
      const named = Object.keys(ITEM_FILES).filter((f) => String(r.licence).includes(path.basename(f)) || String(r.licence).includes(f));
      if (!named.length) out.push({ id: k.id, where: r.where, problem: `a mixed CC0 and CC-BY licence must name the per-item file that carries each licence (${Object.keys(ITEM_FILES).join(', ')})` });
    }
  }
  for (const { file, json } of assetFiles) {
    if (!isCcByText(json?.licence)) continue;
    need(json.kind || path.basename(path.dirname(file)), file, { licence: json.licence, url: json.sourceUrl, credit: json.credit });
  }
  for (const [file, list] of Object.entries(ITEM_FILES)) {
    const json = itemFiles[file];
    if (!json) continue; // not in this root (a scratch root); the repo test asserts both are read
    const items = Array.isArray(json[list]) ? json[list] : Object.entries(json[list] || {}).map(([id, v]) => ({ id, ...v }));
    for (const it of items) {
      if (!isCcByText(it.licence)) continue;
      if (!String(it.author || '').trim() && !it.url) { out.push({ id: it.id, where: file, problem: 'a CC-BY item needs its author (or url) so its credits line can be found' }); continue; }
      need(it.id, file, { licence: it.licence, url: it.url || null, author: it.author || null, credit: it.credit || null });
    }
  }
  return out;
}

/** Reads the inputs of creditProblems from a checkout. Missing per-item files are left out. */
export function loadCreditInputs(root) {
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const has = (rel) => fs.existsSync(path.join(root, rel));
  const library = has(LIBRARY_FILE) ? read(LIBRARY_FILE) : { kinds: [] };
  const credits = has(CREDITS_FILE) ? read(CREDITS_FILE) : null;
  const assetFiles = [];
  const dir = path.join(root, LIBRARY_DIR);
  if (fs.existsSync(dir)) {
    for (const k of fs.readdirSync(dir).sort()) {
      const rel = `${LIBRARY_DIR}/${k}/asset.json`;
      if (has(rel)) assetFiles.push({ file: rel, json: read(rel) });
    }
  }
  const itemFiles = {};
  for (const f of Object.keys(ITEM_FILES)) if (has(f)) itemFiles[f] = read(f);
  return { library, credits, assetFiles, itemFiles };
}

/** One line per problem, for asset_library.mjs check. */
export const formatCreditProblem = (p) => `credits: ${p.id} (${p.where}): ${p.problem}`;
