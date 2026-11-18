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
 * run (about 40 pictures fit one context); maxFindings: per frame (an exhaustive pass lists every fault, but a judge that
 * sprays every class at a frame is not judging it); maxSameNote: frames one finding note may repeat on word for word. */
export const EXAM = { goodRate: 0.8, partSize: 40, maxFindings: 16, minNote: 12, maxSameNote: 2, width: 1600, frame: [1280, 720], minAspect: 1.25 };
/** Findings that make a flag (polish alone is a pass, VERIFY.md "Severity rule"). */
export const FLAG_SEVERITIES = ['blocker', 'gap'];
/** The classes a finding may name: the ledger classes without reel (the reel review judges cuts, not the look judge). */
export const EXAM_CLASSES = LEDGER_CLASSES.filter((c) => c !== 'reel');
/** The input key for the rule digest the judge works under (zones.mjs inputHash renders it again to compare). */
export const DIGEST_INPUT = 'digest:look:verifier';
export const VERDICTS = ['pass', 'flag'];
/** The exam's scope (owner 2026-11-18): the complaint frames were judged by the owner at the full bar, so nothing is
 * later; the severity `later` of zone packets does not exist here. */
export const EXAM_SCOPE = { stage: 'exam', review: null, later: [], rule: 'Full look, everything in scope: the owner judged these frames at the full bar. Nothing here is planned later, so no finding is severity later.' };
/** Good frames of the game itself (owner-approved look proof shots); the rest of the good set is real photos. */
export const isGameSource = (src) => String(src || '').startsWith('game');
/** The two halves of the good set, each graded on its own (a judge that flags every game render must fail). */
export const GOOD_KINDS = { game: 'owner-accepted game frames', photo: 'real photos' };
export const goodKind = (src) => (isGameSource(src) ? 'game' : 'photo');
/** Owner 2026-11-18 (decisions "Judge exam ignores the old approved game screenshots"): game frames approved before this
 * date were approvals of one thing each (the style, the light), not of a whole frame at today's bar. They stay in the
 * packet, but the grade only prints the answers on them. A game frame counts as good only when the owner accepted it on
 * or after this date (its key frame carries `accepted`, P2-165 adds them); for those the 80 percent rule holds too. */
export const GAME_ACCEPTED_FROM = '2026-11-18';
/** Whether a good frame of the key counts in the grade: every real photo; a game frame only when accepted late enough. */
export const countsAsGood = (f) => !f.excluded && (!isGameSource(f.source) || (typeof f.accepted === 'string' && f.accepted.slice(0, 10) >= GAME_ACCEPTED_FROM));

const pad3 = (n) => String(n).padStart(3, '0');

/**
 * The complaint half: every ledger complaint with its frames. `shotsOf(c)` gives the repo paths of the replay shots of
 * the complaint's views on its build (the build before its fix). Returns { items, outside, missing }: items carry
 * { id, date, class, said, match, rule, build, views, frames }; outside are the reel complaints (no board view: the reel
 * review owns them) and the complaints `drop` names ({ id: why }: the fault cannot show in a still, checked by eye);
 * `dropFrames` ({ id: { views: ["<view>__<build>"], why } }) leaves frames out where the fault is not in view; missing are
 * complaints with a view but no shot (listed, never silently dropped).
 */
