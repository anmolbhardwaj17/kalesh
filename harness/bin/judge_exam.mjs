#!/usr/bin/env node
// The look judge's entrance exam (P2-139, system audit S8): node harness/bin/judge.mjs exam (this file holds it).
// usage: node harness/bin/judge.mjs exam [options]   (--help prints this; a wrong flag exits 2)
//   (no option)          build the exam packet harness/reports/judge/_exam/<date>_<n>/: every complaint of the ledger
//                        with a board view (its replay shots on the build before its fix) mixed with good frames (every
//                        owner-approved game frame, then as many real photos), all 1280x720, shuffled and
//                        unlabelled as F001.., cut into parts p1.. (one look-judge run each); the answer key is sealed
//                        in harness/reports/judge/_exam/.sealed/<id>/ and never in the packet
//     [--seed N] [--good N] [--part-size N]   the shuffle seed, the good frames in all (default: game frames at least
//                        half, never fewer than the complaints), frames per part (default 40)
//   --check <answers.json>   checks one part's answers format (the judge runs it; it never grades)
//   --grade <packet | part folder | answers.json>   grades every part's answers against the ledger class and match
//                        words, appends the run to harness/data/judge_exam.json (zones.mjs final reads the last run);
//                        exit 0 passed, 1 failed, 2 refused (bad answers, a changed judge, already graded)
//   --status             the last exam run and whether it still counts (look-judge.md and the rule digest unchanged)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT, H, R, parseArgs, checkCliArgs } from './lib.mjs';
import { checkSources } from './judge.mjs';
import { JUDGE_AGENT_REL, examFile, examStatus, inputHash, lastExam } from './zones.mjs';
import { renderDigest } from './brief_lib.mjs';
import * as X from '../../tools/judge/exam.mjs';
import { rng } from '../../tools/walk/walk.mjs';

export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 15).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
export const FLAGS = ['seed', 'good', 'part-size', 'check', 'grade', 'status'];
export const EXAM_DOC = 'The look judge entrance exam (P2-139). One run per graded packet (node harness/bin/judge.mjs exam --grade); the last run counts for zones.mjs final: it must have passed and its inputs (look-judge.md sha256, the look rule digest hash) must be unchanged. Pass: every ledger complaint with a board view caught on its old-build frame for the owner reason (a blocker or gap finding of the ledger class whose note has a match word) and at least 80 percent of the good frames passed.';
/** Owner photo folders (harness/design/reference/owner/<folder>) that hold street photos of a place, with the place. */
export const OWNER_PLACES = {
  ajmeri_gate: { area: 'gb_road_ajmeri_gate', place: 'Ajmeri Gate' },
  gb_road: { area: 'gb_road_ajmeri_gate', place: 'GB Road' },
  chandni_chowk_main: { area: 'chandni_chowk_main', place: 'Chandni Chowk, the main avenue' },
  ito: { area: 'ito', place: 'ITO and the Vikas Marg crossing' },
  pragati_maidan_tunnel: { area: 'pragati_maidan', place: 'Pragati Maidan tunnel', refsOnly: true },
};
/** Owner files that are not street photos of their place (OWNER_PHOTOS.md): never a good frame. */
export const OWNER_SKIP = [
  { re: /satellite|render|illustration|layout/i, why: 'a plan, render or diagram, not a photo of the street' },
  { re: /^gb_road\/0[145]_/, why: 'OWNER_PHOTOS.md: looks like Mumbai or Kolkata, not GB Road' },
];
/** Areas with no area board: the place name, and the owner folder whose photos stand in as its reference. */
const PLACE_EXTRA = { pragati_maidan: { name: 'Pragati Maidan tunnel', ownerRefs: 'pragati_maidan_tunnel' } };
/** Owner-approved game frames (P2-139 fix): the look proof reference set and the four stylised B sets the owner signed
 * on 2026-11-11 (decisions "Style sign-off"; the signed style is still stylised B). Each view's place: the stand-in
 * scene it shows (harness/look_proof/poses.json notes) and the area board closest to it. */
