// The piece board: where a piece stands, and the one next step. Everything is read from the files; the board keeps
// no state of its own.
//   readBoard(ctx)          { id, row, stages, round, label, entries, hold, result, ... }
//                            ctx: { cfg (readConfig), id, rows and files (loadFormats) }
//   nextStep(board, prog)   { kind: RUN | SPAWN | READY | SHELVED | REFUSED | HELD, stage, role, command, why }
//   roleBrief(board, role, { stage, cli })  the brief text of a role: its agent, inputs, its one output, the house rules,
//                            its skills and (with cli) how this project runs cutroom
// A stage is done when its file exists, passes its check and is not older than the files of its inputs. The walk stops
// at the first stage that is not done: that stage holds the board, with the reason named.
// Rules past the walk:
//   - a preflight fail sends the piece back to the maker its first failed check names (or the finisher);
//   - a critic fail opens the fix stage once (fix.json); round 2 redoes the stages it names, then preflight_2.json
//     and critic_2.json; a second critic fail is SHELVED;
//   - a verdict file of the round that is there while an earlier stage has no output was written at a maker stage:
//     REFUSED until it is deleted;
//   - a machinery test (no piece.json, stages missing from the row, or a stage skipped while a later one has a file)
//     never reaches READY.
import fs from 'node:fs';
import path from 'node:path';
import { STAGE_DEFS, VERDICTS, FIX, PRODUCER, outputPath, checkOutput, loadRoles, redoable, agentOf } from './stages.mjs';
import { PIECE_FILE } from './piece.mjs';

