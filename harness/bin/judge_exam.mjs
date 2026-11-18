#!/usr/bin/env node
// The look judge's entrance exam (P2-139, system audit S8): node harness/bin/judge.mjs exam (this file holds it).
// usage: node harness/bin/judge.mjs exam [options]   (--help prints this; a wrong flag exits 2)
//   (no option)          build the exam packet harness/reports/judge/_exam/<date>_<n>/: every complaint of the ledger
//                        with a board view (its replay shots on the build before its fix) mixed with good frames (every
//                        owner-approved game frame, then as many real photos), all 1280x720, shuffled and
//                        unlabelled as F001.., cut into parts p1.. (one look-judge run each); the answer key is sealed
//                        in harness/reports/judge/_exam/.sealed/<id>/ and never in the packet
//     [--seed N] [--good N | --good-from <packet>] [--part-size N]   the shuffle seed, the good frames in all
//                        (default: never fewer than the complaints) or the counted good frames of an earlier packet,
//                        frames per part (default 40)
//   --check <answers.json>   checks one part's answers format (the judge runs it; it never grades)
//   --grade <packet | part folder | answers.json>   grades every part's answers against the ledger class and match
//                        words and the 80 percent rule on real photos (old approved game frames are printed, not counted), appends the run to harness/data/judge_exam.json (zones.mjs final reads the last run);
//                        exit 0 passed, 1 failed, 2 refused (bad answers, a changed judge, already graded)
//     [--meaning <file> [--bar-change]]  the by-meaning pass over the automatic misses (not by the judge; once a
//                        packet), and once more with --bar-change when the pass bar (COMPLAINT_BAR) changed since
//   --status             the last exam run and whether it still counts (look-judge.md and the rule digest unchanged)
//   --extend <packet> [--photos N]   adds the next part to a packet not graded yet: unused real Delhi photos (Delhi
//                        reality photos, then the area board photos cached at 1280 px), so the counted good frames
//                        reach the complaints; marks the photos of earlier parts that are not Delhi as not counted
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

export const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 21).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
export const FLAGS = ['seed', 'good', 'good-from', 'part-size', 'check', 'grade', 'meaning', 'bar-change', 'status', 'extend', 'photos'];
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
/** Real photos that are not of Delhi, or carry a map overlay, by repo path (checked by eye; the judge named most of them
 * in part 1 to 4 of the first exam). Never a counted good frame. */
export const NOT_DELHI = {
  'harness/design/reference/reality/plot_fuel_kiosk/01.jpg': 'a petrol station in Chullimanoor, Kerala',
  'harness/design/reference/owner/gb_road/06_streetview_oct2025_hardware_facades.png': 'a Street View capture with its map overlay',
  'harness/design/reference/reality/parked_hatch/03.jpg': 'a car by a Tamil sign, not Delhi',
  'harness/design/reference/reality/parked_scooter/02.jpg': 'a street in Pondicherry',
  'harness/design/reference/reality/plot_bins/01.jpg': 'State Highway 57, West Bengal',
  'harness/design/reference/reality/infra_fob_b4_fobs/00.jpg': 'Kovilpatti station, Tamil Nadu',
  'harness/design/reference/reality/wall_compound/00.jpg': 'Marine Drive, Mumbai',
  'harness/design/reference/reality/wall_compound/01.jpg': 'Marine Drive, Mumbai',
  'harness/design/reference/reality/veg_bush_bougainvillea/02.jpg': 'Sabarmati Ashram, Ahmedabad',
  'harness/design/reference/reality/veg_tree_neem/05.jpg': 'Guntur district, Andhra Pradesh',
  'harness/design/reference/reality/plot_gate/03.jpg': 'no place in its title or picture',
  'harness/design/reference/reality/plot_gate/04.jpg': 'a portrait of a child (the respect rule), not a street frame',
  'harness/design/reference/reality/plot_booth/07.jpg': 'a toll plaza among wooded hills, not Rohini in Delhi',
  'harness/design/reference/reality/plot_guard_hut/plot_booth_07.jpg': 'a toll plaza among wooded hills, not Rohini in Delhi',
};
/** A reality photo counts as Delhi only when its Commons title names a Delhi place. */
export const DELHI_RE = /delhi|chandni|paharganj|pahar ganj|kartavya|কর্তব্য|qutub|purana qila|old fort|feroz shah|lodi|safdar ?jang|kalka|rohini|dabri|ballimaran|jama masjid|connaught|india gate|indira gandhi international/i;
/** Complaints whose fault cannot show in their still frames (checked by eye on the first exam, 2026-11-18): outside the
 * exam with the reason. Not a judge miss. */