export const GAME_SETS = ['approved', 'style_stylised_b_afternoon', 'style_stylised_b_dawn', 'style_stylised_b_golden', 'style_stylised_b_night'];
export const GAME_VIEWS = {
  car_closeup: { place: 'Delhi arterial road', areas: [] },
  street_eye: { place: 'Delhi arterial road', areas: [] },
  junction: { place: 'Delhi arterial road junction', areas: [] },
  flyover_ramp: { place: 'Delhi arterial road flyover', areas: [] },
  busiest_40m: { place: 'Delhi arterial road junction', areas: [] },
  landmark_tiers: { place: 'Delhi arterial road with landmarks', areas: [] },
  area_blocks_30m: { place: 'Old Delhi bazaar strip and a Lutyens bungalow road', areas: ['chandni_chowk_galis', 'india_gate_kartavya_path'] },
  on_foot_bazaar: { place: 'Old Delhi bazaar strip', areas: ['chandni_chowk_galis'] },
};
/** Approved game frames left out, with the reason. */
export const GAME_SKIP = { hud_play: 'the play view keeps the HUD stand-in on: no complaint render has a HUD, so it would label the frame good' };
const IMG = /\.(jpe?g|png|webp|avif)$/i;

const EXAM_DIR = () => H('reports', 'judge', '_exam');
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const sha256 = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };
const sealedOf = (dir) => path.join(path.dirname(dir), '.sealed', path.basename(dir));

/** The command line: { exit, text } to stop, or { exit: null, o }. */
export function checkArgs(argv) {
  const a = parseArgs(argv, { booleans: ['status', 'help'] });
  const c = checkCliArgs(a, FLAGS, usage());
  if (c.exit !== null) return c;
  const modes = ['check', 'grade', 'status'].filter((k) => a[k] !== undefined);
  if (modes.length > 1) return { exit: 2, text: `judge exam: --${modes.join(' and --')} do not go together\n\n${usage()}` };
  const mode = modes[0] || 'build';
  if ((mode === 'check' || mode === 'grade') && (a[mode] === true || !String(a[mode]).trim())) return { exit: 2, text: `judge exam: --${mode} takes a path\n\n${usage()}` };
  const o = { mode, path: mode === 'check' || mode === 'grade' ? path.resolve(ROOT, String(a[mode])) : null, seed: null, good: null, partSize: X.EXAM.partSize };
  if (mode !== 'build' && ['seed', 'good', 'part-size'].some((k) => a[k] !== undefined)) return { exit: 2, text: `judge exam: --seed, --good and --part-size only go with building a packet\n\n${usage()}` };
  for (const [k, key, min] of [['seed', 'seed', 1], ['good', 'good', 1], ['part-size', 'partSize', 4]]) {
    if (a[k] === undefined) continue;
    const v = Number(a[k]);
    if (!Number.isInteger(v) || v < min) return { exit: 2, text: `judge exam: --${k} ${a[k]} is not a whole number of at least ${min}\n\n${usage()}` };
    o[key] = v;
  }
  return { exit: null, o };
}

/** The judge's inputs now: look-judge.md and the look rule digest (zones.mjs inputHash renders the same). */
export const examInputs = () => ({ [JUDGE_AGENT_REL]: inputHash(JUDGE_AGENT_REL), [X.DIGEST_INPUT]: inputHash(X.DIGEST_INPUT) });

// ---------- the sources ----------

/** Replay shots of a complaint's views on its build: its replay run first, then every other replay run. */
function shotFinder() {
  const base = H('reports', 'benchmark');
  const runs = fs.existsSync(base) ? fs.readdirSync(base).filter((n) => /^replay/.test(n) && fs.existsSync(path.join(base, n, 'shots'))).sort().reverse() : [];
  const listing = new Map(runs.map((r) => [r, new Set(fs.readdirSync(path.join(base, r, 'shots')))]));
  return (c) => {
    const order = [c.replay?.run, ...runs].filter((r, i, a) => r && a.indexOf(r) === i && listing.has(r));
    for (const r of order) {
      const have = listing.get(r);
      const out = [];
      for (const v of c.views) for (const n of [`${v}__${c.build}.png`, `${v}__${c.build}__b.png`]) if (have.has(n)) out.push(`harness/reports/benchmark/${r}/shots/${n}`);
      if (out.length) return out;
    }
    return [];
  };
}

