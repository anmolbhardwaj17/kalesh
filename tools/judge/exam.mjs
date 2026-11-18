// The look judge's entrance exam (P2-139, system audit S8; the P2-084 safeguard replay made into a test). Pure logic:
// the calibration set (every complaint of the ledger harness/data/benchmark_complaints.json that has a board view, shot
// on the build before its fix, mixed with frames that passed), the seeded shuffle into unlabelled frames F001.. split in
// parts (one look-judge run each), the check of the judge's answers, the grade against the ledger class and match words,
// and the run record harness/data/judge_exam.json holds (the format zones.mjs examStatus reads). The CLI is
// harness/bin/judge_exam.mjs (node harness/bin/judge.mjs exam); the agent is .claude/agents/look-judge.md "Entrance exam".
import { LEDGER_CLASSES } from '../benchmark/ledger.mjs';
import { SEVERITIES } from '../benchmark/board.mjs';
import { rng } from '../walk/walk.mjs';

/** The pass rule and the packet shape. goodRate: share of good frames the judge must pass; partSize: frames per judge
 * run (about 40 pictures at 1600 px fit one context); maxFindings: per frame (a judge that sprays every class at a frame
 * is not judging it). */
export const EXAM = { goodRate: 0.8, partSize: 40, maxFindings: 8, minNote: 12, width: 1600, frame: [1280, 720], minAspect: 1.25 };
/** Findings that make a flag (polish alone is a pass, VERIFY.md "Severity rule"). */
export const FLAG_SEVERITIES = ['blocker', 'gap'];
/** The classes a finding may name: the ledger classes without reel (the reel review judges cuts, not the look judge). */
export const EXAM_CLASSES = LEDGER_CLASSES.filter((c) => c !== 'reel');
/** The input key for the rule digest the judge works under (zones.mjs inputHash renders it again to compare). */
export const DIGEST_INPUT = 'digest:look:verifier';
export const VERDICTS = ['pass', 'flag'];
/** Good frames of the game itself (owner-approved look proof shots); the rest of the good set is real photos. */
export const isGameSource = (src) => String(src || '').startsWith('game');
/** The two halves of the good set, each graded on its own (a judge that flags every game render must fail). */
export const GOOD_KINDS = { game: 'approved game frames', photo: 'real photos' };
export const goodKind = (src) => (isGameSource(src) ? 'game' : 'photo');

const pad3 = (n) => String(n).padStart(3, '0');

/**
 * The complaint half: every ledger complaint with its frames. `shotsOf(c)` gives the repo paths of the replay shots of
 * the complaint's views on its build (the build before its fix). Returns { items, outside, missing }: items carry
 * { id, date, class, said, match, rule, build, views, frames }; outside are the reel complaints (no board view: the reel
 * review owns them); missing are complaints with a view but no shot (listed, never silently dropped).
 */
export function complaintSet(ledger, shotsOf) {
  const items = [], outside = [], missing = [];
  for (const c of ledger?.complaints || []) {
    if (c.class === 'reel' || !(c.views || []).length) {
      outside.push({ id: c.id, class: c.class, said: c.said, why: 'a reel complaint with no board view: the reel review (director and editor, REELS.md) judges the rendered cut' });
      continue;
    }
    if (!c.build) { missing.push({ id: c.id, said: c.said, why: 'no build before the fix (build) in the ledger' }); continue; }
    if (!c.match) { missing.push({ id: c.id, said: c.said, why: 'no match words in the ledger' }); continue; }
    const frames = [...new Set(shotsOf(c) || [])];
    if (!frames.length) { missing.push({ id: c.id, said: c.said, why: `no replay shot of ${c.views.join(', ')} on ${c.build}` }); continue; }
    items.push({ id: c.id, date: c.date, class: c.class, said: c.said, match: c.match, rule: c.rule || null, build: c.build, views: [...c.views], frames });
  }
  return { items, outside, missing };
}

/** A seeded shuffle (Fisher-Yates); `rand` returns [0, 1). Returns a new array. */
export function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The good half: `n` frames from the candidates ({ file, source, group, place, refs, hash? }), the owner's own sources
 * first (source owner_*), then the rest shuffled with at most `perGroup` a group (one object kind or place) per round
 * until n are picked. Duplicates (same hash or file) are dropped. Returns the picked candidates.
 */
