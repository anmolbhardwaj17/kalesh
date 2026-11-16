// The owner's view of the dashboard (P2-222): the pure parts of the redesigned page, computed on the server so they can be
// tested. No file access here: dashboard.mjs reads the files and passes the parsed JSON in.
//   - which art cards the owner can make now, and which are parked for later
//   - the grey test panel: the frame bake, the edge layer's reach, the last grey scenario runs and the open grey tasks
//   - a small perf trend over the last runs that measured perf
//   - "For you now": the 2 to 5 things that need the owner, each one line with an action

// The grey test tasks the owner asked to see (P2-222 brief). Open tasks whose title starts with "Grey test" or "Grey edges"
// join them, so a new grey task shows without a code change.
export const GREY_TASKS = ['P2-192', 'P2-193', 'P2-218', 'P2-194', 'P2-195', 'P2-200', 'P2-204', 'P2-206'];
export const GREY_SCENARIOS = ['grey_core_drive', 'grey_edges_push'];
export const MODES = [['car', 'Car'], ['auto', 'Auto'], ['two_wheeler', 'Two-wheeler']];

const OPEN = new Set(['todo', 'doing', 'partial', 'blocked']);
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

// A card is parked when its batch says it waits ("Later: ...") or it carries parked: true. Parked cards are not counted in
// the red badge; the Needs you tab shows them folded.
export function isParked(r) {
  return !!r && (r.parked === true || /^later\b/i.test(String(r.batch || '').trim()));
}
export const isOpenCard = (r) => !!r && (r.status === 'waiting' || r.status === 'redo');
// A card the owner can make right now: it has a prompt (or is a voice line), it is open, and it is not parked.
export function makeableNow(r, { voice = false } = {}) {
  return isOpenCard(r) && (voice || !!r.prompt) && !isParked(r);
}

// Every art card in one list with its type (image, model, voice, sfx, music).
export function allCards(requests) {
  const q = requests || {};
  return [
    ...(q.images || []).map((r) => ({ ...r, _t: r.kind === 'model' ? 'model' : 'image' })),
    ...(q.lines || []).map((r) => ({ ...r, _t: 'voice' })),
    ...(q.sfx || []).map((r) => ({ ...r, _t: 'sfx' })),
    ...(q.music || []).map((r) => ({ ...r, _t: 'music' })),
  ];
}
export function cardCounts(requests) {
  const all = allCards(requests);
  const now = all.filter((r) => makeableNow(r, { voice: r._t === 'voice' }));
  const parked = all.filter((r) => isOpenCard(r) && isParked(r));
  return {
    now: now.length,
    priority1: now.filter((r) => r.priority === 1).length,
    redo: now.filter((r) => r.status === 'redo').length,
    parked: parked.length,
    parkedRedo: parked.filter((r) => r.status === 'redo').length,
    parkedBatches: [...new Set(parked.map((r) => r.batch || 'Unbatched'))],
  };
}

// The newest done phase with a playtest list waits until a message "Playtest notes for <id>" arrives (the checklist's Send
// button writes it). Older phases' lists stay in the Needs you tab but do not ask again (the old banner did the same).
export function playtestsWaiting(phases, inbox) {
  const sent = new Set((inbox || []).map((m) => /^Playtest notes for (\S+?):/.exec(String(m.text || ''))?.[1]).filter(Boolean));
  const last = (phases || []).filter((p) => p.status === 'done' && (p.playtest || []).length).slice(-1)[0];
  return last && !sent.has(last.id) ? [{ id: last.id, name: last.name, items: last.playtest.length }] : [];
}

// The grey test (P2-191 on): the frame bake (harness/reports/greytest/frame_bake.json) and the edge layer's reach
// (edge_reach.json). Either may be missing. Reach is the edge layer's walk with its barriers (reach.modes[mode].designMain),
// else the frame bake's own copy (reach.withBarriers).
export function greySummary(frame, edges, { frameAt = null, edgesAt = null } = {}) {
  if (!frame && !edges) return null;
  const f = frame || {}, e = edges || {};
  const reach = MODES.map(([mode, label]) => {
    const dm = e.reach?.modes?.[mode]?.designMain;
    if (dm && num(dm.laneKm)) {
      return { mode, label, laneKm: dm.laneKm, reachedKm: num(dm.reachedLaneKm), pct: num(dm.reachedLaneKm) != null ? Math.round((1000 * dm.reachedLaneKm) / dm.laneKm) / 10 : null, notReached: dm.notReached?.pieces ?? null };
    }
    const w = f.reach?.withBarriers?.[mode];
    if (w && w.notReached) return { mode, label, laneKm: null, reachedKm: null, pct: null, notReached: w.notReached.pieces ?? null };
    return { mode, label, laneKm: null, reachedKm: null, pct: null, notReached: null };
  });
  const rug = e.roadUnderGround || f.roadUnderGround || null;
  const bare = e.reach?.bareStubs;
  const tally = e.push?.tally || null;
  let pushShort = null;
  if (tally) pushShort = Object.entries(tally).filter(([k]) => /:short$/.test(k)).reduce((s, [, v]) => s + (num(v) || 0), 0);
  return {
    bakeHash: f.tiles?.bakeHash || e.bakeHash || null,
    edgesHash: e.bakeHash || null,
    draft: f.network?.draft || e.network?.draft || null,
    at: frameAt, edgesAt,
    ok: frame ? f.ok !== false : null,
    gatesOk: frame ? f.gates?.ok !== false : null,
    invariantsFailed: (f.invariants || []).filter((i) => i && i.ok === false).map((i) => i.id),
    findings: (f.findings || []).length,
    km: num(f.pieces?.built?.km),
    tiles: num(f.tiles?.tiles),
    reach,
    bareStubs: typeof bare === 'object' && bare ? num(bare.count) : num(bare ?? f.reach?.bareStubs),
    roadUnderGround: rug ? { points: num(rug.points), tiles: num(rug.tiles) } : null,
    push: e.push ? { ok: e.push.ok !== false, short: pushShort } : null,
  };
}

