// Asset plans and sets (P2-154, system audit S1): the planned source of a library kind (where its real mesh will come
// from, which task builds it, its licence and the licence record that proves it) and named sets of kinds (the 30 prop
// kinds of the golden street, set PD-01). Pure logic, no file access: harness/bin/asset_library.mjs reads
// harness/data/licence_records.json and passes the records in.
//
// The rule (owner 2026-11-17 and 2026-11-18, decisions.md): the source follows the quality bar, not the method. Simple
// and medium kinds are built in code as real meshes; a CC0 library mesh or AI image-to-3D only for organic or complex
// kinds code cannot reach; the owner gives only vehicles, the player and hero characters (as a dashboard card).
// Every planned source that is not our own code names a licence record: the licence, the page it was read on, the
// date and a saved copy of that page (harness/data/licences/), so no source enters the game without a licence.
import { SOURCES, CLASSES, CODE_LICENCE } from './asset_library_lib.mjs';

export const CODE_SOURCES = ['code_parametric', 'code_model'];
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const TASK_RE = /^P\d+-\d{3}$/;
const isUrl = (s) => /^https?:\/\//.test(String(s || ''));
const isRepoPath = (s) => /^[a-z0-9_.-]+(\/[A-Za-z0-9_.#-]+)+$/.test(String(s || ''));

/** Problems of one licence record. */
export function recordProblems(r) {
  const p = [];
  const at = (s) => p.push(`licence record ${r?.id || '(no id)'}: ${s}`);
  if (!/^[a-z0-9_]+$/.test(String(r?.id || ''))) at('id must be lower case letters, digits and _');
  if (!r?.licence) at('no licence');
  if (!(isUrl(r?.url) || isRepoPath(r?.url))) at('url must be the licence page (https) or the repo file that holds the terms');
  if (!DATE_RE.test(String(r?.fetched || ''))) at('fetched must be the date the page was read (YYYY-MM-DD)');
  if (!isRepoPath(r?.saved)) at('saved must be the repo path of the saved copy of the licence page');
  if (!/^[0-9a-f]{64}$/.test(String(r?.sha256 || ''))) at('sha256 of the saved copy is missing');
  if (!Array.isArray(r?.sources) || !r.sources.length || r.sources.some((s) => !SOURCES.includes(s) || CODE_SOURCES.includes(s))) at('sources must list the non-code sources the record covers');
  return p;
}

/** Problems of the plan of one kind. `records`: Map id -> licence record. `cards`: optional Set of request ids. */
export function planProblems(k, { records = new Map(), cards = null } = {}) {
  const p = [];
  const pl = k.plan;
  if (!pl) return p;
  const at = (s) => p.push(`${k.id}: plan: ${s}`);
  if (!SOURCES.includes(pl.source) || pl.source === 'none') at(`source ${pl.source} must be one of ${SOURCES.filter((s) => s !== 'none').join(', ')}`);
  else if (CLASSES[k.class] && !CLASSES[k.class].makers.includes(pl.source)) at(`source ${pl.source} is not allowed for class ${k.class} (allowed: ${CLASSES[k.class].makers.join(', ')})`);
  if (!TASK_RE.test(String(pl.task || ''))) at('task must name the task that builds or takes in the mesh (e.g. P2-155)');
  if (!pl.why) at('why: one line on why this source meets the bar');
  if (CODE_SOURCES.includes(pl.source)) {
    if (pl.licence !== CODE_LICENCE) at(`code needs licence "${CODE_LICENCE}"`);
    if (!pl.recipe) at('a code source needs its recipe (what the code builds: parts, sizes, materials)');
  } else if (SOURCES.includes(pl.source)) {
    // the rule of this task: no source without a licence record
    const rec = records.get(pl.licenceRecord);
    if (!pl.licenceRecord) at('a non-code source needs a licence record (harness/data/licence_records.json)');
    else if (!rec) at(`licence record ${pl.licenceRecord} is not in harness/data/licence_records.json`);
    else {
      if (pl.licence !== rec.licence) at(`licence "${pl.licence}" differs from its record "${rec.licence}"`);
      if (pl.licenceUrl !== rec.url) at(`licenceUrl must be the record's page ${rec.url}`);
      if (!(rec.sources || []).includes(pl.source)) at(`licence record ${rec.id} does not cover source ${pl.source}`);
    }
    if (pl.source === 'cc0_library') {
      if (pl.licence !== 'CC0-1.0') at('a CC0 library mesh needs licence CC0-1.0');
      if (!isUrl(pl.sourceUrl)) at('a CC0 library mesh needs the page of the asset as sourceUrl');
      if (!pl.asset?.library || !pl.asset?.id) at('a CC0 library mesh needs asset.library and asset.id');
    }
    if (pl.source === 'ai_3d' && !pl.sourceUrl) at('an AI 3D mesh needs the approved picture as sourceUrl');
    if (pl.source === 'owner_upload') {
      if (!pl.card) at('an owner upload needs its dashboard card (request id)');
      else if (cards && !cards.has(pl.card)) at(`card ${pl.card} is not in harness/requests`);
    }
  }
  const refs = pl.refs || [];
  if (!refs.length) at('refs: at least one dated photo of the real object');
  for (const r of refs) {
    if (!r.file) at('a ref needs its file');
    if (!DATE_RE.test(String(r.date || ''))) at(`ref ${r.file}: date must be YYYY, YYYY-MM or YYYY-MM-DD`);
    if (!r.from) at(`ref ${r.file}: from (who and where)`);
    if (r.crop && !(Array.isArray(r.crop) && r.crop.length === 4 && r.crop.every((v) => v >= 0 && v <= 1) && r.crop[0] < r.crop[2] && r.crop[1] < r.crop[3])) at(`ref ${r.file}: crop must be [x0, y0, x1, y1] in 0..1`);
  }
  return p;
}

/** Problems of the sets of a library (every member exists, has a plan for the set, numbers 1..size once each). */
export function setProblems(lib) {
  const p = [];
  const byId = new Map((lib.kinds || []).map((k) => [k.id, k]));
  for (const [name, s] of Object.entries(lib.sets || {})) {
    const at = (t) => p.push(`set ${name}: ${t}`);
    const ids = s.kinds || [];
    if (!Number.isInteger(s.size) || s.size !== ids.length) at(`size ${s.size} but ${ids.length} kinds`);
    if (new Set(ids).size !== ids.length) at('a kind is listed twice');
    ids.forEach((id, i) => {
      const k = byId.get(id);
      if (!k) return at(`${id} is not in the library`);
      if (!k.plan) return at(`${id} has no plan`);
      if (k.plan.set !== name) at(`${id}: plan.set is ${k.plan.set}`);
      if (k.plan.n !== i + 1) at(`${id}: plan.n ${k.plan.n}, listed as ${i + 1}`);
    });
    for (const k of lib.kinds || []) if (k.plan?.set === name && !ids.includes(k.id)) at(`${k.id} plans for the set but is not listed`);
  }
  return p;
}

/** Every planned source of a set without a licence record (the test of P2-154 criterion 1). Code sources carry the
 * project licence and need no record; the CURRENT source of each kind is listed too when it is a non-code source with
 * no licence (an owner upload still to be settled at intake, P2-150). */
export function unlicensed(lib, set, { records = new Map() } = {}) {
  const out = [];
  for (const id of lib.sets?.[set]?.kinds || []) {
    const k = (lib.kinds || []).find((x) => x.id === id);
    const pl = k?.plan;
    if (!pl) { out.push({ id, what: 'plan', why: 'no plan' }); continue; }
    if (CODE_SOURCES.includes(pl.source)) { if (pl.licence !== CODE_LICENCE) out.push({ id, what: 'plan', why: 'code without the project licence' }); continue; }
    const rec = records.get(pl.licenceRecord);
    if (!rec || rec.licence !== pl.licence || !pl.licenceUrl) out.push({ id, what: 'plan', why: `planned ${pl.source} with no matching licence record` });
  }
  return out;
}

/** The current non-code sources of a set's kinds that have no licence yet (to settle at intake, P2-150). */
export function currentUnlicensed(lib, set) {
  return (lib.sets?.[set]?.kinds || []).map((id) => (lib.kinds || []).find((x) => x.id === id)).filter((k) => k && !CODE_SOURCES.includes(k.source) && k.source !== 'none' && !k.licence).map((k) => ({ id: k.id, source: k.source, files: k.files }));
}

/** Writes the plans of a set into a library (asset_library.mjs plan --from <file>). `input`: { set, title, doc, kinds:
 * [{ id, add?: {class, name, ...addKind options}, plan: {...} }] } in set order. `add` is run for kinds not in the
 * library yet (through `addKind`, so every refusal of a new kind applies). Refuses when any plan or the set has a
 * problem; the library is only changed when all pass. */
export function applyPlans(lib, input, { addKind, records = new Map(), cards = null, materialIds = null, today = new Date().toISOString().slice(0, 10), by = null } = {}) {
  const set = String(input?.set || '');
  if (!/^[A-Za-z0-9_-]+$/.test(set)) throw new Error('input.set must name the set (e.g. PD-01)');
  const rows = input.kinds || [];
  if (!rows.length) throw new Error('input.kinds is empty');
  const next = { ...lib, kinds: [...(lib.kinds || [])], sets: { ...(lib.sets || {}) } };
  for (const r of rows) {
    if (!next.kinds.some((k) => k.id === r.id)) {
      if (!r.add) throw new Error(`${r.id} is not in the library: give it an add block (class, name, budget, materials, collision)`);
      addKind(next, { id: r.id, ...r.add, task: r.add.task || by || undefined }, { materialIds, today });
    }
  }
  const probs = [];
  rows.forEach((r, i) => {
    const idx = next.kinds.findIndex((k) => k.id === r.id);
    const k = { ...next.kinds[idx], plan: { set, n: i + 1, ...r.plan, date: r.plan?.date || today, ...(by ? { by } : {}) } };
    probs.push(...planProblems(k, { records, cards }));
    next.kinds[idx] = k;
  });
  // kinds that left the set lose their plan for it
  for (const [i, k] of next.kinds.entries()) if (k.plan?.set === set && !rows.some((r) => r.id === k.id)) { const { plan, ...rest } = k; next.kinds[i] = rest; }
  next.sets[set] = { title: input.title || set, doc: input.doc || null, size: rows.length, kinds: rows.map((r) => r.id), date: today, ...(by ? { by } : {}) };
  probs.push(...setProblems(next));
  if (probs.length) throw new Error(probs.join('\n'));
  next.count = next.kinds.length;
  return next;
}

/** One line per kind of a set, for the CLI. */
export function setTable(lib, set) {
  const s = lib.sets?.[set];
  if (!s) return [];
  return s.kinds.map((id) => {
    const k = lib.kinds.find((x) => x.id === id);
    const pl = k.plan;
    const lic = CODE_SOURCES.includes(pl.source) ? pl.licence : `${pl.licence} (${pl.licenceRecord}, ${pl.licenceUrl})`;
    return `${String(pl.n).padStart(2)} ${id.padEnd(22)} ${k.class.padEnd(13)} ${pl.source.padEnd(15)} ${pl.task}  ${lic}`;
  });
}