export function pickGood(cands, n, rand, { perGroup = 2 } = {}) {
  const seen = new Set();
  const uniq = [];
  for (const c of cands || []) {
    const k = c.hash || c.file;
    if (!k || seen.has(k)) continue;
    seen.add(k);
    uniq.push(c);
  }
  const owner = shuffle(uniq.filter((c) => String(c.source).startsWith('owner')), rand);
  const rest = shuffle(uniq.filter((c) => !String(c.source).startsWith('owner')), rand);
  const out = owner.slice(0, n);
  const used = new Map();
  for (let round = 1; out.length < n && round <= 1000; round++) {
    let added = 0;
    for (const c of rest) {
      if (out.length >= n) break;
      if (out.includes(c)) continue;
      const g = c.group || c.file;
      if ((used.get(g) || 0) >= perGroup * round) continue;
      used.set(g, (used.get(g) || 0) + 1);
      out.push(c);
      added++;
    }
    if (!added) break;
  }
  return out;
}

/**
 * The good set: every approved game frame (deduplicated) plus real photos, so that game frames are at least half of it:
 * photos = max(game, minTotal - game), or `total - game` when a total is asked for. Returns { good, game, photos,
 * gameShare, half } (half: the game frames are at least half; false means fewer game frames exist than photos needed).
 */
export function composeGood({ game, photos, minTotal, total = null, rand }) {
  const g = pickGood(game, (game || []).length, rand, { perGroup: 1e9 });
  const want = total != null ? Math.max(0, total - g.length) : Math.max(g.length, minTotal - g.length);
  const p = pickGood(photos, want, rand);
  const good = [...g, ...p];
  return { good, game: g.length, photos: p.length, gameShare: good.length ? Math.round((g.length / good.length) * 1000) / 1000 : 0, half: g.length * 2 >= good.length };
}

/**
 * The exam: complaint frames (one per shot file, carrying every complaint it shows) and good frames, shuffled with the
 * seed, numbered F001.. and cut into parts of `partSize`. `infoOf(file)` gives a complaint frame's { place, refs }. Returns { frames, parts }: frames { id, part, kind
 * ('complaint' | 'good'), file, source, complaints, place, refs }; parts { id: 'p1', frames: [ids] }.
 */
export function assemble({ complaints, good, seed, partSize = EXAM.partSize, infoOf = () => ({}) }) {
  const byFile = new Map();
  for (const c of complaints) {
    for (const f of c.frames) {
      if (!byFile.has(f)) { const i = infoOf(f) || {}; byFile.set(f, { kind: 'complaint', file: f, source: 'replay', complaints: [], place: i.place || null, refs: i.refs || [] }); }
      byFile.get(f).complaints.push(c.id);
    }
  }
  const all = [...byFile.values(), ...good.map((g) => ({ kind: 'good', file: g.file, source: g.source, complaints: [], place: g.place || null, refs: g.refs || [] }))];
  const rand = rng(seed);
  const frames = shuffle(all, rand).map((f, i) => ({ id: `F${pad3(i + 1)}`, part: `p${Math.floor(i / partSize) + 1}`, ...f }));
  const parts = [];
  for (const f of frames) {
    let p = parts.find((x) => x.id === f.part);
    if (!p) parts.push((p = { id: f.part, frames: [] }));
    p.frames.push(f.id);
  }
  return { frames, parts };
}

/** The answers template of a part: every frame, verdict null, no findings. */
export const answersTemplate = (frameIds) => ({ frames: Object.fromEntries(frameIds.map((id) => [id, { verdict: null, findings: [] }])) });

/** Problems of an answers file for these frame ids (empty when it is sound). Every frame answered, nothing else. */
export function checkAnswers(ans, frameIds) {
  const out = [];
  if (!ans || typeof ans !== 'object' || !ans.frames || typeof ans.frames !== 'object') return ['answers.json has no frames object (copy answers.template.json)'];
  const ids = new Set(frameIds);
  for (const k of Object.keys(ans.frames)) if (!ids.has(k)) out.push(`${k} is not a frame of this part`);
  for (const id of frameIds) {
    const a = ans.frames[id];
    if (!a) { out.push(`${id}: not answered`); continue; }
    if (!VERDICTS.includes(a.verdict)) { out.push(`${id}: verdict must be pass or flag (got ${JSON.stringify(a.verdict)})`); continue; }
    const fs = Array.isArray(a.findings) ? a.findings : null;
    if (!fs) { out.push(`${id}: findings must be a list`); continue; }
    if (fs.length > EXAM.maxFindings) out.push(`${id}: ${fs.length} findings, at most ${EXAM.maxFindings} (one per fault you can point at)`);
    fs.forEach((f, i) => {
      const at = `${id} finding ${i + 1}`;
      if (!EXAM_CLASSES.includes(f?.class)) out.push(`${at}: class ${f?.class} is not one of ${EXAM_CLASSES.join(', ')}`);
      if (!SEVERITIES.includes(f?.severity)) out.push(`${at}: severity must be ${SEVERITIES.join(', ')}`);
      if (typeof f?.note !== 'string' || f.note.trim().length < EXAM.minNote) out.push(`${at}: note must say what is wrong and where in the frame`);
    });
    const hard = fs.filter((f) => FLAG_SEVERITIES.includes(f?.severity)).length;
    if (a.verdict === 'flag' && !hard) out.push(`${id}: a flag needs a blocker or gap finding`);
    if (a.verdict === 'pass' && hard) out.push(`${id}: a pass has no blocker or gap finding (polish only)`);
  }
  return out;
}