// The newest result of each named scenario over a list of reports ({ at, mode, commit, scenarios }), any order.
export function lastScenarioRuns(reports, names = GREY_SCENARIOS) {
  const out = Object.fromEntries(names.map((n) => [n, null]));
  for (const r of reports || []) {
    const t = Date.parse(r.at || 0) || 0;
    for (const n of names) {
      const s = r.scenarios?.[n];
      if (!s) continue;
      if (out[n] && out[n].t >= t) continue;
      const err = (s.errors || [])[0] || s.error || null;
      out[n] = { ok: !!s.ok, at: r.at || null, t, mode: r.mode || null, commit: r.commit || null, error: err ? String(err).replace(/^script \S+: /, '').slice(0, 220) : null, ms: num(s.ms) };
    }
  }
  for (const n of names) if (out[n]) delete out[n].t;
  return out;
}

// The grey tasks: the named ones (any status) plus open tasks titled "Grey test ..." or "Grey edges ...", in id order.
export function greyTasks(tasks, ids = GREY_TASKS) {
  const want = new Set(ids);
  const byNum = (id) => String(id).split('-').map((x) => (/^\d+$/.test(x) ? x.padStart(5, '0') : x)).join('-');
  return (tasks || []).filter((t) => want.has(t.id) || (OPEN.has(t.status) && /^grey (test|edges)\b/i.test(t.title || '')))
    .map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority ?? null }))
    .sort((a, b) => byNum(a.id).localeCompare(byNum(b.id)));
}

// Perf trend: per perf scene, the CPU p95 and draw calls of the last n runs that measured it (oldest first), from reports
// ({ at, mode, commit, scenarios }). summarize turns a raw perf object into { cpuMs: { p95 }, drawCalls } (perfSummary).
export function perfTrend(reports, summarize, n = 12) {
  // The same run can be read from two checkouts (a worktree and the main one): keep it once, by its finish time.
  const seen = new Set();
  const runs = (reports || []).filter((r) => r && r.scenarios && !(r.at && seen.has(r.at)) && (seen.add(r.at), true)).slice().sort((a, b) => (Date.parse(a.at || 0) || 0) - (Date.parse(b.at || 0) || 0));
  const scenes = {};
  for (const r of runs) {
    for (const [name, s] of Object.entries(r.scenarios)) {
      if (!s || !s.perf) continue;
      const p = summarize ? summarize(s.perf) : s.perf;
      const cpu = num(p?.cpuMs?.p95);
      const calls = num(p?.drawCalls);
      if (cpu == null && calls == null) continue;
      (scenes[name] ||= []).push({ at: r.at || null, commit: r.commit || null, mode: r.mode || null, cpuP95: cpu == null ? null : Math.round(cpu * 100) / 100, drawCalls: calls });
    }
  }
  return Object.entries(scenes).map(([name, pts]) => ({ name, points: pts.slice(-n) })).sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
}

