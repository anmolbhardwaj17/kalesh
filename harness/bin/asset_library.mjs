#!/usr/bin/env node
// Asset library (P2-148): one entry per visible object kind in harness/data/asset_library.json, with its class, source,
// licence, files, spec, score and state. Logic and the source table: harness/bin/asset_library_lib.mjs.
const USAGE = `usage: node harness/bin/asset_library.mjs <command> [flags]
  sync [--dry]                     rebuild from the reality catalog (keeps added kinds, hand-set sources and measurements)
  add <id> --class <class> [--name "..."] [--source <s>] [--licence "..."] [--url <u>] [--files a,b]
           [--catalog-kind <kind>] [--budget <tier>] [--materials a,b] [--collision <c>] [--breakable [family]]
           [--task <id>] [--note "..."]   a new kind (one command; refused when invalid)
  set <id> [--class c] [--source s] [--licence "..."] [--url u] [--files a,b] [--note "..."]   change where it comes from
  measure <id> --tris 380,150,40 --texel 512|procedural --materials a,b [--collision box] [--scale 1]
                                   record what the mesh measures; the state follows
  list [--class c] [--state s] [--source s]
  show <id>                        one kind as JSON
  table                            the source table: who makes each class
  check                            validate (exit 1 on a problem) and print the counts
  classes: parametric, hard_surface, organic, landmark, vehicle, hero_character
  sources: code_parametric, code_model, cc0_library, ai_3d, owner_upload, none
  states:  placeholder (below its spec or the judge), candidate (passes its spec), approved (spec and a verified passing score)`;
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, parseArgs, checkCliArgs } from './lib.mjs';
import { buildLibrary, validateLibrary, kindWarnings, addKind, setKind, measureKind, summary, sourceTable, formatLibrary } from './asset_library_lib.mjs';

export const FILES = {
  library: path.join(ROOT, 'harness', 'data', 'asset_library.json'),
  catalog: path.join(ROOT, 'harness', 'data', 'reality_catalog.json'),
  scores: path.join(ROOT, 'harness', 'data', 'reality_scores.json'),
  materials: path.join(ROOT, 'game', 'data', 'materials.json'),
  vehicleSet: path.join(ROOT, 'game', 'data', 'vehicles', 'vehicle_set.json'),
  manifest: path.join(ROOT, 'public', 'assets', 'manifest.json'),
};
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const list = (v) => (v === undefined || v === true ? undefined : String(v).split(',').map((s) => s.trim()).filter(Boolean));

const FLAGS = {
  sync: ['dry'],
  add: ['class', 'name', 'source', 'licence', 'url', 'files', 'catalog-kind', 'budget', 'materials', 'collision', 'breakable', 'task', 'note', 'by'],
  set: ['class', 'source', 'licence', 'url', 'files', 'note'],
  measure: ['tris', 'texel', 'materials', 'collision', 'scale', 'by'],
  list: ['class', 'state', 'source'],
  show: [], table: [], check: [],
};
const POSITIONAL = { add: 1, set: 1, measure: 1, show: 1 };

function fail(msg, code = 1) { console.log(msg); process.exit(code); }
function materialIds() { return new Set(Object.keys(readJ(FILES.materials, { materials: {} }).materials || {})); }
function loadLib() {
  const lib = readJ(FILES.library, null);
  if (!lib) fail(`no library at ${path.relative(ROOT, FILES.library)}: run node harness/bin/asset_library.mjs sync`);
  return lib;
}
function save(lib) { lib.count = lib.kinds.length; fs.writeFileSync(FILES.library, formatLibrary(lib)); }
function countLine(lib) {
  const s = summary(lib);
  const st = Object.entries(s.state).map(([k, v]) => `${v} ${k}`).join(', ');
  return `${s.total} kinds (catalog ${s.catalog}); ${st}`;
}

function main(argv) {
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
      const k = setKind(lib, pos[0], { class: args.class, source: args.source, licence: args.licence, url: args.url, files: list(args.files), note: args.note }, { materialIds: mats });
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
    } else if (cmd === 'show') {
      console.log(JSON.stringify(pick(pos[0]), null, 2));
    } else if (cmd === 'check') {
      const catalog = readJ(FILES.catalog, null);
      const probs = validateLibrary(lib, { catalog, materialIds: mats });
      const warns = lib.kinds.flatMap(kindWarnings);
      console.log(countLine(lib));
      if (catalog) console.log(`catalog kinds ${catalog.entries.length}, covered ${catalog.entries.filter((e) => lib.kinds.some((k) => k.id === e.id)).length}`);
      if (warns.length) console.log(`${warns.length} warnings (first 5):\n${warns.slice(0, 5).join('\n')}`);
      if (probs.length) fail(`${probs.length} problems:\n${probs.join('\n')}`);
      console.log('ok');
    }
  } catch (e) {
    fail(`refused: ${e.message}`);
  }
}

main(process.argv.slice(2));
