// Generated agent briefs (P2-126, system audit S10 and target system 8): the logic behind `task.mjs brief <id>` and the launch
// check harness/bin/briefcheck.mjs. Rules reach the workers by a tool, not by the orchestrator's memory.
//
// A brief is: the task text, the rule digest of its type and role, the acceptance template lines it still lacks, the target
// frames of its zone (look work), the READ_MAP lines and knowledge lines of its area, the current mode lines of the project
// rules, and a stamp line `BRIEF STAMP <id> role:<role> digest:<hash> at:<time>`.
//
// The digest (one page, harness/data/brief_digest.json `cap` bytes): the lines of brief_digest.json for the type and role (each
// merges rows of harness/data/rules.json, or names the standing rule it comes from), then every rule row that no line merges
// and `out` does not list, word for word, so a rule added to the registry is in the next brief with nothing else changed. The
// cap is hard: over it the brief is refused (and npm test fails first), so adding a rule means merging or removing one.
//
// The stamp's hash is the hash of the digest block as printed. The launch check finds the block in the agent prompt, hashes it,
// and compares it with the stamp and with a digest built now from the registry: a missing, edited, old or stale brief is
// refused. Pure functions plus loadContext(); node built-ins only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { guessType, missingLines } from './accept_lib.mjs';

export const ROLES = ['builder', 'verifier', 'director', 'editor'];
export const LOOK_TYPES = ['look', 'area', 'landmark', 'prop', 'vehicle'];
// P2-480: fix, an owner fix task that passes on the complaint (accept_templates.json); its digest has the look lines
// without the rulebook read (lk_read) and the score bar (lk_score), and no Read first line for the four look files.
export const TYPES = ['look', 'area', 'landmark', 'prop', 'vehicle', 'map', 'tooling', 'reel', 'bug', 'content', 'planner', 'mission', 'art', 'system', 'audit', 'owner', 'fix'];
/** Which task types see a registry row that no digest line merges yet, by the row's scope. */
export const SCOPE_TYPES = {
  look: [...LOOK_TYPES, 'fix'],
  map: ['map'],
  reel: ['reel'],
  perf: [...LOOK_TYPES, 'map', 'system', 'fix'],
  verify: [...LOOK_TYPES, 'map', 'tooling', 'system', 'mission', 'bug', 'audit', 'fix'],
  process: [...LOOK_TYPES, 'planner', 'audit'],
};
/** The registry scope a type's full rule list is under (the pointer under the digest). */
const LIST_SCOPE = (type) => (LOOK_TYPES.includes(type) || type === 'fix' ? 'look' : ['map', 'reel'].includes(type) ? type : 'verify');
export const DIGEST_HEAD = '## Rule digest';
export const STAMP_RE = /^BRIEF STAMP (\S+) role:(\S+) digest:([0-9a-f]{12}) at:(\S+)\s*$/gm;

// ---- digest ----

const forType = (l, type) => l.for === 'all' || (Array.isArray(l.for) && l.for.includes(type));
const forRole = (l, role) => !Array.isArray(l.roles) || l.roles.includes(role);

/** Rows of the registry merged by a digest line or listed in `out`. */
export function accountedIds(dg) {
  const ids = new Set();
  for (const l of dg.lines || []) for (const id of l.rules || []) ids.add(id);
  for (const list of Object.values(dg.out || {})) for (const id of list) ids.add(id);
  return ids;
}

