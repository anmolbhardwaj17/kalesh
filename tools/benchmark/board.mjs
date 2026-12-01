// Benchmark board (P2-084, harness/design/BENCHMARK.md): the view-level layer over the object-level reality match
// (tools/reality/). One scorecard for both: the reality lines (tools/reality/scores.mjs) plus `consistency` (fidelity
// consistency within a view, decision 2026-11-15). Pure: views and poses, the scorecard and its pass rule, findings,
// ranked gaps, the views a set of changed files touches, the safeguard replay match and the task drafts.
import { LINES as REALITY_LINES } from '../reality/scores.mjs';

/** The single scorecard: the reality match lines (same keys, so a prop score and a view score read alike) plus
 * `consistency`. */
export const LINES = [...REALITY_LINES, 'consistency'];
export const LINE_TEXT = {
  shape: 'Shape and proportion', size: 'Scale', material: 'Material and colour', wear: 'Wear and age',
  detail: 'Detail at this distance', mounting: 'Placement and support', light: 'Light', game: 'Game feel (WD2 / GTA V bar)',
  consistency: 'Fidelity consistency in the view',
};
export const PASS_AVG = 8;
export const PASS_MIN = 6;
/** Distance tiers: 2, 15 and 60 m for every asset class; c1 (touching, 1 to 3 m) and c10 (10 m) for the close-detail
 * tier of landmarks and hero buildings. */
export const TIERS = ['d2', 'd15', 'd60', 'c1', 'c10'];
export const HOURS = { day: 15, afternoon: 15, golden: 17.75, dusk: 18.6, night: 22 };
export const SEVERITIES = ['blocker', 'gap', 'polish'];
/** Camera sides round a lead or a vehicle: front, back, side (its right), side_l, three (front right), three_l, back3
 * (back right), back3_l. */
export const RIDE_DIRS = ['front', 'back', 'side', 'side_l', 'three', 'three_l', 'back3', 'back3_l'];

const r2 = (v) => Math.round(v * 100) / 100;

/** The hour a view is shot at (a name of HOURS or a number). */
export function hourOf(v) {
  const t = v.time ?? 'day';
  if (typeof t === 'number') return t;
  if (!(t in HOURS)) throw new Error(`${v.id}: time ${t} is not one of ${Object.keys(HOURS).join(', ')} or an hour`);
  return HOURS[t];
}

/**
 * A camera job for one view: {id, hour, pos, target, fov, ground, player, pair, lead}. Pose forms:
 *  - pose.facade [x, y, z, nx, nz, out, back, look, eye 1.7, target height over y (2.4 + (eye - 1.7) / 2)]: a facade bay
 *    the bake placed (the city_kit_shots form): the camera `out` m off the wall and `back` m along it, looking `look`
 *    m along the wall;
 *  - pose.eye [x, z] + pose.target [x, z, dh]: the eye `h` (1.65) over the drawn ground, the target `dh` over the
 *    eye (negative looks down), resolved in game (ground: true);
 *  - pose.pos [x, y, z] + pose.target [x, y, z]: absolute;
 *  - pose.reality {id, view}: the pose of a reality match job (harness/data/reality_jobs.json), shared with the props;
 *  - pose.lead {look, upper, at [x, z], h, away, dir, dist, y, ty}: the player on foot dressed as a lead, camera round
 *    them; with `at` the vehicle is first put there (compass `h` degrees) and the lead gets out and walks `away` seconds
 *    ahead (real inputs), so the vehicle stays out of the frame (the first lead job with `at` sets the spot);
 *  - pose.ride {use, at [x, z], heading, dir, dist, y, ty | chase}: the player in vehicle `use` (car, auto, scooter) put
 *    at `at` facing compass `heading` degrees, the camera round it (dir, dist, y and ty as for a lead) or, with
 *    `chase: true`, the game's own chase camera (headlights and their pool on the road ahead at night).
 * `jobsData` is the reality jobs file (for reality poses).
 */