/** Place and reference photos of an area: { place, refs: [{ from, to }] }. */
function areaInfo(area, names) {
  if (!area) return { place: null, refs: [] };
  const board = `harness/design/areas/${area}_board.jpg`;
  if (fs.existsSync(R(board))) return { place: names[area] || area, refs: [{ from: board, to: `${area}_board.jpg` }] };
  const extra = PLACE_EXTRA[area];
  if (extra?.ownerRefs) {
    const dir = R('harness', 'design', 'reference', 'owner', extra.ownerRefs);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => IMG.test(f)).sort() : [];
    return { place: extra.name, refs: files.map((f, i) => ({ from: `harness/design/reference/owner/${extra.ownerRefs}/${f}`, to: `${area}_${String(i + 1).padStart(2, '0')}.jpg` })) };
  }
  return { place: names[area] || extra?.name || area, refs: [] };
}

/** Real photo candidates: owner street photos of a place and the reality reference photos. Returns { cands, skipped }. */
function goodCandidates(names) {
  const cands = [], skipped = [];
  const odir = R('harness', 'design', 'reference', 'owner');
  for (const [folder, p] of Object.entries(OWNER_PLACES)) {
    if (p.refsOnly) continue;
    const dir = path.join(odir, folder);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => IMG.test(x)).sort()) {
      const key = `${folder}/${f}`;
      const skip = OWNER_SKIP.find((s) => s.re.test(key) || s.re.test(f));
      if (skip) { skipped.push({ file: `harness/design/reference/owner/${key}`, why: skip.why }); continue; }
      const info = areaInfo(p.area, names);
      cands.push({ file: `harness/design/reference/owner/${key}`, source: 'owner_photo', group: folder, place: p.place, refs: info.refs });
    }
  }
  const refs = readJ(H('data', 'reality_refs.json'), { refs: {} }).refs || {};
  for (const [id, list] of Object.entries(refs)) {
    for (const r of list || []) {
      if (!r?.file || !IMG.test(r.file) || !fs.existsSync(R(r.file))) continue;
      cands.push({ file: r.file, source: 'reality_photo', group: id, place: null, refs: [] });
    }
  }
  for (const c of cands) c.hash = sha256(R(c.file));
  return { cands, skipped };
}

/** Owner-approved game frames: { cands, skipped }. Duplicates across sets are dropped later by hash. */
function gameCandidates(names) {
  const cands = [], skipped = [];
  for (const set of GAME_SETS) {
    const dir = H('look_proof', set);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.png')).sort()) {
      const view = f.replace(/\.png$/, '');
      const file = `harness/look_proof/${set}/${f}`;
      if (GAME_SKIP[view]) { skipped.push({ file, why: GAME_SKIP[view] }); continue; }
      const v = GAME_VIEWS[view];
      if (!v) { skipped.push({ file, why: 'a look proof view with no known place' }); continue; }
      const refs = v.areas.flatMap((a) => areaInfo(a, names).refs);
      cands.push({ file, source: `game_${set}`, group: view, place: v.place, refs, hash: sha256(R(file)) });
    }
  }
  return { cands, skipped };
}

/** Drops photos too tall to fill a 16:9 frame without losing most of them (the frames are all one shape). */
async function wideEnough(cands, skipped) {
  const sharp = (await import('sharp')).default;
  const out = [];
  for (const c of cands) {
    let m = null;
    try { m = await sharp(R(c.file)).rotate().metadata(); } catch { /* unreadable */ }
    const w = m ? (m.orientation >= 5 ? m.height : m.width) : 0, h = m ? (m.orientation >= 5 ? m.width : m.height) : 0;
    if (!w || !h) { skipped.push({ file: c.file, why: 'unreadable image' }); continue; }
    if (w / h < X.EXAM.minAspect) { skipped.push({ file: c.file, why: `too tall for a 16:9 frame (${w}x${h})` }); continue; }
    out.push(c);
  }
  return out;
}

/** Every frame the same shape and size as the complaint renders (1280 by 720, cropped to fill), metadata dropped. */
async function toFrame(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const sharp = (await import('sharp')).default;
  const [w, h] = X.EXAM.frame;
  await sharp(src).rotate().resize({ width: w, height: h, fit: 'cover', position: 'centre' }).jpeg({ quality: 82 }).toFile(dst);
}