/** Problems of brief_digest.json against the registry ([] when fine). */
export function validateDigest(reg, dg) {
  const errs = [];
  if (!dg || !Array.isArray(dg.lines)) return ['brief_digest.json has no lines list'];
  if (!(dg.cap > 0)) errs.push('cap must be a positive number of bytes');
  const ids = new Set((reg.rules || []).map((r) => r.id));
  const seen = new Set();
  const merged = new Set();
  for (const l of dg.lines) {
    const at = `digest line ${l.id || '(no id)'}`;
    if (!l.id || seen.has(l.id)) errs.push(`${at}: needs a unique id`);
    seen.add(l.id);
    if (!l.text || typeof l.text !== 'string') errs.push(`${at}: no text`);
    else if (/\u2014/.test(l.text)) errs.push(`${at}: em dash (writing style: no em dashes)`);
    if (!(l.for === 'all' || (Array.isArray(l.for) && l.for.length && l.for.every((t) => TYPES.includes(t))))) errs.push(`${at}: for must be "all" or a list of task types (${TYPES.join(', ')})`);
    if (l.roles && !(Array.isArray(l.roles) && l.roles.every((r) => ROLES.includes(r)))) errs.push(`${at}: roles must be a list of ${ROLES.join(', ')}`);
    if (!(l.rules?.length) && !(l.src?.length)) errs.push(`${at}: needs rules (the registry rows it merges) or src (where the standing rule comes from)`);
    for (const id of l.rules || []) { if (!ids.has(id)) errs.push(`${at}: rule ${id} is not in rules.json`); merged.add(id); }
  }
  if (dg.modes !== undefined) {
    const lb = dg.modes?.labels;
    if (!(Array.isArray(lb) && lb.every((x) => typeof x === 'string' && /^[A-Za-z]+$/.test(x)))) errs.push('modes.labels must be a list of single words (the mode sub-bullet labels the brief prints)');
  }
  const outSeen = new Set();
  for (const [why, list] of Object.entries(dg.out || {})) {
    if (!Array.isArray(list)) { errs.push(`out "${why}" must be a list of rule ids`); continue; }
    for (const id of list) {
      if (!ids.has(id)) errs.push(`out "${why}": rule ${id} is not in rules.json`);
      if (merged.has(id)) errs.push(`out "${why}": rule ${id} is also merged by a digest line`);
      if (outSeen.has(id)) errs.push(`out: rule ${id} listed twice`);
      outSeen.add(id);
    }
  }
  return errs;
}

/** The digest entries of a type and role: { lines: [{id, text}], fresh: [registry rows no line merges] }. */
export function digestEntries(reg, dg, type, role) {
  const lines = (dg.lines || []).filter((l) => forType(l, type) && forRole(l, role)).map((l) => ({ id: l.id, text: l.text }));
  const acc = accountedIds(dg);
  const fresh = (reg.rules || []).filter((r) => !acc.has(r.id) && (SCOPE_TYPES[r.scope] || TYPES).includes(type));
  return { lines, fresh };
}