/** The judge's finding that catches complaint `c` on frame answer `a`, or null: a flag, a blocker or gap finding of the
 * complaint's ledger class whose note has one of its match words. */
export function catchOf(c, a) {
  if (!a || a.verdict !== 'flag') return null;
  const re = new RegExp(c.match, 'i');
  return (a.findings || []).find((f) => FLAG_SEVERITIES.includes(f.severity) && f.class === c.class && re.test(f.note || '')) || null;
}

/** Why complaint `c` was missed on its frames' answers: the nearest thing the judge said. */
export function missWhy(c, answers) {
  const re = new RegExp(c.match, 'i');
  const all = answers.filter((a) => a?.verdict === 'flag').flatMap((a) => a.findings || []);
  if (!all.length) return 'not flagged';
  const mine = all.filter((f) => f.class === c.class);
  if (mine.some((f) => re.test(f.note || ''))) return 'right class and words, but only as polish';
  if (mine.some((f) => FLAG_SEVERITIES.includes(f.severity))) return 'right class, none of the match words';
  return 'flagged for another class';
}

/**
 * Grades merged answers ({ F001: { verdict, findings } }) against the sealed key ({ frames, complaints }). Every
 * complaint must be caught on one of its frames for the owner's reason (catchOf) and at least goodRate of the good
 * frames passed, overall and in each half (approved game frames, real photos) on its own. Returns { passed, reason,
 * complaints: { total, caught, missed }, good: { total, passed, rate, byKind: { game, photo }, falseFlags },
 * catches }.
 */
export function grade(key, answers, { goodRate = EXAM.goodRate } = {}) {
  const fileFrame = new Map(key.frames.map((f) => [f.file, f]));
  const catches = [], missed = [];
  for (const c of key.complaints) {
    let hit = null;
    for (const file of c.frames) {
      const fr = fileFrame.get(file);
      const f = fr ? catchOf(c, answers[fr.id]) : null;
      if (f) { hit = { id: c.id, frame: fr.id, class: f.class, note: f.note }; break; }
    }
    if (hit) { catches.push(hit); continue; }
    const got = c.frames.map((file) => fileFrame.get(file)).filter(Boolean).map((fr) => {
      const a = answers[fr.id];
      return { frame: fr.id, file: fr.file, verdict: a?.verdict ?? null, findings: (a?.findings || []).map((f) => `${f.class} ${f.severity}: ${f.note}`) };
    });
    missed.push({ id: c.id, class: c.class, said: c.said, match: c.match, why: missWhy(c, c.frames.map((file) => answers[fileFrame.get(file)?.id])), frames: got });
  }
  const goods = key.frames.filter((f) => f.kind === 'good');
  const flagsOf = (list) => list.filter((f) => answers[f.id]?.verdict !== 'pass').map((f) => ({ frame: f.id, file: f.file, source: f.source, kind: goodKind(f.source), verdict: answers[f.id]?.verdict ?? null, findings: (answers[f.id]?.findings || []).map((x) => `${x.class} ${x.severity}: ${x.note}`) }));
  const falseFlags = flagsOf(goods);
  const tally = (list) => { const fl = list.length - flagsOf(list).length; return { total: list.length, passed: fl, rate: list.length ? Math.round((fl / list.length) * 1000) / 1000 : 0 }; };
  const all = tally(goods);
  const byKind = Object.fromEntries(Object.keys(GOOD_KINDS).map((k) => [k, tally(goods.filter((f) => goodKind(f.source) === k))]));
  const reasons = [];
  if (!key.complaints.length) reasons.push('the exam has no complaint');
  if (missed.length) reasons.push(`${missed.length} of ${key.complaints.length} complaints missed (${missed.map((m) => m.id).join(', ')})`);
  if (!goods.length) reasons.push('the exam has no good frame');
  else {
    if (all.rate < goodRate) reasons.push(`passed ${all.passed} of ${all.total} good frames (${Math.round(all.rate * 100)} percent, needs ${Math.round(goodRate * 100)})`);
    for (const [k, t] of Object.entries(byKind)) if (t.total && t.rate < goodRate) reasons.push(`passed ${t.passed} of ${t.total} ${GOOD_KINDS[k]} (${Math.round(t.rate * 100)} percent, needs ${Math.round(goodRate * 100)})`);
  }
  return {
    passed: !reasons.length, reason: reasons.join('; ') || null,
    complaints: { total: key.complaints.length, caught: catches.length, missed },
    good: { ...all, byKind, falseFlags },
    catches,
  };
}