async function toJpeg(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const sharp = (await import('sharp')).default;
  await sharp(src).rotate().resize({ width: X.EXAM.width, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(dst);
}

// ---------- build ----------

/** Builds the exam packet. Returns { dir, key, packet }. */
export async function buildExam(o = {}, { now = new Date() } = {}) {
  const ledger = readJ(H('data', 'benchmark_complaints.json'));
  if (!ledger?.complaints?.length) throw new Error('harness/data/benchmark_complaints.json has no complaints');
  const bench = readJ(H('data', 'benchmark.json'), { views: [] });
  const geo = readJ(H('data', 'areas', 'areas.geojson'), { features: [] });
  const names = Object.fromEntries((geo.features || []).map((f) => [f.properties?.id, f.properties?.name]).filter(([k, v]) => k && v));
  const viewArea = new Map((bench.views || []).map((v) => [v.id, v.area || null]));
  const set = X.complaintSet(ledger, shotFinder());
  const infoOf = (file) => {
    const view = path.basename(file).split('__')[0];
    const i = areaInfo(viewArea.get(view), names);
    return { place: i.place, refs: i.refs };
  };
  const complaintFrames = new Set(set.items.flatMap((c) => c.frames)).size;
  const date = now.toISOString().slice(0, 10);
  let n = 1;
  while (fs.existsSync(path.join(EXAM_DIR(), `${date}_${n}`)) || fs.existsSync(path.join(EXAM_DIR(), '.sealed', `${date}_${n}`))) n++;
  const pid = `${date}_${n}`;
  const seed = o.seed ?? (parseInt(crypto.createHash('sha256').update(`exam/${pid}`).digest('hex').slice(0, 6), 16) % 9973) + 1;
  const { cands, skipped } = goodCandidates(names);
  const photos = await wideEnough(cands, skipped);
  const gm = gameCandidates(names);
  skipped.push(...gm.skipped);
  const comp = X.composeGood({ game: gm.cands, photos, minTotal: set.items.length, total: o.good ?? null, rand: rng(seed + 1) });
  const good = comp.good;
  if (good.length < set.items.length) throw new Error(`only ${good.length} good frames found, the exam needs at least ${set.items.length} (one per complaint)`);
  const { frames, parts } = X.assemble({ complaints: set.items, good, seed, partSize: o.partSize ?? X.EXAM.partSize, infoOf });

  // every file that feeds the packet must be an allowed source (never a builder shot, score, summary or state)
  const sources = new Set([...frames.map((f) => f.file), ...frames.flatMap((f) => f.refs.map((r) => r.from))]);
  const bad = checkSources([...sources]);
  if (bad.length) throw new Error(`exam refused: ${bad.join('; ')}`);

  const dir = path.join(EXAM_DIR(), pid);
  const sealed = sealedOf(dir);
  const reg = readJ(H('data', 'rules.json'), { rules: [], classes: {} });
  const digest = renderDigest(reg, readJ(H('data', 'brief_digest.json'), { lines: [] }), 'look', 'verifier');
  const classes = X.EXAM_CLASSES.map((id) => ({ id, text: String(reg.classes?.[id] || id).replace(/\s*\[ledger\]\s*$/, '') }));
  const inputs = examInputs();
  const at = now.toISOString();
  const refsWritten = new Set();
  for (const f of frames) {
    await toFrame(R(f.file), path.join(dir, f.part, 'frames', `${f.id}.jpg`));
    for (const r of f.refs) if (!refsWritten.has(r.to)) { refsWritten.add(r.to); await toJpeg(R(r.from), path.join(dir, 'refs', r.to)); }
  }
  const view = frames.map((f) => ({ ...f, refs: f.refs.map((r) => r.to) }));
  const packetRel = rel(dir);
  for (const p of parts) {
    const pdir = path.join(dir, p.id);
    writeJ(path.join(pdir, 'part.json'), { packet: packetRel, part: p.id, parts: parts.length, frames: p.frames });
    writeJ(path.join(pdir, 'answers.template.json'), X.answersTemplate(p.frames));
    fs.writeFileSync(path.join(pdir, 'EXAM.md'), X.examText({ part: p, parts: parts.length, frames: view, digest: digest.text, classes, packetRel, partRel: `${packetRel}/${p.id}` }));
  }
  const packet = { kind: 'exam', id: pid, at, parts: parts.map((p) => ({ id: p.id, frames: p.frames.length })), frames: frames.length, prompts: X.judgePrompts(packetRel, parts.map((p) => p.id)), grade: `node harness/bin/judge.mjs exam --grade ${packetRel}` };
  writeJ(path.join(dir, 'packet.json'), packet);
  const key = {
    _doc: 'Sealed answer key of a look judge exam (P2-139). Never in the packet; judge.mjs exam --grade reads it.',
    id: pid, at, seed, inputs, frames: view.map(({ id, part, kind, file, source, complaints }) => ({ id, part, kind, file, source, complaints })),
    complaints: set.items, outside: set.outside, missing: set.missing, skipped,
    counts: { ledger: ledger.complaints.length, complaints: set.items.length, outside: set.outside.length, missing: set.missing.length, complaintFrames, good: good.length, goodGame: comp.game, goodPhoto: comp.photos, gameShare: comp.gameShare, gameHalf: comp.half, goodBySource: good.reduce((m, g) => ({ ...m, [g.source]: (m[g.source] || 0) + 1 }), {}), frames: frames.length, parts: parts.length },
    sources: [...sources].sort(),
  };
  writeJ(path.join(sealed, 'key.json'), key);
  return { dir, key, packet };
}

// ---------- check and grade ----------

/** Resolves a packet, part folder or answers file to { packet dir, part id or null }. */
export function resolveExam(p) {
  let dir = p;
  if (fs.existsSync(p) && fs.statSync(p).isFile()) dir = path.dirname(p);
  if (fs.existsSync(path.join(dir, 'part.json'))) return { dir: path.dirname(dir), part: path.basename(dir) };
  if (readJ(path.join(dir, 'packet.json'))?.kind === 'exam') return { dir, part: null };
  throw new Error(`${rel(p)} is not an exam packet, part folder or answers file (judge.mjs exam builds one)`);
}

/** Checks one part's answers: [] when sound. */
export function checkPart(file) {
  const { dir, part } = resolveExam(file);
  if (!part) throw new Error('--check takes one part\'s answers.json');
  const pj = readJ(path.join(dir, part, 'part.json'));
  const f = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(dir, part, 'answers.json');
  const ans = readJ(f);
  return ans ? X.checkAnswers(ans, pj.frames) : [`${rel(f)} is missing or not JSON`];
}

/** Grades a packet: { refused } or { g, run }. Writes the run to judge_exam.json and grade.json into the sealed folder. */
export function gradeExam(p, { now = new Date() } = {}) {
  const { dir } = resolveExam(p);
  const packet = readJ(path.join(dir, 'packet.json'));
  const key = readJ(path.join(sealedOf(dir), 'key.json'));
  if (!key) return { refused: 'the sealed key of this packet is gone; build a new packet (judge.mjs exam)' };
  const packetRel = rel(dir);
  const examData = readJ(examFile(), null);
  if ((examData?.runs || []).some((r) => r.packet === packetRel)) return { refused: `${packetRel} was graded already; a rerun takes a new packet (judge.mjs exam) so the frames are shuffled again` };
  const problems = [];
  const answers = {};
  for (const part of packet.parts) {
    const pj = readJ(path.join(dir, part.id, 'part.json'));
    const ans = readJ(path.join(dir, part.id, 'answers.json'));
    if (!ans) { problems.push(`${part.id}: no answers.json`); continue; }
    for (const e of X.checkAnswers(ans, pj.frames)) problems.push(`${part.id}: ${e}`);
    Object.assign(answers, ans.frames);
  }
  if (problems.length) return { refused: `answers refused (${problems.length}):\n  ${problems.slice(0, 40).join('\n  ')}` };
  const now_ = examInputs();
  const changed = Object.entries(key.inputs).filter(([k, v]) => now_[k] !== v).map(([k]) => k);
  if (changed.length) return { refused: `${changed.join(' and ')} changed after the packet was built (${key.at}): the answers may come from another judge. Build a new packet and run the judge again` };
  const g = X.grade(key, answers);
  const at = now.toISOString();
  const run = X.runRecord({ g, key, at, packet: packetRel });
  writeJ(examFile(), X.appendRun(examData, run, EXAM_DOC));
  writeJ(path.join(sealedOf(dir), 'grade.json'), { at, ...g });
  return { g, run };
}

// ---------- main ----------

const pct = (x) => `${Math.round(x * 100)} percent`;

export async function main(argv) {
  const ca = checkArgs(argv);
  if (ca.exit !== null) { console.log(ca.text); return ca.exit; }
  const o = ca.o;
  if (o.mode === 'status') {
    const exam = readJ(examFile(), null);
    const run = lastExam(exam);
    if (!run) { console.log('no exam run yet (harness/data/judge_exam.json); build one: node harness/bin/judge.mjs exam'); return 1; }
    const st = examStatus(exam, inputHash);
    console.log(`last exam ${run.at} ${run.passed ? 'passed' : 'failed'} (${run.packet || 'no packet'})${run.counts ? `: caught ${run.counts.caught} of ${run.counts.complaints} complaints, passed ${run.counts.goodPassed} of ${run.counts.goodFrames} good frames` : ''}`);
    console.log(st.ok ? 'it counts: the judge may make zones final' : `it does not count: ${st.reason}`);
    return st.ok ? 0 : 1;
  }
  if (o.mode === 'check') {
    const errs = checkPart(o.path);
    console.log(errs.length ? `answers not ok (${errs.length}):\n  ${errs.join('\n  ')}` : `answers ok: ${rel(o.path)}`);
    return errs.length ? 1 : 0;
  }
  if (o.mode === 'grade') {
    const r = gradeExam(o.path);
    if (r.refused) { console.log(`grade refused: ${r.refused}`); return 2; }
    const { g, run } = r;
    const k = g.good.byKind;
    console.log(`exam ${g.passed ? 'PASSED' : 'FAILED'}: caught ${g.complaints.caught} of ${g.complaints.total} complaints; passed ${g.good.passed} of ${g.good.total} good frames (${pct(g.good.rate)}); approved game frames ${k.game.passed} of ${k.game.total} (${pct(k.game.rate)}), real photos ${k.photo.passed} of ${k.photo.total} (${pct(k.photo.rate)}); each needs ${pct(X.EXAM.goodRate)}; written to ${rel(examFile())} (run ${run.at})`);
    for (const m of g.complaints.missed) {
      console.log(`  missed ${m.id} (${m.class}, ${m.why}): "${m.said}"; match /${m.match}/`);
      for (const f of m.frames) console.log(`    ${f.frame} ${f.verdict ?? '-'}: ${f.findings.length ? f.findings.join(' | ') : 'no findings'}`);
    }
    for (const f of g.good.falseFlags) console.log(`  good ${f.kind} frame flagged ${f.frame} (${f.source} ${f.file}): ${f.findings.join(' | ') || f.verdict}`);
    if (!g.passed) console.log('next: change .claude/agents/look-judge.md for each miss, then build a new packet (node harness/bin/judge.mjs exam) and run the judge again. Until a run passes, zones.mjs final refuses.');
    return g.passed ? 0 : 1;
  }
  const t0 = Date.now();
  const { dir, key, packet } = await buildExam(o);
  const c = key.counts;
  console.log(`exam packet ${rel(dir)} (${((Date.now() - t0) / 1000).toFixed(1)} s, seed ${key.seed})`);
  console.log(`  complaints: ${c.complaints} in the exam of ${c.ledger} in the ledger (${c.outside} reel complaints outside the look judge, ${c.missing} missing), on ${c.complaintFrames} frames of the builds before their fixes`);
  console.log(`  good frames: ${c.good}: ${c.goodGame} approved game frames and ${c.goodPhoto} real photos (${Object.entries(c.goodBySource).map(([k, v]) => `${v} ${k}`).join(', ')}); game frames ${pct(c.gameShare)} of the good set${c.gameHalf ? '' : `: FEWER THAN HALF, only ${c.goodGame} approved game frames exist`}`);
  console.log(`  total ${c.frames} frames, all 1280 by 720, in ${c.parts} parts (${packet.parts.map((p) => `${p.id} ${p.frames}`).join(', ')}); skipped ${key.skipped.length} source images (sealed key lists why)`);
  for (const m of key.missing) console.log(`  missing: ${m.id}: ${m.why}`);
  console.log(`  answer key sealed in ${rel(sealedOf(dir))}/key.json (never in the packet)`);
  console.log(`run the judge: spawn the look-judge agent (.claude/agents/look-judge.md, Opus) once per part, one after the other, each with the one line prompt:`);
  for (const pr of packet.prompts) console.log(`  ${pr}`);
  console.log(`then grade: ${packet.grade}`);
  return 0;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.log(`judge exam: ${e.message}`); process.exit(1); });
}
