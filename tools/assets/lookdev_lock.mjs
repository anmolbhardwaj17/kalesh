// Look-dev lock, the file side (P2-950, enforcement E4). recordLookdev reads the sheet and the reader's list beside it,
// runs harness/bin/lookdevread.mjs checkReader (the reader rules and the bar) and gives back the kind with its lookdev
// record and its state derived again; nothing is written here (tools/assets/intake.mjs lookdev writes the library).
// recheckLookdev reads every record's files again for harness/bin/asset_library.mjs check. The record format and the
// pure rules: lookdev_lock_lib.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { checkReader, checkAsset } from '../../harness/bin/lookdevread.mjs';
import { withState, kindProblems } from '../../harness/bin/asset_library_lib.mjs';
import { lookdevRecord, sheetFolder, folderKind, folderFits, LIGHT_RIGS, LOCK_BARS } from './lookdev_lock_lib.mjs';

const posixRel = (root, f) => path.relative(root, f).split(path.sep).join('/');

/**
 * The kind with its look-dev record, or the refusal. `sheet` is a path (absolute or from the cwd); `rig` the light rig
 * the sheet was drawn in; `bar` overrides the reader's bar; `date` the sheet's date (default: the sheet's file name when
 * it is YYYY-MM-DD.<ext>). Returns { ok, kind, record, refused: [why], blocking: [row], list: [row], warnings }.
 */
export function recordLookdev(lib, kindId, { root, sheet, rig, bar, date, today = new Date().toISOString().slice(0, 10), materialIds = null } = {}) {
  const refused = [];
  const res = (o = {}) => ({ ok: false, kind: null, record: null, refused, blocking: [], list: [], warnings: [], ...o });
  const i = (lib?.kinds || []).findIndex((k) => k.id === kindId);
  if (i < 0) { refused.push(`${kindId} is not in the asset library`); return res(); }
  if (!LIGHT_RIGS.includes(rig)) refused.push(`--lights must name the rig the sheet was drawn in: ${LIGHT_RIGS.join(' or ')}`);
  if (bar !== undefined && !LOCK_BARS.includes(bar)) refused.push('--bar must be hero or common');
  const file = path.resolve(String(sheet || ''));
  const rel = posixRel(root, file);
  const folder = sheetFolder(rel);
  if (!sheet || !fs.existsSync(file) || !fs.statSync(file).isFile()) refused.push(`no sheet at ${sheet || '(none)'}`);
  else if (!folder) refused.push(`${rel} is not a sheet image under harness/reports/lookdev/<asset>/ (tools/look/lookdev.mjs draws it there)`);
  else if (!folderFits(folder, kindId)) refused.push(`the sheet folder ${folder} is for ${folderKind(folder)}, not ${kindId}`);
  const day = date ?? /^(\d{4}-\d{2}-\d{2})\./.exec(path.basename(file))?.[1];
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) refused.push('the sheet date: pass --date YYYY-MM-DD (the sheet file name is not one)');
  if (refused.length) return res();
  const readerFile = path.join(path.dirname(file), 'reader.json');
  let doc = null;
  if (fs.existsSync(readerFile)) {
    try { doc = JSON.parse(fs.readFileSync(readerFile, 'utf8')); } catch (e) { refused.push(`reader.json does not parse: ${e.message}`); return res(); }
  }
  if (doc?.sheet && path.basename(String(doc.sheet)) !== path.basename(file)) refused.push(`the reader read ${doc.sheet}, not ${path.basename(file)}: the list must be for this sheet`);
  const check = checkReader(doc, { asset: folder, sheetFound: true, bar });
  refused.push(...check.refused);
  if (refused.length || !check.ok) return res({ blocking: check.blocking, list: check.list, warnings: check.warnings, bar: check.bar });
  const record = lookdevRecord({ sheet: rel, date: day, rig, check, readerName: doc.reader ? String(doc.reader) : null, today, model: lib.kinds[i].intake?.sha256 || null });
  const kind = withState({ ...lib.kinds[i], lookdev: record }, materialIds);
  const probs = kindProblems(kind, { materialIds });
  if (probs.length) { refused.push(...probs); return res({ list: check.list, warnings: check.warnings }); }
  return { ok: true, kind, record, refused, blocking: [], list: check.list, warnings: check.warnings, bar: check.bar };
}

/** Problems of the library's look-dev records against their files: the sheet is there and the reader's list beside it
 * still passes its check at the recorded bar (asset_library.mjs check). */
export function recheckLookdev(lib, root) {
  const p = [];
  for (const k of lib?.kinds || []) {
    const rec = k.lookdev;
    if (!rec) continue;
    const folder = sheetFolder(rec.sheet);
    if (!folder) continue; // the validator names a bad path
    if (!fs.existsSync(path.join(root, rec.sheet))) { p.push(`${k.id}: look-dev sheet ${rec.sheet} is missing`); continue; }
    const r = checkAsset(folder, { root, bar: rec.lock?.bar });
    if (r.refused.length) p.push(`${k.id}: look-dev reader list ${rec.reader}: ${r.refused.join('; ')}`);
    else if (!r.ok) p.push(`${k.id}: look-dev reader list ${rec.reader} now blocks the lock (${r.blocking.length} row(s) at the ${r.bar} bar)`);
  }
  return p;
}