// "For you now": the things that need the owner, most urgent first, at most `max` (the rest counted in `more`).
// Each item: { kind, text, action, label } where action is { tab, needkind? } for a tab on the page.
export function forYouItems({ notices = [], phases = [], inbox = [], requests = {}, signoffs = [], play = null, now = Date.now() } = {}, max = 5) {
  const items = [];
  const waiting = playtestsWaiting(phases, inbox);
  const unsigned = signoffs.filter((s) => !s.signed).length;
  for (const n of notices) items.push({ kind: 'notice', text: String(n.text || '').split('\n')[0].slice(0, 160), label: 'Open notice', action: { tab: 'needs', needkind: 'notices' } });
  for (const s of signoffs) if (!s.signed) items.push({ kind: 'signoff', text: `${s.label} sign-off is waiting for your words.`, label: 'See sign-offs', action: { tab: 'overview', anchor: 'soBar' } });
  for (const p of waiting) items.push({ kind: 'playtest', text: `Play ${p.id} (${p.name}): ${p.items} things to check.`, label: 'Open checklist', action: { tab: 'needs', needkind: 'playtests' } });
  const c = cardCounts(requests);
  if (c.redo) items.push({ kind: 'redo', text: `${c.redo} art card${c.redo === 1 ? '' : 's'} need${c.redo === 1 ? 's' : ''} a new version.`, label: 'Show cards', action: { tab: 'needs', needkind: 'images' } });
  const fresh = c.now - c.redo;
  if (fresh > 0) items.push({ kind: 'cards', text: `${fresh} art card${fresh === 1 ? '' : 's'} to make${c.priority1 ? `, ${c.priority1} of them priority 1` : ''}.`, label: 'Open cards', action: { tab: 'needs', needkind: 'images' } });
  if (play && play.builtAt && now - Date.parse(play.builtAt) < 24 * 3600e3) items.push({ kind: 'play', text: `A new verified build is ready to play (${play.sha || 'latest'}).`, label: 'Play', action: { play: true } });
  // The red Needs you badge: cards he can make now, open notices, the waiting playtest and unsigned sign-offs.
  const badge = c.now + notices.length + waiting.length + unsigned;
  return { items: items.slice(0, max), more: Math.max(0, items.length - max), total: items.length, cards: c, playtests: waiting.length, badge };
}

// The Overview status strip (P2-224): the grey test, agents, processes, verification, debt, promises, overrides and sign-offs
// squeezed into a few lines so the live shots sit on the first screen. Pure: dashboard.mjs passes the parsed state in.
//   agents: one entry per running agent with the registered processes of its task folded in (matched by task id; a process with
//           no task, or whose task no agent runs, stays in `orphans`), so no process line is lost.
//   chips:  verify, debt, promises, forced, signoffs, each { n, label, tone } where tone is ok | warn | bad | quiet.
export function statusStrip({ agents = [], processes = {}, report = null, debt = [], promises = [], forcedDeps = [], signoffs = [], now = Date.now() } = {}) {
  const live = Array.isArray(processes.live) ? processes.live : [];
  const taken = new Set();
  const lines = (agents || []).map((a) => {
    const procs = a.task ? live.filter((p) => p.task === a.task) : [];
    procs.forEach((p) => taken.add(p.pid));
    return { name: a.name, role: a.role, lane: a.lane, task: a.task || '', what: a.what || '', since: a.since || null, procs: procs.map((p) => ({ pid: p.pid, purpose: p.purpose, ageS: p.ageS, children: p.children || [] })) };
  });
  const orphans = live.filter((p) => !taken.has(p.pid));
  const days = (t) => { const d = Date.parse(t || ''); return isFinite(d) ? Math.max(0, Math.floor((now - d) / 86400000)) : 0; };
  const unsigned = (signoffs || []).filter((s) => !s.signed);
  const chips = {
    verify: report ? { ok: !!report.ok, mode: report.mode || '', at: report.finishedAt || null, tone: report.ok ? 'ok' : 'bad' } : { ok: null, mode: '', at: null, tone: 'quiet' },
    debt: { n: (debt || []).length, oldestDays: Math.max(0, ...(debt || []).map((x) => days(x.at))), legacy: (debt || []).filter((x) => x.legacy).length, tone: (debt || []).length ? 'warn' : 'quiet' },
    promises: { n: (promises || []).length, oldestDays: Math.max(0, ...(promises || []).map((x) => num(x.ageDays) ?? 0)), tone: (promises || []).length ? 'warn' : 'quiet' },
    forced: { n: (forcedDeps || []).length, tone: (forcedDeps || []).length ? 'warn' : 'quiet' },
    signoffs: { signed: (signoffs || []).length - unsigned.length, total: (signoffs || []).length, pending: unsigned.map((s) => s.label), tone: unsigned.length ? 'warn' : 'ok' },
  };
  return { agents: lines, orphans: orphans.map((p) => ({ pid: p.pid, purpose: p.purpose, task: p.task || '', lane: p.lane, ageS: p.ageS, children: p.children || [] })), leftovers: (processes.leftovers || []).length, chips };
}

// The newest `n` pictures of one live lane made since its task started, newest first (the Overview shows one row of four).
export function freshShots(lane, n = 4) {
  const t0 = Date.parse(lane?.since || '');
  const items = (lane?.items || []).filter((x) => !isFinite(t0) || x.t >= t0 - 1000);
  return items.slice().sort((a, b) => b.t - a.t).slice(0, Math.max(0, n));
}