/** Lines trimmed at the end, no trailing blank lines, \n: what the hash is taken over. */
export function normDigest(text) {
  const ls = String(text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (ls.length && !ls[ls.length - 1]) ls.pop();
  while (ls.length && !ls[0]) ls.shift();
  return ls.join('\n');
}
export const digestHash = (text) => crypto.createHash('sha256').update(normDigest(text)).digest('hex').slice(0, 12);

/** The digest block of a type and role: { text, bytes, cap, over, hash, count, fresh }. `over` when bytes > cap. */
export function renderDigest(reg, dg, type, role) {
  const { lines, fresh } = digestEntries(reg, dg, type, role);
  const body = [
    `${DIGEST_HEAD}: ${type} task, ${role}`,
    ...lines.map((l) => `- ${l.text}`),
    ...fresh.map((r) => `- NEW RULE ${r.id} (not merged into a digest line yet): ${r.text}`),
  ].join('\n');
  const bytes = Buffer.byteLength(body);
  const cap = dg.cap || 6144;
  const text = `${body}\n(${lines.length + fresh.length} lines, ${bytes} of ${cap} bytes. Each line merges rows of harness/data/rules.json; full text: node harness/bin/rules.mjs list --scope ${LIST_SCOPE(type)}; which rows: harness/data/brief_digest.json.)`;
  return { text, bytes, cap, over: bytes > cap, hash: digestHash(text), count: lines.length + fresh.length, fresh: fresh.map((r) => r.id) };
}

/** The digest block inside a prompt: from the `## Rule digest` line to the line before the next `## ` heading or stamp. */
export function extractDigest(prompt) {
  const ls = String(prompt).replace(/\r\n?/g, '\n').split('\n');
  const i = ls.findIndex((l) => l.startsWith(DIGEST_HEAD));
  if (i < 0) return null;
  let j = i + 1;
  while (j < ls.length && !/^## /.test(ls[j]) && !/^BRIEF STAMP /.test(ls[j])) j++;
  return ls.slice(i, j).join('\n');
}

// ---- stamp ----

export const stampLine = (id, role, hash, at) => `BRIEF STAMP ${id} role:${role} digest:${hash} at:${at}`;
/** The last stamp of a prompt: { id, role, hash, at } or null. */
export function parseStamp(prompt) {
  let m, last = null;
  STAMP_RE.lastIndex = 0;
  while ((m = STAMP_RE.exec(String(prompt)))) last = { id: m[1], role: m[2], hash: m[3], at: m[4] };
  return last;
}

// ---- task facts ----

/** The task's type: its `type` field, else the acceptance-template guess (accept_lib.guessType). */
export const typeOf = (t) => (t?.type && TYPES.includes(t.type) ? t.type : guessType(t || {}).type);
/** The agent a brief is for: --role, else the task's agent when it is a guarded role, else builder. */
export const roleOf = (t, given) => (given && ROLES.includes(given) ? given : ROLES.includes(t?.agent) ? t.agent : 'builder');

const TYPE_AREA = {
  tooling: 'Verify scripts and harness tooling', audit: 'Verify scripts and harness tooling', planner: 'Verify scripts and harness tooling',
  owner: 'Verify scripts and harness tooling', reel: 'Verify scripts and harness tooling', map: 'World, map data and bake',
  look: 'Rendering and look', area: 'Rendering and look', landmark: 'Rendering and look', prop: 'Rendering and look', vehicle: 'Rendering and look',
  mission: 'Story runtime', content: 'Story runtime', art: 'Assets and ingest', system: 'Streaming and world runtime', bug: 'Rendering and look',
  fix: 'Rendering and look',
};
// Title words that name a READ_MAP area better than the type does (system, bug, mission, map and fix work only).
const KEY_AREA = [
  [/\binspector\b/i, 'Map inspector'],
  [/\b(camera|driving|handling|tyres?|chase|steering)\b/i, 'Driving and camera'],
  [/\b(HUD|UI|menus?|fonts?|input|fly mode|prompts?)\b/, 'UI and input'],
  [/\b(characters?|crowds?|NPCs?|AI|combat|animations?|pedestrians?|people|cops?)\b/, 'Characters, AI and combat'],
  [/\b(cutscenes?|dialogue|subtitles?)\b/i, 'Story runtime'],
  [/\b(stream(ing)?|LOD|memory|world runtime|traffic|tiles? runtime)\b/i, 'Streaming and world runtime'],
  [/\b(ingest|uploads?|manifest)\b/i, 'Assets and ingest'],
];
/** The READ_MAP headings of a READ_MAP text. */
export const headingsOf = (readMap) => String(readMap || '').split('\n').filter((l) => /^## /.test(l)).map((l) => l.slice(3).trim());
const findHeading = (heads, name) => heads.find((h) => h.toLowerCase() === String(name).toLowerCase()) || heads.find((h) => h.toLowerCase().startsWith(String(name).toLowerCase()));

/** The READ_MAP area of a task: --area, the task's `area` field, a title keyword (system, bug, mission, map), else by type. */
export function areaOf(t, type, heads, given) {
  for (const n of [given, t?.area]) { if (n && n !== true) { const h = findHeading(heads, n); if (h) return h; } }
  if (['system', 'bug', 'mission', 'map', 'fix'].includes(type)) {
    for (const [re, name] of KEY_AREA) if (re.test(t?.title || '')) { const h = findHeading(heads, name); if (h && (type !== 'map' || name === 'Map inspector')) return h; }
  }
  return findHeading(heads, TYPE_AREA[type] || 'Verify scripts and harness tooling') || heads[0] || null;
}

const STOP = new Set('with from that this into when then than over under every each make makes made only also have more most them they their your what which where while about after before task tasks area pass first second third show shows still none none'.split(' '));
/** The words of a task title that can find related lines (4 letters or more, no stop words, lower case). */
export const titleWords = (t) => [...new Set(String(t?.title || '').toLowerCase().replace(/[^a-z0-9.\- ]+/g, ' ').split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter((w) => w.length >= 4 && !STOP.has(w)))];
const score = (line, words) => { const l = line.toLowerCase(); return words.filter((w) => l.includes(w)).length; };
/** Lines related to a task: two or more title words, at least one of them rare in the text (in under a tenth of the lines). */
function related(lines, t, max) {
  const words = titleWords(t);
  const low = lines.map((l) => l.toLowerCase());
  const rare = words.filter((w) => low.filter((l) => l.includes(w)).length <= Math.max(1, lines.length / 10));
  return lines.map((l, i) => ({ l, s: score(l, words), r: score(low[i], rare) })).filter((x) => x.s >= 2 && x.r >= 1)
    .sort((a, b) => b.r - a.r || b.s - a.s).slice(0, max).map((x) => x.l);
}
const cut = (s, n) => (s.length > n ? s.slice(0, n - 3).replace(/\s+\S*$/, '') + '...' : s);

/** The READ_MAP section of an area: its doc lines, then up to `max` other lines related to the task. */
export function readMapLines(readMap, heading, t, max = 4) {
  const ls = String(readMap || '').split('\n');
  const i = ls.findIndex((l) => l.trim() === `## ${heading}`);
  if (i < 0) return { notes: null, lines: [], more: 0 };
  let j = i + 1; while (j < ls.length && !/^## /.test(ls[j])) j++;
  const sec = ls.slice(i + 1, j).filter((l) => l.trim());
  const notes = (/`([^`]+)`/.exec(sec.find((l) => /^Notes:/.test(l)) || '') || [])[1] || null;
  const DOC = /^- (ARCH|TECH|GAME|VERIFY|STYLE|HOOKS|HUD|Design|Also|Data)\b/;
  const docs = sec.filter((l) => DOC.test(l)).map((l) => cut(l, 500));
  const others = related(sec.filter((l) => /^- /.test(l) && !DOC.test(l)), t, max);
  return { notes, lines: [...docs, ...others.map((l) => cut(l, 400))], more: sec.filter((l) => /^- /.test(l)).length - docs.length - others.length };
}

/** Up to `max` lines of an area notes file that share two or more title words with the task. */
export function knowledgeLines(text, t, max = 6) {
  return related(String(text || '').split('\n').filter((l) => /^- /.test(l)), t, max).map((l) => cut(l, 400));
}

/**
 * The modes of the project rules ("## Modes" bullets) for a role: { on: [names], off: [names], roleLines: [text], labelLines: [text] }.
 * roleLines: the `  - Builder: ...` sub-bullets of modes that are on. labelLines (P2-945): the `  - **Lanes.** ...` sub-bullets of
 * modes that are on whose label's first word is in `labels` (brief_digest.json `modes.labels`, case does not matter), in file
 * order, as `<mode>, <Label>: <text>`. Sub-bullets of a mode marked OFF are never returned.
 */
export function modeLines(claudeMd, role, labels = []) {
  const ls = String(claudeMd || '').split('\n');
  const i = ls.findIndex((l) => /^## Modes\b/.test(l));
  const out = { on: [], off: [], roleLines: [], labelLines: [] };
  if (i < 0) return out;
  let cur = null;
  const R = role.charAt(0).toUpperCase() + role.slice(1);
  const want = new Set((labels || []).map((x) => String(x).toLowerCase()));
  for (let j = i + 1; j < ls.length && !/^## /.test(ls[j]); j++) {
    const l = ls[j];
    const m = /^- \*\*(.+?)\*\*/.exec(l);
    if (m) {
      const bold = m[1];
      const off = /:\s*OFF\b/.test(bold);
      let name = bold.replace(/\s*\(.*$/, '').replace(/\.$/, '').trim();
      const st = /^(.*?):\s*(ON|OFF)\b[,.]?\s*(.*)$/.exec(name);
      if (st) name = st[3] && !off ? `${st[1]} (${st[3]})` : st[1];
      (off ? out.off : out.on).push(name);
      cur = off ? null : name;
      continue;
    }
    if (!cur) continue;
    const sub = new RegExp(`^\\s+- ${R}:\\s*(.+)$`).exec(l);
    if (sub) { out.roleLines.push(`${cur}, ${role}: ${sub[1].trim()}`); continue; }
    const lab = /^\s+- \*\*(.+?)\*\*\s*(.*)$/.exec(l);
    if (lab && want.size) {
      const label = lab[1].trim().replace(/[.:]$/, '');
      const first = label.split(/[\s,.:]+/)[0].toLowerCase();
      if (want.has(first) && lab[2].trim()) out.labelLines.push(`${cur}, ${label}: ${lab[2].trim()}`);
    }
  }
  return out;
}

/** Board views (benchmark.json) and target frames (target_board.json, once it exists) of the zones a task names. */
export function zoneFrames(t, { benchmark, targetBoard } = {}, max = 8) {
  const text = `${t?.title || ''} ${t?.zone || ''} ${t?.area || ''} ${(Array.isArray(t?.zones) ? t.zones : []).join(' ')}`.toLowerCase().replace(/[_-]/g, ' ');
  const zoneHit = (id) => { const w = String(id).toLowerCase().split(/[_\s-]+/); return text.includes(w.slice(0, 2).join(' ')) || (t?.zone && String(t.zone) === String(id)); };
  const zones = Object.keys(benchmark?.areas || {}).filter(zoneHit);
  const views = (benchmark?.views || []).filter((v) => zones.includes(v.area)).slice(0, max).map((v) => `${v.id} (${v.area}, ${v.tier || '?'}, ${v.time || '?'}): ${cut(String(v.what || ''), 120)}`);
  let target = null;
  if (targetBoard) {
    const ds = Array.isArray(targetBoard.districts) ? targetBoard.districts : Object.entries(targetBoard.districts || {}).map(([id, d]) => ({ id, ...d }));
    target = ds.filter((d) => zoneHit(d.id) || (d.name && text.includes(String(d.name).toLowerCase())))
      .flatMap((d) => (d.frames || []).map((f) => `${d.id}: ${f.id || f.file || JSON.stringify(f).slice(0, 80)}${f.light ? ` (${f.light})` : ''}${f.signed ? ' signed' : ' not signed'}`)).slice(0, max);
  }
  return { zones, views, target };
}

// ---- the brief ----

/**
 * The whole brief. ctx: { reg, dg, tpl, readMap, claudeMd, knowledgeOf(file) -> text, benchmark, targetBoard, backlog }.
 * t: the task (or a gate pseudo task { id: 'GATE-P2', type: 'audit' }); taskText: the task block (task.mjs fmtTask).
 * opts: { role, area, report, now }. Returns { text, digest, stamp, type, role, area } or { error } when the digest is over the cap.
 */
export function buildBrief(ctx, t, taskText, opts = {}) {
  const type = typeOf(t);
  const role = roleOf(t, opts.role);
  const digest = renderDigest(ctx.reg, ctx.dg, type, role);
  if (digest.over) return { error: `the ${type} digest for ${role} is ${digest.bytes} bytes, over the ${digest.cap} byte cap: merge rules into a line or remove one in harness/data/brief_digest.json (new unmerged rows: ${digest.fresh.join(', ') || 'none'})`, digest };
  const heads = headingsOf(ctx.readMap);
  const area = areaOf(t, type, heads, opts.area);
  const rm = area ? readMapLines(ctx.readMap, area, t) : { notes: null, lines: [], more: 0 };
  const out = [taskText.trimEnd(), ''];

  out.push('## Read first');
  out.push('- harness/state/knowledge.md (core) and harness/state/decisions.md (short); for the reason behind a rule, grep harness/state/decisions_archive.md.');
  if (rm.notes) out.push(`- Area notes: ${rm.notes} (the lines that name this task are under Knowledge below; read the rest before you change that area).`);
  if (LOOK_TYPES.includes(type)) out.push('- harness/design/OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md and FIDELITY_BAR.md in full; the layout study of the place (harness/design/areas/<area>_layout.md) before building it.');
  if (type === 'map') out.push('- harness/design/MAP_REPAIR.md (the sections the task names) and harness/design/map/roads/ROAD_RULES.md.');
  if (type === 'reel') out.push('- harness/design/REELS.md (the one reel rulebook).');
  if (role === 'verifier') out.push('- harness/design/VERIFY.md "Visual review rubric (verifier agent)" and "Severity rule".');
  out.push(`- docs/READ_MAP.md "${area || '?'}": only the lines under Read map below.`, '');

  out.push(digest.text, '');

  const miss = ctx.tpl && TYPES.includes(type) ? missingLines(ctx.tpl, type, t, { rules: ctx.reg, backlog: ctx.backlog }) : [];
  out.push(`## Acceptance template (${type})`);
  out.push(miss.length ? 'Lines of the template this task still lacks; prove them too:' : 'Every line of the template is in the acceptance above.');
  for (const m of miss) out.push(`- ${m.text}`);
  out.push('');

  if (LOOK_TYPES.includes(type)) {
    const z = zoneFrames(t, ctx);
    out.push('## Target frames');
    if (z.target === null) out.push('- The target board is not built yet (P2-143): judge against the board views below and the dated photos.');
    else if (!z.target.length) out.push('- No target board frame for this zone yet.');
    else for (const f of z.target) out.push(`- ${f}`);
    if (z.views.length) { out.push(`Benchmark board views of ${z.zones.join(', ')} (harness/data/benchmark.json):`); for (const v of z.views) out.push(`- ${v}`); }
    else out.push('- No benchmark board view names this place: add views for the zone you change (harness/design/BENCHMARK.md).');
    out.push('');
  }

  out.push(`## Read map: ${area || '?'}`);
  for (const l of rm.lines) out.push(l);
  if (rm.more > 0) out.push(`(${rm.more} more lines in docs/READ_MAP.md "${area}": grep them for the systems you touch.)`);
  out.push('');

  const kn = rm.notes ? knowledgeLines(ctx.knowledgeOf(rm.notes), t) : [];
  out.push(`## Knowledge (${rm.notes || 'no notes file'}: lines that share words with the title)`);
  if (kn.length) for (const l of kn) out.push(l); else out.push('- none matched: read the file.');
  out.push('');

  // P2-945 (E8): the modes in force and their lanes, bars and checks lines (brief_digest.json modes.labels); a mode marked
  // OFF is history and is never printed, only counted.
  const md = modeLines(ctx.claudeMd, role, ctx.dg?.modes?.labels || []);
  out.push('## Modes (project rules "Modes", read only)');
  out.push(`In force: ${md.on.join('; ') || '-'}`);
  for (const l of md.labelLines) out.push(`- ${l}`);
  for (const l of md.roleLines) out.push(`- ${l}`);
  if (md.off.length) out.push(`(${md.off.length} older mode lines are history, not in force and not printed.)`);
  out.push('');

  if (opts.report) out.push('## Previous verifier report', String(opts.report).trimEnd(), '');
  out.push('Downscale shots and sheets to about 1600 px (under 2 MB) before reading them. Return your summary in the format from your agent instructions.');
  const at = (opts.now || new Date()).toISOString().slice(0, 16) + 'Z';
  const stamp = stampLine(t.id, role, digest.hash, at);
  out.push(stamp);
  return { text: out.join('\n') + '\n', digest, stamp, type, role, area };
}

// ---- the launch check ----

export const GUARDED = new Set(ROLES);
const usageHint = (agent) => `build the prompt with: node harness/bin/task.mjs brief <task id> --role ${agent} (a phase gate: task.mjs brief --gate <P>), paste its whole output (extra lines may go before or after it, never inside the digest)`;

/**
 * The PreToolUse decision for an Agent launch. input: the hook JSON ({ tool_name, tool_input: { subagent_type, prompt } }).
 * load(): the brief context (as for buildBrief). Returns { allow: true, why? } or { allow: false, why }.
 */
export function checkLaunch(input, load, now = new Date()) {
  const tool = input?.tool_name;
  if (tool !== 'Agent' && tool !== 'Task') return { allow: true, why: 'not an agent launch' };
  const ti = input.tool_input || {};
  const agent = String(ti.subagent_type || '');
  if (!GUARDED.has(agent)) return { allow: true, why: `agent ${agent || '(default)'} is not checked` };
  const prompt = String(ti.prompt || '');
  const st = parseStamp(prompt);
  if (!st) return { allow: false, why: `refused: a ${agent} launch needs a generated brief and its stamp line; ${usageHint(agent)}` };
  if (st.role !== agent) return { allow: false, why: `refused: the brief was made for role ${st.role}, this launch is a ${agent}; ${usageHint(agent)}` };
  const block = extractDigest(prompt);
  if (!block) return { allow: false, why: `refused: the prompt has a stamp but no "${DIGEST_HEAD}" block; ${usageHint(agent)}` };
  if (digestHash(block) !== st.hash) return { allow: false, why: 'refused: the rule digest in the prompt was edited (its hash does not match the stamp); paste the brief unchanged' };
  let ctx;
  try { ctx = load(); } catch (e) { return { allow: true, why: `could not load the rules to check freshness (${e.message}); let through` }; }
  const maxH = ctx.dg?.maxAgeHours || 24;
  const age = (now.getTime() - Date.parse(st.at)) / 3600000;
  if (!(age >= -0.1 && age <= maxH)) return { allow: false, why: `refused: the brief stamp of ${st.at} is ${Number.isFinite(age) ? `${age.toFixed(1)} hours old` : 'unreadable'} (limit ${maxH} h); make it again` };
  let type;
  const gate = /^GATE-(P\d+[A-Z]?)$/.exec(st.id);
  if (gate) type = 'audit';
  else {
    const t = (ctx.backlog?.tasks || []).find((x) => x.id === st.id);
    if (!t) return { allow: false, why: `refused: the stamp names ${st.id}, which is not a task of the backlog` };
    type = typeOf(t);
  }
  const fresh = renderDigest(ctx.reg, ctx.dg, type, agent);
  if (fresh.hash !== st.hash) return { allow: false, why: `refused: the rules changed since this brief was made (stamp ${st.hash}, now ${fresh.hash}); make it again with task.mjs brief ${gate ? `--gate ${gate[1]}` : st.id} --role ${agent}` };
  return { allow: true, why: `brief ${st.id} for ${agent} is fresh` };
}

// ---- loading ----

const readText = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJSONFile = (f, d = null) => { const s = readText(f); if (s == null) return d; return JSON.parse(s); };

/** Everything a brief reads, from a repo root. backlogFile: the backlog (state tree aware path from lib.mjs PATHS). */
export function loadContext(root, { backlogFile } = {}) {
  const H = (...p) => path.join(root, 'harness', ...p);
  return {
    reg: readJSONFile(H('data', 'rules.json'), { rules: [] }),
    dg: readJSONFile(H('data', 'brief_digest.json'), { lines: [], cap: 6144 }),
    tpl: readJSONFile(H('data', 'accept_templates.json')),
    benchmark: readJSONFile(H('data', 'benchmark.json')),
    targetBoard: readJSONFile(H('data', 'target_board.json')),
    readMap: readText(path.join(root, 'docs', 'READ_MAP.md')) || '',
    claudeMd: readText(path.join(root, 'CLAUDE.md')) || '',
    knowledgeOf: (rel) => readText(path.join(root, rel)) || '',
    backlog: backlogFile ? readJSONFile(backlogFile, { tasks: [] }) : { tasks: [] },
  };
}
