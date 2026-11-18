#!/usr/bin/env node
// Target board (P2-143): the picture target per district, street type and light in harness/data/target_board.json
// (logic in tools/benchmark/target.mjs; format in harness/design/BENCHMARK.md "Target board").
// usage: node harness/bin/targetboard.mjs <command>   (--help prints this; a wrong command or flag exits 2)
//   list                                      every entry, light and frame with its status (signed, or default, not signed)
//   check                                     the schema and the files on this machine; exits 1 on a problem
//   sign <frame> --words "<his words>" --inbox <message id>
//                                             the orchestrator relays the owner's words: refused unless the inbox
//                                             message holds them. The owner's own click is the Sign button on /board.
// Only the owner signs: his click, or his words relayed by the orchestrator. No agent signs on its own judgement.
// Game frames are local (gitignored): files are looked up in this checkout, then in the main checkout.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT, PATHS, parseArgs, checkCliArgs, readJSONL } from './lib.mjs';
import { mainRootOf } from './livelanes.mjs';
import { checkBoard, signFrame, boardPage, allFrames, frameStatus, LIGHTS } from '../../tools/benchmark/target.mjs';

export const BOARD_REL = 'harness/data/target_board.json';
export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(3, 11).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

/** The board file of a checkout, parsed; null when it is missing or broken. */
export function loadBoard(root = ROOT) {
  try { return JSON.parse(fs.readFileSync(path.join(root, BOARD_REL), 'utf8')); } catch { return null; }
}
/** Writes the board back in the file's own layout. */
export function saveBoard(root, board) {
  fs.writeFileSync(path.join(root, BOARD_REL), JSON.stringify(board, null, 1) + '\n');
}
/** The absolute path of a repo-relative frame file: this checkout first, then the main checkout (game frames live only
 * there); null when neither has it or the path leaves the repo. */
export function fileOn(root, rel) {
  const r = String(rel || '');
  if (!r || path.isAbsolute(r) || r.split(/[/\\]/).includes('..')) return null;
  for (const base of [...new Set([root, mainRootOf(root)])]) { const f = path.join(base, r); if (fs.existsSync(f)) return f; }
  return null;
}
/** sha256 of a frame file on this machine, or null. */
export function shaOn(root, rel) {
  const f = fileOn(root, rel);
  try { return f ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null; } catch { return null; }
}
/** The Board page's target data: the entries with every frame's status and whether its file is on this machine. */
export function targetData(root = ROOT) {
  const board = loadBoard(root);
  if (!board) return { file: BOARD_REL, districts: [], counts: { frames: 0, signed: 0, missing: 0 }, problems: [`${BOARD_REL} is missing or not JSON`] };
  const zones = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'zones.json'), 'utf8')).zones; } catch { return null; } })();
  return { file: BOARD_REL, ...boardPage(board, { shaOf: (f) => shaOn(root, f), exists: (f) => !!fileOn(root, f) }), problems: checkBoard(board, { zones, exists: (f) => !!fileOn(root, f) }) };
}
/** The owner's click on the Board page: signs one frame with his words and today's date. Returns the sign, or throws
 * the refusal. */
export function ownerSign(root, frameId, words, date = new Date().toISOString().slice(0, 10)) {
  const board = loadBoard(root);
  if (!board) throw new Error(`refused: ${BOARD_REL} is missing or not JSON`);
  const hit = allFrames(board).find((x) => x.frame.id === frameId);
  const r = signFrame(board, frameId, { words, by: 'owner', date, sha: hit ? shaOn(root, hit.frame.file) : null });
  saveBoard(root, r.board);
  return r;
}

export function main(argv) {
  const a = parseArgs(argv, { booleans: ['help'] });
  const cmd = a._.shift();
  if (a.help || a.h || !cmd) { console.log(usage()); return a.help || a.h ? 0 : 2; }
  const flags = { list: [], check: [], sign: ['words', 'inbox'] }[cmd];
  if (!flags) { console.log(`targetboard: unknown command ${cmd}\n\n${usage()}`); return 2; }
  const frameId = cmd === 'sign' ? a._.shift() : null;
  const c = checkCliArgs(a, flags, usage());
  if (c.exit !== null) { console.log(c.text); return c.exit; }
  const board = loadBoard(ROOT);
  if (!board) { console.log(`targetboard: ${BOARD_REL} is missing or not JSON`); return 1; }
  if (cmd === 'check') {
    const zones = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'zones.json'), 'utf8')).zones; } catch { return null; } })();
    const bad = checkBoard(board, { zones, exists: (f) => !!fileOn(ROOT, f) });
    const n = allFrames(board).length;
    if (bad.length) { console.log(`target board: ${bad.length} problems\n  ${bad.join('\n  ')}`); return 1; }
    console.log(`target board ok: ${board.districts.length} entries, ${n} frames, every file on this machine`);
    return 0;
  }
  if (cmd === 'list') {
    for (const e of board.districts) {
      console.log(`${e.id} (${e.district}, zones ${(e.zones || []).join(', ')}): ${e.street}`);
      for (const l of LIGHTS) for (const f of e.lights?.[l]?.frames || []) {
        const st = frameStatus(f, shaOn(ROOT, f.file));
        console.log(`  ${l.padEnd(6)}${f.kind.padEnd(6)}${f.id.padEnd(16)}${(fileOn(ROOT, f.file) ? '' : 'NOT ON THIS MACHINE ').padEnd(20)}${st.text}  ${f.file}`);
      }
    }
    return 0;
  }
  // sign: the orchestrator's relay of the owner's words
  if (!frameId) { console.log(`targetboard: sign takes the frame id\n\n${usage()}`); return 2; }
  if (a.words === undefined || a.words === true || a.inbox === undefined || a.inbox === true) { console.log(`targetboard: sign needs --words "<his words>" and --inbox <message id>\n\n${usage()}`); return 2; }
  const hit = allFrames(board).find((x) => x.frame.id === frameId);
  try {
    const r = signFrame(board, frameId, { words: String(a.words), by: 'orchestrator', inbox: String(a.inbox), messages: readJSONL(PATHS.inbox), date: new Date().toISOString().slice(0, 10), sha: hit ? shaOn(ROOT, hit.frame.file) : null });
    saveBoard(ROOT, r.board);
    console.log(`signed ${frameId} (${r.entry} ${r.light}) with the owner's words from inbox ${r.sign.inbox}, ${r.sign.date}; commit ${BOARD_REL}`);
    return 0;
  } catch (e) { console.log(`targetboard: ${e.message}`); return 1; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