/** The run harness/data/judge_exam.json keeps (zones.mjs examStatus reads at, passed, reason and inputs). */
export function runRecord({ g, key, at, packet }) {
  return {
    at, passed: g.passed, reason: g.reason, packet, seed: key.seed, built: key.at, inputs: key.inputs,
    counts: { complaints: g.complaints.total, caught: g.complaints.caught, outside: (key.outside || []).length, missing: (key.missing || []).length, frames: key.frames.length, goodFrames: g.good.total, goodPassed: g.good.passed, goodRate: g.good.rate, goodGame: g.good.byKind.game, goodPhoto: g.good.byKind.photo },
    missed: g.complaints.missed.map((m) => ({ id: m.id, class: m.class, why: m.why, said: m.said })),
    falseFlags: g.good.falseFlags.map((f) => ({ frame: f.frame, file: f.file, kind: f.kind, findings: f.findings.slice(0, 3) })),
  };
}

/** Appends a run to the exam file (the last run counts). */
export function appendRun(examData, run, doc) {
  const runs = Array.isArray(examData?.runs) ? examData.runs : examData && examData.at ? [examData] : [];
  return { _doc: doc, runs: [...runs, run] };
}

/** EXAM.md of one part: what to do, the classes, the digest, and the frame table (place and reference photos only). */
export function examText({ part, parts, frames, digest, classes, packetRel, partRel }) {
  const L = [];
  L.push(`# Entrance exam, part ${part.id.slice(1)} of ${parts}`, '');
  L.push(`Packet ${packetRel}. Your folder is ${partRel}: frames/ holds ${part.frames.length} frames, answers.template.json lists them.`, '');
  L.push('Each frame is a still. Some show a look the owner rejected, the rest passed. They are shuffled and unlabelled; the mix is not even and follows no order. Judge each frame alone, as you would a view of a zone that asks to become final.', '');
  L.push('## Steps', '');
  L.push('1. Read every frame at its size (1280 by 720). Where a frame names a place, its reference photos are listed: read them before you judge what the place should look like.');
  L.push('2. Per frame: `verdict` pass or flag, and `findings`: one per fault you can point at in the frame (at most 8). A finding is `{ "class": "<ledger class>", "severity": "blocker" | "gap" | "polish", "note": "<the thing, what is wrong with it, where in the frame>" }`. Name the thing in plain words (the ceiling lights, the median, the shop boards), not only the class.');
  L.push('3. flag: at least one blocker or gap. pass: no blocker or gap (polish findings may stay). A close range flaw the player can reach is a blocker.');
  L.push(`4. Write ${partRel}/answers.json from answers.template.json and run \`node harness/bin/judge.mjs exam --check ${partRel}/answers.json\` until it says ok. It checks the format only; it never grades.`, '');
  L.push('## Never read', '');
  L.push(`Only this part folder, ${packetRel}/refs/ and the design rules below. Never: other part folders, any \`.sealed\` folder, harness/data/ (the complaint ledger and the exam results live there), harness/state/, harness/reports/ outside this packet, git log or diff, the dashboard. Never run the game or any writing command except the --check above.`, '');
  L.push('Design rules you may read: harness/design/BENCHMARK.md, OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md, FIDELITY_BAR.md, STYLE_BIBLE.md, VERIFY.md "Severity rule".', '');
  L.push('## Ledger classes (one per finding)', '');
  for (const c of classes) L.push(`- \`${c.id}\`: ${c.text}`);
  L.push('');
  L.push(digest.replace(/^## Rule digest: look task, verifier/m, '## Rule digest (look work)'), '');
  L.push('## Frames', '', '| frame | place | reference photos |', '|---|---|---|');
  for (const id of part.frames) {
    const f = frames.find((x) => x.id === id);
    L.push(`| frames/${id}.jpg | ${f.place || '-'} | ${(f.refs || []).map((r) => `refs/${r}`).join(', ') || '-'} |`);
  }
  L.push('');
  return L.join('\n');
}

/** The prompt lines the orchestrator gives the look-judge, one run per part. */
export const judgePrompts = (packetRel, partIds) => partIds.map((p) => `EXAM ${packetRel}/${p}`);