export const EXAM_DROP = {
  c_run_cartoon: 'the owner means the run animation; a still of the player standing cannot show how the run moves',
  c_cp_middle: 'about the Middle Circle backs and road width (his view cp_middle_top); its frame shows the Inner Circle colonnade',
  c_kerb_speckle: 'the speckled black and yellow kerb top is not in either frame (kerb_cp_d2 shows a column and footpath, road_cp_radial_d15 no kerb top at range)',
  c_board_repeat: 'no board repeats three times in signs_bazaar_night_d15 or gali_street_night_d15 on that build (read at full size; the P2-084 replay found none either)',
};
/** Complaint frames without the fault in view: left out of that complaint (the frame goes when no complaint is left). */
export const EXAM_DROP_FRAMES = {
  c_cars: { views: ['parked_car_night_d2__2a7fc67', 'parked_auto_d2__2a7fc67'], why: 'no car in these two frames on that build' },
};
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
  const a = parseArgs(argv, { booleans: ['status', 'help', 'bar-change'] });
  const c = checkCliArgs(a, FLAGS, usage());
  if (c.exit !== null) return c;
  const modes = ['check', 'grade', 'status', 'extend'].filter((k) => a[k] !== undefined);
  if (modes.length > 1) return { exit: 2, text: `judge exam: --${modes.join(' and --')} do not go together\n\n${usage()}` };
  const mode = modes[0] || 'build';
  if ((mode === 'check' || mode === 'grade' || mode === 'extend') && (a[mode] === true || !String(a[mode]).trim())) return { exit: 2, text: `judge exam: --${mode} takes a path\n\n${usage()}` };
  const o = { mode, path: ['check', 'grade', 'extend'].includes(mode) ? path.resolve(ROOT, String(a[mode])) : null, seed: null, good: null, partSize: X.EXAM.partSize, photos: null };
  if (a.meaning !== undefined) {
    if (mode !== 'grade' || a.meaning === true) return { exit: 2, text: `judge exam: --meaning <file> goes with --grade\n\n${usage()}` };
    o.meaning = path.resolve(ROOT, String(a.meaning));
  }
  if (a['bar-change'] !== undefined) {
    if (!o.meaning) return { exit: 2, text: `judge exam: --bar-change goes with --grade <packet> --meaning <file>\n\n${usage()}` };
    o.barChange = true;
  }
  if (a.photos !== undefined) {
    const v = Number(a.photos);
    if (mode !== 'extend' || !Number.isInteger(v) || v < 1) return { exit: 2, text: `judge exam: --photos N (a whole number of at least 1) goes with --extend\n\n${usage()}` };
    o.photos = v;
  }
  if (mode !== 'build' && ['seed', 'good', 'good-from', 'part-size'].some((k) => a[k] !== undefined)) return { exit: 2, text: `judge exam: --seed, --good, --good-from and --part-size only go with building a packet\n\n${usage()}` };
  if (a['good-from'] !== undefined) {
    if (a['good-from'] === true || a.good !== undefined) return { exit: 2, text: `judge exam: --good-from takes an earlier packet (and replaces --good)\n\n${usage()}` };
    o.goodFrom = path.resolve(ROOT, String(a['good-from']));
  }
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
      cands.push({ file: r.file, source: 'reality_photo', group: id, place: null, refs: [], title: r.title || '' });
    }
  }
  for (const c of cands) c.hash = sha256(R(c.file));
  return { cands, skipped };
}