export function jobOf(v, jobsData = null) {
  const p = v.pose || {};
  const base = { id: v.id, hour: hourOf(v), fov: p.fov ?? v.fov ?? null, pair: !!v.pair, settle: v.settle ?? null };
  if (p.facade) {
    const [x, y, z, nx, nz, o, back, look, h = 1.7, ty = null] = p.facade;
    const tx = nz;
    const tz = -nx;
    return {
      ...base, ground: false,
      pos: [x + nx * o - tx * back, y + h, z + nz * o - tz * back].map(r2),
      target: [x + tx * look, ty == null ? y + 2.4 + (h - 1.7) * 0.5 : y + ty, z + tz * look].map(r2),
      player: [x + nx * Math.min(o, 3) - tx * (back + 8), y, z + nz * Math.min(o, 3) - tz * (back + 8)].map(r2),
    };
  }
  if (p.reality) {
    const j = (jobsData?.jobs || []).find((x) => x.id === p.reality.id);
    if (!j) throw new Error(`${v.id}: no reality job ${p.reality.id} (node harness/bin/reality.mjs jobs)`);
    const pose = j.views[p.reality.view];
    if (!pose) throw new Error(`${v.id}: reality job ${p.reality.id} has no view ${p.reality.view}`);
    return { ...base, ground: false, pos: pose.pos, target: pose.target, player: j.player };
  }
  if (p.lead) return { ...base, ground: true, lead: p.lead, pos: null, target: null, player: null };
  // P2-738: a people sheet in the course scene (the skin lineup): `bodies` [ids], `skin` [[tone, age, tan, blush]],
  // `heading`, `turns`, `clip`, and the camera `pos`, `target` (absolute, the course scene); shot last
  if (p.sheet) {
    const q = p.sheet;
    if (!Array.isArray(q.bodies) || !q.bodies.length || !Array.isArray(q.pos) || !Array.isArray(q.target)) throw new Error(`${v.id}: pose.sheet needs bodies, pos and target`);
    return { ...base, ground: false, sheet: q, pos: null, target: null, player: null };
  }
  if (p.ride) {
    const r = p.ride;
    if (!Array.isArray(r.at) || r.at.length !== 2 || !r.use) throw new Error(`${v.id}: pose.ride needs use (a vehicle id) and at [x, z]`);
    if (!r.chase && !RIDE_DIRS.includes(r.dir || 'three')) throw new Error(`${v.id}: pose.ride dir ${r.dir} is not one of ${RIDE_DIRS.join(', ')}`);
    return { ...base, ground: true, ride: { heading: 0, ...r }, pos: null, target: null, player: null };
  }
  if (p.eye) {
    const t = p.target;
    const lm = t && !Array.isArray(t) ? t : null;
    const [ex, ez] = p.eye;
    const tgt = lm ? null : [t[0], t[2] ?? 0, t[1]];
    const dir = tgt ? [tgt[0] - ex, tgt[2] - ez] : [0, 1];
    const dl = Math.hypot(dir[0], dir[1]) || 1;
    // the player waits 14 m behind the eye, out of the view
    return { ...base, ground: true, eyeH: p.h ?? 1.65, pos: [ex, 0, ez], target: tgt, landmark: lm, player: [r2(ex - (dir[0] / dl) * 14), 0, r2(ez - (dir[1] / dl) * 14)] };
  }
  if (p.pos && p.target) {
    const d = [p.target[0] - p.pos[0], p.target[2] - p.pos[2]];
    const dl = Math.hypot(d[0], d[1]) || 1;
    return { ...base, ground: false, pos: p.pos, target: p.target, player: p.player || [r2(p.pos[0] - (d[0] / dl) * 12), p.pos[1], r2(p.pos[2] - (d[1] / dl) * 12)] };
  }
  throw new Error(`${v.id}: no pose (facade, eye, pos, reality, lead or ride)`);
}

/** Problems in the views file: ids, classes, tiers, refs, owner complaint links. */
export function checkViews(data) {
  const bad = [];
  const ids = new Set();
  const classes = new Set(Object.keys(data.classes || {}));
  for (const v of data.views || []) {
    if (!/^[a-z0-9_]+$/.test(v.id || '')) bad.push(`bad id ${v.id}`);
    if (ids.has(v.id)) bad.push(`${v.id}: duplicate`);
    ids.add(v.id);
    if (!classes.has(v.class)) bad.push(`${v.id}: class ${v.class} is not in classes`);
    if (!TIERS.includes(v.tier)) bad.push(`${v.id}: tier ${v.tier} is not one of ${TIERS.join(', ')}`);
    try { hourOf(v); } catch (e) { bad.push(e.message); }
    if (!v.pose) bad.push(`${v.id}: no pose`);
    if (!v.real || !v.real.length) bad.push(`${v.id}: no dated real photo`);
    for (const r of v.real || []) if (!r.date && !r.reality && !r.area) bad.push(`${v.id}: real photo ${r.file} has no date`);
    if (!v.gameRef || !v.gameRef.want) bad.push(`${v.id}: no Watch Dogs 2 or GTA V reference frame named (gameRef.want)`);
  }
  return bad;
}