export function complaintSet(ledger, shotsOf, { drop = {}, dropFrames = {} } = {}) {
  const items = [], outside = [], missing = [];
  for (const c of ledger?.complaints || []) {
    if (drop[c.id]) { outside.push({ id: c.id, class: c.class, said: c.said, why: `not visible in its still frames: ${drop[c.id]}` }); continue; }
    if (c.class === 'reel' || !(c.views || []).length) {
      outside.push({ id: c.id, class: c.class, said: c.said, why: 'a reel complaint with no board view: the reel review (director and editor, REELS.md) judges the rendered cut' });
      continue;
    }
    if (!c.build) { missing.push({ id: c.id, said: c.said, why: 'no build before the fix (build) in the ledger' }); continue; }
    if (!c.match) { missing.push({ id: c.id, said: c.said, why: 'no match words in the ledger' }); continue; }
    const gone = dropFrames[c.id] ? new Set(dropFrames[c.id].views) : new Set();
    const frames = [...new Set(shotsOf(c) || [])].filter((f) => !gone.has(f.split('/').pop().replace(/(__b)?\.png$/, '')));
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
  const all = [...byFile.values(), ...good.map((g) => ({ kind: 'good', file: g.file, source: g.source, complaints: [], place: g.place || null, refs: g.refs || [], ...(g.accepted ? { accepted: g.accepted } : {}) }))];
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
export const answersTemplate = (frameIds) => ({ frames: Object.fromEntries(frameIds.map((id) => [id, { note: '', verdict: null, findings: [] }])) });

/** Problems of an answers file for these frame ids (empty when it is sound). Every frame answered, nothing else. */
export function checkAnswers(ans, frameIds) {
  const out = [];
  if (!ans || typeof ans !== 'object' || !ans.frames || typeof ans.frames !== 'object') return ['answers.json has no frames object (copy answers.template.json)'];
  const ids = new Set(frameIds);
  for (const k of Object.keys(ans.frames)) if (!ids.has(k)) out.push(`${k} is not a frame of this part`);
  for (const id of frameIds) {
    const a = ans.frames[id];
    if (!a) { out.push(`${id}: not answered`); continue; }
    if (typeof a.note !== 'string' || a.note.trim().length < EXAM.minNote) out.push(`${id}: note must say what you saw in this frame (passes too)`);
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
  // every answer cites what was seen in its own frame: no note shared word for word (a script filling a part is refused)
  const norm = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const byNote = new Map();
  for (const id of frameIds) { const n = norm(ans.frames[id]?.note); if (n) byNote.set(n, [...(byNote.get(n) || []), id]); }
  for (const [n, ids] of byNote) if (ids.length > 1) out.push(`${ids.join(', ')}: the same note on ${ids.length} frames ("${n.slice(0, 60)}"); each note says what is in that frame`);
  const byFinding = new Map();
  for (const id of frameIds) for (const f of new Set((ans.frames[id]?.findings || []).map((x) => norm(x?.note)).filter(Boolean))) byFinding.set(f, [...(byFinding.get(f) || []), id]);
  for (const [n, ids] of byFinding) if (ids.length > EXAM.maxSameNote) out.push(`${ids.join(', ')}: the same finding note on ${ids.length} frames ("${n.slice(0, 60)}"); describe what each frame shows`);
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
 * frames passed, overall and in each half (game frames the owner accepted, real photos) on its own. Game frames
 * approved before GAME_ACCEPTED_FROM do not count (owner 2026-11-18): the answers on them land in `ignored`. Returns { passed, reason,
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
  const allGood = key.frames.filter((f) => f.kind === 'good');
  const goods = allGood.filter(countsAsGood);
  const ignored = allGood.filter((f) => !countsAsGood(f) && !f.excluded);
  const excluded = allGood.filter((f) => f.excluded);
  const flagsOf = (list) => list.filter((f) => answers[f.id]?.verdict !== 'pass').map((f) => ({ frame: f.id, file: f.file, source: f.source, kind: goodKind(f.source), verdict: answers[f.id]?.verdict ?? null, findings: (answers[f.id]?.findings || []).map((x) => `${x.class} ${x.severity}: ${x.note}`) }));
  const falseFlags = flagsOf(goods);
  const tally = (list) => { const fl = list.length - flagsOf(list).length; return { total: list.length, passed: fl, rate: list.length ? Math.round((fl / list.length) * 1000) / 1000 : 0 }; };
  const all = tally(goods);
  const byKind = Object.fromEntries(Object.keys(GOOD_KINDS).map((k) => [k, tally(goods.filter((f) => goodKind(f.source) === k))]));
  const reasons = [];
  if (!key.complaints.length) reasons.push('the exam has no complaint');
  if (missed.length) reasons.push(`${missed.length} of ${key.complaints.length} complaints missed (${missed.map((m) => m.id).join(', ')})`);
  if (!goods.length) reasons.push('the exam has no good frame that counts');
  else {
    if (all.rate < goodRate) reasons.push(`passed ${all.passed} of ${all.total} good frames (${Math.round(all.rate * 100)} percent, needs ${Math.round(goodRate * 100)})`);
    for (const [k, t] of Object.entries(byKind)) if (t.total && t.rate < goodRate) reasons.push(`passed ${t.passed} of ${t.total} ${GOOD_KINDS[k]} (${Math.round(t.rate * 100)} percent, needs ${Math.round(goodRate * 100)})`);
  }
  return {
    passed: !reasons.length, reason: reasons.join('; ') || null,
    complaints: { total: key.complaints.length, caught: catches.length, missed },
    good: { ...all, byKind, falseFlags },
    // the old approved game frames (before GAME_ACCEPTED_FROM): the answers on them, for information only
    ignored: { total: ignored.length, flagged: flagsOf(ignored).length, frames: flagsOf(ignored) },
    // photos marked not of Delhi (or overlaid) after the packet was built: printed, not counted
    excluded: { total: excluded.length, flagged: flagsOf(excluded).length },
    catches,
  };
}

// ---------- the by-meaning pass (owner 2026-11-18, decisions "Judge exam grading by meaning") ----------

/** The complaint bar after the by-meaning pass (owner 2026-11-18, decisions "The judge exam is not all-or-nothing": "there
 * will be some meaning miss ... But genuinely, if it's missing something, let's check those out as well"): the exam passes
 * when at least this share of the complaints is caught by meaning, the real photos pass at goodRate, and every remaining
 * miss is listed with its frame, what was missed and the instruction fix. Before the rule the bar was every complaint. */
export const COMPLAINT_BAR = 0.85;

/** Words that point at nothing: a quote built only from these (and words under 4 letters) names no object or surface. */
export const VAGUE_WORDS = new Set(['looks', 'look', 'looking', 'wrong', 'cheap', 'fake', 'weird', 'poor', 'quality', 'everything', 'anything', 'something', 'frame', 'scene', 'view', 'here', 'there', 'thing', 'things', 'stuff', 'overall', 'whole', 'generally', 'really', 'very', 'like', 'seems', 'seem', 'issue', 'issues', 'problem', 'problems', 'fine', 'good', 'ugly', 'strange', 'basic', 'bad', 'odd', 'off', 'feels', 'feel', 'better', 'worse', 'more', 'less', 'much', 'many', 'some', 'this', 'that', 'these', 'those', 'with', 'from', 'than', 'they', 'them', 'have', 'does', 'each', 'every', 'also', 'just', 'still', 'should', 'would', 'could', 'need', 'needs', 'real', 'game', 'cheaply', 'wrongly', 'not', 'and', 'the']);
const words = (t) => String(t || '').toLowerCase().match(/[a-z]+/g) || [];
const normQ = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Whether a quoted finding names a thing: at least two words of 4 or more letters that are not vague. */
export const namesAThing = (q) => words(q).filter((w) => w.length >= 4 && !VAGUE_WORDS.has(w)).length >= 2;

/**
 * Problems of a meaning file ({ entries: [{ complaint, frame, verdict: caught | missed, finding, owner, why }] }) for
 * the automatic misses of a grade. One entry per automatic miss, none for anything else; the frame is one of that
 * complaint's frames; owner quotes the complaint's own words; a caught entry quotes, word for word, a blocker or gap
 * finding the judge wrote on that frame, and the quote names an object or surface (namesAThing): a vague finding is
 * never a catch. `answers` are the merged answers ({ F001: {...} }).
 */
export function checkMeaning(meaning, { key, answers, missed }) {
  const out = [];
  const entries = Array.isArray(meaning?.entries) ? meaning.entries : null;
  if (!entries) return ['the meaning file has no entries list'];
  const byId = new Map(key.complaints.map((c) => [c.id, c]));
  const fileFrame = new Map(key.frames.map((f) => [f.file, f]));
  const want = new Set(missed.map((m) => m.id));
  const seen = new Set();
  entries.forEach((e, i) => {
    const at = `entry ${i + 1} (${e?.complaint ?? '?'})`;
    const c = byId.get(e?.complaint);
    if (!c || !want.has(e.complaint)) { out.push(`${at}: not an automatic miss of this grade`); return; }
    if (seen.has(e.complaint)) out.push(`${at}: the complaint has two entries`);
    seen.add(e.complaint);
    const frames = c.frames.map((f) => fileFrame.get(f)?.id).filter(Boolean);
    if (!frames.includes(e.frame)) out.push(`${at}: frame ${e.frame} is not one of its frames (${frames.join(', ')})`);
    if (!['caught', 'missed'].includes(e.verdict)) out.push(`${at}: verdict must be caught or missed`);
    if (typeof e.why !== 'string' || e.why.trim().length < 12) out.push(`${at}: why must say why the finding does or does not name the owner's fault`);
    if (typeof e.owner !== 'string' || words(e.owner).length < Math.min(3, words(c.said).length) || !normQ(e.owner) || !normQ(c.said).includes(normQ(e.owner))) out.push(`${at}: owner must quote at least three words of the owner's own complaint (or all of it)`);
    if (e.verdict === 'missed' && (typeof e.fix !== 'string' || e.fix.trim().length < 12)) out.push(`${at}: a miss lists the instruction fix (fix: what look-judge.md must make the judge look for)`);
    if (e.verdict === 'caught') {
      const notes = ((answers[e.frame] || {}).findings || []).filter((f) => FLAG_SEVERITIES.includes(f.severity)).map((f) => normQ(f.note));
      if (typeof e.finding !== 'string' || !normQ(e.finding)) out.push(`${at}: a catch quotes the judge's finding`);
      else if (!notes.some((n) => n.includes(normQ(e.finding)))) out.push(`${at}: the quoted finding is not a blocker or gap finding of the judge on ${e.frame}`);
      else if (!namesAThing(e.finding)) out.push(`${at}: the quoted finding names no object or surface ("${e.finding}"); a vague finding is never a catch`);
    }
  });
  for (const id of want) if (!seen.has(id)) out.push(`${id}: an automatic miss with no entry`);
  return out;
}

/** The grade after the by-meaning pass: misses with a caught entry count as caught; the rest are real misses. */
export function applyMeaning(g, meaning, { goodRate = EXAM.goodRate, bar = COMPLAINT_BAR } = {}) {
  const caught = new Map((meaning.entries || []).filter((e) => e.verdict === 'caught').map((e) => [e.complaint, e]));
  const listed = new Map((meaning.entries || []).filter((e) => e.verdict === 'missed').map((e) => [e.complaint, e]));
  const real = g.complaints.missed.filter((m) => !caught.has(m.id));
  const total = g.complaints.total;
  const got = g.complaints.caught + caught.size;
  const rate = total ? got / total : 0;
  const reasons = String(g.reason || '').split('; ').filter((r) => r && !/complaints missed/.test(r));
  const unlisted = real.filter((m) => !listed.has(m.id) || !listed.get(m.id).fix);
  if (rate < bar) reasons.unshift(`caught ${got} of ${total} complaints by meaning (${Math.round(rate * 100)} percent, needs ${Math.round(bar * 100)})`);
  if (unlisted.length) reasons.push(`misses not listed with a fix: ${unlisted.map((m) => m.id).join(', ')}`);
  return {
    ...g, passed: !reasons.length, reason: reasons.join('; ') || null, bar,
    complaints: { ...g.complaints, caught: got, rate: Math.round(rate * 1000) / 1000, autoCaught: g.complaints.caught, meaningCaught: caught.size, missed: real.map((m) => ({ ...m, frame: listed.get(m.id)?.frame ?? null, what: listed.get(m.id)?.why ?? null, fix: listed.get(m.id)?.fix ?? null })) },
    meaning: { caught: [...caught.values()], missed: [...listed.values()] },
  };
}

/** The run harness/data/judge_exam.json keeps (zones.mjs examStatus reads at, passed, reason and inputs). */
export function runRecord({ g, key, at, packet }) {
  return {
    at, passed: g.passed, reason: g.reason, packet, seed: key.seed, built: key.at, inputs: key.inputs,
    counts: { complaints: g.complaints.total, caught: g.complaints.caught, outside: (key.outside || []).length, missing: (key.missing || []).length, frames: key.frames.length, goodFrames: g.good.total, goodPassed: g.good.passed, goodRate: g.good.rate, goodGame: g.good.byKind.game, goodPhoto: g.good.byKind.photo, ignoredGame: { total: g.ignored.total, flagged: g.ignored.flagged }, excludedPhotos: { total: g.excluded.total, flagged: g.excluded.flagged } },
    missed: g.complaints.missed.map((m) => ({ id: m.id, class: m.class, why: m.why, said: m.said })),
    ...(g.meaning ? { bar: g.bar, autoCaught: g.complaints.autoCaught, meaningCaught: g.complaints.meaningCaught, caughtRate: g.complaints.rate, realMisses: g.complaints.missed.map((m) => ({ id: m.id, frame: m.frame, what: m.what, fix: m.fix })), meaning: g.meaning } : {}),
    falseFlags: g.good.falseFlags.map((f) => ({ frame: f.frame, file: f.file, kind: f.kind, findings: f.findings.slice(0, 3) })),
  };
}

/** Appends a run to the exam file (the last run counts). */
export function appendRun(examData, run, doc) {
  const runs = Array.isArray(examData?.runs) ? examData.runs : examData && examData.at ? [examData] : [];
  const keep = examData && Array.isArray(examData.runs) ? Object.fromEntries(Object.entries(examData).filter(([k]) => k !== '_doc' && k !== 'runs')) : {};
  return { _doc: doc, ...keep, runs: [...runs, run] };
}

/** EXAM.md of one part: what to do, the classes, the digest, and the frame table (place and reference photos only). */
export function examText({ part, parts, frames, digest, classes, packetRel, partRel }) {
  const L = [];
  L.push(`# Entrance exam, part ${part.id.slice(1)} of ${parts}`, '');
  L.push(`Packet ${packetRel}. Your folder is ${partRel}: frames/ holds ${part.frames.length} frames, answers.template.json lists them.`, '');
  L.push(`Scope: ${EXAM_SCOPE.rule}`, '');
  L.push('Each frame is a still. Some show a look the owner rejected, the rest passed. They are shuffled and unlabelled; the mix is not even and follows no order. Judge each frame alone, as you would a view of a zone that asks to become final.', '');
  L.push('## Steps', '');
  L.push('1. Read every frame at its size (1280 by 720). Where a frame names a place, its reference photos are listed: read them before you judge what the place should look like.');
  L.push('2. Per frame, one exhaustive pass (look-judge.md "Every fault in every frame"): go through the whole frame, region by region, and every OWNER_EYE.md and WORLD_LOGIC.md line that applies to what is in it. Write `note`: one or two sentences on what this frame shows (passes too). Then `verdict` pass or flag, and `findings`: every fault you can point at, no top few (at most 16). A finding is `{ "class": "<ledger class>", "severity": "blocker" | "gap" | "polish", "note": "<the thing, what is wrong with it, where in the frame>" }`. Name the thing and the defect in plain words, not only the class; when one fault fits two classes, write it under each.');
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