/** Owner-approved game frames: { cands, skipped }. Duplicates across sets are dropped later by hash. */
function gameCandidates(names) {
  const cands = [], skipped = [];
  // owner-accepted game frames from GAME_ACCEPTED_FROM on: { "<repo path>": "<date>" } (P2-165 writes them; none yet)
  const accepted = Object.fromEntries(Object.entries(readJ(H('data', 'judge_exam_accepted.json'), {})?.frames || {}).filter(([, d]) => String(d).slice(0, 10) >= X.GAME_ACCEPTED_FROM));
  for (const set of GAME_SETS) {
    const dir = H('look_proof', set);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.png')).sort()) {
      const view = f.replace(/\.png$/, '');
      const file = `harness/look_proof/${set}/${f}`;
      if (GAME_SKIP[view]) { skipped.push({ file, why: GAME_SKIP[view] }); continue; }
      if (!accepted[file]) { skipped.push({ file, why: `approved before ${X.GAME_ACCEPTED_FROM} for one thing each (owner 2026-11-18: ignore old screenshots)` }); continue; }
      const v = GAME_VIEWS[view];
      if (!v) { skipped.push({ file, why: 'a look proof view with no known place' }); continue; }
      const refs = v.areas.flatMap((a) => areaInfo(a, names).refs);
      cands.push({ file, source: `game_${set}`, group: view, place: v.place, refs, hash: sha256(R(file)), accepted: accepted[file] });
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
  const set = X.complaintSet(ledger, shotFinder(), { drop: EXAM_DROP, dropFrames: EXAM_DROP_FRAMES });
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
  const { cands: allPhotos, skipped } = goodCandidates(names);
  const cands = allPhotos.filter((c) => {
    const why = NOT_DELHI[c.file] || (c.source === 'reality_photo' && !DELHI_RE.test(c.title) ? 'no Delhi place in its title' : null);
    if (why) skipped.push({ file: c.file, why });
    return !why;
  });
  const photos = await wideEnough([...cands, ...areaPhotoCandidates(names)], skipped);
  const gm = gameCandidates(names);
  skipped.push(...gm.skipped);
  let photoPool = photos;
  let total = o.good ?? null;
  if (o.goodFrom) {
    const { dir: from } = resolveExam(o.goodFrom);
    const fk = readJ(path.join(sealedOf(from), 'key.json'));
    if (!fk) throw new Error(`${rel(from)} has no sealed key`);
    const want = new Set(fk.frames.filter((f) => f.kind === 'good' && !X.isGameSource(f.source) && X.countsAsGood(f)).map((f) => f.file));
    photoPool = photos.filter((c) => want.has(c.file));
    const lost = [...want].filter((f) => !photoPool.some((c) => c.file === f));
    if (lost.length) throw new Error(`--good-from: ${lost.length} counted photos of ${rel(from)} are no longer good candidates: ${lost.slice(0, 5).join(', ')}`);
    total = want.size;
  }
  const comp = X.composeGood({ game: gm.cands, photos: photoPool, minTotal: set.items.length, total, rand: rng(seed + 1) });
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
  const packet = { kind: 'exam', id: pid, at, scope: X.EXAM_SCOPE, parts: parts.map((p) => ({ id: p.id, frames: p.frames.length })), frames: frames.length, prompts: X.judgePrompts(packetRel, parts.map((p) => p.id)), grade: `node harness/bin/judge.mjs exam --grade ${packetRel}` };
  writeJ(path.join(dir, 'packet.json'), packet);
  const key = {
    _doc: 'Sealed answer key of a look judge exam (P2-139). Never in the packet; judge.mjs exam --grade reads it.',
    id: pid, at, seed, inputs, frames: view.map(({ id, part, kind, file, source, complaints, accepted }) => ({ id, part, kind, file, source, complaints, ...(accepted ? { accepted } : {}) })),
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
export function gradeExam(p, { now = new Date(), meaning = null, barChange = false } = {}) {
  const { dir } = resolveExam(p);
  const packet = readJ(path.join(dir, 'packet.json'));
  const key = readJ(path.join(sealedOf(dir), 'key.json'));
  if (!key) return { refused: 'the sealed key of this packet is gone; build a new packet (judge.mjs exam)' };
  const packetRel = rel(dir);
  const examData = readJ(examFile(), null);
  const earlier = (examData?.runs || []).filter((r) => r.packet === packetRel);
  let mfile = null;
  if (meaning) {
    mfile = readJ(meaning);
    if (!mfile) return { refused: `${rel(meaning)} is missing or not JSON` };
    const byMeaning = earlier.filter((r) => r.meaning);
    if (barChange) {
      if (!byMeaning.length) return { refused: `${packetRel} has no by-meaning grade to regrade for a bar change` };
      if (earlier.some((r) => r.barChange)) return { refused: `${packetRel} was regraded for a bar change already; a rerun takes a new packet` };
      if ((byMeaning.at(-1).bar ?? 1) === X.COMPLAINT_BAR) return { refused: `the bar is still ${X.COMPLAINT_BAR} as in the last grade of ${packetRel}; nothing changed to regrade for` };
    } else {
      if (byMeaning.length) return { refused: `${packetRel} has a by-meaning grade already; a rerun takes a new packet` };
      if (earlier.length > 1) return { refused: `${packetRel} was graded ${earlier.length} times; a by-meaning regrade follows one automatic grade only` };
    }
  } else if (earlier.length) return { refused: `${packetRel} was graded already; a rerun takes a new packet (judge.mjs exam) so the frames are shuffled again (or --meaning <file> for its one by-meaning regrade)` };
  const problems = [];
  const answers = {};
  const keyParts = [...new Set(key.frames.map((f) => f.part))];
  for (const kp of keyParts) if (!packet.parts.some((x) => x.id === kp)) problems.push(`${kp}: in the key but not in packet.json`);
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
  let g = X.grade(key, answers);
  if (mfile) {
    const errs = X.checkMeaning(mfile, { key, answers, missed: g.complaints.missed });
    if (errs.length) return { refused: `meaning file refused (${errs.length}):\n  ${errs.slice(0, 40).join('\n  ')}` };
    g = X.applyMeaning(g, mfile);
  }
  const at = now.toISOString();
  const run = { ...X.runRecord({ g, key, at, packet: packetRel }), ...(mfile ? { meaningFile: rel(meaning), regradeOf: barChange ? earlier.map((r) => r.at) : earlier[0]?.at ?? null } : {}), ...(barChange ? { barChange: { from: earlier.filter((r) => r.meaning).at(-1).bar ?? 1, to: X.COMPLAINT_BAR, rule: 'decisions 2026-11-18 "The judge exam is not all-or-nothing"' } } : {}) };
  writeJ(examFile(), X.appendRun(examData, run, EXAM_DOC));
  writeJ(path.join(sealedOf(dir), mfile ? 'grade_meaning.json' : 'grade.json'), { at, ...g });
  return { g, run };
}

// ---------- extend ----------

/** Area board photos cached at 1280 px (harness/reports/areaphotos/<area>/w1280/<md5 of the title>.jpg), Delhi by
 * construction: the dated current photos the area boards were made from. */
function areaPhotoCandidates(names) {
  const p = readJ(H('design', 'areas', 'current_photos.json'), {}) || {};
  const out = [];
  for (const [area, list] of Object.entries(p)) {
    if (!Array.isArray(list)) continue;
    const info = areaInfo(area, names);
    for (const x of list) {
      if (!x?.title || x.old) continue;
      const file = `harness/reports/areaphotos/${area}/w1280/${crypto.createHash('md5').update('File:' + x.title).digest('hex').slice(0, 16)}.jpg`;
      if (fs.existsSync(R(file))) out.push({ file, source: 'area_photo', group: area, place: info.place || names[area] || area, refs: info.refs, hash: sha256(R(file)) });
    }
  }
  return out;
}

/** Adds the next part of unused real Delhi photos to a packet not graded yet, and marks the earlier photos that are not
 * Delhi as not counted. Returns { part, added, excluded, counted, key, packet }. */
export async function extendExam(p, { photos = null, now = new Date() } = {}) {
  const { dir } = resolveExam(p);
  const packet = readJ(path.join(dir, 'packet.json'));
  const key = readJ(path.join(sealedOf(dir), 'key.json'));
  if (!key) throw new Error('the sealed key of this packet is gone');
  if ((readJ(examFile(), null)?.runs || []).some((r) => r.packet === rel(dir))) throw new Error(`${rel(dir)} was graded already; a graded packet is never extended`);
  const geo = readJ(H('data', 'areas', 'areas.geojson'), { features: [] });
  const names = Object.fromEntries((geo.features || []).map((f) => [f.properties?.id, f.properties?.name]).filter(([k, v]) => k && v));
  // the earlier photos that are not Delhi: not counted (the frame stays, its answer is printed)
  const excluded = [];
  for (const f of key.frames) {
    if (f.kind !== 'good' || X.isGameSource(f.source) || f.excluded) continue;
    if (NOT_DELHI[f.file]) { f.excluded = NOT_DELHI[f.file]; excluded.push({ frame: f.id, file: f.file, why: f.excluded }); }
  }
  const counted = key.frames.filter((f) => f.kind === 'good' && X.countsAsGood(f)).length;
  const want = photos ?? Math.max(0, Math.ceil((key.complaints.length - counted) * 1.2));
  if (!want) throw new Error(`the packet already counts ${counted} good frames for ${key.complaints.length} complaints`);
  const used = new Set(key.frames.map((f) => f.file));
  const usedHash = new Set(key.frames.map((f) => sha256(R(f.file))).filter(Boolean));
  const skipped = [];
  const real = goodCandidates(names).cands.filter((c) => !NOT_DELHI[c.file] && (c.source !== 'reality_photo' || DELHI_RE.test(c.title)));
  const fresh = (await wideEnough([...real, ...areaPhotoCandidates(names)], skipped)).filter((c) => !used.has(c.file) && !usedHash.has(c.hash));
  const seed = key.seed + key.frames.length;
  const pick = X.pickGood(fresh, want, rng(seed));
  if (pick.length < want) throw new Error(`only ${pick.length} unused Delhi photos found, ${want} wanted (cache more area photos at 1280 px under harness/reports/areaphotos/<area>/w1280/)`);
  const bad = checkSources([...pick.map((c) => c.file), ...pick.flatMap((c) => c.refs.map((r) => r.from))]);
  if (bad.length) throw new Error(`extend refused: ${bad.join('; ')}`);
  const partId = `p${packet.parts.length + 1}`;
  const start = Math.max(...key.frames.map((f) => Number(f.id.slice(1))));
  const frames = X.shuffle(pick, rng(seed + 1)).map((c, i) => ({ id: `F${String(start + i + 1).padStart(3, '0')}`, part: partId, kind: 'good', file: c.file, source: c.source, complaints: [], place: c.place || null, refs: c.refs || [] }));
  for (const f of frames) {
    await toFrame(R(f.file), path.join(dir, partId, 'frames', `${f.id}.jpg`));
    for (const r of f.refs) if (!fs.existsSync(path.join(dir, 'refs', r.to))) await toJpeg(R(r.from), path.join(dir, 'refs', r.to));
  }
  const reg = readJ(H('data', 'rules.json'), { rules: [], classes: {} });
  const digest = renderDigest(reg, readJ(H('data', 'brief_digest.json'), { lines: [] }), 'look', 'verifier');
  const classes = X.EXAM_CLASSES.map((id) => ({ id, text: String(reg.classes?.[id] || id).replace(/\s*\[ledger\]\s*$/, '') }));
  const view = frames.map((f) => ({ ...f, refs: f.refs.map((r) => r.to) }));
  const packetRel = rel(dir);
  const part = { id: partId, frames: frames.map((f) => f.id) };
  const pdir = path.join(dir, partId);
  writeJ(path.join(pdir, 'part.json'), { packet: packetRel, part: partId, parts: packet.parts.length + 1, frames: part.frames });
  writeJ(path.join(pdir, 'answers.template.json'), X.answersTemplate(part.frames));
  fs.writeFileSync(path.join(pdir, 'EXAM.md'), X.examText({ part, parts: packet.parts.length + 1, frames: view, digest: digest.text, classes, packetRel, partRel: `${packetRel}/${partId}` }));
  const at = now.toISOString();
  packet.parts.push({ id: partId, frames: part.frames.length });
  packet.frames += frames.length;
  packet.prompts.push(...X.judgePrompts(packetRel, [partId]));
  writeJ(path.join(dir, 'packet.json'), packet);
  key.frames.push(...view.map(({ id, part: pt, kind, file, source, complaints }) => ({ id, part: pt, kind, file, source, complaints })));
  key.sources = [...new Set([...(key.sources || []), ...pick.map((c) => c.file), ...pick.flatMap((c) => c.refs.map((r) => r.from))])].sort();
  const countedNow = key.frames.filter((f) => f.kind === 'good' && X.countsAsGood(f)).length;
  key.extended = [...(key.extended || []), { at, part: partId, added: frames.length, bySource: frames.reduce((m, f) => ({ ...m, [f.source]: (m[f.source] || 0) + 1 }), {}), excluded }];
  key.counts = { ...key.counts, frames: key.frames.length, parts: packet.parts.length, countedGood: countedNow, excludedPhotos: key.frames.filter((f) => f.excluded).length };
  writeJ(path.join(sealedOf(dir), 'key.json'), key);
  return { part: partId, added: frames, excluded, counted: countedNow, key, packet };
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
  if (o.mode === 'extend') {
    const r = await extendExam(o.path, { photos: o.photos });
    const by = r.added.reduce((m, f) => ({ ...m, [f.source]: (m[f.source] || 0) + 1 }), {});
    console.log(`part ${r.part} added to ${rel(resolveExam(o.path).dir)}: ${r.added.length} real Delhi photos (${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}), ${r.added[0].id} to ${r.added.at(-1).id}, all 1280 by 720`);
    for (const e of r.excluded) console.log(`  not counted from now on: ${e.frame} ${e.file} (${e.why})`);
    const c = r.key.counts;
    console.log(`  counted good frames ${r.counted} for ${r.key.complaints.length} complaints (${c.excludedPhotos} photos not counted as not Delhi, ${r.key.frames.filter((f) => f.kind === 'good' && X.isGameSource(f.source)).length} old approved game frames not counted); ${c.frames} frames in ${c.parts} parts`);
    console.log(`run the judge on the new part: EXAM ${rel(resolveExam(o.path).dir)}/${r.part}`);
    return 0;
  }
  if (o.mode === 'check') {
    const errs = checkPart(o.path);
    console.log(errs.length ? `answers not ok (${errs.length}):\n  ${errs.join('\n  ')}` : `answers ok: ${rel(o.path)}`);
    return errs.length ? 1 : 0;
  }
  if (o.mode === 'grade') {
    const r = gradeExam(o.path, { meaning: o.meaning || null, barChange: !!o.barChange });
    if (r.refused) { console.log(`grade refused: ${r.refused}`); return 2; }
    const { g, run } = r;
    const k = g.good.byKind;
    console.log(`exam ${g.passed ? 'PASSED' : 'FAILED'}: caught ${g.complaints.caught} of ${g.complaints.total} complaints; real photos passed ${k.photo.passed} of ${k.photo.total} (${pct(k.photo.rate)}, needs ${pct(X.EXAM.goodRate)}); owner-accepted game frames ${k.game.total ? `${k.game.passed} of ${k.game.total} (${pct(k.game.rate)}, needs ${pct(X.EXAM.goodRate)})` : `none yet (counted from ${X.GAME_ACCEPTED_FROM})`}; written to ${rel(examFile())} (run ${run.at})`);
    if (g.meaning) console.log(`  by meaning: caught ${g.complaints.autoCaught} automatically and ${g.complaints.meaningCaught} more by meaning, ${g.complaints.caught} of ${g.complaints.total} (${pct(g.complaints.rate)}, needs ${pct(g.bar)}); real misses ${g.complaints.missed.length}${g.complaints.missed.length ? ` (${g.complaints.missed.map((m) => `${m.id} ${m.frame}`).join(', ')})` : ''}; regrade of ${[].concat(run.regradeOf).join(' and ')}${run.barChange ? ` for the bar change ${run.barChange.from} to ${run.barChange.to}` : ''}`);
    if (g.meaning) for (const m of g.complaints.missed) console.log(`    listed miss ${m.id} ${m.frame}: ${m.what}; fix: ${m.fix}`);
    if (g.excluded.total) console.log(`  for information, not counted: ${g.excluded.total} photos that are not of Delhi or carry an overlay (the judge flagged ${g.excluded.flagged})`);
    if (g.ignored.total) console.log(`  for information, not counted (owner 2026-11-18): the judge flagged ${g.ignored.flagged} of ${g.ignored.total} game frames approved before ${X.GAME_ACCEPTED_FROM}`);
    for (const m of g.complaints.missed) {
      console.log(`  missed ${m.id} (${m.class}, ${m.why}): "${m.said}"; match /${m.match}/`);
      for (const f of m.frames) console.log(`    ${f.frame} ${f.verdict ?? '-'}: ${f.findings.length ? f.findings.join(' | ') : 'no findings'}`);
    }
    for (const f of g.good.falseFlags) console.log(`  good ${f.kind} frame flagged ${f.frame} (${f.source} ${f.file}): ${f.findings.join(' | ') || f.verdict}`);
    for (const f of g.ignored.frames) console.log(`  (not counted) old approved game frame flagged ${f.frame} (${f.file}): ${f.findings.slice(0, 2).join(' | ') || f.verdict}`);
    if (!g.passed) console.log('next: change .claude/agents/look-judge.md for each miss, then build a new packet (node harness/bin/judge.mjs exam) and run the judge again. Until a run passes, zones.mjs final refuses.');
    return g.passed ? 0 : 1;
  }
  const t0 = Date.now();
  const { dir, key, packet } = await buildExam(o);
  const c = key.counts;
  console.log(`exam packet ${rel(dir)} (${((Date.now() - t0) / 1000).toFixed(1)} s, seed ${key.seed})`);
  const reel = key.outside.filter((x) => x.class === 'reel').length;
  console.log(`  complaints: ${c.complaints} in the exam of ${c.ledger} in the ledger (${reel} reel complaints outside the look judge, ${c.outside - reel} not visible in a still and left out, ${c.missing} missing), on ${c.complaintFrames} frames of the builds before their fixes`);
  for (const x of key.outside.filter((y) => y.class !== 'reel')) console.log(`    left out ${x.id}: ${x.why}`);
  console.log(`  good frames: ${c.good}: ${c.goodPhoto} real Delhi photos and ${c.goodGame} owner-accepted game frames (${Object.entries(c.goodBySource).map(([k, v]) => `${v} ${k}`).join(', ')}; game frames count from ${X.GAME_ACCEPTED_FROM}, the older approvals are left out)`);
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
