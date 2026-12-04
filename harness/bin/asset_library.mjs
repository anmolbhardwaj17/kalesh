#!/usr/bin/env node
// Asset library (P2-148): one entry per visible object kind in harness/data/asset_library.json, with its class, source,
// licence, files, spec, score and state. Logic and the source table: harness/bin/asset_library_lib.mjs.
const USAGE = `usage: node harness/bin/asset_library.mjs <command> [flags]
  sync [--dry]                     rebuild from the reality catalog (keeps added kinds, hand-set sources and measurements)
  add <id> --class <class> [--name "..."] [--source <s>] [--licence "..."] [--url <u>] [--files a,b]
           [--catalog-kind <kind>] [--budget <tier>] [--materials a,b] [--collision <c>] [--breakable [family]]
           [--task <id>] [--note "..."]   a new kind (one command; refused when invalid)
  set <id> [--class c] [--source s] [--licence "..."] [--url u] [--files a,b] [--note "..."] [--view road|walkup] [--slots a,b]
                                   change where it comes from; --view sets how close the player gets (the reality bar:
                                   road and walkup 7.5; owner 2026-11-19), its score is read again under it;
                                   --slots a,b sets the spec's material slots (library materials; P2-160: a lamp fitting)
  measure <id> --tris 380,150,40 --texel 512|procedural --materials a,b [--collision box] [--scale 1]
                                   record what the mesh measures; the state follows
  list [--class c] [--state s] [--source s]
  plan --from <file.json>          planned sources of a set (P2-154): adds the new kinds, writes each kind's plan and the
                                   set; refused when a plan, a licence record or the set has a problem
  plans <set>                      the set in order: class, planned source, task, licence and its record
  sheet <set> [--out <file>]       each kind's source picture beside a dated photo of the real object
                                   (harness/reports/assets/<set>_sources_<page>.jpg; tools/assets/source_sheet.mjs)
  show <id>                        one kind as JSON
  table                            the source table: who makes each class
  check                            validate (exit 1 on a problem) and print the counts; plans, sets and licence
                                   records too (no planned source without a licence record); look-dev records read
                                   again (P2-950: the sheet is there and its reader.json still passes); every CC-BY
                                   asset has its game/data/credits.json line (P2-828, tools/assets/credits_lib.mjs)
  classes: parametric, hard_surface, organic, landmark, vehicle, hero_character
  sources: code_parametric, code_model (blockout only, P2-949), cc0_library, ai_3d, owner_upload, sourced_model, blender_model, blender_bake, none
  states:  placeholder (below its spec or the judge), candidate (passes its spec), approved (spec, a verified passing score
           and a look-dev record, P2-950: node tools/assets/intake.mjs lookdev; P2-1012: for a blender_bake or
           blender_model intake the look-dev lock at the kind's bar stands in for the judge, approvedBy lookdev_lock)`;
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';
import { buildLibrary, validateLibrary, kindWarnings, addKind, setKind, measureKind, summary, sourceTable, formatLibrary } from './asset_library_lib.mjs';
import { applyPlans, planProblems, setProblems, recordProblems, unlicensed, currentUnlicensed, setTable } from './asset_plan_lib.mjs';