/** Checks one score set: every line present, 0 to 10 in halves. */
export function checkScores(scores) {
  const bad = [];
  for (const l of LINES) {
    const v = scores?.[l];
    if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(`${l}: missing`);
    else if (v < 0 || v > 10 || Math.round(v * 2) !== v * 2) bad.push(`${l}: ${v} is not 0 to 10 in halves`);
  }
  return bad;
}

/** Average, the low lines (under 6), the lines under the bar (under 8) and pass. */
export function judge(scores) {
  const vals = LINES.map((l) => Number(scores[l]));
  const average = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  const min = Math.min(...vals);
  return { average, min, low: LINES.filter((l) => scores[l] < PASS_MIN), under: LINES.filter((l) => scores[l] < PASS_AVG), pass: average >= PASS_AVG && min >= PASS_MIN };
}

/** Checks a critic's score record for one view: {view, scores, findings: [{line, rule, severity, note}], summary}.
 * `ruleIds` (optional): the rule register's ids; a finding's `rule`, when given, must be one of them. */
export function checkRecord(rec, viewIds, ruleIds = null) {
  const bad = [];
  if (!viewIds.has(rec.view)) bad.push(`${rec.view}: not a board view`);
  bad.push(...checkScores(rec.scores).map((b) => `${rec.view}: ${b}`));
  for (const f of rec.findings || []) {
    if (!LINES.includes(f.line)) bad.push(`${rec.view}: finding line ${f.line} is not a scorecard line`);
    if (!SEVERITIES.includes(f.severity)) bad.push(`${rec.view}: finding severity ${f.severity}`);
    if (!String(f.note || '').trim()) bad.push(`${rec.view}: finding with no note`);
    if (f.rule != null && ruleIds && !ruleIds.has(f.rule)) bad.push(`${rec.view}: finding rule ${f.rule} is not a rule of the register`);
  }
  return bad;
}

/**
 * Ranked gaps of one run: every view whose scores miss the bar, or whose auto checks failed, worst first. A gap's
 * weight is the sum of (8 - score) over the lines under 8, 3 per blocker finding, 1 per gap finding, 2 per failed auto
 * check, times the class weight (how much of the game the class is). Returns
 * [{view, class, area, tier, weight, average, under, low, findings, auto, summary}].
 */
export function rankGaps({ views, scores = [], auto = {}, classes = {} }) {
  const byView = new Map(scores.map((s) => [s.view, s]));
  const out = [];
  for (const v of views) {
    const s = byView.get(v.id);
    const a = (auto[v.id] || []).filter((c) => !c.ok);
    if (!s && !a.length) continue;
    const j = s ? judge(s.scores) : null;
    let w = 0;
    if (s) for (const l of LINES) w += Math.max(0, PASS_AVG - s.scores[l]);
    const findings = (s?.findings || []).filter((f) => f.severity !== 'polish');
    w += findings.filter((f) => f.severity === 'blocker').length * 3 + findings.filter((f) => f.severity === 'gap').length;
    w += a.length * 2;
    w *= classes[v.class]?.weight ?? 1;
    if (j?.pass && !a.length && !findings.some((f) => f.severity === 'blocker')) continue;
    out.push({ view: v.id, class: v.class, area: v.area || null, tier: v.tier, weight: Math.round(w * 10) / 10, average: j?.average ?? null, under: j?.under ?? [], low: j?.low ?? [], findings, auto: a.map((c) => `${c.check}: ${c.note}`), summary: s?.summary || '' });
  }
  return out.sort((x, y) => y.weight - x.weight || (x.average ?? 10) - (y.average ?? 10));
}

export const globToRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$');

/** The views a set of changed files touches: a view is hit when a file matches one of its own `files` globs, its
 * class's globs or its area's globs (data.areas), or a shared glob (data.sharedFiles: every view). */
export function changedViews(data, files) {
  const hit = new Map();
  const match = (globs, f) => (globs || []).some((g) => globToRe(g).test(f));
  for (const f of files) {
    const all = match(data.sharedFiles, f);
    for (const v of data.views || []) {
      const why = all ? 'shared' : match(v.files, f) ? 'view' : match(data.classes?.[v.class]?.files, f) ? `class ${v.class}` : v.area && match(data.areas?.[v.area], f) ? `area ${v.area}` : null;
      if (why && !hit.has(v.id)) hit.set(v.id, `${f} (${why})`);
    }
  }
  return hit;
}