const readJson = (file) => {
  try { return { doc: JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { return { error: e.message.split('\n')[0] }; }
};
const mtime = (file) => { try { return fs.statSync(file).mtimeMs; } catch { return null; } };

/** The master shape of a piece: the row's master, else the piece's first shape. */
function masterShape(row, record) {
  const m = row && row.shapes.find((s) => s.role === 'master');
  return m ? m.size : (record && record.shapes && record.shapes[0]) || '1920x1080';
}

/** Reads a piece and walks its stages. Throws with the reason when the piece cannot be read at all. */
export function readBoard({ cfg, id, rows, files = new Map() }) {
  const pieceDir = path.join(cfg.paths.pieces, id);
  if (!fs.existsSync(pieceDir)) throw new Error(`no piece ${id} at ${pieceDir}`);
  const label = [];
  const pj = path.join(pieceDir, PIECE_FILE);
  let record = null;
  if (fs.existsSync(pj)) {
    const r = readJson(pj);
    if (r.error) throw new Error(`${pj} does not parse: ${r.error}`);
    record = r.doc;
  } else label.push(`no ${PIECE_FILE}: made by hand, not by cutroom new`);
  const briefDoc = readJson(path.join(pieceDir, STAGE_DEFS.treatment.file)).doc;
  const formatId = (record && record.format) || (briefDoc && briefDoc.format);
  const row = formatId ? rows.get(formatId) : undefined;
  const stages = (record && Array.isArray(record.stages) && record.stages) || (row && row.stages);
  if (!stages) throw new Error(`piece ${id}: cannot tell its stages (no ${PIECE_FILE} and no brief naming a known format)`);
  const unknown = stages.filter((s) => !STAGE_DEFS[s] || s === FIX);
  if (unknown.length) throw new Error(`piece ${id}: unknown stages ${unknown.join(', ')}`);
  if (row && record) {
    const lost = row.stages.filter((s) => !stages.includes(s));
    if (lost.length) label.push(`stages of ${row.id} missing from ${PIECE_FILE}: ${lost.join(', ')}`);
  }
  const ctx = { id, pieceDir, output: cfg.paths.output, shape: masterShape(row, record), rows, stages };
  const has = new Set(stages);
  const info = new Map(); // `${stage}@${round}` -> entry

  const entry = (stage, round, extraInputs = []) => {
    const key = `${stage}@${round}`;
    if (info.has(key)) return info.get(key);
    const file = outputPath(stage, ctx, round);
    const e = { stage, round, who: STAGE_DEFS[stage].who, file, inputs: [], state: 'missing', why: 'no output yet' };
    const inputs = STAGE_DEFS[stage].inputs.filter((s) => has.has(s)).map((s) => entry(s, VERDICTS.includes(s) ? round : 1));
    e.inputs = [...inputs, ...extraInputs];
    e.mtime = mtime(file);
    if (e.mtime !== null) {
      const r = readJson(file);
      const errors = r.error ? [{ path: '(file)', message: `does not parse: ${r.error}` }] : checkOutput(stage, r.doc, ctx);
      e.doc = r.doc;
      if (errors.length) Object.assign(e, { state: 'invalid', why: `${path.basename(file)} does not validate: ${errors.slice(0, 3).map((x) => `${x.path} ${x.message}`).join('; ')}` });
      else {
        // the fix list is checked against the verdicts only: the stages it sends back are rewritten after it
        const against = stage === FIX ? e.inputs.filter((i) => VERDICTS.includes(i.stage)) : e.inputs;
        const newer = against.find((i) => i.mtime !== null && i.mtime > e.mtime);
        if (newer) Object.assign(e, { state: 'stale', why: `${path.basename(file)} is older than its input ${path.basename(newer.file)} (${newer.stage})` });
        else Object.assign(e, { state: 'done', why: '' });
      }
    }
    info.set(key, e);
    return e;
  };

  const board = { id, pieceDir, record, row, rowFile: files.get(formatId), formatId, stages, ctx, round: 1, label, entries: [], hold: null, result: null };

  // a stage skipped while a later one has a file: the designed process did not run
  const firstGap = stages.findIndex((s) => mtime(outputPath(s, ctx)) === null);
  if (firstGap >= 0) {
    const later = stages.slice(firstGap + 1).filter((s) => mtime(outputPath(s, ctx)) !== null);
    if (later.length) label.push(`${stages[firstGap]} has no output while ${later.join(', ')} ha${later.length === 1 ? 's' : 've'} one`);
  }

  /** Walks a list of stages; returns the hold or null. In round 2 the stages of the fix list must be newer than it. */
  const walk = (list, round, fix) => {
    for (const s of list) {
      const e = entry(s, VERDICTS.includes(s) ? round : 1, fix && VERDICTS.includes(s) ? [fix] : []);
      push(e);
      if (e.state !== 'done') return { stage: s, entry: e, state: e.state, why: e.why };
      if (fix && round === 2 && !VERDICTS.includes(s)) {
        const item = fix.doc.redo.find((r) => r.stage === s);
        if (item && e.mtime < fix.mtime) {
          e.state = 'redo';
          e.why = `the fix list sends ${s} back: ${item.note}`;
          return { stage: s, entry: e, state: 'redo', why: e.why, fixNote: item.note };
        }
      }
      if (s === 'preflight' && e.doc.verdict === 'fail') {
        const makers = redoable(stages).filter((x) => STAGE_DEFS[x].who !== PRODUCER);
        const failed = e.doc.checks.filter((c) => !c.pass);
        const named = failed.find((c) => makers.includes(c.stage));
        const target = named ? named.stage : makers[makers.length - 1];
        e.state = 'fail';
        const c = named || failed[0];
        const why = `${path.basename(e.file)} failed ${failed.map((x) => x.id).join(', ')}${c.value !== undefined ? ` (${c.id} ${JSON.stringify(c.value)}${c.limit !== undefined ? `, limit ${JSON.stringify(c.limit)}` : ''})` : ''}: back to ${target}`;
        e.why = why;
        return { stage: target, entry: entry(target, 1), state: 'preflight fail', why, verdict: e };
      }
      if (s === 'critic') e.state = e.doc.verdict;
    }
    return null;
  };

  /** A verdict file of a round that is there while a stage before it has no output (or, in round 2, is not redone). */
  const refusal = (round, fix) => {
    for (const v of stages.filter((x) => VERDICTS.includes(x))) {
      const vf = outputPath(v, ctx, round);
      if (mtime(vf) === null) continue;
      const before = stages.slice(0, stages.indexOf(v)).filter((x) => !VERDICTS.includes(x));
      const gap = before.find((x) => {
        const t = mtime(outputPath(x, ctx));
        if (t === null) return true;
        return round === 2 && fix.doc.redo.some((r) => r.stage === x) && t < fix.mtime;
      });
      if (!gap) continue;
      const e = entry(gap, 1);
      const written = stages.filter((x) => VERDICTS.includes(x)).map((x) => outputPath(x, ctx, round)).filter((f) => mtime(f) !== null);
      const at = STAGE_DEFS[gap].who === PRODUCER ? `before the ${gap} stage ran` : `at a maker stage (${gap} ${round === 2 && mtime(e.file) !== null ? 'is not redone' : 'has no output'} yet)`;
      const n = written.length === 1;
      return { stage: gap, entry: e, state: 'refused', refused: written, why: `${written.map((f) => path.basename(f)).join(', ')} ${n ? 'is a verdict' : 'are verdicts'} written ${at}: a maker never scores; delete ${n ? 'it' : 'them'}` };
    }
    return null;
  };
  const push = (e) => { if (!board.entries.includes(e)) board.entries.push(e); };
  const checked = (e) => e && (e.state === 'done' || e.state === 'stale');

  let hold = refusal(1, null);
  const critic1 = !hold && has.has('critic') ? entry('critic', 1) : null;
  if (!hold && !(checked(critic1) && critic1.doc.verdict === 'fail')) hold = walk(stages, 1, null);
  else if (!hold) {
    // the critic failed: the verdicts of round 1 are kept as they are, the fix list runs once
    board.round = 2;
    for (const v of stages.filter((x) => VERDICTS.includes(x))) {
      const e = entry(v, 1);
      if (checked(e)) Object.assign(e, { state: e.doc.verdict, why: '' });
      push(e);
    }
    const fix = entry(FIX, 1);
    push(fix);
    if (fix.state !== 'done') hold = { stage: FIX, entry: fix, state: fix.state, why: fix.state === 'missing' ? `critic.json failed: write the fix list (${critic1.doc.notes.length} note${critic1.doc.notes.length === 1 ? '' : 's'})` : fix.why };
    else {
      board.fix = fix;
      hold = refusal(2, fix);
      if (!hold) {
        const critic2 = entry('critic', 2, [fix]);
        hold = walk([...stages.filter((s) => !VERDICTS.includes(s)), ...stages.filter((s) => VERDICTS.includes(s))], 2, fix);
        if (checked(critic2) && critic2.doc.verdict === 'fail') {
          // a second fail shelves the piece, whatever changed after it
          Object.assign(critic2, { state: 'fail', why: '' });
          push(critic2);
          hold = null;
        }
      }
    }
  }
  board.hold = hold;
  if (!hold) {
    const last = has.has('critic') ? info.get(`critic@${board.round}`) : null;
    if (last && last.state === 'fail') board.result = 'SHELVED';
    else if (label.length) board.result = 'MACHINERY';
    else board.result = 'READY';
  }
  board.machinery = label.length > 0;
  return board;
}

const shellArg = (a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);

/** The one next step. prog: { head: the words that run this CLI, tail: words after the command (its --config) }. */
export function nextStep(board, prog = { head: ['cutroom'], tail: [] }) {
  const h = board.hold;
  if (!h) {
    if (board.result === 'READY') return { kind: 'READY', why: `every stage is done${board.stages.includes('critic') ? `, critic passed in round ${board.round}` : ''}` };
    if (board.result === 'SHELVED') return { kind: 'SHELVED', why: 'the critic failed the piece again after the fix round: it never reaches the owner' };
    return { kind: 'HELD', why: `machinery test: ${board.label.join('; ')}; a machinery test never reaches ready` };
  }
  if (h.state === 'refused') return { kind: 'REFUSED', stage: h.stage, why: h.why, files: h.refused };
  const d = STAGE_DEFS[h.stage];
  if (d.who === PRODUCER) {
    const args = [...prog.head, ...d.run(board.ctx), ...prog.tail];
    return { kind: 'RUN', stage: h.stage, command: args.map(shellArg).join(' '), why: h.why };
  }
  return { kind: 'SPAWN', stage: h.stage, role: d.who, why: h.why };
}

/** The stages of a role on this piece, the fix stage included once the critic failed. */
export function roleStages(board, role) {
  const list = [...board.stages, ...(board.round === 2 ? [FIX] : [])];
  return list.filter((s) => STAGE_DEFS[s].who === role);
}

/**
 * The brief of a role, as text: the stage it works, its inputs, its one output, the house rule files and its skills.
 * The stage is the one the board holds when it is the role's, else the role's first stage that is not done.
 */
export function roleBrief(board, role, { stage, rules = [], roles = loadRoles(), rel = (f) => f, cli } = {}) {
  const r = roles[role];
  if (!r) throw new Error(`unknown role ${role} (roles: ${Object.keys(roles).join(', ')})`);
  const mine = roleStages(board, role);
  if (!mine.length) throw new Error(`role ${role} has no stage in piece ${board.id} (stages: ${board.stages.join(', ')})`);
  let s = stage;
  if (s && !mine.includes(s)) throw new Error(`stage ${s} is not ${role}'s on piece ${board.id} (${role}: ${mine.join(', ')})`);
  if (!s) s = board.hold && mine.includes(board.hold.stage) ? board.hold.stage : mine.find((x) => !board.entries.some((e) => e.stage === x && e.state === 'done')) || mine[mine.length - 1];
  const round = VERDICTS.includes(s) ? board.round : 1;
  const d = STAGE_DEFS[s];
  const has = new Set(board.stages);
  const lines = [];
  lines.push(`BRIEF ${role} for piece ${board.id}, stage ${s}${board.round === 2 ? ' (fix round)' : ''}`);
  lines.push(`role: ${r.title}`);
  const agent = agentOf(role, roles);
  lines.push(agent ? `agent: ${agent.name} (file ${rel(agent.file)}; spawn it with this brief)` : `agent: none yet for ${role}; spawn a general agent with this brief`);
  lines.push(`format: ${board.formatId}${board.row ? ` (${board.row.title})${board.row.untested ? ', UNTESTED row' : ''}` : ''}${board.machinery ? '; MACHINERY TEST' : ''}`);
  lines.push(`job: ${d.job}`);
  const held = board.hold && board.hold.stage === s ? board.hold : null;
  if (held && held.why) lines.push(`why now: ${held.why}`);
  lines.push('inputs (read these):');
  if (board.record) lines.push(`  piece      ${rel(path.join(board.pieceDir, PIECE_FILE))}`);
  if (board.rowFile) lines.push(`  format row ${rel(board.rowFile)}`);
  const inputs = d.inputs.filter((x) => has.has(x));
  for (const x of inputs) lines.push(`  ${x.padEnd(10)} ${rel(outputPath(x, board.ctx, VERDICTS.includes(x) && s !== FIX ? round : 1))}`);
  if (board.round === 2 && s !== FIX && board.fix && (VERDICTS.includes(s) || board.fix.doc.redo.some((x) => x.stage === s))) {
    lines.push(`  fix        ${rel(board.fix.file)}`);
    for (const x of board.fix.doc.redo.filter((y) => y.stage === s)) lines.push(`    fix note: ${x.note}`);
  }
  if (held && held.verdict) lines.push(`  preflight  ${rel(held.verdict.file)}  (the failed checks)`);
  lines.push(`output (write only this file): ${rel(outputPath(s, board.ctx, round))}`);
  lines.push(`  checked as ${d.kind}; it must be newer than every input`);
  lines.push('house rules:');
  for (const f of rules) lines.push(`  ${rel(f)}`);
  if (!rules.length) lines.push('  (none in the config)');
  lines.push(`skills: ${r.skills.length ? r.skills.join(', ') : 'none'}`);
  lines.push(`never: ${r.never}`);
  if (cli) lines.push(`cutroom commands: ${[...cli.head, '<command>', '<args>', ...cli.tail].join(' ')}`);
  lines.push(`done when: the output validates and is newer than its inputs; then the producer runs next ${board.id}`);
  return `${lines.join('\n')}\n`;
}

/** The status table as lines. rel shortens paths. */
export function statusLines(board, rel = (f) => f) {
  const out = [];
  out.push(`cutroom status: piece ${board.id}, format ${board.formatId}${board.row ? ` (${board.row.title})` : ' (no such row)'}, round ${board.round}`);
  out.push(`label: ${board.machinery ? `MACHINERY TEST (${board.label.join('; ')})` : 'production'}`);
  const seen = new Set(board.entries.map((e) => `${e.stage}@${e.round}`));
  const rows = [...board.entries];
  for (const s of board.stages) if (!seen.has(`${s}@1`) && !(board.round === 2 && VERDICTS.includes(s) && seen.has(`${s}@2`))) rows.push({ stage: s, round: 1, who: STAGE_DEFS[s].who, file: outputPath(s, board.ctx), state: '-', why: '' });
  const order = (e) => (e.round === 2 && VERDICTS.includes(e.stage) ? 100 + board.stages.indexOf(e.stage) : e.stage === FIX ? 99 : board.stages.indexOf(e.stage));
  rows.sort((a, b) => order(a) - order(b) || a.round - b.round);
  for (const e of rows) {
    const name = `${e.stage}${e.round === 2 && VERDICTS.includes(e.stage) ? ' (2)' : ''}`;
    out.push(`  ${name.padEnd(13)} ${e.who.padEnd(10)} ${String(e.state).padEnd(8)} ${rel(e.file)}${e.why && e.state !== 'done' ? `  ${e.why}` : ''}`);
  }
  return out;
}