export const FILES = {
  library: path.join(ROOT, 'harness', 'data', 'asset_library.json'),
  catalog: path.join(ROOT, 'harness', 'data', 'reality_catalog.json'),
  scores: path.join(ROOT, 'harness', 'data', 'reality_scores.json'),
  materials: path.join(ROOT, 'game', 'data', 'materials.json'),
  vehicleSet: path.join(ROOT, 'game', 'data', 'vehicles', 'vehicle_set.json'),
  manifest: path.join(ROOT, 'public', 'assets', 'manifest.json'),
  records: path.join(ROOT, 'harness', 'data', 'licence_records.json'),
  requests: path.join(ROOT, 'harness', 'requests', 'assets.json'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const list = (v) => (v === undefined || v === true ? undefined : String(v).split(',').map((s) => s.trim()).filter(Boolean));

const FLAGS = {
  sync: ['dry'],
  add: ['class', 'name', 'source', 'licence', 'url', 'files', 'catalog-kind', 'budget', 'materials', 'collision', 'breakable', 'task', 'note', 'by'],
  set: ['class', 'source', 'licence', 'url', 'files', 'note', 'view', 'slots'],
  measure: ['tris', 'texel', 'materials', 'collision', 'scale', 'by'],
  list: ['class', 'state', 'source'],
  plan: ['from', 'by'], plans: [], sheet: ['out'],
  show: [], table: [], check: [],
};
const POSITIONAL = { add: 1, set: 1, measure: 1, show: 1, plans: 1, sheet: 1 };

function fail(msg, code = 1) { console.log(msg); process.exit(code); }
function materialIds() { return new Set(Object.keys(readJ(FILES.materials, { materials: {} }).materials || {})); }
function loadLib() {
  const lib = readJ(FILES.library, null);
  if (!lib) fail(`no library at ${path.relative(ROOT, FILES.library)}: run node harness/bin/asset_library.mjs sync`);
  return lib;
}
/** Licence records by id (harness/data/licence_records.json), with problems of the records and their saved copies. */
function loadRecords() {
  const j = readJ(FILES.records, { records: [] });
  const map = new Map((j.records || []).map((r) => [r.id, r]));
  const probs = (j.records || []).flatMap(recordProblems);
  for (const r of j.records || []) {
    const f = path.join(ROOT, r.saved || '');
    if (!r.saved || !fs.existsSync(f)) { probs.push(`licence record ${r.id}: saved copy ${r.saved} is missing`); continue; }
    const sha = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    if (sha !== r.sha256) probs.push(`licence record ${r.id}: saved copy ${r.saved} changed (sha256 ${sha.slice(0, 12)}, record ${String(r.sha256).slice(0, 12)})`);
  }
  return { map, probs };
}
function cardIds() { return new Set((readJ(FILES.requests, { requests: [] }).requests || []).map((r) => r.id)); }
function planCheck(lib, records) {
  const cards = cardIds();
  return [...records.probs, ...lib.kinds.flatMap((k) => planProblems(k, { records: records.map, cards })), ...setProblems(lib)];
}

function save(lib) { lib.count = lib.kinds.length; fs.writeFileSync(FILES.library, formatLibrary(lib)); }
function countLine(lib) {
  const s = summary(lib);
  const st = Object.entries(s.state).map(([k, v]) => `${v} ${k}`).join(', ');
  return `${s.total} kinds (catalog ${s.catalog}); ${st}`;
}

async function main(argv) {
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') { console.log(USAGE); process.exit(cmd ? 0 : 2); }
  if (!FLAGS[cmd]) fail(`unknown command ${cmd}\n\n${USAGE}`, 2);
  const args = parseArgs(argv.slice(1), { booleans: ['dry'] });
  const pos = args._.slice(0, POSITIONAL[cmd] || 0);
  const chk = checkCliArgs({ ...args, _: args._.slice(POSITIONAL[cmd] || 0) }, FLAGS[cmd], USAGE);
  if (chk.exit !== null) { console.log(chk.text); process.exit(chk.exit); }
  if ((POSITIONAL[cmd] || 0) > pos.length) fail(`${cmd} needs an id\n\n${USAGE}`, 2);
  const mats = materialIds();

  if (cmd === 'sync') {
    const catalog = readJ(FILES.catalog, null);
    if (!catalog) fail('no reality catalog (harness/data/reality_catalog.json): run node harness/bin/reality.mjs catalog');
    const lib = buildLibrary(catalog, { scores: readJ(FILES.scores, { objects: [] }), vehicleSet: readJ(FILES.vehicleSet, null), manifest: readJ(FILES.manifest, null), previous: readJ(FILES.library, null), materialIds: mats });
    const probs = validateLibrary(lib, { catalog, materialIds: mats });
    if (!args.dry) save(lib);
    console.log(`${args.dry ? 'would write' : 'wrote'} ${path.relative(ROOT, FILES.library)}: ${countLine(lib)}`);
    console.log(`catalog kinds ${catalog.entries.length}, covered ${catalog.entries.filter((e) => lib.kinds.some((k) => k.id === e.id)).length}`);
    if (probs.length) fail(`${probs.length} problems:\n${probs.slice(0, 40).join('\n')}`);
    return;
  }
  if (cmd === 'table') { console.log(sourceTable().join('\n')); return; }
  const lib = loadLib();
  const pick = (id) => lib.kinds.find((k) => k.id === id) || fail(`${id} is not in the library`);
  try {
    if (cmd === 'add') {
      const k = addKind(lib, {
        id: pos[0], class: args.class === true ? undefined : args.class, name: args.name, source: args.source, licence: args.licence, url: args.url, files: list(args.files),
        catalogKind: args['catalog-kind'], budget: args.budget, materials: list(args.materials), collision: args.collision,
        breakable: args.breakable, task: args.task, note: args.note, by: args.by,
      }, { materialIds: mats });
      save(lib);
      console.log(`added ${k.id} (${k.class}, source ${k.source}, ${k.state}: ${k.stateReason.join('; ')}); ${countLine(lib)}`);
    } else if (cmd === 'set') {
      const k = setKind(lib, pos[0], { class: args.class, source: args.source, licence: args.licence, url: args.url, files: list(args.files), slots: list(args.slots), note: args.note, view: args.view === undefined ? undefined : String(args.view), scores: args.view === undefined ? undefined : readJ(FILES.scores, { objects: [] }) }, { materialIds: mats });
      save(lib);
      console.log(`${k.id}: source ${k.source}, ${k.state} (${k.stateReason.join('; ')})`);
    } else if (cmd === 'measure') {
      const texel = args.texel === 'procedural' ? 'procedural' : Number(args.texel);
      const k = measureKind(lib, pos[0], { tris: list(args.tris)?.map(Number), texelDensity: texel, materials: list(args.materials), collision: args.collision, scale: args.scale != null ? Number(args.scale) : undefined, by: args.by }, { materialIds: mats });
      save(lib);
      console.log(`${k.id}: ${k.state} (${k.stateReason.join('; ')})`);
    } else if (cmd === 'list') {
      const rows = lib.kinds.filter((k) => (!args.class || k.class === args.class) && (!args.state || k.state === args.state) && (!args.source || k.source === args.source));
      for (const k of rows) console.log(`${k.id.padEnd(30)} ${k.class.padEnd(15)} ${k.source.padEnd(16)} ${k.state.padEnd(12)} ${k.stateReason[0] || ''}`);
      console.log(`${rows.length} of ${lib.kinds.length}`);
    } else if (cmd === 'plan') {
      if (!args.from || args.from === true) fail(`plan needs --from <file.json>\n\n${USAGE}`, 2);
      const input = readJ(path.resolve(String(args.from)), null);
      if (!input) fail(`cannot read ${args.from}`);
      const records = loadRecords();
      if (records.probs.length) fail(`refused: ${records.probs.join('\n')}`);
      const next = applyPlans(lib, input, { addKind, records: records.map, cards: cardIds(), materialIds: mats, by: args.by && args.by !== true ? String(args.by) : null });
      save(next);
      const bad = unlicensed(next, input.set, { records: records.map });
      console.log(`set ${input.set}: ${next.sets[input.set].size} kinds planned; ${bad.length} planned sources without a licence record; ${countLine(next)}`);
    } else if (cmd === 'plans') {
      if (!lib.sets?.[pos[0]]) fail(`no set ${pos[0]} (sets: ${Object.keys(lib.sets || {}).join(', ') || 'none'})`);
      console.log(setTable(lib, pos[0]).join('\n'));
      const by = lib.sets[pos[0]].kinds.reduce((a, id) => { const s = lib.kinds.find((k) => k.id === id).plan.source; a[s] = (a[s] || 0) + 1; return a; }, {});
      console.log(`${lib.sets[pos[0]].size} kinds: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}`);
    } else if (cmd === 'sheet') {
      if (!lib.sets?.[pos[0]]) fail(`no set ${pos[0]}`);
      const { sourceSheets } = await import('../../tools/assets/source_sheet.mjs');
      const outs = await sourceSheets(lib, pos[0], { root: ROOT, out: args.out && args.out !== true ? path.resolve(String(args.out)) : null, records: loadRecords().map });
      for (const o of outs) console.log(`wrote ${path.relative(ROOT, o.file)} (${o.kinds.join(', ')})`);
    } else if (cmd === 'show') {
      console.log(JSON.stringify(pick(pos[0]), null, 2));
    } else if (cmd === 'check') {
      const catalog = readJ(FILES.catalog, null);
      const probs = validateLibrary(lib, { catalog, materialIds: mats });
      const warns = lib.kinds.flatMap(kindWarnings);
      console.log(countLine(lib));
      if (catalog) console.log(`catalog kinds ${catalog.entries.length}, covered ${catalog.entries.filter((e) => lib.kinds.some((k) => k.id === e.id)).length}`);
      if (warns.length) console.log(`${warns.length} warnings (first 5):\n${warns.slice(0, 5).join('\n')}`);
      const records = loadRecords();
      probs.push(...planCheck(lib, records));
      // P2-950: each look-dev record's sheet is there and the reader's list beside it still passes at its bar
      const { recheckLookdev } = await import('../../tools/assets/lookdev_lock.mjs');
      probs.push(...recheckLookdev(lib, ROOT));
      // P2-828: every CC-BY asset (library kind, intake record, library folder, people item) has its credits.json line
      const { creditProblems, loadCreditInputs, formatCreditProblem } = await import('../../tools/assets/credits_lib.mjs');
      probs.push(...creditProblems({ ...loadCreditInputs(ROOT), library: lib }).map(formatCreditProblem));
      for (const set of Object.keys(lib.sets || {})) {
        const bad = unlicensed(lib, set, { records: records.map });
        const cur = currentUnlicensed(lib, set);
        console.log(`set ${set}: ${lib.sets[set].size} kinds, ${bad.length} planned sources without a licence record${cur.length ? `; current owner files with no licence yet (intake, P2-150): ${cur.map((c) => c.id).join(', ')}` : ''}`);
        for (const b of bad) probs.push(`set ${set}: ${b.id}: ${b.why}`);
      }
      if (probs.length) fail(`${probs.length} problems:\n${probs.join('\n')}`);
      console.log('ok');
    }
  } catch (e) {
    fail(`refused: ${e.message}`);
  }
}

await main(process.argv.slice(2));