/** Splits the views into critic batches of at most `size`, keeping a class together where it can. */
export function batches(viewIds, views, size = 15) {
  const order = views.filter((v) => viewIds.includes(v.id)).sort((a, b) => String(a.class).localeCompare(String(b.class)) || a.id.localeCompare(b.id));
  const n = Math.max(1, Math.ceil(order.length / size));
  const per = Math.ceil(order.length / n);
  const out = [];
  for (let i = 0; i < order.length; i += per) out.push(order.slice(i, i + per).map((v) => v.id));
  return out;
}

/**
 * The safeguard replay (decision 2026-11-15 "Look quality system"): did the board flag every owner complaint without
 * being told? A complaint is caught by a view when that view is one of the complaint's views and (a) one of its auto
 * checks failed for a check the complaint names, or (b) the critic scored a line the complaint names under 8 AND wrote
 * a finding or summary on that view that matches the complaint's `match` pattern (case-insensitive), or (c) the critic
 * wrote a blocker or gap finding on that view tagged with the complaint's own rule of the register (`rule`, the critic
 * names the rule a finding breaks; the brief lists the rules, never the complaints). (a), (b) or (c) is a catch; a low
 * score alone with no matching words or rule is `score only` (not counted as caught).
 */
export function replayMatch({ complaints, scores = [], auto = {} }) {
  const byView = new Map(scores.map((s) => [s.view, s]));
  return complaints.map((c) => {
    const re = c.match ? new RegExp(c.match, 'i') : null;
    const hits = [];
    let scoreOnly = null;
    for (const vid of c.views) {
      const s = byView.get(vid);
      const a = (auto[vid] || []).filter((x) => !x.ok && (c.auto || []).includes(x.check));
      for (const x of a) hits.push({ view: vid, by: `auto ${x.check}`, note: x.note });
      if (!s) continue;
      const tagged = c.rule ? (s.findings || []).find((f) => f.rule === c.rule && (f.severity === 'blocker' || f.severity === 'gap')) : null;
      if (tagged) { hits.push({ view: vid, by: `critic rule ${c.rule} ${tagged.line} ${s.scores[tagged.line] ?? ''}`.trim(), note: tagged.note }); continue; }
      const under = (c.lines || LINES).filter((l) => s.scores[l] < PASS_AVG);
      if (!under.length) continue;
      // only findings on the complaint's own lines count (and the view summary): a word on an unrelated line is no catch
      const texts = [...(s.findings || []).filter((f) => (c.lines || LINES).includes(f.line)).map((f) => ({ t: f.note, line: f.line, sev: f.severity })), { t: s.summary || '', line: null, sev: null }];
      const m = re ? texts.find((x) => re.test(x.t || '')) : null;
      if (m) hits.push({ view: vid, by: `critic ${m.line || 'summary'} ${s.scores[m.line] ?? ''}`.trim(), note: m.t });
      else if (!scoreOnly) scoreOnly = { view: vid, lines: under.map((l) => `${l} ${s.scores[l]}`) };
    }
    return { id: c.id, date: c.date, said: c.said, caught: hits.length > 0, hits, scoreOnly: hits.length ? null : scoreOnly };
  });
}

/** Task drafts for the worst gaps (benchmark.mjs gaps --tasks): one per view, the view and its sheet attached. */
export function taskDrafts(gaps, { phase, run, max = 5, minWeight = 4 }) {
  return gaps.filter((g) => g.weight >= minWeight).slice(0, max).map((g) => {
    const lines = g.under.length ? g.under.join(', ') : 'auto checks';
    const top = [...g.findings.map((f) => `${f.line}: ${f.note}`), ...g.auto].slice(0, 4);
    return {
      phase, agent: 'builder', priority: 2, kind: 'polish',
      title: `Board gap ${g.view}: ${lines}`.slice(0, 110),
      desc: `Benchmark board run ${run} (harness/reports/benchmark/${run}/). View ${g.view} (${g.class}, ${g.tier}${g.area ? `, ${g.area}` : ''}) scored ${g.average ?? '-'} on the board scorecard; weight ${g.weight}. Sheet: harness/reports/benchmark/${run}/sheets/${g.view}.jpg. Findings: ${top.join(' | ') || g.summary}. Re-shoot and judge only this view: node harness/bin/benchmark.mjs shoot --views ${g.view}, then sheet.`,
      accept: [`The board view ${g.view} scores 8 or more on average with no line under 6 (benchmark.mjs critic on that view)`, 'Its auto checks pass'],
    };
  });
}

/** Where a run's sheet of a key lives (relative to the repo): the only images a critic brief may name. */
export const sheetPath = (run, key) => `harness/reports/benchmark/${run}/sheets/${key}.jpg`;

/**
 * One critic brief (benchmark.mjs critic): the scorecard with the rule register under its lines (each rule with its id,
 * so a finding names the rule it breaks), and the run's scripted sheets, nothing else. Never a builder's shots, scores
 * or notes and never the owner complaints (the safeguard: the board must find them without being told).
 * keys: [{key, view, ref}] where ref is resolveGameRef's answer (frame on disk, or waiting for the owner's frame).
 * rules: boardRules(registry). Returns the markdown.
 */
export function criticBrief({ run, n, total, keys, rules }) {
  const byLine = Object.fromEntries(LINES.map((l) => [l, rules.filter((r) => r.line === l && r.by !== 'not_board' && r.by !== 'view')]));
  const refLine = (k) => {
    const f = k.ref?.frames?.[0];
    // the target board (P2-143) frame of the view's district and light, when it has one: the bar for craft only
    const t = k.ref?.target?.frames?.[0];
    const tLine = t ? `target board frame ${t.id} (${k.ref.target.entry}, ${t.light}, ${t.text}): ${t.game}, shot ${t.num}; judge craft against it and content against the real photo` : null;
    if (f?.target) return tLine;
    const own = f ? `reference frame: shot ${f.num}, ${f.game}` : `reference: ${k.ref?.status || 'none'}${k.ref?.shots?.length ? ` (shot ${k.ref.shots.join(', ')})` : ''}, judge on the game shot and the real photo`;
    return t ? `${own} (the close bar, on the sheet); the street bar of its district is target board frame ${t.id} (${k.ref.target.entry}, ${t.light}, ${t.text})` : own;
  };
  const sheets = keys.map((k) => `- ${k.key}: ${sheetPath(run, k.key)} (${k.view.class}, ${k.view.tier}, ${k.view.time || 'day'}: ${k.view.what}; ${refLine(k)})`);
  const out = `harness/reports/benchmark/${run}/critic_${n}.json`;
  return `# Benchmark board critic, run ${run}, batch ${n} of ${total}

You are the look critic of the benchmark board (harness/design/BENCHMARK.md). Judge each view below on its sheet: the
game shot (left, large), the dated real photo of the place or object (top right) and, when the owner has added it, a
Watch Dogs 2 or GTA V frame of the same kind of shot (bottom right). A missing frame is not a fault of the view: judge
it on the game shot and the real photo. Read each sheet (Read the jpg; each is about 1600 px). Judge only what you see.
Be strict and specific: the bar is "would this frame sit next to a Watch Dogs 2 or GTA V frame of the same kind without
looking cheap?", in the signed stylised look (simplified and warm, not photoreal), matched to the real place in the photo.

Score each view 0 to 10 in halves on every line of the scorecard. 8 is the bar; under 6 is a fail. Under each line, the
rules of the register it covers, each with its id in brackets:
${LINES.map((l) => `- ${l} (${LINE_TEXT[l]}):\n${byLine[l].map((r) => `  - [${r.id}] ${r.text}`).join('\n')}`).join('\n')}

For every line under 8 write at least one finding: what exactly is wrong, where in the frame, in plain words (name the
thing: "the bushes hover 20 cm over the median soil", not "placement could improve"). When a finding breaks one of the
rules above, put that rule's id in its "rule" field (one id; leave it out when no rule fits). Check every rule against
every view, not only the most obvious problem of the frame: the subject named for the view first, then the rest. Severity: blocker
(emptiness, anything broken or illogical, anything the rules above name), gap (clearly under the bar), polish (only in a
view the player cannot reach, VERIFY.md "Severity rule").

Views (${keys.length}):
${sheets.join('\n')}

Write your result as one JSON file, ${out}: an array with one record per view:
{"view": "<key as listed>", "scores": {${LINES.map((l) => `"${l}": n`).join(', ')}}, "findings": [{"line": "<line>", "rule": "<rule id or leave out>", "severity": "blocker|gap|polish", "note": "..."}], "summary": "one line"}
Then run: node harness/bin/benchmark.mjs score --run ${run} --check --file ${out}
and fix the file until that command prints no problems (the orchestrator imports it without --check). Do not read other files of the repo except the sheets listed
here and harness/design/STYLE_BIBLE.md if you need the signed look. Reply with one line per view: key, average, the
worst finding.
`;
}
